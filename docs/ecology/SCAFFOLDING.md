# Scaffolding Inventory — Authored vs Emergent Mechanisms

This living inventory tracks every authored assumption inherited from **Shallows** (`9459bbae`) and records which mechanisms have been replaced by emergent/evolving ones across the 10-round programme.

| Subsystem | Shallows Baseline (Round 0) | Current Status | Replaced In | Remaining Scaffolding |
|---|---|---|---|---|
| **Environment (Water, Sun, Tides, Heat, Currents)** | Tidepool 3D integer cellular grid (`13×7×6`) with rotating sun, seasons, tides, shade & drag | **Kept as physical substrate** | — | Driven cellular fluid (not Navier-Stokes); static background terrain rocks/coral fans (non-mass scenery) |
| **Matter Conservation** | Strict integer conservation (`sediment + snow + sites + movers = const`) | **Foundational invariant** | — | Discrete integer mass units |
| **Primary Producers (Ribbon Gardens)** | 30 fixed rooted sites growing from sediment in light, shedding buoyant `bloom` motes | **Supplied (Round 0)** | Pending | Fixed root locations & plant physiology (target for ecosystem engineering / co-evolution in later rounds) |
| **Species / Niches (`Kind`)** | 5 hardcoded species (`shoal`, `grazer`, `shrimp`, `jelly`, `hunter`) with fixed diet & depth rules | **Replaced (Round 1)** | Round 1 (`strata`) | Plant producers still fixed; filter tissue density bias (`-2/unit`) to remove in R2 |
| **Heredity & Population Turnover** | None (immortal fixed cast, zero reproduction, zero mortality) | **Replaced (Round 1)** | Round 1 (`strata`) | Minimal asexual division + simplex mutation; developmental ontogeny still basic |
| **Locomotion & Steering** | Hardcoded species velocity targets (`steer()`) + preset schools | **Replaced (Round 2)** | Round 2 (`propel`) | Unified body-axis stroke actuator, implicit anisotropic quadratic drag & unilateral bed contact; 8-tick stroke oscillator & nearest-food aim remain supplied |
| **Metabolism & Energetics** | Single currency (mass only); no energy expenditure or metabolic pathways | **Replaced (Round 3)** | Round 3 (`troph`) | Finite shared column photons, conserved 3D dissolved `N_cell[546]`, evolving autotrophy/mixotrophy/living predation/detritivory; 30 rooted plants still share the bed |
| **Morphology & Anatomy** | 5 bespoke static SVG illustrations keyed on `m.kind` | **Replaced (Round 4)** | Round 1 (6-section spine) → Round 4 (`morph`, 2–9 articulated capsules) | Geometry-derived effective coefficients (approximate continuum fluid integrals); continuous skin envelope & tissue-keyed organs |
| **Reproduction & Development** | None | **Replaced (Round 5)** | Round 1 (minimal split) → Round 5 (`ontogeny`, variable clutch + paid metamorphosis) | Conserved multi-propagule iteroparous/semelparous reproduction & mass-triggered metamorphosis (direct development favored by selection under continuous tank conditions) |
| **Sensing & Behaviour** | Omniscient nearest-item radius scan (`seek()`) | **Replaced (Round 6)** | Round 6 (`sense`) | `findNearestTarget()`, scripted light-climb, and mid-depth homing deleted; pure mouth-contact feeding + paid local sensors & recurrent weights (zero-oracle 8/8 viability proven; adaptive chemotaxis advantage not yet demonstrated over blind cruising) |
| **Ecological Interactions** | Hardcoded hunter-scatter & scale-bite | **Supplied (Round 0)** | Target: Round 7 (`web`) | Hydrodynamic slipstream wakes + local conserved N/exudate cross-feeding next |
| **Ecosystem Engineering** | Only fixed plant shade/drag | **Partial (Round 0)** | Target: Round 8 | — |
| **Multicellularity / Higher-Order Individuals** | None (point-mass movers) | **Absent (Round 0)** | Target: Round 9 | — |
