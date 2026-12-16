"""Choose the two strategies from training data alone. Output JSON on stdout."""

import json
from pathlib import Path
import sys

rows = [
    json.loads(x)
    for x in Path(__file__).with_name("train.jsonl").read_text().splitlines()
]
assert [x["seed"] for x in rows] == list(range(1001, 1025))
selected = {}
for q in [45, 72]:
    pair = {}
    for i, name in enumerate(("stack", "loop")):

        def score(rate):
            match = [
                r["scores"][i]
                for x in rows
                for r in x["rows"]
                if r["q"] == q and r[name] == rate
            ]
            assert len(match) == 120
            return sum(x[1] for x in match), sum(x[0] for x in match), -rate

        print(
            q,
            name,
            "(C, B) by starting rate",
            [score(k)[:2] for k in range(5)],
            file=sys.stderr,
        )
        pair[name] = max(range(5), key=score)
    selected[q] = pair
print(json.dumps(selected))
