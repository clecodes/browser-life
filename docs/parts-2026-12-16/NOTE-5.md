# Parts: the cut test on fresh worlds, and what happens when the dead leave no food

17 December 2026. Bars and forecast: [BARS-5.md](BARS-5.md), written and frozen before the run. Earlier rounds:
[NOTE-3.md](NOTE-3.md) (the split), [NOTE-4.md](NOTE-4.md) (the cut test on seen worlds).

**Result: 4 of 4 bars on fresh seeds 31 to 46.** Where a wall line splits into a sessile build and a motor build,
each build refills its own place after being cut to six bodies, and six bodies alone do better than the same six
among their own kind. Four worlds qualified, which is the least the bars allowed.

No rule changed. The kernel is as committed in 66a0de95.

## The confirmation

Sixteen fresh worlds were run to step 90,000. **Four held a split** (seeds 33, 36, 44, 45), about the rate seen
before (3 of 8). The other twelve ended as one way of living: five with no motor bodies at all, five where nearly every
grown body has a motor and eats both foods, and two mixed (seeds 43 and 46). Seed 46 is a near miss: its bodies
without a motor live on drift, but its motor bodies took only 48% of their food from the ground.

In each of the four, each build was cut to six bodies five times (five draws of which six stay), and each cut had a
sham beside it: the same six marked, and the same matter removed from bodies of either build.

| # | Question | Forecast | Result |
|---|---|---|---|
| C1 | Does the motor build come back when thinned in place? | pass | **pass**: 4 of 4 worlds (19 of 20 cuts) |
| C2 | Does the sessile build come back? | pass | **pass**: 4 of 4 worlds (19 of 20 cuts) |
| C3 | Do six motor bodies do better alone than among their own kind? | uncertain | **pass**: 19 of 20 draws alone, 8 of 20 among their kind |
| C4 | Do six sessile bodies do better alone than among their own kind? | pass | **pass**: 19 of 20 draws alone, 1 of 20 among their kind |

"Back" means half the build's old number and half its old share of all bodies, 20,000 steps after the cut.

Per world, cuts that came back of 5, then the sham six that reached the same mark of 5:

| Seed | Motor build before | Motor cut back | Motor sham | Sessile build before | Sessile cut back | Sessile sham |
|---|---|---|---|---|---|---|
| 33 | 35 | 4 | 4 | 59 | 5 | 1 |
| 36 | 40 | 5 | 0 | 50 | 4 | 0 |
| 44 | 67 | 5 | 2 | 60 | 5 | 0 |
| 45 | 43 | 5 | 2 | 60 | 5 | 0 |

The forecast held, including the count of worlds (about 6 expected, 4 found, and a stated risk of too few).

## What it does and does not show

- **Each build is held to its own number.** Cut to six, a build returns to roughly where it was: on three seen
  worlds under the BARS-4 bars, and now on four unseen worlds under these stricter ones.
- **The other build mostly stays put, but not always (tallied after the run, no bar).** In 36 of 40 cuts the build
  that was not cut ended at no more than one and a half times its old number. The four exceptions were all sessile
  cuts (seeds 36 and 45, two each), where the motor build grew, once from 40 bodies to 85.
- **It is more than the food pulse.** The sham releases the same matter. Under it the marked six usually leave
  nothing, because their own kind is still there to fill the room.
- **C3 is the weak bar.** The motor six among their own kind reached the mark in 8 of 20 draws, and in seed 33 in
  4 of 5, as often as the cut six did. The sham removes bodies of both builds, so in a small motor build (35 bodies)
  it leaves so few that six marked ones are a large part of what remains. C3 passed by 19 to 8 where it needed 16.
- **Descent is all or nothing.** When the marked six left anything, they had usually become the whole build. Within
  5,000 steps a build descends from very few of its bodies, so single draws swing widely; that is why the bars
  count draws and worlds.
- **One cut may have ended the other build.** In seed 33, one sessile cut ended with no motor bodies at all. One
  draw in 40, not tested further.
- **Four worlds is the floor.** One fewer and the bars would have read "inconclusive".

## What happens when the dead leave no food (exploratory, seen worlds)

NOTE-4 found that almost all ground food in a split world is dead bodies. `tools/parts/no-dead.ts` tests that
directly: it wraps the world's own death and shrink steps from outside and sends what they would leave on the
ground to the reservoir. The kernel is untouched. Seeds 21, 22 and 25 only, which are seen, so this is not a
confirmation.

**Switched on at step 90,000 in the three split worlds:** the motor build was gone by step 95,000 in 3 of 3, and
stayed gone to step 120,000 (it could not return: copy errors are off from step 30,000). The sessile build grew into the room (grown bodies 34 to 73, 10 to 35, 25 to 53).
**The control,** the same worlds run on with nothing changed, kept both builds to step 120,000 in 3 of 3.

**Switched on from step 0:** no world split, in 0 of 3. Seeds 21 and 25 ended as one program that grows a motor
but takes 85% to 89% of its food from drift; seed 22 ended all sessile.

**Only one kind of dead removed, from step 0:** no split either, in 0 of 6 runs.

So the motor build in a split world lives on the dead, and the split does not form without them. The pair is a
feeder on drift and a scavenger on the feeder's and its own dead.

Cautions:

- The matter taken from the dead is re-issued as ordinary food, most of it drift. So these runs also raise the
  drift supply, which favours the sessile build apart from starving the motor build.
- From step 0 the whole history differs, copy errors included, so "no split" there is three other histories, not
  the same worlds minus one thing. The switch at step 90,000 is the clean comparison.
- Ground food still lay unused in the worlds without the dead (about 7,000 units). That it came from patches is an inference, not a tally. The motor build did not live on
  it. Why not was not looked at.

## Code review

Codex (Sol 6.2, High, read-only) reviewed the round 4 tools and the new ones before the freeze. It found no
matter leak, no stale index after a removal, and no double counting in the food tally; marking is inert and
inherited. Its findings on the new scorer were fixed before the bars were frozen:

- rows now carry the run's settings, and the scorer refuses rows from another run, missing draws or repeats;
- "back" needs half the old number as well as half the old share, so a build cannot pass without regrowing;
- rows are written only after the copy check passes, and the check now requires a birth to have happened;
- a world that empties before the cut step is counted as not holding a split.

After the run, a second pass reviewed the final tools, `no-dead.ts` included. It confirmed that the scorer
matches the bars for rows from this run, that rows are written only after the copy check, and that the no-dead
wrappers conserve matter and cover every way a body leaves ground food. It found nothing that changes a score. Its
open points, not fixed because the scorer is frozen with the run:

- the sham removes whole bodies, so it sends a little more matter than the cut (here up to 4% more);
- the scorer trusts the split rows to come from the named run, and takes the seed range and the number of draws
  from the command line;
- it would stop, not skip, on a world where a build has fewer than six bodies. None did.

Also left as is: a sham draw could by chance remove the very bodies the cut removes (the first review judged it
rare; not checked here). And the round 4 scorer (`score-cull.ts`) does not guard against repeated or missing rows. Its inputs were
checked by hand at the time and are not rerun here.

## Limits

- **The C3 and C4 thresholds and the five draws were chosen after seeing the sham on the seen worlds.** The bars
  were frozen before any fresh world was run, but they were not blind to how the sham behaves.
- **Seed 33 is the world that makes four.** It qualifies with 14 grown motor bodies, and it is the one world where
  the sham six did as well as the cut six.
- Four worlds, one world rule, one founder, one drift share.
- The sham thins the other build as well; the cut does not. A sham that removed only the other build would be the
  stricter comparison for C3.
- Why only a quarter to a third of worlds split is not known.
- "Dead" includes daughters that never grew, and cells shed by bodies that lived on.

## Raw rows

`runs/parts-2026-12-16/confirm/` (fresh seeds: split and cut rows, `score.txt`, `frozen.sha256`, all six hashes
verified after the run), `confirm-tune/` (the dry run on seen worlds), `no-dead/`, `codex-review-3.txt`.

## Next

1. The stricter sham for C3 (remove only the other build), on the seven split worlds.
2. What decides whether a world splits: the twelve that did not are on disk.
3. A world with real patch food, to see whether the motor build can live on something other than the dead.
