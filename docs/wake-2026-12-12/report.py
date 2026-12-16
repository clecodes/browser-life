"""Read the fixed paired comparison. Per-tank counts unless labelled events."""

from pathlib import Path
from statistics import mean
import json


def load(name):
    return [
        json.loads(s)
        for s in Path(__file__).with_name(name + ".jsonl").read_text().splitlines()
    ]


data = load("stack")
assert len(data) == 480
for src in ["22", "33"]:
    for mode, phase in [
        ("flow", 0),
        ("scatter", 0),
        ("silent", 0),
        ("steady", 0),
        ("flow", 113),
    ]:
        rows = [
            r
            for r in data
            if (r["source"], r["policy"], r["phase"]) == (src, mode, phase)
        ]
        assert [r["seed"] for r in rows] == list(range(101, 149))

        def hits(k):
            return sum(bool(r[k]) for r in rows)

        times = [e["tick"] for r in rows for e in r["graphs"] if e["id"] == r["a"]]
        print(
            src,
            mode,
            phase,
            "A/B/C/fork",
            *[hits(k) for k in ["a", "bs", "cs", "fork"]],
            "A times",
            min(times),
            max(times),
            "mean contacts",
            round(mean(r["contacts"] for r in rows), 2),
            "any later own/rival/mixed",
            *[
                sum(
                    any(e["first"] > 0 and e["code"] == c for e in r["graphs"])
                    for r in rows
                )
                for c in (src, "22" if src == "33" else "33", "23")
            ],
            "min loose sampled",
            min(r["low"] for r in rows),
        )
arms = [r["interventions"] for r in data if "interventions" in r]
print(
    "eligible",
    len(arms),
    "expected contacts from B (whole events)",
    sum(len(r["expected"]) for r in arms),
)


def hit(r, code):
    return any(e["code"] == code and e["id"] in r["nearby"] for e in r["graphs"])


for i, m in enumerate(["untouched", "muted", "dispersed", "edited"]):
    rows = [r["out"][i] for r in arms]
    assert all(r["mode"] == m for r in rows)
    print(
        m,
        "released",
        sum(bool(r["mid"]) for r in rows),
        "event hits at exact tick",
        sum(r["at"] for r in rows),
        "six-way 22/23/33",
        *[sum(hit(r, c) for r in rows) for c in ["22", "23", "33"]],
        "any later 22/23/33",
        *[
            sum(any(e["code"] == c for e in r["graphs"]) for r in rows)
            for c in ["22", "23", "33"]
        ],
    )
print(
    "joint local switch",
    sum(hit(r["out"][0], "22") and hit(r["out"][3], "23") for r in arms),
)
assert all(r["out"][0]["budget"] == r["out"][2]["budget"] for r in arms)
sea = load("sea")
assert len(sea) == 96
for mode in ["flow", "scatter", "silent"]:
    rows = [r for r in sea if r["policy"] == mode]
    assert [r["seed"] for r in rows] == list(range(201, 233))
    print(
        "All directions",
        mode,
        sum(r["allPairs"] for r in rows),
        sum(len(r["allTriples"]) for r in rows),
        sum(len(r["allVerified"]) for r in rows),
        "tanks",
        sum(bool(r["allVerified"]) for r in rows),
    )
    print(
        mode,
        "groups/pairs/triples/verified/complex",
        *[
            sum(r[k] if isinstance(r[k], int) else len(r[k]) for r in rows)
            for k in ["groups", "pairs", "triples", "verified", "nonlinear"]
        ],
        "tanks with verified/complex",
        *[sum(bool(r[k]) for r in rows) for k in ("verified", "nonlinear")],
        "rings in stacks",
        sum(len(r["graphs"]) for r in rows),
    )
    for r in rows:
        for chain in r["verified"]:
            a = next(g for g in r["samples"] if g["id"] == chain[0])
            print(
                " ", r["seed"], a["tick"], len(a["edges"]), a["junctions"], a["cycles"]
            )

stable = [
    x
    for x in arms
    if x["out"][3]["mid"] == "23" and x["out"][0]["spectrum"] == x["out"][3]["spectrum"]
]
print(
    "Matched release / paired switch / paired switch with parentage",
    len(stable),
    sum(hit(x["out"][0], "22") and hit(x["out"][3], "23") for x in stable),
    sum(
        all(
            any(
                e["id"] in o["child"] and e["id"] in o["nearby"] and e["code"] == code
                for e in o["graphs"]
            )
            for o, code in [(x["out"][0], "22"), (x["out"][3], "23")]
        )
        for x in stable
    ),
)

loose = load("loose")
assert [(r["seed"], r["ids"]) for r in loose] == [
    (r["seed"], ids) for r in sea if r["policy"] == "flow" for ids in r["allVerified"]
]
for mode in ["untouched", "muted", "dispersed"]:
    checks = [o for r in loose for o in r["checks"] if o["mode"] == mode]
    assert len(checks) == len(loose)
    print(
        mode,
        "present/fired/nearby",
        *[sum(o[k] for o in checks) for k in ("present", "fired", "nearby")],
    )

long = load("long")
assert [r["seed"] for r in long] == list(range(201, 209))
for window in zip(*(r["windows"] for r in long)):
    chains = [n for w in window for n in w["chains"]]
    print(
        "Through",
        window[0]["t"],
        "groups",
        sum(w["groups"] for w in window),
        "triples",
        len(chains),
        "tanks",
        sum(bool(w["chains"]) for w in window),
        "max triple",
        max(chains, default=0),
        "bonds (min/max)",
        min(w["bonds"] for w in window),
        max(w["bonds"] for w in window),
    )
