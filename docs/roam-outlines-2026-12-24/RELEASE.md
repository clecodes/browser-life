# Six bodies let loose

24 December 2026. The follow-up to [the wall of outlines](NOTE.md). Everything above "What happened" was written before any drawn
body was released.

**If this works completely, you will see** a body evolution never used, such as a hollow square, breeding and taking over
a world of bricks.

## The draw

Six bodies drawn by lot, once, with a fixed seed, from the 184 outlines on the wall that are within two copy errors of the
founder brick and that breed, stop growing by themselves, come out the same in three orders of cell division, are another
kind than the brick, and are not among the climb's nine inventions. A body of the same kind as one already drawn is passed
over.

## The test

The climb's spreading test, on its best world (`c3t02`). Bricks alone live for 10,000 steps. Then every second newborn is
handed the drawn plan until grown bodies with that plan hold a twentieth of the cells, for 8,000 steps at most. Then
nothing is handed out for 30,000 steps. Copy errors are off, and every body moves by the same genes, so only the plan
differs. Seeds 101 to 108, all eight run for every body.

Two comparisons, run the same way: the brick's own plan (what a twentieth does by luck), and `##./##./.##/.##`, a form
evolution did invent (does the test let a good form through?).

## How it is read

- **Spreads:** a tenth of the cells or more at the end, and at least twice what the brick's own plan reached, in 7 of 8
  seeds. This is the climb's rule.
- Each seed is also one of: **never started** (did not reach a twentieth), **gone** (none left), **fading** (less than it
  started with), **holding** (as much or more, but short of the rule), **spread**.
- The share of cells in bodies that really have the drawn outline (over three quarters of cells shared) is given too. A
  plan can last while its shape does not.
- Bodies of 12 cells or more that start as fewer than ten bodies are run again with two other choices of newborns.
- The film uses seed 101 for every body, chosen beforehand.

## What happened

| Body | Cells | Share of living cells at the end, seeds 101 to 108 (%) | Seeds spread | Seeds gone |
|---|---|---|---|---|
| Small hook `#./#./##` | 4 | 100 100 100 100 100 100 100 100 | **8** | 0 |
| Bump `#./##/##/#.` | 6 | 59 100 34 0 25 13 64 62 | 6 | 1 |
| Blob `.###../.#####/######/######/#####./..###.` | 28 | 0 22 17 0 29 8 0 0 | 2 | 4 |
| Long strip `#./##/##/##/##/##/##/.#` | 14 | 1 28 0 0 0 0 0 6 | 1 | 5 |
| Hollow square `####/#..#/#..#/####` | 12 | 0 0 0 0 0 0 0 0 | 0 | 8 |
| Zigzag `#.../####/...#` | 6 | 0 0 0 0 0 0 0 0 | 0 | 8 |
| *Brick's own plan* | 8 | 2 9 13 19 0 9 28 0 | 0 | 2 |
| *Form evolution invented* `##./##./.##/.##` | 8 | 0 88 68 90 84 100 75 85 | 7 | 1 |

Every body reached its twentieth in every seed, from 12 to 26 bodies, so no draw had to be repeated.

- **The best case was not met.** The small hook spreads and replaced the bricks in all eight worlds, but it is not a new
  kind of body. By the climb's own rule (over three quarters of cells shared) it is the same kind as `#./##/##`, a
  five-cell chip evolution invented on seed 3.
- **The two that did well are kin of evolved forms; the four that failed are not.** The bump shares 83% to 86% of its
  cells with three forms from the climb. The nearest evolved form to the blob, the long strip, the hollow square and the
  zigzag shares 50%, 71%, 67% and 75%, none over the line. This was checked after the runs.
- **The bump just misses** (6 of 8, the rule asks for 7).
- **The two bodies that always vanish are not simply the big ones.** The zigzag has as many cells as the bump. Whole
  hollow squares were rare: at no check did they hold more than 2% of the cells, so it was mostly half-built rings that lost.
- The blob and the long strip did well in a few worlds, but the brick's own plan also reached 28% by luck.

## What this changes

Little. It fits [the wall's note](NOTE.md#what-this-suggests) and the climb's stop report: in this world small chips beat
bricks, evolution finds them, and the more unusual shapes gain nothing from their shape. The hook's 8 of 8 is what an
evolved form already does (7 of 8).

## Not shown

- **That all six were new to evolution.** The pot left out the nine inventions by exact outline only, so near-twins stayed
  in: 68 of the 184 are the same kind as some form that held a tenth in the climb. The draw was not redone.
- That the hook would beat anything but bricks.
- Why the hook wins, or why the others fail. Being small helps, but the zigzag is small and failed.
- Fresh seeds. The climb's scoring already used seeds 101 to 108.
- How six drawn from 184 speak for the rest. Rare good bodies would mostly be missed by a draw this small.
- That these bodies would last with copy errors on, or with their own movement genes.

## Run it again

    deno run -A --no-lock experiments/roam/outlines/draw.ts --in runs/roam-outlines --out runs/roam-outlines/drawn.json
    sh experiments/roam/climb/sync.sh work-mac:bl-outlines
    python3 experiments/roam/outlines/drive.py runs/roam-outlines/drawn.json <v5-long.out.json> runs/roam-outlines/release
    python3 experiments/roam/outlines/read.py runs/roam-outlines/drawn.json runs/roam-outlines/release
    node experiments/roam/outlines/film.mjs runs/roam-outlines/drawn.json runs/roam-outlines/release film.mp4
