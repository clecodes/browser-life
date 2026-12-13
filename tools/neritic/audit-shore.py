"""Validate all archived second-programme observations without simulating."""
import json
from pathlib import Path
from collections import Counter

folder = Path(__file__).resolve().parents[2] / "docs/neritic/data"
counts = Counter()
for panel in [*(str(i) for i in range(11,21)), "second-watch"]:
    path = folder / (panel + ".jsonl")
    if not path.exists():
        print("Missing", panel)
        continue
    seen = set()
    for line in path.open():
        rows = json.loads(line)
        assert rows[0]["arm"] == "live"
        assert len({r["seed"] for r in rows}) == 1
        assert len({r["initial"] for r in rows}) == 1
        assert len({r["remaining"] + r["spent"] - r["fixed"] for r in rows}) == 1
        if panel == "19":
            a,b = rows[-2:]
            assert a['arm'] == "sham" and b['arm'] == "shamSwap"
            assert a['digest'] == b['digest']
            assert a['tracks'] == [list(reversed(t)) for t in b['tracks']]
        for r in rows:
            key = (r["seed"], r["arm"])
            assert key not in seen and len(r["digest"]) == 64
            seen.add(key)
            assert r["round"] == (20 if panel == "second-watch" else int(panel))
            assert r["initial"] == r["final"]
            assert sum(r["born"]) == r["lateBirths"]
            assert sum(r["meals"]) == sum(r["foods"].values())
            assert len(r["census"]) == r["days"]
            prev = [0, 36, 36, 0, 0, 0]
            for day, row in enumerate(r["census"], 1):
                t,n,f,b,d,g,shapes,bed = row[:8]
                assert day == t and n == 36 + b - d and n >= f >= 0
                assert (n == 0) == (f == 0)
                assert f <= prev[2] and all(row[i] >= prev[i] for i in [3,4,5])
                assert 0 <= shapes <= n and (bed is None or 0 <= bed <= 1)
                prev = row
            assert [n,b,d,g] == [r[k] for k in ("count","births","deaths","high")]
            if r["days"] % 4 == 0:
                assert b - r["census"][3*t//4-1][3] == r["lateBirths"]
            counts.update(runs=1, days=t, births=b, deaths=d)
    print(panel, len(seen))
print(dict(counts))
