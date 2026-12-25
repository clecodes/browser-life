# Duplicate and diverge in the world: 2D Soft Roam, `planDup` (2026-12-25, exploratory, seen seeds)

Best-case sentence: "if this works completely, you will see bodies built from a repeated unit, such as a strip of blocks or a comb with
even teeth, that no founder plan draws, each descended from a founder that grew the unit once."

**Short answer: not seen in the world. On the end-of-run outline sheets the three arms look alike, and no row shows a strip or a comb.**
The nearest thing: on seed 2 with `planDup` on, one duplication made a plan whose spine never ends (grown alone it is a strip three
cells wide that keeps growing), but in the world it never held more than 3 bodies, and its biggest body at its peak was 13 cells.
Only an agent has looked at these pictures.

## What was run

- Arms, all on the page's `bodies` start, 128 x 128, 36,000 steps, seeds 1 and 2 (the seen seeds): **A** no `planDup` (every plan error
  is a point error), **B** `planDup` 0.5, **C** `planDup` 1. `budOnly` is off in all.
- **`planMut` is 0.05 in every arm, not the page's 0.01.** It was raised to the kernel default so there are enough new plans to look at
  (at 0.01 the earlier probe today got 3 to 8 new plans a run). Nothing else was changed and nothing was tuned between arms.
- Commands (Node 22, no GPU), two processes at a time:
  `node docs/dup-2026-12-25/dup-world.ts run <A|B|C> <1|2> 36000` for each of the six, then
  `node docs/dup-2026-12-25/dup-world.ts report`. (`grow <arm> <seed>` redraws the grown outlines from a run file; `selfcheck` grows
  the three founder plans alone and prints 25, 21 and 23 cells, as the start says.)
  Wall time: 189 to 296 s a run (other agents were using the machine), 12 min 33 s for all six.
- Samples every 500 steps from step 6,000 plus the final state (61 a run). Matter residual read every 100 steps: **exactly 0 in all six
  runs** (360 checks each), and 0 at the end of every grown-alone world.
- Plans with the same 16 entries count as one plan. A body's plan is the plan most of its cells hold.
- **The arms are not independent draws.** A plan error falls on the same cell at the same step and the same entry in every arm; only what
  the error writes differs. So B seed 1 and C seed 1 are the same world through the first third, and B seed 2 and C seed 2 stay almost the
  same world to the end (the same top three new plans, the same peaks). Read the six runs as about two worlds' worth of evidence per sort
  of error, not six.

## What the pictures show

Opened by the agent: all six `world-outlines-*.png`, the peak sheets of A seed 2, B seeds 1 and 2 and C seeds 1 and 2, the grown sheets of
A seed 2, B seed 1 and C seeds 1 and 2, and the world frames of A seed 1 and B seed 1. Not opened: the other four world frames, the
grown sheets of A seed 1 and B seed 2 (their captions were read), the peak sheet of A seed 1.

**End-of-run outline sheets** (`world-outlines-<arm>-s<seed>.png`, new plans first, then the founder plans under a grey line; captions in
the `.txt`). Every sheet has 1 to 5 rows of new plans, and each such row holds only 1 to 3 bodies of 6+ cells, of 6 to 13 cells. They
are short bars with a stub, T and L shapes and small lumps, the same kinds of shape as the founder rows below them (which are also
ragged: bars, T's, an H, small blocks, pieces with gaps). I could not tell an A sheet from a B or C sheet without the label, and no
new-plan row on any sheet shows a strip of repeated blocks or a comb. A new-plan row never has enough bodies to say whether its bodies
share a form. As in the earlier probe, bodies are far short of what their plans describe (plans of 21 to 25 cells, bodies mostly 6 to 12).

**Grown alone** (`world-grown-<arm>-s<seed>.png`: left tile the founder plan grown from one fed cell in a still world, right tile the
new plan, founder cell blue; text pictures in the `.txt`). Of the 20 new plans that ever held 2 percent of cells (counted per run), 12 grow exactly the
founder's outline (the error fell on an entry the plan does not use, or changed only a cell's kind). The others:
- Arm A (point errors): three plans grow the founder's block with a piece missing or added: 23 -> 21 cells (a notch two cells deep in one
  side), 23 -> 19 (one column gone), 21 -> 22 (a three-cell tail and one leaf lost). One of the 12 above (seed 2, plan 7) grows the founder's outline but its released
  daughters start in the wrong mode and grow only a three-cell line (drawn as a third tile, `S6`).
- Arm C seed 1, plan 25 (duplication): the pack block becomes a flat 16-cell slab, two and a half rows instead of five.
- **Two plans (four counting each run they appear in) never stop growing** when fed alone (they hit the 1,024-cell limit of the still world; the tile shows them on first passing 60
  cells, label ending in `+`). Seed 1, plan 8: the rest entry (mode 15) was overwritten, so every finished cell starts the plan again;
  alone it is a filled blob that swells in all directions, not a tidy repeat. In C this was a duplication; in B the same error was a
  point error (act 8 -> 0) and also never stops; in A plan 8 (the same number and founder, so presumably the same error as a point error) reached 1.1 percent of cells and was not grown.
  Seed 2, plan 5 (B and C, a duplication: the grove's spine-end entry became a copy of the spine entry before it): alone it is a
  **straight strip three cells wide that grows without end**, the grove's two root leaves at one end. That is a repeated unit no founder
  plan draws. In arm A the same error on the same entry was a point error and made the bounded 22-cell form above.

**In the world those two plans did not become families of such bodies** (`world-peak-<arm>-s<seed>.png`: each 2 percent plan's bodies at
the sample where it held most cells). Plan 5 on seed 2 (B and C alike): 3.2 percent of cells at step 21,500, two bodies of 2+ cells; the
bigger is 13 cells, a straight row nine places long with four single cells under it, the smaller a 5-cell lump. A nine-place row is
longer than anything a founder plan draws (their spines are five), so the long thin body is there, once; it is not a strip of repeated
blocks and there is one of it. The plan was still alive at step 36,000 but held no body of 6+ cells then. Plan 8 on seed 1: in B, 4.8 percent
at step 19,000, one ragged body of 26 cells about twelve places wide (the largest body in any of the six runs; founder plans stop at 25)
and a 2-cell one; gone by step 32,000. In C, 2.5 percent at step 16,000, one 13-cell body ten places wide; gone by 25,500.

**World frames** (`world-frame-<arm>-s<seed>.png`, the `plain` look, 6 pixels a tile). The two opened (A and B, seed 1) show the same
kind of world: a dark field with roughly a hundred small stick-like bodies, mostly blue, some yellow, a few with red or green cells. I saw
nothing in the B frame that marks it out from the A frame.

## What the numbers say

1. **New plans.** 20 to 33 new plans a run (A 20 and 26; B 33 and 31; C 27 and 32), against 3 to 8 at `planMut` 0.01. Almost all stay
   tiny: a plan ever held 5+ bodies (of any size, one cell included) in 1 to 3 cases a run, and 5+ bodies of 6+ cells in 0 or 1.
   Cells on new plans: 4 to 12 percent on average, 8 to 18 percent at the end.
2. **Only one new plan passed 10 percent of cells, and it is in arm A**: seed 2, plan 13, a point error in the pack plan (grown alone:
   21 cells, the notched block), 10.2 percent at step 16,500. The best in B: 9.3 and 8.3 percent; in C: 7.5 and 8.3 percent. Of those four,
   three are plans whose grown outline is the founder's (silent changes); the fourth is C seed 1's flat slab (plan 25, first seen at step 31,000, 7.5 percent at the
   last sample, at most 13 bodies at a sample and at most 6 of 6+ cells, 3 of them on the end sheet: a 10-cell bar with a step, and two smaller lumps).
3. **Every plan that reached 2 percent is one step from a founder plan.** Plans two steps deep were seen (3 each in four of the runs) but
   none reached 2 percent. So there is no "duplicate, then diverge" lineage to show: no duplicated entry was later changed in a plan that mattered.
4. **Sort of error in the 2 percent plans:** A 7 of 7 point errors; B 5 point errors and 1 duplication; C 7 of 7 duplications (as built).
   Never-stopping plans among them: A 0 of 7, B 2 of 6 (one from a point error, one from a duplication), C 2 of 7.
5. **The world stays alive in every arm**, and the arms do not differ: 509 to 569 cells and 103 to 123 bodies on average, largest body
   15 to 17 on average (peak 20 to 26), 78 to 145 releases and 180 to 198 partings a run, both still going in the last third.
   Bodies of 2+ cells holding more than one plan: 2 to 4 percent on average (0.2 to 0.3 percent at `planMut` 0.01).

## What was not seen, and what was not done

- Not seen: a family of bodies built from a repeated unit; any difference by eye between the A, B and C outline sheets; a plan that was
  duplicated and then changed again; a duplication plan passing 10 percent.
- The control did not sink the probe and did not lose to it either: with two seeds and shared error events, arm A has the only takeover
  and no never-stopping plan; B and C have the two never-stopping plans and no takeover. Neither is a result.
- "Grown alone" is an idealisation: one cell in mode 0, fed without limit, no wear, nothing else in the world, released daughters removed
  each step. Bodies in the world wear, starve, part and get eaten long before a plan is finished, which is why the endless strip shows as one 13-cell body.
- No sweep, no unseen seeds, no other `planMut`, no longer runs. The peak sheets and the `S<mode>` tiles are additions to what was asked.
  Classifying an error in arm B uses the entries (a whole-entry match with two or more fields changed is a duplication); 2 to 4 plans a run
  in B could be either and are marked so.
- Only an agent has looked. The owner has not watched this on the lab page.

## Files

`dup-world.ts` (the tool), `world-run-<arm>-s<seed>.json` (full series, every new plan, lineages, plan entries),
`world-frame-*.png`, `world-outlines-*.png/.txt`, `world-peak-*.png/.txt`, `world-grown-*.png/.txt/.json`, `world-results.json`
(all runs merged), `world-tables.md` (the tables below as written by `report`).

## Tables

| arm | seed | plans made (addPlan calls) / distinct | by sort of error | new plans seen at a sample | ever 5+ bodies (any size) / 5+ bodies of 6+ cells | ever 2 % of cells | over 10 % of cells | cells on new plans: mean / end |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | 1 | 20 / 20 | 20 point error | 19 | 1 / 0 | 2 | none | 4.1 % / 7.6 % |
| A | 2 | 26 / 26 | 26 point error | 26 | 3 / 0 | 5 | plan 13 from step 16500 | 11.5 % / 13.7 % |
| B | 1 | 33 / 33 | 9 duplication; 20 point error; 4 duplication or point error (one field differs and the entry equals another) | 32 | 2 / 1 | 3 | none | 5.6 % / 18.2 % |
| B | 2 | 31 / 31 | 13 duplication; 16 point error; 2 duplication or point error (one field differs and the entry equals another) | 31 | 1 / 0 | 3 | none | 8.3 % / 11.8 % |
| C | 1 | 27 / 27 | 27 duplication | 26 | 1 / 1 | 4 | none | 4.5 % / 12.0 % |
| C | 2 | 32 / 31 | 31 duplication | 31 | 1 / 0 | 3 | none | 8.3 % / 10.5 % |

Top new plans by peak share of cells (up to 5 per run):

| arm | seed | plan | founder plan it descends from | steps from it | peak share | at step | most bodies at a sample (any / 6+ cells) | seen from - to | grown alone: founder cells -> plan cells | same grown outline as its founder plan |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | 1 | 10 | 1 | 1 | 6.1 % | 36000 | 5 / 2 | 9500 - 36000 | 25 -> 25 | yes |
| A | 1 | 6 | 3 | 1 | 2.5 % | 6000 | 3 / 1 | 6000 - 33000 | 23 -> 23 | yes |
| A | 1 | 11 | 3 | 1 | 1.7 % | 16000 | 2 / 1 | 10000 - 34000 | not grown (under 2 %) |  |
| A | 1 | 9 | 1 | 1 | 1.2 % | 8000 | 1 / 1 | 7500 - 11500 | not grown (under 2 %) |  |
| A | 1 | 16 | 3 | 1 | 1.1 % | 32500 | 1 / 1 | 26500 - 36000 | not grown (under 2 %) |  |
| A | 2 | 13 | 3 | 1 | 10.2 % | 16500 | 11 / 4 | 13500 - 36000 | 23 -> 21 | no |
| A | 2 | 5 | 2 | 1 | 6.1 % | 15000 | 7 / 3 | 6000 - 36000 | 21 -> 22 | no |
| A | 2 | 4 | 3 | 1 | 2.7 % | 24500 | 2 / 1 | 6000 - 36000 | 23 -> 19 | no |
| A | 2 | 7 | 3 | 1 | 2.4 % | 13000 | 5 / 1 | 7000 - 36000 | 23 -> 23 | yes |
| A | 2 | 15 | 3 | 1 | 2.2 % | 35500 | 2 / 1 | 15000 - 36000 | 23 -> 23 | yes |
| B | 1 | 21 | 3 | 1 | 9.3 % | 36000 | 16 / 5 | 27500 - 36000 | 23 -> 23 | yes |
| B | 1 | 8 | 3 | 1 | 4.8 % | 19000 | 5 / 2 | 6000 - 32000 | 23 -> never stops | no |
| B | 1 | 6 | 3 | 1 | 2.5 % | 6000 | 3 / 1 | 6000 - 31000 | 23 -> 23 | yes |
| B | 1 | 13 | 3 | 1 | 1.8 % | 24500 | 2 / 1 | 20000 - 36000 | not grown (under 2 %) |  |
| B | 1 | 19 | 3 | 1 | 1.4 % | 28500 | 1 / 1 | 27500 - 35500 | not grown (under 2 %) |  |
| B | 2 | 13 | 3 | 1 | 8.3 % | 21500 | 9 / 4 | 12000 - 36000 | 23 -> 23 | yes |
| B | 2 | 5 | 2 | 1 | 3.2 % | 21500 | 3 / 2 | 6000 - 36000 | 21 -> never stops | no |
| B | 2 | 7 | 3 | 1 | 2.2 % | 14500 | 1 / 1 | 7000 - 24500 | 23 -> 23 | yes |
| B | 2 | 15 | 3 | 1 | 1.7 % | 36000 | 1 / 1 | 16500 - 36000 | not grown (under 2 %) |  |
| B | 2 | 6 | 2 | 1 | 1.1 % | 6500 | 2 / 1 | 6500 - 12500 | not grown (under 2 %) |  |
| C | 1 | 25 | 3 | 1 | 7.5 % | 36000 | 13 / 6 | 31000 - 36000 | 23 -> 16 | no |
| C | 1 | 8 | 3 | 1 | 2.5 % | 16000 | 2 / 1 | 6000 - 25500 | 23 -> never stops | no |
| C | 1 | 6 | 3 | 1 | 2.5 % | 6000 | 3 / 1 | 6000 - 28000 | 23 -> 23 | yes |
| C | 1 | 16 | 1 | 1 | 2.0 % | 35500 | 1 / 1 | 21000 - 36000 | 25 -> 25 | yes |
| C | 1 | 13 | 3 | 1 | 1.8 % | 33000 | 1 / 1 | 18500 - 36000 | not grown (under 2 %) |  |
| C | 2 | 13 | 3 | 1 | 8.3 % | 21500 | 10 / 4 | 12000 - 36000 | 23 -> 23 | yes |
| C | 2 | 5 | 2 | 1 | 3.2 % | 21500 | 3 / 2 | 6000 - 36000 | 21 -> never stops | no |
| C | 2 | 7 | 3 | 1 | 2.2 % | 14500 | 1 / 1 | 7000 - 24500 | 23 -> 23 | yes |
| C | 2 | 15 | 3 | 1 | 1.7 % | 36000 | 1 / 1 | 16500 - 36000 | not grown (under 2 %) |  |
| C | 2 | 6 | 2 | 1 | 1.1 % | 6500 | 2 / 1 | 6500 - 12500 | not grown (under 2 %) |  |

Lineages of the new plans that ever held 2 % of cells:

- A seed 1, plan 10 (peak 6.1 % at 36000), from founder plan 1:
  - plan 1 -> 10: point error. mode 7: kind 1->2. Grown alone: 25 -> 25 cells, same outline.
- A seed 1, plan 6 (peak 2.5 % at 6000), from founder plan 3:
  - plan 3 -> 6: point error. mode 14: child 0->7. Grown alone: 23 -> 23 cells, same outline.
- A seed 2, plan 13 (peak 10.2 % at 16500), from founder plan 3:
  - plan 3 -> 13: point error. mode 1: next 5->6. Grown alone: 23 -> 21 cells, outline changed.
- A seed 2, plan 5 (peak 6.1 % at 15000), from founder plan 2:
  - plan 2 -> 5: point error. mode 4: child 7->6. Grown alone: 21 -> 22 cells, outline changed.
- A seed 2, plan 4 (peak 2.7 % at 24500), from founder plan 3:
  - plan 3 -> 4: point error. mode 0: next 5->9. Grown alone: 23 -> 19 cells, outline changed.
- A seed 2, plan 7 (peak 2.4 % at 13000), from founder plan 3:
  - plan 3 -> 7: point error. mode 12: child 0->6. Grown alone: 23 -> 23 cells, same outline.
- A seed 2, plan 15 (peak 2.2 % at 35500), from founder plan 3:
  - plan 3 -> 15: point error. mode 2: kind 0->2. Grown alone: 23 -> 23 cells, same outline.
- B seed 1, plan 21 (peak 9.3 % at 36000), from founder plan 3:
  - plan 3 -> 21: point error. mode 14: kind 0->2. Grown alone: 23 -> 23 cells, same outline.
- B seed 1, plan 8 (peak 4.8 % at 19000), from founder plan 3:
  - plan 3 -> 8: point error. mode 15: act 8->0. Grown alone: 23 -> never stops (cell limit reached) cells, outline changed.
- B seed 1, plan 6 (peak 2.5 % at 6000), from founder plan 3:
  - plan 3 -> 6: point error. mode 14: child 0->7. Grown alone: 23 -> 23 cells, same outline.
- B seed 2, plan 13 (peak 8.3 % at 21500), from founder plan 3:
  - plan 3 -> 13: point error. mode 15: kind 0->1. Grown alone: 23 -> 23 cells, same outline.
- B seed 2, plan 5 (peak 3.2 % at 21500), from founder plan 2:
  - plan 2 -> 5: duplication. mode 4: act 1->0, child 7->4, next 11->13; entry 4 now a copy of entry 3 (act 0 child 4 next 13 kind 0 tough 0), was (act 1 child 7 next 11 kind 0 tough 0). Grown alone: 21 -> never stops (cell limit reached) cells, outline changed.
- B seed 2, plan 7 (peak 2.2 % at 14500), from founder plan 3:
  - plan 3 -> 7: point error. mode 12: child 0->6. Grown alone: 23 -> 23 cells, same outline.
- C seed 1, plan 25 (peak 7.5 % at 36000), from founder plan 3:
  - plan 3 -> 25: duplication. mode 7: act 0->3, next 15->12, kind 0->2; entry 7 now a copy of entry 11 (act 3 child 15 next 12 kind 2 tough 0), was (act 0 child 15 next 15 kind 0 tough 0). Grown alone: 23 -> 16 cells, outline changed.
- C seed 1, plan 8 (peak 2.5 % at 16000), from founder plan 3:
  - plan 3 -> 8: duplication. mode 15: act 8->0, child 0->3, next 15->5; entry 15 now a copy of entry 2 (act 0 child 3 next 5 kind 0 tough 0), was (act 8 child 0 next 15 kind 0 tough 0). Grown alone: 23 -> never stops (cell limit reached) cells, outline changed.
- C seed 1, plan 6 (peak 2.5 % at 6000), from founder plan 3:
  - plan 3 -> 6: duplication. mode 14: next 14->15; entry 14 now a copy of entry 15 (act 8 child 0 next 15 kind 0 tough 0), was (act 8 child 0 next 14 kind 0 tough 0). Grown alone: 23 -> 23 cells, same outline.
- C seed 1, plan 16 (peak 2.0 % at 35500), from founder plan 1:
  - plan 1 -> 16: duplication. mode 14: act 8->3, child 0->7, next 14->15; entry 14 now a copy of entry 6 (act 3 child 7 next 15 kind 0 tough 0), was (act 8 child 0 next 14 kind 0 tough 0). Grown alone: 25 -> 25 cells, same outline.
- C seed 2, plan 13 (peak 8.3 % at 21500), from founder plan 3:
  - plan 3 -> 13: duplication. mode 15: next 15->14; entry 15 now a copy of entry 14 (act 8 child 0 next 14 kind 0 tough 0), was (act 8 child 0 next 15 kind 0 tough 0). Grown alone: 23 -> 23 cells, same outline.
- C seed 2, plan 5 (peak 3.2 % at 21500), from founder plan 2:
  - plan 2 -> 5: duplication. mode 4: act 1->0, child 7->4, next 11->13; entry 4 now a copy of entry 3 (act 0 child 4 next 13 kind 0 tough 0), was (act 1 child 7 next 11 kind 0 tough 0). Grown alone: 21 -> never stops (cell limit reached) cells, outline changed.
- C seed 2, plan 7 (peak 2.2 % at 14500), from founder plan 3:
  - plan 3 -> 7: duplication. mode 12: act 4->8, next 12->14; entry 12 now a copy of entry 14 (act 8 child 0 next 14 kind 0 tough 0), was (act 4 child 0 next 12 kind 0 tough 0). Grown alone: 23 -> 23 cells, same outline.

| arm | seed | cells: mean / end | bodies: mean / end | bodies of 6+ cells: mean | largest: mean / max / end | mean body: mean / end | divisions | releases | partings (splits) | releases held | live plans: mean / end | residual, max abs | wall s |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | 1 | 554.2 / 553 | 112.7 / 126 | 39.3 | 15.4 / 20 / 14 | 5.01 / 4.39 | 3770 | 80 | 198 | 15049 | 8.5 / 11 | 0 (360 checks) | 296 |
| A | 2 | 532.5 / 569 | 110.8 / 146 | 36.4 | 16.7 / 22 / 12 | 4.92 / 3.90 | 3578 | 102 | 197 | 27626 | 10.5 / 12 | 0 (360 checks) | 293 |
| B | 1 | 568.7 / 611 | 122.6 / 171 | 39.1 | 16.5 / 26 / 11 | 4.83 / 3.57 | 3802 | 145 | 196 | 42791 | 10.5 / 19 | 0 (360 checks) | 243 |
| B | 2 | 509.1 / 544 | 102.9 / 140 | 36.5 | 15.7 / 22 / 14 | 5.07 / 3.89 | 3397 | 78 | 181 | 17049 | 10.6 / 13 | 0 (360 checks) | 224 |
| C | 1 | 561.0 / 598 | 116.9 / 164 | 38.0 | 17.1 / 22 / 16 | 4.95 / 3.65 | 3724 | 123 | 193 | 32922 | 9.1 / 13 | 0 (360 checks) | 201 |
| C | 2 | 508.6 / 533 | 102.8 / 138 | 36.4 | 15.6 / 22 / 11 | 5.07 / 3.86 | 3393 | 78 | 180 | 17111 | 10.4 / 12 | 0 (360 checks) | 189 |

Thirds of the run (mean cells / mean bodies / mean largest / releases in the third / partings in the third), from the samples:

| arm | seed | steps 6,000-16,000 | 16,500-26,000 | 26,500-36,000 |
| --- | --- | --- | --- | --- |
| A | 1 | 497 / 91 / 16.1 / 33 / 75 | 572 / 122 / 14.3 / 21 / 59 | 596 / 126 / 15.6 / 11 / 61 |
| A | 2 | 426 / 82 / 17.0 / 30 / 63 | 563 / 123 / 16.1 / 40 / 55 | 614 / 129 / 17.1 / 20 / 70 |
| B | 1 | 474 / 85 / 18.0 / 35 / 44 | 562 / 122 / 17.6 / 41 / 62 | 675 / 163 / 13.8 / 54 / 78 |
| B | 2 | 421 / 78 / 17.1 / 14 / 51 | 507 / 103 / 14.3 / 18 / 63 | 604 / 129 / 15.7 / 36 / 59 |
| C | 1 | 474 / 85 / 18.0 / 35 / 44 | 570 / 119 / 16.8 / 22 / 68 | 643 / 148 / 16.6 / 50 / 73 |
| C | 2 | 421 / 78 / 17.1 / 14 / 51 | 507 / 103 / 14.3 / 18 / 63 | 602 / 129 / 15.3 / 36 / 58 |
