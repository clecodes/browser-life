"""Run with Python 3. Raw files sit next to this script."""

import json, random
from pathlib import Path
from statistics import mean


def read(name, start, n):
    rows = [
        json.loads(x)
        for x in Path(__file__).with_name(name + ".jsonl").read_text().splitlines()
    ]
    assert [x["seed"] for x in rows] == list(range(start, start + n))
    return rows


def interval(values):
    rng = random.Random(1771)
    n = len(values)
    boot = sorted(sum(rng.choices(values, k=n)) / n for _ in range(10000))
    return " ".join("%.4f" % v for v in (mean(values), boot[249], boot[9749]))


def groups(data, q):
    result = {}
    for row in data:
        for x in row["arms"]:
            if x["q"] == q:
                result.setdefault(x["name"], {}).setdefault(row["seed"], []).append(x)
    return result


def sumstat(group, key, i):
    return sum(r["scores"][i][key] for r in group)


def score(row, k):
    assert {x["swap"] for x in row} == {True, False} and len(row) == 2
    return sumstat(row, k, 0) / 2 - sumstat(row, k, 1) / 2


def report(group):
    sides = []
    for i in (0, 1):

        def total(key):
            return sum(sumstat(row, key, i) for row in group.values())

        keys = "a b c starts physicalB physicalC lateB lateC short split".split()
        sides.append(
            [total(k) for k in keys]
            + [
                round(total("time") / max(1, total("a")), 1),
                total("paid"),
                total("income"),
                round(1e6 * total("c") / max(1, total("income")), 2),
                total("power"),
            ]
        )
    return sides


confirmed = read("confirmation", 1101, 72)
for q in (45, 72):
    arms = groups(confirmed, q)
    print(
        "Q",
        q,
        "A B C reachedC spatialB spatialC B3000 C3000 C210 splitA meanA paid income C/Mcharge power",
    )
    for name, arm in arms.items():
        print(name, len(arm) * 2, *report(arm))
    small = [row for seed, row in arms["paid"].items() if seed <= 1124]
    print("first 24 paid C", *[sum(sumstat(x, "c", i) for x in small) for i in range(2)])
    if "wake" in arms:
        values = [score(row, "c") for row in arms["wake"].values()]
        print("wake stack win tie loss", [
            sum((d > 0) - (d < 0) == i for d in values) for i in [1, 0, -1]
        ])
    for name in ("wake", "variation"):
        if name in arms:
            print("deltaC per 24", name, interval([score(x, "c") for x in arms[name].values()]))
    paid = arms["paid"]
    for k in ["b", "c", "physicalB", "physicalC", "lateC", "coveredB", "coveredC"]:
        print(
            "delta per 24",
            q,
            k,
            interval([score(x, k) for x in paid.values()]),
            "totals",
            *[sum(sumstat(x, k, i) for x in paid.values()) for i in range(2)],
        )
    for control in ["discard", "off", "reset", "wake"]:
        if control not in arms:
            continue
        ref = arms[control]
        print(
            "interaction",
            control,
            interval([score(row, "c") - score(ref[s], "c") for s, row in paid.items()]),
            "absolute stack",
            interval(
                [
                    (sumstat(row, "c", 0) - sumstat(ref[s], "c", 0)) / 2
                    for s, row in paid.items()
                ]
            ),
        )
    print(
        "stack win tie loss",
        [
            sum((score(r, "c") > 0) - (score(r, "c") < 0) == i for r in paid.values())
            for i in [1, 0, -1]
        ],
    )

challenge = read("challenge", 1801, 48)
for q in (45, 72):
    for name, arm in groups(challenge, q).items():
        sides = report(arm)
        print(
            "challenge",
            q,
            name,
            *(a[:3] + a[4:8] for a in sides),
            "deltaC per 24",
            round(
                (sides[0][2] - sides[1][2] * (4 if name.startswith("alone") else 1))
                / 96,
                4,
            ),
        )

mixture = read("mixture", 1301, 120)
for q in (45, 72):
    for name, arm in groups(mixture, q).items():
        print("mixture deltaC per 24", q, name, interval([score(x, "c") for x in arm.values()]))
        for i in (0, 1):
            size = 6 if i else 27
            all_rows = [x for row in arm.values() for x in row]
            print("mixture", q, name, i, end=" ")
            for j in [0, 1]:
                a = [
                    (x["stack"], v)
                    for x in all_rows
                    for v in x["scores"][i]["traits"][j]
                ]
                print(
                    "BC"[j],
                    [sum(k == rate for k, v in a) for rate in range(5)],
                    "mean absolute change",
                    round(mean(abs(k - v[0] / size) for k, v in a), 3) if a else None,
                    end=" ",
                )
            print()

# Verify the small browser asset against every applicable seed and placement.
charts = json.loads(
    (Path(__file__).resolve().parents[2] / "apps/lab/src/endowment/evidence.json").read_text()
)
for name, rows, calm, paid in [
    ("selected", confirmed, "wake", "paid"),
    ("equal", mixture, "calm", "variation"),
]:
    assert charts[name]["seeds"] == len(rows)
    for j, (q, arm) in enumerate([(45, calm), (45, paid), (72, paid)]):
        pairs = groups(rows, q)[arm]
        assert len(pairs) == len(rows)
        for k in ("c", "coveredC"):
            assert charts[name][k][j] == [
                sum(sumstat(x, k, i) for x in pairs.values()) for i in range(2)
            ]
            print(name, q, arm, k, charts[name][k][j], interval([score(x, k) for x in pairs.values()]))

fleet = read("fleet", 1601, 100)
for q in (45, 72):
    for name, arm in groups(fleet, q).items():
        rows = [x["lines"] for row in arm.values() for x in row]
        print(
            "fleet", q, name, "A", [sum(r[k]["a"] > 0 for r in rows) for k in range(5)]
        )
        for z in ("b", "c"):
            a = [(k, v) for r in rows for k, item in enumerate(r) for v in item[z]]
            print(
                z,
                [sum(k == j for k, v in a) for j in range(5)],
                "mean source, current, absolute change",
                *[
                    round(mean(fn(k, v) for k, v in a), 3) if a else None
                    for fn in (
                        lambda k, v: k,
                        lambda k, v: v[0] / 27,
                        lambda k, v: abs(k - v[0] / 27),
                    )
                ],
                "new, inherited mutations",
                sum(v[1] for k, v in a),
                sum(v[2] for k, v in a),
                "carriers",
                sum(v[2] > 0 for k, v in a),
            )

loose = read("loose", 1501, 12)
for q in (0, 45, 72):
    windows = [r["windows"] for x in loose for r in x["runs"] if r["q"] == q]
    for i in range(3):
        w = [r[i] for r in windows]
        chains = [j for a in w for j in a["chains"]]
        print(
            "loose",
            q,
            i + 1,
            sum(a["full"] for a in w),
            max(a["max"] for a in w),
            sum(a["pairs"] for a in w),
            len(chains),
            max(chains, default=0),
            sum(a["repeated"] for a in w),
        )

renew = read("renew", 1101, 72)
for q in (45, 72):
    arms = groups(confirmed, q)["paid"]
    cases = [(x["seed"], r) for x in renew for r in x["arms"] if r["q"] == q]
    for seed, r in cases:
        score0 = next(a["scores"][0] for a in arms[seed] if a["swap"] == r["swap"])
        assert all(score0[k] == r["original"][k] for k in ("b", "c"))
    for treatment in ("original", "rinse", "drain"):
        print(
            q,
            treatment,
            "B C",
            *[sum(r[treatment][k] for _, r in cases) for k in ("b", "c")],
            "changed",
            [(s, r["swap"]) for s, r in cases if r["original"] != r[treatment]],
        )

for row in fleet:
    for arm in row["arms"]:
        for rate, line in enumerate(arm["lines"]):
            for b in line["b"]:
                assert b[4] == line["id"] and sum(map(int, b[5])) == b[0]
                if arm["name"] != "reset":
                    assert all(int(v) == rate for v in b[6])
            for c in line["c"]:
                parent = next(b for b in line["b"] if b[3] == c[4])
                assert sum(map(int, c[5])) == c[0]
                assert sum(variant in parent[7] for variant in c[7]) == c[2]
print(
    "Verified parent identities, allele sums, initial transmission and repeated variant IDs"
)
