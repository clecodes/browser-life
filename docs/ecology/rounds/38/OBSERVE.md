# Round 38 (`paleo`) — Observation & Research Question

## 1. Ecological Motivation (Arc D, Step 3 — Pillar 3: 300-Day Macro-Evolutionary Radiations & Mass Extinction Recovery)
Every prior round ran for 30–60 days (`28,800–57,600` ticks, ~25–50 generations). True paleontological phenomena — **adaptive radiation into vacated ecospace after a mass extinction, lineage replacement, macro-evolutionary guild shifts, and post-extinction diversity rebound** — unfold over hundreds of generations! Powered by Round 37 (`accelerator`)'s zero-allocation SoA TypedArray kernel, we can run full **300-day (`288,000`-tick, ~250–400 generation)** conserved ecological runs on unseen seeds!

## 2. Core Research Question
Over a **300-day (`288,000`-tick)** conserved pelagic ecology (4-species `C0..C3` stoichiometry + multi-scale `1..128` gape predation + 8-bit lock-and-key venom/detox + isolated realized-pedigree shadow genome), when a **conserved Day-120 mass-extinction pulse** (a severe 10-day dark/cold "impact winter" reducing surface irradiance to `10%` while conserving every atom of matter and returning dead biomass to sediment/carcass pools) eliminates `~70–90%` of standing biomass:
1. Does the surviving post-extinction clade undergo **genuine macro-evolutionary radiation & ecospace re-occupation** (re-evolving multi-guild functional diversity, larger body-size variance, and novel trait-and-interaction motifs exceeding `stasis_extinction` where mutation is frozen at Day 100 before the impact)?
2. Does an extinction pulse accelerate **lineage turnover and ecological novelty** relative to an unperturbed 300-day `no_extinction` control (same exact total 300-day photon budget redistributed evenly, or matched pre/post irradiance outside the 10-day impact window)?

## 3. Hard Physical & Experimental Requirements
- **Zero-error integer matter conservation (`0` errors)** across all `288,000` ticks including the Day-120 mass-extinction bottleneck.
- **Exact isolated shadow pedigree** running continuously across all 300 days (`288,000` ticks).
- **Pre-registered 4 arms (`6` unseen seeds `3801..3806` × `4` arms = `24` × `288,000`-tick runs):**
  1. `evolve_extinction` (300 days, Day 120–130 conserved dark impact winter `10%` sun, full evolution)
  2. `no_extinction` (300 days, normal irradiance throughout, full evolution — isolates impact-driven radiation & clade turnover!)
  3. `stasis_extinction` (300 days, mutation frozen at Day 100 BEFORE the Day-120 impact — isolates mutational adaptive radiation from clonal recovery!)
  4. `gradual_cooling` (300 days, identical total photon deficit spread gradually across Days 60–180 — isolates pulsed catastrophe vs gradual press stress!)
