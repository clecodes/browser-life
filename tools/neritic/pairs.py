"""Count joint tests with seeds kept together. Run after the numbered panel."""
import json
import sys
from pathlib import Path
def read(n):
    for line in Path(f'docs/neritic/data/{n}.jsonl').read_text().splitlines():
        yield {r['arm']: r for r in json.loads(line)}
def near(a,b):
    return b>0 and abs(a-b)<=.2*b
def tests(n,a):
    l,o=a['live'],a['off']
    if n==20:
        q=l["quarters"]; end=q[-1]
        def ahead(index):
            other=a["permute"]["quarters"][-1]['groups']
            gap=0
            for k,x in end["groups"].items():
                if k in other:
                    y=other[k]
                    gap+=min(x[0],y[0])*(x[index]/x[0]-y[index]/y[0])
            return gap>0
        return [l['census'][-1][2]>=2, all(b[3]>a[3] for a,b in zip(l['census'][-8:],l['census'][-7:])),end['fresh']>0 and end['fresh']*2>=q[0]['fresh'],l['lateBirths']>o['lateBirths'] and end['mixed']>o['quarters'][-1]['mixed'],ahead(1) and ahead(2),any(w['found'] for w in map(json.loads,Path('docs/neritic/data/witness.jsonl').read_text().splitlines()) if w['seed']==l['seed'])]
    if n==19:
        def beat(r):
            return r["descendants"]>0 and all(x[0][1]>x[1][1] for x in r["tracks"][-3:])
        def level(row):
            count=sum(a[0] for a in row)
            return count,sum(a[3] for a in row)/max(1,count)
        def steady(r):
            return all(near(x,y) for a in r["tracks"][-3:-1] for x,y in zip(level(a),level(r["tracks"][-1])))
        def pair(x,y):
            return beat(a[x]) and beat(a[y])
        return [pair("live","off"),pair("clone","redraw"),pair("sham","shamSwap"),all(steady(a[k]) and beat(a[k]) for k in ("live","off","clone","redraw"))]
    if n==18:
        def beat(keys):
            return all((l['returnRate'] or 0)>(a[k]['returnRate'] or 0) for k in keys)
        return [l["fed"]>=5 and beat(['neutral','scrambled']) and l['lateBirths']>=.8*o['lateBirths'],l["twice"]>0,(l["response"] or 0)>max(0,a["redraw"]["response"] or 0) and beat(['positive','negative'])]
    if n==17:
        pad=a['pad']
        return [l["builders"]>=10 and l["regrown"]>=3 and l["relay"]>=3,l['lateBirths']>max(o['lateBirths'],a['cleave']['lateBirths']),near(l['construction'],pad['construction']) and l["regrown"]>pad["regrown"] and (l["relayRate"] or 0)>(pad["relayRate"] or 0)]
    if n==16:
        def edge(d):
            gap=0
            for k,(x,a) in l["risk"].items():
                y,b=d["risk"].get(k,[0,0])
                if k[-1]!='0' and x and y:
                    gap+=min(x,y)*(a/x-b/y)
            return gap>0
        return [(l["internalRate"] or 0)>=.1 and l["fertileInside"]>=3,l["lateBirths"]>o["lateBirths"]/2 and all((l["internalRate"] or 0)>(a[k]["internalRate"] or 0) for k in ["sham","age","random"]),all(edge(a[k]) for k in ["sham","random"])]
    if n==15:
        d=a['replay']
        return [l['fertile']>=10 and l['high']>=3 and min(l['midBirths'],l['lateBirths'])>0,l['lateBirths']>d['lateBirths'],near(d['breaks'],l['breaks']) and near(d['ageMatches'],l['breaks'])]
    if n==14:
        return [l['bendOnly']>=20 and all(l['leaf']>a[k]['leaf'] and l['lateBirths']>a[k]['lateBirths'] for k in ['off','linear']),all(l['perDay']>a[k]['perDay'] for k in ['clone','redraw','linear'])]
    if n==13:
        d=a["straight"]
        return [l['varied']==4 and l["faithful"]>=3,l['lateBirths']>a["fixed"]["lateBirths"] and l['lateBirths']>d["lateBirths"],l['straight']>d["straight"] and l["faithful"]>d["faithful"]]
    if n==12:
        f=a['floor']
        match=near(l['assim'],f['assim']) and near(l['count'],f['count'])
        return [l['upper']-o['upper']>=.1 and l['upperBirths']>o['upperBirths'] and l['lateBirths']>=.8*o['lateBirths'],
                l['highEaten']>f['highEaten'] and l['upperBirths']>f['upperBirths'],
                match,match and l['upperRate']>f['upperRate']]
    if n==11:
        return [l['bed']<=a[k]['bed']-.05 and l['lateBirths']>=.8*a[k]['lateBirths'] if a[k]['bed']!=None else False for k in ['off','cap','still']]
if __name__=='__main__':
    n=int(sys.argv[1])
    rows=[tests(n,x) for x in read(n)]
    print(rows, [sum(col) for col in zip(*rows)])
