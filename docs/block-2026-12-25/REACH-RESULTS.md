# Blocked tile probe, reach (no ecology): what a changed blocked mode makes a body do

2026-12-25, 2D Soft Roam, exploratory, seen seeds only, one day. Only an agent has looked at the pictures. Tool: `block-reach.ts` (adapted from `docs/dup-2026-12-25/dup-reach.ts`; no kernel code in it, nothing under `apps/` or `packages/` touched).

Best-case sentence of the probe: "you will see bodies that grow round what is in their way, wrapping a neighbour or a wall, and families that wrap differently."

## Short answer

- **A changed blocked mode alone, on the three founder plans, never grows a body round anything.** Over all 240 single changes, 300 random double changes and 300 wholly random blocked tables, per plan and per layout, no body put one more cell behind the obstacle than the waiting founder did, none ran away, none got smaller. What the few effective changes do is let the blocked cell skip the step it cannot take and carry on with the rest of its own list, so the body **fills in up to the obstacle** (herd ahead: 11 cells waiting, 15 or 13 with the change; herd side: 13 to 19). It looks like the founder's own body with fewer holes, pressed against the wall.
- **Very few changes do anything**: 2 to 6 of the 240 single changes per plan and layout, 0 in the gap layout. In a still world a founder body is blocked in one or two modes only, and only a change on one of those modes, to a mode that acts sideways, shows.
- **With no obstacle a changed blocked table never shows**: 0 of 240 + 300 + 300 per plan differ from the founder. The founder bodies never block themselves here.
- **Round the obstacle needs one ordinary plan error as well.** In a side test (300 random point errors per plan, each grown waiting and with one wholly random blocked table, layouts ahead and block), the table put more cells behind the obstacle in 10 of 1800 pairs (herd 3, grove 6, pack 1), and three of them are clear, finished bodies that grew round the end or both ends of the wall (picks 1 to 3). The clearest (herd, pick 1) grows the same 15-cell body as its waiting twin when nothing is in the way, and a different body for each obstacle: round both ends of a wall of 3 (33 cells, 8 behind), round both ends of a wall of 7 (42 cells, 16 behind), along and past a side wall (22, 9 behind), and filling both sides of the gap wall (43, 19 behind). See `reach-strip-herd-ahead-1.png`. That one reads as a response to the obstacle, not a broken plan. It is one plan found by a random draw, not a count of how common such plans are.

## The fixture: is the obstacle still, and does it block?

The world has no walls, so the obstacle is cells: each a one-cell body of its own, plan all rest, sitter genes, founded a whole tile apart, kept at one birth store by the tool after every step. The world is dup-reach's still, well-fed world with `planBlock: 'on'` and one more change, `seal: 0`. (With the `bodies` start's seal of 200 a new body thrusts straight ahead for 200 steps whatever its genes; in dup-reach's world a lone founder in fact moves about 115 units a step, 22 tiles in 200 steps, as I measured in the same config; that matters little for a lone body, but here it would ram the body into the wall.) With the seal off nothing thrusts.

Measured over all 10,590 worlds of the main run: an obstacle cell moved **0 units**, the founder cell **0 units**, every test cell sat exactly on its lattice place, no obstacle cell died, the conservation residual was 0 in every world, and the identity table grew the same body as the same world without the key in all 18 plan and layout pairs. So a still obstacle can be made within the existing rules, nothing is pinned, and nobody gets shoved: cells a whole tile apart do not push. `reach-fixture.png` (looked at) shows the three waiting founders in the six layouts: the obstacle cells sit where they were put and the body stops short of them. Seed 2 grows the same bodies.

Layouts, in tiles from the founder cell (+x the way it faces, +y down; a free body fills x 0..4, y -2..2):

| layout | obstacle | waiting founder, cells: herd / grove / pack (free: 25 / 21 / 23) |
| --- | --- | --- |
| none | nothing | 25 / 21 / 23 |
| ahead | wall of 3 across the front, (3, -1..1) | 11 / 9 / 11 |
| wide | wall of 7 across the front, (3, -3..3) | 11 / 9 / 11 |
| side | wall of 3 along one side, (1..3, 1) | 13 / 13 / 11 |
| block | one cell in the middle, (2, 0) | 6 / 6 / 6 |
| gap | wall of 6 with one tile open on the midline, (2, -3..-1) and (2, 1..3) | 21 / 17 / 19 |

How "behind the obstacle" is decided: a test cell counts when the straight line from the founder cell's centre to the cell's centre passes within half a tile of an obstacle cell's centre. The waiting founder already has such cells in the side and gap layouts (it grows past the wall's end, or through the gap), so the test for "grew round" is more cells behind than the waiting founder in the same layout.

## What the sheets show (only an agent has looked)

One sheet per plan and layout, `reach-<plan>-<layout>.png`, with the waiting founder first (blue frame) and then every distinct other outcome; the obstacle is purple. There are at most 7 other outcomes on any sheet, so every sheet is one short row.

- **ahead and wide** look the same as each other on every plan: the body never reaches the ends of either wall. Waiting, the spine stops one cell short of the wall and that last spine cell has no side branches. With a change on the blocked spine mode to one of the side-branch modes, that cell grows its side branches: herd gains the missing column (15 cells, shell tips included) or half of it (13); grove gains its side pair or one of them, with or without a leaf; pack likewise, and where the target mode makes mouths, one or two red mouth cells appear against the wall. Nothing passes the wall.
- **side**: waiting, each spine cell blocked on its first side branch never tries the other side, so the body is a U open away from the wall. A change that sends "blocked on the right" to a "keep left" mode grows the whole far side: herd 13 to 19 cells, pack 11 to 17 or 14, grove 13 up to 19 in seven variants. This is the most visible effect of a blocked mode alone, and it reads as a response (cannot grow here, grows there), but it is growth away from the wall, not round it.
- **block**: the body is cut to 6 cells and a change restores one or both side branches of the cell facing the block (7 to 10 cells). Nothing appears beyond the block.
- **gap**: no change does anything on any plan (0 of 840 each). The cell in the gap is blocked on both sides; the mode it is sent to is blocked too, and waits.
- **none**: one tile, the founder.

Why so little: a blocked mode is only read by a cell at the moment it is blocked, and the modes the founder plans offer it are the plan's own steps, taken by that same cell facing the same way: its side branches. Sending it to a spine mode or the release mode points it at the wall again, where it waits (those targets changed nothing in any layout). To pass the end of a wall a cell beside the wall has to start a new line of growth, and no founder mode does that from a side cell.

**Combo sheets** `reach-<plan>-<layout>-combo.png` (pairs: left the changed plan waiting, right the same plan with a random table; only pairs where the table put more cells behind the obstacle). Herd ahead pair 1 is a finished 33-cell body that surrounds the wall of 3 on both ends and closes behind it; its waiting twin is 7 cells. Grove ahead pair 1 (27 cells) and pair 2 (19 cells) go over one end of the wall and down behind it. The remaining pairs are runaways (orange frames, sprawling bodies that were growing over everything anyway, where the table only moved a few cells) or gains of one cell. In pick 1 the cell that starts it is a side cell next to the wall whose changed act (release right) points at the wall; blocked, its blocked mode sends it to a spine mode, and it grows a new spine sideways whose branches run along the wall and past its end.

## Picks: `reach-picks.png`

Top row the body that waits, bottom row the pick. Details and the exact changes are in `reach-picks.txt`.

1. **Grew round**: herd + point error (mode 7 act: release right) + random table, wall ahead: 33 cells, 8 behind, both ends, closed behind the wall. Same body as waiting when nothing is in the way. All six layouts: `reach-strip-herd-ahead-1.png`.
2. **Grew round one end**: grove + point error (mode 15 act: release right) + random table, wall ahead: 27 cells, 7 behind. All six layouts: `reach-strip-grove-ahead-1.png` (it only gets round the wall of 3; at the wall of 7, the side wall and the block it adds 0 to 3 cells).
3. **Grew round one end**, smaller: grove + point error (mode 7 act: keep right) + random table, wall ahead: 19 cells, 4 behind.
4. Not round, shown for comparison, the best a blocked mode alone does: herd, wall ahead, 11 to 15 cells (fills its last column against the wall).
5. Same: herd, side wall, 13 to 19 cells (grows the far side).
6. Same: pack, side wall, 11 to 17 cells.

**There is no pick from a changed blocked mode alone that grows round anything**; picks 4 to 6 are the clearest of what that does.

## Limits

- Still world, one seed for the sweep (seed 2 checked on the 18 waiting founders only), an obstacle that never moves; in a live world neighbours are shoved, bodies drift for 200 sealed steps, and released daughters stay near and block.
- The combo test drew one random table per point error and used two layouts; 10 gains in 1800 is a sighting, not a rate. The first three picks were chosen by an agent from those.
- "Behind" is a line-of-sight count from the founder cell; it counts cells past a wall's end as behind only when the wall is in the line.

## Tables

Columns count changes (mutants), not distinct bodies, unless they say so. "single" is all 240 one-mode changes, "double" 300 random two-mode changes, "full" 300 tables with all 16 blocked modes drawn at random. The last column is how many of the same changes, grown with no obstacle, differ from the founder (a body blocking itself). The second table is the combo test.

| plan | layout | waiting founder: cells (behind) | changes | same as waiting founder | distinct other outcomes | more cells than waiting founder | fewer | runaway | cells at new places | more cells behind the obstacle than the founder (most) | cells: min / median / max | differs with no obstacle |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| herd | none | 25 (0) | 240 single | 240 | 0 | 0 | 0 | 0 | 0 | 0 (0) | 25 / 25 / 25 | 0 |
| herd | none | 25 (0) | 300 double | 300 | 0 | 0 | 0 | 0 | 0 | 0 (0) | 25 / 25 / 25 | 0 |
| herd | none | 25 (0) | 300 full | 300 | 0 | 0 | 0 | 0 | 0 | 0 (0) | 25 / 25 / 25 | 0 |
| herd | ahead | 11 (0) | 240 single | 236 | 2 | 4 | 0 | 0 | 4 | 0 (0) | 11 / 11 / 15 | 0 |
| herd | ahead | 11 (0) | 300 double | 291 | 2 | 9 | 0 | 0 | 9 | 0 (0) | 11 / 11 / 15 | 0 |
| herd | ahead | 11 (0) | 300 full | 200 | 2 | 100 | 0 | 0 | 100 | 0 (0) | 11 / 11 / 15 | 0 |
| herd | wide | 11 (0) | 240 single | 236 | 2 | 4 | 0 | 0 | 4 | 0 (0) | 11 / 11 / 15 | 0 |
| herd | wide | 11 (0) | 300 double | 291 | 2 | 9 | 0 | 0 | 9 | 0 (0) | 11 / 11 / 15 | 0 |
| herd | wide | 11 (0) | 300 full | 200 | 2 | 100 | 0 | 0 | 100 | 0 (0) | 11 / 11 / 15 | 0 |
| herd | side | 13 (2) | 240 single | 238 | 1 | 2 | 0 | 0 | 2 | 0 (2) | 13 / 13 / 19 | 0 |
| herd | side | 13 (2) | 300 double | 292 | 1 | 8 | 0 | 0 | 8 | 0 (2) | 13 / 13 / 19 | 0 |
| herd | side | 13 (2) | 300 full | 270 | 1 | 30 | 0 | 0 | 30 | 0 (2) | 13 / 13 / 19 | 0 |
| herd | block | 6 (0) | 240 single | 236 | 2 | 4 | 0 | 0 | 4 | 0 (0) | 6 / 6 / 10 | 0 |
| herd | block | 6 (0) | 300 double | 291 | 2 | 9 | 0 | 0 | 9 | 0 (0) | 6 / 6 / 10 | 0 |
| herd | block | 6 (0) | 300 full | 192 | 2 | 108 | 0 | 0 | 108 | 0 (0) | 6 / 6 / 10 | 0 |
| herd | gap | 21 (8) | 240 single | 240 | 0 | 0 | 0 | 0 | 0 | 0 (8) | 21 / 21 / 21 | 0 |
| herd | gap | 21 (8) | 300 double | 300 | 0 | 0 | 0 | 0 | 0 | 0 (8) | 21 / 21 / 21 | 0 |
| herd | gap | 21 (8) | 300 full | 300 | 0 | 0 | 0 | 0 | 0 | 0 (8) | 21 / 21 / 21 | 0 |
| grove | none | 21 (0) | 240 single | 240 | 0 | 0 | 0 | 0 | 0 | 0 (0) | 21 / 21 / 21 | 0 |
| grove | none | 21 (0) | 300 double | 300 | 0 | 0 | 0 | 0 | 0 | 0 (0) | 21 / 21 / 21 | 0 |
| grove | none | 21 (0) | 300 full | 300 | 0 | 0 | 0 | 0 | 0 | 0 (0) | 21 / 21 / 21 | 0 |
| grove | ahead | 9 (0) | 240 single | 234 | 4 | 6 | 0 | 0 | 6 | 0 (0) | 9 / 9 / 13 | 0 |
| grove | ahead | 9 (0) | 300 double | 284 | 3 | 16 | 0 | 0 | 16 | 0 (0) | 9 / 9 / 13 | 0 |
| grove | ahead | 9 (0) | 300 full | 132 | 5 | 168 | 0 | 0 | 168 | 0 (0) | 9 / 10 / 13 | 0 |
| grove | wide | 9 (0) | 240 single | 234 | 4 | 6 | 0 | 0 | 6 | 0 (0) | 9 / 9 / 13 | 0 |
| grove | wide | 9 (0) | 300 double | 284 | 3 | 16 | 0 | 0 | 16 | 0 (0) | 9 / 9 / 13 | 0 |
| grove | wide | 9 (0) | 300 full | 132 | 5 | 168 | 0 | 0 | 168 | 0 (0) | 9 / 10 / 13 | 0 |
| grove | side | 13 (2) | 240 single | 234 | 4 | 6 | 0 | 0 | 6 | 0 (2) | 13 / 13 / 17 | 0 |
| grove | side | 13 (2) | 300 double | 291 | 4 | 9 | 0 | 0 | 9 | 0 (2) | 13 / 13 / 19 | 0 |
| grove | side | 13 (2) | 300 full | 209 | 7 | 91 | 0 | 0 | 91 | 0 (2) | 13 / 13 / 19 | 0 |
| grove | block | 6 (0) | 240 single | 234 | 4 | 6 | 0 | 0 | 6 | 0 (0) | 6 / 6 / 10 | 0 |
| grove | block | 6 (0) | 300 double | 282 | 4 | 18 | 0 | 0 | 18 | 0 (0) | 6 / 6 / 10 | 0 |
| grove | block | 6 (0) | 300 full | 121 | 5 | 179 | 0 | 0 | 179 | 0 (0) | 6 / 8 / 10 | 0 |
| grove | gap | 17 (6) | 240 single | 240 | 0 | 0 | 0 | 0 | 0 | 0 (6) | 17 / 17 / 17 | 0 |
| grove | gap | 17 (6) | 300 double | 300 | 0 | 0 | 0 | 0 | 0 | 0 (6) | 17 / 17 / 17 | 0 |
| grove | gap | 17 (6) | 300 full | 300 | 0 | 0 | 0 | 0 | 0 | 0 (6) | 17 / 17 / 17 | 0 |
| pack | none | 23 (0) | 240 single | 240 | 0 | 0 | 0 | 0 | 0 | 0 (0) | 23 / 23 / 23 | 0 |
| pack | none | 23 (0) | 300 double | 300 | 0 | 0 | 0 | 0 | 0 | 0 (0) | 23 / 23 / 23 | 0 |
| pack | none | 23 (0) | 300 full | 300 | 0 | 0 | 0 | 0 | 0 | 0 (0) | 23 / 23 / 23 | 0 |
| pack | ahead | 11 (0) | 240 single | 236 | 4 | 4 | 0 | 0 | 4 | 0 (0) | 11 / 11 / 15 | 0 |
| pack | ahead | 11 (0) | 300 double | 290 | 4 | 10 | 0 | 0 | 10 | 0 (0) | 11 / 11 / 15 | 0 |
| pack | ahead | 11 (0) | 300 full | 194 | 5 | 106 | 0 | 0 | 106 | 0 (0) | 11 / 11 / 15 | 0 |
| pack | wide | 11 (0) | 240 single | 236 | 4 | 4 | 0 | 0 | 4 | 0 (0) | 11 / 11 / 15 | 0 |
| pack | wide | 11 (0) | 300 double | 290 | 4 | 10 | 0 | 0 | 10 | 0 (0) | 11 / 11 / 15 | 0 |
| pack | wide | 11 (0) | 300 full | 194 | 5 | 106 | 0 | 0 | 106 | 0 (0) | 11 / 11 / 15 | 0 |
| pack | side | 11 (1) | 240 single | 238 | 2 | 2 | 0 | 0 | 2 | 0 (1) | 11 / 11 / 17 | 0 |
| pack | side | 11 (1) | 300 double | 295 | 2 | 5 | 0 | 0 | 5 | 0 (1) | 11 / 11 / 17 | 0 |
| pack | side | 11 (1) | 300 full | 253 | 2 | 47 | 0 | 0 | 47 | 0 (1) | 11 / 11 / 17 | 0 |
| pack | block | 6 (0) | 240 single | 236 | 4 | 4 | 0 | 0 | 4 | 0 (0) | 6 / 6 / 10 | 0 |
| pack | block | 6 (0) | 300 double | 289 | 4 | 11 | 0 | 0 | 11 | 0 (0) | 6 / 6 / 10 | 0 |
| pack | block | 6 (0) | 300 full | 193 | 5 | 107 | 0 | 0 | 107 | 0 (0) | 6 / 6 / 10 | 0 |
| pack | gap | 19 (6) | 240 single | 240 | 0 | 0 | 0 | 0 | 0 | 0 (6) | 19 / 19 / 19 | 0 |
| pack | gap | 19 (6) | 300 double | 300 | 0 | 0 | 0 | 0 | 0 | 0 (6) | 19 / 19 / 19 | 0 |
| pack | gap | 19 (6) | 300 full | 300 | 0 | 0 | 0 | 0 | 0 | 0 (6) | 19 / 19 / 19 | 0 |

Stillness over all 10590 grown worlds: an obstacle cell moved at most 0 units (1024 a tile), the founder cell at most 0, a test cell was at most 0 units from its lattice place; runs with an obstacle cell dead: 0; plan-and-layout pairs where the identity table grew a different body than the same world without the key: 0.

| plan | layout | point errors | cells behind the obstacle, waiting table: bodies with any (most) | same, random table: bodies with any (most) | random table changed the body | random table put more cells behind | fewer | runaway: waiting / random table |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| herd | ahead | 300 | 4 (13) | 6 (20) | 99 | 3 | 0 | 2 / 2 |
| herd | block | 300 | 1 (7) | 1 (7) | 100 | 0 | 0 | 2 / 2 |
| grove | ahead | 300 | 5 (8) | 8 (7) | 146 | 3 | 1 | 5 / 5 |
| grove | block | 300 | 2 (7) | 4 (10) | 160 | 3 | 0 | 5 / 5 |
| pack | ahead | 300 | 2 (9) | 3 (9) | 99 | 1 | 0 | 7 / 7 |
| pack | block | 300 | 1 (3) | 1 (3) | 106 | 0 | 0 | 7 / 7 |

## Commands, counts, wall time

```bash
node docs/block-2026-12-25/block-reach.ts fixture            # 36 worlds, 2 s: reach-fixture.png and the stillness lines
node docs/block-2026-12-25/block-reach.ts run herd 300       # 3,396 worlds, 228 s (herd and grove ran side by side)
node docs/block-2026-12-25/block-reach.ts run grove 300      # 3,804 worlds, 230 s
node docs/block-2026-12-25/block-reach.ts run pack 300       # 3,390 worlds, 192 s
node docs/block-2026-12-25/block-reach.ts combo herd 300     # 870 worlds, 41 s (herd and grove side by side)
node docs/block-2026-12-25/block-reach.ts combo grove 300    # 944 worlds, 47 s
node docs/block-2026-12-25/block-reach.ts combo pack 300     # 896 worlds, 44 s
node docs/block-2026-12-25/block-reach.ts report             # sheets, reach-tables.md, reach-results.json
node docs/block-2026-12-25/block-reach.ts picks herd:ahead:combo:1 grove:ahead:combo:1 grove:ahead:combo:2 herd:ahead:1 herd:side:1 pack:side:2
node docs/block-2026-12-25/block-reach.ts strip herd ahead 1
node docs/block-2026-12-25/block-reach.ts strip grove ahead 1
```

Worlds are counted after merging changes that growth cannot tell apart (same reachable modes and blocked modes). Per plan and layout: the founder, 240 single changes, 300 double changes, 300 random tables, in 6 layouts; plus the same founder without the key. Wall time: about 7 minutes for the three main runs (two processes at once), 1.5 minutes for the combo runs, seconds for the rest; an earlier pass of the main run without the random tables took 3.6 minutes and was replaced. About 12.5 minutes in all, never more than two processes. Nothing was shrunk. Node 22, no GPU, no deno.

Added beyond the brief: a fifth layout (wide), the 300 wholly random tables per plan and layout (an upper bound on what the table alone can do), and the combo test with its sheets and strips. Not done: a count of how often bodies with point errors block themselves with no obstacle (one case was seen in passing: a grove plan with a point error grew 34 cells waiting and 33 with a random table, no obstacle).

## Files

- `block-reach.ts` the tool; `REACH-RESULTS.md` this file; `reach-results.json` every number and the outcome bodies; `reach-tables.md` the tables alone.
- `reach-fixture.png` the fixture check.
- `reach-<plan>-<layout>.png` and `.txt` (18 sheets with captions naming the change behind each tile).
- `reach-<plan>-<ahead|block>-combo.png` and `.txt` (6 combo sheets).
- `reach-picks.png`, `reach-picks.txt`; `reach-strip-herd-ahead-1.png`, `reach-strip-grove-ahead-1.png` and their `.txt`.
- `reach-run-<plan>.json`, `reach-combo-<plan>.json` the raw runs the report reads.
