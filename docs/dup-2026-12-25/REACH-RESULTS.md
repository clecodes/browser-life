# Duplicate and diverge, reach with no ecology (2026-12-25)

One-day exploratory probe, seen settings, 2D Soft Roam. **Only an agent has looked at these pictures.** Nothing here is a kernel change; the tool is `dup-reach.ts` in this folder.

Question: from the three `bodies` founder plans (herd, grove, pack), what full-grown body outlines can each sort of plan copy error reach: a point error (one field of one entry changes) or a duplication (`planDup`: one entry is overwritten, whole, by a copy of another entry of the same plan)?

Short answer: both sorts reach bodies built from a repeated unit, and by the same two routes. Duplication does not reach a kind of body that point errors miss in these sheets. It does change the mix: fewer mutants keep the founder's outline, three to four times as many are stunted, two to six times as many run away (mostly as an endless strip of the founder's own ribs), and fewer end as a finished body bigger than the founder.

## What was done

- **Errors**, written again from `copyPlan` (apps/lab/src/softroam/kernel.ts) as the `bodies` start has them: kinds on, leaves on, toughness off. A point error falls evenly on one of 16 entries and one of 4 fields (act: one of the other 8 of 0..8; daughter's mode, next mode: one of the other 15; kind: one of the other 3 of plain, shell, mouth, leaf). A duplication falls evenly on one of 16 entries and copies one of the other 15 over it. The kernel adds no plan when the two entries are already equal, so in a chain the tool draws again in that case: a chain of k is k errors that each changed the table. Chains apply one error after the other to the same plan. "Mixed" is half of each sort in a drawn order.
- **Growing**: the `bodies` start's config from `softRoamConfig({ start: 'bodies' })`, then made still and lone: no food or patches, no leaks, no move cost, no wear (life off), no winter cost, no gene or plan errors, no turning, a founder that neither chases nor drives; `releaseGap` off, `releaseMin` 8 kept; world 128 tiles, seed 1. One founder cell facing +x. After every step the tool tops every cell of the founder's body up to 4 birth stores from the reservoir (every cell that may divide is ready every step), and empties the store of every cell outside the founder's body, so a released daughter dies in the next step's death stage and never grows. The founder cell never died, so the measured body is always the one that holds her. Conservation residual was 0 in every world.
- **Full-grown**: body size unchanged for 60 steps. **Runaway**: the body reached the size cap of 80 cells (it is recorded as it stood at the end of that step, so up to 106 cells), or was still changing at step 600 (this never happened). **Stunted**: fewer than half the founder's cells.
- **Counts**: 500 random mutants per founder plan, chain length (1, 2, 4) and sort (asked: at least 300), plus all 240 single duplications of each plan: 12,720 mutants. Plans that differ only in entries growth cannot read grow the same body, so 5,779 worlds were actually grown.
- **Outline**: the set of lattice places (gx, gy), shifted so the bounding box starts at (0, 0); "turned and mirrored" merges the 8 symmetries. Kinds are recorded per cell and drawn, but two bodies with the same places and different kinds count as one outline (the table gives "same kinds" for the founder's outline separately).

## Commands and wall time

```bash
node docs/dup-2026-12-25/dup-reach.ts run herd 500     # 122 s
node docs/dup-2026-12-25/dup-reach.ts run grove 500    # 159 s
node docs/dup-2026-12-25/dup-reach.ts run pack 500     # 102 s
node docs/dup-2026-12-25/dup-reach.ts check herd       # and grove, pack: about 45 s each
node docs/dup-2026-12-25/dup-reach.ts report           # sheets, reach-tables.md, reach-results.json
node docs/dup-2026-12-25/dup-reach.ts picks herd:1-alldup:3 herd:1-point:29 herd:1-alldup:24 grove:1-alldup:16 grove:1-point:41 grove:1-alldup:31
```

Node 22, at most two processes at once, about 8 minutes of wall time in all (budget 30). Everything is deterministic and repeatable.

## Table

Founder bodies: herd 25 cells, grove 21, pack 23, each full-grown at step 7 (67 with the wait).

| plan | errors | sort | mutants | same outline as founder (and same kinds) | stunted | runaway: size cap / step cap | distinct outlines: exact / turned and mirrored | new outlines (not the founder's), exact | finished and bigger than the founder (biggest finished) | cells: min / median / max |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| herd | 1 | point | 500 | 63.8 % (48.4 %) | 4.8 % | 5.2 % / 0.0 % | 65 / 50 | 64 | 3.6 % (76) | 1 / 25 / 85 |
| herd | 1 | dup | 500 | 38.0 % (38.0 %) | 17.0 % | 12.8 % / 0.0 % | 41 / 38 | 40 | 2.0 % (41) | 1 / 25 / 95 |
| herd | 1 | dup, all 240 | 240 | 40.4 % (40.4 %) | 18.8 % | 12.9 % / 0.0 % | 46 / 43 | 45 | 1.3 % (41) | 1 / 25 / 95 |
| herd | 2 | point | 500 | 42.2 % (28.6 %) | 10.0 % | 8.8 % / 0.0 % | 93 / 80 | 92 | 2.8 % (76) | 1 / 25 / 93 |
| herd | 2 | dup | 500 | 16.8 % (16.8 %) | 33.2 % | 22.6 % / 0.0 % | 119 / 111 | 118 | 1.0 % (41) | 1 / 20 / 106 |
| herd | 2 | mixed | 500 | 24.2 % (18.4 %) | 21.2 % | 16.2 % / 0.0 % | 124 / 114 | 123 | 3.8 % (76) | 1 / 23 / 99 |
| herd | 4 | point | 500 | 15.2 % (7.8 %) | 19.4 % | 14.6 % / 0.0 % | 201 / 181 | 200 | 6.0 % (76) | 1 / 21 / 103 |
| herd | 4 | dup | 500 | 3.0 % (3.0 %) | 49.0 % | 28.6 % / 0.0 % | 166 / 149 | 165 | 1.6 % (43) | 1 / 13 / 106 |
| herd | 4 | mixed | 500 | 6.8 % (4.0 %) | 36.8 % | 24.6 % / 0.0 % | 210 / 189 | 209 | 3.4 % (70) | 1 / 17 / 95 |
| grove | 1 | point | 500 | 57.2 % (40.2 %) | 4.8 % | 2.2 % / 0.0 % | 78 / 63 | 77 | 7.8 % (56) | 1 / 21 / 98 |
| grove | 1 | dup | 500 | 26.2 % (26.2 %) | 9.8 % | 13.4 % / 0.0 % | 74 / 68 | 73 | 4.8 % (40) | 1 / 19 / 95 |
| grove | 1 | dup, all 240 | 240 | 27.1 % (27.1 %) | 13.3 % | 13.3 % / 0.0 % | 82 / 75 | 81 | 5.8 % (40) | 1 / 19 / 95 |
| grove | 2 | point | 500 | 29.8 % (14.8 %) | 9.0 % | 7.2 % / 0.0 % | 174 / 150 | 173 | 12.4 % (73) | 1 / 21 / 94 |
| grove | 2 | dup | 500 | 9.0 % (9.0 %) | 26.0 % | 20.6 % / 0.0 % | 202 / 191 | 201 | 5.8 % (40) | 1 / 17 / 106 |
| grove | 2 | mixed | 500 | 15.0 % (10.0 %) | 18.0 % | 15.2 % / 0.0 % | 197 / 182 | 196 | 7.4 % (58) | 1 / 18 / 101 |
| grove | 4 | point | 500 | 10.0 % (1.8 %) | 17.0 % | 12.2 % / 0.0 % | 304 / 276 | 303 | 11.4 % (76) | 1 / 17 / 98 |
| grove | 4 | dup | 500 | 0.8 % (0.8 %) | 41.6 % | 34.0 % / 0.0 % | 319 / 295 | 318 | 3.4 % (41) | 1 / 13 / 106 |
| grove | 4 | mixed | 500 | 2.0 % (1.4 %) | 31.8 % | 21.2 % / 0.0 % | 297 / 271 | 296 | 5.8 % (71) | 1 / 16 / 102 |
| pack | 1 | point | 500 | 61.4 % (47.0 %) | 5.4 % | 3.8 % / 0.0 % | 61 / 55 | 60 | 3.0 % (73) | 1 / 23 / 96 |
| pack | 1 | dup | 500 | 36.4 % (36.4 %) | 15.8 % | 12.0 % / 0.0 % | 60 / 57 | 59 | 2.8 % (37) | 1 / 23 / 97 |
| pack | 1 | dup, all 240 | 240 | 37.9 % (37.9 %) | 18.8 % | 12.1 % / 0.0 % | 65 / 61 | 64 | 2.9 % (37) | 1 / 23 / 97 |
| pack | 2 | point | 500 | 38.4 % (25.0 %) | 13.4 % | 8.4 % / 0.0 % | 114 / 104 | 113 | 5.0 % (73) | 1 / 23 / 98 |
| pack | 2 | dup | 500 | 13.0 % (13.0 %) | 34.2 % | 18.0 % / 0.0 % | 139 / 122 | 138 | 2.2 % (38) | 1 / 16 / 97 |
| pack | 2 | mixed | 500 | 20.4 % (15.8 %) | 26.4 % | 14.2 % / 0.0 % | 140 / 125 | 139 | 6.4 % (72) | 1 / 19 / 97 |
| pack | 4 | point | 500 | 16.4 % (7.2 %) | 19.8 % | 14.6 % / 0.0 % | 221 / 200 | 220 | 6.4 % (69) | 1 / 19 / 97 |
| pack | 4 | dup | 500 | 2.0 % (2.0 %) | 53.2 % | 23.6 % / 0.0 % | 194 / 169 | 193 | 2.4 % (62) | 1 / 11 / 106 |
| pack | 4 | mixed | 500 | 5.8 % (3.8 %) | 39.8 % | 20.2 % / 0.0 % | 229 / 205 | 228 | 4.8 % (50) | 1 / 15 / 96 |

Read across the table:

- **Keeps the founder's outline**: point 57 to 64 % after one error, duplication 26 to 40 %. A point error often falls on a field growth does not read, or only changes a kind (the gap between the two numbers in that column); a duplication that keeps the outline always kept the kinds too.
- **Stunted**: duplication 10 to 19 % after one error against 5 % for point errors, and 42 to 53 % against 17 to 20 % after four.
- **Runaway**: duplication 12 to 13 % after one error against 2 to 5 %, and 24 to 34 % against 12 to 15 % after four.
- **Finished and bigger than the founder**: point errors give more of these at every chain length, and bigger ones (largest finished body 56 to 76 cells against 37 to 62).
- **Distinct outlines**: about the same for the two sorts after one error (herd fewer under duplication: 41 against 65), more under duplication at two errors, mixed results at four. Most of the extra outlines under duplication are small bodies.

## The pictures (only an agent has looked)

All 27 sheets were looked at. One sheet per founder plan, chain length and sort: `reach-<plan>-<chain>-<sort>.png`, with a caption file of the same name (`.txt`) that lists, per tile, how many mutants grew it, its size, and one example with the entries that changed. `1-alldup` is the sheet of all 240 single duplications. Tile 0 (blue frame) is the founder's body; orange frames are runaways drawn as they stood; grey plain, black shell, red mouth, green leaf; a white dot is the founder cell; +x (the founder's front) is to the right.

What the sheets show, in plain words:

- **Most new outlines are the founder with a piece missing or one piece added**, for both sorts: a row of the body gone, the outer cells of one side gone, a notch, one extra cell on the front. The commonest single results are the same for both sorts in all three plans: the body cut to its first rows with the front cross-piece moved back (17 cells in herd, 17 in grove, 15 in pack), the lone founder cell, and a short stick with two side cells (6 cells).
- **An endless strip of ribs is reached by both sorts, more often by duplication.** In herd it is a strip three plain cells wide with a shell on each flank, growing forward without end (orange tiles of 80 to 83 cells). 10 of the 240 single duplications give exactly this (for example mode 1 <- mode 0: the spine cell's daughter starts in the same spine mode again), and further variants add 3, 3, 1 and 1; among 500 single point errors the same strips come 5, 4, 4, 2 and 2 times (a point error on a spine entry's "daughter mode" does the same thing). In grove the endless strip carries a leaf on every other rib on both sides, a comb with even teeth that never ends (4 + 3 of 240 duplications; 2 of 500 point errors, and more at two and four errors). In pack the strip is plain, sometimes with a mouth on every rib or every second rib.
- **A finished body that is the founder twice** is reached by both sorts, by an error on mode 15, the one resting mode every finished cell ends in. Point error "mode 15 act rest -> keep back" grows a second whole body backwards from the founder cell: a finished strip of ten ribs instead of five (herd 50 cells with shells down both flanks, 2 of 500; grove 42 cells with six leaf teeth a side instead of three, 2 of 500). Duplication "mode 15 <- mode 6" (or <- mode 11) makes every finished cell try one more side cell and outer cell: a body of 41 (herd, 2 of 240), 40 (grove, 2 of 240) or 37 (pack, 1 of 240) cells that looks like two founder bodies side by side, less regular than the point-error strip (the shells and leaves do not line up along one edge).
- **Point errors reach, and duplication does not in these sheets**: bodies with a changed kind and the founder's outline (a row of mouths or leaves where shells were; duplication never did this at one error); H-shaped bodies with the middle rib missing (herd 21 cells, 5 + 4 + 3 of 500); large finished blocks of 70 to 76 cells with a regular scatter of shells or leaves inside (herd 74, 75, 76 cells; grove 71 cells at two errors); and runaway X shapes and chevrons that grow along diagonals (herd, pack, grove, 1 to 4 of 500).
- **Duplication reaches, and point errors do less or not**: many more small stubs (after four duplications the lone founder cell is the commonest result in all three plans, 35 to 55 of 500), runaway blobs that fill the plane in all directions (rounded or diamond shapes of 82 to 106 cells, plain or with a cross of shells), and one-cell-wide endless lines (herd and pack at two and four duplications, grove at four; 2 to 9 of 500).
- **Not seen in any sheet**: a finished strip of separate blocks with gaps between them, a comb with long teeth, or a unit repeated three or more times that then stops. Every repeat is either endless (a runaway) or exactly a doubling.

## Picks: `reach-picks.png` (entries in `reach-picks.txt`)

Six outlines judged most clearly "a repeated unit nobody drew". The top row is the founder's body, the bottom row the pick.

1. Herd, endless armoured strip, 10 of 240 single duplications (also reached by point errors). Entry: mode 1 <- mode 0, and nine like it.
2. Herd, finished strip of ten ribs, 50 cells, 2 of 500 single point errors. Entry: mode 15, rest -> keep back, a plain daughter in mode 0.
3. Herd, two bodies side by side, 41 cells, 2 of 240 single duplications. Entry: mode 15 <- mode 6 or mode 11.
4. Grove, endless comb with a leaf on every other rib, 4 of 240 single duplications. Entries: mode 2 <- mode 0, mode 3 <- mode 1, mode 4 <- mode 0, mode 4 <- mode 2.
5. Grove, finished comb of ten ribs with six leaf teeth a side, 42 cells, 2 of 500 single point errors. Entry: mode 15, rest -> keep back, a plain daughter in mode 0.
6. Grove, doubled body with leaves, 40 cells, 2 of 240 single duplications. Entry: mode 15 <- mode 6 or mode 11.

Honest reading against the best-case sentence ("bodies built from a repeated unit, such as a strip of blocks or a comb with even teeth, that no founder plan draws"): such bodies are within one error of every founder plan, but the cleanest finished ones here (picks 2 and 5) come from a point error, and the ones duplication favours are endless (picks 1 and 4), which in a world with food would be whatever length the food allows. The repeated unit is in every case the founder's own rib, which the founder plans already repeat five times by sharing entries; no error in these sheets made a new unit and then repeated it.

## Limits

- Reach only: a lone body in a still, fed world. Nothing here says whether any of these bodies would live, release daughters or spread.
- Every cell is ready every step, so where two cells want the same place the winner is set by the kernel's order hash, not by who is fed first. Under seed 2 the founder and the single duplications grew a different body in 9 of 111 (herd), 12 of 157 (grove) and 11 of 111 (pack) different growths; 7, 9 and 7 of those are runaways (the cap stops them at another moment). A wait of 400 steps instead of 60 changed none.
- Releases are removed at once and `releaseGap` is off, so a body that would wait 200 steps between releases does not wait here.
- A runaway's outline depends on the cap; they are counted as outlines and drawn, and marked.
- The sheets show the 59 commonest outlines per group; at four errors there are up to 318, so rare outlines there were not looked at (they are in the run files).

## Files

- `dup-reach.ts`: the tool.
- `REACH-RESULTS.md`: this file. `reach-tables.md`: the table alone. `reach-results.json`: the table's numbers and, per group, the founder's body and the 59 commonest outlines with places, kinds and one example plan.
- `reach-run-herd.json`, `reach-run-grove.json`, `reach-run-pack.json`: every mutant (errors, plan, grown body), 1.3 to 1.5 MB each.
- `reach-<plan>-<chain>-<sort>.png` and `.txt`: 27 sheets and captions (`1-point`, `1-dup`, `1-alldup`, `2-point`, `2-dup`, `2-mixed`, `4-point`, `4-dup`, `4-mixed` for herd, grove, pack).
- `reach-picks.png`, `reach-picks.txt`.
