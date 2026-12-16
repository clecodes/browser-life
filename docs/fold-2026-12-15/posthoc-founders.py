# Post hoc check (D25): does a founder's step-0 byte predict how many descendant bodies it leaves, live vs neutral?
# Run from the worktree root after the S5 gate: python3 docs/fold-2026-12-15/posthoc-founders.py
import json
def rank(v):
    o = sorted(range(len(v)), key=lambda i: v[i]); r = [0] * len(v); i = 0
    while i < len(o):
        j = i
        while j + 1 < len(o) and v[o[j + 1]] == v[o[i]]: j += 1
        for k in range(i, j + 1): r[o[k]] = (i + j) / 2
        i = j + 1
    return r
def sp(a, b):
    ra, rb = rank(a), rank(b); n = len(a); ma = sum(ra) / n; mb = sum(rb) / n
    c = sum((x - ma) * (y - mb) for x, y in zip(ra, rb))
    return c / (sum((x - ma) ** 2 for x in ra) * sum((y - mb) ** 2 for y in rb)) ** .5
d = json.load(open("runs/fold/s5/gate/bars.json"))
G = {k: [] for k in range(8)}; D = []; L = []; N = []
for s in "1234":
    row = json.loads(open(f"runs/fold/s5/gate/live-s{s}/census.jsonl").readline())
    g = {b["id"]: b["genes"] for b in row["bodies"]}; ids = sorted(g)
    lv = {f["founder"]: f["bodies"] for f in d["perSeed"][s]["live"]["founders"]["perFounder"]}
    nt = {f["founder"]: f["bodies"] for f in d["perSeed"][s]["neutral"]["founders"]["perFounder"]}
    for k in range(8):
        x = [g[i][k] for i in ids]; G[k] += rank(x)
        if k == 0: print(f"seed {s} byte 0: live-neutral {sp(x, [lv[i] - nt[i] for i in ids]):.2f}, neutral {sp(x, [nt[i] for i in ids]):.2f}")
    D += rank([lv[i] - nt[i] for i in ids]); L += rank([lv[i] for i in ids]); N += rank([nt[i] for i in ids])
for k in range(8): print(f"byte {k}: vs live-neutral bodies {sp(G[k], D):.2f}, live {sp(G[k], L):.2f}, neutral {sp(G[k], N):.2f}")
