# Parts follow-up: room for bodies that sit still

16 December 2026. Exploratory. One run on four fresh seeds (5 to 8), scored against bars written beforehand
([BARS-2.md](BARS-2.md)). Follows [NOTE.md](NOTE.md). Nothing here is confirmed on a second set of seeds.

## The question

In the first run every world ended with one motor-pulled way of living, and no body that sits still ever arose.
Can a sessile build and a moving build share a world, and does evolution keep them apart?

## Why walls lost (tuning seeds 11 to 13, not evidence)

Two fixed programs, births on, copy errors off: a five-cell wall across the current (`<PPPP`) and the same wall
with a motor (`<MPPPP`). Tool: `tools/parts/duel.ts`.

- The wall alone holds about 40 bodies.
- Against the mover the wall is gone by step 5,000 at every food mix, including drift-only. The likely reason,
  read from the rules and not measured: the mover is itself a wall, so it sips drift as the sitter does, and it
  also reaches ground food and dead bodies.
- Stopping bodies from eating drift they move onto does not save the wall. Requiring stillness to sip does not
  either. Both together do, when nearly all food drifts (240 or 256 parts in 256). At 224 the wall is lost again.

## What changed

Two optional rules, absent from the defaults, so the first run replays byte for byte (checked on seed 1):

- `noSweep`: drift on a tile a body moves onto is washed back to the reservoir.
- `still = 12`: a body sips drift only when it has not moved for 12 steps.

No part is given a diet; any body that stops can sip. Feeding now depends on shape and on movement.

## The fresh-seed run

Seeds 5 to 8, drift share 240. Raw output in the main checkout under `runs/parts-2026-12-16/followup/`.
"Sessile" is a grown body with no motor, "motor" one with at least one.

| # | Question | Forecast | Result | Numbers |
|---|---|---|---|---|
| 1 | Do the two builds last together while programs can change? | uncertain | **fail** | Sessile share of grown bodies at step 50,000: 63%, 3%, 69%, 3%. Two of four seeds hold both; the bar needed three |
| 2 | Is that due to the new rules? | pass | **pass** | Without the rules, sessile bodies at step 50,000: 0, 0, 0, 0 |
| 3 | Does the wall come back from rare? | pass | **pass** | From 6 of 60: 43, 67, 80, 80 walls at step 20,000. Without the rules: 0 in all four |
| 4 | Does the mover come back from rare? | fail | **fail** | From 6 of 60: 0, 0, 0, 60 movers at step 20,000 |
| 5 | Does a sessile build arise by itself? | fail | **fail** | From `M` alone every world was empty before step 10,000 |
| 6 | Do the two builds live on different food? | fail | **fail** | Passed in the two seeds that hold both builds (seed 5: motor bodies 94% ground, sessile 89% drift; seed 7: 94% and 95%); the bar needed three |

Two of six passed. The five definite forecasts held; bar 1, forecast uncertain, failed.

Bar 5 failed by extinction, so whether a sessile build can arise from `M` under these rules is untested, not
answered no.

### Where the bodies came from (checked after the run, not a bar)

A replay of the mixed arm that tracks descent (`tools/parts/descent.ts`) shows the same thing in all four seeds:
**the seeded mover line died out** (by step 10,000, 12,500, 22,500 and 5,000), and every body alive at step 30,000
descends from one wall founder. So every motor body at the end arose from a sessile ancestor by copy errors.

Two more runs on the tuning seeds (not evidence) say why the seeded mover fails: the mover alone under these rules
dies out from 60 and from 6, in three of three seeds each. It cannot feed itself here. Among walls it lives on what
they leave: bodies that die become ground food.

### What the worlds held

- **Seeds 5 and 7: one wall line split into two builds on two foods.** Sessile walls of 7 to 13 cells living
  almost wholly on drift, beside motor bodies living almost wholly on ground food, both descended from the same
  wall founder. Both builds were there at step 30,000 and at 50,000, but the motor bodies fell once copy errors
  stopped: 19 to 14 in seed 5, 9 to 5 in seed 7. In seed 7 the motor body is a long bar lying along the current
  (`<M(<PPPPPPPPPP`), a different outline from the wall. These are small worlds: 38 and 16 grown bodies.
- **Seeds 6 and 8: the wall line became one build on both foods.** A wall with a motor laid first and facing
  down-current (`M)<P.PPPPP`, `)M<PPPPPPPP`). It eats about half ground and half drift and holds 97% of grown
  bodies. Read from the rules, not measured: the motor has to drag the whole width of the wall, so the body moves
  rarely, sits still long enough to sip, and creeps onto ground food between times.
- **Without the rules:** every seed ends with motor-pulled columns eating both foods, as in the first run.
- **Rare wall:** walls recover in every seed. In seed 5 the movers collapsed first (54 to 6 by step 500, none by
  1,000) while walls rose to 103 on what they left, then settled near 40.
- **Rare mover:** six movers among 54 walls died out in three of four seeds.
- **`M` alone:** dies out. A two-cell mover cannot sip under the new rules and too little food falls on the ground.

### How to read it

1. **The rules make room for a sessile build.** With them walls return from rare in four of four seeds; without
   them walls never survive. That part is solid for these seeds.
2. **The hand-drawn mover is not a second kind; it is a dependant.** It cannot live alone under these rules and
   does not come back from rare, so bar 4 measured a build that only survives on the walls' dead, and this is not
   mutual invasion.
3. **Evolution found the middle in half the worlds.** A slow, wide body that sits most of the time and creeps now
   and then takes both foods. The stillness rule made moving and sipping a trade, but not a sharp enough one to
   keep a generalist out.
4. **In two of four seeds one lineage split in two.** A sessile wall line gave rise to a motor branch, and the two
   builds then lived on different food, set by build and movement and not by a declared diet. This is the first
   time in this probe that a world held two ways of living at the end, and both came from one founder. Against it:
   the motor branch shrank after copy errors stopped (14 and 5 bodies at the end), the worlds are small, the
   descent check was made after the run, and no bar asked for it. A first look, not a finding.
5. **Outline heredity was poor here.** Daughters with an exact copy matched the mother's outline in only 34% to
   48% of cases in the mixed arm. Bodies are bigger (7 to 9 cells) and many are counted before or without
   finishing their growth. The stricter measure asked for in the first note is still owed.

## Limits

- One run per cell on four seeds; no second set.
- Small populations (78 to 119 bodies, 16 to 39 grown) in the mixed arm, so shares move in steps of a few percent
  per body.
- A motor build arising from a sessile line was seen in four of four seeds, but only by a check made after the
  run. A sessile build arising from a mover was not tested: the `M` worlds died out.
- The motor branch in seeds 5 and 7 may depend on the walls' dead as the hand-drawn mover does; not tested.
- One drift share only. Tuning says the wall is lost at 224.
- "Motor" against "sessile" is a structural label. The seeds 6 and 8 body has a motor and behaves mostly like a
  sitter; the label does not see that.
- The two rules were chosen after seeing why walls lost on the tuning seeds. They are designed room, not found room.
- Grip-living: still never seen.

## Corrections after a code review (16 December, after this note was written)

A read-only review by Codex checked the code against this note. No verdict above changes. These statements do:

- **"A two-cell mover cannot sip" is too strong.** A body that has sat for 12 steps can sip and move in the same
  step. A body that grows a cell onto a drift packet, or is born onto one, eats the whole packet. Measured on seeds
  5, 7 and 13: 3.5% to 4.8% of all drift eaten went that way.
- **"It lives on what the walls leave" is not shown.** Food from a dead body and food from a ground patch are
  counted alike, and walls also change where a mover gets stopped. The runs show the hand-drawn mover dying alone
  and lasting longer among walls, not why.
- **The rare arms started with slightly fewer founders than stated.** A founder dealt onto a taken tile is dropped:
  the six rare bodies faced 53 of the other kind in seeds 5 to 7 and 52 in seed 8. The counts at step 20,000 are
  bodies carrying the program, grown or not. `tools/parts/duel.ts` now prints the counts that started.
- **The outline-heredity figures (34% to 48%) used a loose "exact copy" label.** It was set when a copy error was
  tried, so a daughter whose error redrew the same letter was counted as changed. Daughters that die before
  finishing are not in the tally at all, so that was not the reason for the low figure. The label now compares
  bytes; the figures above were not recomputed.
- **Build is read at the moment of the readout, food over the whole life.** In seed 5 one of the 24 bodies without
  a motor carried the motor program. In the `M`-alone worlds some bodies shed their motor before dying out.
- **Bodies act in order of age,** so an older body gets a contested tile or packet first. Not a bias toward either
  build as such, but it favours whoever is established.

## What would be worth trying next

- A pre-stated test of the split: wall founders only, the same rules, new seeds, with the bar "a motor branch and
  a sessile branch each 15% or more of grown bodies, on different food", and a longer stretch without copy errors
  to see whether the motor branch holds or fades.
- A sharper trade between moving and sipping (for example, a motor that costs upkeep in proportion to the body it
  has to drag), then the same six bars on new seeds.
- A founder pair that starts farther apart in build, to see whether the generalist still appears.
- The outline measure that waits for growth to finish.

## Reproduce

```bash
export PATH=$HOME/.nvm/versions/node/v24.2.0/bin:$PATH NODE_NO_WARNINGS=1
node tools/parts/duel.ts seed=5 steps=20000 every=5000 drift=240 nosweep still=12 na=6 nb=54
node tools/parts/duel.ts seed=5 steps=20000 every=5000 drift=240 na=6 nb=54
node tools/parts/run.ts seed=5 steps=50000 every=10000 freeze=30000 "founder=<PPPP,<MPPPP" drift=240 nosweep still=12 split
pnpm dev   # open /parts/ and press "Wall and mover"
```
