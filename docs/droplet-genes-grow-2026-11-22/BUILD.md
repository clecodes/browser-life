# Droplet genes, GROW: the build (kernel, observer, runner, sweep, summariser)

**Date:** 2026-11-22. **Branch:** `claude/dropgenes-grow-build` from `81cd90e0`. **Stage:** build and tests only.
The tests use seeds 1 to 4. Outside the tests nothing ran on a seed above 2, and no run was longer than 4,000
steps apart from the two 50,000-step tie runs the brief asked for. What was run outside the test files is
listed at the end.

**One thing the coordinator must know before stage 0b.** No stage was run to its horizon, but the short runs
made to check the runner end to end used the stages' own settings and seeds with only the step count cut to
4,000. The kernel is deterministic and the horizon does not enter the dynamics, so **those runs are the first
4,000 steps of the stage runs themselves**: all six of stage 0b's, and those of stage 0d and of part 1 of
stage 1 if strength 1/8 and R1 are what the earlier stages choose. Two of them ended before step 4,000, so
they are stage 0b's two strength 1/4 runs in full. That is more than the brief's "short runs to check the
runner" was meant to show, and it was not noticed until the build's last review. The section "What the short
checks showed" says exactly which run is the opening of which, and what they show. Nothing was tuned on it: no
strength, rate, threshold or rule was changed after seeing these runs.

The specification is [PLAN.md](./PLAN.md), then [DESIGN.md](./DESIGN.md) where the plan is silent. This file
records what the build chose where they left a choice, why, and the commands for the stages.

## What was built

| file | what |
|---|---|
| `apps/lab/src/dropgenes/kernel.ts` | The five optional keys (`growKinds`, `growStrength`, `growGain`, `growLoss`, `growNeutral`), `dgGrowTables` (validation, refusals, packed fields), the species layout, `seedGrow`, pass 0 for the paying kinds (`growFunction`), pooled copying dealt per copy (`growCopyTile`, `dgGrowDealShare`), gain and loss (`growMutateTile`), the parasite origin by copy (`growParasiteOrigin`), the keeper, builder and hoarder lines |
| `apps/lab/src/dropgenes/observe.ts` | `GrowLayout`; per compartment `carried`, `geneCount`, `decoyCount`, `coverTiles`; `growCensus`; `growGeneCountTrait`; `CarrierDescent`; the tracker's `labels`; a third argument on `parasiteShare` |
| `apps/lab/src/dropgenes/viewer-core.ts` | One line: the colour caller passes the total's length to `parasiteShare` (item 17) |
| `experiments/dropgenes/run.ts` | `--grow` and its options, founders by kind, stage 0c's addition, the `grow` section, `growSeries`, `addSeries` |
| `experiments/dropgenes/sweep.ts` | `--grow` and the GROW arms |
| `experiments/dropgenes/grow-lib.ts` | Arms, founders and test sets by arm, the per-census series and its windows, spread time (pure; shared) |
| `experiments/dropgenes/grow-summarize.ts` | The summariser: stage 1's outcome, the stop decisions of 0b, 0c, 0d, the arrival readout |
| `experiments/dropgenes/grow-arrival.ts` | The arrival readout's own small command (PLAN.md section 4) |
| `experiments/dropgenes/grow-tie-check.ts` | The aggregate half of the tie: a GROW-path run against a stored stage 0a file |
| `apps/lab/test/dropgenes-grow.test.ts` | Kernel: keys, refusals, seeding, the deal, per-copy neutrality, gain, loss, parasite origin, each payoff, the twin, conservation |
| `apps/lab/test/dropgenes-grow-tie.test.ts` | The lockstep tie to today's one-gene world with its parasite |
| `apps/lab/test/dropgenes-grow-observe.test.ts` | Observer |
| `experiments/test/dropgenes-grow-summarize.test.ts` | Summariser, arrival reader, shared readings and the tie check, on hand-made files |

No existing test file and no pinned digest was edited.

## The tie to today's one-gene world (PLAN.md section 3): it holds exactly

- **Lockstep** (`dropgenes-grow-tie.test.ts`): a GROW world with the full menu, strength 1/4, gain 0, loss 0 and
  founders with the core only, stepped beside today's one-gene world, is equal in `A`, `F`, `W` and both columns
  of `T` after every step, with every slot entry zero, in five cases: stage 0a's `GATED_PAR` configuration on
  seeds 1 and 2 and the same ungated on seed 1 (64 x 64, 2,500 steps each), and a crowded world (32 x 32, 16
  sites, `kRep 0.5`, `mutPar 1e-3`, 3,000 steps) gated on seed 1 and ungated on seed 2.
- **It is not a vacuous tie.** The test reads, from the old world before each step, the tiles where core and
  parasite are both present after decay, and of those the tiles where the two together want more births than
  there are free sites, so that the service order decides who is clipped. Seen: 385,000 to 2,965,000
  tile-steps with a parasite, 20,000 to 80,000 with both present under each order, 11 to 91 clipped under each
  order in the 64 x 64 cases and 219 to 310 in the crowded ones. The test asserts floors under those counts.
- **It has teeth.** With the service order taken modulo the species count (`% S` in place of `% 2`), all five
  cases failed, at steps 7 to 342. That change was reverted.
- **Aggregate** (`grow-tie-check.ts`): stage 0a's `GATED_PAR` configuration rerun through the GROW path with the
  runner, 50,000 steps on seeds 1 and 2, reproduces the stored files in
  `/Users/nicholas/.t3/worktrees/browser-life/t3-da1dd1fa-69222d09d441215c/runs/dropgenes/grow/s0a/`: all 25
  report rows and every summary field, the timing fields apart, on both seeds.

The two files of the aggregate check cannot be equal byte for byte. The differences allowed are fixed in
`grow-tie-check.ts`, and each is checked, not skipped:

| field | rule |
|---|---|
| `summary.seconds`, `summary.stepsPerSecond` | timing: not compared |
| `summary.config` | the GROW run has the five grow keys, with gain 0 and loss 0 required; every other key equal |
| `summary.grow`, `rows[].grow`, `growSeries` | GROW only: must say that no accessory copy was ever born, gained, lost or carried, and that nothing was added |
| `rows[].totals` | seven entries against two: core and parasite equal, the five slots zero |

### Every place where seven species in place of two would have changed a draw or a result

| place | what would have changed | what the build does |
|---|---|---|
| Buffers and strides | Nothing by itself: hashes are keyed on the tile, never on an array offset | Stride 7; `T[tile * 7 + s]` |
| Pass 0, the core | Nothing: the loop is over `genes` = 1 and reads species 0 | Unchanged lines |
| Pass 0, the payoffs | A payoff term that was not exactly zero would change wall or fuel | With no accessory copy every `red` is 0: the keeper's rate is `kDegQ16 - 0`, the builder adds `0`, each tile's fuel rate is `diffFQ16 - 0` |
| Decay and the site total | Nothing: channels `500 + s`; an empty slot makes no draw and adds 0 to the total | Unchanged lines |
| Service order (`hash(540) % S`) | `% 7` would serve the core first six times in seven | Two groups, the gene pool and the parasite, ordered by `hash(540) % 2` (0: pool first) |
| Copy rate (`s < K ? kRep : kRepPar`) | Every slot would copy at the parasite's rate | The pool copies at `kRep`; only species 1 at `kRepPar` |
| Birth rounding and clipping | A new channel or a recomputed rate would change births | Pool on 520, parasite on 521, both at `floor(k x free0 / cap)` on the sites free after decay, clipped by the sites and then the fuel left; the second group's rate is not recomputed |
| The deal | Any draw with the core alone would be a new draw | One kind present takes every birth; nothing is drawn (no shuffle, no share) |
| Gain and loss | A draw at rate 0 | No draw when the rate is 0 |
| Parasite origin | The choice `hash(561) % present` is by kind; the target is `T[tile * S + genes]` | Trigger on 560 as now; the copy is drawn by `hash(561) % (gene copies on the tile)`. With the core alone both rules take a core copy when there is one and do nothing when there is none. The target is still index 1 |
| Hops | Nothing: channels `600 + s` | Unchanged lines |
| Founders | `seedTemplates` gives every species past the genes the parasite's amount | `seedGrow` is by species, with the same tiles, amounts and order of withdrawal; `seedTemplates` refuses a GROW world |
| Digest | It hashes the five empty columns too | Not compared; the lockstep test compares columns |
| Observer | `parasiteShare` summed entries 0 to `genes` only | The parasite's index (`genes`) and the length of the total are separate arguments; a GROW run passes its species count in the row variance and the heredity readouts. `rows[].parasiteShare` was already `totals[genes]` over every species |
| Runner | `rows[].totals` and the holdings have seven entries | Kept; the tie check compares the first two and requires zeros after |

## Choices the design and the plan left open

### Kernel

1. **The hoarder on tiles with no wall.** The core's pass 0 skips tiles with no wall, because gene function is
   read only where there is wall. Fuel leaves every tile. The design defines function as the patch rule and
   does not mention the skip, so the hoarder's rate is worked out on **every** tile, wall or not: a tile with
   no wall beside a hoarder copy keeps its fuel longer too. The keeper's and builder's values are left at 0 on
   wall-less tiles, where nothing reads them. Tiles with exactly no wall next to template copies are rare (wall
   spreads), so the other reading would differ little; this one is the literal one.
2. **A paying kind that is not on the menu** has no function array filled (its `red` is 0 everywhere), in the
   live arm and the twin alike.
3. **The twin** is `growSQ10 = 0` at packing. Every payoff line runs with that zero in it; no line tests the
   strength. A test steps a twin at strength 1/4 beside a world with `growStrength 0` and finds them equal at
   every step.
4. **Channels.** `570 + s` with `s` the species index: gain rounds on 570 (the core), loss of slot species 2 to
   6 on 572 to 576; 571 is unused. The deal's shuffle is the ladder's (`541 + position`, 542 up). Shares are on
   `620 + s`. The gain slot is on 590. The parasite's births are on 521. 591 is not used.
5. **The last kind of the deal "takes the rest"** with no draw. The formula gives the same for any draw
   (`copies = copies left`). When no births are left the remaining kinds draw nothing: their share would be 0.
6. **Gain's slot** is `2 + hash(590) % slots`, over every slot of the menu, one draw per tile per step.
7. **Parasite origin with no gene copy on the tile** does nothing, as today.
8. **The tallies** `growBirths`, `growGained`, `growLost` are per species, by the kind of the template (before
   gain and loss change the copy's kind). They are not state.
9. **`seedGrow` on a tile short of soluble matter.** Default: an error, as `seedTemplates`. With
   `short: 'reduce'` (stage 0c only) every kind of the set gets the same smaller amount,
   `floor(soluble / kinds)`, so the set stays whole on the tile; the tiles and the copies not added are
   counted.
10. **Integer only.** No new floating point in `step()`. The one division is the deal's, on whole numbers
    below 2^43, exact in a double (a 32-bit port needs a wide multiply, as the design says). Bounds as in
    DESIGN.md section 8; the tests run strength 1/2, gain and loss 1, 4,096 sites, saturation 1,024 and 15
    slots.

### Observer and runner

11. **Kind names:** `core`, then one per slot: a paying kind by its function, the decoys `decoyA`, `decoyB` in
    slot order. Kind `k` is species `k === 0 ? 0 : k + 1`.
12. **Carriage is a mean of per-census shares** (each census: compartments that carry the kind over compartments),
    not pooled over the window. So is the mean gene count.
13. **Windows.** Late: the censuses of the last tenth of the planned run (for 200,000 steps: 180,050 to 200,000,
    400 of them). Before: the tenth before it. A window with a missing census or a census with no compartment
    has no figure.
14. **Gene count as a trait** (heredity, response check): null for a compartment with no gene copy at all, as a
    ladder compartment with no copies has no level. A compartment with gene copies but none at `carryMin` has
    count 0.
15. **Working cover** is reported two ways per kind: over all compartment tiles, and over the tiles of the
    compartments that carry the kind. It is on the report rows; the summariser shows its mean over the late
    report rows.
16. **The run file.** `summary.grow` holds the settings (kinds, strength, rates, twin, founders, `carryMin`, the
    addition), both windows, the first census each kind was carried, the kernel's tallies, and the heredity and
    response readouts. `protocol` is unchanged (the sweep compares it as text). `growSeries` has one row of
    whole numbers per census: step, compartments, area, copies, the sums of gene and decoy counts, carriers per
    kind. The summariser computes everything from that table.
17. **The lab viewer builds no GROW world yet.** Its colour caller (`viewer-core.ts`, `compartmentColour`) now
    passes the length of the compartment's copies as the total, as PLAN.md section 3 asks of the colour
    caller. In a first-rung world that length is `genes + 1`, so nothing changes there (the viewer's tests
    pass untouched). Nothing else in the viewer or the page was changed.

### Stage 0c's addition

18. **Which compartments.** At the census of step 10,000, a compartment's centre is the tracker's (wall-weighted
    circular mean, `cx`, `cy`). Its square is `(floor(cx / 16) mod 4, floor(cy / 16) mod 4)`. A square is
    **dark when the sum of its two indices is odd**: 8 of the 16 squares. The size must be a multiple of 32.
19. **Which tiles.** Every tile of a chosen compartment by the tracker's labels at that census (wall at least
    `gateHi`, 0.125), two copies per kind of the set, matter from the tile's `A` then `F`.
20. **Too little free matter:** the `reduce` rule of item 9. The run records `chosen` (compartments on dark
    squares), `received` (those that got at least one copy of every kind), `carriersAfter` (those at `carryMin`
    of every kind just after), tiles, copies, `shortTiles`, `shortCopies`. In the build's short checks no tile
    was short.
21. **A compartment of three tiles gets six copies of a kind, under `carryMin` 8.** So the carrier share just
    after the addition can be under the chosen share. Both are reported.
22. **Lines of descent are marked from the compartments that received the set**, not from those at `carryMin`:
    a small compartment that got the set and later reached eight copies by copying would otherwise count as
    having acquired it by exchange.
23. **The census of the addition is read before the copies are added.** `growSeries` and the report row of step
    10,000 show the world before; the first row of `addSeries` is the state just after.
24. **Controls.** "One decoy" runs at strength 0 (with only the core and a decoy present no payoff has a term,
    so any strength gives the same world). "All three at strength 0" is `growStrength 0`, which a test shows is
    the twin.

### Summariser

25. **Technical stop.** A missing run, a run still being written (`.tmp`), a `.failed` file or a residual other
    than `'0'` is refused **and** named "Technical stop" (exit 2). Every other refusal exits 3.
26. **The frozen regime is checked**, not assumed: every configuration key against the design's regime, the
    protocol (the response windows of 2,000 steps included), `carryMin` 8, the strength in {1/16, 1/8, 1/4},
    the rate pair R1 or R2 (stage 0d: gain 0 and one of the two losses; stages 0b and 0c: both 0).
    **A file must also agree with itself:** the arm and seed in its name against its records; the settings in
    its `grow` section against its configuration; `held` against the figures it is made from; its census table
    (one row of whole numbers per census, the gene and decoy counts equal to the carriers added up, no kind
    carried by more compartments than there are); its report rows and its recorded windows against that table;
    and at stage 0c its addition record and addition table against it (the compartments at the addition, the
    line-of-descent counts adding up, and never more carriers of a set than compartments carrying each of its
    kinds). Stage 0a's directory gets the same care: a `.failed` or `.tmp` file or a missing seed is a
    technical stop, two files for one seed a refusal. The arrival reader applies the same file checks and
    stage 1's strength and rate pair.
27. **Sound** is as the design says; "the last census" is the census of the planned last step.
28. **Seeds with no figure.** A seed with a live run that is not sound has no own count, so it counts toward
    "collapse" (if the twin of that start is sound) and toward none of "kept", "held" or "risen". "Twin rises
    too" and "free riders" read sound runs only.
29. **The response reading** needs all 50 windows present and finite in all four runs of a seed; it holds on a
    seed when the term is positive in both live runs and the lower of them is above the higher of the two
    twins'. It is printed beside the outcome and is not part of it.
30. **The twin's bound** is recomputed with the twin's own late copies per compartment (every species, as the
    runner's `meanCopies` and the `carryMin` formula): `1 + 3 x min(1, n x share / 8)`, `share = (gain / 5) /
    (loss + gain)`.
31. **Stage 0b, "at most twice stage 0a's at the same step".** The run's late-tenth mean area against twice the
    mean area in stage 0a's `GATED_PAR` report row at the run's last step (20,000), same seed. The run's own
    last report row is shown beside it, and a note is printed if the two would give different verdicts. "At
    least 10 compartments" is the late mean, with every late census holding a compartment.
32. **Stage 0c.**
    - Technical stop if the compartments at the addition are under 90% of stage 0a's late mean, same seed.
    - A set pays at a strength when, **on each of the two seeds**, its late carrier share is at least 0.75 and
      its control's on that seed is under 0.75. The singles' control is the decoy; the all-three set's is all
      three at strength 0.
    - The assay is uninformative when a control is at 0.75 or more on both seeds.
    - The strength is the smallest that keeps the regime at stage 0b (the summariser reads stage 0b's
      directory itself) and at which two of the three singles pay.
    - Spread time: steps from the addition to the first census at which the share is at least 0.9 and stays
      so at that census and the 40 after it (2,000 steps). A census with no compartment breaks the run.
33. **Stage 0d.** The live late gene count is the plain late mean over all three paying slots of `LIVE_ALL`; it
    needs a full run and a complete late window. A failure at R1 prints "repeat once at R2"; at R2, the stop.
34. **Thresholds are compared in double precision** on sums of per-census shares. A figure within about 1e-12 of
    a threshold is decided by rounding.
35. **The horizons are not options.** The pure functions take the horizon as a last argument whose default is
    the design's, so that the build could read real files of 4,000 steps end to end. The command line cannot
    set it.

## What the short checks showed, for the coordinator

These come from runs of 3,000 and 4,000 steps on seeds 1 and 2, made to check the runner, the sweep and the
summariser end to end. No stage's rule was applied to them as a result (the summariser refuses them at the
command line; the build read them through its functions with a 4,000-step horizon to check the readers).

**Which of them are the openings of stage runs** (same settings, same seeds, deterministic kernel):

| runs | what they are |
|---|---|
| `mini/s0b` (6) | The first 4,000 steps of stage 0b's six runs. **The two strength 1/4 runs ended at steps 2,550 and 2,150** with no wall left; stage 0b's own 1/4 runs will end there too. So stage 0b's reading of strength 1/4 is known before it runs: it does not keep the regime |
| `mini/s0d` (4) | The first 4,000 steps of stage 0d's runs, if the strength chosen is 1/8 and the rate tried is R1 |
| `mini/s1` (4), `e2e/` (1) | The first 4,000 steps of part 1 of stage 1 (and of `LIVE_ALL` seed 1), if the strength is 1/8 and the pair R1 |
| `tie/` (2), `speed/` (4) | Stage 0a's `GATED_PAR` world, which the coordinator has already run |
| `mini/s0c` (28), `e2e-sweep/` (4) | Not stage runs: their addition is at step 1,000, not 10,000. Up to the addition they are stage 0a's world |

Stage 0b reads steps 18,001 to 20,000 and stage 0d steps 45,001 to 50,000, so apart from the two runs that
ended, none of this is a stage's reading. It is still a look at the stages' first steps that the plan did not
provide for, and the coordinator should weigh it as such. If it is better kept out of the record, this section
can be cut before the commit; the runs are in `runs/grow-build/`, which is not in git.

1. **The parasite's share rises with the payoff strength, and the compartments merge.** Founders with the core
   and the three paying kinds, gain and loss 0, 4,000 steps (`runs/grow-build/mini/s0b/`):

   | strength | compartments at step 2,000 | at step 4,000 | parasite share at step 4,000 | fusions |
   |---|---|---|---|---|
   | 1/16 | 125, 99 | 118, 87 | 0.23, 0.26 | 59, 80 |
   | 1/8 | 122, 91 | 17, 13 | 0.74, 0.54 | 180, 153 |
   | 1/4 | 11, 1 | none (the last compartment was gone by step 2,450 and 2,050) | 0.99, 1.00 at step 2,000 | 219, 191 |

   A direct pair is the miniature of stage 0d (`runs/grow-build/mini/s0d/`: every kind in the founders, strength
   1/8, loss 1/64, gain 0), where the live arm and its twin differ only in the strength. At step 4,000 the live
   arm had 64 and 81 compartments, a parasite share of 0.42 and 0.48 and 100 and 100 fusions; the twin had 132
   and 146 compartments, a share of 0.19 and 0.11 and 29 and 23 fusions. Stage 0a's one-gene world had a share
   of 0.10 and 0.06 at step 2,000. The payoffs are exact against their formulas in the tests and every residual
   is 0, so this is the payoffs acting and not a fault in the copying. Why they favour the parasite was not
   measured. A likely reading: the payoffs are local, not private (DESIGN.md section 3), so a parasite on a
   tile with more wall, more sites and more fuel gains too, and it copies twice as fast; and walls that grow
   meet, which the fusion counts show. It is the design's third risk ("the payoffs break the compartments"),
   seen early. Stage 0b is the test for it. These runs are the first fifth of stage 0b's, and for strength 1/4
   the whole of them.
2. **Carriage falls fast after an addition, payoff or not.** With an addition at step 1,000 and 3,000 more steps
   (`runs/grow-build/mini/s0c/`, 28 runs), the carrier share went from 0.48 (seed 1) and 0.46 (seed 2) just
   after the addition to 0.13 to 0.22 for one decoy, 0.00 to 0.21 for a single paying kind at the three
   strengths, and 0.00 to 0.01 for the all-three set, in the last tenth. In a 3,000-step run
   (`runs/grow-build/e2e-sweep/`) an added decoy went from 70 carriers of 152 compartments to 52 at the next
   census. The added copies were not lost from the arena: 1,084 to 1,086 added copies of a kind were 1,216 to
   2,096 copies 1,000 steps later, 3.8% to 5.9% of the gene pool. They concentrate: two copies per tile among
   about 25 drift, compartment by compartment, to none or to many, and a carrier must hold eight of **every**
   kind of its set, so the all-three set is the hardest of the four to hold. That is drift, the same in the
   controls, and not a bias in the kernel. It means stage 0c's 0.75 has to be reached against it from under a
   half.
3. **No tile was short of matter** in any of the 28 additions (`shortTiles` 0 throughout).
4. Nothing was changed for any of this: no strength, rate, threshold, rule or line of the kernel.

## The runner's new options

`experiments/dropgenes/run.ts` (all need `--grow`, and `--genes 1`):

| option | meaning | default |
|---|---|---|
| `--grow keeper,builder,hoarder,none,none` | The accessory slots; turns GROW on | off |
| `--strength s` | `growStrength` | 0 |
| `--gain g`, `--loss l` | `growGain`, `growLoss` | 0 |
| `--twin 1` | The neutral twin (`growNeutral`) | 0 |
| `--growFounders core,keeper,...` | Kinds every founder carries, two copies each per wall tile; must include `core` | `core` |
| `--carryMin n` | Copies from which a kind is carried | 8 |
| `--addAt step --addKinds keeper,...` | Stage 0c's addition at that census | none |

`--ov` must not set a grow key. `experiments/dropgenes/sweep.ts` takes `--grow`, `--strength`, `--gain`, `--loss`
(decimals or fractions `a/b`), `--carryMin`, `--addAt`, and these arms:

| arm | founders | twin | gate | parasite | adds |
|---|---|---|---|---|---|
| `LIVE_ONE`, `TWIN_ONE` | core | no, yes | on | on | |
| `LIVE_ALL`, `TWIN_ALL` | every kind | no, yes | on | on | |
| `LIVE_PAY` (stage 0b) | core and the three paying kinds | no | on | on | |
| `ADD_KEEPER`, `ADD_BUILDER`, `ADD_HOARDER` (stage 0c) | core | no | on | on | that kind |
| `ADD_ALL3` (stage 0c) | core | no | on | on | the three paying kinds |
| `ADD_DECOY` (stage 0c) | core | no | on | on | `decoyA` |
| `LIVE_ONE_UNGATED`, `LIVE_ONE_CLEAN` (reported arms) | core | no | off, on | on, off | |

File names keep the sweep's pattern: `<tag>-K1-cap64-<ARM>-s<seed>.json`. Existing arms and names are unchanged.

## Commands for the stages (none was run)

All from the checkout root. `S0A` is stage 0a's directory (the coordinator's `runs/dropgenes/grow/s0a`).

```bash
export PATH=/Users/nicholas/.nvm/versions/node/v24.2.0/bin:$PATH
S0A=runs/dropgenes/grow/s0a
D=runs/dropgenes/grow
sw() { deno run -A --no-lock experiments/dropgenes/sweep.ts --genes 1 --caps 64 --mutPar 1e-5 \
  --grow keeper,builder,hoarder,none,none --ov '{"diffT":0.1,"diffF":0.6,"diffA":0.44}' --jobs 4 "$@"; }
sum() { deno run -A --no-lock experiments/dropgenes/grow-summarize.ts "$@"; }
```

**Stage 0b** (6 runs of 20,000 steps: 0.12 million steps). Files `grow0b-s16-K1-cap64-LIVE_PAY-s1.json` and so on.

```bash
for s in 16 8 4; do
  sw --dir $D/s0b --seeds 1,2 --steps 20000 --arms LIVE_PAY --tag grow0b-s$s --strength 1/$s --gain 0 --loss 0
done
sum --stage 0b $D/s0b --s0a $S0A
```

**Stage 0c** (28 runs of 50,000 steps, addition at step 10,000: 1.40 million steps). Files
`grow0c-s8-K1-cap64-ADD_KEEPER-s1.json` and so on; the controls are tagged `grow0c-s0`.

```bash
for s in 16 8 4; do
  sw --dir $D/s0c --seeds 1,2 --steps 50000 --arms ADD_KEEPER,ADD_BUILDER,ADD_HOARDER,ADD_ALL3 \
    --tag grow0c-s$s --strength 1/$s --gain 0 --loss 0 --addAt 10000
done
sw --dir $D/s0c --seeds 1,2 --steps 50000 --arms ADD_DECOY,ADD_ALL3 --tag grow0c-s0 --strength 0 --gain 0 --loss 0 --addAt 10000
sum --stage 0c $D/s0c --s0a $S0A --s0b $D/s0b
```

**Stage 0d** (4 runs of 50,000 steps: 0.20 million steps; once more at R2 if R1 fails). `STRENGTH` is the one
stage 0c prints (for example `1/8`). Try the rate pair stage 0c names first. Files
`grow0d-R1-K1-cap64-LIVE_ALL-s1.json` and so on.

```bash
# R1 (loss 1/64)
sw --dir $D/s0d-R1 --seeds 1,2 --steps 50000 --arms LIVE_ALL,TWIN_ALL --tag grow0d-R1 --strength $STRENGTH --gain 0 --loss 1/64
sum --stage 0d $D/s0d-R1
# R2 (loss 1/256)
sw --dir $D/s0d-R2 --seeds 1,2 --steps 50000 --arms LIVE_ALL,TWIN_ALL --tag grow0d-R2 --strength $STRENGTH --gain 0 --loss 1/256
sum --stage 0d $D/s0d-R2
```

**Stage 1** (16 runs of 200,000 steps: 3.20 million steps). `GAIN` and `LOSS` are the pair that passed stage 0d:
`1/4096` and `1/64` (R1), or `1/16384` and `1/256` (R2). Files `grow1-K1-cap64-LIVE_ONE-s1.json` and so on.

```bash
# Part 1: LIVE_ONE and TWIN_ONE on seeds 1 and 2 (4 runs), then the arrival readout.
sw --dir $D/s1 --seeds 1,2 --steps 200000 --arms LIVE_ONE,TWIN_ONE --tag grow1 --strength $STRENGTH --gain $GAIN --loss $LOSS
deno run -A --no-lock experiments/dropgenes/grow-arrival.ts $D/s1
# Part 2: the other 12 runs (the sweep skips the four that exist), then the outcome.
sw --dir $D/s1 --seeds 1,2,3,4 --steps 200000 --arms LIVE_ONE,LIVE_ALL,TWIN_ONE,TWIN_ALL --tag grow1 --strength $STRENGTH --gain $GAIN --loss $LOSS
sum --stage 1 $D/s1
```

**Reported arms** (8 runs of at most 200,000 steps), each in its own directory, read with the arrival reader:

```bash
sw --dir $D/s1-ungated --seeds 1,2,3,4 --steps 200000 --arms LIVE_ONE_UNGATED --tag grow1 --strength $STRENGTH --gain $GAIN --loss $LOSS
sw --dir $D/s1-clean --seeds 1,2,3,4 --steps 200000 --arms LIVE_ONE_CLEAN --tag grow1 --strength $STRENGTH --gain $GAIN --loss $LOSS
deno run -A --no-lock experiments/dropgenes/grow-arrival.ts $D/s1-ungated
deno run -A --no-lock experiments/dropgenes/grow-arrival.ts $D/s1-clean
```

`sw` and `sum` are shell functions so that the same lines work in zsh and bash (zsh does not split an unquoted
variable into words).

## Run times measured

One run at a time on a busy machine (load 80 to 180). The plan's figure is 350 steps per second per run, four
at a time (stage 0a measured 327 to 351 that way on today's kernel).

| run | steps per second |
|---|---|
| Like for like, back to back, twice: stage 0a's one-gene world, seed 1, 4,000 steps. Today's kernel (the base commit's runner) | 588, 600 |
| The same world through the GROW path (seven species, gain and loss 0) | 533, 538 |
| GROW path, the same world, 50,000 steps, seeds 1 and 2 (the aggregate tie) | 507, 469 |
| GROW, every kind in the founders, strength 1/8, R1, 4,000 steps, seed 1 | 363 |
| The 42 miniature runs of 4,000 steps (all arms) | 323 to 538, median 509 |

Like for like, the GROW path is about 10% slower than today's kernel in a world with no accessory copy. Four at
a time was not measured (the brief asked for no parallel sweeps). If stage 0a's four-at-a-time figure scales
the same way, expect about 300 to 320 steps per second per run against the plan's 350, so the budget's
core-hours run about a tenth over at the same step counts.

## Where the plan or the design reads wrong, or could not be built as written

- **DESIGN.md section 8, observer table**, says to pass `genes + slots` as the parasite index. The plan already
  replaces that (its section 3, last table row); the build follows the plan.
- **DESIGN.md section 8** lists channel 591 and puts the parasite's births on 526. With the plan's layout they
  are 540 and 521. The build follows the plan.
- **DESIGN.md section 7, stage 0c**, expects the carrier share to sit "about 0.5 just after the addition". It
  does at that census (0.46 to 0.48); see "What the short checks showed" for what it does next.
- **Stage 0b's area rule** names a step but the late tenth is a window; item 31 says how it was read.
- Nothing in the plan or the design could not be built.

## Review

One read-only Codex pass (Sol 6.1, High; `runs/grow-build/review/build-review.out`, not in git) on the
uncommitted diff (before the review's own fixes, the bounds test and the viewer's one line), asked to attack per-copy neutrality under clipping, hash channels used twice, the tie,
conservation, the twin sharing the path, keys absent, the summariser against DESIGN.md sections 6 and 7, the
runner, and this file. Its pass was static: it read, and could not run a test (its sandbox blocked the test
runner's writes).

**No P1.** It found sound, with the lines: the deal (clipping before the deal, counts read before their own
births, no share above the births left, the last kind exhausting the deal), gain, loss and the origin by copy;
the neutrality tests' tolerance (it excludes 1/5) and their negative control; the channels through 15 slots
(decay 500 to 516, births 520 and 521, order 540, shuffle 542 to 556, origin 560 and 561, gain 570, loss 572 to
586, gain slot 590, hops 600 to 616, shares 620 and 622 to 636; none drawn twice on a tile-step); every row of
PLAN.md section 3's table against the kernel and the runner; conservation; the twin; the old path with the keys
absent, and that no existing test or pin changed; the outcome order, the counts, the windows, the thresholds
and the stage 0 decisions for consistent inputs; and stage 0c's addition in the runner.

Eight P2 findings, all about readers trusting a file's own records too far. All taken:

| finding | what was done |
|---|---|
| The census table was not checked for whole numbers, range or its own sums: a twin with carriers saying 1.6 genes and a recorded gene count of 1.0 would pass as quiet | The table is checked row by row (item 26); such a file is refused |
| Stage 0c trusted `addition.compartments`, so the 90% technical stop could be dodged; the test fixtures themselves disagreed (140 recorded, 100 in the table) | It must equal the census table at that step; the fixtures were made consistent |
| Stage 0c accepted an addition table whatever the census table said about the kinds | Checked against the census table at every census (item 26), with its columns, cadence and sums |
| The response reader trusted `responseWindowSteps`: one window of 200,000 steps would have stood for 50 | It must be the protocol's 2,000 |
| The settings recorded in `summary.grow` were not checked against the configuration | Checked (twin, strength, gain, loss, menu, and the fixed-point values the kernel used) |
| Stage 0a's directory skipped the safeguards: `.failed`, `.tmp`, two files for a seed; a missing seed was a refusal, not a technical stop | All four handled as for a GROW directory |
| The aggregate tie check passed when the slot evidence was missing (truncated totals, tallies, first carriage, an empty series) | Every piece must be there in full: one entry per species or kind, one series row per census |
| The arrival reader did not apply stage 1's strength and rate pair | It does |

Each has a test that fails without the fix. The real files of the build's checks (the two tie runs and the 42
miniature runs) still read after the changes.

## Tests

| file | tests |
|---|---|
| `apps/lab/test/dropgenes-grow.test.ts` (new) | 50 |
| `apps/lab/test/dropgenes-grow-tie.test.ts` (new) | 5 |
| `apps/lab/test/dropgenes-grow-observe.test.ts` (new) | 11 |
| `experiments/test/dropgenes-grow-summarize.test.ts` (new) | 49 |
| Existing droplet-genes files, untouched: pins 3, kernel 22, ladder 25, linked pins 3, linked 40, observe 15, trait observe 11, viewer 25 | 144 |

`pnpm typecheck` is clean. `pnpm vitest run apps/lab/test`, run last, after every change: 109 files, 1,369
passed and 43 skipped. The first-rung, ladder, linked, observer and trait files were last run one at a time
before the review's fixes, which touched none of the code they test (the summariser, the tie check, two test
files and one line of the viewer); the viewer's file was rerun alone after its line changed (25 of 25), and all
of them ran again inside the last full run of the lab's folder.

## Runs made outside the test files

All under `runs/grow-build/` in this checkout (not in git). Seeds 1 and 2 only. None is a stage.

| what | runs | steps each | where |
|---|---|---|---|
| The aggregate tie: stage 0a's `GATED_PAR` configuration through the GROW path | 2 (seeds 1, 2) | 50,000 | `tie/` |
| First check of the runner: every kind in the founders, strength 1/8, R1 | 1 (seed 1) | 4,000 | `e2e/` |
| First check of the sweep: `ADD_ALL3`, `ADD_DECOY`, addition at step 1,000 | 4 (seeds 1, 2) | 3,000 | `e2e-sweep/` |
| A miniature of every stage through the sweep, read with the summariser's functions at a 4,000-step horizon: 0b (6), 0c (28, addition at step 1,000), 0d at R1 (4), part 1 (4) | 42 (seeds 1, 2) | 4,000 | `mini/` (`run-mini.sh`, `check.ts`) |
| Non-GROW output unchanged: first rung, ladder, linked and one gene, through the base commit's runner and this one, compared with timing removed (identical, key order included) | 8 (seeds 1, 2) | 3,000 | `old-vs-new/` |
| Speed, like for like: stage 0a's one-gene world through the base commit's runner and through the GROW path, twice | 4 (seed 1) | 4,000 | `speed/` |

In all, 61 runs and 0.32 million steps, of which 0.10 million are the two tie runs the brief asked for. See
"What the short checks showed" for which of these are the openings of stage runs.
