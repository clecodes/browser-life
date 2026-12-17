"""Build a temporary mechanics contrast. Leave the upstream checkout untouched."""
import csv
import io
import os
from pathlib import Path
from statistics import mean
import subprocess as sp
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
PIN = "da99b117f888eb6557e351f8252baec41c76d387"
root = Path(sys.argv[1]).resolve()
if sp.check_output(["git", "rev-parse", "HEAD"], cwd=root, text=True).strip() != PIN:
    sys.exit(f"Expected Cellulogonic revision {PIN}")
sp.run(["git", "diff", "--exit-code", "HEAD", "--", "src", "include"], cwd=root, check=True)

with TemporaryDirectory() as tmp:
    work = Path(tmp)
    src = root / "src"
    original = (src / "cellular_world.c").read_text()
    # Preserve measured cadherin labels. Change only four mechanical decisions.
    changes = {
        "ci->cad_type != cj->cad_type": ("!(arm == 4 || MATCH(ci,cj))", 1),
        "ci->cad_type == cj->cad_type": ("MATCH(ci,cj)", 2),
        "same_cad ? (dist < r_sum + 950) : (dist < r_sum + 280)":
            ("dist < r_sum + (arm == 8 ? 280 : arm == 9 ? 590 : (arm == 5 || same_cad) ? 950 : 280)", 1),
        "same_cad ? 2600": ("(arm == 6 || same_cad) ? 2600", 1),
        "same_cad ? 56": ("(arm == 7 || same_cad) ? 56", 1),
    }
    modified = original
    for condition, (replacement, expected) in changes.items():
        if modified.count(condition) != expected:
            sys.exit(f"Unexpected match count for {condition}")
        modified = modified.replace(condition, replacement)
    world = work / "world.c"
    world.write_text("""extern int arm;
#define MATCH(a,b) (arm == 1 ? 0 : arm == 2 ? 1 : ((a)->cad_type == (b)->cad_type))
""" + modified)
    exe = work / "probe"
    sp.run([os.getenv("CC", "cc"), "-O3", "-std=c11", "-ffp-contract=off",
            "-I", root / "include", src / "crypto_rng.c", src / "chemoton_physics.c",
            src / "metrology_covi.c", src / "abi_exports.c", world, HERE / "probe.c",
            "-lm", "-o", exe], check=True)
    raw = sp.check_output([exe], text=True)
rows = list(csv.DictReader(io.StringIO(raw)))
if len(rows) != 480 or rows[1]["sha256"] != "cafc83d04db7b5858876821cb16c2aa1afa7792645f508fa40ad35bd15bad443":
    sys.exit("Unexpected row count or seed-5000 native CLI digest")
Path(sys.argv[2]).write_text(raw)
print("arm  n  max_tissue  edges  edge%  nearest%  chance%  nearest_excess_pp  all5/24")
scores = []
for arm in range(10):
    group = [r for r in rows if r["epoch"] == "200" and int(r["arm"]) == arm]
    data = []
    all5 = 0
    for r in group:
        n = int(r["n"])
        counts = [int(r[f"c{k}"]) for k in range(4)]
        chance = sum(c * (c - 1) for c in counts) / (n * (n - 1))
        near = int(r["matching_nearest"]) / n
        edge = int(r["matching_edges"]) / int(r["edges"])
        all5 += all(int(r[f]) for f in ("ecto", "neural", "muscle", "gut", "germ"))
        data.append([n, int(r["max_tissue"]), int(r["edges"]), 100*edge,
                     100*near, 100*chance, 100*(near-chance)])
    scores.append(data)
    print(arm, *(f"{mean(col):.2f}" for col in zip(*data)), all5)
for arm in range(1, 10):
    for i, metric in [(3, "matching bonds"), (6, "nearest excess")]:
        d = [x[i] - y[i] for x, y in zip(scores[0], scores[arm], strict=True)]
        print(f"native minus {arm}, {metric}: {mean(d):+.2f} pp, {sum(x>0 for x in d)}/24 wins")
