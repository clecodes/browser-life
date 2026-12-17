"""Cross-check complete archived outputs without rerunning the physics."""
import json
from pathlib import Path

data = Path(__file__).resolve().parents[2] / "docs/neritic/data"
runs = days = 0
def rows(name):
    return [json.loads(s) for s in (data / (str(name)+".jsonl")).read_text().splitlines()]

def check(r):
    global runs, days
    runs += 1
    days += len(r["census"])
    if "initial" in r:
        assert r["initial"] == r["matter"]
        assert r["charge"] + r["fixed"] == r["spent"] + r["remaining"]
        return
    initial, matter, charge, light, spent, fuel = r["balance"]
    assert initial == matter == 546 and charge+light == spent+fuel
    assert len(r["census"]) == r["days"]
    for i, c in enumerate(r["census"]):
        assert c[0] == i+1 and 72+c[3]-c[4] == c[1] == sum(c[6:11])
    assert c[3] == len(r["events"]) and c[1] == len(r["last"])
    assert sum(3+p[5] for p in r["last"]) + c[11]+3*c[12] == 546
    assert c[13:] == [spent,light]
    ids = {p[0]:p for p in r["last"]}
    assert len(ids) == c[1]
    for aid,p in ids.items():
        assert len(p[10]) <= 3 and all(aid in ids[b][10] for b in p[10])
    for j,e in enumerate(r["events"]):
        assert e[1] < e[2] == j+73

for n in range(41,51):
    panel = rows(n)
    assert len(panel)==4
    for i, row in enumerate(panel):
        assert [r["arm"] for r in row]==["live","off","clone","redraw"]
        assert all(r["seed"]==n*100+i+1 for r in row)
        if n in (41,43,50):
            assert len({r["state" if n==41 else "fork"] for r in row})==1
        for r in row:
            check(r)
for name in ("48-detached","50-clear","fifth-watch"):
    for row in rows(name):
        assert len(row)==1
        check(row[0])
for block in rows("50-gardens"):
    for r in block["runs"]:
        runs += 1
        days += r["records"][-1][0]
        m1,m2,e1,s,h,e2 = r["balance"]
        assert m1==m2==546 and e1+s==h+e2
        assert abs(r["lateShare"]-sum(a[4] for a in r["records"][-3:])/sum(a[1] for a in r["records"][-3:])) < 1e-9
print(runs,"runs",days,"days",960*days,"steps")
