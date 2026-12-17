# Parts: does each build come back when thinned in its own world? Bars, written before the run

16 December 2026. Follows [NOTE-3.md](NOTE-3.md), where "does each build return from rare" failed: started as 6
founders among 54 of the other program on an empty world, the motor program died out in two of three seeds, and
restarts of the same pair went different ways.

**No rule changed.** Code state: commit 66a0de95 plus two tools changed or added after it (`tools/parts/duel.ts`
gains `place=` and a neutral mode; `tools/parts/cull.ts` is new). The kernel is untouched.

**These are seen worlds and seen programs** (seeds 21, 22 and 25 and the pairs they ended with). What is new is the
test, and nothing below has been run on them. Exploratory.

## What was looked at first (not evidence)

- **A rare start may fail for any program.** On seed 21, six walls marked among 54 walls of the very same
  program had no descendants left by step 5,000. So the NOTE-3 duels may have measured what happens to any six
  founders scattered on an empty world, not whether the motor build can hold a place.
- **Thinned in place, a build came back.** Seed 5 (follow-up world), at step 30,000, one draw: the motor build cut
  from 64 bodies to 6, with the dead leaving no food, was back to 57 by 5,000 steps later; the sessile build cut
  from 41 to 6 was at 65 by 10,000 steps later.
- **Inside one build, descent swings widely.** Same world, nothing removed, six bodies marked: the marked motor
  bodies had no descendants 5,000 steps later; the marked walls' descendants were 81 of the walls 10,000 later.

## The run

Once.

**Part A, scattered starts.** For each of the three pairs, on its own seed, 8 placements (`place=1` to `8`: the
same world and food, founders on other tiles and in another order), 20,000 steps, copy errors off:

- 6 of the motor program among 54 of the wall program;
- the control: 6 walls marked among 54 walls of the same program.

**Part B, thinned in place.** Each of the three worlds is replayed to step 90,000 as in the split test. From copies
of that one world, for each build and each of 3 draws of which bodies stay:

- all but 6 bodies of the build (by program: asks for a motor, or does not; grown or not) are removed, their
  matter sent to the reservoir so the dead leave no food. Then 20,000 steps, copy errors off;
- the control: nothing removed, 6 bodies of the build marked, their descendants counted.

| # | Question | Passes when |
|---|---|---|
| A1 | Is a rare motor start worse off than a rare start of the walls' own kind? | In 2 or more of 3 pairs, the marked walls still have descendants at step 20,000 in at least 3 more of the 8 placements than the motor program does |
| B1 | Does the motor build come back when thinned in place? | In 2 or more of 3 worlds, in 2 or more of 3 draws, it is back to half or more of its number before the cut, 20,000 steps later |
| B2 | Does the sessile build come back when thinned in place? | The same, for the sessile build |
| B3 | Does the other build stay out of the room that opens? | In 2 or more of 3 worlds, in 4 or more of the 6 cuts, the build that was not cut is at no more than one and a half times its number before the cut, 20,000 steps later |
| B4 | Is coming back more than chance? | In 2 or more of 3 worlds, for both builds: the cut build's number 20,000 steps later is above the marked group's number in the matching control, in 2 or more of 3 draws |

**Forecast, written first.**

- A1 fails: I expect both to die out in most placements, so the earlier failure says little.
- B1 and B2 pass.
- B3 passes.
- B4 uncertain. The control swings so widely that a marked group can end as most of its build.

**What each outcome would mean.** B1 to B3 passing says each build is held to its own number by its own food, and
the split is two ways of living that each refill their own place. B1 or B2 failing says the pair in NOTE-3 rests on
something a cut destroys.

**Not tested:** fresh seeds; a cut where the dead do leave food; cuts smaller or larger than "all but 6".
