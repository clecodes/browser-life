# Fold world: bars, written before any run (2026-12-15)

Seeds. **Calibration: 11, 12, 13** (dials may move while looking at these). **Gate: 1, 2, 3** for morphology and
**1, 2, 3, 4** for evolution, each run once at the frozen dials (`DIALS.json`). A bar passes only if it holds on every
gate seed unless it says otherwise. A failed gate is recorded as a negative and is not rerun with new dials on the
same seeds. Fresh-seed confirmation (seeds 21+) is owed for anything that passes and is not claimed here.

All measures are computed from a `Snapshot` (positions, bonds, materials, bytes), per body, where a body is one closed
W loop. "Sustained" = true at every census in the last 30% of the run.

## Measures

- **Excess perimeter** `E = P / (2·sqrt(π·Area)) − 1` of the loop (0 for a circle).
- **Fold share** `H3`: with the turning angle at each bead as the signal round the loop, the share of its Fourier
  power at modes ≥ 3 out of modes ≥ 2. A peanut is mode 2; folds are higher.
- **Fold wavelength** `λ`: loop perimeter / the mode (≥ 3) with the most power. **Body size** `D = 2·sqrt(Area/π)`.
- **Deep bays**: wall arcs that reach at least 3σ inside their own convex-hull chord.
- **Sorting** `S`: among A/B grain pairs closer than 1.5σ, the share of same-kind pairs minus the share expected if
  labels were shuffled (from the counts).
- **B domains**: connected clusters (link distance 1.5σ) of at least 20 B grains inside one body. **Layering**: mean
  distance to the nearest wall bond, A versus B.
- **Hairs**: P chains rooted on the outer face with at least 4 beads whose tip is at least 3·l0 outside the loop.
  **Struts**: the same rooted inside, at least 4 beads.
- **Divisions**: a loop at one census whose beads are found in two loops at the next, both daughters still present
  (by bead overlap) `T_live` = 2,000 steps later.

## S0 kernel (tests, not seeds)

Two runs from the same seed give the same digest; a different seed differs. Matter is the same integer at every step of
a 5,000-step run with all rules on. In that run no grain is ever on the wrong side of a wall it started inside
(checked by winding number at every census).

## S1 demixing (calibration seeds only; a mechanics check, not a claim)

600 A + 600 B grains mixed in a dish, no wall: `S ≥ 0.20` by step 5,000. Control (A–B and B–B entries set equal to
A–A): `S < 0.05`.

## S2 skin on a drop (gate seeds 1, 2, 3)

A drop of about 1,500 A grains inside a relaxed wall; wall growth on, grain production and fibers off; run until the
wall holds 1.6× its starting beads, then growth off for 2,000 steps.

- **Folds:** `E ≥ 0.35` and `H3 ≥ 0.40`, sustained over the growth-off tail.
- **Second length:** `λ ≥ 4·l0` and `D/λ ≥ 2.5`.
- **Not the bead spacing:** rerun with `l0` halved and the wall's physical moduli held fixed (the builder derives the
  scaling and writes it in the test): `λ` within 30% of the first run, on at least 2 of 3 seeds.
- **Stiffness sets it:** `λ` at `kb × 8` is larger than `λ` at `kb × 1` on all three seeds.
- **Controls that must fail the folds bar:** (i) no wall growth: `E < 0.10`; (ii) the drop made non-sticky (all
  attraction entries 0) at the same wall growth: reported, expected to round up or peanut (`H3 < 0.40`); if it also
  folds, cohesion is not the cause and the note must say so.

If "Not the bead spacing" fails, S2 is a negative and v1 stops for a reserve move (DECISIONS records which).

## S3 the owner's first experiment (gate seeds 1, 2, 3)

One founder body (wall, A and B grains, hair and strut bytes on), uniform light, exact ledger, 40,000 steps. Five
growth ratios `kWall : kGrain` chosen on calibration seeds and frozen: grain-led, two intermediate, balanced, wall-led.
No pinching in this stage (`minBeads` set above reach) so that one specimen develops.

- **Folds:** in the wall-led arm, `E ≥ 0.35`, `H3 ≥ 0.40` and at least 2 deep bays, sustained. In the grain-led arm
  `E < 0.15` (it inflates). The ratio, not the seed, must order `E`: wall-led > balanced > grain-led on every seed.
- **Differentiation:** `S ≥ 0.20` and layering differs by at least 1σ, sustained, in at least 3 of the 5 arms.
- **Chambers:** at least 2 B domains sustained in at least one arm on every seed. Control: with A–B entries equal to
  A–A, fewer than 2.
- **Appendages:** at least 5 hairs sustained in at least one arm on every seed, and a hair-length spread (longest ≥ 3×
  median). Control: `G_HAIR` = 0 gives 0.
- **More than one length:** in the best arm, `λ ≥ 4·l0`, `D/λ ≥ 2.5`, and median B-domain diameter differs from `λ` by
  at least 1.5×.
- **Ledger:** matter residual 0 at every census, every arm, every seed (a hard requirement, not a bar).

## S4 heredity and division (gate seeds 1, 2, 3, 4)

Pinching on, mutation on, uniform light, 60,000 steps from one founder.

- **Division:** at least 6 divisions per seed whose daughters both live `T_live`, on at least 3 of 4 seeds.
- **Resemblance:** over all recorded divisions (pooled over seeds), the Spearman correlation between a parent's mean
  byte and its daughters' mean byte 2,000 steps later is ≥ 0.5 for at least 3 of the 7 read bytes (bytes are copied, so
  this should pass; it checks the wall carries them through a pinch).
- **Form follows bytes:** two founders that differ only in bytes (a "folder" and a "rounder", chosen on calibration
  seeds), run apart: their descendants' median `E` at step 40,000 differs in the founders' direction on at least 3 of
  4 seeds.

## S5 evolution (gate seeds 1, 2, 3, 4), paired with a neutral twin

A founder population (8 bodies), patchy drifting light, mutation on, 100,000 steps (or as many as the machine allows,
with the number and the load written down before the run). The **neutral twin** has the same bytes carried, copied and
mutated, but every rule reads the founder's bytes instead of the bead's.

- **Persistence:** bodies alive at the end on at least 3 of 4 seeds, in both arms.
- **Selection on bytes:** for at least 2 of the 7 read bytes, the population-mean shift from the founder has the same
  sign on at least 3 of 4 seeds and is larger in size than both the same byte's shift in the neutral twin and the
  `G_MARK` byte's shift in the live arm, on those seeds.
- **Selection on form:** median `E`, hair count or body size at the end differs from the neutral twin in the same
  direction on at least 3 of 4 seeds.
- **Reported, not gating:** diversity of byte vectors across bodies, number of distinct morphotypes by eye from the
  contact sheet, lineage depth.

Four seeds cannot support a strong claim. A pass here reads "seen on four seeds, owed a confirmation on fresh ones".

## Amendment 1, 2026-12-15, before any run (after the advisor's review of the plan)

- **Measures made safe against jitter.** `E`, `H3`, `λ` and deep bays are computed on the loop **resampled at equal
  arc length** (512 points) and low-passed so that only wavelengths ≥ 8 dish units (4× the baseline `l0` of 2, the same
  physical cut-off in the fine `l0` arm) remain. `H3` uses curvature of that smoothed curve, modes 3 up to
  perimeter/8. The measures are unit-tested on synthetic loops first: circle and jittered circle (`E < 0.05`, no `λ`
  reported when the power above mode 2 is under a noise floor), peanut (`H3 < 0.2`), m-lobed rings (m = 5, 9: `λ`
  within 10% of perimeter/m, `H3 > 0.8`).
- **S2 confounds removed.** Grain decay is off in S2 (a shrinking drop would fold the wall by deflation). `minSplit` is
  0.6, so insertion continues under compression. A wall that stalls short of 1.6× its beads within the step budget is
  recorded as "did not reach the gate", not as a negative. Company (`needA`) is off in S2 so that growth does not
  depend on where the wall touches the drop; that arm is reported separately.
- **Every gate run saves its snapshots** (every census) so a later measure fix never needs a once-only seed rerun.
- **S5, selection on bytes, tightened.** `G_WALL` does not count toward the 2 bytes (it can rise by bead-level copying
  inside one ring). Each byte's shift is split into between-body (shift of the mean of body means) and within-body
  parts and the bar is on the between-body part. The share of **empty rings** (bodies with fewer than 10 grains) is
  reported at the end for both arms; if over half the live arm's bodies are empty rings the result reads "selection
  stripped the bodies", whatever the bytes did.

## Amendment 2, 2026-12-15, after S2 calibration (seeds 11, 12, 13), before any gate seed

Each change below was made while looking at calibration seeds only.

- **Wavelength statistic.** `λ` as "perimeter over the single strongest mode" jumped between neighbouring modes from
  one census to the next (seed 11, same dials: 13.5 to 20.5). The bars now use **`λc` = perimeter over the
  power-weighted mean mode (modes ≥ 3)**, which was steady (base 14.0, 15.6, 13.6). The single-mode `λ` is still
  reported.
- **`H3` is dropped from the folds bar.** After the low-pass every remaining power sits in modes ≥ 3, so `H3` read 1.0
  for a circle with jitter too (found by the measures' own tests). The folds bar is now `E ≥ 0.35`, `λc` not null (the
  noise floor) and at least 2 deep bays, sustained. The same replacement applies wherever `H3` appears in S3.
- **Stiffness arm is `kb × 4`, not × 8.** At × 8 (`kb` 0.24) the wall took up its growth as compression (`E` 0.13 at
  1.6× beads) because `ks` cannot be raised with it inside the step's stability limit. That is a limit of the
  integrator, not a finding.
- **Drop size 3,000 grains** (not "about 1,500"), so that body size over wavelength has room (D ≈ 84).
- **Sorting bar normalised.** `S` cannot exceed `2·pA·pB` (the two kinds' shares), so `S ≥ 0.20` is unreachable when
  one kind is under about 11%. The bar is `S / (2·pA·pB) ≥ 0.40`, which is the same number at equal shares.
- **Frozen S2 dials** (`DIALS.json`, key `s2`): `l0` 2, `kb` 0.03, `ks` 0.2, `kWall` 0.0002, 3,000 A grains, dish 256,
  relax 3,000 steps, grow to 1.6×, tail 2,000 steps (4,000 at half spacing), census every 250.

Calibration readings at those dials (not evidence): `E` 0.41 to 0.43 (base), `λc` base 14.0 / 15.6 / 13.6, half spacing
14.2 / 14.2 / 14.1, `kb × 4` 18.2 / 18.2 / 17.2; no-growth `E` 0.01; non-sticky drop (seed 11 only) `E` 0.28 with folds
by eye. S1 on seeds 11, 12, 13: `S` 0.48, 0.47, 0.48; control 0.00, 0.01, 0.01 (passes).

## Amendment 3, 2026-12-15, after the S2 gate, before any S3 run

- `λc` follows the low-pass cut-off (DECISIONS D14) and is no longer used in any bar. Wherever a wavelength is needed,
  S3 uses **finger and infold spacing**: perimeter divided by the count of excursions (below).
- **Outward and inward are counted separately.** The reference outline is the grain mass, not the wall: the ellipse
  with the same centroid, second moments and area as the body's grains. A wall bead at normalised radius ρ (1 = on
  the ellipse) is **out** if ρ > 1.15 and **in** if ρ < 0.85. A **finger** is a run of out beads, an **infold** a run
  of in beads; reported: counts, share of wall length in each, deepest ρ. `deepBays` is reported but gates nothing
  (it counts the gaps between fingers).
- S3 folds bar, restated: wall-led arm `E ≥ 0.35` sustained and at least 5 excursions (fingers + infolds) sustained;
  grain-led arm `E < 0.15`; `E` ordered by ratio on every seed. The result must say whether the excursions are fingers
  or infolds. "More than one length": excursion spacing ≥ 4·`l0`, body size over spacing ≥ 2.5, and median B-domain
  diameter differs from the spacing by at least 1.5×.
- **Chambers, an addition (reported, not gating):** infolds whose mouth closes are counted as lumens when a region of
  the body's interior outline holds no grain within 2σ and is bounded by wall on all sides.

## Amendment 4, 2026-12-15, before any S3 run

- **Excursion cut is absolute.** The relative cut (ρ beyond 1.15 or under 0.85) caught only the longest fingers on a
  large body (5 / 7 / 5 on the S2 gate base bodies, against 14 / 14 / 15 by the D14 count) and read small round bodies
  as wholly out. A wall bead is now **out** when it lies more than 4 dish units (2.5σ) beyond the grain-mass ellipse
  along its ray from the centre, **in** when more than 4 short of it. On the S2 gate snapshots this reads base
  12 / 9 / 11, `kb × 4` 8 / 7 / 8, no growth 0.
- **S2 verdict as it stands** (DECISIONS D13 to D15): folds met; stiffness sets spacing met (post hoc statistic);
  "not the bead spacing" **not met** (gate arm void, exploratory stable rerun shows dependence).
- **S3 runner:** every census row is saved; "sustained" is evaluated on every row of the last 30%, never on a median.

## Amendment 5, 2026-12-15, during S3 calibration (seeds 11 to 13 only), before any S3 gate seed

- **`E` for S3 is the raw polygon's.** The smoothed `E` resamples at 512 points; the wall-led bodies reach perimeters
  near 8,000, so it was undersampled there. Bars read `Eraw`.
- **Lobe width replaces excursion spacing in "more than one length".** Spacing was perimeter over the count of
  excursions, which grows with the wall however the body is built (it read 143 in a labyrinth). **Lobe width =
  2·Area / Perimeter** of the wall loop. The bar: in at least one arm, lobe width ≥ 4·`l0`, body size over lobe width
  ≥ 2.5, and median B-domain diameter differs from lobe width by at least 1.5×.
- **Words.** What calibration shows is outward lobes with clefts between them. Lumens (closed empty chambers) read 0
  everywhere, and "infolds" in the census are the clefts. The write-up says lobes and clefts, not folds and chambers.
  The "chambers" bar keeps its definition (at least 2 B domains: islands of one grain kind inside the other), and is
  reported as "inner domains".
- **Dials moved on calibration seeds:** the food stock is 9,000 units (it, not the rules, ends growth: `E` never
  plateaus while food lasts); a loose fiber piece decays at `kdLoose` 0.003 (cut pieces were cluttering the dish);
  fiber breakage `kdFiber` 0.0001 with `maxChain` 64, so breakage and not the cap sets hair length; the grain-led arm's
  wall byte is 6 (at 16 its `E` crept to 0.2).
- **Expected to fail, and left to fail:** layering (B forms islands throughout the body, not a core: at most 0.8
  against a bar of 1.6 on seed 11).
- **Gate runs save a snapshot at every census in the last 30%.**

## Amendment 6, 2026-12-15, during S4 and S5 calibration (seeds 11 to 13), before any S4 or S5 gate seed

- **S4 founders.** "Folder" = wall byte 176, grain byte 96 (the S3 wall-lean bytes). "Rounder" = wall byte 6, grain
  byte 255 (the S3 grain-led bytes). On calibration the rounder stays one round body and never divides, so the
  "form follows bytes" bar compares many small folder descendants with one round founder: it can pass, and it says
  less than it sounds. A third arm, **"lobed"** (wall 96, grain 160), divides slowly and is reported, not gated: on
  calibration its few large bodies had a HIGHER `E` (2.4 to 2.5) than the folder's many small ones (1.5), because
  pinching cuts a folder into pieces before it gets very folded. `E` rises with body size, so the note must not read
  the folder's lower `E` as "less folding per body length".
- **S4 resemblance** is computed on bytes 0 to 5 (byte 6, curvature, is switched off in these runs and is a second
  marker) and reported beside a permutation null (daughters shuffled between parents within a seed).
- **S5 protocol, changed from the first draft because calibration showed no turnover and no variation:** at the S4
  decay rates no body died in 50,000 steps, and with one founder vector and mutation 0.02 the body-mean bytes moved by
  0.1 (a body's trait is the mean over about 80 beads, so single mutations are averaged away). So: **16 founders with
  standing variation** (each founder's eight bytes = the base bytes plus a uniform offset within ±48, the same draw
  in both arms), mutation 0.1, wall decay 0.00008 and grain decay 0.00016 per step (so matter turns over several times
  in a run), food stock 24,000, dish 448, four drifting light patches, **150,000 steps** (cut to 100,000 before the gate, see DIALS.json and D22). The neutral twin reads the
  base bytes for every body. "Shift from the founder" is from the founders' mean at step 0.
- **Read bytes for the S5 bar are 1 to 5.** Byte 0 never counts (Amendment 1); bytes 6 and 7 are both markers.
- **Known limits, stated before the run:** bodies do not move or disperse, so daughters crowd their parent; four seeds;
  selection here can only sort among the founders' variation plus mutation at 0.1.

## Amendment 7, 2026-12-15, before any confirmation seed (phase 2: the owner asked to take the world further)

**Fresh-seed confirmation of S2, S3 and S4.** Seeds 21, 22, 23 (S2, S3) and 21 to 24 (S4), never run before, at the
dials frozen in `DIALS.json`, with the evaluators as committed in 2845be02 plus `tools/fold/fingers.ts` (committed
before the runs). Each run once. What is being confirmed is exactly what stood on the seen seeds:

- **S2** (`fingers.ts`; the finger count of Amendment 4 is now the named statistic, no longer post hoc): folds
  (base `E` at worst ≥ 0.35 over the tail, every seed); a stiffer wall gives fewer fingers (base > `kb × 4`, every
  seed); no growth, no folds (`E` < 0.05 and 0 fingers, every seed). The non-sticky arm is reported. The
  bead-spacing bar stays not met and is not rerun.
- **S3** (`bars.ts`): the ten bars that passed on seeds 1 to 3 must pass again: ledger, one body, wall-led folds,
  grain-led round, ordered, sorting, inner domains and its control, hairs and its control. The four that failed
  (layering, joint differentiation, hair spread, lengths) are expected to fail again and are reported.
- **S4** (`evo.ts --stage s4 --steps 60000`): division, resemblance, form follows bytes, ledger.

A result is called **confirmed** only if every listed bar passes on the fresh seeds. Anything else is reported as
"held on seen seeds, not confirmed", bar by bar.

## Amendment 8, 2026-12-15, before any phase-2 calibration result was read: the selection question, restated

Phase 2 asks one thing: **can a byte other than the growth bytes be selected, through what it does to the body?**
Every phase-2 population run (stages S6, S7, S8) therefore holds the two growth bytes equal across founders and
bars them from mutating (`mutMask` 252), so "grow faster" is not available. Sixteen founders, other bytes spread
as in S5, live arm against a neutral twin, plus a control arm with the mechanism off. Calibration seeds 11 to 13,
gate seeds 1 to 4, each gate run once at dials frozen in `DIALS.json`.

- **Primary statistic (registered now; it was post hoc in D25):** the paired-founder correlation. For byte k,
  across founders, the rank correlation between the founder's step-0 byte and its count of living descendant
  bodies in the live arm minus the same founder's in the neutral twin; pooled over the four seeds on within-seed
  ranks, with a two-sided permutation p from 2,000 within-seed shuffles (`evo.ts`).
- **One predicted byte and sign per mechanism, stated before calibration:**
  - **S6 hair thrust** (a hair pushes the wall bead it is rooted on): **hair byte (3), positive.** Also predicted:
    lines mix more than with thrust off.
  - **S7 self-shading light** (light recycles waste more slowly where particles are dense): **grain byte share is
    fixed, so the prediction is on the hair byte (3), positive, or the stiffness byte (5), either sign**: this
    one is exploratory and is labelled so; it can only "pass" on a byte named after calibration and confirmed at
    the gate.
  - **S8 wear at sharp bends** (wall beads at sharp turns die faster): **stiffness byte (5), positive.**
- **Selection bar (per mechanism):** the predicted byte's pooled paired-founder correlation has the predicted
  sign, magnitude ≥ 0.30 and p ≤ 0.01; the sign holds on at least three of four seeds; the same statistic computed
  **live-off-mechanism against the same neutral twin** (the control arm) is under half the size or not significant
  at 0.05; and neither marker byte (6, 7) reaches magnitude 0.30 with p ≤ 0.01. All four parts, or it is not
  shown.
- **Mixing bar (S6 only):** at the end, the mixing index (share of a body's four nearest bodies that belong to
  another founder line) in the thrust arm exceeds the thrust-off arm on every gate seed, and by at least 0.10 on
  the mean. Reported: spread and reach.
- **Form bars need a size:** any form difference claimed between arms must exceed twice the largest difference
  seen between the same two arms' *calibration* seeds with the mechanism off. (The S5 form bar had no size.)
- **Hard requirements as before:** ledger exact; persistence in every arm; completeness (step 0, final step,
  cadence, distinct seeds).

## Amendment 9, 2026-12-15, after one calibration seed (11) hinted at it, before seeds 12, 13 or any neutral twin were read

**S9: selection through wall stiffness, no added mechanism.** S5's world with the two growth bytes equal across
founders and barred from mutating (`run.ts --stage s9`); live arm and neutral twin; calibration seeds 11 to 13,
gate seeds 1 to 4 once, 100,000 steps.

- **Prediction: stiffness byte (5), negative** (softer-walled lines leave more descendant bodies).
- **Selection bar** as in Amendment 8, with no control arm: pooled paired-founder correlation for byte 5 ≤ −0.30
  with p ≤ 0.01; negative on at least three of four seeds; the same statistic in the neutral twin alone (founder
  byte against the twin's own descendant count) under half the size or not significant at 0.05; neither marker
  byte reaching magnitude 0.30 with p ≤ 0.01.
- **Also required, so that "more bodies" is not just "smaller pieces":** the same pooled correlation computed on
  descendant **wall beads** instead of bodies is reported. If it is not also negative (≤ −0.15), the result is
  worded as "softer lines make more, smaller bodies", not "softer lines take more of the dish".
- **Population shift, reported with its twin:** the between-body mean of byte 5, end minus start, live against
  neutral, per seed. Claimed only if negative on three of four seeds and larger than both markers' shifts.
- **The causal step (single founders, `run.ts --stage s4 --arm soft|stiff`, stiffness byte 32 against 224, all else
  equal; calibration seeds 11 and 12, gate seeds 1 to 4 once, 60,000 steps):** the soft founder ends with more
  confirmed divisions than the stiff one on at least three of four seeds. Reported: median raw `E` of the bodies
  and wall beads per body.
- If the selection bar passes and the causal step fails, the wording is "stiffness is selected, by a route we did
  not show". If the causal step passes and selection fails, "soft walls divide more, but that did not win in a
  population".

## Amendment 10, 2026-12-16, after the S9 gate was read, before any seed 21 to 24 population run

The S9 gate's registered prediction (stiffness) failed. An unregistered byte met every part of the selection bar:
the **share-of-B byte (2), negative** (lines that make less of the second grain leave more descendants). It was
written down in D35 before the gate was read, from the calibration arms, but it was not the registered
prediction, so on seeds 1 to 4 it is post hoc. It is registered now and tested on seeds never used for a
population run:

- **S9 confirmation, seeds 21 to 24, live and neutral, 100,000 steps, once.** Prediction: byte 2, negative.
  Selection bar exactly as Amendment 9 (pooled paired-founder correlation ≤ −0.30 with p ≤ 0.01; negative on at
  least three of four seeds; twin alone under half the size or not significant at 0.05; neither marker reaching
  0.30 with p ≤ 0.01), and the wall-bead version reported with the same ≤ −0.15 rule for the wording.
- **Causal step, single founders, seeds 21 to 24, 60,000 steps, once** (`run.ts --stage s4 --arm lowB|highB`, byte 2
  at 16 against 160, all else equal; `kb.ts --arms lowB,highB`): the low-B founder ends with more wall beads **and**
  more confirmed divisions than the high-B founder on at least three of four seeds.
- Only if both pass is it written as "selection on what a body is made of, shown and confirmed". If the population
  bar passes alone: "selected, route not shown". If it fails: "seen on four seeds, not confirmed".
