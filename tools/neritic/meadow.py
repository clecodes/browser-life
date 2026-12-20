"""Audit the matched Meadow records. Pass --replay to compare fresh Node output."""
from pathlib import Path
from statistics import mean
from concurrent.futures import ThreadPoolExecutor
from subprocess import check_output
import json
import sys

ROOT = Path(__file__).resolve().parents[2]
NAMES = "glass buffer groves glassGroves even silent silentFree keep release".split()
DAY = 960
panel = (ROOT / "docs/neritic/data/61.jsonl").read_text().splitlines()
shifted = (ROOT / "docs/neritic/data/61-shift.jsonl").read_text().splitlines()
assert len(panel) == len(shifted) == 8

def replay(item):
    seed, old = item
    script = "meadow" if seed < 6151 else "relocate"
    line = check_output(["node", f"tools/neritic/{script}.ts", str(seed)], cwd=ROOT, text=True)
    assert line.rstrip() == old, seed
    print("Matched", seed, flush=True)

def count(r, key, span=1, start=0):
    return sum(z[key] for z in r["zones"][start:span])

def rate(r):
    n = count(r, "atRisk")
    return DAY * count(r,"productive") / n if n else None

def win(a, b):
    return (count(a,"productive") > count(b,"productive") and
            rate(a) is not None and rate(b) is not None and rate(a) > rate(b))

def interior(r):
    return count(r,"productive",2)

def wall(r):
    return count(r,"exposure",3,2) / count(r,"exposure",3)

def verify(rows, seed):
    assert [r["label"] for r in rows] == NAMES
    for r in rows:
        assert r["seed"] == seed
        pulse = r["label"] in ("keep","release")
        initial, final, charge, light, spent, energy = r["balance"]
        assert initial == final == 546 and charge == 47700 and charge + light == spent + energy
        assert r["end"] == (16640 if pulse else 23040)
        assert r["bound"] - r["removed"] - r["released"] in range(100)
        for day, c in enumerate(r["census"],1):
            assert c[0] == day and c[1] == 72 + c[3] - c[4] and 0 <= c[5] <= 99
        if pulse:
            assert r["supply"] == light
            continue
        assert len(r["census"]) == 24
        assert r["census"][-1][5] == r["bound"] - r["removed"]
        assert [count(r,k,3) for k in ("births","deaths")] == [r["census"][-1][i] - r["census"][15][i] for i in (3,4)]
        assert [count(r,k,3) for k in ("meals","grazed")] == [sum(c[i] for c in r["census"][16:]) for i in (6,7)]
        assert len(r["grades"]) == r["census"][21][3] - r["census"][15][3]
        assert len({b[1] for b in r["grades"]}) == len(r["grades"])
        for born,child,parent,place,root,gen,again in r["grades"]:
            assert 16*DAY < born <= 22*DAY and (not again or born < again <= born + 2*DAY)
            assert child > parent and place in range(3) and 1 <= root <= 72 and gen > 0
        for i,z in enumerate(r["zones"]):
            entrants = [b for b in r["grades"] if b[3] == i]
            assert len(entrants) == z["entrants"] and sum(bool(b[6]) for b in entrants) == z["productive"]
    assert len({rows[i]["before"] for i in [2,7,8]}) == 1
    assert rows[8]["released"] > 0

def relocation(seed, rows):
    assert [r["shift"] for r in rows] == [-480, 480]
    passed = True
    for planted, r in enumerate(rows):
        initial, final, charge, light, spent, energy = r["balance"]
        assert initial == final == 546 and charge == 47700 and charge + light == spent + energy
        assert r["seed"] == seed
        ids = set()
        n, successes = [0,0], [0,0]
        for child, born, site, x, y, root, again in r["cohort"]:
            assert child not in ids and 1 <= root <= 72
            ids.add(child)
            assert 16*DAY < born <= 22*DAY and (not again or born < again <= born + 2*DAY)
            assert 512 <= y < 1792 and 512 <= x < 6144
            assert [int(x >= c) for c in (1216,3328,5440) if c-960 <= x < c+960] == [site]
            n[site] += 1
            successes[site] += bool(again)
        assert n == r["entrants"] and successes == r["successful"]
        other = 1 - planted
        e = r["exposure"]
        if (min(e) <= 0 or successes[planted] <= successes[other] or
                successes[planted]*e[other] <= successes[other]*e[planted]):
            passed = False
    print(seed, *[r["successful"] for r in rows], passed)
    return passed

if __name__ == "__main__":
    screens = []
    data = [json.loads(s) for s in panel]
    print("seed  productive (buffer: rooted/free, glass: rooted/free)  interior (rooted/free/even)  dark births (grove + interior)  screens")
    for seed, rows in enumerate(data,6101):
        verify(rows,seed)
        glass,free,grove,hard,even,still,stillfree,keep,loose = rows
        flags = [wall(glass)-wall(free)>=.05 and glass["edge"]-free["edge"]>=.05,
                 win(grove,free),win(hard,glass),win(grove,free) and win(hard,glass),
                 interior(grove)>max(interior(free),interior(even)),
                 all(count(keep,"births",k)>count(loose,"births",k) for k in (1,2)),
                 win(still,stillfree)]
        screens.append(flags)
        print(seed, [count(r,"productive") for r in [grove,free,hard,glass]],
              [interior(r) for r in [grove,free,even]],[[count(r,"births",k) for r in [keep,loose]] for k in (1,2)], list(map(int,flags)))
    print("wins: boundary, buffer, glass, both, interior, pulse, silent", list(map(sum,zip(*screens))))
    for group in zip(*data):
        def avg(f):
            return round(mean(f(r) for r in group),4)
        print(group[0]["label"],"edge (cells, dye)",avg(wall),avg(lambda r:r["edge"]),
            "impacts/100 cell days (interior, edge)",[avg(lambda r:100*DAY*count(r,"impacts",stop,start)/count(r,"exposure",stop,start)) for start,stop in [(0,2),(2,3)]])
        print("  held / ripe / mass / input / labels",*[avg(lambda r:r[k]) for k in ("held","ripe","mass")],avg(lambda r:r["balance"][3]),avg(lambda r:r["census"][-1][2]))
        print("  zone means (groves, other interior, edge)",{k:[avg(lambda r:r["zones"][i][k]) for i in range(3)] for k in ("meals","grazed","births","productive")})
        if group[0]["end"]==24*DAY:
            print("  productive per 100 cell-days",avg(lambda r:rate(r)*100),"total productive",avg(lambda r:count(r,"productive",3)))
    print("placement: successful buds [left, right] under left and right planting")
    print("reversals", sum(relocation(s,json.loads(line)) for s,line in enumerate(shifted,6151)))
    if "--replay" in sys.argv:
        with ThreadPoolExecutor(max_workers=4) as executor:
            list(executor.map(replay, [*enumerate(panel,6101), *enumerate(shifted,6151)]))
