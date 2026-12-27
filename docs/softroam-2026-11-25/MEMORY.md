# Soft Roam 2D · When the cue vanishes

23 December 2026. **The memory claim missed its confirmation bar.** We supplied two initially silent feedback connections. Evolution sometimes connected them to the senses and motors. Across 16 fresh worlds, two-sided steering after a food cue disappeared usually remained a minority behavior. Rung 4 stays open.

## What came back

The [recorded test](../../experiments/softroam/MEMORY-CONFIRM.md) required 12 of 16 worlds on each of three outcomes. We kept [all world results](../../experiments/softroam/steering-memory-results.json). The world pairs used the same 30 founders, food rules, turn limit of 48 and mutation probability of 0.3 as in [development](RETURN.md). Only the two starting feedback weights differed.

| Required outcome | Worlds passing |
|---|---:|
| A majority keeps turning both ways after the cue, above the original tank at 24,000 | 2/16 |
| Swimmer 2412 gains against its feedback deletion | 16/16 |
| Swimmer 1820 gains against its feedback deletion | 14/16 |

Each competition started at 10% and had to beat that share and the final share of the same three founder positions in an all-deletion tank. With mutation off, median shares at 4,000 steps were 82.1% for 2412 and 46.4% for 1820. The two neutral medians were 6.4% and 6.7%. These are two fixed development swimmers. Their advantage cannot establish the fitness of every new swimmer that passed.

| Step | 24,000 | 48,000 | 72,000 | 96,000 |
|---|---:|---:|---:|---:|
| Feedback tanks with at least one passing swimmer | 10 | 15 | 15 | 15 |
| With a majority above the paired original | 2 | 3 | 2 | 1 |
| Median share passing with feedback founders | 0.7% | 8.4% | 10.9% | 6.8% |

**Zero** worlds met the majority criterion at every sample. No swimmer in an original tank passed at any of those samples. The at-least-one counts describe occurrence only. The test requires at least 90° of additional signed turn in each direction, so weaker or one-sided responses can go uncounted.

## What to watch

In **Inherited changes**, world 1 starts with a straight swimmer. A right food input to signal A appears at step 483, followed by an output from A to turning at 1,289. At 21,433 swimmer 4938 acquires the opposite left input. Step back one change to see the right turn alone. These are the actual inherited networks in fresh cells facing the same vanished-cue test. Each family starts from the oldest passing survivor at 24,000, or the oldest survivor if none passed. The displayed chain includes the founder and all changes on that line.

In that world, 26 of the 27 members of 4938’s line passed at 24,000. At 48,000 the line accounted for all 352 swimmers and 304 passed. At 96,000 it still accounted for all 357 and only 138 passed. Inheritance of the lineage and persistence of the response diverged.

In **In the tank**, the first 32 eligible encounters per world supply 512 paired replays. We cleared both signals once at loss of contact in one copy. The camera omits other cells and tiles, which continue to affect the paths. The viewer opens on the first gain. Select all encounters, ties or reversals to see the rest.

| Outcome over the next 36 steps | More with signals | Equal | More after reset |
|---|---:|---:|---:|
| Food from the last sensed tile | 95 | 390 | 27 |
| Direct births | 13 | 490 | 9 |

Thirteen worlds had more favorable than unfavorable food comparisons, three tied. For births the split was five favorable, eight tied and three unfavorable. The 512 pairs share worlds. Reacquiring food is possible, and clearing both signals can also remove other information. These observations cannot substitute for the three required outcomes. The localized feeding benefit does not establish a general increase in births.

Every checked matter residual was zero. The unedited copies agreed with the uninterrupted tanks after 36 steps. The saved panel uses the original test unchanged. Only an agent has watched these fresh replays.

## Inspect without evolving new worlds

With the evidence bundle unpacked, run the following from its root. The first command rechecks stored survivors and writes the summary. The second checks counts, pedigrees, paired paths and verdicts. The third rebuilds the viewer.

```sh
deno run -A --no-lock experiments/softroam/steering-memory-confirm.ts runs/softroam/memory summary
node runs/softroam/memory/audit.mjs
deno run -A --no-lock experiments/softroam/steering-memory-watch.ts runs/softroam/memory
open runs/softroam/memory/watch.html
```
