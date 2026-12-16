"""Summarise the raw JSON lines without discarding incomplete outcomes."""

import json
import statistics as stats
from pathlib import Path

runs = [
    json.loads(line)
    for line in Path(__file__).with_name("runs.jsonl").read_text().splitlines()
]


def group(arm, code=None, mode=None):
    rows = [
        r
        for r in runs
        if r["arm"] == arm and r.get("code") == code and r.get("mode") == mode
    ]
    assert sorted(r["seed"] for r in rows) == list(range(11, 75))
    return rows


for arm in ["move", "stay", "scramble", "turn", "blank", "delay"]:
    for code in ["22", "33", "2", "3"] if arm == "move" else ["22", "33"]:
        rows = group(arm, code)
        target = "23" if arm == "turn" else code
        series = list(zip(*(r["series"] for r in rows)))
        print(
            arm,
            code,
            "target by passage",
            *[sum(g[0] == target for g in row) for row in series],
            "rival at 2",
            sum(g[0] == code.translate(str.maketrans("23", "32")) for g in series[1]),
            "mean edges at 2",
            round(stats.mean(g[2] for g in series[1]), 2),
            "clipped at 2/end",
            *[sum(g[5] > 0 for g in row) for row in (series[1], series[-1])],
        )
edits = [r for r in group("edit") if r["eligible"]]
print("eligible", len(edits))
for i in range(2):
    for arm in ("edited", "sham"):
        print(
            arm,
            i + 2,
            {
                c: sum(r[arm][i][0] == c for r in edits)
                for c in ("22", "23", "33", None)
            },
        )
for file in ["runs.jsonl", "glass.jsonl"]:
    print(file)
    runs = [
        json.loads(line)
        for line in Path(__file__).with_name(file).read_text().splitlines()
    ]
    for mode in ["stay", "scramble"]:
        obs = group("water", mode=mode)
        for i in range(2):
            rows = [r["overlap"][i][:3] for r in obs]
            print(
                "water",
                mode,
                i + 1,
                "mean input, output, overlap",
                *[round(stats.mean(col), 2) for col in zip(*rows)],
                "mean precision, recall",
                *[
                    round(stats.mean(r[2] / (r[col] or 1) for r in rows), 3)
                    for col in [1, 0]
                ],
                "exact",
                sum(a == b == c and a > 0 for a, b, c in rows),
            )
unprimed = [
    json.loads(line)
    for line in Path(__file__).with_name("natural.jsonl").read_text().splitlines()
]
for mode in ["intact", "shuffled", "none"]:
    data = [r for r in unprimed if r["mode"] == mode]
    assert [r["seed"] for r in data] == list(range(101, 165))
    print(
        mode,
        {
            k: sum(r[k] for r in data)
            for k in ["original", "built", "recovered", "pairs", "joined"]
        },
        "seeds with hits",
        sum(bool(r["recovered"]) for r in data),
        "seeds with pair hits",
        sum(bool(r["joined"]) for r in data),
    )
