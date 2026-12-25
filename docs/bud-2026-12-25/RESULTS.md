# Whole-body heredity probe in 2D Soft Roam (2026-12-25, exploratory, seen seeds)

Best-case sentence: "if this works completely, you will see every body of a family grow the same outline, recognisable with the paint
off, and a new outline that first appears in one bud then worn by all of that bud's descendants."

**Short answer: not seen. Arms A and B look alike on the outline sheets, and in B (and C) no new plan was made at all.** Only an
agent has looked at these pictures.

## What was run

- Arms: A = the `bodies` start as it is; B = A plus `budOnly: true`; C = B plus `releaseMin: 16`. Seeds 1 and 2, 36,000 steps
  (three years) each, 128 x 128 world. Plan error rate `planMut` is 0.01 in every arm (the page value from `PAGE_WORLD`, not the kernel
  default 0.05). In A a kept daughter draws at an eighth of that (0.00125) and a released one at 0.01; in B and C only a released one draws.
- Repeat: `node docs/bud-2026-12-25/bud-probe.ts run <A|B|C> <seed> 36000` for each of the six, then
  `node docs/bud-2026-12-25/bud-probe.ts report`. Each run took 158 to 174 s; all six, two at a time, 8 min 23 s. Node 22.24, no GPU.
- Samples every 500 steps from step 6,000 plus the final state (61 per run). Matter residual read every 100 steps: exactly 0 in all six runs.
- Plans with the same 16 entries count as one plan. A body's plan is the plan most of its cells hold. Outline = the body's lattice
  places (gx, gy) moved to the corner of their bounding box; "turned" = the same up to the four rotations. The outline measure takes
  plans with at least 5 bodies of 6+ cells at that sample, weighted by bodies. "Fit inside" (an extra) = bodies whose places fit,
  shifted but not turned, inside that plan's biggest body at the sample.

## What the pictures show

`outlines-<arm>-s<seed>.png` (captions in the `.txt` beside each): one row per plan, up to ten bodies of 6+ cells each in body-label
order, black on white. In every sheet, A, B and C alike, the bodies along one row do not look alike: lines, T and L shapes, small blocks, an H, pieces
with a gap in them. I could not tell a B sheet from an A sheet without the label, and I could not tell the rows (plans) of one sheet
apart by shape either. No tile on any of the six final sheets has the red bar that marks a body of mixed plans, so at the end the
control had no mixed body to show. The A sheets have one-body rows for new plans (plan 5 on seed 1; plans 4 and 8 on seed 2); the B and
C sheets have rows for the founder plans only. The bodies shown are mostly 6 to 12 cells, far short of the 21 to 25 cells the founder
plans describe, so what a row shows is bodies caught at different stages of growth and after partings, not finished forms.
`world-<arm>-s<seed>.png` is the whole world at the end in the `plain` look at 6 pixels per tile: on the two I opened (A and B, seed 1)
a dark field with about a hundred small, mostly blue, stick-like bodies and a few yellow ones; the two frames look like the same kind
of world. At this scale the bodies are small and thin; it is a record of the state, not a good view of outlines. I did not open the
other four world frames.

## What the numbers say

1. **The control already has whole-body plans.** In A, 0.2 to 0.3 percent of bodies of 2+ cells hold more than one plan (at most
   1.8 percent at any sample, none at the end). B and C hold exactly 0, as built. So `budOnly` removes something that was barely there
   at this error rate: there was no mosaic for it to cure.
2. **One plan does not mean one outline, in any arm.** A plan with 30 to 40 bodies of 6+ cells shows 14 to 25 distinct outlines; 8 to 11
   percent of its bodies wear the commonest one (11 to 16 percent allowing turns); about a quarter fit inside the plan's biggest body.
   B seed 2 and both C runs sit a little better than A (about 14 outlines against 20 to 23) but B seed 1 is worse than A (24.7), so there is no
   consistent difference between the arms.
3. **No new plan in B or C, and no takeover anywhere.** In A, 3 (seed 1) and 8 (seed 2) new plans were made over the run, and the biggest
   reached 3.6 and 6.6 percent of cells; none passed 10 percent. In B and C no plan other than the three founder plans ever existed (plans ever
   made: 3 in all four runs). With about 100 releases a run at 0.01 (and about 20 in C) roughly one new plan a run was to be expected in B, so four
   runs with none is unlucky rather than impossible (about 2.5 expected over the four, chance of none near 8 percent), but the supply
   is the point: A makes its new plans mostly at kept divisions (about 4,000 a run), and `budOnly` leaves only the releases.
   So the second half of the best-case sentence, a new outline first in one bud and then in its descendants, had nothing to show.
4. **The world does not go static.** Cells (316 to 747 across samples), bodies, releases and partings keep going through all three thirds in
   every arm. New bodies come from partings about twice as often as from releases in A and B (about 200 to 225 partings against 90 to 110
   releases), and in C almost only from partings (137 to 174 against 21 to 22): raising the release minimum to 16 cut releases to a fifth, cost 15 to
   20 percent of the cells, and did not make bodies visibly more whole (largest body mean 16 to 18 against 15 to 16; mean body 5.4 to 5.6 against 4.9).
5. Founder types at the end: pack hunters hold most cells in every run (63 to 92 percent).

## What was not seen, and what was not done

- Not seen: families recognisable by outline; any difference by eye between A and B; a new outline spreading in B or C.
- The outline measure mixes growth stage, parting and plan, and it does not separate them. Most bodies part or stop long before the
  plan is complete (NOTE-3 says the same), which is probably why one plan wears many outlines; this probe did not test that.
- Family here means "same plan", not descent from one bud; descent was not tracked.
- One history per arm and seed, seen seeds only, no unseen-seed confirmation, no movie, no page. Nothing was tuned. Only an agent has
  looked.

## Tables

| arm | seed | mixed bodies (2+ cells): mean / max / end | cells in mixed bodies: mean / end | plans measured, bodies (mean) | outlines per plan: as is / turned | bodies in commonest outline: as is / turned | fit inside the plan's biggest body |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A | 1 | 0.2 % / 0.9 % / 0.0 % | 0.3 % / 0.0 % | 2.7, 39.9 | 20.4 / 19.2 | 9.0 % / 13.3 % | 23.5 % |
| A | 2 | 0.3 % / 1.8 % / 0.0 % | 0.4 % / 0.0 % | 1.9, 33.8 | 22.6 / 21.3 | 8.4 % / 12.7 % | 27.2 % |
| B | 1 | 0.0 % / 0.0 % / 0.0 % | 0.0 % / 0.0 % | 2.3, 40.9 | 24.7 / 23.1 | 8.0 % / 11.2 % | 27.4 % |
| B | 2 | 0.0 % / 0.0 % / 0.0 % | 0.0 % / 0.0 % | 2.8, 35.2 | 14.7 / 13.9 | 11.2 % / 16.0 % | 26.5 % |
| C | 1 | 0.0 % / 0.0 % / 0.0 % | 0.0 % / 0.0 % | 2.7, 34.8 | 14.0 / 13.2 | 11.1 % / 15.4 % | 27.8 % |
| C | 2 | 0.0 % / 0.0 % / 0.0 % | 0.0 % / 0.0 % | 2.5, 32.3 | 15.5 / 14.7 | 11.3 % / 16.1 % | 24.6 % |

| arm | seed | live plans: mean / end | top 5 plans, cells: mean / end | cells on new plans: mean / end | new plan over 10 % of cells | biggest new plan (peak share, step) |
| --- | --- | --- | --- | --- | --- | --- |
| A | 1 | 3.7 / 4 | 100.0 % / 100.0 % | 1.1 % / 3.0 % | none | plan 5: 3.6 % at 34500 |
| A | 2 | 5.0 / 6 | 99.7 % / 99.4 % | 3.7 % / 3.6 % | none | plan 4: 6.6 % at 15000 |
| B | 1 | 3.0 / 3 | 100.0 % / 100.0 % | 0.0 % / 0.0 % | none | none |
| B | 2 | 3.0 / 3 | 100.0 % / 100.0 % | 0.0 % / 0.0 % | none | none |
| C | 1 | 3.0 / 3 | 100.0 % / 100.0 % | 0.0 % / 0.0 % | none | none |
| C | 2 | 3.0 / 3 | 100.0 % / 100.0 % | 0.0 % / 0.0 % | none | none |

| arm | seed | cells: mean / end | bodies: mean / end | largest: mean / max / end | mean body: mean / end | divisions | releases (new one-cell bodies) | partings (splits) | releases held | residual, max abs | wall s |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | 1 | 577.0 / 563 | 121.7 / 136 | 14.8 / 20 / 14 | 4.87 / 4.14 | 4014 | 88 | 226 | 12748 | 0 (360 checks) | 172 |
| A | 2 | 538.4 / 526 | 114.1 / 144 | 15.7 / 22 / 11 | 4.85 / 3.65 | 3682 | 101 | 205 | 26763 | 0 (360 checks) | 169 |
| B | 1 | 582.5 / 591 | 119.5 / 147 | 15.5 / 20 / 11 | 4.98 / 4.02 | 4010 | 99 | 217 | 21268 | 0 (360 checks) | 174 |
| B | 2 | 521.9 / 579 | 108.7 / 137 | 16.3 / 22 / 12 | 4.91 / 4.23 | 3522 | 109 | 189 | 20977 | 0 (360 checks) | 163 |
| C | 1 | 485.8 / 477 | 91.8 / 111 | 17.8 / 23 / 17 | 5.39 / 4.30 | 3136 | 22 | 174 | 92682 | 0 (360 checks) | 166 |
| C | 2 | 432.7 / 456 | 79.3 / 95 | 16.3 / 22 / 14 | 5.57 / 4.80 | 2640 | 21 | 137 | 52190 | 0 (360 checks) | 158 |

Thirds of the run (cells / bodies / largest / releases in the third / partings in the third), from the samples:

| arm | seed | steps 6,000-16,000 | 16,500-26,000 | 26,500-36,000 |
| --- | --- | --- | --- | --- |
| A | 1 | 507 / 92 / 16.3 / 22 / 76 | 579 / 131 / 13.4 / 25 / 76 | 648 / 144 / 14.6 / 23 / 67 |
| A | 2 | 426 / 82 / 17.0 / 30 / 63 | 587 / 131 / 15.9 / 52 / 66 | 607 / 132 / 14.2 / 7 / 71 |
| B | 1 | 507 / 92 / 16.3 / 22 / 76 | 579 / 129 / 13.8 / 38 / 77 | 665 / 139 / 16.3 / 23 / 57 |
| B | 2 | 425 / 82 / 16.9 / 29 / 61 | 549 / 118 / 16.5 / 44 / 57 | 597 / 127 / 15.6 / 23 / 63 |
| C | 1 | 425 / 74 / 18.2 / 12 / 55 | 515 / 96 / 17.4 / 2 / 65 | 520 / 106 / 17.9 / 3 / 44 |
| C | 2 | 386 / 63 / 16.6 / 6 / 45 | 432 / 80 / 16.6 / 5 / 45 | 483 / 96 / 15.8 / 4 / 42 |
