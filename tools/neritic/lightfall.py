"""Recompute the Lightfall comparisons and chronological record totals."""
import json
from pathlib import Path
from statistics import mean
from collections import Counter
from math import comb
from inlet import read, gates


def summary(r):
    size = r["days"] * 960 // 4
    records = r["records"]
    by_id = {x["id"]: x for x in records}
    assert len(by_id) == len(records) == r["births"]
    def grown(x):
        return "cut" in x and x["length"] > len(x["key"]) and x["cut"] <= x["tick"] + 3840
    candidate = []
    seen = {"M" * k for k in range(2, 5)}
    for x in records:
        assert x["eligible"] == ((x["tick"] - 1) % size < size - 3840)
        assert x["novel"] == (x["key"] not in seen)
        seen.add(x["key"])
        if "next" in x:
            y = by_id[x["next"]]
            assert (x["cut"],x["id"],x["family"]) == (y["tick"],y["parent"],y["family"])
            if not x["before"] and grown(x) and grown(y):
                z = by_id[y["next"]]
                if x["key"] == y["key"] == z["key"]:
                    candidate.append([x["id"],y["id"],z["id"]])
    assert candidate == r["serial"]
    for j, q in enumerate(r["quarters"]):
        rows = [x for x in records if (x["tick"]-1) // size == j]
        valid = [x for x in rows if x["eligible"]]
        parents = [x for x in valid if grown(x)]
        assert (len(rows), len(valid), len(parents), sum(x["novel"] for x in parents),
                len({x["key"] for x in parents})) == tuple(q[k] for k in ["released","eligible","qualified","novel","forms"])
        for k, entrants, qualified, novel in q["byLength"]:
            assert sum(len(x["key"])==k for x in valid) == entrants
            of_length = [x for x in parents if len(x["key"]) == k]
            assert len(of_length) == qualified and sum(x["novel"] for x in of_length) == novel
    a = r["optical"]
    assert 0 <= r["solar"] <= a["potential"] - a["clipped"]
    print(r["seed"], r["arm"], r["count"], r["census"][-1][2], r["lateBirths"],
          round(r["stock"],1), r["bed"], r["serial"][:2],
          " ".join(f'{s["novel"]}/{s["qualified"]}({s["forms"]})' for s in r["quarters"]))


rows = list(read(30))
for row in rows:
    assert row["live"]["census"][:12] == row["wash"]["census"][:12]
    print("Gate", *map(int, gates(30, row)))
    for record in row.values():
        summary(record)
for arm in rows[0]:
    arm_rows = [row[arm] for row in rows]
    def pooled(num, den):
        return sum(x["optical"][num] for x in arm_rows)/sum(x["optical"][den] for x in arm_rows)
    print(arm, "last-quarter mean form count", mean(x["quarters"][-1]["forms"] for x in arm_rows),
          "pooled fractions outside, crowded, cap, refused", *(round(pooled(n,d),5) for n,d in [
              ("remote","green"),("crowded","cells"),("capped","visits"),("clipped","potential")]))
summary(json.loads(Path("docs/neritic/data/third-watch.jsonl").read_text())[0])

# Same length and green sequence. Weight joint strata by the smaller number
# of opportunities, so prolific arms do not dominate the comparison.
def groups(r, quarter=3):
    count=Counter()
    good=Counter()
    fresh=Counter()
    size=r["tick"]//4
    for x in r["records"]:
        if (x["tick"]-1)//size!=quarter or not x["eligible"]:
            continue
        key=tuple((ord(c)-65)%5 for c in x["key"])
        count[key]+=1
        if x.get("length",0)>len(key) and x["cut"]-x["tick"]<=3840:
            good[key]+=1
            if x["novel"] and not x["before"]:
                fresh[key]+=1
    return count,good,fresh
for row in rows:
    for arm in ["off","wash","shuffle"]:
        left,g,f=groups(row["live"])
        right,h,b=groups(row[arm])
        w=left & right
        def standardized(x,t):
            return round(sum(x[k]/t[k]*v for k,v in w.items())/sum(w.values()),4) if w else None
        print(row["live"]["seed"],arm,len(w),sum(w.values()), "recut",standardized(g,left),standardized(h,right),
              "new after day 12",standardized(f,left),standardized(b,right))

# Post hoc. At equal effort, how many distinct complete keys would an
# eight-parent sample contain? Sample without replacement inside each tank.
def rarefy(r, size):
    counts=Counter(x["key"] for x in r["records"]
                   if x["tick"] > r["tick"]*.75 and x["eligible"]
                   and x.get("length",0)>len(x["key"])
                   and x["cut"]-x["tick"]<=3840)
    total=sum(counts.values())
    if total<size:
        return None
    return sum(1-comb(total-n,size)/comb(total,size) for n in counts.values())
for arm in rows[0]:
    print("Expected forms among eight",arm,[round(rarefy(row[arm],8),3) if rarefy(row[arm],8) else None for row in rows])
