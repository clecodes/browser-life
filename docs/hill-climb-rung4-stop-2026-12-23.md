# Rung 4 climb: where it stopped

23 December 2026. Stopped by its own rule: five changes in a row reverted, 8 of 12 used. Every number is from seeds 1 to
8, which the climb has already seen. The owner has said of the first film "the film seems interesting..." and that it had
"a LOT going on". No verdict yet on the clearer films. The rules and the score are in
[hill-climb-rung4-2026-12-23.md](hill-climb-rung4-2026-12-23.md).

## What the best world does

Two rules: a cell feeds only on the cell it faces (`ahead`), and a body's outward-facing cells graze less (`openBite`).
Starting from one plain brick, 6 of 8 worlds invent at least one new form that takes hold and spreads from rare. The old
rules did it in 3 of 8. With inheritance of form switched off, it is 0 of 8.

| Seed | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| Inventions in a row, 100,000 steps | 1 | 1 | 2 | 1 | 0 | 1 | 1 | 0 |
| Inventions in a row, 300,000 steps | 1 | 2 | 4 | 1 | 0 | 1 | 1 | 0 |

Seed 2 is the clearest run: bricks, thin hooks, bent bodies, then 13-cell arrowheads, each holding about half the living
cells or more at its height.

It falls short of the goal: "more than once in a run" happens in 2 of 8 worlds. It did best on the seeds it was tuned
on (4 of 4, against 2 of 4 on seeds 5 to 8), and nothing has been tried on fresh seeds.

## What was tried

| Change | Worlds with an invention | Outcome |
|---|---|---|
| 1. `ahead` alone | 0 of 4 (seeds 5 to 8) | reverted |
| 2. `planDup`: plans copy their own parts | 5 of 8 | kept |
| 3. `ahead` + `openBite` | 6 of 8 | kept, best |
| 4. brace | quick runs only: 1 of 20 settings showed any | reverted |
| 5. `planDup` + `ahead` + `openBite` | 2 of 8 | reverted |
| 6. `faceMove`: outward cells steer and push | 0 of 8, worlds die out | reverted |
| 7. `openBiteAll`: lone cells pay too | 4 of 8 | reverted |
| 8. `growFirst`: feed growing tips first | 4 of 8 | reverted |

## What blocked it

**Shape does too little.** A body shares its food at once, averages its steering, and slides without ever turning. So an
outline matters mainly through how much edge it has and which cells can graze. There are few ways to be better, and most
worlds find one and stay there: tripling the run length changed 2 of 8 worlds. Codex and Antigravity each reached this
separately. It fits the results but no experiment has isolated it.

A second, weaker cause: most copy errors change nothing or break the plan, and the easiest fertile escape is a body of
two to four cells.

## Go on, move or drop?

**Go on in Roam, with one more change, if the owner finds seed 2 worth watching.** All three of us say stay. Another world
would bring the same problem, and Soft Roam runs about a third as fast.

- **The change: bodies that turn.** When a body changes its direction of travel it turns to face it, if the tiles it
  needs are free. It then has a front, sides and a tail. Large or lopsided bodies pay by jamming in crowds.
- **If this works completely, you will see** bodies travelling front first, with fronts and tails that differ, and new
  kinds replacing old ones in most worlds.
- **How it probably fails:** crowds stop everything turning, or small round bodies win because they turn freely.
- **What would kill it in one short run:** on seeds 1 to 4, fewer than 3 worlds with an invention, or fewer than 300
  living cells.

Codex would instead charge a body for the faces it pushes forward. That is cheaper to build but likely to favour one
narrow shape.

**Hold the one confirmation run** (seeds 9101 to 9116). Codex would spend it now, Antigravity would not. Both expect
about 10 of 16 worlds with an invention and about 4 with two or more in a row, which is not the goal, and those seeds
can only be used once.

**If the owner finds seed 2 dull, drop the line.** A better score would only bring more of the same.
