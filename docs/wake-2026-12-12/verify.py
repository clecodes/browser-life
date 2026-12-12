# /// script
# dependencies = ["networkx==3.5"]
# ///
"""Independent structural checks on the recorded positives. Physics and causal labels are replayed separately."""

from functools import lru_cache
from pathlib import Path
import json
import networkx as nx


def site(q, r, h):
    return (q + 6 * (r // 12)) % 18 + 18 * (r % 12 + 12 * h)


def move(i, d, n):
    h, rr = divmod(i, 216)
    r, q = divmod(rr, 18)
    x, y = [(1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1)][d]
    return site(q + x * n, r + y * n, h)


lattice = []
for i in range(1296):
    for d in range(3):
        lattice.append((i, move(i, d, 1)))
    if i < 1080:
        lattice.append((i, i + 216))


def stack(gaps):
    g = nx.Graph()
    for h in range(len(gaps) + 2):
        nx.add_cycle(g, [(h, j) for j in range(6)])
        if h:
            j = int(gaps[h - 2]) if h > 1 else 0
            g.add_edge((h - 1, j), (h, 0))
    return g


@lru_cache(None)
def check(edges, code):
    g = nx.Graph([lattice[e] for e in edges])
    assert nx.is_connected(g) and len(g.edges) == len(edges)
    if code:
        assert nx.is_isomorphic(g, stack(code))
    return len(g), g.size() - len(g) + 1


def read(name):
    for r in Path(__file__).with_name(name + ".jsonl").read_text().splitlines():
        yield json.loads(r)


def inspect(events):
    for e in events:
        n, k = check(tuple(e["edges"]), e["code"])
        assert n == len(set(e["grains"])) == len(e["grains"]) and k == e["cycles"]
        assert e["first"] <= e["last"] < e["tick"]
    return {e["id"]: e for e in events}


def sequence(a, b, c):
    assert all(e["complete"] for e in [a, b, c])
    assert len(set(a["grains"] + b["grains"] + c["grains"])) == sum(
        len(e["grains"]) for e in [a, b, c]
    )
    for x, y in [(a, b), (b, c)]:
        assert y["tick"] - x["tick"] > 44 and y["first"] >= x["tick"] + 4
        assert y["parent"] == x["id"]


n = m = 0
for r in read("stack"):
    g = inspect(r["graphs"])
    for i in r["cs"]:
        c = g[i]
        assert c["parent"] in r["bs"]
        a, b = g[r["a"]], g[c["parent"]]
        assert a["code"] == b["code"] == c["code"] == r["source"]
        sequence(a, b, c)
        n += 1
    if "interventions" in r:
        for o in r["interventions"]["out"]:
            inspect(o["graphs"])

for r in read("sea"):
    g = inspect(r["samples"])
    for ids in r["allVerified"]:
        a, b, c = [g[i] for i in ids]
        sequence(a, b, c)
        for x, y in [(a, b), (b, c)]:

            def shifted(e, d):
                return frozenset(move(i, d, 4) for i in lattice[e])

            dest = {frozenset(lattice[e]) for e in y["edges"]}
            assert any({shifted(e, d) for e in x["edges"]} == dest for d in range(6))
        m += 1
print("Verified", n, "stack sequences across conditions and", m, "unplanted sequences")
