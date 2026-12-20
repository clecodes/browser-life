# Droplet genes, GROW: a gene number that can grow by evolution (design, no runs)

**Date:** 2026-11-22. **Key:** GROW. **Branch:** `claude/dropgenes-grow` from `1382e9e3`. **Stage:** design
only. No kernel, runner, sweep, lab page or world was run for this document, and no code was changed. What
was run: the short calculation in "The neutral twin", shown with its output and labelled as a calculation;
read-only scans of stored run files; and three read-only Codex reviews.

Every number below is marked *measured* (with the file it came from), *derived* (arithmetic shown) or
*chosen* (reason given). Kernel claims carry `file:line` in `apps/lab/src/dropgenes/` at `1382e9e3`. Three
Codex passes (Sol 6.1, High, read-only) attacked the draft, its revision and the text after that (the last
run by the coordinator); what they found and what was done is at the end.

## The recommendation

Build **candidate A, "accessory genes"**, and run its screen in the order below, which puts the cheapest
test of the weakest assumption first.

1. **One core gene stays essential.** It is today's single gene: wall is made only where it is nearby
   (`kernel.ts:859-894`, `kernel.ts:976`). A compartment is "complete" when it has the core, exactly as now.
2. **Up to five optional accessory kinds** share the tile's sites with the core. Three pay, each on a
   different wall or fuel term: the **keeper** slows wall decay, the **builder** speeds wall synthesis, the
   **hoarder** slows fuel leaving the tile. Two are **decoys**: same sites, same gain and loss, no payoff.
3. **Gene count** of a compartment is the number of paying kinds it carries (core plus up to three), at
   `carryMin` copies or more each: 8, unless stage 0a's one formula raises it. Decoys are counted apart. The
   count runs from 0 to 4.
4. **Gain** is a copy error: a new core copy is made as an accessory kind. **Loss** is a copy error the other
   way: a new accessory copy is made as a plain core copy. Loss is 64 times likelier than gain. No matter
   moves; a newborn copy only changes kind.
5. **The free parasite stays**, as its own species, at ROOM's dose (`mutPar 1e-5`). Loss-of-function mutants
   do not replace it: they copy at the gene's own rate.
6. **Neutral twin:** the same kinds, rates, sites and code path, with every payoff set to nothing. Its
   derived resting gene count is **1.03 to 1.06**, with a model bound of **1.25** (1.17 to 1.35 over the
   plausible range of copies per compartment). The bound rests on the copy step being neutral per copy, which
   today's kernel is not when fuel or sites run short, so the design changes how a GROW world deals out
   births. The twin is still run, and a twin above 1.5 fails the line whatever the derivation says.
7. **Two starts:** founders with the core only (count 1), and founders with every kind (count 4, both decoys
   too). The second start is above any resting level short of the menu's top, and above the decoys' resting
   level in every case.
8. **Pass, per seed:** from one gene the late count of selected kinds is at least 2.0; both starts are at
   rest and within 0.5 of each other; both are at least 0.5 above the twin, which stays at or under 1.5; each
   kind counted is carried well above the decoys, and the decoys stay low. Three of four seeds.
9. **The assumption most likely to fail** is that a compartment with a paying gene can spread at the cost of
   one without. The one-gene world loses few compartments (*measured*, below). Stage 0 tests this before any
   evolving run, with stop rules.
10. **Cost:** at most 7.0 million steps, about 5.6 core-hours by ROOM's conversion, seeds 1 to 4 only.

If stage 0 stops the line, the honest reading is that this world needs faster turnover before a genome can
grow in it, and that is a new decision for the coordinator, not something this design works around.

## What the earlier lines say (read before designing)

- **Every gene is essential today, and the gene number is a world constant.** Species are `T[tile * S + s]`
  with `s` in `0..K-1` the genes and `s = K` the parasite (`kernel.ts:5-8`). Wall synthesis is multiplied by
  the lowest gene's patch count over `geneSat` (`kernel.ts:886-891`, applied at `kernel.ts:976`). `genes` is
  one number for the run (`kernel.ts:42-43`), at most `DG_MAX_GENES` = 16 (`kernel.ts:19`).
- **"Complete"** is every essential gene at `completeMin` copies or more on the compartment's tiles
  (`observe.ts:406-407`), and the runner sets `completeMin` to 1 (`experiments/dropgenes/run.ts:147`).
- **TRAIT (confirmed, seeds 25 to 32):** a five-level ladder rests at 3.144 to 3.185 gated and 3.160 to 3.208
  ungated, from both starts; the gated neutral twin ends at 1.50 to 2.51 and wanders (*measured*,
  `docs/droplet-genes-trait-2026-11-21/RESULTS.md:72-79`; over both physics its lowest is 1.468). The gated
  selected world holds 25 to 29 compartments against the twin's 51 to 53 (*measured*, same file, lines
  85-88; over both physics the selected world goes down to 20.3). The high start could not test arrival from
  above (same file, lines 241-242).
- **ROOM (a screen, seeds 1 to 4, not evidence):** six genes held at `mutPar 1e-5` with 64 sites in both
  physics; eight fail with no parasite at all (*measured*,
  `docs/droplet-genes-room-2026-11-22/RESULTS.md:43-46`, `:78-80`). From two genes to six, compartments fall
  from 131 to 135 down to 32 to 35 at fuel only, 64 sites (*measured*, same file, lines 163-165). A tile holds
  about 25 copies whatever K is (24.9 to 25.4, *measured*, line 179). With the ladder as the parasite source,
  1/64 and 1/256 lose two genes and 1/4096 holds three, not four (*measured*, lines 51-56).

### One-gene runs: what exists and what it shows

**In the folder the brief names there is none.** Every `.json` and `.jsonl` file under
`/Users/nicholas/develop/browser-life-dropgenes-all/runs/dropgenes/` (`firmup`, `linked`, `linked2`, `room`,
`trait`) was searched for `"genes": 1`: no match. The trait monoculture is not a one-gene run: its script
defaults to two genes (`experiments/dropgenes/trait-mono.ts:35`), its records store no gene count, and its
copies per compartment (73.5 at level 0) match the two-gene world.

**One-gene runs do exist in the first rung's own checkout**, which the brief did not name:
`/Users/nicholas/develop/browser-life-dropgenes/runs/dropgenes/`. They were read in place; nothing was
written there. 92 files, all seeds 1 to 4, 50,000 steps, 64 x 64, gated, calibration only. All were held.

Two kinds of file, with different readouts:

- **Runner files** (68, made by `run.ts`): `scout-templates/r1-*`, `r3-*`, `r4-*`, `r5-*`, `verify/*`,
  `scout-physics/g1*`. Compartments are the late mean; copies per compartment are from the **last report
  row**.
- **Scout files** (24, made by `scout-parasite/cen.ts`, one gene hard-coded): `scout-parasite/c*`. Their
  parasite share is of copies **inside compartments**, averaged over the late censuses. The runner's share
  is arena-wide and reads higher (0.34 over the late rows of `verify/GATED_PAR_c32_s1.json`).

*Measured* from those files (the parasite rows are all at `diffT 0.1`, default wall physics):

| setting (one gene) | files | compartments, late | deaths in 50,000 steps | parasite share inside compartments | copies per compartment, last row |
|---|---|---|---|---|---|
| no parasite, 16 sites, default wall physics, `diffT` 0.1 or 0.2 | 14 runner (`r1`, `r4`, `verify`, `g1def`) | 125 to 139 | **0** in 12; 1 and 9 in two | 0 | 25 to 30 |
| no parasite, 32 sites, default wall physics, `diffT` 0.1, 0.14 or 0.2 | 16 runner (`r1`, `r4`, `r5`, `verify`) | 121 to 129 | **0** | 0 | 59 to 65 |
| no parasite, 8 sites, default wall physics, `diffT` 0.1 or 0.2 | 12 runner (`r1`, `r4`, `verify`) | 107 to 113 | 37 to 52 | 0 | 12 to 13 |
| no parasite, 16 and 32 sites, all diffusion doubled, `diffT 0.2`, seed 1 | 2 runner (`g1A`, `g1Ac32`) | 77, 78 | **0** | 0 | 59, 125 |
| no parasite, other gate thresholds (`gateLo 0.06`, `gateHi 0.2`), 8, 16, 32 sites | 12 runner (`r3`) | 107 to 116 | 51 to 165 | 0 | 11 to 52 |
| `mutPar 1e-7`, 16 sites | 4 scout | 125 to 131 | 1 to 5 | 0 | not recorded |
| `mutPar 1e-6`, 16 sites | 4 scout | 121 to 125 | 22 to 42 | 0 to 0.003 | not recorded |
| `mutPar 1e-5`, 16 sites | 4 scout | 105 to 111 | **267 to 327** | 0.014 to 0.023 | not recorded |
| `mutPar 1e-4`, 16 sites | 4 scout; copies from 4 runner (`verify`) | 69 to 77 | 1,942 to 2,064 | 0.14 to 0.19 | 40 to 46 |
| `mutPar 1e-4`, 32 sites | 4 scout; copies from 4 runner | 51 to 67 | 2,114 to 2,241 | 0.23 to 0.29 | 95 to 111 |
| `mutPar 1e-4`, 8 sites | 4 scout; copies from 4 runner | 85 to 88 | 1,385 to 1,444 | 0.065 to 0.076 | 14 to 16 |

What it shows:

- **Without a parasite the one-gene world fills the arena and freezes.** At 16 and 32 sites with the default
  gate thresholds, 28 of 30 files show no death in 50,000 steps and the other two show 1 and 9. The first
  rung's plan says the same (`docs/droplet-genes-2026-11-21/PLAN.md:145`). The one round with other gate
  thresholds shows 51 to 165 deaths; there the observer's wall threshold moves too (it follows `gateHi`,
  `experiments/dropgenes/run.ts:147`), so those counts are not comparable and are listed for completeness.
- **At ROOM's dose the one-gene world loses compartments slowly.** 267 to 327 deaths among 105 to 111
  compartments in 50,000 steps is one death per compartment per 16,000 to 21,000 steps (*derived*:
  50,000 x 105 / 327 and 50,000 x 111 / 267). A 200,000-step run is about 10 to 12 such lives. Deaths are
  not the only churn: the same four files record 793 to 1,321 fissions and 414 to 910 fusions, and the
  tracker does not count a compartment absorbed in a fusion as a death (`observe.ts:372-377`).
- For comparison, a two-gene world with no parasite at `LARGE` had 7,545 deaths among 49 compartments in
  200,000 steps (*measured*,
  `/Users/nicholas/develop/browser-life-dropgenes-all/runs/dropgenes/firmup/a-gate/large-K2-cap16-GATED_CLEAN-s9.json`):
  a life of about 1,300 steps. Two-gene compartments die of losing a gene. One-gene compartments rarely do:
  a compartment can still lose its core, and with it wall synthesis, but the table shows how seldom.
- **There is no one-gene run at 64 sites, at fuel only, at `LARGE` with `diffT 0.1`, past 50,000 steps or on
  any seed above 4.** The regime this design proposes has never been run with one gene.

## The risk that shapes the design: loss against turnover

The neutral twin stays low only if accessory copies are lost faster than they are gained. But loss acts in
the live arm too, in every compartment, at the same rate. So the loss rate is pulled two ways.

- **The twin wants loss fast.** The twin started with every kind must fall to its resting level well inside
  the run. With loss 1/256 per new copy that takes about 50,000 steps; with 1/512 about 100,000; with 1/1024
  about 200,000, which is the whole run (*derived*: the calculation below, and two and four times it).
- **Selection wants loss slow.** Loss alone cuts a kind's share by a factor e every `50 / loss` steps: 3,200
  steps at 1/64, 12,800 at 1/256 (*derived*: one copy generation is `1 / kDecT` = 50 steps, `kernel.ts:120`).

Over one measured one-gene compartment life (16,000 to 21,000 steps) loss multiplies a kind's share by 0.001
to 0.007 at 1/64 and by 0.19 to 0.29 at 1/256 (*derived*, calculation below). So a kind cannot be kept by
waiting for compartments that lack it to die. **Selection has to act inside a compartment's life**: carriers
must grow and split faster than their neighbours, many times per death. If selection acted only at deaths,
the prediction at loss 1/64 would be "held but not grown".

That second route is plausible and unmeasured. Wall itself turns over fast: `kDeg 0.085` per step
(`kernel.ts:116`) replaces a tile's wall about every 12 steps. A compartment whose wall decays 1/8 slower
has a net wall growth edge of about 0.0106 per step over its neighbours (*derived*: 0.085 / 8), and all
compartments draw on the same fuel. If that edge turns into carriers spreading and non-carriers shrinking,
it works on a scale of hundreds to a few thousand steps, faster than loss. If it does not, the lattice stays
as it is and nothing grows.

This is a risk, not a proof either way. Ten compartment lives are not too few in themselves (doubling a
kind's odds ten times takes 1% to 91%), and the fusion and fission churn above is larger than the deaths.
It is why stage 0 comes first, measures the one-gene baseline and how fast carriers spread in a full arena,
and stops the line if no payoff makes carriers spread or if genes are not kept once loss is switched on.

## The candidates

| | A. Accessory genes (recommended) | B. Genes that decay into parasites | C. Matching defence genes |
|---|---|---|---|
| **Unit** | One essential core; optional kinds counted when carried | Every kind has a working and a broken form; working forms are counted | One essential core; one defence gene per parasite strain |
| **Gain** | Copy error, core to accessory, per new copy (pass 1, after copying) | Rare event per tile per step, as the parasite origin (`kernel.ts:1001-1014`) | The same rare per-tile event |
| **Loss** | Copy error, accessory to core, per new copy, at the gene's own copy rate | The ladder's mutation to the broken form, which copies twice as fast (`kernel.ts:286-311`) | None declared: only chance loss from a compartment |
| **Parasite** | Free parasite stays at `1e-5` | Removed: broken genes are the parasites | Stays and is split into several strains |
| **Payoff term** | Wall decay, wall synthesis, fuel outflow: three different terms | The same wall terms | The matching strain's copy rate on the tile |
| **Twin's resting count** | 1.03 to 1.06 expected, model bound 1.25 (*derived* below) | Depends on whether the twin keeps its broken forms fast. If it does, the twin carries the same parasite load with no payoff to offset it; if not, it is a milder world | Not derived. Gain with only chance loss has no simple resting level; a slow climb for the whole run is possible |
| **What it borrows** | TRAIT's two starts and twin; ROOM's regime | ROOM's source B | The first rung's parasite |
| **The argument that would kill it** | Carriers do not spread in a full one-gene arena: held but not grown. Or the payoffs push the wall out of the spot regime | The nearest measurement is against it: with every gene essential, mutants that copy faster held three genes at 1/4096 and lost two at 1/256 | A defence pays only where the parasite bites, and the only dose with measured room is one where it barely does |

**A is recommended as the lowest-risk of the three on paper. The stored results do not prove B and C cannot
work.** They are comparative risks:

- **B** is the tidiest idea (each added gene adds its own parasite, so growth has a built-in cost). But its
  loss operator is the one ROOM found harsh: three genes at most at 1/4096, nothing at 1/64 or 1/256
  (*measured*, ROOM RESULTS lines 51-56). Those rows are for essential genes with no accessory payoff, so
  they are a warning, not a ceiling for optional genes. B also needs a twin choice A does not: whether the
  twin's broken forms stay fast. TRAIT's twin made every level copy alike and function fully
  (`kernel.ts:280`, `kernel.ts:307-308`) and held about twice the compartments, though that does not isolate
  which of the two changes did it.
- **C** has functions that differ by construction (each gene fits one strain), and it could grow without a
  fixed top. But at `1e-5` the parasite costs a six-gene world few compartments (26.9 to 32.0 against 30.5 to
  33.7, *measured*, ROOM RESULTS lines 133-134) and a one-gene world about a sixth (105 to 111 against 125 to
  139, table above). At `1e-4`, where it costs a third to a half, 64 sites lose even two essential genes
  (*measured*, ROOM RESULTS lines 40, 42). Splitting the dose over strains divides each gene's payoff again.
  It is worth reopening if A shows growth and the question becomes growth without a fixed menu.

**Not candidates, by the brief's own terms:** several kinds that all add to one term (extra copies of one
function), and one kind with graded levels (the TRAIT ladder under a new name).

## The recommended design in full

### 1. The unit

- **A gene is a template kind with its own function.** Kinds are the core, the three paying accessories and
  the two decoys. The parasite is not a gene.
- **Species layout:** `T[tile * S + s]` with `s = 0` the core, `s = 1..5` the accessory slots, `s = 6` the
  parasite. `S = 7`, under the limit of 17 (`kernel.ts:270`). `genes` stays 1 and keeps its meaning: the
  number of essential templates (`kernel.ts:42-43`).
- **The core stays essential and the others are optional.** Reasons: with no essential gene a compartment
  needs no templates at all and "one gene" means nothing; the one-gene world is the only start that has
  been run and held (table above); and "complete" keeps its meaning unchanged.
- **Carried:** a compartment carries a kind when it has at least `carryMin` copies of it on its tiles.
  **`carryMin` = 8** (*chosen*): four times the two copies a 3 x 3 patch needs for full function (`geneSat`,
  `kernel.ts:59-60`, `kernel.ts:125`), and far above one stray mutant. One formula sets it, once: after
  stage 0a, `carryMin = max(8, ceil(8 x n / 215))`, where `n` is the mean over seeds 1 and 2 of the late
  copies per compartment of the one-gene `GATED_PAR` runs (mean of `rows[].meanCopies` over the late report
  rows). It is then fixed for every later stage.
- **Carriage is a count, not a claim that the gene works everywhere.** The kernel's rule is local: copies
  in a tile's own patch. Eight copies in one corner do not cover a 16-tile compartment, and one central copy
  gives half function over several tiles. So the observer also reports **working cover**: for each paying
  kind, the share of the compartment's tiles on which the kernel's patch rule gives at least half function.
  It is reported beside carriage and is not in the rule.
- **Gene count** `G` of a compartment: the number of paying kinds it carries, the core included (0 to 4).
  **Decoy count** `D`: the number of decoys it carries (0 to 2).
- **Relation to "complete":** complete is unchanged, the core at `completeMin` = 1 copy or more
  (`observe.ts:406-407` with K = 1). A complete compartment can have G = 0 (fewer than `carryMin` core
  copies); that is reported. "Held" is unchanged (`experiments/dropgenes/run.ts:454-456`).
- **Per census:** the mean of `G` over all compartments, and the **carriage** of each kind (the share of
  compartments that carry it). A census with no compartment has no count. **Late** figures are means over
  every census of steps 180,001 to 200,000; a run with an empty late census has no late figure (see the
  pass rule).

### 2. Copying, gain and loss

**Copying is dealt per copy, not per kind.** Today each species on a tile makes its own rounded number of
births, and when free sites or fuel run short the births are clipped in service order
(`kernel.ts:941-956`). Shuffling the order makes species indices fair (today only ladder worlds shuffle,
`kernel.ts:787-800`; the first-rung world serves in index order from a hashed start, channel 540,
`kernel.ts:939-942`), but it does not make copies fair: with 40 core copies, 8 accessory copies and one unit of fuel, the accessory gets the one
birth about a fifth of the time, not a sixth. A rare kind would have a small edge per copy whenever a tile
runs short, in the twin too. So a GROW world copies in two steps:

1. The core and the five slots are **one pool**. Its births `B` are the pool's copies times the rate,
   stochastically rounded with the core's channel `520`, then clipped by free sites and fuel exactly as the
   core's births are today. The pool and the parasite are served in a random order (one hash, a new channel
   `591`).
2. `B` is **dealt among the kinds present in proportion to their copies**: in a shuffled order (the
   ladder's shuffle channels, 542 to 557), each kind takes
   `floor((births left x its copies + r) / copies left)` with `r` a hash draw below `copies left` (new
   channels `620 + s`, one per kind, used for nothing else), and the last kind takes the rest. That is an
   exact rational rounding, so each kind's expected share is its share of the pool's copies (*derived*: by
   induction over the deal), up to the hash's modulo bias, which is under `copies left / 2^32`.

No draw is used twice: the pool's rounding, the order against the parasite, the deal's shuffle and each
share have their own channels. (The first draft of this rule reused channel 520 for the core's share; the
second review showed that would hand the core about three births in four where it should get two.) With
only the core present step 2 draws nothing and step 1 is today's arithmetic.

**Gain and loss** act on the tile straight after its copying, in the place and the way the ladder's
mutation does (`kernel.ts:812-840`, called at `kernel.ts:957`).

- **Gain.** Of the `b` core copies born on the tile this step, `m` = `b x gain` stochastically rounded
  (`dgMulStochQ16`, `kernel.ts:325-329`) are made as an accessory kind. The slot is one hash draw, uniform
  over the five slots, the same for all `m`. Channels: `570` for the rounding (the ladder's mutation
  channel; the two can never be on together) and a new channel `590` for the slot.
- **Loss.** Of the `b` copies of accessory slot `s` born on the tile, `m` = `b x loss` stochastically rounded
  are made as core copies. Channel `570 + s`.
- **Matter.** The `m` copies are already in `T` out of fuel by the copy step (`kernel.ts:950-953`). They only
  move between two entries of `T` on the same tile, `m <= b`, so no count goes below zero and
  `A + F + W + sum T` is untouched, as in the ladder (`kernel.ts:809-810`).
- **Whole-compartment loss** needs no operator: a compartment loses a kind when its last copies decay
  (`kernel.ts:923-932`) or a split deals them unevenly. Both already happen.
- **Rates.** Two pairs, both with gain = loss / 64 (*chosen*: that ratio puts the twin's model bound at
  1.25), both exact in the kernel's 65,536ths:

  | pair | gain per new core copy | loss per new accessory copy | twin relaxes from the all-kinds start in | loss alone cuts a share by e in |
  |---|---|---|---|---|
  | R1 | 1/4096 (16 of 65,536) | 1/64 | 12,450 steps | 3,200 steps |
  | R2 | 1/16384 (4 of 65,536) | 1/256 | 50,000 steps | 12,800 steps |

  (*derived*, calculation below.) Stage 0 picks one by the spread time it measures. They are two points
  (*chosen*: steps of four, as ROOM's rates), not the only rates that could work.
- **What ROOM's ladder rows say about these rates.** Those rows are for mutants that copy twice as fast as
  the gene (`kernel.ts:275-276`), with every gene essential: 1/64 and 1/256 lost two genes, 1/4096 held
  three. They would bound an operator that makes fast copiers (candidate B). Here no mutant copies faster,
  so they do not transfer to either rate. Out of caution only, gain is kept at or under 1/4096, the one
  ladder rate at which anything held.
- **The parasite.** The free parasite stays (`kernel.ts:1001-1014`). At 16 and 32 sites it raises the
  deaths of one-gene compartments from almost none to hundreds (table above), and `1e-5` is where ROOM found room. Its origin must pick a
  **copy**, not a kind: today it picks uniformly among the genes present (`kernel.ts:1005-1010`), which
  would hit a rare kind far more often per copy than the core.

### 3. Payoff and difference

Each paying kind has a function `q` on a tile, from 0 to 1: `min(copies in the 3 x 3 patch, geneSat) /
geneSat`, the core's own rule (`kernel.ts:886-891`). In the integer forms below it is `qQ10`, the same
value times 1024 (0 to 1024, section 8). One strength `s` scales all three payoffs (*chosen* from
{1/16, 1/8, 1/4} by stage 0).

| kind | what it changes | where | integer form |
|---|---|---|---|
| core | wall is made at all | `kernel.ts:976` | unchanged |
| **keeper** | wall decay `W -> A` is slower by `s x q` | `kernel.ts:966` | `kDegQ16 - ((kDegQ16 * red) >>> 10)`, `red = (sQ10 * qQ10) >>> 10` |
| **builder** | wall synthesis `F + 2W -> 3W` is faster by `s x q`, under the existing cap | between `kernel.ts:975` and `:976` | `min(65536, rate + ((rate * red) >>> 10))` |
| **hoarder** | fuel leaves the tile slower by `s x q` | `kernel.ts:1125-1129` | sender's rate `diffFQ16 - ((diffFQ16 * red) >>> 10)` in `diffOut` and in each `diffSend` |
| decoy A, decoy B | nothing | | |

- **How the functions differ.** Each acts on a different transfer in a different place: wall to waste, fuel
  to wall, fuel between tiles. None can do another's job.
- **Extra copies do not count.** The count is by kind, the configuration refuses a paying kind listed
  twice, and each kind's function saturates at two copies in the patch. More copies of the keeper buy no
  more keeping and none of the builder's effect.
- **Not the ladder.** No kind has levels. Every copy of every kind copies at `kRep`, decays and hops alike.
  A genome is a set of kinds present or absent (eight sets of the three), not a position on one line.
- **What stops a cheaper win with fewer genes.**
  1. Saturation, as above: a one-accessory compartment cannot reach a second payoff by holding more of the
     first.
  2. **No payoff acts on a template term.** Sites (`kernel.ts:934-935`), template decay (`kernel.ts:926`),
     copy rate (`kernel.ts:945-946`) and hops (`kernel.ts:1152-1160`) are left alone, because a compartment
     with fewer kinds already has more of each of those per kind. A payoff there would be won more cheaply
     by not carrying the gene.
  3. The payoffs act on the tile's own wall and fuel, not on a pool that spreads. **They are local, not
     private.** Function reads a 3 x 3 patch, not compartment membership, so copies in a touching
     compartment or in the halo between two can switch a payoff on for tiles of a compartment that has
     none of that kind, and the wall and fuel it changes move on afterwards. A neighbour can benefit. How
     much is not known; the gate keeps copies inside, but the patch rule reads across an edge. A light gene was
     considered and dropped: light makes fuel from waste at 0.026 per step in dilute tiles
     (`kernel.ts:903-910`, `kernel.ts:114`) while waste leaves the tile at 0.44 (`diffA` in this regime), so
     most of what a light gene made would feed the neighbours.
  4. A paying kind that earns nothing more once the others are present has no payoff to hold it against
     loss, and the decoys show what loss alone does in the same compartments. The pass rule counts a kind
     only if it is carried well above the decoys (below). That is a test of enrichment, not proof that the
     kind's own function is what keeps it.
- **What the payoff is not claimed to be.** All three raise wall economy, so they are different means to one
  end, as genes are. Whether each one pays a compartment, net of the sites it takes, alone or beside the
  others, is not known. Stage 0 measures the first. The per-kind test in the pass rule reads enrichment
  beside the others; only a knock-out (the same world with one kind's payoff switched off) would show that
  kind's own contribution, and that is a follow-up to a pass, not part of this screen.
- **The risk in the payoffs themselves.** The wall chemistry makes compartments only in a narrow regime:
  `kDeg 0.085` gives spots, and `kDeg 0.060` with other diffusion gave travelling rings
  (`kernel.ts:97-98`). A keeper at strength 1/4 takes `kDeg` to 0.064 on its tiles (*derived*: 0.085 x
  0.75). Stage 0 therefore checks that a world carrying all three kinds still has compartments, and takes
  the smallest strength that works.

### 4. The cost side and the two ceilings

- **Where the added kinds fit.** The 64 sites of a full tile are one pool for all seven species
  (`kernel.ts:934-935`). A tile holds about 25 copies in this regime (*measured*, above), so a 3 x 3 patch
  holds about 225 (*derived*). A kind needs 2 of them for full function, under 1%. Six kinds need about 5%.
- **ROOM's cost does not carry over one for one.** ROOM's fall in compartments was measured with every gene
  essential, where a compartment that loses any gene dies. Here it dies only without the core. ROOM's
  figure is the cost in the worst case, six kinds at equal shares: each then has about 4.2 copies per tile
  (*measured* for six genes, ROOM RESULTS line 180), about 38 in a patch against the 2 needed, in
  compartments of 16 tiles (*measured*, line 178). What optional kinds cost is not measured.
- **Ceiling one, the menu: 4.** Only three paying kinds are offered. This is the ceiling the design expects
  to meet first. **A count that rests at 4 has reached the top of the menu. It says nothing about how far a
  genome could grow.** It is named apart in the outcomes.
- **Ceiling two, the sites.** ROOM held six essential kinds at 64 sites and not eight (*measured*, ROOM
  RESULTS lines 78-80). This design has six template kinds, the same number, with one essential. Sites are
  not expected to bind below the menu. If the count rests under 4, the per-kind carriage and stage 0 say
  whether one kind does not pay or whether loss and selection balance below full carriage, as TRAIT's
  ladder rested short of its top.
- **More slots later.** The species limit allows 15 accessory slots (1 + 15 + 1 = 17, `kernel.ts:270`). A
  longer menu is a later step, and it needs more site room than ROOM has shown.

### 5. The neutral twin

**What it is.** The same kernel path with payoff strength 0: the same six kinds in the same slots, the same
gain and loss, the same sites, seeds, starts, physics, parasite dose, observer and thresholds.

**What it must share with the live arm:** everything above, and in particular the code path. The twin is
not a separate branch; the three payoff lines run with a zero in them. So any bias in the operators is in
both arms.

**What it must not share:** the payoffs, and nothing else. It is its own run, not a readout of the live
run. The decoys are the control that lives inside the live world; the twin is the control that has no
payoff anywhere. Both are needed, because the live world may have fewer compartments and faster turnover
than the twin, as in TRAIT.

**What the derivation needs from the kernel.** It assumes every gene copy, of any kind, has the same
chances. Four rules give that, and three of them are changes (all in the list in section 8):

1. Births dealt per copy (section 2). Without it a rare kind gains per copy whenever a tile runs short.
2. Parasite origin by copy, not by kind (section 2).
3. A shuffled order for the deal and for pool against parasite. The first-rung kernel serves in index order
   from a hashed start (`kernel.ts:939-942`), which favours low indices (`kernel.ts:771-781`).
4. Decay and hops already treat each species' copies at one rate with unbiased rounding and no clipping by
   another species (`kernel.ts:926-927`, `kernel.ts:1160-1161`).

**Derivation of the resting count, before any run.** Follow a gene copy's line of descent back: at each
copying its kind changes as a chain on the core and five slots, core to slot `j` with chance
`u = gain / 5`, slot to core with chance `v = loss`. Under the four rules the share of gene copies in slot
`j` rests at `u / (v + 5u)` = **0.0031** (*derived*).

- **Drift up from one gene.** From the core-only start the share rises toward 0.0031 and, in expectation,
  does not pass it. With `n` copies per compartment a slot has `0.0031 n` copies per compartment on average:
  0.66 at `n` = 215.
- **A bound on the expected count.** The chance that a compartment holds 8 or more copies of a slot is at
  most its mean copies over 8 (Markov's inequality): 0.083 at `n` = 215. Three paying slots give an expected
  gene count of **at most 1.25**, and a decoy count of at most 0.17. This holds for any spread of copies
  among compartments, **given** that mean.
- **What the bound does not cover.** It is a bound on an expectation, not on one run's late mean (which
  averages 400 censuses of some tens of compartments, so it should sit close). And the mean itself rests on
  two things that are not exactly true: the core is essential, so a patch short of core makes less wall and
  holds fewer copies of everything; and the observer counts only copies on compartment tiles
  (`observe.ts:245-264`), which is a selection on where copies sit. **The direction of both is unknown.**
  Core function depends on the number of core copies in a patch, not on the core's share, so a patch can
  hold more core and more accessories than its neighbour, and survival or the wall threshold could then
  enrich accessory-bearing patches as easily as thin them. **So 1.25 is a model bound, not a guarantee, and
  the twin is run to check it.**
- **The 215 is borrowed.** It is the two-gene figure at fuel only, 64 sites (211 to 216, *measured*, ROOM
  RESULTS line 164). No one-gene run exists in this regime. Over 150 to 300 copies the bound is 1.17 to
  1.35. Stage 0a measures the one-gene figure and sets `carryMin` by the formula in section 1, which keeps
  the bound at 1.25 for that figure. The twin's own copies per compartment are reported at stage 1 and the
  bound is recomputed with them.
- **The expected value.** In a well-mixed pool the carried chance per slot is 0.010 to 0.019, a gene count
  of **1.03 to 1.06** (R1 and R2 at 215 copies; an approximation, see the script's header).
- **What loss of whole compartments does.** In the ideal case a compartment that dies takes its copies with
  it whatever kinds they are, so the mean share does not move. What turnover changes is the spread: the
  arena is refilled by the survivors' splits, so each compartment's copies descend from fewer ancestors. A
  smaller ancestral pool puts the same mean into fewer compartments that each hold more: the carried chance
  **falls**, to 0.004 to 0.006 at a tenth of the pool (gene count 1.01 to 1.02).
- **Site cost.** Accessory copies take sites and pay nothing. Where sites are short that is a cost to the
  patch, which would push the twin down; it is not derived and is small while the core has its two copies
  per patch.
- **From the all-kinds start.** Each slot starts at a share of 1/6 and falls to twice its resting share in
  12,450 steps (R1) or 50,000 steps (R2): before the late window in both.

So the twin is expected at **1.03 to 1.06**, with a model bound of **1.25** (1.35 at the top of the range of
copies). The pass rule puts its thresholds above the bound, and a twin above 1.5 is its own failing outcome.

**The calculation** (`runs/grow/calc/twin.py`; `runs/` is not in git, so it is copied here in full):

```python
# Calculation, not a result. Nothing here runs the kernel or a world.
# Neutral twin, ideal case: every copy of every kind has the same chances of being copied, decaying and moving.
# A newborn core copy becomes slot j with chance u = gain / M (M slots); a newborn slot copy becomes core with
# chance v = loss. Along a line of descent the kind is then a chain on core + M slots whose resting share per
# slot is u / (v + M u). The Moran chain below is an approximation: it lumps the other slots with the core
# (its own resting mean is u / (u + v), about 1% higher) and has one well-mixed pool of N copies, no space.
from math import ceil, exp, log
def stationary(N, u, v):
    up = lambda k: ((N - k) / N) * ((k / N) * (1 - v) + ((N - k) / N) * u)
    dn = lambda k: (k / N) * (((N - k) / N) * (1 - u) + (k / N) * v)
    w = [1.0]
    for k in range(N):
        w.append(w[-1] * up(k) / dn(k + 1))
    s = sum(w)
    return [x / s for x in w]
M, MF, TAU, GEN = 5, 3, 8, 50          # slots, paying slots, carry threshold, steps per copy generation (1 / kDecT)
for name, gain, loss in (("R1", 1 / 4096, 1 / 64), ("R2", 1 / 16384, 1 / 256)):
    u, v = gain / M, loss
    pi = u / (v + M * u)
    print(f"{name}: gain {gain:.3g}, loss {loss:.3g}, resting share per slot {pi:.5f}")
    for nbar in (150, 215, 300):
        b = nbar * pi / TAU                # Markov: P(copies >= TAU) <= E[copies] / TAU
        print(f"   {nbar} copies per compartment: {nbar * pi:.2f} copies per slot; bound: carried <= {b:.3f} per slot, "
              f"gene count <= {1 + MF * b:.2f}, decoy count <= {(M - MF) * b:.2f}")
    for N in (215, 53, 21):
        p = stationary(N, u, v)
        carry = sum(p[max(1, ceil(N * TAU / 215)):])
        print(f"   well-mixed pool of {N:3d} copies: carried {carry:.4f} per slot, gene count {1 + MF * carry:.3f}")
    t, x = 0, 1 / 6
    while x > 2 * pi:                    # every slot at share x, core at 1 - M x: x' = x (1 - v) + (1 - M x) u
        x = x * (1 - v) + (1 - M * x) * u; t += 1
    print(f"   start with every slot (share 1/6): down to twice the resting share after {t} generations = {t * GEN} steps")
    print(f"   loss alone: a slot's share falls by e every {GEN / v:.0f} steps")
    for life in (16000, 21000):
        print(f"   over one compartment life of {life} steps a slot's share is multiplied by {exp(-life * v / GEN):.4f}")
print("compartment life at one gene, mutPar 1e-5: 50000 * 105 / 327 =", round(50000 * 105 / 327), "to 50000 * 111 / 267 =", round(50000 * 111 / 267), "steps")
print("keeper's edge in net wall growth per step, kDeg 0.085:", [round(0.085 * s, 4) for s in (1 / 16, 1 / 8, 1 / 4)])
```

```text
R1: gain 0.000244, loss 0.0156, resting share per slot 0.00308
   150 copies per compartment: 0.46 copies per slot; bound: carried <= 0.058 per slot, gene count <= 1.17, decoy count <= 0.12
   215 copies per compartment: 0.66 copies per slot; bound: carried <= 0.083 per slot, gene count <= 1.25, decoy count <= 0.17
   300 copies per compartment: 0.92 copies per slot; bound: carried <= 0.115 per slot, gene count <= 1.35, decoy count <= 0.23
   well-mixed pool of 215 copies: carried 0.0190 per slot, gene count 1.057
   well-mixed pool of  53 copies: carried 0.0101 per slot, gene count 1.030
   well-mixed pool of  21 copies: carried 0.0064 per slot, gene count 1.019
   start with every slot (share 1/6): down to twice the resting share after 249 generations = 12450 steps
   loss alone: a slot's share falls by e every 3200 steps
   over one compartment life of 16000 steps a slot's share is multiplied by 0.0067
   over one compartment life of 21000 steps a slot's share is multiplied by 0.0014
R2: gain 6.1e-05, loss 0.00391, resting share per slot 0.00308
   150 copies per compartment: 0.46 copies per slot; bound: carried <= 0.058 per slot, gene count <= 1.17, decoy count <= 0.12
   215 copies per compartment: 0.66 copies per slot; bound: carried <= 0.083 per slot, gene count <= 1.25, decoy count <= 0.17
   300 copies per compartment: 0.92 copies per slot; bound: carried <= 0.115 per slot, gene count <= 1.35, decoy count <= 0.23
   well-mixed pool of 215 copies: carried 0.0096 per slot, gene count 1.029
   well-mixed pool of  53 copies: carried 0.0052 per slot, gene count 1.016
   well-mixed pool of  21 copies: carried 0.0040 per slot, gene count 1.012
   start with every slot (share 1/6): down to twice the resting share after 1000 generations = 50000 steps
   loss alone: a slot's share falls by e every 12800 steps
   over one compartment life of 16000 steps a slot's share is multiplied by 0.2865
   over one compartment life of 21000 steps a slot's share is multiplied by 0.1939
compartment life at one gene, mutPar 1e-5: 50000 * 105 / 327 = 16055 to 50000 * 111 / 267 = 20787 steps
keeper's edge in net wall growth per step, kDeg 0.085: [0.0053, 0.0106, 0.0213]
```

### 6. The pass rule

**Arms and starts.** Each seed has four runs:

| key | payoffs | founders |
|---|---|---|
| `LIVE_ONE` | on | core only: G = 1, D = 0 |
| `LIVE_ALL` | on | every kind, two copies each per wall tile: G = 4, D = 2 |
| `TWIN_ONE` | off | core only |
| `TWIN_ALL` | off | every kind |

Founders are the usual grid of 16 spots with two copies per kind per wall tile
(`experiments/dropgenes/run.ts:121-139`).

**Readings for one run.** Late figures are means over the 400 censuses of steps 180,001 to 200,000;
"before" figures are the same over steps 160,001 to 180,000.

- `c(k)`: late carriage of kind `k`, the share of compartments that carry it. `c_dec`: the larger of the
  two decoys' carriage.
- A paying accessory kind is **enriched in a run** when `c(k) - c_dec` is at least **0.25** there
  (*chosen*: the decoys' model bound is 0.12 per slot at the top of the range, so 0.25 above the decoys in
  the same compartments is twice that). It is **selected** on a seed when it is enriched in **both** live
  runs.
- **Selected count** of a live run: `G* = c(core) + sum of c(k) over the selected kinds`. This is the mean
  number of selected kinds a compartment carries. A kind that is not selected adds nothing, however widely
  it is carried. The pass conditions read `G*`.
- **Own count** of a live run: `G' = c(core) + sum of c(k) over the kinds enriched in that run`. It is used
  only to name the ways of failing, where the two starts disagree about which kinds are kept.
- **Sound run:** it reached step 200,000; every census of both windows has at least one compartment; the
  last census has at least 10; and it is held by the existing rule. A run that is not sound has no figures.
- **Twin count:** the plain late mean of `G` over all three paying slots. That is the largest count the
  twin could be given, so every comparison favours the twin.

| condition | for one seed, all of | what it rules out |
|---|---|---|
| **Sound** | all four runs are sound | a count read from a dying or dead world (the held rule alone is a late average, `experiments/dropgenes/run.ts:439-456`) |
| **Rises** | `G*(LIVE_ONE)` is at least **2.0** (*chosen*: the start is 1.0 by construction, and 2.0 is 0.65 above the twin's model bound at the top of its range) | a count that only drifts up |
| **Stays** | in **both** live runs `G*` and its "before" value differ by at most **0.25**; `G*(LIVE_ALL)` is at least 2.0; the two late values differ by at most **0.5** (*chosen*: half a gene) | a count still moving in either start; a level that depends on the start |
| **Above the twin** | both twin counts are at most **1.5** (*chosen*: 0.15 above the bound at 300 copies). With "rises" and "stays" this puts both live values at least 0.5 above the twin | mutation and drift as the cause |
| **Decoys stay low** | `c_dec` is at most **0.25** in both live runs, so the mean decoy count is at most 0.5 | a world where whatever is carried rides along |

**Over seeds.** A screen cell passes when at least **3 of 4** seeds meet every condition (*chosen*: the
rule every earlier line used). A later confirmation needs 3 of 4 in each of two blocks of four unseen seeds.
The ceiling flag's 3.75 is *chosen*: within a quarter of a gene of the four offered. The windows are
TRAIT's: the last tenth of the run for late figures, and for the response reading the 50 windows of 2,000
steps in the second half (`docs/droplet-genes-trait-2026-11-21/PLAN.md:192-194`).

**Outcome names.** Exactly one applies, read in this order:

| name | rule (seeds 1 to 4) |
|---|---|
| **Technical stop** | a non-zero residual, a missing run, or a stage 0 technical stop |
| **Collapse** | on at least 2 seeds a live run is not sound while the twin with the same start is |
| **Twin not valid** | on at least 2 seeds a twin run is not sound |
| **Twin rises too** | a twin count is above 1.5 on at least 2 seeds |
| **Free riders** | `c_dec` is above 0.25 in a live run on at least 2 seeds |
| **Grown** | at least 3 seeds meet every condition, and the mean of `G*(LIVE_ONE)` over them is below 3.75 |
| **Grown, at the ceiling of the menu** | the same, with that mean at 3.75 or more. A pass that says nothing about growth past four kinds |
| **Kept but not gained** | on at least 2 seeds the own count `G'(LIVE_ALL)` is at least 2.0 and `G'(LIVE_ONE)` is under 2.0. Where `G'(LIVE_ONE)` is above its "before" value by more than 0.25 it is reported as **still rising** |
| **Held but not grown** | on at least 2 seeds both own counts are under 2.0 |
| **Risen, not settled** | on at least 2 seeds both own counts are at least 2.0 and the seed still fails (the starts keep different kinds, or "stays" fails) |
| **Mixed** | none of the above |

**What a pass says, and what it does not.** "Grown" says: from one gene, the mean number of selected kinds
per compartment rose to at least 2, rests there from both starts, and sits above a twin that stayed near 1;
and each kind counted is carried by at least a quarter more of the compartments than a decoy with the same
gain, loss and sites in the same world. That is enrichment of the paying kinds over the decoys. It does not
by itself say **how** the kinds are kept, and it does not show that each counted kind is kept by its own
function: a kind could still ride above the decoys with the others. Showing that needs a knock-out run per
kind after a pass.

**The claim "kept by selection between compartments"** needs one more reading, reported beside the outcome
and required only for that wording: the response check TRAIT used (`observe.ts:760-822`) with gene count as
the trait. The "between" term, mean over the 50 windows ending at steps 102,000 to 200,000, all 50 present
and finite, is positive in both live runs and above its value in both twin runs of the seed, on 3 of 4
seeds.

**Also reported:** working cover per kind; compartments, copies per compartment and parasite share; the
twin's bound recomputed with its own copies per compartment.

**How the two traps are closed on paper.**

- *The twin grows too.* The twin's resting count is derived at 1.03 to 1.06 with a model bound of 1.25, and
  the kernel rules that derivation needs are in the changes list. The twin is run from above as well as
  below, so a twin that fails to come down is seen. The live threshold sits above the bound, and "twin
  rises too" is its own outcome.
- *Hitchhiking.* A kind that does nothing has a control in the same compartments: the decoys, with the same
  gain, loss, sites and copy rate. A paying kind is counted only if it is carried well above them, in both
  starts. If the decoys themselves are widely carried the outcome is "free riders". The all-kinds start
  puts both decoys in every founder, so they must be lost from above while paying kinds are kept. What this
  closes is the earlier failure, a gene that did nothing and rose anyway. What it leaves open is a paying
  kind that the others make redundant and that still rides above the decoys; the knock-out follow-up is
  the test for that.

### 7. The screen plan

**Regime** (inside ROOM's window, as the brief asks):

| | | basis |
|---|---|---|
| physics | fuel only: `diffT 0.1`, `diffF 0.6`, `diffA 0.44`; the rest `defaultDropGenesConfig()` | ROOM's frozen regime: more compartments than `LARGE` at every K at 64 sites (*measured*, ROOM RESULTS lines 160-165) |
| sites | `capPerTile 64` | the only site count at which ROOM held six kinds |
| parasite | free, `mutPar 1e-5` | the only dose with room for more than three genes |
| gate | on | the gate was needed at six genes in ROOM; ungated is a reported arm |
| arena, horizon | 64 x 64, 200,000 steps, census every 50, report row every 2,000 | every earlier line |
| seeds | **1 to 4 only** | a screen on seen seeds |

This rests on ROOM, which is a screen on seen seeds with every gene essential, and on no one-gene run at
all. That is why stage 0a exists.

**Every run of every stage is gated, at fuel only, 64 sites and `mutPar 1e-5`, unless it says otherwise.**

**The numbers in the stages below are all *chosen*,** for these reasons. Horizons: 50,000 steps is the
length of ROOM's and the first rung's screens and of every stored one-gene run; 20,000 is enough to see
whether compartments exist, as TRAIT's 8,000-step monocultures were. "At least 10 compartments" is the
held rule's bar. "Twice the area" and "90% of the late mean" are round margins for "still spots" and
"arena full". A carrier share of 0.75 is halfway from the starting half to all; 0.9 held for 2,000 steps
(40 censuses) is "nearly all, and not a flicker". The 3,200 and 12,800 steps are the two loss rates' decay
times (*derived*, section 2). The cap of 7.0 million steps is the plan's upper bound rounded up.

**Stage 0a: the one-gene baseline. Needs no new code.** Today's kernel with `--genes 1 --caps 64`, fuel
only, arms `GATED_PAR` (`1e-5`) and `GATED_CLEAN`, seeds 1 and 2, 50,000 steps: 4 runs. Read: held, late
compartments, copies per compartment, deaths, fissions, fusions, parasite share, and the step at which the
compartment count first reaches 90% of its late mean.

- **Stop** if `GATED_PAR` is not held on either seed: the regime does not hold one gene.
- `carryMin` is set by the formula in section 1 and fixed.
- The compartment life (50,000 x compartments / deaths) is recorded beside the 16,000 to 21,000 steps above.

**Stage 0b: does a full genome still make compartments?** New kernel, gain and loss 0, every founder with
the core and the three paying kinds, strengths 1/16, 1/8, 1/4, seeds 1 and 2, 20,000 steps: 6 runs.

- A strength **keeps the regime** if on both seeds the late tenth has at least 10 compartments and their
  mean area is at most twice stage 0a's at the same step.
- **Stop** if no strength keeps the regime.

**Stage 0c: do carriers spread in a full arena?** Gain and loss 0. Every founder carries the core only, as
in stage 0a. At step 10,000 (*chosen*: after the arena is full; a technical stop if the compartment count
then is under 90% of stage 0a's late mean) the runner adds a test set, two copies per kind per wall tile,
to the compartments whose centre lies on the dark squares of a 16-tile chequerboard, about half of them,
taking the matter from those tiles as seeding does (`kernel.ts:677-681`). Runs go to step 50,000.

- Test sets: keeper, builder, hoarder, all three, at each of the three strengths; one decoy; and all three
  at strength 0. Seeds 1 and 2: 28 runs. The last two sets are the controls: they have the same added copies
  and no payoff.
- Read through time: the share of compartments that carry the whole test set (**carrier share**, about 0.5
  just after the addition, reported); and three counts that tell the routes apart, by the tracker's line of
  descent from the compartments at step 10,000: carriers descended from carriers, carriers descended from
  non-carriers (they acquired the set by exchange or fusion), and non-carriers descended from carriers
  (they lost it).
- A set **pays** at a strength if on both seeds the carrier share is at least 0.75 over the late tenth
  **and** the matching control's is under 0.75.
- **What "pays" means here.** Carriage spread further than in the matching no-payoff control. Because a
  payoff reads a 3 x 3 patch and not compartment membership (section 3), it does not by itself show that
  carriers displaced non-carriers through a benefit to their own compartment; the three counts by line of
  descent are the reading for that, and they are approximate.
- **The assay is uninformative, and the line stops for a redesign of the assay,** if a control reaches 0.75
  on both seeds. With loss off, ordinary exchange between touching compartments can spread a marker that
  pays nothing; that is not a fault in the kernel, but then the assay cannot show a payoff.
- **Strength:** the smallest that keeps the regime and at which at least two of the three single kinds pay.
- **Stop** if at no such strength two kinds pay: the payoffs do not make carriers spread.
- **Spread time** `T_s`, for the all-three set at the chosen strength: steps from the addition to the first
  census after which the carrier share stays at 0.9 or more for 2,000 steps. It cannot be negative. It is a
  spread time by every route. The three counts above say roughly how much of it is lines of carriers
  replacing lines of non-carriers; the tracker follows the largest overlap, loses a line absorbed in a
  fusion and has orphans (`observe.ts:753-779`), so the split is approximate and those are reported.
- If the carrier share never holds 0.9, `T_s` has no value and is reported as "not reached"; a set can pay
  (0.75) without it.
- **Loss rate to try first** (a rule of thumb that only orders the two rates; `T_s` is a time with loss
  off, the other a decay time, so it is not a measurement of selection against loss): R1 if `T_s` is at
  most 3,200 steps on both seeds; otherwise R2, also when `T_s` was not reached. It stops nothing. **Stage
  0d, which runs with loss on, is what decides whether a rate is viable.**

**Stage 0d: are genes kept against loss?** Loss at the chosen rate, gain 0, every founder with every kind,
`LIVE` and `TWIN`, seeds 1 and 2, 50,000 steps: 4 runs.

- **Go on** only if on both seeds the live late `G` is at least 2.0 and the larger decoy carriage is at
  most 0.25.
- If that fails at R1, repeat once at R2. If it fails at R2 (tried first or second), **stop**: the
  prediction for stage 1 is "held but not grown". R1 is not tried after R2 fails: it loses genes faster.

**Stage 1: the screen.** Chosen strength and rate pair. `LIVE_ONE`, `LIVE_ALL`, `TWIN_ONE`, `TWIN_ALL`,
seeds 1 to 4, 200,000 steps: 16 runs. The outcome is named from these. A kind that did not pay at stage 0c
stays on the menu; whether it is counted is decided by the per-kind test, not by stage 0.

**Reported arms, cut first if the budget runs short, in this order:**

1. `LIVE_ONE` ungated, seeds 1 to 4. The gate is an option, not the centrepiece. ROOM's ungated six-gene
   runs ended by step 8,900 at this dose, so these are expected to be short.
2. `LIVE_ONE` with no parasite, seeds 1 to 4. Says whether the parasite's turnover is needed.

**Budget.** ROOM's conversion is 350 steps per second of one core
(`docs/droplet-genes-room-2026-11-22/PLAN.md:275-277`); its six-gene runs at 64 sites took 417 to 523
seconds per 200,000 steps, four at a time (same file, lines 541-542). Seven species here against seven
there.

| stage | runs | steps, upper bound |
|---|---|---|
| 0a baseline | 4 | 0.20 million |
| 0b regime | 6 | 0.12 million |
| 0c spread | 28 | 1.40 million |
| 0d kept against loss (twice if R1 fails) | 4 or 8 | 0.40 million |
| 1 the screen | 16 | 3.20 million |
| reported arms | 8 | 1.60 million |
| **total** | **66 or 70** | **6.92 million** |

**Cap: 7.0 million steps, 5.6 core-hours** at 350 steps a second (*derived*: 7.0e6 / 350 / 3,600). Stage 0
alone is at most 2.12 million steps, 1.7 core-hours, and 0a is ten minutes of one core. At four runs at a
time stage 1 is about 35 minutes of wall time on a free machine (*derived* from the 417 to 523 seconds).

**Unseen seeds for a later confirmation: 49 to 56**, in two blocks (49 to 52, 53 to 56). Basis: no run file
under any checkout's `runs/dropgenes` is named for a seed other than 1 to 16 and 25 to 32 (checked by file
name on 2026-11-22; the reviewer checked file names and parsed records in nine run folders and found none
either). Seeds 17 to 24, 33 to 40 and 41 to 48 are reserved and are not used anywhere in this plan. A
confirmation would run the four stage 1 arms at the frozen strength and rate pair: 16 runs and 3.2 million
steps per block.

### 8. Kernel constraints

**New keys, all optional and absent from `defaultDropGenesConfig()`** (`kernel.ts:100-130`):

| key | meaning |
|---|---|
| `growKinds` | one entry per accessory slot: `'keeper'`, `'builder'`, `'hoarder'` or `'none'` (a decoy). Its length is the number of slots. Absent: GROW is off |
| `growStrength` | payoff strength `s`, 0 to 0.5 |
| `growGain`, `growLoss` | chance per new core copy, per new accessory copy |
| `growNeutral` | the twin: strength read as 0 on the same path |

**With the keys absent the kernel is unchanged bit for bit.** Every new line is behind one flag that is
false without `growKinds`, as the ladder and the linked blocks are (`kernel.ts:852-853`). The species count
(`kernel.ts:248`) keeps its two existing cases. The pinned digests and every existing test are untouched.

**A tie to pinned behaviour.** A GROW world with gain 0, loss 0, no accessory copy, `mutPar 0` **and no
parasite copy at the start** must equal the first-rung one-gene world in `A`, `F`, `W` and the core's column of `T`, step for step. On paper it
does: with only the core present the pool is the core and draws on the core's channel 520, the deal, its
shuffle and the order against the parasite draw nothing that is used, decay and hops keep channels 500 and 600, and every payoff line adds or subtracts
zero. The tie is limited to that case: `mutPar 0` stops new parasites but not ones already there, and with a
parasite present the two worlds part, because today's one-gene world orders core and parasite by channel
540 modulo 2 (`kernel.ts:939-942`) where GROW uses 591, and the parasite's decay, copy and hop channels
move with its index (1 today, 6 here). The ladder is tied to the pins the same way (`docs/droplet-genes-trait-2026-11-21/PLAN.md:69-71`).
This becomes a test when the kernel is built; it is not verified here.

**Refusals.** `growKinds` with `linked` or with `ladderLevels`: refused, as the ladder refuses `linked`
(`kernel.ts:297`). `genes` other than 1: refused. More than 15 slots: refused (`genes + slots + 1 <= 17`,
`kernel.ts:270`). A paying kind listed twice: refused (two copies of one function). A gain or loss above 0
whose stored form, `round(rate x 65536)` (`kernel.ts:171-173`), is 0: refused, as the ladder does at
`kernel.ts:300`. The plan's four rates are exact multiples of 1/65536.

**Arithmetic, all integer.**

- `qQ10` is `floor(1024 * min(patch, geneSat) / geneSat)`, at most 1024, as the core's (`kernel.ts:891`). Patch
  sums are below 2^30 (`kernel.ts:192-194`).
- `sQ10 = round(s * 1024)`, at most 512. `red = (sQ10 * qQ10) >>> 10`, at most 512; the product is at most
  2^19.
- Keeper: `kDegQ16 * red` is at most 2^16 x 2^9 = 2^25. The result lies between half of `kDegQ16` and
  `kDegQ16`, inside the range `dgMulStochQ16` is defined for (`kernel.ts:324`).
- Builder: applied to the rate after its cap at 65,536 (`kernel.ts:975`) and capped again, so the products
  at `kernel.ts:976-978` see the same range as today. `rate * red` is at most 2^25. **Nothing can exceed the
  existing cap**, so the builder acts only where `kSyn x wall^2` is under 1, and the one-gene baseline is
  not changed. Raising `geneQ` above 1024 instead would overflow those products and is not done.
- Hoarder: `diffFQ16 * red` is at most 2^25. The sender's rate is used in `diffOut` and in all four
  `diffSend` calls for that sender. Their sum equals `diffOut` for any rate (`kernel.ts:331-357`), so fuel
  is conserved exactly.
- Pooled copying: the pool's copies are below 2^30; its births are clipped to free sites and fuel as now
  (`kernel.ts:948-949`), so `B` is at most the tile's sites, 4,096 (`kernel.ts:223-225`). The deal's
  `births left x copies + r` is below 2^12 x 2^30 + 2^30, exact in the reference's number type (a 32-bit
  port needs a wide multiply here); each share is at most the births left, and the shares sum to `B`.
- Gain and loss: `m <= b` as in the ladder (`kernel.ts:824-826`). Slot choice `hash % 5` is biased by less
  than 5 / 2^32.
- Sites (`kernel.ts:934-935`) and the copy rate per copy (`kernel.ts:945-946`) are not touched by any
  payoff.
- **Hash channels.** Existing: 10, 20, 40, 100, 101, 200, 201, 500 + s, 520 + s, 540, 542 to 557, 560, 561,
  570 + s, 600 + s, and 20000 up for linked (`kernel.ts:265-269`, `kernel.ts:408-421`). GROW uses 500 + s
  and 600 + s as now; 520 for the pool's births and `520 + parasite index` (526 with five slots) for the parasite's, as now (521
  to 525 and 527 to 536 are unused in a GROW world); the ladder's 542 to 557 for the
  deal's shuffle and 570 + s for mutation (never on together with the ladder); 560 and 561 for the parasite
  origin; and new channels **590** (gain slot), **591** (pool against parasite) and **620 + s** (each
  kind's share of the deal; 620 to 636, above the hops' 600 to 616).
- **Conservation.** Gain and loss relabel copies inside `T`. The deal splits births already paid for in
  fuel. The payoffs change the size of transfers that already conserve (`W -> A`, `F -> W`, `F` between
  tiles). Nothing new moves. The residual stays exactly 0 and the tests check it at every step, as the
  ladder's do.

**Changes the recommended design needs, by function. None is made in this stage.**

Kernel (`apps/lab/src/dropgenes/kernel.ts`):

| what | where |
|---|---|
| The five config keys | after the ladder keys, `kernel.ts:64-74` |
| `dgGrowTables(cfg)`: validation, refusals, packed fields | beside `dgLadderTables`, `kernel.ts:286-311`; fields in `PackedDropGenesParams`, `kernel.ts:132-169` |
| Species count `genes + slots + 1` when GROW is on | `kernel.ts:248` |
| Per-tile arrays: one function array per paying kind, one fuel outflow rate | constructor, `kernel.ts:548-587` |
| `seedGrow(perKind, slots, minWall, tiles?)`, also used for stage 0c's addition. `seedTemplates` gives every species past the genes the parasite's amount (`kernel.ts:673`) and cannot seed slots | beside `seedTemplatesAtLevel`, `kernel.ts:693-712` |
| Pass 0: function of each paying kind by the core's patch rule; the hoarder's rate per tile | after the core's loop, `kernel.ts:859-894` |
| Copying: one pool for core and slots, births dealt per copy in a shuffled order; pool against parasite in a random order; the parasite alone at `kRepPar` (today every species past the genes gets it, `kernel.ts:945`) | `kernel.ts:939-956`, using the shuffle of `kernel.ts:787-800` |
| Tally of copies born per kind, then `growMutateTile` | `kernel.ts:954`, `kernel.ts:957`, modelled on `kernel.ts:812-840` |
| Keeper | `kernel.ts:966` |
| Builder | between `kernel.ts:975` and `kernel.ts:976` |
| Parasite origin: parasite index `genes + slots`; pick a copy, not a kind | `kernel.ts:1003-1013` |
| Hoarder | `kernel.ts:1125-1129` |
| Untouched: light, decay, sites, hops, the wall bound, passes 2 and 3 | `kernel.ts:903-910`, `:923-935`, `:1016-1099`, `:1142-1167` |

Observer (`apps/lab/src/dropgenes/observe.ts`):

| what | where |
|---|---|
| `Compartment` gains `geneCount`, `decoyCount`, `carried` (one flag per kind) | `observe.ts:12-25` |
| Tracker options: which species are slots, which pay, `carryMin` | `observe.ts:119-130`, constructor `observe.ts:211-227` |
| Fill the new fields from the copies already summed; `complete` is unchanged | `observe.ts:263-264`, `observe.ts:406-419` |
| `parasiteShare` reads index `genes`; callers must pass `genes + slots` | `observe.ts:507-511`; `experiments/dropgenes/run.ts:250`, `:263`; `viewer-core.ts:236` |
| New readouts: mean gene count, compartments at each count 0 to 4, carriage per kind, working cover per kind | beside the ladder readouts, `observe.ts:588-649` |
| Gene count as the trait of the response check and the heredity readouts (no change to them) | `observe.ts:561-586`, `observe.ts:760-822` |
| Stage 0c: carriers by line of descent from a marked census (the response check's ancestor map does this) | `observe.ts:760-779` |

Runner and summariser (later; listed so nothing is forgotten): founders by kind, stage 0c's addition at a
set step, and the late and "before" windows with every census present
(`experiments/dropgenes/run.ts:121-139`, `:439-456`); the arms (`experiments/dropgenes/sweep.ts:23-30`); a
summariser that refuses a partial directory and computes the per-kind test, as TRAIT's does for its rule.

**What the lab page needs from the observer (step 3), without designing the page:** for every compartment
its `geneCount` and its `carried` flags, beside the id and centre it already has (`observe.ts:12-25`); the
names and functions of the slots from the configuration; and per census the mean gene count, the number of
compartments at each count and the carriage of each kind. The page's readouts take the parasite's index
from `genes` today (`apps/lab/src/dropgenes/viewer-core.ts:229-237`) and need the new index.

### 9. What would change the user's mind

Three findings from the earlier lines threaten this step working at all.

1. **The one-gene world loses few compartments.** At 16 and 32 sites, no deaths in 50,000 steps without a
   parasite in 28 of 30 files; one death
   per compartment per 16,000 to 21,000 steps at `1e-5` (first-rung scouts, table above). Earlier selection
   between compartments (TRAIT, the first rung) ran in worlds where compartments die every 1,000 steps or
   so because they lose an essential gene. With optional genes that engine is gone.
   *If it bites:* in stage 0c the carrier share stays near a half, no kind "pays", and the line stops
   there. If stage 0 passes narrowly, stage 1 reads **kept but not gained** or **held but not grown**.
2. **Loss beats selection at the margin.** TRAIT's ladder rested at 3.14 to 3.19 of 4 with about a fifth of
   copies not working: selection held the trait only at the edge of function. ROOM found mutating genes far
   harsher than a free parasite. Here loss must be about 1/512 or faster for the twin to relax in the run.
   *If it bites:* stage 0d fails, or stage 1 rests under 2.0 with each kind carried by a minority of
   compartments: **held but not grown**.
3. **The payoffs break the compartments, or the room is not there.** Compartments exist only in a narrow
   wall regime (`kernel.ts:97-98`), and B2CHECK found that an earlier world's "droplets" were wave patches.
   ROOM's room is a screen on seen seeds, with one dose step between room and none.
   *If it bites:* stage 0b shows fewer, larger, merging patches at every strength, or stage 1 reads
   **collapse**.

What would not change the reading: a count that rests at 4. That is the top of a three-item menu, a pass
with a ceiling, and the next question would be a longer menu, not a bigger claim.

## What this design does not settle

- Whether any payoff makes carriers spread. Nothing stored measures it.
- The one-gene world at 64 sites and fuel only. Stage 0a is the first look.
- Whether the twin's real count sits under the model bound. The bound leaves out the essential core and the
  observer's view; the twin is run to see.
- Whether 200,000 steps is long enough from one gene. "Still rising" is reported if not.
- Open-ended growth. The menu has three paying kinds.
- `carryMin`, the 0.25 margin over the decoys and the payoff strength are choices. The first two are fixed
  here; the third is picked by a rule on seeds 1 and 2.

## Review record

One read-only Codex pass (Sol 6.1, High; `runs/grow/review/design-review.out`, not in git) on the first
draft. It ran nothing. It confirmed the kernel citations, the integer bounds of the three payoffs, the fuel
conservation argument, that channel 590 is free, the ROOM and TRAIT figures, the budget arithmetic, and that
seeds 49 to 56 are unused. Twelve findings, all taken:

| finding | severity | what was done |
|---|---|---|
| The twin's "hard ceiling" was not established: copying is rounded and clipped per species, so a rare kind gains per copy when a tile runs short; the essential core and the observer's view were not treated | P1 | Births are now dealt per copy (section 2). The bound is called a model bound, its two untreated effects are named (their direction is unknown, after the second pass), and the empirical twin limit stays a condition of its own |
| The decoy rule did not show that each counted kind pays; a kind failing stage 0 was still counted; "decoys stay out" was stronger than the threshold | P2 | A kind is counted only if carried 0.25 above the decoys in both live runs (the selected count). The permitted decoy carriage is stated. The pass's wording is limited |
| Stage 0c could not tell displacement from founder expansion, exchange or fusion, and its time could be negative | P2 | The test set is now added to half the compartments of a full arena at a set step; the time runs from the addition; carriers are split by line of descent; each set has a no-payoff control |
| The turnover section overstated: ten lives are not too few, the 1/1,440 figure had no derivation, fusions were left out, and other loss rates relax in time | P2 | Rewritten as a risk. The impossibility claim and the 1/1,440 figure are gone; fusions and fissions are given; 1/512 is noted; "either screened rate" replaces "any admissible loss" |
| "Free riders" took precedence over an ordinary failure to grow | P2 | The decoy condition no longer includes enrichment; "free riders" needs high decoy carriage |
| "Held" does not exclude a world that died in the late window, and an empty census has no mean | P2 | "Alive and held" added; a run with an empty census in either window has no figure |
| The carry threshold was both fixed and adaptive; its area argument used two- and three-gene areas; working cover was called stricter | P2 | One formula, applied once after stage 0a. Carriage and working cover are described as different things |
| The one-gene table mixed readouts and miscounted files | P2 | Rebuilt: 28 of 30, runner and scout files told apart, the share and the copies column defined, an 8-site row added |
| The rejections of B and C went beyond the evidence, and ROOM's 1/4096 was used as a bound on a different operator | P2 | B and C are comparative risks; the gain limit is called a caution |
| Only the one-gene start was checked for rest; the response reading lacked TRAIT's window rules | P2 | Both live starts are checked; the response reading states its 50 windows and comparisons |
| The relaxation recurrence should contract by `1 - v - 5u`; the pool chain is an approximation | P3 | Script corrected (12,450 and 50,000 steps) and its header says what the pool chain lumps |
| The minimum-rate refusal was described loosely | P3 | Reworded to the stored form being 0 |

**Second pass** (same model and effort, read-only; `runs/grow/review/design-review-2.out`) on the revised
text. It confirmed the rebuilt table, the corrected relaxation times, the carry formula, the outcome order,
the budget and the pinned tie. Nine findings, all taken:

| finding | severity | what was done |
|---|---|---|
| The new copy rule reused channel 520 for the pool and for the core's share, which would give the core about 75% of births where it should get 50%; channel 542 was used twice | P1 | Separate channels for the pool's births (520), the order against the parasite (591), the deal's shuffle (542 to 557) and each share (620 + s) |
| The deal's ratio floored to 1/65536 is not exactly proportional | P2 | The deal now uses an exact rational rounding; the remaining bias is the hash's modulo bias, stated |
| The joint "selected" test hid "kept but not gained" (all-kinds start keeps the kinds, one-gene start gains none) | P2 | The failing outcomes are named from each run's own enriched kinds (`G'`); passing still needs the joint test |
| Enrichment over decoys does not show each kind's own payoff | P2 | The claim is cut back to enrichment; a knock-out per kind is named as the follow-up |
| The direction of the twin's two untreated effects was asserted, not shown | P2 | Both are called unknown |
| Spread of a no-payoff control was called a technical bias | P2 | It makes the assay uninformative; the line stops for a redesign of the assay |
| The spread time is not a measure of selection against loss, and the line-of-descent split is approximate | P2 | The rate rule is called a rule of thumb; stage 0d decides; orphans and fusions are reported |
| "Alive and held" was defined over four runs and applied to one | P3 | A per-run "sound" predicate |
| "Default physics" covered three `diffT` values; "only source of deaths" and "no deaths" were too strong | P3 | Labels corrected |

**Coordinator's pass** (2026-11-22, before the commit). The coordinator opened the kernel and observer lines
this document cites for the copy step, the service order, the ladder's mutation, the parasite origin, the
wall chemistry, the fuel diffusion and "complete", and found them as described; and re-read the death
counts of the sixteen one-gene scout files at 16 sites. A third read-only Codex pass (same model and
effort) was then run on the text as revised after the second. It ran nothing. It found **no P1**. It
confirmed that the rational deal gives each kind its share of births in expectation (by induction, and by
exact arithmetic for counts 1, 2, 4 and three births in all six orders; the shuffle is not needed for
that), the twin's arithmetic (resting share 1/325, bound 1.2481 at 215 copies, relaxation in 12,450 and
50,000 steps), that no world without growth can pass and the outcome names leave no gap, the payoffs'
integer bounds and the hoarder's conservation, every other cited line, nine measured figures against their
files, the budget and the seed bookkeeping. Six findings, all taken, by the coordinator:

| finding | severity | what was done |
|---|---|---|
| The parasite's birth rounding had no channel, and 521 to 536 were called unused | P2 | `520 + parasite index` (526), as today; the unused list is corrected |
| The pinned tie needs no parasite copy at the start, not only `mutPar 0`: with a parasite present the order (540 against 591) and the parasite's channels differ. Today's one-gene world does not use the ladder shuffle | P2 | The tie is limited to that case and says why; section 2 says which worlds shuffle today |
| The payoffs are local, not private: function reads a 3 x 3 patch, so a touching compartment without the kind can benefit | P2 | Said in section 3; stage 0c's "pays" is limited to spread beyond the control |
| "One-gene compartments do not die of losing a gene" and "the parasite is what makes them die at all" were too strong | P3 | Reworded: core loss is possible and rare; the parasite raises deaths from almost none to hundreds |
| `q` was defined on 0 to 1 in section 3 and used as 0 to 1024 in the integer forms | P3 | The integer quantity is `qQ10` throughout |
| TRAIT's twin range and compartment counts were the gated runs only | P3 | Labelled gated, with the full-range figures beside them |

**One option for the build, the coordinator's, not reviewed by Codex.** Put the parasite at index 1 (where
it is today with one gene) and the slots at 2 to 6, and take the order of pool against parasite from
channel 540 modulo 2 in place of a new channel 591. On paper a GROW world with no accessory copy and gain
0 then equals today's one-gene world **with its parasite**, in `A`, `F`, `W` and both columns of `T`: the
core's and the parasite's decay, copy and hop channels (500, 501, 520, 521, 600, 601) and the origin
(`T[tile * S + genes]`, `kernel.ts:1011-1012`) are where they are now, and the observer's parasite index
stays `genes` (`observe.ts:507-511`; its total would still have to add the slots). Stage 0a's baseline would then be the same world, bit for bit, as
the GROW kernel's own one-gene run, which is a stronger test than the tie above. It moves the parasite's
birth channel to 521 and the slots' unused ones to 522 to 526. To be decided, with a test, when the kernel
is built.

The copy rule's channels and rounding have now had one review after their last change. The kernel work
should still begin with tests of per-copy neutrality (equal expected births per copy under scarce fuel and
scarce sites, for unequal counts), as the ladder's tests did for its service order.
