"""Read one terminal controller per archived independent history."""

import json
import sys
from pathlib import Path

root = Path("runs/solo/gradient-m3/treatment")
rows = []
for f in range(12):
    for j in range(1, 1 + (5 if f in (3, 6) else 3 if f in (0, 9) else 2)):
        seed = 4200000 + 10 * f + j
        d = root / f"seed-{seed}"
        m = json.loads((d / "manifest.json").read_text())
        assert (
            m["spec"]["soloFounder"] == f
            and m["spec"]["seed"] == seed
            and m["spec"]["steps"] == 1000000
        )
        with (d / "lineages.tsv").open("rb") as fp:
            fp.seek(max(0, fp.seek(0, 2) - 8000000))
            tail = fp.read().decode().splitlines()
        assert not tail[0].startswith("1000000\t") and tail[-1].startswith("1000000\t")
        cells, lin = min(
            [
                (-int(t[2]), t[1])
                for t in (r.split("\t") for r in tail)
                if t[0] == "1000000"
            ]
        )
        with (d / "genomes.tsv").open() as fp:
            genome = next(
                line.strip().split("\t")[2]
                for line in fp
                if line.startswith(lin + "\t")
            )
        assert len(genome) == 336
        rows.append(
            {
                "seed": seed,
                "founderIndex": f,
                "lineage": lin,
                "cells": -cells,
                "hex": genome,
            }
        )
assert len(rows) == len({row["hex"] for row in rows}) == 32
Path(sys.argv[1]).write_text(json.dumps(rows, indent=2) + "\n")
