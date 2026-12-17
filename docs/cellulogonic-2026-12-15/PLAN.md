# Can selective contact help a Reef body recover?

**Cadence Garden research plan · 15 December 2026 · Proposed exploratory work**

Start with a small physics experiment in **Reef**. Let nearby cells with similar local signals briefly hold together. Keep the permanent bonds that define a body unchanged by this rule. First establish whether the same cells actually rearrange. Then ask if that rearrangement helps a wounded body regain its structure.

**Recommendation** — Build the observer and the fixed-cell experiment first. Defer changes to the main simulator, a 3D port and new genome fields. A positive result here would justify a recovery experiment. It would still leave reproduction, heritability and open-ended evolution to be demonstrated.

[Local study and source analysis](STUDY.md) · [Cellulogonic data](embryo.csv) · [Reef data](reef.csv) · [Cadence Garden research goal](../plan.md)

## Why this experiment

In 240 exploratory Cellulogonic trajectories, the most informative mechanical change was **which neighbors could attach**. Removing the surface-dependent reach of attachment reduced geometric clustering by 15–20 percentage points across three alternatives. Making every existing bond equally hard to break changed it by just 1.63 points. Resetting initial regulatory state, fate and surface class produced perfectly matching bonds in a population with a single fate in all 24 seeds. These results motivate two design decisions.

- Test a local, reversible contact rule. Keep identity, ancestry and function out of its inputs.
- Measure geometry independently of the contact graph and score useful recovery independently of geometry. Clones can start together, a cell can change phenotype in place, and losing dissimilar neighbors can make a damaged population look more orderly.

### What Reef already gives us

This checkout is on the older recovery branch. The implementation target is the [Reef model at 7ca7774d](https://github.com/clecodes/browser-life/blob/7ca7774d9cdb1f16c5f2847039d88291c483bd1d/apps/lab/src/reef/model.ts), read directly from local Git. Use that revision as the comparison baseline and reconcile later changes before implementing. The existing [Rung 2 pilot](https://github.com/clecodes/browser-life/blob/7ca7774d9cdb1f16c5f2847039d88291c483bd1d/docs/reef-2026-11-20/RUNG2-PILOT.md) found coexistence and variation in multicellular share. Those tank averages leave open whether individual bodies recover.

We ran the unmodified model with the Rung 2 full grazing and swimming settings, 40×20 tiles, 24 founders, 20,000 steps and seeds 1–4. Matter residual was zero at every 1,000-step check. The table uses 11 censuses per seed from 10,000 through 20,000 inclusive. Repeated sightings count as observations of the same system. **Four worlds are the replication units.**

| Seed | Mean cells in multicellular bodies | Bond observations | Unbonded pairs under 2.36R | Of those, 2R to 2.36R | Mean absolute morph0 difference, bonded / unbonded |
|---|---:|---:|---:|---:|---:|
| 1 | 83.4% | 1,723 | 2,301 | 588 | 0.014 / 0.054 |
| 2 | 85.1% | 1,426 | 2,248 | 638 | 0.012 / 0.049 |
| 3 | 91.6% | 1,643 | 2,382 | 596 | 0.013 / 0.050 |
| 4 | 53.9% | 808 | 1,495 | 463 | 0.014 / 0.069 |

R is the cell radius, 3 world units. The outer distance is Reef’s existing grazing radius. Among 5,600 sampled bonds, 3,036 were stretched beyond rest length, but the longest reached just 75.3% of the break distance. These end-of-step snapshots miss transient stretching and already broken edges. The cumulative break counter includes deaths. **Do not infer that mechanical rupture never happens.** Log the cause at the branch that breaks each bond.

There were 2,285 unbonded pair observations in the outer contact band. The larger signal differences in the table cover *all* 8,426 nearby unbonded pairs, including overlaps and indirect relatives. Bond diffusion itself makes bonded cells similar. Check signal contrast within the outer band and before contact in the next pilot.

## First implementation

Use an isolated experiment in the Reef codebase. The field-based [version 1 world](../rules.md) has different physics. Its polymer gradient is a useful later comparison, with no direct counterpart to a pair of identified cells.

| Proposed change | Implementation and acceptance check |
|---|---|
| `apps/lab/src/reef/observe.ts` | Add a read-only observer of geometric neighborhoods. Use periodic x and bounded y. Report stable cell IDs, distance, tissue membership, signal values, time since division and neighbor turnover. Keep wall time and renderer state out of results. Test a seam crossing, equal-distance ties and a one-label population. |
| `apps/lab/src/reef/model.ts` | In the existing unordered contact pass, add a default-off mechanical interaction. At the overstretch and death branches count break causes separately. Keep the original iteration order and random stream. Leave the default configuration shape alone. |
| `experiments/reef/run-contact.ts` | Run paired fixtures and later wounded worlds. Emit one summary per seed and arm plus a streamed event table for captures, releases, breaks, births and deaths. Save config, code revision, seed, initial digest, terminal digest and per-census residuals. Keep observer randomness separate. |
| `apps/lab/test/reef.test.ts` | Verify unchanged off trajectories, identical trajectories with logging on/off, deterministic restart by seed, equal-and-opposite impulses, exact matter closure and cleanup on death. A contact alone must never create a body or transfer nutrients, energy, signals, grazing protection or buoyancy. |

**Candidate rule for the first pilot.** For an unbonded pair define similarity s = max(0, 1 − |morph0ᵢ − morph0ⱼ| / 0.10). Within 2R ≤ d < 2.36R, allow capture when d < (2.06 + 0.30s)R. Record a temporary pair of IDs separately from permanent bonds. Retain the contact until d ≥ 2.36R, either endpoint dies, a permanent bond forms, or 12 mechanics steps elapse. Do not recapture on the release step. While held, add an inward impulse of min(0.05, 0.08 × max(0, d − 2R)) to each endpoint along their line of centers, with opposite signs. Preserve steric repulsion. Process each unordered pair once. Log repeats and cumulative impulse. For the default grid 2.36R is smaller than one tile. Guard that assumption or expand the stencil for other settings.

These constants are proposed starting values. Temporary attraction approximates part of Cellulogonic docking. Its permanent bond formation and fate program are absent here. Reef uses floating-point motion and exact integer matter. Track speed, overlaps and impulse totals to catch mechanical artifacts. Avoid claims of exact mechanical energy closure.

## Decision sequence

### 1 · Can cells rearrange under fixed labels?

Build 16 mixed fixtures with seeds 6101–6116. Use 64 cells in a jittered 8×8 patch at spacing 2.1R, away from boundaries, with 32 each at morph0 = 0.2 and 0.8 randomly assigned once. Use independent uniform x/y jitter within ±0.05R, zero initial velocity and identical remaining traits. Run 500 mechanics steps with steric contact, damping and the candidate interaction only. Disable division, death, grazing, random motion, gravity, signaling, anchoring, swimming, permanent bonds and phenotype updates. Use a fixture harness that calls only the shared pair-force and damped integration routines. The production mechanics loop adds jitter even when swimming is off. Verify the frozen cohort and labels every step.

Run the same initial fixture in four arms. **Off** preserves the reference. **Selective** uses the rule above. **Uniform** uses a constant reach chosen on four separate calibration fixtures (6001–6004) from 2.06R to 2.36R at 0.02R intervals to minimize the absolute difference in mean occupied pair-steps from selective, ties to shorter reach. **Shuffled** uses a fixed permutation of the labels only for computing reach. Keep the original labels for scoring. Freeze calibration before evaluating. Count each held unordered pair once per step, including steps at zero tension. Sum the magnitudes of the applied contact impulses once per pair. If either selective aggregate is zero, stop for lack of mechanical exposure. If uniform and selective differ by more than 10% of the selective arm in either aggregate, report the comparison as inconclusive.

For each cell choose the closest other cell by distance, ties to lower ID, regardless of contacts. Let S be the matching fraction minus the expected fraction under label permutation (31/63 here). Score the change in S from step 0 to 500. Report nearest-neighbor ID turnover, median neighbor distance and fraction isolated beyond 2.36R. Repeat scoring after replacing the labels with a single class. This negative control must give S = 0.

**Advance** only if selective beats both uniform and shuffled by ≥0.05 in mean change and beats both within at least 12 of the same 16 fixtures, with ≥20% of cells changing nearest neighbor on average and no increase in mean isolated fraction above five percentage points versus uniform. A null result ends this proposal at the tested settings. A positive result shows that engineered selectivity can rearrange cells. The two artificial labels end here.

### 2 · Does rearrangement help the same body recover?

Return to full Reef. Use normal continuous morph0, existing founders and the Rung 2 settings above. Run seeds 6201–6216 to step 10,000 with contact off. Choose the largest permanently bonded body of at least 12 cells, breaking ties by smallest member ID. Record ineligible seeds. Replay from seed to identical pre-intervention hashes for every arm. No selection after seeing treatment outcomes.

Remove the top quarter of that body by cell count, starting at the smallest y, rounding down, ties by lower ID. Return each removed cell’s mass and stored nutrient to local detritus, clean up incident edges and check the residual immediately. Record fraction of target matter removed. Before any arm runs, apply two eligibility checks to the same virtual cut for every treatment and sham.

- Exclude an undamaged case if the immediate remnant already satisfies the recovery rule below.
- Exclude an impossible case if no remaining permanent component holds at least half the uncut target IDs. Reef adds permanent edges at division only, so separated branches cannot rejoin. Record these two exclusions and missing targets separately. Never replace an excluded seed.

Pair each wounded world with an intact sham. Start the contact rule after the intervention and run 2,000 further steps. Compare off, selective, uniform and shuffled. Calibrate uniform again by the same grid search on separate wounded living worlds 6051–6054. Apply the same cut and eligibility checks. If fewer than two qualify, report calibration failure and stop. For each reach, compare mean total occupied pair-steps over steps 10,001–12,000 to selective, weighting eligible calibration worlds equally. Freeze the minimizing reach (shorter on ties) before running evaluation seeds. Use it unchanged for wounded and sham worlds.

For shuffled, permute current signal values over living IDs at each mechanics step using a separate deterministic stream. This also changes temporal correlations. Report it as a sensitivity check.

**Score recovery** at step 12,000. Identify the permanent component containing the most original uncut IDs, ties by smallest member ID. Require it to retain at least half those IDs and regain ≥80% of the pre-cut vertical span and ≥80% of pre-cut bound matter (mass plus stored nutrient). Score no remnant as failure. Newcomers alone cannot qualify. Record the same outcome for the sham using the same target IDs and virtual cut list. Report each condition separately, including raw span, matter, canopy light uptake, deaths, grazing, divisions and cumulative contact impulse.

**Track movement** every 50 steps starting immediately after the intervention. For each observation, take the original uncut IDs still alive and use this same subset at the cut and at the observation. Record median displacement relative to the cohort’s mean displacement (unwrap x at every step), the fraction changing nearest survivor, and the mean absolute difference in frozen pre-cut morph0 between each ID and its nearest survivor. Use the fixture distance and tie rules. Subtract the corresponding cut-time mixing score for this subset. Compare the subset’s starting score to that of the full uncut cohort to assess survivor bias. Report fewer than two survivors as unavailable. A recovery gain without extra neighbor turnover and reduced signal differences relative to uniform supports a contact effect only. It leaves the sorting explanation unsupported.

Paired seeds share a starting world. Once events diverge, Reef’s sequential random draws may differ.

**Stop** for any conservation or replay failure. If fewer than 12 seeds qualify, the assay needs redesign. If mechanical exposure is zero or mean occupancy or impulse differs by more than 10% between selective and uniform in wounded worlds, leave causation unresolved. To advance, require at least three net additional recoveries over each of uniform and off on eligible pairs, a larger gain for wounded than sham worlds against each, and no loss of more than one sham success versus off. Report all discordant pairs. These are proposed engineering screens, with no significance claim. Large effects confined to altered grazing warrant a grazing-off follow-up before attributing repair to organization.

### 3 · What would justify changing Cadence Garden?

If both screens pass, freeze a separate protocol with fresh seeds, a powered paired design, prespecified missingness rules and an independent recovery measure. Check whether long-run selection improves the trait over neutral and mutation-disabled controls. Only then consider a field analogue with bounded integer arithmetic, CPU/WGSL parity, checkpoint replay and a deliberate rule-version decision. Keep the frozen ensemble, historical hashes and existing endpoints untouched. A live contact effect by itself says nothing about the evolution of a reproducing collective.

## Run it again

The local sibling checkout is `../cellulogonic-mecha`, pinned to `da99b117f888eb6557e351f8252baec41c76d387`. The [observatory](http://127.0.0.1:8788) starts in embryo mode. The native CLI is named `cellulogonic_linux` on macOS too. To restart the viewer when it is stopped, run these commands from the Cadence Garden root.

```sh
cd ../cellulogonic-mecha
./bin/cellulogonic_linux embryo --epochs 200 --size 32 --seed 5000
./bin/cellulogonic_linux stats --pairs 24 --epochs 180 --size 32
node web/server.mjs
```

For a fresh checkout, use the [upstream POSIX build instructions](https://github.com/0thernes/cellulogonic-mecha/tree/da99b117f888eb6557e351f8252baec41c76d387#quickstart). The experiment reproduction below compiles its own temporary C binary and exports the two pinned Reef modules from local Git. It requires Python 3.10+, a C11 compiler and Deno. It compares both raw CSVs byte for byte without overwriting them.

```sh
bash docs/cellulogonic-2026-12-15/reproduce.sh
```
