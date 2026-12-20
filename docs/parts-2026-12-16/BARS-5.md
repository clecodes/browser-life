# Parts: the cut test on fresh worlds. Bars, written before the run

17 December 2026. Follows [NOTE-4.md](NOTE-4.md), where each build came back after being cut to six bodies in its
own world, on three worlds that had already been looked at. This is the confirmation on worlds nobody has seen.

**No rule changed.** Code state: commit 825c1747 plus `tools/parts/cull.ts` (a new `sham` mode; rows are written
only after the copy check) and the new scorer `tools/parts/score-confirm.ts`. The kernel is untouched. The hashes
of the files the run uses are in `frozen.sha256` beside the raw rows.

**Seeds 31 to 46 are fresh.** No file under the run folder mentions them, and nothing has been run on them.

## What changed from the round before, and why

- **A control that is a different history each time.** Before, the control marked six bodies and removed nothing,
  so every draw was the same run. Now the control (the sham) marks the same six bodies the cut leaves, then removes
  other bodies of either build until as much matter has gone to the reservoir as the cut sent. Same food pulse,
  same six bodies, but they still live among their own kind.
- **Back means number and share.** These worlds are short of matter, so any cut is followed by a pulse of food and
  some regrowth is expected whatever the builds are. A build counts as back only when it has half its old number
  **and** half its old share of all bodies.
- **Every bar is scored by the tool.** The scorer stops if a row is missing, repeated, or from a different run.

## What was looked at first (not evidence)

The whole pipeline was run on the three seen worlds (21, 22 and 25), five draws each.

- **Every draw ran and the scorer read it.** With three worlds the scorer reports "inconclusive", as it should.
- **Cut to six, the build came back** in 13 of 15 draws for the motor build and 15 of 15 for the sessile build.
- **The same six among their own kind** reached the same mark in 6 of 15 draws (motor) and 5 of 15 (sessile). When
  they did, they had become the whole build: descent in these worlds is all or nothing within 5,000 steps.
- **The qualifying rule was set here.** Seed 22 holds its split with only 12 and 10 grown bodies, so the rule keeps
  the split test's own floor of 5 grown bodies per build.

## The run

Once.

**Step 1, which worlds qualify.** Seeds 31 to 46, the split test's world (one wall founder `<PPPP`, drift share
240, both stillness rules, copy errors off from step 30,000), run to step 90,000. A world **holds a split** when,
among grown bodies at step 90,000, those with a motor cell and those without are each at least 5 and at least
15% of the grown, the ones without took 60% or more of their food from drift, and the ones with took 60% or more
from the ground.

**Step 2, the cut.** For every world that holds a split, from copies of that world at step 90,000, for each build
(by program: asks for a motor, or does not) and each of 5 draws of which six bodies stay:

- the cut: every other body of the build is removed, its matter sent to the reservoir. Then 20,000 steps;
- the sham: the same six are marked, and other bodies of either build are removed until the same matter has gone.
  Then 20,000 steps, counting the marked six's descendants.

A world where either build has fewer than 24 bodies at the cut is not tested (six left would be less than a
four-fold cut).

**If fewer than 4 worlds are tested, the result is "inconclusive" and no bar is scored. The seed range is not
extended.**

With Q worlds tested, a world bar needs two thirds of them, rounded up.

| # | Question | Passes when |
|---|---|---|
| C1 | Does the motor build come back when thinned in place? | In two thirds of the worlds, in 3 or more of 5 draws, 20,000 steps after the cut it has half or more of its number and half or more of its share of all bodies from before the cut |
| C2 | Does the sessile build come back? | The same, for the sessile build |
| C3 | Do six motor bodies do better alone than among their own kind? | Over all draws in all tested worlds: the cut six reach that mark (half the build's old number and share) in 60% or more of draws, and in at least twice as many draws as the marked six do under the sham |
| C4 | Do six sessile bodies do better alone than among their own kind? | The same, for the sessile build |

**Forecast, written first.**

- About 6 of the 16 worlds hold a split (it was 3 of 8), and 4 or more are tested. A real chance of "inconclusive".
- C1 and C2 pass.
- C4 passes.
- C3 uncertain: on the seen worlds the motor six alone beat the six among their own kind by 13 draws to 6, only
  just twice as many.

**What each outcome would mean.** C1 and C2 passing on fresh worlds says the earlier result was not an accident
of three worlds: where a wall line splits, each build refills its own place. C3 and C4 passing says the refilling
is more than the food pulse and more than the luck of descent, because the same six bodies with the same pulse do
worse when their own kind is still there. C1 or C2 failing says NOTE-4 does not carry over.

**Not tested:** why only some worlds split; a cut where the dead leave food; cuts of other sizes; any world rule
other than this one. The sham removes bodies of both builds, so it also thins the other build; the cut does not.
