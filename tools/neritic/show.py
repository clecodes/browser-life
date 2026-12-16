import sys,json,statistics as st
r=int(sys.argv[1])
t=[json.loads(line) for line in open(f'docs/neritic/data/{r:02}.jsonl')]
for i,p in enumerate(zip(*t)):
 print(p[0]['mode'],*['%s %s'%(k,round(st.mean(v[k] for v in p),5)) for k in sys.argv[2:] or ['births','deaths','highest','depart','height','cov']])
 if not i:
  print('seed • event • changed • late • eligible • cov • last day • metric')
  for v in p:print(v['seed'],v['bud'],v['edits'],v['late'],v['eligible'],v['cov'],v['census'][-1],v.get('score',''))
for k in sys.argv[2:3] or ['cov']:
 print('paired wins',k,[sum(p[0][k]>q[k] for p,q in zip(t,c)) for c in list(zip(*t))[1:]])
