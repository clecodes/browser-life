# Soft Roam 2D · Does the swimming rhythm return?

23 December 2026. The owner found the [development family](UNDERFOOT.md) promising. We ran the [one planned confirmation](../../experiments/softroam/GAIT-CONFIRM.md) on 16 fresh seeds. Only an agent has watched the fresh paths.

**Swimmer 6443 repeatedly beat its parent. The full claim failed.** The circuit helped in head-to-head competition. The evidence falls short of showing that rhythmic timing itself drove the advantage or that this tank reliably evolves and retains it. Keep the two-sample feedback founders as the incumbent. The third sample remains an optional setting. Rung 4 stays open.

## Watch two families

In the local [lab](../../apps/lab/softroam/steering.html) choose **Fresh worlds**. The first fresh comparison in each arm follows the fixed panel order. The two examples below were chosen *after scoring* because you can see the movement and compare two routes to the same feedback loop. Both start with the same 30 straight-swimming founders. In each replay the animals swim separately at 60 reserve from zero signal history. Hide labels to judge the paths. These are standardised swims, not the original encounters.

* **World 9, three samples, swimmer 8304.** Parent 7845 circles tightly. At step 35,951 a mutation connects signal A to B at +16. B already feeds back into A at −16. The new swimmer weaves along a widening arc. Its first daughter 8389 weakens B’s self-connection from 63 to 47 and goes back to circling. In the mutation-free test 8304 reached 128 of 341 against its parent, above the neutral 13 of 331. In the evolving tank its entire line was gone by step 48,000.
* **World 7, two samples, swimmer 22139.** The cross-connections were already in place when A’s self-connection rose from 63 to 79 at step 93,243. A broad, smooth turn becomes a rippled arc. First daughter 22352 inherited the weights unchanged. Undoing that single change removes the ripples. Putting it back restores the whole path. Two members of this family survived to step 96,000, both passing. This was close to the endpoint. We did not run a contest on this two-sample family.

Both ended with the same four internal weights. A kept 79/64 of its last value and took −16/64 of B. B kept 63/64 of its last value and took +16/64 of A. Outputs use integer truncation and saturation. With the other inputs fixed, each signal pair reached a 45-step cycle after 17 steps. The networks differ elsewhere, including the signs of the fullness input to B and the output from A to steering. Evolution arrived at the same internal wiring by different routes. This observation came from looking at the replays and pedigrees. It cannot change the verdict.

## Can the old circuit spread from rarity?

Start three copies of 6443 among 27 residents in each fresh three-sample world. The protocol’s “one random placement per seed” uses one of ten disjoint triples. Order the founders by serial number and count from zero. The preassigned offset picks that position, the position ten later and the position twenty later. All contests on that seed use those same places.

Disable all mutation for 4,000 steps. A win requires a final share of living descendants above 10% **and** above the share of identical residents tagged in those same positions. Each row needed 12 of 16 wins. Median shares refer to the rare line, across the 16 seeds.

| Resident or intervention | Above 10% | Wins | Median share |
|---|---:|---:|---:|
| Direct parent 6373 | 16 | 16 | 49.1% |
| Parent with both swimmers forced to full thrust | 15 | 15 | 47.3% |
| Copy of 6443 with signal A disconnected from turning | 15 | 12 | 25.4% |
| Same copy with a steady turn replacing A | 12 | 11 | 23.3% |

The change from 6373 to 6443 doubles the A-to-B weight from 16 to 32. Body size is fixed. Even at equal full thrust, the mutation usually helped. Cutting the path from A to turning in *both* competitors reproduced the disconnected neutral counts and totals on every seed.

**Strongest alternative explanation.** The parent spends too much time in a small circle. A less curved path could suffice. The steady-turn copy adds −2 heading units per step in empty water at reserve 60, the nearest integer to 6443’s average of −45/26. This control cannot match the mean turn throughout a lifetime of changing reserves and food cues. It also failed to separate the two swimmers at the agreed threshold. The circuit changes more than the timing of a turn.

## Can evolution find and keep the behavior?

Both tanks had 30 identical founders with two silent 63/64 self-connections. The third sample adds only a reading of food underfoot. In both tanks each division has a 60% chance of a single attempted weight change. Only the world determines who leaves offspring.

| Measure across 16 seeds | Three food samples | Two food samples |
|---|---:|---:|
| Any qualifying swimmer at a scheduled sample | 11 | 8 |
| Any at step 96,000 | 4 | 6 |
| Strict majority at step 96,000 | 0 | 0 |
| Largest final fraction | 51/340 | 174/348 |
| First sampled family still present at the end | 1 | 2 |

The predeclared repeated-evolution test required a strict majority in at least 12 three-sample tanks at the final observation. Zero passed. The separate test for adding the third reading required that majority **and** a larger share than in the paired two-sample tank. Zero passed. Exactly half in two-sample world 13 is a tie. Those 174 swimmers were outside the family of 8358, the first qualifying swimmer sampled in that tank. The same distinction matters in three-sample world 6, where the first family also disappeared before 51 other swimmers qualified.

The assay requires the signal pair to repeat within 256 steps and the repeating cycle to accumulate 22.5° or more of turns each way. Two further cycles must agree. Long cycles of tiny corrections can pass. In the films some paths look nearly circular or show only shallow ripples. The numerical result alone does not establish visibility. Across 88,712 survivor checks, 18 three-sample and 142 two-sample cycles did not resolve in time. Those counted as misses, including 10 and 54 respectively at the final sample.

The first qualifying family in each tank was picked at the earliest positive 12,000-step sample, taking the lowest passing serial. We traced that animal back to the first passing network in its uninterrupted run of passing parents. Two parental cycles were unresolved, in three-sample world 15 and two-sample world 12. For those two we cannot say the change created a new rhythm. Undo and restoration reproduced the exact paths and digests in all 19 comparisons. Fourteen of the 19 innovators had a recorded daughter. Twelve of those first daughters qualified. Lifetimes near the endpoint are truncated. In the three-sample tanks only four of the 11 new mutants gained against their own parents under the same competition rule. These descriptive contests reuse the environment where each family arose.

## Records and checks

The [scored records](../../experiments/softroam/steering-gait-results.json) include every census used, transition, contest and neutral share. The files in the evidence archive also contain every birth and the sampled survivor lists. All 32 histories and 166 competitions passed the matter checks with exactly zero residual, checked at least every 128 steps and at the endpoints. The independent audit rebuilt the networks across 735,096 births, evaluated turns without the world kernel, and checked the sampled counts, lineages, film headings and contest scoring. The competition check uses the saved counts.

From the extracted archive root, regenerate the comparison from existing histories without running any new evolution.

```sh
out=runs/softroam/gait-confirm
shasum -c "$out/inputs.sha256"
deno run -A --no-lock experiments/softroam/steering-gait-confirm.ts "$out" summary
deno run -A --no-lock experiments/softroam/steering-gait-watch.ts "$out"
node "$out/audit.mjs"
```
