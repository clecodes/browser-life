"""Summarize local diagnostic CSVs. All paired comparisons use worlds as units."""
from collections import defaultdict
from pathlib import Path
from statistics import mean, median
import csv

base = Path(__file__).resolve().parent
arms = ('native', 'sham')
seeds = range(2100, 2124)
runs = defaultdict(dict)
with (base/'paired.csv').open() as f:
    for r in csv.DictReader(f):
        key = (int(r['seed']), r['arm'])
        epoch = int(r['epoch'])
        assert epoch not in runs[key] and r['rewrite_counter'] == r['attempts']
        runs[key][epoch] = r
assert len(runs) == 48
for seed in seeds:
    for arm in arms:
        assert sorted(runs[seed, arm]) == list(range(0,401,50))
    for t in range(0,201,50):
        assert runs[seed,'native'][t]['sha256'] == runs[seed,'sham'][t]['sha256']

def delta(seed,arm,t,k='copies',span=50):
    h = runs[seed,arm]
    return int(h[t][k])-int(h[t-span][k])

flat = []
score = {}
print('seed,pre1,pre2,pre3,flat,native1,native2,sham1,sham2,native_rise,sham_rise')
for seed in seeds:
    pre = [delta(seed,'native',t) for t in (100,150,200)]
    eligible = sum(pre)>0 and 15*(max(pre)-min(pre)) <= sum(pre)
    if eligible:
        flat.append(seed)
    values = []
    for arm in arms:
        late = [delta(seed,arm,t) for t in (350,400)]
        values.extend(late)
        score[seed,arm] = int(30*min(late)>11*sum(pre))
    print(seed,*pre,int(eligible),*values,*(score[seed,a] for a in arms),sep=',')
print('plateau subset',flat)
for arm in arms:
    print(arm,'rises',sum(score[s,arm] for s in seeds),
          'in subset',sum(score[s,arm] for s in flat))
    n = sum(delta(s,arm,400,'attempts',200) for s in seeds)
    m = sum(delta(s,arm,400,'new_effects',200) for s in seeds)
    print('post proposals, new directions, mean',n,m,m/n)
for label in ['copies','replaced','vacant','matrices','alive','lineages','activity','ovi']:
    def value(seed, arm):
        if label=='vacant':
            return (delta(seed,arm,400,'copies',100)-delta(seed,arm,400,'replaced',100))/2
        if label in ('copies','replaced'):
            return delta(seed,arm,400,label,100)/2
        return float(runs[seed,arm][400][label])
    a,b = [[value(s,arm) for s in seeds] for arm in arms]
    d = [x-y for x,y in zip(a,b)]
    print(label, 'means', mean(a),mean(b),'medians',median(a),median(b),
          'median difference',median(d),'wins',sum(x>0 for x in d),'ties',d.count(0))
for arm in arms:
    total = sum(delta(s,arm,400,'copies',100) for s in seeds)
    repl = sum(delta(s,arm,400,'replaced',100) for s in seeds)
    print(arm, 'late total/replaced',total,repl,repl/total)
    for s in flat:
        print(s,arm,'last 2 vacant',*[delta(s,arm,t)-delta(s,arm,t,'replaced') for t in (350,400)])
with (base/'controller.csv').open() as f:
    data=list(csv.DictReader(f))
for arm in ('same','rotated','aligned'):
    rows = [r for r in data if r['arm']==arm]
    assert len(rows)==12
    fields = list(rows[0])[2:-1]
    print(arm,{k:sum(int(r[k]) for r in rows) for k in fields},'average movement',mean(float(r['mean_abs_change']) for r in rows))
    if arm!='same':
        ref = {r['cluster']:int(r['new_both']) for r in data if r['arm']=='same'}
        print('same wins, ties',sum(ref[r['cluster']]>int(r['new_both']) for r in rows),sum(ref[r['cluster']]==int(r['new_both']) for r in rows))

with (base/'worlds.csv').open() as f:
    outcomes = list(csv.DictReader(f))
assert len(outcomes)==50
for k in ('first_vs_parent','second_vs_parent','both_vs_parent','both_vs_second'):
    print(k, 'diverged', sum(x[k]!='none' for x in outcomes))
for seed in ('73101','73102'):
    batch=[r for r in outcomes if r['seed']==seed]
    print(seed, 'unique worlds',len({r['hash_'+k] for r in batch for k in ('parent','first','second','both')}))
    print('both differed from parent and second',sum(r['both_vs_parent']!='none' and r['both_vs_second']!='none' for r in batch))
    print('both single edits silent, pair changed',[(r['cluster'],r['slot1'],r['slot2'],r['both_vs_parent']) for r in batch if r['second_vs_parent']==r['first_vs_parent']=='none' and r['both_vs_parent']!='none'])
    print('mass above both',sum(int(r['mass_both'])>max(int(r['mass_parent']),int(r['mass_second'])) for r in batch))

def route_key(r):
    return tuple(r[k] for k in ('cluster','arm','slot1','d1','slot2','d2'))

groups = defaultdict(list)
for row in outcomes:
    groups[route_key(row)].append(row)
assert len(groups)==25 and all({r['seed'] for r in group}=={'73101','73102'} for group in groups.values())
for key, group in groups.items():
    if all(r['first_vs_parent']=='none' and r['both_vs_parent']!='none'
           and r['both_vs_second']!='none' for r in group):
        print('trajectory interaction on both seeds:', *key)
