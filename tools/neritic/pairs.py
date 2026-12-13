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
