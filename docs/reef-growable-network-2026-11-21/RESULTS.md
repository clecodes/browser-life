# Growable Reef confirmation · 14 December 2026

**No rise demonstrated.** Only seed 14 passed all four criteria in the primary comparison, short of the required seven of eight. The live networks gained essential units, but so did the unexpressed networks in the drift control. The separate stop condition also did not fire. All eight live endpoints exceeded the hand-wired founder’s one essential unit.

Charging for network size yielded five wins (14, 17, 18, 19 and 20). This sensitivity check also fell short of seven. Its twin pays for shadow size, so selection can shrink the shadow even though the founder still controls behavior. At 200,000 steps the costed twin averaged only 1.38 hidden units, versus 5.29 in the costed live world.

## What changed

An essential unit is one whose knockout lowered living biomass by more than 38 quanta on average and in at least three of four matched tanks. The founder had one essential unit out of six. The assay measures dependence in those tanks. A genotype's survival and descendants in the source world can differ.

Each entry gives the **mean essential count / mean total count**. The eight world seeds have equal weight. Each checkpoint has six sampled cells per seed. The [complete report](confirmation.json) includes each seed, arm and checkpoint, along with intact transplant failures and the two decisions.

| Step | Live | Twin | Live with cost | Twin with cost | Fixed |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 1.02 / 6.00 | 1.02 / 6.00 | 1.02 / 6.00 | 1.02 / 6.00 | 1.02 / 6.00 |
| 50,000 | 2.10 / 6.15 | 1.83 / 5.73 | 2.17 / 6.08 | 1.62 / 4.56 | 2.21 / 6.00 |
| 100,000 | 2.62 / 6.06 | 1.60 / 6.04 | 1.94 / 5.73 | 1.08 / 2.88 | 2.02 / 6.00 |
| 150,000 | 2.35 / 6.23 | 1.67 / 5.98 | 1.94 / 5.48 | 0.81 / 1.44 | 2.52 / 6.00 |
| 200,000 | 2.31 / 6.25 | 1.98 / 6.08 | 2.06 / 5.29 | 0.77 / 1.38 | 2.79 / 6.00 |

The six-unit fixed control ended with 2.79 essential units on average, compared with 2.31 for the live growable networks and 1.98 for their twins. The fixed control could change weights but could neither duplicate nor delete units. An increase in dependence can therefore occur with a fixed network size.

## Endpoints by seed

A win required a live gain of at least one essential unit, a live endpoint of at least two, a twin gain below one and a live gain at least one above the twin gain. The comparison uses unrounded changes from each arm’s own starting sample. For example, seed 20 missed in the primary comparison because its twin gained 1.17 units.

| Seed | Live | Twin | Live with cost | Twin with cost | Fixed | Primary | With cost |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 13 | 2.50 / 5.17 | 1.83 / 5.67 | 1.33 / 4.00 | 1.17 / 1.17 | 1.50 / 6.00 | miss | miss |
| 14 | 3.17 / 6.67 | 1.67 / 7.17 | 2.33 / 6.17 | 0.50 / 1.17 | 3.83 / 6.00 | win | win |
| 15 | 2.67 / 8.00 | 1.83 / 4.83 | 1.83 / 3.17 | 0.50 / 1.17 | 2.67 / 6.00 | miss | miss |
| 16 | 1.83 / 5.00 | 1.83 / 7.00 | 0.33 / 6.00 | 0.67 / 1.33 | 2.17 / 6.00 | miss | miss |
| 17 | 1.50 / 6.17 | 2.00 / 4.50 | 3.00 / 5.67 | 0.83 / 1.83 | 2.17 / 6.00 | miss | win |
| 18 | 1.83 / 6.83 | 1.67 / 7.00 | 2.83 / 7.00 | 0.83 / 1.17 | 4.17 / 6.00 | miss | win |
| 19 | 1.50 / 6.17 | 2.67 / 6.00 | 2.00 / 5.00 | 1.00 / 1.33 | 2.50 / 6.00 | miss | win |
| 20 | 3.50 / 6.00 | 2.33 / 6.50 | 2.83 / 5.33 | 0.67 / 1.83 | 3.33 / 6.00 | miss | win |

Across all checkpoints, 34 of 1,200 intact samples died in all four tanks. All were shadows (27 free, seven costed). They contributed zero essential units under the frozen rule. Two of the six free twin samples on seed 14 failed this way at the endpoint, which can favor the live arm in the only primary win. The world seed is the replicate. Sampled cells can share ancestry.

## Reproduction and checks

The [protocol](PLAN.md) and 11 source files were [frozen](../../experiments/reefgrow/FROZEN.json) before any confirmation run. The manifest SHA-256 was `c5a69f0294e655c6f3542f74bf1b50f7d16420e9be0cad80157a4aa6bb2dc76c`. The starting checkout was `70aeb9f4` plus the local implementation identified by those hashes. Deno 2.9.9 on macOS arm64 ran the panel from 21:48:08 to 22:19:01 Eastern. Two workers handled disjoint ranges, 13–16 and 17–20. Each ran the world stage followed by the assay stage. These commands reproduce the same panel sequentially from the Reef checkout with the frozen inputs.

```sh
out=runs/reefgrow/confirm
deno run -A --no-lock experiments/reefgrow/run.ts --out "$out" --confirm --seeds 13-20
deno run -A --no-lock experiments/reefgrow/run-assay.ts --out "$out" --confirm --seeds 13-20
deno run -A --no-lock experiments/reefgrow/analyze.ts --out "$out" --confirm --seeds 13-20 --json "$out/report.json"
```

All 40 worlds reached 200,000 steps. All 8,000 world censuses and 30,788 sampled tank endpoints passed the zero-residual check. All 200 checkpoints had six samples. A separate Python recount checked the digests and reconstructed the essential counts and paired decisions from saved scores. A second run of the frozen analyzer reproduced the JSON and console output byte for byte. Raw files, source snapshot, logs and recount script are local under `runs/reefgrow/confirm/`.
