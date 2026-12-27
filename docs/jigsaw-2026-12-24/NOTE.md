# Jigsaw: a living sheet that learns to hold together

24 December 2026. One of ten first looks. Seen seeds only, and nobody but an agent has watched it yet. It confirms
nothing.

**It did not work.** The sheet did not turn into a jigsaw, and the test pull of 200% of the side that splits the first
sheet still splits the last: 0 of 8 stopped on every seed. (Corrected at the review before the commit, from "no pull
was stopped". Ordinary pulls are drawn from 120% to 400%, and the weakest open no sheet: with tearing 1,647 to 1,698
of a run's 12,000 opened nothing, against 1,228 to 1,309 in the two comparisons.) What happened is the failure the
idea's own spec named as most likely: patches of toothed cells that come and go in a sheet of pebbles. Of the three
halves the brief names, the world was alive and selection could see a planted variant. The one that failed is nearest
to "copying could not reach one": copying makes tables that change a border in one step, but no chain of single steps
that tearing favours was found from the founder to an interlocking table. A second selection, for taking room, works
on the same table and is plainly faster. This reading rests on two seeds of a small extra assay.

**If this works completely, you will see** a sheet of plain pebble-like cells turn into an interlocked living jigsaw,
and see the same pull that split the first sheet from side to side stop halfway in the last one.

## The world

A square sheet of 256 by 256 pixels that wraps round, with no empty space except the gap a death leaves for a few
sweeps. Every other pixel belongs to one of about 135 cells. Cells take border pixels from each other. How keen a cell is on a pixel depends on how many of the eight pixels
round it the cell already owns (its "bend" there, 0 to 8), and on an inherited table of 18 entries: for each bend, and
for whether the pixel changed hands in the last 8 sweeps, push out, hold or draw in. The founder holds everywhere, so
tension alone shapes it into a pebble. Every 50 sweeps the sheet is pulled: the shortest route along cell borders from
one line right round the sheet to the same line is found, and if the pull (drawn between 120% and 400% of the side) is
longer than the route, the route opens and the 16 cells with the most border on it die. Neighbours grow into the gap,
and a cell that reaches 560 pixels splits in two. Each half copies the table, with one entry changed about one time in
seven.

Declared: the cell, its table, the size at which it divides, and death on an opened tear. Not declared: any shape. The
table names a response to a local bend. Nothing in the rules knows what a knob or a tooth is. One pixel is one unit of
flesh, and flesh in cells plus flesh waiting in gaps is 65,536 at every step.

Where this differs from the spec's wording: the "preferred size" is a rule that helps the smaller of two cells (for two
cells with the same preferred size that is the same thing); the pull is drawn afresh each time; a fixed number of cells
die; the route crosses the sheet from the line to the same line and need not close into a loop; the knock-out picks
its dead at random from all cells, so some can lie beside the route (the spec says "elsewhere"); and 4 of the 18 table
entries (bends 0 and 8) can never be read, so errors there do nothing. No rule was added to rescue the idea and the
spec's "first repair" was not used.

## The two assays

**Can copying reach a different border?** Every table one copy error from the founder, 36 in all, on seed 5 with no
pulls. As a whole sheet, 4 of them change the border by more than founder sheets differ among themselves, and 2 of those
lengthen the shortest tear by 5% or more (from 145% of the side to 154% and 155%). All 36 keep their size among
founders. From the best of them (draw in at bend 5), one more error reaches 164%. So single errors do move the border,
in small steps. The mark set beforehand (at least 2 change the border, at least one lengthens the tear by 5%, all still
work) was met.

**Can tearing see a good variant?** A patch of seven founders (5% of the sheet) was given a hand-set table: push out at
bends 2 and 3, draw in at bends 5 and 6. A whole sheet of it has a shortest tear of about 250% to 280%. With the setting
the full runs used, it went from 5% to 100% of cells on both seeds (5 and 6) in 30,000 and 35,000 sweeps. With the
knock-out it was lost on both. In the first 5,000 sweeps, 72 and 54 planted cells lay beside a route where 273 and 315
would be expected by their numbers, so routes go round the patch. At the first setting tried (8 deaths a pull, pulls up
to 260%) the planted table was lost on both seeds with tearing, and ended at 4% and 0% in the knock-out. The mark set beforehand was met in
its main part (double the share, and more than the knock-out) at the heavier setting only. Its second part, a
beside-route ratio under 0.8 over the whole run, was missed (0.84 and 0.85) because the count ran on after the variant
had taken over the sheet, where the ratio must be 1.

## What happened

Seeds 1 to 4, 600,000 sweeps each (about 2,700 generations, 12,000 pulls). "Shortest tear" is the length of the
cheapest route in per cent of the side, averaged over eight fixed pulls. It is read off the sheet and nothing dies for
it. A founder sheet reads about 150%. "Long-edged cells" have an edge at least 1.6 times that of a square of the same
area. Founders are about 1.3, and cells of the planted table about 3. This count and its 1.6 were chosen after the
full runs had been seen and before the knock-out came back; the shortest tear and the middle edge were fixed before.

| Seed | Shortest tear at sweep 2,000 | at the end, with tearing | knock-out | no copy errors | Long-edged cells at the end, with tearing | knock-out | Pulls of 200% stopped, of 8 |
|---|---|---|---|---|---|---|---|
| 1 | 150% | 159% | 148% | 150% | 27 of 139 | 4 of 139 | 0 |
| 2 | 152% | 163% | 147% | 147% | 52 of 136 | 5 of 135 | 0 |
| 3 | 149% | 164% | 149% | 150% | 27 of 138 | 3 of 131 | 0 |
| 4 | 150% | 157% | 150% | 149% | 25 of 136 | 3 of 133 | 0 |

"At the end" is the average of the last five readings. The rise came in the first 50,000 to 100,000 sweeps. After
that the average stayed near 160% in both halves of every run, against 150% in the knock-out, with no trend. Single
readings swing: between 143% and 175% with tearing, between 142% and 154% in the knock-out. The middle cell's edge went
from about 1.3 to between 1.40 and 1.47 with tearing and stayed at 1.30 or 1.31 in the knock-out.

The long-edged cells sit together in patches, and the patches come and go. Over the six saved sheets from sweep 100,000
on, their number ranged from 19 to 40 (seed 1), 7 to 52 (seed 2), 26 to 48 (seed 3) and 7 to 39 (seed 4). In the
knock-out and with no copy errors it was 0 to 7 at every saved sheet. A tear in the last sheet runs through the pebble
part and round the patch, so the patch protects itself and not the sheet.

## Is it real?

The small effect is real on these four seeds. Two comparisons, each the same length on the same seeds, stay flat:

- **Knock-out.** Tears are worked out and open as before, but the same number of cells die at random. Shortest tear at
  the end 147% to 150%, long-edged cells 3 to 5.
- **No copy errors.** Tearing as in the real runs, but every table stays the founder's. Shortest tear 147% to 150%,
  long-edged cells 2 to 7 (0 to 7 over all saved sheets). So the line of deaths does not lengthen borders by itself.

What tearing changed in the tables is one entry. In every run, with or without tearing, most cells came to push out at
bend 4, and at bends 3 and 4 where the edge had just moved. In all four knock-outs and in three of the four runs they
also came to push at bend 5 (seed 2, the run with the most long-edged cells at the end, is the exception at +0.10).
That is selection for room: a cell that pushes is a little larger and divides sooner. When all cells push alike the
borders do not change. With tearing, cells did not come to push at bend 5 where the edge had just moved (average entry
-0.30, -0.34, -0.28 and +0.02 on seeds 1 to 4). In the knock-out nearly all did (+0.99, +0.90, +0.91, +0.81). The first
assay found drawing in at bend 5 to be the entry that lengthens borders most, in both of its forms.

**Which half failed.** A third assay was run after the full runs to answer this, on seeds 5 and 6 at the same setting,
planting 5% each time:

| Planted table | With tearing | Knock-out |
|---|---|---|
| One error: draw in at bend 5 (the best single step for a long border) | lost on both seeds within 9,000 sweeps | lost on both |
| One error: push out at bend 3 | took over on one seed, lost on the other | took over on both |
| Four errors: both of those, moved lately or not | took over on both, in 21,000 and 15,000 sweeps; shortest tear 200% | lost on one, took over on the other in 45,000 |
| The table most cells of seed 3's run ended with, entry by entry | took over on both within 9,000 sweeps; shortest tear 154% to 156% | took over on both within 6,000 |

What this shows, and what it does not:

- Pushing spreads with no tearing at all (rows two and four). In the first assay a lone cell with one push entry at bend 3
  or 4 was 1% to 4% larger than its neighbours, and one with a draw-in entry at bends 3 to 5 was 1% to 5% smaller. And under tearing itself, three of
  the four runs still ended pushing at bend 5. So selection for room is real, fast, and acts on the same entries.
- Tearing sees a table four errors from the founder (row three), though one knock-out took over too.
- The best single step was lost (row one), but that proves little: a variant that does nothing is lost from 5% about 19
  times in 20, and this was two seeds. It does not show that tearing works against the step, only that tearing did not
  carry it.
- The entry tearing did hold back in the full runs (bend 5 where the edge had just moved) is not the one planted in row
  one (bend 5 where it had not). It was never planted alone.

## What was wrong on the way

The Codex review (Sol 6.2, High) ran before any Work Mac job. It found no way to make or lose a pixel in a valid run,
and no way for the knock-out to change the route, the pull, the number of deaths or the random draws. Its 13 findings:

1. A sheet side that is not a whole number broke the count. Now refused, and tested.
2. The planted-patch assay read who was planted before that sweep's divisions. Fixed: it counts after divisions and
   before deaths.
3. `restore` trusted a snapshot that did not add up. It now checks every length and value, the count, and that every
   cell is in one piece. Tested.
4. The two readings can move without any inherited change (open wounds, cell sizes, the pattern of deaths). Readings
   with a wound open are now left out and counted, sizes are recorded, and the "no copy errors" runs were added.
5. The summary could use the founding sheet as its baseline. The baseline is now the reading at sweep 2,000, after the
   straight founding borders have settled (they read a few per cent shorter at sweep 250, with no heredity involved).
6. The route is a crossing from the line to the same line and need not close into a loop. Kept, and now said plainly.
7. The beside-route ratio weighted pulls unevenly. Fixed to observed against expected, over every pull with a route.
8. A missing route changed what the average meant. Such readings are now counted and left out. None occurred.
9. The screen's pick rule could see the effect through turnover. The screen now runs with copy errors off, so every
   sheet in it is a founder sheet, and filling a gap no longer counts as a border moving.
10. Two counters could overflow after about two thousand million sweeps. A run now stops long before, and flood marks
    are reset.
11. Snapshot byte order was the machine's, and settings above 32 bits could collide in the digest. Bytes are now
    written low byte first and settings are bounded. Tested.
12. Two silent limits (a table of 4,096 cells, and takes more than 255 units uphill). Settings are now bounded so that
    neither can be reached, and the comment says so.
13. In the mutants assay the lone cells were all in one column. Now every thirteenth cell, spread over the sheet.

Tests were re-run after the fixes (14 pass). The kernel has not changed since the full runs began, so nothing was run
twice. The full runs used a version of `look.ts` with 52 readings and the comparison runs one with 56 (four more early
ones); readings change nothing in the world, and the table uses only readings both have.

Settings: 12 were tried in the liveness screen on seeds 5 and 6 (8, 4 or 16 deaths a pull; pulls up to 260% or 400%;
two temperatures). All 12 were alive. The rule set beforehand, most generations, picked 16 deaths and pulls up to
400%. Before the assays, about ten hand-set tables were tried on sheets with no pulls to choose the planted one. Smoke
runs of a few thousand sweeps used seed 1 on this Mac; no setting was changed after them. Five Work Mac jobs: assays,
screen, full, comparisons, and the third assay. The third assay was not in the plan; it was added to say which half
failed.

## Not shown

- Fresh seeds. Everything here is seeds 1 to 6.
- Anyone's eye but an agent's. By eye the patches are plain in the last sheets of seeds 2 and 3 and faint in seeds 1
  and 4. The eight pictures for a blind sort are made but nobody has sorted them.
- Whether the patches would grow with more time. The shortest tear showed no trend after sweep 100,000, so nothing
  suggests it.
- Whether the idea works when taking room is not heritable, for example if only the differences between a table's
  entries counted. That would be a new rule and was not tried.
- Whether 16 deaths a pull is the best choice. At 8 the planted table was lost.
- Whether tearing favours any single step. The extra assay planted two of them on two seeds, and not the one entry
  that the full runs show tearing acting on.

## See it

`pnpm dev`, then `/jigsaw/` (dev only, with the knock-out as a tick box). Tools are in `experiments/jigsaw/`:
`mutants.ts`, `plant.ts`, `screen.ts`, `look.ts`, `table.ts` (this note's numbers from the raw run files) and
`film.mjs`. One full run is
`deno run -A --no-lock experiments/jigsaw/look.ts 1 600000 '{"kill":16,"pullHi":400}'` (add `--control` for the
knock-out). Without the settings it runs the kernel's defaults, which are the first setting tried and not the chosen
one. A run of under 100,000 sweeps is filed as `smoke-seed-<n>.json` and cannot replace a full run's file. The film is `runs/ideas-2026-12-24/jigsaw/jigsaw-seed-2.mp4` (52 seconds, not in git): first the saved
sheets of seed 2 in order, each running on for 120 sweeps, then the first and last sheet side by side with the same
four pulls of 200% of the side. Both sheets are split by all four. Stills beside this note: `first.png` (seed 2 at
sweep 2,000), `last.png` (seed 2 at the end, toothed patch on the left), `control-last.png` (its knock-out at the end)
and `pull.png` (the same pull on first and last). The blind pictures are in `runs/ideas-2026-12-24/jigsaw/blind/`.
Raw run files, logs, the assays' output and the review are in `runs/ideas-2026-12-24/jigsaw/`.
