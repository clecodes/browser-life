# Crust jar: three unseen seeds, written before any of them ran

Written 22 December 2026, 16:26 UTC, on the owner's word of the same day ("Test unseen seeds").

- **Seeds: 101, 102 and 103.** Three in a row, picked for being far from every seed this world has used (1, 2 and 3 in the first look,
  small numbers in the tests, the page's script test and the throwaway check). A search of the note, tests, rows, scripts and working
  notes found no run of them on this kernel. (Other worlds in the repo have used these numbers, which doesn't matter here.) No seed is swapped or added, whatever comes out.
- **Settings:** exactly those in SETTINGS.md, which are the kernel's defaults. The kernel, runner and run list are unchanged since the first look:
  the 15 jars and controls, 30,000 steps each.
- **Command:** `SEEDS="101 102 103" sh experiments/crust/runs.sh > rows-unseen.jsonl`

## Bars, the same three, read at step 30,000 for each seed

1. Copy errors: one-job cells cover more than half of the poorest sixth.
2. Exact copying: pale cells cover under a tenth of it.
3. Copy errors, poison off: one-job cells cover half of it or less.

- **Pass:** all three seeds meet all three bars.
- **Unclear:** one or two seeds do, or partners hold the poorest sixth only where they were planted.
- **Fail:** no seed meets all three.

The other jars have no bar. Their numbers are reported whole, beside the first three seeds. If a bar is missed, that is the result, and nothing is tuned.

## Fingerprints before the runs (sha256, first 16)

    34ae84ce2f78bb58  apps/lab/src/crust/kernel.ts
    8d2cc61640bd055e  experiments/crust/look.ts
    cedd5c5bfbe16cfa  experiments/crust/runs.sh
    fbd1ba7554f7b63b  docs/crust-2026-12-22/SETTINGS.md
