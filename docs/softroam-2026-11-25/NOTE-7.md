# Soft Roam: body shape that costs (22 Dec 2026)

Label: **Explored, seen seeds 1 to 4**. Only an agent has watched it.

**No.** The physics works: a planted file of eight swims 2.4 times as fast end on as sideways. The world does not use it. From one medium
founder plan (120 founder cells), slender and squat kinds did not appear, build did not go with speed, and shapes spread about as much with the drag off.

Hoped for: "slender bodies that dart from patch to patch and squat bodies that stay put, both descended from the same founder".

## The rule

Optional kernel key `hull`, absent from every older start. In each substep a cell loses a share of the part of its velocity that points into open
water. Each touching mate it moves toward takes out the part of the motion toward that mate. Real positions are used, never the plan lattice.

**Bodies do not turn with their heading.** Every cell pushes the same way and springs act along the line between cells, so a body swims at any angle
to its length. The drag does not turn a straight file into the flow either. It does turn a file with a cross at its head, which ends within about
15 degrees. A simpler rule (any mate within 45 degrees ahead shelters fully) tips files toward broadside, and was refused.

Planted, `hull` 0.5, tiles a step (`hull-tow.ts`). With the key off every shape goes 0.058.

| 8 cells | End on | At 25° | At 45° | Sideways |
|---|---|---|---|---|
| File | 0.047 | 0.043 | 0.035 | 0.020 |
| 2 by 4 | 0.038 | 0.036 | 0.033 | 0.029 |

**With headings that wander, a file gains nothing on average:** file 0.034, 2 by 4 0.033, 3 by 3 0.034. This is the likely reason for the "no",
though no run isolates it. It fits the evolved bodies: with drag on, those of build 1.8 or more point their length no closer to their heading than
chance gives (middle cosine 0.67 / 0.67 / 0.74 / 0.79 on seeds 1 to 4; chance is 0.71).

## The world

One founder plan, 4 long by 3 wide, plan errors on, 24,000 steps, 128 tiles. The page's side leak was too weak to matter (0.012 matter a step
between a file and a block, against a bite of 4), so this start leaks ten times more in every arm. It also uses `heal`, `releaseMin` 6 and a faster
economy: without them too few bodies reached 6 cells, or too few generations passed. `slow` is drag off with half the push.

Bodies of 6 or more cells, five looks from step 7,800 to 23,800. Build is length over width (founder 1.33, a file of n is n).

| Arm, seeds 1 / 2 / 3 / 4 | Middle build | Spread (p90 − p10) | Slender, 3 or more (%) | Build with speed (rank r) | Middle speed |
|---|---|---|---|---|---|
| drag on | 1.42 / 1.44 / 1.52 / 1.40 | 0.81 / 0.82 / 1.00 / 0.72 | 0.6 / 0.6 / 1.2 / 0.4 | 0.00 / −0.02 / −0.07 / 0.07 | 0.052 / 0.046 / 0.038 / 0.055 |
| drag off | 1.38 / 1.42 / 1.42 / 1.38 | 0.75 / 0.85 / 0.81 / 0.72 | 0.3 / 0.4 / 0 / 0 | −0.06 / 0.02 / −0.01 / −0.01 | 0.040 / 0.032 / 0.034 / 0.025 |
| slow | 1.44 / 1.47 / 1.36 / 1.54 | 0.93 / 0.89 / 0.74 / 0.77 | 0.4 / 0.7 / 0.2 / 0.2 | 0.00 / −0.09 / −0.07 / −0.07 | 0.023 / 0.025 / 0.047 / 0.025 |

Slender bodies were 15 of 2,094 with drag on and 4 of 2,394 with it off. That is a few stray bodies, not a kind. They were quicker than squat ones on
seed 1 (0.067 against 0.051) and slower on seeds 2, 3 and 4.
Most shared a founder with squat bodies, as descent from few founders makes likely. Middle speed was higher with drag on; why was not looked into.

**Planted contest** (`hull-pair.ts`: two plans put in by hand, no copy errors; a test, not a result). Share of cells at step 8,000, seeds 1 / 2 / 3 / 4:

| Slender against a 2 by 4 block | Drag on | Drag off |
|---|---|---|
| File | 0 / 6 / 3 / 5% | 11 / 4 / 1 / 3% |
| File with a cross at its head | 3 / 18 / 21 / 7% | 12 / 11 / 13 / 5% |
| File, low leak, less turning | 29 / 24 / 16 / 18% | 27 / 24 / 29 / 32% |

The block led in every one of the 24 contests.

## Not seen

- Two kinds, in any arm. Darting by build. A slender plan that lasted: no plan had a slender body at two looks, in any arm.
- A body steering its length into its path: no plan with a head cross was looked for among the evolved bodies.
- Unseen seeds, other drag strengths in the final arms, or anything past 24,000 steps.

## Watch it

`pnpm dev`, then `http://localhost:5173/softroam/#start=hull`. The start shows in development only. The dial is "Water pushed aside".

```
deno run -A --no-lock experiments/softroam/hull-tow.ts
deno run -A --no-lock experiments/softroam/hull.ts --seed 1 --steps 24000 --every 4000          # drag off: --opt '{"hull":0}'; slow: also --ov '{"thrustMax":240}'
deno run -A --no-lock experiments/softroam/hull-pair.ts --seeds 1,2,3,4 --a file --b block       # head cross: --a hammer; low leak: --turn -512 --ov '{"leakSide":0.004}'
```

The tables leave out the first look, at step 3,800. Contests run on 96 tiles.
