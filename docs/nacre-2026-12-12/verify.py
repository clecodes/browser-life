# /// script
# dependencies = ["networkx==3.5"]
# ///
"""Independent check of the pure graph score against undirected isomorphism."""

from itertools import product
from pathlib import Path
import json
import networkx as nx


def stack(gaps):
    graph = nx.Graph()
    for level in range(len(gaps) + 2):
        nx.add_cycle(graph, [(level, j) for j in range(6)])
        if level:
            offset = 0 if level == 1 else int(gaps[level - 2])
            graph.add_edge((level - 1, offset), (level, 0))
    return graph


codes = ["".join(p) for n in (1, 2) for p in product("123", repeat=n) if p <= p[::-1]]
references = {k: stack(k) for k in codes}
total = 0
for line in (
    Path(__file__).with_name("runs.jsonl").read_text()
    + Path(__file__).with_name("glass.jsonl").read_text()
).splitlines():
    record = json.loads(line)
    if record["arm"] == "water":
        base = {tuple(p) for p in record["start"]}
        for a, b, c, clipped, pairs in record["overlap"]:
            observed = {tuple(p) for p in pairs}
            assert clipped == 0 and (a, b, c) == (
                len(base),
                len(observed),
                len(observed & base),
            )
        continue
    for field in ("series", "edited", "sham"):
        for code, v, e, _, n, _, pairs in record.get(field, []):
            g = nx.Graph()
            g.add_edges_from(pairs)
            assert (len(g), g.size(), nx.number_connected_components(g)) == (v, e, n)
            hits = [k for k, h in references.items() if nx.is_isomorphic(h, g)]
            assert hits == ([] if code is None else [code]), (
                record["seed"],
                code,
                hits,
            )
            total += 1
print("Verified", total, "scores and all positional overlaps.")
