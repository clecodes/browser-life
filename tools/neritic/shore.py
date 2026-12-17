import json,sys,statistics as st
data=[json.loads(line) for line in open(f'docs/neritic/data/{sys.argv[1]}.jsonl')]
cols=sys.argv[2:] or ['bed','lateBirths','count','high','home','upper','recovered','roots']
for c in zip(*data):
 print(c[0]['arm'],*[k+'='+str(round(st.mean(v),4) if (v:=[r[k] for r in c if r.get(k)!=None]) else '-') for k in cols])
for k in cols[:2]:
 print(k,[[r.get(k) for r in rows] for rows in data])
print('events',data[0][0]['events'])
