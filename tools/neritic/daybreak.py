"""Finite-horizon paired screens and the first productive observation of each path."""
import json
from pathlib import Path
from statistics import mean

data=Path(__file__).resolve().parents[2]/'docs/neritic/data'

def read(name):
    return [json.loads(l) for l in (data/(name+'.jsonl')).read_text().splitlines()]

def paths(r):
    # Each child joins once. A path is scored by its end cell birth, not by observing its parent's phenotype again.
    births={p[2]:p for p in r['events'] if p[0]>12*960}
    parents={p[1] for p in births.values() if p[1] in births and p[0]-births[p[1]][0]<=4*960}
    n=(r['days']-16)//8
    windows=[[0,0,0] for _ in range(n)]
    seen=set()
    for end in births.values():
        if end[0]>(r['days']-4)*960: continue
        mid=births.get(end[1])
        start=mid and births.get(mid[1])
        if not start: continue
        w=windows[(end[0]-1-12*960)//(960*8)]
        w[0]+=1
        if end[2] not in parents: continue
        w[1]+=1
        k=tuple((e[4],e[10]) for e in (start,mid,end))
        w[2]+=int(k not in seen)
        seen.add(k)
    return windows

for row,twin in zip(read('50'),read('50-clear')):
    a,s,f,d=row
    c=a['census']
    assert c[:24]==twin[0]['census'][:24] and a['seed']==twin[0]['seed']
    passed=(min(k[2] for k in c[36:])>=3 and c[25][1]<=.8*twin[0]['census'][25][1] and
            c[35][1]>=.8*c[23][1] and min(a['late']['born'],a['late']['died'],a['interior'],a['stable'])>0)
    gain=all(a['late'][col]>z['late'][col] for z in (s,d) for col in ('mass','born'))
    print(a['seed'],bool(passed),gain,'live and frozen paths',paths(a),paths(f))

print('watch',paths(read('fifth-watch')[0][0]))
gardens=read('50-gardens')
for kind in ('equal','open','close'):
    group=[r for src in gardens for r in src['runs'] if r['mode']==kind]
    print(kind,'range',min(r['lateShare'] for r in group),max(r['lateShare'] for r in group),'means',
          mean(r['startShare'] for r in group),mean(r['lateShare'] for r in group),'gains',
          sum(r['lateShare']>r['startShare'] for r in group),'no tagged mass',sum(not r['finalShare'] for r in group))
    if kind=='equal':
        print('grandchild leads',sum(r['grandchildren']>r['otherGrandchildren'] for r in group))
