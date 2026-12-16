"""Check all completed panels in the third field kit, including all extinct tanks."""
from pathlib import Path
from hashlib import sha256
import json
import sys

root = Path("docs/neritic")
files = [str(i) for i in range(21, 31)] + ["third-watch"]
records = 0
for name in sys.argv[1:] or files:
    source = root / "data" / (name + ".jsonl")
    watch = name == "third-watch"
    index = 30 if watch else int(name)
    rows = [json.loads(line) for line in source.read_text().splitlines()]
    assert len(rows) == (1 if watch else 4), name
    arms = [r["arm"] for r in rows[0]]
    assert len(set(arms)) == len(arms) and arms[0] == "live"
    durations = set()
    for seed, row in enumerate(rows, index * 100 + 1):
        assert [r["arm"] for r in row] == arms
        totals = set()
        for r in row:
            assert r["round"] == index and r["seed"] == (1 if watch else seed)
            assert r["tick"] == 960 * r["days"]
            durations.add(r["days"])
            totals.add((r["initial"], r["charge"]))
            assert r["initial"] == r["final"]
            assert r["charge"] + r["fixed"] == r["spent"] + r["remaining"]
            assert len(r["digest"]) == 64 and len(bytes.fromhex(r["digest"])) == 32
            assert len(r["census"]) == r["days"]
            parents, deaths, generation, families = 0, 0, 0, 36
            for day, snap in enumerate(r["census"], 1):
                d, count, f, b, lost, high, forms, bottom = snap
                assert day == d and count == 36 + b - lost
                assert b >= parents and lost >= deaths and generation <= high
                assert 0 <= f <= min(count, families) and 0 <= forms <= count
                assert bottom is None or 0 <= bottom <= 1
                parents, deaths, generation, families = b, lost, high, f
            assert (parents, deaths, count) == (r["births"], r["deaths"], r["count"])
            assert r["lateBirths"] == parents - r["census"][r["days"] * 3 // 4 - 1][3]
            if index >= 22:
                assert r["entries"] >= r["again"] >= r["rebuilt"]
                if not (index == 22 and r["arm"] in {"molt", "off"}):
                    assert r["kept"] == parents
            if index >= 24:
                assert r["starts"] >= r["bent"] >= r["bridges"] >= r["relays"]
            if index >= 28:
                assert sum(record[0] for record in r["bins"]) == r["entries"]
                for n, mass, endowment, meals, work, again, alive, kept in r["bins"]:
                    assert min(n, mass, endowment, meals, work, again, alive, kept) >= 0
                    assert max(again, alive) <= n and kept <= mass
            records += 1
        assert len(totals) == 1, seed
    assert len(durations) == 1
    print(name, len(arms), "arms", next(iter(durations)), "days", sha256(source.read_bytes()).hexdigest()[:12])
print("Checked", records, "rows")
