# Parts split test: one wall line, two builds

16 December 2026. Exploratory. One run on eight fresh seeds (21 to 28), scored against bars written beforehand
([BARS-3.md](BARS-3.md)). Follows [NOTE-2.md](NOTE-2.md). Three of six bars passed. Nothing here is confirmed on a
second set of seeds.

## The question

In the follow-up, a check made after the run found one wall line split into a sessile build living on drift and a
motor build living on ground food, in two of four worlds. Does that happen from walls alone on seeds nothing has
seen, are the two builds two programs, and do both last once copy errors stop?

## What was run

No rule changed. Sixty five-cell walls (`<PPPP`), drift share 240, `noSweep`, `still = 12`, copy errors off from
step 30,000, 90,000 steps, read every 10,000. Tool: `tools/parts/split.ts`; scoring: `tools/parts/score-split.ts`.
Raw output in the main checkout under `runs/parts-2026-12-16/split/`.

A seed "holds a split" when grown bodies with a motor and without are each 5 or more and 15% or more, the ones
without took 60% or more of their food from drift, and the ones with a motor 60% or more from the ground.

## Result

| # | Question | Forecast | Result | Numbers |
|---|---|---|---|---|
| 1 | Does a split arise from walls alone? | fail | **fail** | 3 of 8 seeds at step 30,000 (21, 22, 25); the bar needed 4 |
| 2 | Does it last without copy errors? | uncertain | **pass** | 3 of those 3 still split at step 90,000 |
| 3 | Is either build still fading? | pass | **pass** | Mean counts, steps 40,000 to 60,000 against 70,000 to 90,000. Seed 21: motor 27.7 then 26.7, sessile 31.3 then 32.3. Seed 22: 11.0 then 13.7, and 14.7 then 13.7. Seed 25: 15.7 then 16.3, and 23.7 then 23.0 |
| 4 | Are they two programs? | pass | **pass** | 3 of 3. Bodies without a motor whose program asks for one: 2 of 34, 0 of 10, 2 of 25 |
| 5 | Does each build return from rare? | fail | **fail** | 1 of 3 (seed 25). The motor program started rare died out in seeds 21 and 22 |
| 6 | Is the other outcome one build on both foods? | pass | **fail** | 3 of the 5 seeds without a split (24, 26, 27); the bar needed 4 |

Five forecasts were definite; four held. Bar 6 was forecast to pass and failed.

**Bar 6 did not say which step it is read at.** The scorer, written before the results, reads it at step 30,000,
the step the bar names for "without a split", and it fails there. Read at step 90,000 it would pass in 5 of 5.
The verdict stays fail.

| Seed | Step 30,000: with a motor / without, of grown | Step 90,000 | Split |
|---|---|---|---|
| 21 | 23 (84% ground) / 47 (90% drift) of 70 | 30 (92% ground) / 34 (88% drift) of 64 | yes, yes |
| 22 | 11 (62% ground) / 15 (90% drift) of 26 | 12 (74% ground) / 10 (96% drift) of 22 | yes, yes |
| 25 | 27 (69% ground) / 15 (95% drift) of 42 | 17 (92% ground) / 25 (94% drift) of 42 | yes, yes |
| 23 | 18 (57% ground) / 7 (51% drift) of 25 | 16 (56% ground) / 4 of 20 | no |
| 24 | 49 (47% ground) / 2 of 51 | 39 (49% ground) / 0 of 39 | no |
| 26 | 29 (62% ground) / 3 of 32 | 15 (56% ground) / 3 of 18 | no |
| 27 | 24 (52% ground) / 3 of 27 | 28 (47% ground) / 4 of 32 | no |
| 28 | 7 (31% ground) / 0 of 7 | 9 (51% ground) / 1 of 10 | no |

### The three split worlds

Each ended with two programs, both descended from one wall founder:

| Seed | With a motor, on ground food | Without, on drift |
|---|---|---|
| 21 | `<)MPPP)P` | `<P.)PP)PP` |
| 22 | `<MP<PPPPP(` | `<PPPPPPPP(P` |
| 25 | `<)PMPPP><P<P>` | `<)PPPP><P<P>` |

In seed 25 the two programs differ by one letter, the `M`.

### Bar 5 in detail

Six of one program among 54 of the other, same seed, copy errors off, bodies carrying each program at step 20,000
(founders that landed on a taken tile are dropped, so starts were 5 or 6 against 52 or 53):

| Seed | Motor program started rare | Wall program started rare |
|---|---|---|
| 21 | motor 0, wall 40 | motor 50, wall 59 |
| 22 | motor 0, wall 30 | motor 0, wall 28 |
| 25 | motor 28, wall 52 | motor 0, wall 44 |

The wall program returned from rare in all three. The motor program returned in one, and in two of the six duels
it died out after starting as the common one. Each cell is one placement of founders, and the checks below show
placement matters, so neither the fail nor seed 25's pass carries much weight.

### Checked after the run (not bars)

- **Fresh starts of the same two programs do not reliably give the same world.** Thirty of each, copy errors off,
  20,000 steps: seed 21 lost the motor program by step 5,000; seed 22 kept both (17 with a motor, 12 without);
  in seed 25 the motor program took nearly everything (38 of 43 grown) and ate both foods, 56% ground.
- **So the motor program's diet depends on company.** In seed 25 it took 92% of its food from the ground beside
  walls and 56% when nearly alone. The diets are set by build, movement and who else is there, not by build alone.
- **All five worlds without a split ended as one program with a motor eating both foods** (47% to 56% ground at
  step 90,000). At step 30,000 seed 23 had only 72% of grown bodies with a motor, and seed 28 (7 grown bodies)
  took 31% of its food from the ground.
- **The same pair, started nine motor bodies to one wall on seed 21, lost the motor program by step 5,000.** The
  bar 5 duel on that seed, from 53 to 5 with founders dealt in a shuffled order, kept it at 50. So the outcome of
  a start depends on where the founders land.

## How to read it

1. **The split is real for these seeds and is not an artefact of the earlier check.** From walls alone, with bars
   written first, 3 of 8 worlds ended with two programs from one founder, one sitting on drift and one moving on
   ground food. With the follow-up's two that makes 5 of 12 worlds, though the first two were found after the run.
2. **Once there, it holds.** Sixty thousand steps without copy errors, neither build fading, in 3 of 3. The
   forecast was uncertain here, because the one tuning world that split lost its motor build.
3. **It is the less common outcome.** Five of eight worlds became one slow body with a motor that eats both foods.
   Bar 1 failed as forecast.
4. **It is not two kinds that each hold their own.** The wall returns from rare; the motor build mostly does not,
   and a fresh start of the same pair went three different ways in three seeds. What lasts is a particular
   arrangement that grew up in place, or the starts are simply decided by chance in worlds this small. These
   runs do not separate the two.
5. **Against the map's goal** (several ways of living that hold under a heredity with reach): two ways of living
   in one world from one founder, lasting, in under half the worlds, and not robust to being restarted. A hint
   that is now pre-stated and repeatable, not a result.

## Limits

- One run per seed; no second set of fresh seeds.
- Small worlds: 22 to 64 grown bodies at the end in the split seeds, so the 15% line is 3 to 10 bodies.
- The split depends on the two designed rules and on nearly all food drifting. Neither was varied here.
- Known limits of the rules, listed in [BARS-3.md](BARS-3.md) before the run, stand: a body eats a packet it grows
  or is born onto (3.5% to 4.8% of drift eaten), a body can sip and move in one step after sitting, older bodies
  act first, food is counted over a whole life.
- Bar 5 took its programs from the end of each world, as written. Other programs from the same builds might fare
  differently from rare.
- The motor build's ground food may come largely from dead bodies. Food from the dead and from patches is counted
  alike, so this is still not measured.
- Grip-living: still never seen.

## Corrections after a second code review and the next round (16 December, after this note was written)

No verdict above changes. See [NOTE-4.md](NOTE-4.md) for the round that followed.

- **"Two foods" should read "drift, and the dead".** A tally made afterwards shows 95% to 96% of ground food in
  the split worlds is dead bodies, not patches. The motor build is a scavenger, about half on dead walls.
- **Bar 5 measured a founding bottleneck.** Six walls marked among 54 identical walls also die out from a
  scattered start, in 21 of 24 tries. Reading 4 above ("not two kinds that each hold their own") is contradicted on
  these seen worlds, where each build came back when thinned in place; fresh seeds are owed.
- **"Once there, it holds" is true at the readouts.** The reviewer replayed every step and found the split
  definition briefly unmet just after step 30,000 in seeds 22 and 25 (motor bodies at 54% ground; sessile at 57%
  drift). I have not repeated that replay. Bars 2 and 3 are scored at the readouts and stand.
- **Starts were 58 or 59 walls, not 60,** and the bar 5 duels 5 or 6 among 52 or 53: a founder dealt onto a taken
  tile is dropped.
- **Bar 5 was applied by hand;** the scorer only lists the programs to duel. The scorer now refuses missing or
  repeated rows. It picks each build's commonest program from the 8 commonest programs overall, which could
  miss one in a world with many programs; the three split worlds each held two.
- **With 22 grown bodies the working threshold is 5 bodies,** the stated minimum, not 15%.
- **"Slow" was never measured** for the one-build worlds; they are one program with a motor eating both foods.
- **A motor cell laid onto a drift packet knocks it to the ground;** only a plain cell eats it.
- **On the watch page** two founder lines are still alive at step 20,000 in seed 21; one is left by 30,000. The
  page text now says so.

## What would be worth trying next

- **Repeat the from-rare duels over several placements of the same founders.** That needs a placement number
  apart from the seed, and it says whether the restart results are chance.
- **Why a restart fails, if it is not chance.** Start the seed 21 pair from a saved copy of the evolved world with the bodies shuffled
  in place, then with ages reset, then with ground food cleared. Whichever breaks the pair says what it rests on.
- **Count food from the dead apart from food from patches.** One more intake channel, read only by the readouts.
- **A sharper trade between moving and sipping**, so the body that does both is worse at each. That changes the
  kernel and needs its own tuning seeds and fresh seeds.
- **A second set of fresh seeds** for bars 2 to 4, which passed.

## Reproduce

```bash
export PATH=$HOME/.nvm/versions/node/v24.2.0/bin:$PATH NODE_NO_WARNINGS=1
node tools/parts/split.ts seed=21 json=split.jsonl      # one world; seeds 21 to 28 make the run
node tools/parts/score-split.ts split.jsonl
node tools/parts/duel.ts seed=21 "a=<)MPPP)P" "b=<P.)PP)PP" na=6 nb=54 steps=20000 every=5000 drift=240 nosweep still=12
pnpm dev   # open /parts/ and press "Walls alone, seed 21"
```
