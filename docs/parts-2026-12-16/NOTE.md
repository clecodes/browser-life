# Parts: bodies built from heritable parts

16 December 2026. A first look, exploratory. One run on four fresh seeds, scored against bars written beforehand
([BARS.md](BARS.md)). Nothing here is confirmed on a second set of seeds.

## The question

Every world so far that kept several ways of living gave each kind its diet by rule. This probe asks whether a
body's shape alone can decide what it lives on, when the shape is grown from a program that daughters inherit and
that can get longer.

## The world

A 64 by 64 lattice, closed in matter, integer arithmetic, hash-keyed randomness. Code:
`apps/lab/src/parts/kernel.ts`.

- **Body.** A set of bonded cells that moves as one piece. A new body is one cell with a store of matter.
- **Program.** A string of eight instructions: lay a plain cell (`P`), a motor (`M`), a motor that fires only toward
  stronger ground scent (`N`), turn (`>` `<`), remember a place and return to it (`(` `)`), nothing (`.`). The body
  runs it once to grow. When the program is done and the store is full, it buds a one-cell daughter with a copy.
- **Copy errors.** With chance 26 in 256 a daughter's copy changes one instruction, gains one, loses one, or
  repeats a stretch. Programs run from 1 to 48 instructions.
- **Two kinds of food.** Ground food appears in patches and stays. Drift food enters at the left edge and travels
  right; a packet that meets a cell stops for one step, then slides around.
- **Feeding, the same rule for every cell.** A cell bites the ground food on its own tile. A cell sips from a
  drift packet stopped against it. A body takes matter from a foreign cell it holds on three or more sides.
- **Costs.** Each cell pays upkeep, more for each exposed side. A motor pays more. A body that cannot pay sheds
  its newest cell, which becomes ground food. Bodies wear out after about 3,000 steps.
- **Moving.** Motors pull the whole body. Speed falls with the body's width in the direction of travel.

No instruction names a diet. A wide wall across the current meets more drift; a narrow body with a motor covers
more ground; a notch can hold another body.

## Kill test first

Before any evolution, six hand-drawn six-cell shapes were placed together (`tools/parts/assay.ts`, four seeds,
3,000 steps, shuffled positions).

- Ground food only: the wide mover kept 15 of 24 bodies alive, every other shape 0.
- Drift food only: the wall kept 21 of 24 and the cup 15 of 24; movers died; the block kept 1 of 24.

So the ranking of shapes reverses with the food. The rules pass the kill test: shape can decide the living.

## Tuning

Settings were tuned on seeds 11 to 13 and then frozen. What the tuning runs showed, not evidence:

- One-cell and plain-only founders died out. The founder `M` (one plain cell, one motor) persisted.
- At half drift, lineages gained cells and lived on ground food. At seven-eighths drift they became columns across
  the current with a motor.
- Walls and cups seeded alone in drift-only food held a small population; mixed with movers they vanished.
- No pocket and no grip-living was ever seen.

## The fresh-seed run

Seeds 1 to 4, sixty `M` founders, 50,000 steps, copy errors off from step 30,000, readout at step 50,000. Four
arms: half drift, ground-heavy, drift-heavy, and half drift with every daughter's program shuffled. Raw output is in
the main checkout under `runs/parts-2026-12-16/`.

| # | Question | Forecast | Result | Numbers |
|---|---|---|---|---|
| 1 | Do lineages gain parts? | pass | **fail** | Cells per grown body 3.63, 2.80, 6.38, 1.98; the bar needed 3 or more in 3 of 4 seeds, 2 reached it |
| 2 | Does a daughter grow like her mother? | pass | **fail** | Exact-copy daughters matched in 77%, 90%, 90%, 98%; the bar needed 85% in every seed |
| 3 | Does the order of the parts matter? | uncertain | **pass** | Shuffled arm 1.95, 1.95, 1.97, 1.93 cells against 3.63, 2.80, 6.38, 1.98; seed 4 passes by 0.05 |
| 4 | Does the food decide the shape? | pass | **pass** | Width across the current, drift-heavy against ground-heavy: 4.65 / 2.76, 3.18 / 1.00, 5.36 / 1.98, 5.68 / 3.71 |
| 5 | Do two ways of living last side by side? | fail | **fail** | At half drift, bodies living on drift: 0, 1, 0, 0 |
| 6 | Does anything live by gripping? | fail | **fail** | Zero in all sixteen runs |

Two of six passed. Two of my forecasts were wrong, both in the direction of expecting too much.

### What the worlds held at step 50,000

- **Drift-heavy.** In all four seeds the commonest body is a straight column across the current with one motor,
  four to seven cells long (`<MPPPP`, `<MP(PPP`, `<MPPPPP`); seed 2 is a column with a foot. Bodies of the same
  outline are classified ground, drift or mixed depending on where they happened to feed. That is one way of living
  with a mixed diet.
- **Ground-heavy.** Seeds 1 and 4 hold a short column across the current (two and three cells) with the motor
  beside it, seed 2 a four-cell bar lying along the current, and seed 3 went back to the two-cell founder shape,
  turned across.
- **Half drift.** Four different endings: a three-cell hook, a five-cell bar towed by a motor (6.4 cells per body),
  small L shapes, and in seed 4 the unchanged founder shape. All live on ground food.
- **Shuffled.** Every seed stays at two cells with programs of two or three instructions.

### How to read it

1. **Shape follows food, as a matter of degree.** Where most food drifts, the founder became longer columns across
   the current with the motor in line; where little does, shorter bodies with the motor to one side. The bar set
   beforehand (wider across) passed in four of four seeds. Two things weaken it. Drift-heavy bodies are also
   bigger (4.65 to 5.68 cells against 1.98 to 4.69), so width alone partly measures size. And turning across the
   current is favoured nearly everywhere: the shuffled arm, which shows no selection on shape, sits near 1.1 for
   width over length, while most unshuffled worlds are above it whatever the food. Dividing out size, width over
   length is still higher in the drift-heavy arm in every pairing (4.65 / 1.40, 1.28 / 0.27, 5.36 / 1.98,
   5.68 / 1.87), but that ratio was computed after the run and is not a pre-stated bar.
2. **Order carries the gain.** With the same instructions in shuffled order nothing grows past two cells. Growth
   depends on the program being inherited in order. Seed 4 contributes almost nothing to this, since its unshuffled
   world did not grow either.
3. **Gaining parts is not reliable.** Two of four half-drift worlds stayed near the founder's size, and one
   ground-heavy world returned to it. The two-cell body is a strong resting point.
4. **Heredity of outline is weaker than the tuning runs suggested.** One seed at 77%. A daughter with an exact copy
   grows a different outline when she is blocked or sheds a cell before she finishes; that is counted as a miss.
   The measure does not separate a wrong outline from an unfinished one.
5. **One way of living per world.** No world kept ground-livers and drift-livers side by side, and nothing ever
   gripped. Feeding by shape did not by itself make the world hold several kinds. No lineage that sits still arose in any of
   the sixteen runs: at step 50,000 nearly every grown body carries a motor (for example 101 of 101, 67 of 74,
   90 of 90 and 87 of 88 in the drift-heavy arm). The tuning runs, which are not evidence, had shown hand-seeded
   walls vanishing when mixed with movers; this run never put that to the test because no wall appeared.

### Against the map

Programs can lengthen here and did in some worlds (two of four at half drift reached three cells or more), with
outline heredity between 77% and 98%; both of those bars failed, so this is not yet a step out on heredity reach.
The way of living is tied to geometry with no declared diet. The ways-of-living dial did not move: each world
still ends with one.

## Limits

- Correction, added after a code review on 16 December: the "exact copy" label behind bar 2 was set when a copy
  error was tried, so a daughter whose error redrew the same letter was counted as changed. The label now compares
  bytes. The verdict stays as recorded and the figures were not recomputed.

- One run per cell on four seeds; no second set of seeds.
- Body is declared (a record of bonded cells), not inferred.
- No return-from-rarity test, no test of whether the motor column invades a compact-shape world or the reverse.
- The outline-heredity measure counts unfinished growth as a mismatch.
- The living classifier cannot tell two livings from one noisy diet. In the drift-heavy arm a single outline is
  classified ground, drift and mixed at over 10% each in all four seeds, so bar 5's rule would pass by the letter
  there with one way of living. Bar 5 was set on the half-drift arm, where it fails outright.
- The grip channel was never exercised in evolution; only the unit test and the kill test show it works.
- The sixteen runs differ in what they hold after copy errors stop; the last 20,000 steps show persistence without
  new variation, not stability under mutation.

## What would be worth trying next

- A founder that already sits still (a wall) together with movers, with drift food that movers cannot take in
  passing. The kill test says walls can live; evolution never left them room.
- Two food kinds separated in space (drift lanes and ground fields) so one outline cannot serve both.
- A stricter outline measure that waits for growth to finish.

## Reproduce

```bash
export PATH=$HOME/.nvm/versions/node/v24.2.0/bin:$PATH
pnpm vitest run apps/lab/test/parts.test.ts
node tools/parts/assay.ts 4 3000
node tools/parts/run.ts seed=1 steps=50000 every=10000 founder=M freeze=30000 drift=128
node tools/parts/run.ts seed=1 steps=50000 every=10000 founder=M freeze=30000 drift=128 scramble
pnpm dev   # then open /parts/
```
