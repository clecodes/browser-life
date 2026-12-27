# Climb 4: level 6 from first principles. Ending C, stalled

25 to 26 December 2026. Brief: [PROMPT-4.md](PROMPT-4.md). Full record with every test: [PRINCIPLES.md](PRINCIPLES.md). Log:
`runs/softroam/eukaryote/climb4/log.jsonl` (22 rows). Seeds 1 to 4 only. Only an agent has watched these worlds.

## Which ending

**C, stalled.** Level 6 (joined bodies whose cells do different work and hold inherited cells of two kinds) was not reached on the score, and three
mechanisms in a row were rejected after the one that was kept. It ended at about turn 29 of 80 and 4.6 of 72 hours: a stall, not the budget. Rung 4 was not started: the jobs are still a list we wrote, so there is no rung 4 reading.

## What was kept

`rolesCopy` (commit `2b6cd2da`, world `COPY_WORLD` in `apps/lab/src/softroam/inner.ts`): a cell carries two splits of work, and while its growth plan
makes no second kind of daughter the unused split stays a copy of the used one. A second kind of cell then starts as a copy of the first and drifts from
there. From identical founders on seeds 1 to 4:

| read at | outer cells holding an inherited inner cell | outer cells in bodies that count (4 or more, two compound cells) | level 6 value (`kinds`), seeds 1, 2, 3, 4 |
|---|---|---|---|
| 240,000 | 11.2 to 14.2% | 10.5 to 14.2% (78 to 83% are joined at all) | 1.4, 7.1, 0.6, 6.2% |
| 360,000 | | | 1.1, 11.0, 1.9, 4.6% |

The full score of that world (`eukaryote-level6-score.ts --judge`, 32 runs, matter residual 0) printed **lowest level 3** (3, 5, 5, 5): seed 2 reaches
7.1% and 11.0% but its guard says nothing, seed 3 stays low, seed 4 is over 5% at 240,000 (6.2%) and under at 360,000 (4.6%), and on seed 1 bodies held with tearing switched on, which fails level 4 there. This
is below the level 5 that climb 2's world scored under its own frozen scorer (two scorers, so not one scale); climb 2's world is unchanged and still on the page.

## What evolved and what we wrote

We wrote: the four jobs, the two splits and the plan bit that picks one, the copy rule, swallowing, the trade between host and guest, flow along bonds.
What evolved from identical founders: outer cells holding inherited inner cells (all four seeds); joined bodies of them; and, on seed 2 and at times
seed 4, bodies in which a second kind of outer cell with its own inner cells parted from the first. Which jobs the inner cells do was read on kept dishes,
not by the score. In the `wasteReach` dishes that were looked at, the level 6 value went with the share of bodies of two main jobs (18, 21, 9% beside
19, 21, 15%; elsewhere 0 to 5% beside 0 to 3%): they occur together. No rule we tried made the two splits part on three seeds.

## What the core idea turned out to be

The brief's idea, that one form of waste traded two ways would fill two places, was not shown. My reading, which the screens fit but do not prove, is
that **one trade fills one place**: light for recovered waste is done mostly by inner cells (then outer cells are alike) or by a second kind of outer
cell (then inner cells are mostly lost). There are exceptions in single dishes (`wasteReach` 0.5 on seed 3 held both at both readings; seed 2 here),
but no rule gave both on three of four seeds:

| # | mechanism | result from founders, seeds 1 to 4 | verdict |
|---|---|---|---|
| 2 | `rolesCopy`: the second kind starts as a copy | inner cells and bodies on four seeds, level 6 value over 5% on seed 2 at both readings and on seed 4 at 240,000 only | kept |
| 3 | `wasteReach` 0.1, 0.25, 0.5: part of the waste reaches the body | inner cells kept at 360,000 (15 to 22%), level 6 value over 5% on at most two seeds at any setting and reading | rejected |
| 4 | `sugar` 0.25, 0.5, 0.75: two forms of matter, both needed to divide | level 6 value 0.0 on 12 of 12; nine dishes shrink to 89 to 173 outer cells, mostly single light catchers, one holds 373, two are empty | rejected |
| 5 | `shade` 10, 15, 20: near cells share the light | level 6 value 0.0 to 0.4 on 12 of 12; 11 of 12 dishes double, 86 to 93% joined, bodies of two main jobs 1 to 4%, 0 to 44 outer cells with an inherited inner cell | rejected |

Three dials (room, carry and gulp rate, the price of moving) were also rejected and do not count. By hand, level 6 placed in climb 2's dishes stayed over 5% to the end of a 120,000-step run on two of four seeds and was lost on two. Four dishes
cannot say why; it looks like chance in which line gets the larger bodies. Several hand tests are logged as saying nothing and not as rejections: the
inside placement test failed its positive control, the outside-trade test never checked that its bodies formed, and the `sugar` test and `shade` at 2.5
and 5 lost control dishes.

What a next climb would need, stated as a guess and not a result: a second trade that is not the first one in another place, so that what an inner cell
does for its host and what one outer cell does for another are different things.

## Where to look

- Picture of the best world (seed 2 at 360,000 steps, joined cells outlined): `runs/softroam/eukaryote/climb4/copy-seed2.png`
  (made by `experiments/softroam/dish-pic.ts --from runs/softroam/kept/c4f-copy-360000-s2.bin --out <png> --joined 1`).
- Lab address that opens on it: `/softroam/#start=inner&from=copy&seed=2` (under "Cells inside cells", begin with the dish of two kinds of cell in a body; `from=copy` added on 2026-12-27, when the page began to open on the calm dish).
- Rules taken out, as patches: `wasteReach.patch`, `sugar.patch` and `shade.patch` in `runs/softroam/eukaryote/climb4/`
  (not in git; each is described in PRINCIPLES.md).
