# Round 18 Results — `devnet` (Variable-Length Regulatory Grammar)

## 1. Held-Out 4-Arm Confirmation (`8` Unseen Seeds `1801..1808`, `28,800` Ticks = 30 Days)

All **32/32 runs survived** to 30 days with **0 matter conservation or genome-validity errors** (`mixSum === 8`, acyclic `0 <= attachParent < idx`). Prior unit tests (`apps/lab/test/devnet.test.ts`) verified invariance of `photoAreaTop`, `thrustLever`, `frontalDrag`, `netDensity`, and `jawCrushFactor` under identical-module subdivision at fixed mass (note: rotational inertia still decreases slightly under multi-module subdivision — see caveats below).

| Mode | Survived | Final Pop | Mean `len` | Mean `expr` | `exprDivL1` | `allModDivL1` | Morph Disparity | Total Meals |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** | 8/8 | **387.0** | **1.572** | 1.546 | **0.867** | 0.916 | 0.391 | 102,971 |
| `fixed_genome` | 8/8 | 341.6 | **2.000** | 1.615 | **3.278** | 5.390 | 0.379 | 66,048 |
| `neutral_duplication` | 8/8 | 344.8 | **2.872** | 1.577 | **3.557** | 5.312 | 0.387 | 81,313 |
| `uniform_world` | 8/8 | 382.5 | **1.481** | 1.445 | 0.817 | 0.869 | 0.415 | 113,048 |

### Pre-Registered Paired Contrasts & Frozen-Genome Assays Across 8 Unseen Seeds (2,000-Resample 95% Bootstrap CIs)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Verdict |
|---|---:|---|---:|---|
| **`evolve − neutral_duplication` `meanLen`** | **−1.301** | `[−1.648, −1.044]` | 0/8 (`8/8` shorter) | **Genome compression below 2 (`neutral_duplication` floored at `minLen = 2`)** |
| `evolve − neutral_duplication` `meanExpr` | −0.031 | `[−0.171, +0.120]` | 3/8 | Null |
| `evolve − fixed_genome` `exprDivL1` | **−2.411** | `[−3.140, −1.558]` | 0/8 | **Negative — no multi-module neofunctionalization** |
| `evolve − neutral_duplication` (`exprDiv − allDiv`) | **−4.446** | `[−5.244, −3.608]` | 0/8 | **Negative — expressed diversity far below unexpressed drift** |
| `evolve − uniform_world` `morphDisparity` | −0.023 | `[−0.053, +0.005]` | 3/8 | Null |
| **Frozen 50/50 assay: `evolve` vs `fixed_genome` share (`−0.50`)** | **+0.118** (`61.8%`) | **`[+0.053, +0.171]`** | **7/8** | **Positive — Day-30 `evolve` cohorts beat `fixed_genome` (unswapped slots; see caveat)** |
| **Frozen 50/50 falsifier: `native` vs `homogenized` share (`−0.50`)** | **−0.022** (`47.8%`) | `[−0.043, +0.003]` | 3/8 | **Null — no detected fitness penalty from module tissue homogenization** |

## 2. Scientific Verdict — Genome Streamlining Without Modular Complexification

1. **Informative negative on modular complexification / neofunctionalization.** Rather than expanding from the 2-module founder into 4–8 specialized modules, `evolve` compressed below `len = 2` on **8/8** seeds (`1.47–1.72`, mean `1.572`), matching `uniform_world` (`1.481`). Expressed module tissue diversity (`exprDivL1 = 0.867`) stayed far below `fixed_genome` (`3.278`) and `neutral_duplication` (`5.312` across all modules).
2. **Competitive advantage consistent with genome streamlining.** In 4-day 50/50 frozen-genome common-garden competitions, Day-30 `evolve` cohorts finished ahead of Day-30 `fixed_genome` cohorts on **7/8** seeds (`61.8%` vs `38.2%`, `Δ = +11.8% [+5.3%, +17.1%]`), while tissue homogenization showed no detected fitness penalty (`47.8%`, CI `[−4.3%, +0.3%]`). Shedding the second module saves `0.005/tick` upkeep and avoids diluting root-module (`idx = 0`) jaw-crush orientation (`1.35×`), though competing whole evolved cohorts does not isolate genome length alone from other co-evolved trait differences.

### Methodological Caveats (Per Independent Audit)
- **Rotational inertia:** While `photoAreaTop`, `thrustLever`, `frontalDrag`, `netDensity`, and `jawCrushFactor` are invariant to identical-module subdivision, `rotInertia` decreases slightly with more modules (`484.2 → 445.7` for 8 identical axial copies at mass 12).
- **Slot order in frozen competitions:** `runCompetition` assigned Cohort A to even founder slots and Cohort B to odd slots without reciprocal slot swapping.
- **`neutral_duplication` asymmetry:** Besides its `minLen = 2` deletion floor, extra silent modules pay `0.005/tick` upkeep and dilute the per-genome point mutation rate reaching expressed slots `0..1`.

## 3. Visual Inspection & Browser Evidence

Live capture of `/devnet/?seed=1801&skip=29160` (`docs/ecology/rounds/18/evidence/seed1801-day32.png` and `docs/ecology/evidence/r18-devnet.png`): `320` bodies at Day 32.9 (`gen 26`, `len 1.68`, `expr 1.64`, `modDiv 0.99`, `94,513` meals).
