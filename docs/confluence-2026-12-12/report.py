"""Whole-seed bootstrap. No third-party numerical packages required."""

import json
import random
from array import array
from functools import lru_cache
from pathlib import Path


def read(name, first, count):
    with Path(__file__).with_name(name + ".jsonl").open() as f:
        rows = [json.loads(line) for line in f]
    assert [row["seed"] for row in rows] == list(range(first, first + count))
    return rows


@lru_cache(None)
def draws(n):
    rng = random.Random(1771)
    return [array("H", rng.choices(range(n), k=n)) for _ in range(10_000)]


def interval(values):
    if not values or not any(values):
        return "no variation away from zero"
    n = len(values)
    b = sorted(sum(values[j] for j in draw) for draw in draws(n))
    return " ".join(f"{s / n:+.4f}" for s in (sum(values), b[249], b[9749]))


def frequency(rows, control, stage):
    def parts(row, arm):
        x = row[arm]
        return x["bits" + stage], 6 * x[stage.lower()]

    a = [parts(x, "mix") for x in rows]
    b = [parts(x, control) for x in rows]

    def freq(indices, data):
        return sum(data[j][0] for j in indices) / sum(data[j][1] for j in indices)

    diff = lambda ii: freq(ii, a) - freq(ii, b)
    boot = sorted(diff(d) for d in draws(len(rows)))
    print(
        "fraction",
        stage,
        "mix minus",
        control,
        *(round(x, 5) for x in (diff(range(len(rows))), boot[249], boot[9749])),
    )


rows = [r["runs"] for r in read("confirmation", 2001, 384)]
keys = (
    "a b c distinct represented strict sampled paidA exactB exactC exactRims largest "
    "ports ready offers meet aOn bOn cOn bitsB bitsC variantsB variantsC retained copied contested"
).split()
print("arm", *keys, "withC", "withExactC", "withMeeting")
for arm in rows[0]:
    group = [r[arm] for r in rows]
    for g in group:
        assert (
            0 <= g["a"] <= 8
            and len(g["hits"]) == g["c"]
            and len(set(g["hits"])) == g["represented"]
        )
        assert (
            g["exactC"] <= g["distinct"] <= g["c"]
            and g["exactRims"] <= g["strict"] <= g["c"]
        )
        assert (
            g["bitsC"] <= 6 * g["c"]
            and g["meet"] <= g["offers"]
            and g["sampled"] <= g["c"]
        )
    print(
        arm,
        *[(max if k == "largest" else sum)(g[k] for g in group) for k in keys],
        *[sum(g[k] > 0 for g in group) for k in ["c", "exactC", "meet"]],
    )
for left, right in [
    ("on", "off"),
    ("on", "inert"),
    ("early", "off"),
    ("noSplit", "noSplitOff"),
    ("calm", "calmOff"),
    ("hard", "hardOff"),
    ("noFilm", "noFilmOff"),
    ("mix", "neutral"),
    ("mix", "reset"),
]:
    for k in (
        ["c", "b", "distinct", "represented", "strict", "sampled"]
        if left == "on"
        else ["c"]
    ):
        vals = [x[left][k] - x[right][k] for x in rows]
        print(
            left,
            right,
            k,
            interval(vals),
            "win/tie/loss",
            *[sum(((v > 0) - (v < 0)) == i for v in vals) for i in (1, 0, -1)],
        )
    if left == "mix":
        skew = lambda x: 2 * x["cOn"] - x["c"]
        print(
            "C by initial bit, difference in differences",
            right,
            interval([skew(r[left]) - skew(r[right]) for r in rows]),
        )
        for stage in ("B", "C"):
            frequency(rows, right, stage)

for r in rows:
    for k in ("time", "pair"):
        assert r["once"][k] == r["sham"][k] == r["pin"][k] == r["on"][k]
pairs = [r for r in rows if r["once"]["pair"]]
print("first separate pair cohort", len(pairs))


def represented(row):
    return sum(i in row["hits"] for i in row["pair"])


for k in ("once", "sham", "pin", "on"):
    print(
        k,
        "neither/one/both, joint",
        *[sum(represented(r[k]) == n for r in pairs) for n in range(3)],
        sum(r[k]["joint"] for r in pairs),
    )
for k in ("sham", "pin"):
    print(
        "both vs",
        k,
        interval(
            [
                int(represented(r["once"]) == 2) - int(represented(r[k]) == 2)
                for r in pairs
            ]
        ),
    )
    print("one-off C vs", k, interval([r["once"]["c"] - r[k]["c"] for r in rows]))
print("Matched reversals among the same partners")
for control in ("pin", "sham"):
    for j in (0, 1):
        presence = [
            (
                r["once"]["pair"][j] in r["once"]["hits"],
                r["once"]["pair"][j] in r[control]["hits"],
            )
            for r in pairs
        ]
        print(
            "Partner",
            j,
            "vs",
            control,
            "counts",
            sum(a for a, b in presence),
            sum(b for a, b in presence),
            "difference",
            interval([a - b for a, b in presence]),
        )
    both_vs_neither = [
        represented(r["once"]) == 2 and represented(r[control]) == 0 for r in pairs
    ]
    neither_vs_both = [
        represented(r["once"]) == 0 and represented(r[control]) == 2 for r in pairs
    ]
    print(control, sum(both_vs_neither), sum(neither_vs_both))
    moving = [r for r in pairs if r["once"]["time"] <= 72]
    print(
        "First offer during mixing",
        len(moving),
        [
            (arm, sum(represented(r[arm]) == 2 for r in moving))
            for arm in ("once", control)
        ],
    )
print(
    "Both survive only with the link",
    [
        i + 2001
        for i, r in enumerate(rows)
        if represented(r["once"]) == 2
        and represented(r["pin"]) == represented(r["sham"]) == 0
    ],
)
loose = read("loose", 3001, 12)
for arm in ("on", "off"):
    print(
        "loose",
        arm,
        {
            k: (max if k == "maxLinks" else sum)(row[arm][k] for row in loose)
            for k in loose[0][arm]
        },
    )

storm = read("storm", 4001, 256)
for arm in ("on", "off", "inert", "reset", "quiet"):
    sums = {k: sum(r[arm][k] for r in storm) for k in storm[0][arm] if k != "ticks"}
    print(
        "storm",
        arm,
        sums,
        "tanks with exact C",
        sum(r[arm]["exactC"] > 0 for r in storm),
    )
    if arm != "on":
        print("C vs", arm, interval([r["on"]["c"] - r[arm]["c"] for r in storm]))
assert all(r["on"]["c"] == r["reset"]["c"] for r in storm)
assert all(r["on"]["donors"] <= r["on"]["withBoth"] <= r["on"]["exactC"] for r in storm)


def total(arm, k):
    return sum(x[arm][k] for x in rows)


expected = {
    "yield": [total(k, "c") for k in ("on", "off", "inert", "early")],
    "pairs": len(pairs),
    "pair": [
        sum(represented(x[k]) == 2 for x in pairs) for k in ("once", "sham", "pin")
    ],
    "storm": [sum(x[k]["c"] for x in storm) for k in ("on", "off", "inert", "reset")],
    "trait": [[len(rows) * 24, len(rows) * 48]]
    + [
        [total(k, "bits" + j), 6 * total(k, j.lower())]
        for k, j in [("mix", "B"), ("mix", "C"), ("reset", "C"), ("neutral", "C")]
    ],
}
assert expected == json.loads(
    (
        Path(__file__).resolve().parents[2] / "apps/lab/src/confluence/evidence.json"
    ).read_text()
)
print("Chart totals match all four recorded series.")
