# Droplet genes, INVENT: a one-day probe of heredity that can invent

**Date:** 2026-11-23. **Status:** exploratory look on seen seeds (1 and 2). Nothing here is confirmed, and no
plan was frozen. Local only.

## Intent

The droplet compartments have individuals, heredity and selection between individuals. The next missing thing
is heredity that can invent: genes whose effect is not picked from a list we wrote. Best case, stated before
building: compartments visibly differing from their ancestors and between runs.

## What was built

Behind four optional keys (`inventSlots`, `inventMut`, `inventStep`, `inventNeutral`; see `dgInventTables` in
`apps/lab/src/dropgenes/kernel.ts`), every gene copy is a variant of the one essential gene. A variant carries
five numbers: keep (wall decays more slowly), build (wall is made faster), hoard (fuel leaves more slowly),
spread (wall diffuses further) and hop (its own copies wander more); each can be negative. What a tile does is
the copy-weighted average of the variants around it. A copy error starts a new variant with one number moved a
step. At most 15 variants beside the founding one are alive at once (a limit of the kernel's layout).

- Page, dev server only: `pnpm dev`, then `/dropgenes/invent.html`. Left picture: the wall alone (form). Right:
  each tile coloured by the variant with most copies there (paint).
- Headless: `experiments/dropgenes/invent-look.ts` (one world, a picture sheet and rows) and `invent-atlas.ts`
  (what fixed numbers or a changed rate do to form).
- Tests: `apps/lab/test/dropgenes-invent.test.ts` (with no copy error the world is the one-gene world step for
  step; matter is conserved exactly; a seed gives one history; the bounds hold).

The first version had the new kinds as optional extras beside the core gene. They stayed at about 5% of copies
and were lost at division, so it was replaced the same day by variants of the core gene itself.

## What was seen

Regime: 64 x 64, fuel only, 64 sites, gate on, parasite arising at 1e-5, copy errors at 1 in 10,000, 200,000
steps. Four runs with the genes acting (seeds 1 and 2, step 1/8 and 1/4) and one with the genes doing nothing
(seed 1, step 1/8).

| run | compartments still led by the founding variant | new variants' share of copies | mean size, tiles |
|---|---|---|---|
| seed 1, step 1/8 | 0 of 149 | 0.97 | 8.0 |
| seed 2, step 1/8 | 14 of 143 | 0.87 | 8.3 |
| seed 1, step 1/4 | 1 of 134 | 0.94 | 8.4 |
| seed 2, step 1/4 | 8 of 140 | 0.86 | 8.4 |
| seed 1, step 1/8, genes do nothing | 83 of 131 | 0.35 | 8.5 |

- **Paint: yes.** In all four acting runs the founding variant was largely replaced (0, 14, 1 and 8
  compartments left), and the winners are the same kind of variant every time: ones whose copies wander less
  (hop below zero). They arose many times independently and then moved further in later steps: to -1/4 at step
  1/8, and to -1/2, the floor, at step 1/4. With the genes doing nothing the founding variant still led 83 of
  131 compartments and the variants in the lead had assorted numbers; its picture shows coloured clans too,
  smaller and shorter-lived. One comparison run, so this is a look, not a test.
- **What moved is one number, and it is the gene's own.** Wandering less keeps a variant's copies inside its
  compartment. All four runs went the same way, so no two runs ended with different creatures.
- **The limit of 15 live variants was binding.** About two copy errors in three were dropped for want of a
  free slot (for example 5,027 variants started and 9,264 dropped on seed 1, step 1/8), so the supply of new
  variants was a third of what the rate asks for.
- **Form: no.** The compartments are the same field of dots of about 8 tiles at step 200,000 as at step 25,000
  in every run. The variants that won change how genes move, not what a compartment looks like. Checked by
  leading variant on one run (seed 2, step 1/4, rerun with the size printed; it reproduced the first run's
  final row exactly): the 31 compartments led by variants with spread -1/4 were 7.7, 8.7 and 8.9 tiles on
  average, against 8.1 to 8.6 for the others. No difference to see.
- **Why form did not move** (`invent-atlas.ts`, 12,000 steps, seed 1, no copy errors): of 24 single changes to
  the physics (each rate roughly halved or doubled), 7 end the world, 2 leave it nearly empty or overrun by the
  parasite, and 14 of the other 15 leave dots of 7.8 to 10.9 tiles against 8.2 unchanged. The one rate that
  visibly changes the bodies is wall spread: halved, small sharp dots that string into chains; doubled, about half as many bodies
  of twice the size with no parasite. Strong fixed values of keep or build (plus or minus a half) end the world
  in all but a few combinations. So this world is a narrow island, and the genes were given few ways to change
  a body without killing it. That is single changes made everywhere, for 12,000 steps on one seed: it does not
  show that no viable body of another shape exists here. Spread variants did lead some compartments at the
  end: 31 of 140 on seed 2 at step 1/4 (spread -1/4), 6 of 149 on seed 1 at step 1/8 (spread -1/8).

Pictures: `seed2-step-quarter.png` and `seed1-step-eighth.png` (a column every 25,000 steps; top form, bottom
paint), `seed1-genes-do-nothing.png`, and `physics-scan-a.png` (cells: unchanged; wall spread x0.5, x2, x4;
mobility x0.5, x2, x4; interface x0.5, x2).

## The user's look, and one last look (same day)

The user watched the page and said: "it's only a little bit interesting to watch. It's pretty static even with
... the maximum number of mutations." The rows agree: about 10 to 20 splits and 9 to 16 deaths per 1,000 steps
among some 140 compartments, the same with the genes switched off. That is replacement in place in a full arena
of identical dots. At the highest copy-error rate most errors are dropped by the 15-variant limit, and the ones
that land change paint, not bodies.

**Two body types side by side** (`--start halves`, no copy errors, seeds 1 and 2, 100,000 steps). The left half
starts with only a variant whose wall spreads half as fast, the right half with only one whose wall spreads
twice as fast; no founding copies. `inventRecast` in the kernel hands the founding copies over, so each acts at
full strength (planted beside founding copies it acts at about half).

- **The pure genes give the scan's bodies** (`invent-atlas.ts --pure 1`, 12,000 steps, seed 1): spreading wall,
  69 bodies of 15.7 tiles; tight wall, 127 bodies of 7.9 tiles (largest 30); unchanged, 139 of 8.2.
  `pure-spread.png`: unchanged, tight, spreading.
- **Two visibly different body types do exist side by side, for a while.** Small sharp dots on the left, large
  soft bodies on the right, a clear line between them (`halves-seed1-strip.png`: steps 0, 2,500, 5,000, 10,000,
  15,000, 20,000, 30,000; form left, paint right; a video of the first 40,000 steps is kept with the raw
  runs as `runs/invent/halves-s1/takeover.mp4`, not in git).
- **They do not hold.** The tight-wall type takes the arena on both seeds. The spreading type led 25 and 15
  compartments at step 10,000, 6 and 7 at 20,000, 2 and 2 at 30,000, and its last copy was gone before step
  80,000 (seed 1) and 70,000 (seed 2). At the end: 121 and 124 compartments of 8.1 and 7.8 tiles, all tight.
- **A likely reason, not tested:** alone, the tight type splits more often: 565 splits against 121 in 12,000
  steps over the whole arena (which includes filling it from 16 founders), about 2.5 times as many per body
  present at the end (565/127 against 121/69). So it fills any gap first.
- **In contact the size gap is small.** At step 10,000 the compartments led by the spreading type were 9.3 and
  10.5 tiles on average (seeds 1 and 2) against 9.0 and 8.4 for those led by the tight type; alone they are
  15.7 against 7.9. The picture shows the difference more plainly than that count (soft, wide bodies against
  sharp dots). Only seed 1's pictures were looked at; seed 2 is read from its rows.

So a gene can make a visibly different body here, but only one of the two bodies survives contact, and the
winner looks like the founder. Two seen seeds, one pair of settings; no claim beyond that.

Pictures are beside this note. Watch it live: Start = "two body types", Copy errors = "none".

## Bodies that move (second probe, same day; the user said "run the moving-bodies probe")

Best case stated beforehand: bodies crawling, some chasing fuel and some staying put, and the arena no longer
looking the same from minute to minute. Seen seeds 1 and 2, 64 x 64, no frozen plan.

**What was built.** `inventMove` (absent from the defaults): a variant gets three more numbers, a heading
(east, south) and chase (drift up the fuel slope across the 3x3 patch; down it when negative). A tile's drift
is the copy-weighted mean in its patch. Wall is carried by a directed flux; all the copies on a tile (every
variant and the parasite) move one tile on steps whose draw, shared by every tile, falls under the drift, so
the tiles of a body move together. A first version moved a fraction of the copies each step; it behaved the
same way (below). Without `inventMove` nothing changes: the side-by-side run's row at step 10,000 reproduced
exactly.

**A fixed heading does not make crawling bodies; it makes chains, and the parasite runs down them.**
All bodies heading east, no copy errors, seed 1, 12,000 to 16,000 steps (sitters in the same world: 135 to 145
bodies of 8.2 to 8.4 tiles, parasite share 0.03 to 0.10):

| tiles per step | fraction-per-step version | whole-tile version |
|---|---|---|
| 1/512 | alive: 103 to 129 bodies, parasite 0.12 to 0.20 | alive: 74 to 121 bodies, parasite 0.19 to 0.36 |
| 1/256 | not run | no compartment left at step 8,500 |
| 1/128 | no compartment left at step 6,350 | no compartment left at step 9,050 |
| 1/32 | no compartment left at step 4,250 | no compartment left at step 7,500 |

The picture (`heading-east-chains.png`, 1/128, a column every 2,000 steps): by step 2,000 the dots have joined
into rows along the heading, the parasite (pink) spreads along a row, and the rows die. The gene copies of a
lone body do shift east (a test checks their mean column), which a body that only lengthens eastward would
also show. In a full arena the tile a body leaves is refilled by copies
that hop back and are copied there, so the body lengthens instead of leaving. With the parasite switched off
(`mutPar 0`) the chains live: 51 to 56 bodies of 22 to 24 tiles, and the wall-shift readout gives about
1 tile east per 256 steps (2 expected); a weak figure, since rows of like dots barely change under an east
shift. At 1/512, where the world lives, no drift could be read (the wall-shift
readout is noise in a field of like dots). So no speed gave bodies that move, keep their size and survive.

**Chasing fuel gives the first arena that is not the same from minute to minute, on one seed of two.**
All bodies chase = +1/2, 1/128, no copy errors:

- **Seed 1:** colonies of bodies with open ground between them; outbreaks of the parasite clear a colony and
  the survivors regrow elsewhere. 23 to 87 bodies and a parasite share of 0.35 to 0.81 across 40,000 steps
  (`chasers-seed1.png`, a column every 5,000 steps). Whether single bodies crawl was not established; what
  moves to the eye is the colony edge.
- **Seed 2:** the parasite reached 0.99 and no compartment was left at step 4,100.
- **The liveliness is the parasite's, not the chasers'.** Seed 1 again with the parasite switched off
  (`mutPar 0`, 12,000 steps): the chasers fill the arena with 195 bodies of 6.3 tiles by step 2,000 and then
  nothing happens at all: one split and no death in the next 10,000 steps. Chasing packs bodies closer, and
  packed bodies pass the parasite on; the outbreaks are what clears ground.
- **Faster (1/32):** no compartment left at step 4,350. **Fleeing fuel** (chase = -1/2, 1/32): a calm world, 85
  to 90 bodies of 10.5 tiles, parasite 0.02 to 0.10, about a third of the splits and deaths of the sitters.

**It does not hold against sitters, and evolution does not find it.** Seed 1, 1/128:

- **Sitters left, chasers right, no copy errors:** the chasers led 28 of 87 compartments at step 4,000 and none
  at step 8,000. After that 135 to 146 bodies and a parasite share of 0.02 to 0.09: the static arena.
- **From sitters, copy errors on, 60,000 steps:** the three movement numbers stay at zero (means within 0.03);
  the founding variant still leads 104 of 138. Nothing starts moving.
- **From chasers, copy errors on, 60,000 steps:** chase stays at +1/2, but a variant that arose at step 22,075
  with keep -1/8 (wall decays faster) leads 109 of 139 compartments at the end, the parasite share falls from
  about 0.4 to 0.01, and from about step 40,000 the arena is full and calm again (`chasers-evolving-seed1.png`,
  a column every 7,500 steps). One run; that keep -1/8 is the cause was not tested.

**Against the sentence:** bodies crawling, no; some chasing fuel and some staying put, no (planted side by
side the chasers are gone in 8,000 steps); an arena that changes from minute to minute, yes while chasers are
alone on seed 1, and it ends when they meet sitters or when copy errors are on.

Videos are kept with the raw runs, not in git: `runs/invent/chaseL-s1/chasers.mp4`,
`runs/invent/evo-chasers-s1/chasers-evolving.mp4`, `runs/invent/chase-vs-sit-s1/chasers-vs-sitters.mp4`.
On the page: Start = "fuel chasers" (this turns "Bodies move" on), Copy errors = "none".

## Review

One read-only Codex pass (Sol 6.1, High) on the uncommitted probe: two P1 findings, both in the spread effect
at the largest allowed wall diffusion (a signed overflow, and a way past the wall bound), fixed by capping a
tile's own rate at the largest `diffW` the kernel allows; three P2 (readouts joined an old census to reused
slots; the atlas's zero cell had a different founding dose; serial numbers could wrap) and one P3, all fixed.
The fixes were not re-reviewed. The runs above used the default `diffW`, far below the cap, so they are
unaffected. Raw runs: `runs/invent/` (not in git).

Second pass (the side-by-side start: `inventRecast`, the Start choice, `--start`, `--movie`, `--pure`): no P1;
one P2 (a rerun into the same folder would leave an earlier run's frames after the new ones; the runner now
refuses) and four P3 (serial numbers checked before anything changes; an unknown `--start` is refused; the
comment says parasites and other variants stay; the test now checks which half holds which variant), all
fixed, not re-reviewed. The seed 1 row at step 10,000 reproduced exactly after the fixes.

Third pass (bodies that move): no P1. Three P2 (a planted start's middle column moved on odd widths, breaking
the side-by-side start; turning "Bodies move" off with a moving start stopped the page; some `--report` and
`--lag` pairs made the wall-shift readout meaningless) and two P3 (ties in the shift readout read as a move; a
bad `--move` silently ran a still world), all fixed, not re-reviewed. The reviewer compared 200 steps against
the commit before for the bare, first-rung, ladder, linked, GROW and still INVENT worlds: every field matched.
The seed 1 chaser rows to step 6,000 reproduced exactly after the fixes. The wall-shift numbers in this note
were read before the tie fix and are used only where the match was 0.9.

