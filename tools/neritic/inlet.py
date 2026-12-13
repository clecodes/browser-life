from pathlib import Path
from statistics import mean
import json,sys
def read(n):
    for line in Path(f"docs/neritic/data/{n}.jsonl").read_text().splitlines():
        yield {r['arm']:r for r in json.loads(line)}
def gates(n,a):
    l,o=a["live"],a["off"]
    if n==28:
        return [l['count']>0]+[all((l[p] or 0)>(a[k][p] or 0) for k in ('off','permute'))for p in ('lateBirths','stock','delayed','held')]
    if n==27:
        b=a["masked"]
        def tail(r):return min([min(c[0],c[2])/max(1,sum(c)) for c in r['classes']])
        return [all(min(c[0],c[2])>=2 for c in l['classes']),tail(l)>tail(b),l['stock']>a['half']['stock'],all(l['pure'][j] and b['pure'][j] and l['through'][j]*b['pure'][j]>b['through'][j]*l['pure'][j] for j in range(2))]
    if n==26:
        return [all((l[p] or 0)>(a[k][p] or 0) for p in ('band','bandPace')) and l['stock']>=.8*a[k]['stock'] for k in ('drift','level','flip')]
    if n==25:
        return [all((a[j][p] or 0)>(a[k][p] or 0) for j in ('live','reverse')) for k in ('sealed','random') for p in ('growRate','stock')]+[min(a[j]['lateBirths'] for j in ('live','reverse'))>=.7*o['lateBirths']]
    if n==24:
        f=a['foreign']
        return [l['relays']>=3,(l['relayRate'] or 0)>(f['relayRate'] or 0),(l['conditional'] or 0)>(f['conditional'] or 0),l['lateBirths']>=.8*o['lateBirths'],(a['wash']['curve'] or 0)-(a['neutral']['curve'] or 0)>.05,(a['neutral']['curve'] or 0)-(a['wash']['curve'] or 0)>.05]
    if n==23:
        return [l['beyond']>=20]+[all(l[p]>a[k][p] for k in ('fixed','off','straight')) for p in ('lateMeals','pace','growRate')]
    if n==22:
        m=a["molt"]
        return [l["kept"]==l["births"],l["again"]>=10 and l["rate"]>m["rate"] and l["lateBirths"]>=.8*m["lateBirths"],l["growRate"]>m["growRate"],l["living"]>m["living"]]
    if n==21:
        return [l["guess"],l["built"],l["twice"] and all(not a[k]["twice"] for k in ("off","redraw","rotate")),l["mechanical"]]
if __name__=="__main__":
    n=int(sys.argv[1])
    rows=list(read(n))
    for k in rows[0]:
        print(k,*[p+"="+str(round(mean(v),4) if (v:=[a[k][p] for a in rows if a[k].get(p)!=None]) else '-') for p in sys.argv[2:]])
    g=[gates(n,a) for a in rows]
    print(g, [sum(c) for c in zip(*g)])
    for a in rows: print(a['live']['seed'],str(a['live']['moments'])[:104])
