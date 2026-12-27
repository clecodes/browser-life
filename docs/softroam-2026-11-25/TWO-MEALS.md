# Soft Roam 2D · Two meals in one life

23 December 2026. **If this works completely, you will see** the same swimmer reach food twice after its feelers lose contact, relying first on one signal and then the other. Remove the relevant connection and the swimmer misses the meal. Restore it and the turn comes back.

The [interruption experiment](INTERRUPTIONS.md) left open whether a real swimmer ever uses both routes, and whether longer memory helps the family spread. Reconstruct the actual crowded history on development seed 2. Replay encounters from the family of 12293 and its later branch 15082 with the rest of the tank still running. Separate the B-to-steering connection from B's ability to remember beyond a single step. Check competition from rarity on the same two development seeds with mutation disabled. This is an audit of the existing discovery. Keep the founders and world rules unchanged. Reserve fresh seeds for an owner-reviewed result.

## What happened

**One swimmer reached two meals using a different signal each time and divided after each meal.** The first two scenes show swimmer 14879. It also had a third daughter, 15281, later in its life. Switch off the labels to judge the motion. Only an agent has seen this replay.

Open `runs/softroam/two-meals/watch.html` directly from the extracted archive or rebuild it below. With that file in this checkout and `pnpm dev` running, the [local lab page](/softroam/steering.html?seed=2&trace=1&turn=48&mutation=0.3&ground=0&wear=2000&pattern=short&lapse=1) links to **Two meals in one life**.

| First step with both feelers empty | Signal carrying the reading | Steps to first bite | Steps to division | Food from that tile in 36 steps | Daughter |
|---|---|---:|---:|---:|---|
| 80,779 | A | 11 | 17 | 56 | 14985 |
| 81,103 | B | 12 | 16 | 40 | 15058 |

Neither feeler detected food again for 36 steps in either original encounter. The two windows began 324 steps apart, on different tiles. The full tank kept running with neighbors, contact, mutation, wear and food drops. Each replay starts from the actual history for that encounter. The second comparison does not continue the altered first one.

In each case the swimmer needed food from the target tile to divide along the recorded path. The division threshold is 120 units. The first time it began the comparison with 88 and took 28 units from this tile and four elsewhere by division. The second time it started with 104 and took 20 units from this tile alone. Earlier or later bites are excluded from this calculation.

Each time, run three separate edits when both feelers first read zero. Clear the remaining signal once, remove its steering link, or disable its self-connection while keeping the accumulated signal for the next motor command. All six copies missed the target tile and failed to divide within the window. Removing the other signal's steering link preserved both meals and divisions in their respective replays. Removing and repairing the active link before moving matched every displayed frame and the whole tank digest. This only tests a short interval.

## The inherited change

Founder 17 had two silent feedback weights. On this branch a direct connection from the left feeler to steering appeared in 119. A right input to A appeared in 1886, A reached steering in 2552, and a left input joined in 6331. Later, 10487 and 10947 connected the two feelers to B. Neither could turn through B yet. At step 66,808 swimmer **12293** gained the B output, weight 32 from 0 to −16. A and B can now each steer from earlier food samples. No copying rule asks for two routes. The world picks which signal stops updating every 64 steps. There is no evidence that the animals choose when to switch.

Replay each encounter with a recovered network in 14879's body from the first reading, before any signal accumulates. This is a transplant. It starts from the same heading, position, store and neighbors and keeps the same random keys for that cell.

| Network | First tile | Second tile |
|---|---:|---:|
| Founder 17 | 0 | 0 |
| Parent 11121 | 56 | 0 |
| Innovator 12293 | 56 | 40 |
| Descendant 14879, 12 births later | 56 | 40 |
| Daughter 14985 | 56 | 40 |
| Daughter 15058 | 56 | 40 |

Both daughters reproduced the response. The first copied all 40 weights. The second changed weight 39, which reads an inactive input here. Scene 7 also shows the first daughter feeding in her own life. Swimmer 14879 branched from 14584 through 14728, before the separate lineage through 14817 and 15082. The two meals do not vindicate the later loss of a direct steering connection.

## How selected is the film?

We searched the family of 12293 for carriers of the same active signal equations and both steering links. Other weights can vary. The interval must start with both signals zero, followed by readings of a single tile on one side, then two empty feelers, one nonzero signal and food still present at that tile. The cell must be off the tile. The sensor can still be over other tiles before or after this interval. The signal at loss defines A or B. A block boundary can change which signal receives the next write.

Of 709 swimmers with an eligible encounter, 434 had at least one on each signal. Keeping the first of each kind per animal and requiring separate windows on different tiles leaves 413. Of those, **25** reached both targets before any fresh reading could guide movement and missed both under all three edits. Only **14879** also divided after each first bite and failed to divide in every altered replay. We selected it after inspecting outcomes. The 121 extra encounters collected for viewing on the 15082 branch do not enter these counts.

Across 1,143 first encounters, removing the active steering output at loss of contact yielded the following comparisons. Counts include deaths, including any food taken on the death step. Later sensing is allowed in this table.

| Intact swimmer vs removal | More | Equal | Less |
|---|---:|---:|---:|
| Food from last sensed tile | 507 | 583 | 53 |
| Food from any tile | 542 | 479 | 122 |
| Direct births | 81 | 1,050 | 12 |

The 36-step comparisons share a tank and a family. They cannot establish recurrence. A counterexample is **17286 at 93,533**. It missed, while its copy with B cleared reached the food and divided. The controls do not guarantee that more turning is always useful.

## Does longer memory matter in competition?

Three rare swimmers start among 27 residents. No mutation. Each tally uses ten disjoint founder placements in each of two development seeds. The rare family has to exceed 10% after 4,000 steps and beat the same places tagged among identical residents. The one-step controller loses B's self-connection from the start, which also reduces accumulation while food is visible. The controller without the link loses only the B output. Both types can still turn through A.

| Rare controller's background | Intact vs no link | Intact vs one step | One step vs no link |
|---|---:|---:|---:|
| 12293, inherited thrust | 14/20 | 15/20 | 4/20 |
| 12293, full thrust | 15/20 | 17/20 | 5/20 |
| 15082, inherited thrust | 19/20 | 20/20 | 6/20 |
| 15082, full thrust | 17/20 | 17/20 | 7/20 |

The middle column has different residents. The first column reuses the earlier contests. A separate temporary intervention keeps both signals and their feedback intact. Silence only the B steering output on steps when **neither** feeler reads food in rare swimmers. Against the same no-link residents, 12293 then finished below its unmodified share in 15 of 20 placements at each thrust setting. Silencing it **during** contact also hurt in 17 and 13 placements respectively. Both timing intervals appear useful. Neither uniquely explains the advantage. The temporary edits are confined to mutation-free assays and repaired for the next step including newborns.

Finally, intervene just once at 12293's actual birth with evolution left on. Restoring the output reproduced the original 1,485 later family births and 244 living descendants out of 319 at 96,000. Restoring the parent instead produced two births and the family died out by 67,903. Removing only feedback produced 280 births and 12 living descendants. Copy errors can change the network again. These are descendants of a birth, regardless of their later abilities. Small changes can redirect subsequent encounters, so a single historical fork cannot establish a typical effect.

**Decision.** Strong evidence of a useful second route in this family. Selection for ordinary food steering under interruptions could incidentally provide redundancy. We have no new independent worlds and no basis to change the default. Rung 4 remains open. The next decision belongs to the viewer.

## Reproduction

[Saved measurements](../../experiments/softroam/steering-two-meals-results.json) include the lineage, the selected comparisons, all tallies and the timing controls. The evidence archive includes the original interrupted history and previous matched competition rows. From its extracted root, rebuild the lab replay with the last Deno command below. The film command also requires the workspace dependencies, Chrome and ffmpeg. To repeat the analysis in this checkout, run the whole block.

```sh
set -e
p=experiments/softroam/steering-two-meals
mkdir -p runs/softroam/two-meals
deno run -A --no-lock "$p.ts" scan
deno run -A --no-lock "$p-encounters.ts" measure
deno run -A --no-lock "$p-birth.ts"
for part in contest timing; do
  for i in {0..19} summary; do deno run -A --no-lock "$p-$part.ts" "$i"; done
done
deno run -A --no-lock "$p-clips.ts" 14879-80779 14879-81103 17286-93533 12312-66919 12312-67305 14985-80972 14985-81830 17511-93710 17511-94179 15082-82230 12293-67031
deno run -A --no-lock "$p-results.ts"
node "$p-record.mjs" runs/softroam/two-meals
node "$p-record.mjs" runs/softroam/two-meals --quiet
```
