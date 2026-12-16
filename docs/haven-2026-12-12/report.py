"""Recompute the Haven tables from adjacent raw rows using only Python 3."""

import json
import random
from statistics import mean
from pathlib import Path


def read(name, start, n):
    rows = [
        json.loads(line)
        for line in Path(__file__).with_name(name + ".jsonl").read_text().splitlines()
    ]
    assert [row["seed"] for row in rows] == list(range(start, start + n))
    return rows


def interval(values):
    # Jointly resample all arms and both sides, keeping each seed intact.
    r = random.Random(1771)
    n = len(values)
    boot = sorted(sum(r.choices(values, k=n)) / n for _ in range(10000))
    return "  ".join("%.4f" % v for v in (mean(values), boot[249], boot[9749]))


codes = ("22", "33")
garden = read("garden", 301, 144)
assert all(s[c]["released"] for s in garden for c in codes)
print(
    "garden: hit22 hit33 formed full unattributed stock/slot empty/slot cover/192 meanPeak saved held turned blocked"
)
for arm in garden[0]["22"]["arms"]:
    a = [s[c]["arms"][arm] for c in codes for s in garden]

    def total(k):
        return sum(x[k] for x in a)

    print(
        arm,
        *(sum(bool(s[c]["arms"][arm]["hit"]) for s in garden) for c in codes),
        sum(bool(x["form"]) for x in a),
        total("full"),
        total("other"),
        *(
            round(total(k) / len(a) / d, 4)
            for k, d in [("stock", 240), ("empty", 240), ("cover", 192), ("peak", 1)]
        ),
        *(total(k) for k in ("saved", "held", "turned", "blocked")),
    )


def contrast(x, y, shapes=codes):
    def d(s, c):
        a = s[c]["arms"]
        return bool(a[x]["hit"]) - bool(a[y]["hit"])

    diffs = [sum(d(s, c) for c in shapes) / len(shapes) for s in garden]
    print(
        x,
        y,
        *shapes,
        interval(diffs),
        sum(d(s, c) > 0 for s in garden for c in shapes),
        sum(d(s, c) < 0 for s in garden for c in shapes),
    )


for ctrl in ("rival", "none", "turn", "away"):
    contrast("home", ctrl)
    if ctrl in ("rival", "none"):
        for c in codes:
            contrast("home", ctrl, [c])
for name in ("3", "4", "5", "calm", "all", "divert", "retain", "guard"):
    contrast("home" + name, "rival" + name)

race = read("race", 601, 96)
print(
    "race: pair arm total then each side (release, >=1 child, children, children/seed, children/grain, >=1 third, thirds)"
)
for pair in ("rivals", "ring"):
    for arm in race[0][pair]:
        results = []
        for i in (0, 1):
            a = [s[pair][arm]["founders"][i] for s in race]
            count = sum(len(x["b"]) for x in a)
            grains = 6 if pair == "ring" and i else 24
            results.append(
                (
                    sum(bool(x["a"]) for x in a),
                    sum(bool(x["b"]) for x in a),
                    count,
                    round(count / 96, 4),
                    round(count / (grains * 96), 4),
                    sum(bool(x["c"]) for x in a),
                    sum(len(x["c"]) for x in a),
                )
            )
        print(pair, arm, sum(s[pair][arm]["full"] for s in race), *results)
    for which in ("b", "c"):
        print(
            pair,
            which,
            "shelter minus bare",
            interval(
                [
                    sum(
                        len(s[pair]["shelter"]["founders"][i][which])
                        - len(s[pair]["bare"]["founders"][i][which])
                        for i in (0, 1)
                    )
                    / 2
                    for s in race
                ]
            ),
        )

for name in ("shelter", "split"):
    for which in ("b", "c"):
        own = []
        other = []
        for row in race:
            a = row["rivals"]

            def delta(i, j):
                return len(a[name]["founders"][j][which]) - len(
                    a[name + str(i)]["founders"][j][which]
                )

            own.append(sum(delta(i, i) for i in (0, 1)) / 2)
            other.append(sum(delta(i, 1 - i) for i in (0, 1)) / 2)
        print(
            name,
            which,
            "own loss",
            sum(own) * 2,
            "other loss",
            sum(other) * 2,
            "positive/negative seeds",
            sum(x > 0 for x in own),
            sum(x < 0 for x in own),
            "net",
            interval([x - y for x, y in zip(own, other)]),
        )

long = read("long", 901, 12)
print(
    "loose: total groups, maximum links, chains, tanks with chains, longest chain member, chains over four, final bonds"
)
for arm in ("wake", "bare", "shelter", "all"):
    for i in range(3):
        rows = [s[arm][i] for s in long]
        chains = [n for row in rows for n in row["chains"]]
        print(
            arm,
            i + 1,
            sum(x["groups"] for x in rows),
            max(x["largest"] for x in rows),
            len(chains),
            sum(bool(x["chains"]) for x in rows),
            max(chains, default=0),
            sum(n > 4 for n in chains),
            sum(x["bonds"] for x in rows),
        )

rep = read("replication", 913, 12)
for arm in ("wake", "bare", "shelter", "all"):
    for i in range(3):
        rows = [s[arm][i] for s in rep]
        chains = [n for row in rows for n in row["chains"]]
        print(
            "repeat",
            arm,
            i + 1,
            sum(x["groups"] for x in rows),
            max(x["largest"] for x in rows),
            len(chains),
            sum(bool(x["chains"]) for x in rows),
            max(chains, default=0),
            sum(n > 4 for n in chains),
            sum(x["bonds"] for x in rows),
        )

wild = read("wild", 901, 24)
for segment in [wild[:12], wild[12:]]:
    cases = [x for s in segment for x in s["cases"]]
    print(
        "wild",
        len(cases),
        "written",
        sum(bool(x["removed"]) for x in cases),
        "lost",
        [
            (s["seed"], x["a"], x["links"], x["total"])
            for s in segment
            for x in s["cases"]
            if not x["same"]
        ],
        "shifted",
        sum(x["same"] and x["same"] != x["b"] for x in cases),
    )

forks = read("forks", 601, 96)
for r, f in zip(race, forks):

    def compare(key, actual):
        for a, b in zip(r["rivals"][key]["founders"], actual):
            assert all(a[k] == b[k] for k in ("a", "b", "c"))

    compare("shelter", f["base"]["before"])
    for x in f["base"]["outputs"]:
        if x["mode"] == "erase":
            compare("shelter" + str(x["i"]), x["after"])
for treatment, mode in [
    ("base", "erase"),
    ("base", "move"),
    ("base", "footprint"),
    ("grain", "erase"),
]:

    def selected(s):
        return [x for x in s[treatment]["outputs"] if x["mode"] == mode]

    a = [x for s in forks for x in selected(s)]
    print(
        treatment,
        mode,
        len(a),
        "prior",
        sum(x["prior"] for x in a),
        "units",
        sum(x["units"] for x in a),
    )
    for key in ("b", "c"):

        def gain(x, i):
            lost, gained = x["delta"][i][key]
            return lost - gained

        print(
            key,
            "own then other (loss,gain)",
            [[sum(x["delta"][i][key][k] for x in a) for k in (0, 1)] for i in (0, 1)],
            interval(
                [sum(gain(x, 0) - gain(x, 1) for x in selected(s)) / 2 for s in forks]
            ),
        )
    key = "b"

    def order(s, x):
        own = s[treatment]["before"][x["i"]]["a"]
        rival = s[treatment]["before"][1 - x["i"]]["a"]
        return (
            "solo"
            if not rival
            else "early"
            if own < rival
            else "late"
            if own > rival
            else "tie"
        )

    for when in ("early", "tie", "late", "solo"):
        items = [x for s in forks for x in selected(s) if order(s, x) == when]
        print(
            when,
            len(items),
            sum(gain(x, 0) for x in items),
            sum(gain(x, 1) for x in items),
        )

both = [r["base"] for r in forks if all(f["a"] for f in r["base"]["before"])]
paired = [x["delta"] for s in both for x in s["outputs"] if x["mode"] == "erase"]
print(
    "Both founders released",
    len(both),
    "tanks",
    sum(len(f["b"]) for s in both for f in s["before"]),
    "children",
    [[sum(y[i]["b"][k] for y in paired) for k in (0, 1)] for i in (0, 1)],
)
for s in map(
    json.loads, Path(__file__).with_name("channels.jsonl").read_text().splitlines()
):
    print("Channel removal", s["seed"], "masks 0 to 15", s["hits"])
