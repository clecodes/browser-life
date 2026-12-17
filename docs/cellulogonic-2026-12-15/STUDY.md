# What produces spatial order in Cellulogonic Mecha?

15 December 2026 · Local replication and exploratory perturbations · [Decision and proposed Reef experiment](PLAN.md)

**The most useful result is a failed measurement.** Reset three kinds of starting information and the simulator produces 100% matching bonds. All cells end up with the same fate. A score that rewards matching neighbors alone would call this an improvement. Cadence Garden should require a change in geometry, diversity and a separate functional outcome.

## What ran here

Alexander Stephen Donahue’s [Cellulogonic Mecha v1.7.0](https://github.com/0thernes/cellulogonic-mecha/tree/da99b117f888eb6557e351f8252baec41c76d387) is independent research software. We used a separate sibling checkout at that commit. Code is Apache-2.0, documentation CC BY 4.0. These CSVs are local observations. The perturbed binaries were built in temporary directories. No upstream tracked files or Cadence Garden simulation rules changed.

On macOS ARM64 with Apple Clang 21, the native suite passed 26/26 gates and caught its eight planted mutants. The C example ran. Python 3.12 passed 316 reaction checks, 6,270 rational geometry checks and a separate 2,720 property trials. The browser rendered a moving specimen and paused at epoch 197 with 47 living cells. The 300-epoch benchmark reproduced the upstream digest `83317026b088e005eda739e0c7180b40d15ef9ac4bf9be2c32b690c6532c9bbe`. The hardware probe reports **scalar fallback** for AVX2. Both local benchmark paths used scalar code. We did not run Lean, the standalone fuzzer or cross-platform CI. The [formalization scope](https://github.com/0thernes/cellulogonic-mecha/blob/da99b117f888eb6557e351f8252baec41c76d387/docs/statement-fidelity.md) explicitly separates the integer model from the running C engine.

### Replicating the four upstream comparisons

The native stats command produced a byte-identical copy of the [archived table](https://github.com/0thernes/cellulogonic-mecha/blob/da99b117f888eb6557e351f8252baec41c76d387/results/09_paired_stats_n24.txt). Each comparison won on 24/24 paired seeds 5000–5023, with reported Holm-adjusted p = 0.00040. This repeats the original seed set. None of those four contrasts tests embryo sorting. The [implementation](https://github.com/0thernes/cellulogonic-mecha/blob/da99b117f888eb6557e351f8252baec41c76d387/src/main_cli.c#L504-L603) matters for interpreting the means.

| Endpoint | Treatment | Control | What the comparison establishes |
|---|---:|---:|---|
| Composite vitality score | 86.453 | 37.625 | Setting all 13 restraints to 70 changes a weighted score that itself rewards several affected capabilities. |
| Maximum cell volume | 1,610.792 | 162.625 | Allowing capture supports much larger single cells. A separate 240-epoch seed-5000 run had 81 vs 517 living cells and largest tissues of 9 vs 58. Bigger cells can coexist with smaller tissues. |
| Voltage standard deviation | 21.235 | 0.000 | The off arm fixes voltage. This checks whether variation exists. Whether it carries useful information needs another intervention. |
| Living cells after shock | 165.333 | 2.250 | After 90 epochs the control clears genome byte 122, then both arms undergo stress and rehydration. This is immediate survival. |

Our separate seed-5000 stress demo had **93 vs 1** survivors immediately after shock and **332 vs 171** living cells after 40 more epochs. Total population can rebound while a particular injured body is gone. This reinforces the tracked-remnant requirement in [our prior recovery assay](../recovery-accessibility-2026-10-24/RESULTS.md). We also ran the four-solvent, voltage, zero-cell and restraint demos. Their outputs remain under the local checkout’s `bin/study/`.

## Reading the mechanism

1. **An epoch.** [The step loop](https://github.com/0thernes/cellulogonic-mecha/blob/da99b117f888eb6557e351f8252baec41c76d387/src/cellular_world.c#L1752-L1790) applies environmental flux and diffusion, cell chemistry, development, motion and contacts, then division. The [chemical ledger](https://github.com/0thernes/cellulogonic-mecha/blob/da99b117f888eb6557e351f8252baec41c76d387/src/chemoton_physics.c#L857-L933) sums weighted pools with wide integer intermediates. Its second-law counter checks monotonic radiated heat. This leaves mechanical work and the full entropy budget outside that test.
2. **Where the third dimension enters.** Positions and short-range distances use all three axes. [Fluid indexing](https://github.com/0thernes/cellulogonic-mecha/blob/da99b117f888eb6557e351f8252baec41c76d387/include/cellulogonic_internal.h#L219-L229) collapses depth into x/y columns. [Longer-range signals](https://github.com/0thernes/cellulogonic-mecha/blob/da99b117f888eb6557e351f8252baec41c76d387/src/cellular_world.c#L1423-L1533) diffuse over those columns, supplemented by local 3D contributions. Moving two cells apart in z can remove local contact while they still share a chemical column.
3. **What the world supplies.** The [zero-cell mode](https://github.com/0thernes/cellulogonic-mecha/blob/da99b117f888eb6557e351f8252baec41c76d387/src/cellular_world.c#L664-L714) tests local resource thresholds and a random draw, allocates a cell, debits resources and generates its genome. Seed 5000 reached 240 living cells and 81 lineages by epoch 240. This tests a specified assembly rule. The [embryo initializer](https://github.com/0thernes/cellulogonic-mecha/blob/da99b117f888eb6557e351f8252baec41c76d387/src/cellular_world.c#L279-L369) starts with eight cells sharing DNA, nine bonds, patterned voltages, headings, phases, regulatory state and four of five specialized fates. Only the germline category starts empty.
4. **The feedback loop.** Local signals and crowding change regulatory state. [Thresholds and memory](https://github.com/0thernes/cellulogonic-mecha/blob/da99b117f888eb6557e351f8252baec41c76d387/src/cellular_world.c#L1534-L1606) choose among named fates and set surface class and division geometry. These affect contact, which changes subsequent cues. Gut and germ cells share a surface class. [Division](https://github.com/0thernes/cellulogonic-mecha/blob/da99b117f888eb6557e351f8252baec41c76d387/src/cellular_world.c#L1244-L1399) copies state, decrements a five-division budget in both descendants, attempts a parent–daughter bond and suppresses somatic mutation in embryo mode. Spatial pattern can therefore reflect descent, differential growth, switching, survival or movement.
5. **What counts as novelty.** The same division routine counts changes in lipid class, gearing or two high bits as new adaptations. Its [activity statistic](https://github.com/0thernes/cellulogonic-mecha/blob/da99b117f888eb6557e351f8252baec41c76d387/src/metrology_covi.c#L335-L389) divides a cumulative counter by elapsed epochs. A reversal can count again. Keep our neutral comparisons, lineage persistence and held-out outcomes.

## Our ten-arm embryo experiment

We reused 24 upstream seeds for exploratory work, 32×32 columns, 200 epochs, with eight 25-epoch calls per run. The 240 trajectories include the original mechanics. The 24 original starting digests each match every mechanical variant for that seed. The unmodified CLI and probe agree for seed 5000 at epoch 200 (`cafc83d04db7b5858876821cb16c2aa1afa7792645f508fa40ad35bd15bad443`). All initial and final censuses had zero reported mass and energy residuals and zero heat-counter violations.

**Why vary docking?** The [contact loop](https://github.com/0thernes/cellulogonic-mecha/blob/da99b117f888eb6557e351f8252baec41c76d387/src/cellular_world.c#L898-L934) adds 28 repulsion units on mismatches. A matching pair can attempt to dock within a 950 nm surface gap, effectively capped at 900 by the enclosing interaction test. Mismatches get 280. [Existing bonds](https://github.com/0thernes/cellulogonic-mecha/blob/da99b117f888eb6557e351f8252baec41c76d387/src/cellular_world.c#L1050-L1068) have snap margins of 2,600 vs 950 nm and spring coefficients of 56 vs 18. We changed comparisons in a temporary copy, retaining actual labels for measurement. Division bonding stayed intact.

**What counts as clustering?** For each active cell, find its closest other active cell by periodic 3D distance, breaking exact ties by lower slot. Compute the fraction sharing surface class. Subtract the expected fraction after uniformly permuting labels without replacement, Σ nₖ(nₖ−1) / [n(n−1)]. Multiply by 100 for excess percentage points. Average per-seed scores equally. The graph score counts each active bond once. Fate counts follow upstream telemetry and include dormant cells. For instance, 45 of 47 living cells were active in the seed-5000 reference at epoch 200.

| Arm and change | Mean active cells | Matching bonds | Matching nearest | Chance | Excess (pp) | All five fates / 24 |
|---|---:|---:|---:|---:|---:|---:|
| 0 Original | 32.46 | 66.09% | 72.73% | 27.04% | **45.69** | 23 |
| 1 All four decisions use mismatch settings | 32.58 | 52.95% | 52.41% | 28.43% | 23.98 | 22 |
| 2 All four use match settings | 31.62 | 47.16% | 48.08% | 29.10% | 18.98 | 19 |
| 3 Reset starting regulatory factors, fate and surface | 61.67 | 100% | 100% | 100% | **0** | 0 |
| 4 Remove extra repulsion | 31.75 | 64.07% | 68.68% | 27.90% | 40.79 | 22 |
| 5 Long docking range for all | 29.92 | 48.44% | 54.94% | 28.16% | 26.77 | 22 |
| 6 Long snap margin for all | 32.25 | 65.63% | 71.12% | 27.06% | 44.06 | 23 |
| 7 Strong springs for all | 33.42 | 64.06% | 65.39% | 26.93% | 38.47 | 22 |
| 8 Short docking range for all | 33.17 | 54.67% | 57.51% | 27.22% | 30.29 | 24 |
| 9 Intermediate docking range for all | 29.21 | 49.63% | 54.18% | 28.44% | 25.75 | 23 |

**Interpretation.** Relative to uniform long, short and intermediate docking, the native excess was greater by 18.92, 15.41 and 19.94 points respectively, winning 21, 20 and 22 of 24 pairs. The intermediate 590 nm and short controls were added after seeing the long-range result. Uniform fast binding can alter the number of available bonds. These controls bracket reach, without matching attachment events. Uniform snap margin moved the mean only 1.63 points. Contrasts are descriptive, interact and cannot be added.

Arm 3 cleared all eight regulatory factors, set all starting fates to the organizer and all surface classes to 1. It retained voltage, position, phase, DNA and initial bonds. Every final living cell was labeled neural in each run. This tests one joint reset. The organizer itself emits a cue, so the reset creates a uniform signal source. It cannot establish which input is necessary. The native run lacking germ cells was seed 5002.

The geometric result shows endpoint clustering beyond composition. It cannot isolate physical rearrangement from lineage, contact-driven fate changes or differential survival. That requires the fixed-cohort test in the [plan](PLAN.md).

[Raw counts and digests](embryo.csv) · [C observer](probe.c) · [Temporary variant generator and analysis](probe.py) · [Reef observer](reef.ts.in) · [Reef baseline](reef.csv)
