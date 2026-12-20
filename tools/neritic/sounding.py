"""Recompute VI's final two matched screens and daily morphology statistics."""
import json
from statistics import mean
from pathlib import Path

root = Path(__file__).resolve().parents[2] / "docs/neritic/data"

def panel(name):
    return [json.loads(line) for line in (root / (name + ".jsonl")).read_text().splitlines()]

def active(r):
    g = r["late"]["log"]
    return 1 - g.get("idle", 0)/g["exposure"] if g["exposure"] else 0

def paths(r):
    born = {}
    doubled = set()
    for row in r["events"]:
        t, p, c = row[:3]
        if t <= 24*960:
            continue
        born[c] = (p, row[12])
        if p in born and row[12] and born[p][1] == row[12]:
            parent = born[p][0]
            if parent in born and born[parent][1] == row[12]:
                doubled.add(parent)
    return len(doubled)

def diversity(r):
    keys = set()
    quarters = []
    days = r["days"] // 4
    for i in range(4):
        forms = r["designs"][days*i:days*(i+1)]
        observed = {form for day in forms for form in day}
        quarters.append((round(mean(len(set(day)) for day in forms),2),len(observed - keys),max((len(f)//2 for f in observed),default=0)))
        keys.update(observed)
    return quarters

def contest(rows):
    wins = []
    for run in rows:
        assert run["n"] and run["samples"] == 96
        wins.append((run["mass"][1]-run["mass"][0])/(run["n"] * run["samples"]))
    return wins

if __name__ == "__main__":
    totals = [0]*6
    complete = challenges = 0
    groups = panel("60")
    for arms, games in zip(groups, panel("60-contest"), strict=True):
        a, b, c, d = arms
        assert len(set(r["fork"] for r in arms)) == 1
        assert len(set(r["common"] for r in games)) == 1
        assert all(r["seed"] == a["seed"] for r in games)
        assert [(x["strip"],x["flip"]) for x in games] == [(True,0),(True,1),(False,0),(False,1)]
        assert all(r["balance"][0]==r["balance"][1]==546 and sum(r["balance"][2:4])==sum(r["balance"][4:]) for r in games)
        f, g, h = (r["twin"] for r in (a,b,d))
        for r in (f,g,h):
            assert all(e[3]==e[4] and e[9]==e[10] and e[11]==e[12] for e in r["events"] if e[0]>23040)
        tests = [active(a)>active(b),active(a)>active(d),active(f)>active(g),active(f)>active(h),a["late"]["mass"]>c["late"]["mass"]]
        totals = [v+t for v,t in zip(totals,tests+[all(tests)])]
        delta = contest(games)
        challenges += all(delta[i]>max(0,delta[i+2]) for i in (0,1))
        complete += sum(v>0 for v in delta[:2])
        print(a["seed"], "shares",*[round(active(r),3) for r in (a,b,d,f,g,h)], "mass",round(a["late"]["mass"]-c["late"]["mass"],2), "contest",*[round(x,2) for x in delta], "families",a["census"][-1][2], "paths",paths(a),paths(f))
    print("screen and all", totals, "paired challenge wins",challenges,"placements above zero",complete)
    for arm in zip(*groups):
        print(arm[0]["arm"],"mean mass, births, deaths, paths",*[round(mean(xs),2) for xs in zip(*[(r["late"]["mass"],r["late"]["born"],r["late"]["died"],paths(r)) for r in arm])])
    for i in range(4):
        print("Q",i+1,"means for daily forms, firsts and max size",*[round(mean(xs),2) for xs in zip(*(diversity(row[0])[i] for row in groups))])
    w = panel("sixth-watch")[0][0]
    print("watch",w["census"][-1],diversity(w),paths(w))
