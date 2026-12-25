# Climb 3: bodies whose cells do different work

The owner watched climb 2's dish on 25 December 2026: "yes interesting! climb to level 6 next continuing to be highly ambitious and in tune".
Climb 2 is [CLIMB-2.md](CLIMB-2.md); its score stands at commit `b3c65811`.

**If this works completely, you will see** a dish that starts as identical single cells and ends with bodies that have a make-up: some of their cells green
and some rose (or another two jobs), in the same arrangement in mother and daughter bodies, with cells inside them still.

## Why level 6 was empty

A new body grows from one cell, and every daughter gets that cell's split of work with a copy error. So all cells of a body are alike but for errors, and what an
error makes is lost when the body lets a daughter go. No genome could say "this cell does that". Nor did the cells of a body have much to give each other:
only a slow flow of store along the bonds.

## Mechanisms to try, in this order

1. `roles` (heredity): a cell carries two splits, both inherited, both open to copy errors, and works by one of them. Which one is a bit of the inherited
   growth plan's entry that made it. Founders have two equal splits and no bit set, so nothing about them differs.
2. More to trade along bonds (payoff): faster flow; and `bodyWaste`, by which the upkeep paid in one body can be recovered by any cell in it, as it already can within one
   outer cell. Both are cut by the arm `armNoFlow`, so that level 6's arm goes on meaning "nothing crosses a bond".

No rule reads whether cells differ, or whether a cell holds or is held.

## How it is read, written before any run

Climb 2's scorer, unchanged. Level 6 is `kinds` at 5% or more of outer cells on the lowest of seeds 1 to 4 and under 5% in `flow0`, with levels 1 to 5 held as well;
a value is the mean over the last 10,000 of 240,000 steps. Two guards beside it:

- **An empty arm says nothing.** Where `flow0` has under 5% in the bodies level 5 counts (`bodies`: four or more cells, two of them compound, one with two kinds inside), a low `kinds` there is not evidence. That seed then counts as "says nothing", not as a pass.
- **Mosaic or make-up?** Copy errors alone make mixed bodies. With job and plan errors switched off at step 240,000, `kinds` must still be there 30,000 steps later.

Screens use `--ov`; climb 2's settings stay as they are until one is kept. Seeds 1 to 4 only, 5 to 12 for looking, 13 and on untouched. Stop after three
mechanisms rejected in a row, or a day.

## Result 1, 25 December 2026: bodies that divide the work, without cells inside them

With both rules (`MIXED_WORLD` in `apps/lab/src/softroam/inner.ts`), **level 6 was not reached: climb 2's scorer reads 0 on all four seeds**, because compound cells are gone (at most 4
outer cells hold an inherited guest at the end). What came in their place was not in the score. From identical single cells, by step 240,000, most cells live in
bodies made of two kinds of cell, usually a core that recovers waste with light catchers at the tips.

Read by `experiments/softroam/body-makeup.ts`, written after these runs and before their controls. Mixed: outer cells in bodies of four or more in which each of two main jobs is held by
a quarter of the cells or more, their splits 6 points or more apart. One reading a seed, at step 240,000, seeds 1 to 4:

| | mixed |
|---|---|
| both rules | 77, 72, 58, 70% |
| `roles` only | 7, 2, 0, 1% |
| `bodyWaste` only | 1, 6, 4, 6% |
| both, nothing crosses a bond (`flow0`) | 5, 1, 13, 1% |
| both, no gain from specialising (`mix0`) | 4, 5, 3, 4% |
| both, joined cells swallowed like any other (`tear`) | 0, 0, 0, 0% |
| both, climb 1's hunting (`calm`) | 0, 0, 0, 59% |

- **It is a make-up, not a mosaic.** With copy errors in jobs, plans and trading numbers off from step 240,000, 60 to 77% were still mixed 30,000 steps later, and every cell in those
  bodies then worked as the commonest of its role did (94 to 98% before). A let-go cell grows the two kinds again (`softroam-roles.test.ts`).
- **It needs all of it:** the two splits, the shared waste, the gain from specialising and the shelter rule. The shelter and the shared waste are rules we wrote; so is the bit
  that says which split a daughter takes. Which jobs, which cells and what shape were not.
- **It undid climb 2.** A joined neighbour that recovers your waste does what a recoverer inside did.

The runs with errors off are in `runs/softroam/eukaryote/climb3/errors-off.txt`. The runs were made again with the final kernel and gave the same numbers.

Limits: seen seeds only, one reading each, watched only by an agent. The core-and-tips shape is by eye; it has not been measured.

## Result 2, the same day: getting both at once, two tries, both rejected

A recoverer inside a cell and a recoverer next door do the same work for it, so the question was whether both can pay in one world. Seeds 1 to 4, from founders, 240,000 steps, no arms.
All screens, none a score. `kinds` is level 6's measure (5% or more needed on every seed); `inherited` is level 1's, the outer cells that hold an inherited guest.

| rule | `kinds` | `inherited` |
|---|---|---|
| only a part of the waste goes to the body: 0.1 | 0.0, 4.0, 2.8, 3.5% | 0.0, 20.4, 20.7, 14.1% |
| 0.25 | 18.1, 2.8, 0.0, 2.1% | 15.1, 16.4, 14.6, 13.3% |
| 0.5 | 4.1, 1.5, 0.0, 2.5% | 14.6, 16.9, 17.0, 15.9% |
| 0.75 | 0.0, 1.1, 0.0, 0.4% | 3.0, 12.0, 0.0, 10.3% |
| 0.9 | 0.0, 0.0, 0.0, 0.0% | 0.0, 0.0, 4.5, 0.0% |
| waste is recovered inside first, the body gets what is left | 0.1, 0.0, 0.0, 0.0% | 18.2, 5.7, 0.0, 12.4% |
| the same, a recoverer limited to a half or a third of what it could take | 0.0% throughout | 0.0% throughout |

- **Level 6 is not reached.** The 18.1% on seed 1 is real under the score's own measure but is one seed. Run 200,000 steps further it came and went (3 to 19%), and so did seed 4 (0 to 18%).
  Seeds 2 and 3 stayed at 3% or less. It may not be division of work through the bonds either: Result 1's rules with nothing crossing a bond (`flow0`) gave 10.2% on seed 3.
- **The two ways of dividing work stand in for each other.** With waste recovered inside first, seed 2 ends with 51% of outer cells in mixed bodies and inherited guests beside them, but in other
  bodies: 53 of 371 cells in plain bodies hold an inherited guest, 6 of 465 in mixed ones. (Seed 1: 106 of 466 against 5 of 73. Seed 4 has too few mixed bodies to say: 97 of 671 against 6 of 35.)
- What is missing, as far as this shows, is a job that only an inside cell can do and another that only a neighbour can. Light and recovery can be done by either. That is a guess, not tested.

Neither rule is in the kernel now. The first ran at commit `d99a0747`, the second at `194f0e82`; both are kept in the history so that the numbers can be run again.
Stopped here: two results in a row were numbers and not something new to see, and a third try would follow up a follow-up.
