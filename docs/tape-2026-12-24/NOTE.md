# Replay the tape: sixteen forks of one Parts world

24 December 2026. A first look on seen seeds (lead-in seeds 1 to 4, screen on 5 and 6). It confirms nothing, and nobody
but an agent has watched it yet. No new world: the host is the Parts world of 16 December, with one optional setting
added.

**The effect is not there.** By the readout fixed before the run, the sixteen tanks of one fork do end with
different commonest outlines (9 to 15 of them). But the control parts at least as far: every control tank that still
had bodies ended with an outline of its own. That is the second way the plan said this could fail. Read by eye, the
sixteen tanks hold one build, a wall standing on a motor foot, at different heights. In the one lead-in that forked
before that build existed, the tanks invented it separately at different times. With descent cut, the tanks lost the
build and many emptied. The world was alive throughout, and copying and selection both worked. What failed is the
idea that luck in copy errors sends a Parts tank somewhere new.

**If this works completely, you will see** sixteen identical tanks drift apart until no two hold the same creatures,
while the sixteen control tanks stay look-alikes.

## The world

Parts, unchanged: bodies grown cell by cell from a heritable program, on a square of 64 by 64 tiles, where the shape of
a body decides what it can eat ([the Parts notes](../parts-2026-12-16/NOTE.md)). The setting is the one of the Parts
split test: sixty five-cell walls to start, nearly all food arriving as drift, and a body sips drift only when it has
sat still. Copy errors stay on for the whole run. Bodies, births and programs are declared, as in Parts.

One world runs for 30,000 steps. That state is then copied sixteen times and each copy runs on for 180,000 steps.

- **Sheet A.** The sixteen tanks differ in one thing: a number mixed into the copy-error draws, which decide whether a
  daughter's program differs from her mother's and how. Food, wear, movement and where a daughter lands are drawn the
  same in every tank. With copy errors off, every tank has the same history, step for step (tested).
- **Sheet B, the control.** The same sixteen numbers, and descent is cut: every newborn takes the program of a living
  body picked at random in place of her mother's. The copy error that falls on it is the very one drawn for her birth.
  A program then gains copies only by its carriers staying alive, not by their breeding.

A "build" below is a grown body's outline: where its cells were when its program first ran out, and which are motors.
A tank's "kind" uses the Parts split rule: *sessile* when 15% or fewer of grown bodies have a motor, *motor* at 85% or
more, *split* when both are there and each lives on its own food, *both* otherwise.

## The assays

This idea has no plant or mutant assay. Its two checks are these.

- **The host is unchanged.** The kernel as committed and the kernel as edited were run side by side on three worlds
  and every tile and every field of every body was the same at each check (`experiments/tape/host-unchanged.ts`).
  The Parts tests pass.
- **Liveness screen, seeds 5 and 6.** Two fork steps were tried, 30,000 and 60,000. All tanks of both sheets were
  alive 30,000 steps after the fork at both. 30,000 was the choice stated beforehand, and it was kept.

## What happened

The readout fixed before the run is the tank's commonest outline, exact to the cell, 180,000 steps after the fork.
"Different outlines" counts how many of those the tanks of a sheet hold between them, among tanks that still have
grown bodies.

| Lead-in seed | The fork state | Sheet A: different outlines | Sheet A: tanks empty | Sheet B (control): different outlines | Sheet B: tanks empty |
|---|---|---|---|---|---|
| 1 | 26 bodies, no motor and no program that asks for one | 15 among 16 tanks | 0 | 5 among 5 tanks | 11 |
| 2 | wall on a motor foot, 7 cells | 9 among 16 | 0 | 13 among 13 | 3 |
| 3 | wall on a motor foot, 7 cells | 10 among 16 | 0 | 10 among 10 | 6 |
| 4 | wall on a motor foot, 7 cells | 11 among 16 | 0 | 9 among 9 | 7 |

So by the fixed readout sheet A parts, and sheet B parts further: no two control tanks ended with the same outline.

The pictures say what the sheet A outlines are: one build at different heights. The next table counts that build.
"Wall on a motor foot" was named after the run was read, so it is a reading of the pictures and not a stated bar: one
plain cell, a motor on its right, and a straight column of plain cells standing on the motor.

| Lead-in seed | Sheet A: tanks whose commonest body is a wall on a motor foot, at the end | Its height in those tanks | Sheet B: the same count |
|---|---|---|---|
| 1 | 12 of 16 | 9 to 27 cells | 1 of 16 |
| 2 | 16 of 16 | 9 to 23 cells | 2 of 16 |
| 3 | 14 of 16 | 9 to 17 cells | 3 of 16 |
| 4 | 15 of 16 | 9 to 19 cells | 2 of 16 |

In sheet A all 64 tanks ended as kind *motor*. The seven tanks outside the count hold a near relative: the same wall
with an arm, a second motor, a thicker top, or built upside down.

**Different builds, or the same build at different times?** The same build at different times, and at different
heights. Only lead-in seed 1 can show the "different times" part. Seeds 2 to 4 forked with the build already there,
so they show only that sixteen tanks keep it and that its height wanders.

- Lead-in seed 1 forked before any motor existed: no body had a motor cell and no program asked for one. So each
  tank had to come by its motor through its own copy errors. Fourteen of the sixteen tanks held the wall on a motor
  foot as their commonest body at some read, and twelve at the end. In those twelve it was first seen between 7,200
  and 122,400 steps after the fork. All sixteen became kind *motor*, the first at 7,200 steps and the last at
  133,200.
- The rule fixed before the run asks, for two tanks that end with different exact outlines, whether one tank's end
  outline was the other's commonest at some earlier read. In sheet A that was so for 43 of 119 such pairs (seed 1),
  86 of 110, 80 of 111 and 92 of 113. In sheet B: 5, 3, 7 and 3 of 120.
- Tanks from one fork are no more alike than tanks that share nothing. "Unlike" runs from 0 (the same mix of
  outlines) to 1 (no outline in common). Two sheet A tanks from one fork: 0.93, 0.82, 0.82, 0.80. Two sheet A tanks
  from different lead-in seeds: 0.84. One tank against itself 36,000 steps earlier: 0.80, 0.63, 0.65, 0.56. So what
  differs between tanks is mostly what also changes inside one tank as it runs, the height of the wall.

## Is it real?

The control did not do what the best-case sentence said. By the fixed readout it parted at least as far as sheet A:
every control tank with grown bodies ended with its own commonest outline (5 of 5, 13 of 13, 10 of 10, 9 of 9),
against 15, 9, 10 and 11 among sixteen in sheet A. The plan named this as a failure: the control drifts just as
far. What it drifted into is the clearer result.

With descent cut, the tanks did not stay look-alikes. Of 64 tanks, 27 were empty by the end, the first after 18,000
steps. Only 8 still had the wall on a motor foot as their commonest body. The rest held odd bodies that differ from
tank to tank: hooks, long arms, bodies with three motors, single cells. So in Parts it is descent, a daughter taking
her own mother's program, that holds a tank to its build. Luck in copy errors moves the height. It does not choose
the build.

Sheet B is a harsh control. It removes more than family lines: a program that breeds well gets nothing for it. The
die-off says a Parts population needs that to last. It is not a fair picture of "the same world without heredity's
luck".

## What this means for Parts

- In this setting the place makes the form. Six lead-in seeds (1 to 4, and 5 and 6 in the screen) all ended as kind
  *motor*, and sixteen replays from a state with no motor went the same way.
- **The split may be a waystation.** The Parts split (a sessile build beside a motor build) was confirmed with copy
  errors switched off at step 30,000. Here they stay on. In lead-in seed 1, twelve of sixteen tanks read *split* at
  some read, one of them for 33 of 50 reads. None was split at the end: the last split read was 126,000 steps after
  the fork. This was not a stated bar, and it is one lead-in seed.
- Wall height wanders, and the tallest walls kept getting taller (27 cells in a world that allows 32). That is a
  trend along one line, not a new kind of body.

## What was wrong on the way

Codex Sol 6.2 at High reviewed the code twice, read-only, before the long run was read. The kernel, the fork and
descent-cut code and the readouts did not change after the long run started, so nothing was rerun. What changed
after it started is the report tool, the film tool, argument checks in `look.ts` and the tests. Two jobs went to the Work Mac: the screen, and
one job with both sheets. Two settings were tried in the screen. The 180,000 steps after the fork were chosen for
the time they take and were not screened.

First review (12 findings, all acted on or noted):

1. Outlines were counted from the first cell built, so two walls that look the same could read as different. Fixed:
   outlines are moved to a common corner.
2. Sheet B skipped newborns when every older body died in the same step. Fixed.
3. The screen could pass with no steps after the fork. Fixed; the screen that ran was not affected.
4. Sheet B drew its own copy error, so it could part from sheet A before any donor differed. Fixed: it now re-reads
   the error the kernel drew for that birth. A newborn whose donor carries her mother's program gets exactly what
   the kernel gave her (tested).
5. A flag saying "exact copy of the mother" could be left stale by the swap. Mostly fixed; see 4 below. Nothing in
   this probe reads it.
6. Saving a state as letters could change a program byte that is not an instruction. Now refused.
7. The end rule counted "nothing grown" as a build. Fixed.
8. The outline leaves out which way a motor pulls, and the film gives both sorts of motor one colour. Noted, not
   changed.
9. The two sheets of a seed were not checked against each other. Fixed: the report and the film refuse a pair with
   a different fork state or settings.
10. A lead-in that is not a whole number blanked the film. Now refused.
11. Two tests showed less than they claimed. Rewritten, and the host check now compares program letters.
12. Two salts could collide outside 32 bits. Now refused.

Second review (7 findings):

1. A yardstick in the report was mislabelled. Relabelled before the long run was read.
2. Outlines can still split on a board of 8 tiles. Not on this board of 64; noted.
3. Empty tanks still count as "different" in two readouts. Sheet B has many, so the table counts outlines only
   among tanks that still have grown bodies.
4. The "exact copy" flag can be wrongly false when the mother dies in the step she buds. Noted; not read here.
5. The report sets outlines at first growth beside cell counts now. Relabelled.
6. A rerun could leave a film file and a run file out of step. Nothing was rerun. Tanks are now held to sixteen.
7. The report could pool runs of different lengths. Now refused.

The review found no way for matter to be made or lost, and no draw that is not a pure function of seed, salt, step,
place and channel.

## Not shown

- Fresh seeds. Seeds 1 to 4 were also used by the first Parts look, in another setting.
- The owner's eye. Only an agent has looked at these sheets.
- Any other Parts setting. The page's default world (motor founders, half the food as drift) was not forked.
- A fork later or earlier than step 30,000, or forks of more than 180,000 steps.
- That the wall on a motor foot is the only place this world can go. Seven of 64 tanks held a relative of it.
- The saved digests were not replayed on a second machine. The page does run on from a state saved on the Work Mac.
- The die-off in sheet B was not traced to its cause.

## See it

- Stills here: sheet A and sheet B of lead-in seed 1 at the end ([sheet-a-end-seed-1.png](sheet-a-end-seed-1.png),
  [sheet-b-end-seed-1.png](sheet-b-end-seed-1.png)), and the commonest grown bodies of each tank drawn large
  ([sheet-a-bodies-seed-1.png](sheet-a-bodies-seed-1.png), [sheet-b-bodies-seed-1.png](sheet-b-bodies-seed-1.png)).
  White is a plain cell, yellow a motor, green ground food, blue drift food.
- Film: `runs/ideas-2026-12-24/tape/tape-seed-1.mp4`, 31 seconds, sheet A on the left and sheet B on the right. It
  opens on 9,000 steps before the fork, when all 32 tanks are one world. Each frame is a long exposure of the bodies
  over 300 steps, so a body that sits is solid and a body that moves is a faint trail. The right sheet goes dark
  tank by tank.
- Page: `cd apps/lab && npx vite --port 5310 --strictPort`, then `/tape/`. It forks live, and it can open a run file
  from the Work Mac and run on from any saved step.
- Tools in `experiments/tape/`: `look.ts` (one sheet of one lead-in seed), `screen.ts`, `report.ts` (every number
  above, from the run files), `film.mjs` (film, stills, blind sheets), `host-unchanged.ts`, `check-page.mjs`.
- Raw run files: `runs/ideas-2026-12-24/tape/` (`seed-<n>.json`, `control-seed-<n>.json`, `report.txt`,
  `summary.json`, `review.txt`, `review-2.txt`). Blind sheets: `runs/ideas-2026-12-24/tape/blind/`.
