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

## Result

**Partly: seven of eight seeds reached level 5.** Seed 10 stopped at level 3, so the pair 9 and 10 misses the bar and the result is not
"confirmed" by the rule above. Run once on 25 December 2026, 48 runs, matter residual 0 in all of them, code hash as the climb's last.

| Seed | Level | Hold an inherited guest | Hold two kinds (needs 5%) | Taken apart against whole (needs under 0.5) | The same for early cells (the control: must be 0.5 or more) |
|---|---|---|---|---|---|
| 5 | 5 (5.11) | 15.8% | 10.4% | 0.48 | 1.60 |
| 6 | 5 (5.55) | 15.7% | 7.2% | 0.27 | 2.92 |
| 7 | 5 (5.00) | 18.0% | 8.7% | 0.34 | 1.46 |
| 8 | 5 (5.65) | 19.3% | 8.9% | 0.36 | 0.82 |
| 9 | 5 (5.08) | 16.5% | 10.5% | 0.34 | 2.07 |
| 10 | 3 (3.99) | 15.2% | 6.7% | 0.11 | 0.44 |
| 11 | 5 (5.22) | 18.2% | 8.5% | 0.09 | 0.63 |
| 12 | 5 (5.14) | 19.6% | 10.7% | 0.25 | 0.93 |

- **Two kinds of inherited inner cell came up on all eight seeds**, in 6.7 to 10.7% of outer cells (7.8 to 9.9% on the climb's four).
  The arms failed on all eight: digestion fixed at full, guests swapped at each host division, no interference between jobs, room for one guest.
- **Seed 10 lost level 4 to its control.** Level 4 asks that evolved cells do badly when taken apart and that early cells, from before
  5% of outer cells held an inherited guest with divided work, do not. On seed 10 the early cells did badly too: 0.44, from 24 cells where
  every other seed had 40. So there the need was already present early, and the test cannot tie it to divided work. Its evolved
  cells did pass their own half (0.11). Even where level 4 holds, it compares early cells with late ones; it does not prove the cause.
- **Seed 5 passed level 4 only just**, at 0.48 against 0.5.
- Level 6 as a level holds on no seed. Its own measure passed on seed 10 only, which lacks level 4.

These are the same settings chosen on seeds 1 to 4, so this says the outcome is common in this world, not that it survives other settings.
The numbers are in `runs/softroam/eukaryote/confirm.txt` and `runs/softroam/eukaryote/confirm/score.json`. Close pictures of seeds 10 and 12, the weakest and the one with
most cells holding two kinds, are `close.png` in `runs/softroam/eukaryote/pictures/confirm-s10/` and `confirm-s12/`. Only an agent has looked at them.
