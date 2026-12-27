# Soft Roam 2D · Keeping a movement

**If this works completely, you will see** a swimmer invent a new movement, then watch descendants keep using it many generations later. Undo one inherited change in a late descendant and the movement disappears.

23 December 2026. Exploration on seeds 1 and 2 with the same two-sample feedback founders. In the earlier 60% copy-error run on seed 2, 59 of 62 daughters born to rhythm-positive swimmers still qualified, yet no qualifying swimmers remained at 96,000 steps. Test whether the ordinary random risk of dying, even on a full stomach, interrupts new families. Reduce that risk for everyone, then remove it, leaving starvation intact. Compare at matched copy-error rates. Follow every birth and distinguish a continuous chain of inherited movements from an old swimmer surviving, a cousin rediscovering the movement, or a family prospering after it lost the movement. Look for both the earlier [rhythm](GAIT.md) and [turn after a lost cue](RETURN.md). Fewer deaths could also mean fewer opportunities to invent.

## Decision

Keep the original setting of one random death chance in 2,000 per step. One reduced-risk branch kept descendants that the other branches lost. The change did not reliably preserve either movement. We found the most revealing example of retention **in the original tank** by looking at each birth along a single line. No new seeds were used. Only an agent has watched these replays. Rung 4 remains open.

## A turn that outlasted the way it was made

Open **Keeping a turn** in the [local lab](/softroam/steering.html?seed=1&turn=48&trace=1&mutation=0.3&ground=0&wear=2000). The movie replays the recovered networks in identical individual swims. The animals face right. Four steps of food on the left or right are followed by 36 steps with the food gone. A passing response requires at least a quarter turn of additional steering on **both** sides compared with each of an empty swim, zero turn and clearing both signals once when the cue disappears. The tests start with zero signal history. They show what the animals could do, not what happened at every encounter.

On seed 1 at 30% copy errors the final swimmer with the longest continuous chain was **22795**. All 112 transfers from swimmer 2412 passed this test. At the end 224 of 352 living swimmers were still on unbroken branches from that particular origin. The replay lets you step through all 113 animals. The family and the following comparison were selected after inspection.

* **Birth 0, swimmer 2412.** Its parent 2405 turns after a right-hand cue. A weight from the left feeler to signal B changes from 0 to 16. B already feeds the motor. Now the left cue also works.
* **Birth 18, swimmer 5733.** Earlier mutations had connected the left feeler to signal A. A new weight of −16 from A to B completes a second route. Remove the direct input from both parent 5706 and daughter 5733. The parent goes straight. The daughter still turns. Either route alone passes the original test, removing both loses the left turn, and restoration exactly reproduces the path. The right turn still works.
* **Births 18 through 29.** All 12 swimmers on this branch pass with either route removed individually. At birth 30, swimmer 7660 inherits weaker feedback from A to itself, 63 to 47. With only the indirect route, the post-cue turn drops from 382 to 222 units out of 1,024 per circle. You can still see a bend. It now falls short of the 256-unit bar.
* **Birth 112.** Even with that weaker second route, the unedited response has survived. The direct input has strengthened to 48. Cut only A to B and the left turn still passes at 282 units. Cut only the older direct input and a 222-unit bend remains. Cut both and the left turn disappears. Restoring both weights restores all 41 positions on both swims.

### Was carrying both routes useful?

Three rare swimmers competed against 27 residents for 4,000 steps without mutation. Rotate the rare swimmers through ten disjoint triples per development seed. A win needs more than 10% of survivors and a larger share than the same positions tagged in a tank of identical residents. These are 20 placements in **two environments**.

| Rare swimmer against resident | Wins on seed 1 | Wins on seed 2 | Median final share |
|---|---:|---:|---:|
| 5733 against its parent 5706 | 3 | 4 | 9.6% |
| Same pair with the direct input removed from both | 10 | 9 | 62.7% |
| Parent with direct input against itself without it | 10 | 10 | 75.6% |
| 22795 against itself with A to B removed | 1 | 0 | 5.4% |

The early pair have constant full thrust, identical bodies and just one different weight. The second route helps when the direct input is missing. With the direct input intact we found no clear advantage. The later swimmer also has signal-dependent throttle, so its contest cannot isolate steering.

**Strongest alternative explanation.** Two routes happen to contribute to the same turn. The extra route could have spread by chance or alongside other favorable changes. A knockout demonstrates that either route can suffice. Selection never saw a special reward for surviving a knockout. The competition with mutations disabled cannot tell us whether resilience to future copying errors would help. The two-sided behavior persisted much longer than the demonstrated redundancy.

## Does avoiding random death keep an invention?

We reran the two-sample tanks for 96,000 steps at each combination of two development seeds, three risks and three copy-error rates. All had the same 30 founders, two silent feedback connections, food, wear-independent upkeep, motor limits and division rules. All four previously recorded controls at 30% and 60% reproduced their exact digests. Across 352,515 births after the founders we scored each inherited network. When a child fails, a later positive descendant begins a new chain. No ability is scored in the simulation itself.

The entries show the **most consecutive parent-to-daughter transfers of the vanished-cue response ending in a living swimmer**. Zero includes a swimmer with no qualifying parent. The complete [results](../../experiments/softroam/steering-retention-results.json) also give origins, wider family counts, longest historical chains, unresolved checks, deaths and competitions.

| Seed | Copy errors | 1 in 2,000 | 1 in 8,000 | No random death |
|---|---:|---:|---:|---:|
| 1 | 30% | 112 | 87 | 0 |
| 2 | 30% | 0 | 2 | 0 |
| 1 | 60% | 4 | 13 | 3 |
| 2 | 60% | 4 | 0 | 3 |
| 1 | 90% | 17 | 0 | 0 |
| 2 | 90% | 5 | 11 | 2 |

**Rhythm.** None of the 18 tanks ended with a qualifying swimmer whose parent also qualified. Three had a single positive swimmer at the end. The longest observed chain anywhere reached 11 transfers. The earlier empty-water test found no repeat within 256 steps for 414 swimmer records. They break the measured chains, so lengths are lower bounds. In 16 cases the first passing swimmer followed an unresolved parent. Those starts need not represent new inventions.

In the original seed 2 tank at 60%, 55 of 89 rhythmic swimmers died while still above or at the minimum store. Looking specifically at the last carrier of each of the 30 chains, 15 died from wear, 15 ran out of food. Eliminating wear cut births from 22,672 to 17,622 and yielded no qualifying rhythms there. Removing a cause of death also changes turnover, competition and where matter goes.

### Start from the very same families

As a check on discovery versus retention, branch the entire original population at step 24,000 for the familiar 30% runs and 48,000 for the 60% runs, where seed 2 still had rhythmic swimmers. These times came from earlier exploration. Keep mutation on. Follow only uninterrupted descendants of positive swimmers present at the cut, excluding the starting swimmers themselves. Each fraction gives their share among all survivors 24,000 steps later.

| Seed and ability | Starting carriers | 1 in 2,000 | 1 in 8,000 | No random death |
|---|---:|---:|---:|---:|
| 1 · cue · 30% | 329 | 267/359 | 201/399 | 275/408 |
| 2 · cue · 30% | 266 | 196/351 | 102/384 | 173/409 |
| 1 · cue · 60% | 37 | 0/358 | 26/396 | 0/408 |
| 2 · cue · 60% | 30 | 0/347 | 0/381 | 0/410 |
| 2 · rhythm · 60% | 3 | 0/347 | 0/381 | 0/410 |

No other branch started with rhythmic swimmers. The reduced-risk branch on seed 1 retained 26 qualifying descendants. Its starting group included seven qualifying lines, and the pooled branch counts cannot tell which contributed those descendants. Lower mortality by itself looks insufficient. The branches compare whole ecosystems. They cannot assign a particular loss to the death of one swimmer.

All checked matter balances were exactly zero. The original branches matched the uninterrupted survivor lists and tracked descendant counts at each 1,000-step census. All competition survivors matched the expected inherited weights. The raw archive includes the 18 pedigrees, death records, positive serials, branch censuses, placement results and standalone movie and player.

## Reproduce

From the project root use a fresh output directory for the simulation. The last three commands work directly from the saved raw archive with its output directory.

```sh
out=runs/softroam/retention
base=experiments/softroam/steering-retention
deno run -A --no-lock "$base.ts" "$out"
deno run -A --no-lock "$base-score.ts" "$out"
for seed in 1 2; do for rate in 0.3 0.6; do deno run -A --no-lock "$base-fork.ts" "$out" "$seed" "$rate"; done; done
for job in {0..19}; do deno run -A --no-lock "$base-contest.ts" "$out" "$job"; done
deno run -A --no-lock "$base-score.ts" "$out" summary
deno run -A --no-lock "$base-watch.ts" "$out"
deno run -A --no-lock "$base-results.ts" "$out"
```
