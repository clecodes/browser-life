"""Recompute primary long-run comparisons with paired seeds, including ties."""
import json
from pathlib import Path
from statistics import mean
root = Path("docs/neritic/data")
def rows(name):
    with (root / (name + ".jsonl")).open() as f:
        return [json.loads(line) for line in f]
def show(label, a, b=None):
    wins = f", {sum(y>x for x,y in zip(a,b))} live wins" if b is not None else ""
    print(label, [round(k,4) for k in a], "mean", round(mean(a),4), wins)
data = rows("10")
def get(arm):
    return sorted([r for r in data if r["arm"] == arm], key=lambda r:r["seed"])
for q in range(4):
    print("quarter",q+1)
    for k in ("births","fresh","eligible","productive","forms","minFamilies"):
        print(k,round(mean(r["quarter"][q][k] for r in get("live")),3))
for arm in ["live","off","clone","redraw","instant","scramble"]:
    show(arm,[r["quarter"][-1]["births"] for r in get(arm)],[r["quarter"][-1]["births"] for r in get("live")])
show("peak generation",[r["high"] for r in get("live")])
def garden(arm,rule):
    return [r["gardens"][rule]["mean"] for r in get(arm)]
for r in ("live","off","instant","scramble"):
    show("garden "+r,garden("live",r),garden("live","live"))
show("instant pool",garden("instant","instant"),garden("live","live"))
for experiment in ["reset","sensory"]:
    if (root/(experiment+".jsonl")).exists():
        for p in zip(*(x["comparisons"] for x in rows(experiment))):
            show(p[0]["trait"],[k["share"] for k in p])
            print("majority by mean",sum(k["share"]>.5 for k in p),
                  "in both placements",sum(min(q["share"] for q in k["pairs"])>.5 for k in p))
print("Overnight",rows("overnight")[0]["quarter"])
if (root/"habitat.jsonl").exists():
    for arm in ("live", "off", "clone", "overnight"):
        sample = [r for r in rows("habitat") if ("overnight" if r["seed"] == 1 else r["arm"]) == arm]
        for metric in ("occupancy","meals","births"):
            for window in range(4):
                counts = [r["quarter"][window][metric] for r in sample]
                bins = [[100*x/sum(row) for x in row] for row in counts if sum(row)]
                print(arm,metric,window+1,len(bins),[round(mean(xs),2) for xs in zip(*bins)])
