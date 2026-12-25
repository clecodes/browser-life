# Confirmation on fresh seeds

The owner asked for it on 25 December 2026. Everything above "Result" was written and committed before any fresh seed was run.

**If this works completely, you will see** large cells holding rose and green inner cells in every one of eight new dishes, as in the film of seed 1.

## The question

At the exact settings the climb ended on, does level 5 (two kinds of inherited inner cell with different jobs) come up in dishes
nobody tuned on?

## What is run

- **Settings:** the committed `INNER_WORLD`, no overrides. The code hash must be the climb's last one, `74a22cc0…`.
- **Seeds 5 to 12**, as pairs 5 and 6, 7 and 8, 9 and 10, 11 and 12. The brief kept seeds above 4 for this, and none was run
  in this world before.
- **Length and arms:** 120,000 steps, the world and all five control arms for each seed, 48 runs.
- **The score:** `experiments/softroam/eukaryote-confirm.ts`, a copy of the frozen scorer that also takes seeds 5 to 12. Its levels, thresholds
  and arms are the same. As before, the take-apart dishes of level 4 stand on the ground of seeds 1 to 4.

## The rule

- **Confirmed:** every pair prints a lower level of 5 or higher, the climb's own bar, so all eight seeds.
- **Partly:** some seeds reach level 5 and some do not. We say how many of eight, and which level each other seed stopped at.
- **Not confirmed:** no seed reaches level 5.

A control that holds, or an arm that says nothing, counts against the seed as the scorer prints it. If the matter residual is not 0 in any run, there is
no verdict at all: that is a fault in the engine, to be reported as one.

It is run once. A run lost to a machine or network fault is started again as it was, which gives the same bytes. Nothing is changed or run again because of what comes out, and no fresh seed is looked at before the score is printed.
