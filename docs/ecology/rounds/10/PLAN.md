# Round 10 Plan — `pelagic` (Open-Ended Integrated Ecology)

## 1. Evidence-Gated Integration Across Rounds 1–9

Round 10 (`apps/lab/src/pelagic/`, `/pelagic/`) synthesizes the most successful, mutually compatible mechanisms discovered across Rounds 1–9 into ONE zero-oracle, conserved-matter aquarium:

- **Included from empirical evidence:**
  - **R2 (`propel`):** Unified body-axis stroke propulsion (`duty 1..8`), integrated `(yaw, pitch)` angular inertia, unconditionally stable implicit anisotropic quadratic drag, and unilateral bed contact (`N >= 0`).
  - **R3 (`troph`):** Exact integer 3D `N_cell[546]` with conservative stochastic low-N transport, spatialized `bedSediment[78]`, finite column-conserved photon partitioning with self-shading, `vac`-only buoyancy, and toughness-based living-tissue predation.
  - **R4 (`morph`):** 2–9 conserved-mass articulated capsule trees with separate axial (`ax`) and lateral (`lat`) regional tissue compartmentalization and separate non-productive armor photon shading.
  - **R5 (`ontogeny`, selective):** Conserved variable-clutch propagule & investment ledger (`prop, inv`, iteroparous & semelparous); paid metamorphosis **dropped** per Round 5's negative result.
  - **R6/R7 (`sense` + `web`):** 100% zero-oracle local sensing (zero `findNearestTarget()`), pure mouth-contact feeding, compact 14-weight local policy reading chemical plumes, light gradients, and persistent 3D fluid wakes, plus local N-remineralization and bounded donor-debited photosynthetic exudate coupling.
  - **R8 (`engineer`, integrated dynamic habitat):** Conserved calcified `reefMass` with abiotic turnover + dynamic seeding flora (with low basal refuge `12` so gardens dynamically expand, shrink, seed onto reefs, and reshape the seabed without permanent zero-plant collapse!).
  - **R9 (`colony`, integrated adhesion):** Optional heritable physical stolon adhesion & conserved snapshot energy sharing (included cleanly from R9!).

## 2. Open-Endedness & Bedau–Packard Shadow-Normalized Measurement

- **Realized-pedigree shadow genome (Sol 6.1 + Opus 5.5 gold standard):** Every `PelagicBody` carries an unexpressed `shadow` genome initialized identically to the founder and mutated along the **exact same realized birth/death pedigree** using identical mutation kernels and bounds (with independent PRNG draw). Shadow traits NEVER affect survival or physics!
- **Coarse heritable component binning (`componentKey(g)`):** Quantizes `(dominantAx, dominantLat, invBin, secreteBin, stickBin, policySignPattern)` into discrete heritable components `i`.
- **Census every `240` ticks across 60 tank days (`57,600` ticks):**
  - Track cumulative component activity `a_i(t)` (summed census abundance over time) identically for the **real population** AND the **realized-pedigree shadow population**!
  - Let `θ` be the shadow population's 90th percentile component activity across Days 15–60.
  - Compute **diversity `D(t)`**, **new adaptive activity `A_new(t) = Σ_{a_i ∈ [θ, 2θ]} a_i`**, **excess adaptive activity `A_ex = A_new − A_new^shadow`** averaged over Days 40–60 (and compared to Days 20–40), plus **persistent novel components** (`>= 5` bodies for `>= 2` consecutive censuses never previously seen) vs recurrences!

## 3. Pre-Registered Controls & Common-Garden Adaptation Assay (`6` Unseen Seeds `701..706`, 60 Days = `57,600` Ticks)

| Condition | Forcing | Mutation | Purpose |
|---|---|---|---|
| `evolve` | Episodic conserved upwelling/turbidity pulses every 10 days (lifts ledgered bottom `N` & detritus upward; 0 matter created) | On | Full integrated open-ended regime |
| `steady_forcing` | Identical time-integrated light & mild continuous vertical mixing | On | Separates disturbance-driven novelty from steady-state ecology |
| `stasis` | Identical episodic pulses | Frozen after Day 15 (`t >= 14,400`) | Instrument check (`A_new` collapses after Day 15; isolates standing-variation sorting) |

- **Day-60 vs Day-15 common-garden assay:** Snapshot Day-15 and Day-60 evolved populations from each seed and compete them head-to-head (50/50 starting mix, mutation off, `4,800` ticks) in a fresh standardized upwelling tank to test whether late descendants genuinely outperform earlier ancestors (`day60WinShare > 0.50`)!
- **Unified matter invariant asserted every check:** `ΣN_cell + ΣbedSediment + ΣreefMass + ΣseedMotes + Σsites + Σsnow + Σbodies + Σguts === TOTAL_MATTER` (`0` errors across all runs).
