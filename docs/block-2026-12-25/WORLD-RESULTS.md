# A plan that answers a blocked tile, in the world: 2D Soft Roam, `planBlock` (2026-12-25, exploratory, seen seeds)

Best-case sentence: "if this works completely, you will see bodies that grow round what is in their way, wrapping a neighbour or a
wall, and families that wrap differently."

**Short answer: not seen, and the probe barely ran. In 2 x 36,000 steps of arm B (`planBlock: 'on'`) a blocked cell changed mode
exactly once, and that cell then made nothing.** On seed 1 the two arms are the same world for all 36,000 steps (every digest equal):
no plan with a changed blocked mode ever had a cell blocked in that mode. On seed 2 they are the same world until step 20,026, when one
cell of one plan was sent to another mode; it made no daughter in the next 600 steps. No body grew round anything. The outline sheets of
the two arms look alike. Blocking itself is common (four out of five tries by a ready cell are blocked), so the lack is in the supply of
plans that answer it, not in the occasion. Only an agent has looked at these pictures.

## What was run

- Arms, both on the page's `bodies` start, 128 x 128, 36,000 steps, seeds 1 and 2 (the seen seeds): **A** `planBlock: 'carried'` (the
  blocked modes are copied and changed, never read), **B** `planBlock: 'on'`. Passed through `overrides`.
- **`planMut` is 0.05 in both arms, not the page's 0.01** (as in the two earlier probes today, to have new plans to look at). Nothing
  else was changed and nothing was tuned between arms.
- Commands (Node 22, no GPU), two processes at a time:
  `node docs/block-2026-12-25/block-world.ts run <A|B> <1|2> 36000` for each of the four, then
  `node docs/block-2026-12-25/block-world.ts report`. Also `selfcheck` (below), `grow <arm> <seed>` (redraws the grown outlines) and
  `wraptest` (a test of the wrap-pair drawing, see the end).
  Wall time: 206 to 250 s a run, about 9 minutes for the four; B seed 2 was run a second time (206 s, same numbers) after the tool was
  taught to keep the picture of a cell that changed mode and then made nothing.
- Samples every 500 steps from step 6,000 plus the final state (61 a run). Matter residual read every 100 steps: **exactly 0 in all
  four runs** (360 checks each), and 0 at the end of every grown-alone world.
- **Blocked cells are counted at every step, not sampled.** The kernel has no counter for them outside the triangle probe, so the tool
  wraps the kernel's private `spotOf` and `blockedAt` on the world object at run time; the wrappers call the originals and only read.
  `selfcheck` runs 3,000 steps with and without the wrappers in each arm: 0 steps with a different digest. No file under `apps/` or
  `packages/` was edited.
- A plan here is its 16 entries and its 16 blocked modes, in both arms, so arm A's silent tables are told apart too.
- The world digest and the live cell count were kept after every step (`world-steps-*.json`) to find where the arms part.

## What the pictures show

Opened by the agent: `world-wraps-B-s2.png`, `world-wraps-TEST.png`, the outline sheets of B seed 1, A seed 2 and B seed 2, the world
frames of A seed 2 and B seed 2. Not opened: `world-wraps-B-s1.png` beyond an earlier short trial of it (it is an empty sheet with a
"0"), every seed 1 picture of arm A (byte-for-byte the same files as arm B's, checked with `cmp`), the frame of seed 1, the peak and
grown sheets (their captions were read).

**Wrap pairs** (`world-wraps-B-s<seed>.png`, captions in the `.txt`). This is the picture the probe is about, and there is nothing to
put in it. Seed 1: no blocked cell ever changed mode; the sheet is empty. Seed 2: one moment, shown as the nearest thing. Left panel,
step 20,026: a ragged row of about ten black cells, the blocked cell (blue) at its right end, one cell of another body (orange) right
beside it inside the red frame's reach, a few more grey cells further right. Right panel, 624 steps later: the same body, now a
compact lump of nine cells, a larger grey body to its right; no green cell, because the blue cell made nothing. The red frame, now
on the other side of the cell, is free. So the one cell that answered a block did not grow round it; it stopped. (Plan 7: the cell
was a releasing cell, mode 12, "release a daughter, stay in mode 12"; blocked, it went to mode 5, a growing mode, made no daughter,
and 624 steps later was in the resting mode 15; with no division in between it can only have passed on through modes whose
lattice places its body already held. That is a reading of the kernel, not something watched step by step.)

**Outline sheets** (`world-outlines-<arm>-s<seed>.png`, new plans first, then founder plans under a grey line). Seed 1: one sheet, the
same in both arms. Seed 2: A has three new-plan rows (five bodies in all), B has four (one body each); they are short bars with a
stub, an L, a small hook, the same kinds of shape as the founder rows under them (bars, T's, small blocks, pieces with gaps; the
largest tile on either sheet is a 20-cell founder-plan block in B). No row is labelled with a changed blocked mode (`B<n>`), on any
sheet: no such plan held a body of 6+ cells at the end. I could not tell the A sheet from the B sheet without the label, and nothing
on either looks like a body bent round another.

**World frames** (`world-frame-<arm>-s<seed>.png`). A and B on seed 2 show the same kind of world: a dark field with a hundred-odd
small stick-like bodies, mostly blue, some yellow, a few red or green cells. Nothing marks one out from the other.

## What the numbers say

1. **Blocking matters a great deal; the plans' answers to it almost never came into play.** Per run a ready cell reached the blocked
   test 137,000 to 147,000 times and was blocked in 78 to 88 percent of them (110,000 to 121,000 blocked cell-steps, in 460 to 530
   unbroken waits of about 230 steps on average, against 3,500 to 4,000 divisions). About two thirds of the blocks are by the cell's
   own body (a free lattice place whose real spot is crowded by the body's own cells), one third by another body. In arm B the
   number of blocked cells whose plan named a different mode: **0 on seed 1, 1 on seed 2.**
2. **How long the arms stay identical.** Seed 1: all 36,000 steps (digests and cell counts equal after every step). Seed 2: the
   digests first differ at step 20,026, the step of B's one mode change; the cell counts first differ at step 20,077.
3. **New plans.** 23 to 28 made a run; 2 to 5 of them carry a changed blocked mode (an error falls on a blocked mode 1 time in 6, as
   built: 4, 4, 4 and 2 blocked-mode errors). 3 to 6 new plans a run ever held 2 percent of cells; all are one step from a founder
   plan, and all are field errors except one. That one, the only blocked-mode plan to reach 2 percent, is plan 7 on seed 2 (mode 12: blocked mode
   12 -> 5), 2.4 percent at step 13,000, in both arms alike because that is before they part. Only one plan passed 10 percent, plan 13
   on seed 2 (a field error), also in both arms and also before they part.
4. **Do plans with a changed blocked mode do better where it is read?** There is nothing to compare. On seed 1 the arms are one world.
   On seed 2 cells on such plans averaged 1.4 percent in A and 0.9 percent in B (peak 2.5 percent in both, before the arms part; end
   1.3 percent in A, 0 in B; A's end share is two late plans B never made). Plan 7, the only one whose change was ever met, averaged
   1.1 percent of cells in A and 0.9 percent in B and died out in both (last seen at step 34,500 in A, 35,500 in B). In A its cells
   sat blocked in mode 12 for 1,226 cell-steps (12 waits) and nothing happened, as built; in B the first such wait ended that
   cell's releasing and no second one came. One plan, one event, two seeds: an anecdote, and it shows no gain for B.
5. **The world stays alive in both arms and the arms do not differ**: 532 to 577 cells and 110 to 122 bodies on average, largest body
   15 to 16 on average (peak 20 to 22), 88 to 100 releases and 183 to 226 partings a run, both still going in the last third. Bodies
   are 4 to 5 cells on average, as before.

## What was not seen, and what was not done

- Not seen: a body growing round a neighbour; a blocked cell making a kept daughter somewhere else (0 times); a family of any plan
  with a changed blocked mode holding a body of 6+ cells at the end; any difference by eye between the arms. There are no walls in
  this world, so "wrapping a wall" could not have been seen whatever happened.
- Why so little happened, as far as the counts go: a run makes about 25 plan errors, 1 in 6 falls on a blocked mode, it falls on one
  of 16 modes of which a body uses only some, the plan must then spread (most new plans stay under 1 percent), and a cell must be
  blocked while in that very mode. Of the 15 plans with a changed blocked mode seen at a sample across the four runs (9 distinct, since seed 1 is
  one world twice and seed 2 is one world until step 20,026), one ever had a cell blocked in its changed mode. At this rate the question "does a read table beat a silent one"
  cannot be put to this world in 36,000 steps; this run does not say the mechanism is useless, only that it was almost never used.
- **Drawing test, not a result** (`world-wraps-TEST.png`, command `wraptest`): to check the wrap-pair drawing, the three founder
  plans were given a blocked mode for every mode by hand ((7 x mode + 3 x plan + 5) mod 16) and arm B was run 4,000 steps on seed 1.
  There a blocked cell changed mode 462 times, and 6 times the mode it was sent to made a kept daughter at another lattice place
  while the first spot was still blocked. The six pairs show a blue cell with a grey neighbour in its red frame and, in the right
  panel, a green cell beside it on another side (one step later in five of the six). That shows the kernel path does what it says
  and that the picture can be drawn. It says nothing about whether evolution finds such tables: these were written by hand, not
  inherited, and were not followed further.
- A "new cell it would not otherwise have grown" is judged by a stand-in: a kept daughter at a lattice place other than the blocked
  one, made after a blocked change of mode. No twin world without the change was run to prove the "otherwise".
- No sweep, no unseen seeds, no other `planMut`, no longer runs, no start with crowding turned up. The peak and grown-alone sheets
  are carried over from the dup tool and were not needed for the conclusion.
- Only an agent has looked. The owner has not watched this on the lab page.

## Files

`block-world.ts` (the tool), `world-run-<arm>-s<seed>.json` (full series, blocking counts, every new plan, lineages, plan entries and
blocked tables), `world-steps-<arm>-s<seed>.json` (digest and cell count after every step), `world-frame-*.png`,
`world-outlines-*.png/.txt`, `world-wraps-B-s<seed>.png/.txt`, `world-wraps-TEST.png/.txt` (the drawing test), `world-peak-*.png/.txt`,
`world-grown-*.png/.txt/.json`, `world-results.json` (all runs merged, plus where the arms part), `world-tables.md` (the tables
below as written by `report`).

## Tables

How long the two arms stay the same world (same seed, digest and live cell count compared after every step):

| seed | first step the digests differ | first step the cell counts differ | first step a blocked cell changed mode in B |
| --- | --- | --- | --- |
| 1 | never in 36000 | never in 36000 | never |
| 2 | 20026 | 20077 | 20026 |

Blocking (counted at every step, all 36,000). "Tries": ready cells that reached the blocked test. A waiting cell is counted again each step; "episodes" counts unbroken waits.

| arm | seed | divisions | tries | found blocked | share of tries | episodes | blocked by another body | by own body only | only by a daughter made that step | blocked where the plan's blocked mode is not the mode itself (B: changed mode; A: silent) | of those, sent to a resting mode |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | 1 | 4014 | 137345 | 120583 | 87.8 % | 520 | 40536 | 80047 | 0 | 0 (0 at the start of a wait) | 0 |
| A | 2 | 3613 | 146872 | 114281 | 77.8 % | 530 | 40837 | 73443 | 1 | 1226 (12 at the start of a wait) | 0 |
| B | 1 | 4014 | 137345 | 120583 | 87.8 % | 520 | 40536 | 80047 | 0 | 0 (0 at the start of a wait) | 0 |
| B | 2 | 3489 | 137367 | 110535 | 80.5 % | 460 | 37585 | 72948 | 2 | 1 (1 at the start of a wait) | 0 |

Arm B: what a cell did after a blocked change of mode (each followed up to 600 steps; a second change while followed is "again"):

| seed | changed mode | followed | changed again while followed | then a kept daughter at another lattice place | of those, made by the mode it was sent to | of those direct ones, blocked by another body | spot still blocked when the new cell came (all kept-elsewhere) | kept daughter at the blocked place after all | released a daughter | died first | nothing in 600 steps | still followed at the end |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 2 | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 0 |

New plans (a plan is its 16 entries and its 16 blocked modes, in both arms):

| arm | seed | plans made (addPlan calls) / distinct | by sort of last error | distinct plans carrying a changed blocked mode | new plans seen at a sample | ever 5+ bodies (any size) / 5+ bodies of 6+ cells | ever 2 % of cells | over 10 % of cells | cells on new plans: mean / end | cells on plans with a changed blocked mode: mean / max / end |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | 1 | 25 / 24 | 20 field error; 4 blocked-mode error | 4 | 22 | 0 / 0 | 3 | none | 3.7 % / 8.5 % | 0.3 % / 1.1 % / 0.4 % |
| A | 2 | 28 / 28 | 24 field error; 4 blocked-mode error | 5 | 28 | 3 / 0 | 4 | plan 13 from step 16500 | 12.1 % / 14.7 % | 1.4 % / 2.5 % / 1.3 % |
| B | 1 | 25 / 24 | 20 field error; 4 blocked-mode error | 4 | 22 | 0 / 0 | 3 | none | 3.7 % / 8.5 % | 0.3 % / 1.1 % / 0.4 % |
| B | 2 | 23 / 23 | 21 field error; 2 blocked-mode error | 2 | 23 | 1 / 0 | 6 | plan 13 from step 16500 | 11.2 % / 10.0 % | 0.9 % / 2.5 % / 0.0 % |

Top new plans by peak share of cells (up to 6 per run):

| arm | seed | plan | founder plan | steps from it | last error | changed blocked modes | peak share | at step | mean share over the samples | most bodies at a sample (any / 6+ cells) | seen from - to | times its cells were found blocked | of those with a changed blocked mode | grown alone: founder cells -> plan cells | same grown outline as its founder plan |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | 1 | 15 | 3 | 1 | field error | 0 | 3.6 % | 34500 | 1.0 % | 4 / 2 | 20000 - 36000 | 5484 | 0 | 23 -> never stops | no |
| A | 1 | 6 | 3 | 1 | field error | 0 | 2.5 % | 6000 | 0.6 % | 3 / 1 | 6000 - 23500 | 0 | 0 | 23 -> 23 | yes |
| A | 1 | 9 | 1 | 1 | field error | 0 | 2.1 % | 19500 | 0.8 % | 2 / 1 | 7500 - 36000 | 26 | 0 | 25 -> 25 | yes |
| A | 1 | 20 | 3 | 1 | field error | 0 | 1.8 % | 35500 | 0.3 % | 2 / 1 | 26500 - 36000 | 0 | 0 | not grown (under 2 %) |  |
| A | 1 | 25 | 3 | 1 | field error | 0 | 1.7 % | 35000 | 0.2 % | 2 / 1 | 32500 - 36000 | 674 | 0 | not grown (under 2 %) |  |
| A | 1 | 10 | 1 | 1 | blocked-mode error | 1 | 1.1 % | 13000 | 0.2 % | 2 / 1 | 9500 - 20500 | 0 | 0 | not grown (under 2 %) |  |
| A | 2 | 13 | 3 | 1 | field error | 0 | 10.2 % | 16500 | 4.0 % | 11 / 4 | 13500 - 36000 | 2660 | 0 | 23 -> 21 | no |
| A | 2 | 5 | 2 | 1 | field error | 0 | 6.1 % | 15000 | 3.8 % | 6 / 3 | 6000 - 36000 | 3680 | 0 | 21 -> 22 | no |
| A | 2 | 4 | 3 | 1 | field error | 0 | 2.7 % | 24500 | 1.1 % | 3 / 1 | 6000 - 36000 | 420 | 0 | 23 -> 19 | no |
| A | 2 | 7 | 3 | 1 | blocked-mode error | 1 | 2.4 % | 13000 | 1.1 % | 5 / 1 | 7000 - 34500 | 3780 | 1226 | 23 -> 23 | yes |
| A | 2 | 15 | 3 | 1 | field error | 0 | 1.6 % | 31500 | 0.6 % | 2 / 1 | 15000 - 36000 | 283 | 0 | not grown (under 2 %) |  |
| A | 2 | 29 | 3 | 1 | blocked-mode error | 1 | 1.1 % | 35000 | 0.1 % | 1 / 1 | 32000 - 36000 | 0 | 0 | not grown (under 2 %) |  |
| B | 1 | 15 | 3 | 1 | field error | 0 | 3.6 % | 34500 | 1.0 % | 4 / 2 | 20000 - 36000 | 5484 | 0 | 23 -> never stops | no |
| B | 1 | 6 | 3 | 1 | field error | 0 | 2.5 % | 6000 | 0.6 % | 3 / 1 | 6000 - 23500 | 0 | 0 | 23 -> 23 | yes |
| B | 1 | 9 | 1 | 1 | field error | 0 | 2.1 % | 19500 | 0.8 % | 2 / 1 | 7500 - 36000 | 26 | 0 | 25 -> 25 | yes |
| B | 1 | 20 | 3 | 1 | field error | 0 | 1.8 % | 35500 | 0.3 % | 2 / 1 | 26500 - 36000 | 0 | 0 | not grown (under 2 %) |  |
| B | 1 | 25 | 3 | 1 | field error | 0 | 1.7 % | 35000 | 0.2 % | 2 / 1 | 32500 - 36000 | 674 | 0 | not grown (under 2 %) |  |
| B | 1 | 10 | 1 | 1 | blocked-mode error | 1 | 1.1 % | 13000 | 0.2 % | 2 / 1 | 9500 - 20500 | 0 | 0 | not grown (under 2 %) |  |
| B | 2 | 13 | 3 | 1 | field error | 0 | 10.2 % | 16500 | 3.4 % | 11 / 4 | 13500 - 36000 | 2536 | 0 | 23 -> 21 | no |
| B | 2 | 5 | 2 | 1 | field error | 0 | 6.1 % | 15000 | 2.9 % | 4 / 2 | 6000 - 36000 | 3973 | 0 | 21 -> 22 | no |
| B | 2 | 17 | 1 | 1 | field error | 0 | 3.5 % | 31000 | 1.1 % | 3 / 2 | 21000 - 36000 | 835 | 0 | 25 -> 17 | no |
| B | 2 | 19 | 3 | 1 | field error | 0 | 2.7 % | 36000 | 0.6 % | 3 / 1 | 23500 - 36000 | 0 | 0 | 23 -> 23 | yes |
| B | 2 | 4 | 3 | 1 | field error | 0 | 2.5 % | 25000 | 1.1 % | 1 / 1 | 6000 - 36000 | 233 | 0 | 23 -> 19 | no |
| B | 2 | 7 | 3 | 1 | blocked-mode error | 1 | 2.4 % | 13000 | 0.9 % | 4 / 1 | 7000 - 35500 | 2437 | 1 | 23 -> 23 | yes |

Every new plan that carries a changed blocked mode and was seen at a sample (the plans measure 3 is about):

| arm | seed | plan | founder plan | last error | changed blocked modes | peak share | at step | mean share | seen from - to | times found blocked | with a changed blocked mode (B: mode changes) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | 1 | 10 | 1 | blocked-mode error | 1 | 1.1 % | 13000 | 0.2 % | 9500 - 20500 | 0 | 0 |
| A | 1 | 24 | 3 | blocked-mode error | 1 | 0.6 % | 33500 | 0.1 % | 32000 - 36000 | 746 | 0 |
| A | 1 | 26 | 2 | blocked-mode error | 1 | 0.2 % | 36000 | 0.0 % | 34000 - 36000 | 0 | 0 |
| A | 1 | 22 | 3 | blocked-mode error | 1 | 0.2 % | 35500 | 0.0 % | 30500 - 35500 | 0 | 0 |
| A | 2 | 7 | 3 | blocked-mode error | 1 | 2.4 % | 13000 | 1.1 % | 7000 - 34500 | 3780 | 1226 |
| A | 2 | 29 | 3 | blocked-mode error | 1 | 1.1 % | 35000 | 0.1 % | 32000 - 36000 | 0 | 0 |
| A | 2 | 22 | 3 | blocked-mode error | 1 | 0.5 % | 36000 | 0.1 % | 26500 - 36000 | 0 | 0 |
| A | 2 | 8 | 1 | blocked-mode error | 1 | 0.5 % | 10000 | 0.1 % | 7000 - 12500 | 0 | 0 |
| A | 2 | 17 | 3 | field error | 1 | 0.2 % | 26000 | 0.0 % | 21500 - 26500 | 0 | 0 |
| B | 1 | 10 | 1 | blocked-mode error | 1 | 1.1 % | 13000 | 0.2 % | 9500 - 20500 | 0 | 0 |
| B | 1 | 24 | 3 | blocked-mode error | 1 | 0.6 % | 33500 | 0.1 % | 32000 - 36000 | 746 | 0 |
| B | 1 | 26 | 2 | blocked-mode error | 1 | 0.2 % | 36000 | 0.0 % | 34000 - 36000 | 0 | 0 |
| B | 1 | 22 | 3 | blocked-mode error | 1 | 0.2 % | 35500 | 0.0 % | 30500 - 35500 | 0 | 0 |
| B | 2 | 7 | 3 | blocked-mode error | 1 | 2.4 % | 13000 | 0.9 % | 7000 - 35500 | 2437 | 1 |
| B | 2 | 8 | 1 | blocked-mode error | 1 | 0.5 % | 10000 | 0.1 % | 7000 - 12500 | 0 | 0 |

The same, summed per run:

| arm | seed | such plans seen at a sample | best peak share | ever 2 % | sum of their mean shares | field-error-only new plans seen | their best peak | sum of their mean shares |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | 1 | 4 | 1.1 % | 0 | 0.3 % | 18 | 3.6 % | 3.4 % |
| A | 2 | 5 | 2.4 % | 1 | 1.4 % | 23 | 10.2 % | 10.7 % |
| B | 1 | 4 | 1.1 % | 0 | 0.3 % | 18 | 3.6 % | 3.4 % |
| B | 2 | 2 | 2.4 % | 1 | 0.9 % | 21 | 10.2 % | 10.2 % |

Lineages of the new plans that ever held 2 % of cells:

- A seed 1, plan 15 (peak 3.6 % at 34500), from founder plan 3:
  - plan 3 -> 15: field error. mode 15: act 8->1. Grown alone: 23 -> never stops (cell limit reached) cells, outline changed.
- A seed 1, plan 6 (peak 2.5 % at 6000), from founder plan 3:
  - plan 3 -> 6: field error. mode 14: child 0->7. Grown alone: 23 -> 23 cells, same outline.
- A seed 1, plan 9 (peak 2.1 % at 19500), from founder plan 1:
  - plan 1 -> 9: field error. mode 15: child 0->6. Grown alone: 25 -> 25 cells, same outline.
- A seed 2, plan 13 (peak 10.2 % at 16500), from founder plan 3:
  - plan 3 -> 13: field error. mode 1: next 5->6. Grown alone: 23 -> 21 cells, outline changed.
- A seed 2, plan 5 (peak 6.1 % at 15000), from founder plan 2:
  - plan 2 -> 5: field error. mode 4: child 7->6. Grown alone: 21 -> 22 cells, outline changed.
- A seed 2, plan 4 (peak 2.7 % at 24500), from founder plan 3:
  - plan 3 -> 4: field error. mode 0: next 5->9. Grown alone: 23 -> 19 cells, outline changed.
- A seed 2, plan 7 (peak 2.4 % at 13000), from founder plan 3:
  - plan 3 -> 7: blocked-mode error. mode 12: blocked mode 12->5 (was the old wait); mode 12 is (act 4 child 0 next 12 kind 0 tough 0), mode 5 is (act 1 child 7 next 6 kind 0 tough 0). Grown alone: 23 -> 23 cells, same outline.
- B seed 1, plan 15 (peak 3.6 % at 34500), from founder plan 3:
  - plan 3 -> 15: field error. mode 15: act 8->1. Grown alone: 23 -> never stops (cell limit reached) cells, outline changed.
- B seed 1, plan 6 (peak 2.5 % at 6000), from founder plan 3:
  - plan 3 -> 6: field error. mode 14: child 0->7. Grown alone: 23 -> 23 cells, same outline.
- B seed 1, plan 9 (peak 2.1 % at 19500), from founder plan 1:
  - plan 1 -> 9: field error. mode 15: child 0->6. Grown alone: 25 -> 25 cells, same outline.
- B seed 2, plan 13 (peak 10.2 % at 16500), from founder plan 3:
  - plan 3 -> 13: field error. mode 1: next 5->6. Grown alone: 23 -> 21 cells, outline changed.
- B seed 2, plan 5 (peak 6.1 % at 15000), from founder plan 2:
  - plan 2 -> 5: field error. mode 4: child 7->6. Grown alone: 21 -> 22 cells, outline changed.
- B seed 2, plan 17 (peak 3.5 % at 31000), from founder plan 1:
  - plan 1 -> 17: field error. mode 5: next 6->12. Grown alone: 25 -> 17 cells, outline changed.
- B seed 2, plan 19 (peak 2.7 % at 36000), from founder plan 3:
  - plan 3 -> 19: field error. mode 10: act 8->5. Grown alone: 23 -> 23 cells, same outline.
- B seed 2, plan 4 (peak 2.5 % at 25000), from founder plan 3:
  - plan 3 -> 4: field error. mode 0: next 5->9. Grown alone: 23 -> 19 cells, outline changed.
- B seed 2, plan 7 (peak 2.4 % at 13000), from founder plan 3:
  - plan 3 -> 7: blocked-mode error. mode 12: blocked mode 12->5 (was the old wait); mode 12 is (act 4 child 0 next 12 kind 0 tough 0), mode 5 is (act 1 child 7 next 6 kind 0 tough 0). Grown alone: 23 -> 23 cells, same outline.

| arm | seed | cells: mean / end | bodies: mean / end | bodies of 6+ cells: mean | largest: mean / max / end | mean body: mean / end | divisions | releases | partings (splits) | releases held | live plans: mean / end | residual, max abs | wall s |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | 1 | 577.0 / 563 | 121.7 / 136 | 41.5 | 14.8 / 20 / 14 | 4.87 / 4.14 | 4014 | 88 | 226 | 12748 | 7.9 / 12 | 0 (360 checks) | 250 |
| A | 2 | 531.8 / 559 | 110.1 / 142 | 36.7 | 16.2 / 22 / 13 | 4.95 / 3.94 | 3613 | 100 | 195 | 28978 | 11.0 / 15 | 0 (360 checks) | 232 |
| B | 1 | 577.0 / 563 | 121.7 / 136 | 41.5 | 14.8 / 20 / 14 | 4.87 / 4.14 | 4014 | 88 | 226 | 12748 | 7.9 / 12 | 0 (360 checks) | 246 |
| B | 2 | 533.2 / 560 | 111.3 / 140 | 37.3 | 16.2 / 22 / 20 | 4.91 / 4.00 | 3489 | 88 | 183 | 23343 | 10.7 / 12 | 0 (360 checks) | 206 |

Thirds of the run (mean cells / mean bodies / mean largest / releases in the third / partings in the third), from the samples:

| arm | seed | steps 6,000-16,000 | 16,500-26,000 | 26,500-36,000 |
| --- | --- | --- | --- | --- |
| A | 1 | 507 / 92 / 16.3 / 22 / 76 | 579 / 131 / 13.4 / 25 / 76 | 648 / 144 / 14.6 / 23 / 67 |
| A | 2 | 426 / 82 / 17.0 / 30 / 63 | 563 / 123 / 16.1 / 40 / 55 | 612 / 127 / 15.3 / 18 / 68 |
| B | 1 | 507 / 92 / 16.3 / 22 / 76 | 579 / 131 / 13.4 / 25 / 76 | 648 / 144 / 14.6 / 23 / 67 |
| B | 2 | 426 / 82 / 17.0 / 30 / 63 | 568 / 121 / 16.4 / 34 / 61 | 610 / 133 / 15.2 / 13 / 55 |
