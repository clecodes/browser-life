# Droplet genes, GROW: the plan as frozen before the first run

**Date:** 2026-11-22. **Key:** GROW. **Frozen at:** the commit that adds this file, before any run of any
stage. The project owner approved the design on 2026-11-22 ("approved"): build the kernel and run the screen
under its own stop rules, reporting at each stop. All compute is local. Seeds 1 to 4 only.

**The protocol is [DESIGN.md](./DESIGN.md) as committed in `c8504dc1`**: the unit (section 1), copying, gain
and loss (2), the payoffs (3), the twin (5), the pass rule and outcome names (6), the stages, stop rules and
budget (7) and the kernel constraints (8). This file does not restate it. It settles five things the design
left open or loose. Where this file and the design differ, this file holds. Later changes go in dated
sections at the end.

## 1. Stage 0a's stop rule

The design says "stop if `GATED_PAR` is not held on either seed", which reads two ways. Fixed: **the line
goes on only if `GATED_PAR` is held on both seeds 1 and 2.** One seed not held stops the line. `GATED_CLEAN`
is reported and stops nothing.

## 2. The input to `carryMin`

`carryMin = max(8, ceil(8 x n / 215))`, as in the design. Fixed here: **`n`** is the mean, over seeds 1 and
2, of each stage 0a `GATED_PAR` run's mean of `rows[].meanCopies` over its report rows at steps **46,000,
48,000 and 50,000** (the rows inside the runner's late tenth, steps 45,001 to 50,000;
`experiments/dropgenes/run.ts:381`). A run that lacks one of those three rows is a **technical stop**, whatever its
`summary.held` says: the runner can end a run early and still report it held (`run.ts:439-456`). `carryMin` is computed once, written into a dated section below before stage 0b, and not
changed after.

## 3. Species layout: the parasite stays at index 1

The design puts the parasite at index 6, after the slots, and draws the order of pool against parasite from
a new channel 591. **Changed: the parasite is at index `genes` = 1, where it is today, and the five slots are
at indices 2 to 6. The order of pool against parasite is channel 540 modulo 2**, as today's two-species
order is (`apps/lab/src/dropgenes/kernel.ts:939-942`); channel 591 is not used. Channels by species keep
their rule (`500 + s`, `520 + s`, `600 + s`), so the core and the parasite keep 500, 501, 520, 521, 600 and
601, the slots' decay and hops are 502 to 506 and 602 to 606, and 522 to 526 are unused (the pool's births
are rounded on the core's 520). The deal's shares stay on `620 + s`, the gain slot on 590, loss on
`570 + s`.

Reason: on paper a GROW world with gain 0, loss 0 and no accessory copy is then **today's one-gene world
with its parasite, step for step, in `A`, `F`, `W` and both columns of `T`.** The parasite origin still
moves one core copy to `T[tile * S + genes]` (`kernel.ts:1011-1012`), and "pick a copy, not a kind" picks
the core when the core is the only kind present. The design's weaker tie (no parasite at all) holds too.

The tie is tested two ways, and only the first proves it:

- **In lockstep with today's kernel**: both worlds stepped side by side, comparing `A`, `F`, `W` and the
  core's and the parasite's columns after every step (old `T[2 * tile + s]` against new `T[7 * tile + s]`,
  `s` = 0, 1), with every slot entry zero throughout. The kernel's digest cannot be compared raw: it hashes
  the five empty columns too.
- **Against stage 0a's files**, as an aggregate check: the runner saves summaries and report rows, not tile
  states, so equal files do not prove equal worlds. The stage 0a `GATED_PAR` configuration rerun through the
  GROW path must reproduce every report row and the summary (all but the timing fields).

**What the build must keep for the tie to hold** (from the review of this plan; each is a place where seven
species in place of two would otherwise change a draw or a result for the core or the parasite):

| place | what must be kept |
|---|---|
| Buffers and strides (`kernel.ts:248`, `:548-571`) | Stride 7; hashes stay keyed on the tile, never on an array offset |
| Pass 0 (`:859-894`) | `genes` = 1, reading the core only. With no accessory copy every payoff term is exactly zero, the sender's fuel rate included |
| Decay and occupancy (`:923-935`) | Channels 500 and 501; the site total sums every species |
| Service order (`:939-942`) | Two groups, pool and parasite, ordered by `hash(540) % 2` (0: pool first). Leaving `% 7` would serve the core first six times in seven |
| Copy arithmetic (`:943-953`) | The pool excludes the parasite and copies at `kRep`; only species 1 copies at `kRepPar`. Keep the free sites after decay, the rate `floor(kq x free0 / cap)`, rounding on 520 and 521, and the clipping by fuel and sites left. The second group's rate is not recomputed from the sites left |
| Deal, gain and loss | Only the gene pool's kinds with copies are dealt, on their counts before the births; the core alone takes every birth. Gain goes to slots 2 to 6; loss never touches the parasite. With gain and loss 0 every slot stays empty |
| Parasite origin (`:1001-1014`) | Trigger on 560, choice on 561, after the wall chemistry, into index 1. The choice is by copy among the gene pool; with the core alone it is the core |
| Hops (`:1142-1177`) | As now: 600 and 601, the direction bits, the rounding, the gate |
| Founders (`run.ts:121-139`, `kernel.ts:658-681`) | The same grid, amounts and order of withdrawal. Today's runner seeds **no** founder parasite; `seedTemplates` with a parasite amount would fill every slot, so GROW seeding is by species |
| Observer | Stride 7, one essential gene. **Parasite share is `copies[1]` over the sum of all seven**: `parasiteShare` sums only entries 0 to `genes` (`observe.ts:507-511`), so the parasite's index and the length of the total are separate arguments, in the variance, heredity and colour callers too |

That last row **replaces** the design's instruction to pass `genes + slots` as the parasite index (its
section 8, observer table), which with this layout would read slot 6 as the parasite.

If the build finds this tie cannot hold exactly, that is reported with the reason before any stage 0b run,
and the design's index-6 layout with its weaker tie is used in its place. Nothing else depends on the
choice: the twin's derivation uses no index.

## 4. Arrival is read early, at no extra cost

The design's stages 0b to 0d all run with gain off, so the first test of "rises" would be the 16-run
screen. Fixed: **stage 1 runs in two parts. Part 1 is `LIVE_ONE` and `TWIN_ONE` on seeds 1 and 2 (4 runs),
to the full 200,000 steps. Part 2 is the other 12 runs.** Between the parts an **arrival readout** is
reported for each of the four runs: for each kind, the first census at which any compartment carries it;
each kind's carriage at steps 50,000, 100,000, 150,000 and 200,000; and the late `G` and decoy carriage.

- **It stops nothing and changes nothing.** Part 2 runs whatever part 1 shows, with the same strength, rate
  pair and thresholds, so the outcome is named from all 16 runs by the design's rule.
- "Rises" itself cannot be read after part 1: it is on `G*`, which needs the kinds enriched in **both**
  live starts, and `LIVE_ALL` is in part 2. What can be said is one-sided. A run's own count `G'` is never
  below `G*`, so **if `LIVE_ONE` is sound with `G'` under 2.0 on both seeds 1 and 2, the cell cannot reach 3
  of 4 and the outcome cannot be *grown***. That is said in the report between the parts as a provisional
  reading, and part 2 still runs to name which failure it is. Otherwise "rises" stays undecided until all
  16 runs exist.
- The arrival readout is its own small reader. The summariser that names the outcome refuses a partial
  directory and is not run on part 1 alone.
- Stage 1's runs are the same 16 and the budget is unchanged: at most 6.92 million steps against the cap of
  7.0 million.

## 5. What runs where, and who reads it

- **Stage 0a** runs first, on today's kernel, before any new code exists (commands below). The coordinator
  runs it and reads it.
- **The build** (kernel, observer, runner, summariser, tests) follows only if 0a does not stop the line. It
  runs tests only. It is reviewed (read-only Codex, Sol 6.1, High) and committed before any stage 0b run.
- **Stages 0b, 0c, 0d and 1** follow in the design's order with its stop rules, each reported at its stop.
- The summariser computes the pass rule and the outcome names from the files, refuses a partial directory,
  and is written before stage 1's files exist.

## Stage 0a: commands

```bash
export PATH=/Users/nicholas/.nvm/versions/node/v24.2.0/bin:$PATH
OV='{"diffT":0.1,"diffF":0.6,"diffA":0.44}'
deno run -A --no-lock experiments/dropgenes/sweep.ts --dir runs/dropgenes/grow/s0a --genes 1 --caps 64 \
  --seeds 1,2 --steps 50000 --mutPar 1e-5 --jobs 4 --arms GATED_PAR,GATED_CLEAN --tag fuel-a1e5 --ov "$OV"
```

Read from each file: `summary.held`, `summary.residual` (must be the string `'0'`), `stepsRun`,
`lateMeanCompartments`, `lateCompleteShare`, `deaths`, `fissions`, `fusions`; from the rows, `meanCopies`
and `parasiteShare` at steps 46,000 to 50,000, and the first report row whose `compartments` is at least
90% of the late mean. The compartment life is `50,000 x lateMeanCompartments / deaths`.

## Seeds

Used: 1 to 4. A later confirmation: 49 to 56. Reserved and not used anywhere in this plan: 17 to 24, 33 to
40, 41 to 48.

## Changes after the freeze

### 2026-11-22: stage 0a ran; the line goes on; `carryMin` is 8

Run by the coordinator with the command above, on today's kernel at `6b5ec4d6`, before any new code. Four
runs, all to step 50,000, every residual the string `'0'`, all three late report rows present in each.

| run | held | compartments, late | complete | deaths | fissions | fusions | copies per compartment, rows 46,000 to 50,000 | parasite share, same rows | area, tiles |
|---|---|---|---|---|---|---|---|---|---|
| `GATED_PAR`, seed 1 | yes | 142.7 | 0.998 | 806 | 1,023 | 97 | 207.4 | 0.055, 0.056, 0.055 | 8.0 to 8.2 |
| `GATED_PAR`, seed 2 | yes | 140.3 | 0.998 | 836 | 1,079 | 132 | 210.9 | 0.023, 0.120, 0.044 | 8.3 |
| `GATED_CLEAN`, seed 1 | yes | 185.0 | 1.000 | 0 | 181 | 14 | 164.9 | 0 | 6.7 |
| `GATED_CLEAN`, seed 2 | yes | 178.0 | 1.000 | 0 | 182 | 22 | 173.3 | 0 | 7.1 |

- **Stop rule (section 1): not met.** `GATED_PAR` is held on both seeds. The line goes on.
- **`carryMin` (section 2):** `n` = (207.4 + 210.9) / 2 = 209.2, so `carryMin = max(8, ceil(8 x 209.2 / 215))`
  = **8**. Fixed from here on.
- **Compartment life with the parasite:** 50,000 x 142.7 / 806 = 8,850 steps and 50,000 x 140.3 / 836 =
  8,390 steps: about half the 16,000 to 21,000 steps the design took from the 16-site scouts. Without the
  parasite no compartment died in 50,000 steps on either seed, as at 16 and 32 sites.
- The compartment count first reaches 90% of its late mean at the first report row (step 2,000) in all
  four runs, so stage 0c's addition at step 10,000 is into a full arena.
- Compartments here are about 8 tiles, not the 16 the design quoted from ROOM's six-gene worlds
  (DESIGN.md section 4). Nothing in the rule depends on that figure.
- Speed: 327 to 351 steps per second per run, four at a time, against the plan's 350.

Raw files: `runs/dropgenes/grow/s0a/` (not in git).

### 2026-11-23: parked before stage 0b. No stage after 0a was run

The project owner stopped the screen on 2026-11-23, after the build and before any run of stages 0b, 0c, 0d
or 1. Nothing here is a stage reading and no outcome is named. The reason is the line's shape, not a result:
its best case is a count of 2 to 4 genes from a menu of three payoffs written by hand, so a full pass would
not show heredity inventing anything. The next work on a richer genome starts from a new, short note.

What is kept, on the branch `claude/dropgenes-grow-build` (local only):

- The kernel path behind the five optional keys, with its tests: several kinds of template sharing sites,
  births dealt per copy, gain and loss at copying, the parasite origin choosing a copy, and the exact tie to
  today's one-gene world when no accessory copy exists. These are the reusable parts.
- The runner, sweep arms, summariser and arrival reader, unused.

An early look the plan did not provide for, recorded so it is not lost ([BUILD.md](./BUILD.md), "What the
short checks showed"): the builder's 4,000-step runner checks used the stage settings on seeds 1 and 2, so
they are the opening of stage runs. Founders with the core and the three paying kinds kept 118 and 87
compartments at strength 1/16 (parasite share 0.23 and 0.26, against about 0.06 to 0.10 in the one-gene
world), 17 and 13 at 1/8, and none at 1/4 (the runs ended at steps 2,550 and 2,150). After an addition at
step 1,000, a single paying kind was carried no better than a decoy in the last tenth (0.00 to 0.21 against
0.13 to 0.22), from 0.46 to 0.48 just after the addition. These are short runs on seen seeds, not readings.

If the line is ever reopened: seeds 1 and 2 have been seen at these settings; the branch is based on
`81cd90e0` and needs `main` merged in (PR #183 changed `kernel.ts` validation, `run.ts` and `sweep.ts`).

Review at parking (read-only Codex, Sol 6.1, High, on the whole uncommitted build): no P1; the copying,
gain and loss, parasite origin, payoffs, twin and the tie were checked and found correct. Three P2 findings.
One is fixed: a compartment with no gene copy now has gene count 0 in the response check, where it was left
out. Two are **left open, in code that was never used**, and must be fixed before any reopening: stage 0c
marks every compartment that received copies as a carrier, including those under `carryMin`
(`experiments/dropgenes/run.ts`, the addition); and the summariser's all-three consistency check has no
lower bound on the joint carriers (`experiments/dropgenes/grow-summarize.ts`).
