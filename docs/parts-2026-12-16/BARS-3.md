# Parts split test: does one wall line split into two builds, and do both last? Bars, written before the fresh-seed run

16 December 2026. Follows [NOTE-2.md](NOTE-2.md), where a check made after the run found one wall line split into a
sessile build on drift and a motor build on ground food in seeds 5 and 7. No bar had asked for it.

**No rule changed.** The kernel is as in the follow-up: drift share 240, `noSweep`, `still = 12`. New here are a
readout (`buildSplit` in `apps/lab/src/parts/measure.ts`) and a runner (`tools/parts/split.ts`).

## What was looked at first (none of it evidence)

**Seen seeds 5 and 7**, the mixed arm replayed to step 90,000, copy errors off from 30,000:

- Both builds held for the whole 60,000 steps without copy errors. Seed 5: 14 to 24 motor bodies beside 17 to 25
  sessile ones. Seed 7: 5 to 9 beside 6 to 11.
- They are two programs, not one program seen at two stages: `<MP.P<MPP` beside `<PPPPPP.<` in seed 5,
  `<M(<PPPPPPPPPP` beside `<PPPPPPPPPPPP.` in seed 7.
- The evolved motor program lives alone (about 50 bodies at step 20,000 in both seeds), unlike the hand-drawn mover.
- From 6 among 54 walls the motor program died out in both seeds. From 6 among 54 motor bodies the wall returned
  in both; in seed 7 it then drove the motor program out. So neither seed shows each build returning from rare.

**Tuning seeds 11 to 13**, 60 wall founders, the run below:

- Seeds 11 and 12: one build, a wall with a motor laid first, eating about half of each food.
- Seed 13: a split at step 30,000 that held to 60,000, then the motor build died out and the world shrank to 28 bodies.

## The run

Once, on seeds 21 to 28, which nothing has seen.

| Arm | Founders | Rules | Copy errors | Steps |
|---|---|---|---|---|
| split | 60 walls (`<PPPP`) | on | on, off from 30,000 | 90,000, read every 10,000 |
| from rare | see bar 5 | on | off | 20,000 |

**A seed "holds a split" at a step** when, among grown bodies alive then, all of these are true:

- bodies with a motor cell and bodies without are each 5 or more, and each 15% or more;
- bodies without a motor took 60% or more of their food from drift;
- bodies with a motor took 60% or more from the ground.

| # | Question | Passes when |
|---|---|---|
| 1 | Does a split arise from walls alone? | 4 or more of 8 seeds hold a split at step 30,000 |
| 2 | Does it last without copy errors? | Of the seeds that hold a split at step 30,000, three quarters or more still hold it at step 90,000 |
| 3 | Is either build still fading? | In every seed that holds a split at step 90,000, each build's mean count over steps 70,000 to 90,000 is two thirds or more of its mean over 40,000 to 60,000 |
| 4 | Are they two programs, not one program seen twice? | In every seed that holds a split at step 90,000: the commonest program among motor bodies asks for a motor, the commonest among the others does not, and under 10% of grown bodies without a motor carry a program that asks for one |
| 5 | Does each build return from rare? | For each seed that holds a split at step 90,000, take the commonest program of each build there and start the same seed with 6 of one among 54 of the other, both ways. Passes when the rare program has 15 or more bodies at step 20,000 both ways, in half or more of those seeds |
| 6 | Is the other outcome one build on both foods? | Of the seeds that do not hold a split at step 30,000, in three quarters or more: 80% or more of grown bodies have a motor, and those took between 35% and 65% of their food from the ground |

Bars 2 to 5 need at least 2 qualifying seeds, and bar 6 at least 2 seeds without a split. With fewer, the bar is
recorded as untested.

**Forecast, written first.**

1. Fails. One of three tuning seeds split; I expect 2 or 3 of 8.
2. Uncertain. It lasted in both seen seeds and was lost in the one tuning seed.
3. Passes where it applies.
4. Passes.
5. Fails. The motor program did not return from rare in either seen seed.
6. Passes.

**Known limits of the rules, from a code review made before the run** (the rules are left as they are, so this run
matches the follow-up):

- A body that grows a cell onto a drift packet, or is born onto one, eats the whole packet even with both rules
  on. Measured on seeds 5, 7 and 13: 3.5% to 4.8% of all drift eaten.
- A body that has sat for 12 steps can sip and move in the same step.
- Bodies act in order of age, so an older body gets a contested tile or packet first.
- Food eaten is counted over a body's whole life, and "has a motor" is read at the moment of the readout.

**Not tested:** other drift shares, a world without the two rules (the follow-up's control already ended with no
sessile bodies in four of four seeds), and any second set of fresh seeds for whatever passes.
