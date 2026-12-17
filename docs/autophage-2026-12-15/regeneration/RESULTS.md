# Testing nine mutation paths for better regeneration

15 December 2026 · Cadence Garden · [Screen design](../PLAN.md) · [Original Autophage study](../STUDY.md)

**Stop after screening. None of the nine paths earned confirmation.** All six distinct first edits preserved the parent’s physical trajectory through growth, injury, repair and both intact controls on all 16 seeds. Some double edits helped on individual seeds. No path showed a reliable recovery advantage over the parent and both single edits.

The bottleneck was comparable injury. **Only 12 of 144 path–seed comparisons** met all injury checks. The best-covered path had three, against a requirement of 12 per path. With so many forced ties, every path’s median improvement was zero. That is a limit on what we can learn from this assay. It does not imply equivalent repair speeds.

## What happened on each path

Each row compares the parent P, the first edit alone A, the second edit alone B and both edits AB. Recovery counts use all 16 seeds. The two rightmost columns show median paired steps saved by AB **before** the comparable-injury rule, with the 2,050 penalty for individual failures retained. These descriptive columns show that even ignoring injury imbalance, no path reached the required 100-step median improvement against both controls. P and A gave identical results.

| Path | Cluster | A then B, slot and delta | Clean P / A / B / AB | Comparable / 16 | Raw gain vs P | Raw gain vs B |
|---|---:|---|---|---:|---:|---:|
| 1 | 4 | 93 −12, 101 +12 | 13 / 13 / 10 / 12 | 2 | 0 | +25 |
| **2** | **4** | **93 −12, 109 +12** | **13 / 13 / 13 / 14** | **3** | **0** | **+25** |
| 3 | 4 | 109 −12, 101 +12 | 13 / 13 / 10 / 12 | 2 | +25 | +50 |
| 4 | 10 | 145 +12, 97 −12 | 11 / 11 / 2 / 2 | 1 | −1,025 | 0 |
| 5 | 10 | 93 −12, 101 +12 | 11 / 11 / 8 / 7 | 1 | −50 | 0 |
| 6 | 10 | 93 −12, 109 +12 | 11 / 11 / 9 / 7 | 0 | −175 | 0 |
| 7 | 10 | 109 −12, 101 +12 | 11 / 11 / 8 / 11 | 2 | 0 | +50 |
| 8 | 10 | 149 −12, 109 +12 | 11 / 11 / 9 / 9 | 1 | −25 | 0 |
| 9 | 10 | 145 +12, 89 +12 | 11 / 11 / 3 / 3 | 0 | −1,000 | 0 |

**Path 2** was the only double edit with more clean recoveries than all three controls. It gained one clean recovery. On its three comparable seeds it lost to the fastest control by 50 steps, recovered when all controls failed, and won by 50 steps. The same changes in cluster 10 (path 6) produced fewer clean recoveries than the parent.

![Injury checks by seed. Three comparable trials beat the fastest control by at least 100 penalized steps.](injuries.svg)

Of 144 comparisons, 93 had at least one ineligible injury and another 39 had eligible injuries that differed too much. Across both groups, 122 failed the absolute removed-mass comparison. Three comparable trials met the 100-step gain against the fastest control, on paths 2, 3 and 7. Two shared seed 74105. The 144 comparisons share worlds and are not independent samples.

The score is the first 50-step census from which the same remnant stays at or above 90% of its original target mass through step 2,000. Clean recovery requires agreement between the 25- and 50-step tracking checks at the end. Failed cases score 2,050. When injuries are incomparable, all four paired times score 2,050. Gains in the figure subtract AB’s score from the lowest control score on that seed. The formal decision uses three separate paired medians across all seeds.

## Three trials worth inspecting

**Path 2, seed 74111.** Only the double edit recovered cleanly. From step 600 after injury onward, the double met the 90% threshold at every 50-step census. Its final mass exceeded every control in absolute terms as well as relative to its own target. The parent fell just short of the cutoff. A 2,050 failure penalty makes the time difference look large. It does not measure when the parent might eventually recover.

| Genome | Target | Removed | Immediate remnant | Final remnant | Final / target |
|---|---:|---:|---:|---:|---:|
| Parent | 4,114 | 1,232 | 2,882 | 3,656 | 88.9% |
| First edit only | 4,114 | 1,232 | 2,882 | 3,656 | 88.9% |
| Second edit only | 4,127 | 1,265 | 2,862 | 3,592 | 87.0% |
| Both | 4,018 | 1,228 | 2,730 | 3,775 | 94.0% |

**Path 3, seed 74105.** Every control recovered. The double took 200 steps, the parent and first edit took 400 and the second edit took 500. Here the advantage is a measured time difference with no failure penalty.

**Path 5, seed 74104.** The double took 350 steps against the parent’s 1,700. The second edit alone also took 350. Comparing only to the parent would have credited the two-step route with a gain available in one step.

These examples were chosen after seeing the screen. They share backgrounds with the other paths and cannot establish a general benefit.

## Why the test lost so many comparisons

The injury algorithm increases a disc’s radius in whole cells until it covers roughly 30% of a component’s **cells**. The endpoint depends on the **mass** removed from that component and on the mass left in the tracked remnant. A change in growth can change all three quantities before repair begins. The equal-injury rule protects the comparison, but the low match rate leaves few informative pairs. This screen cannot distinguish a small repair effect from limited ability to measure it.

For a future diagnostic, separate growth from repair. Grow one parental world, choose and apply one injury, then fork that exact injured state into four copies. Change only the expressed controller weights in the surviving lineage at the fork. Include a sham rewrite of the parent and intact controls. Test whether the double still helps after an identical injury. Use fresh seeds, freeze the design first and keep this distinct from a whole-life assay. Such a test would miss advantages that require development under the edited controller.

## Validation and provenance

- [Plan](../PLAN.md) and [manifest](manifest.json). The design uses fixed, constructed controllers, mutation off, 3,000 growth steps, separate 2,000-step recovery, tile injury, light and dark branches, and the existing [recovery observer](../../../experiments/recovery-accessibility/observer.ts). The two founders had already been selected for recovery. Neither was demonstrated to be stalled in an active search.
- The local Apple M1 Max ran independent single-world GPU lanes with CPU lesions. This substituted an exact GPU comparison of every physical channel and ledger word at every step for the proposed all-CPU comparison. The simulator package, frozen registration and previous assay were unchanged.
- At calibration seed 73001, the reference CPU matched the standard evaluator’s boundary hashes. The batched result matched its full evaluation and observation trace. The comparator caught the known step-86 divergence and accepted an identical control. Four more complete evaluations at 74101 matched the standard evaluator, including both clusters and the last GPU lane.
- An early implementation inherited the default minimum component mass of 256 in two places. The pinned evaluator uses 128. The extra checks caught this difference. We stopped after six completed seeds, fixed the two calls, recalibrated and reran the entire panel. Only the corrected run is analyzed. The first six seeds’ observer traces and physical comparisons were unchanged. Individual counts and mean component mass changed.
- Independent CPU replay of cluster 10, parent and slot 145 +12 at seed 74101, matched every branch endpoint and the full per-step silence decision. Both 23-world batch replays (74101 and 74116) matched their original JSON byte for byte. The reader rechecked all 368 unique cases, their initial hashes, observer evidence and seven boundary balance records. All were viable after growth and light-dependent. All recorded matter and energy checks passed.
- The two Deno protocol tests and 50 existing Vitest checks passed across the recovery observer, pinned CPU hashes and frozen preregistration. A second read regenerated the tables, manifest and figure byte for byte.
- Seeds 74201–74232 remain unused. The plan stops here. No stalled-search comparison or heritable rule change was attempted. This experiment measures access to useful edits in fixed founders. It cannot demonstrate spontaneous escape from an evolutionary plateau.

[All 368 cases](cases.csv) · [144 paired comparisons](quartets.csv) · [Decision table](summary.json) · [Reproduction instructions](../../../experiments/plateau-access/README.md) · Raw records are kept locally (`runs/plateau-access/v2`), not in Git
