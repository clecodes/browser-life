# Round 40 (`gaia`) — Pre-Registered Plan

## 1. Unified Architecture (`apps/lab/src/gaia/model.ts`)
Combines ONLY experimentally validated mechanisms from Rounds 1–39 inside Round 37's high-throughput zero-allocation SoA kernel with `B ∈ {1, 3}` basins (`totalTicks = 300 * DAY = 288,000` ticks):
1. **Validated Core Subsystems:**
   - Conserved 4-species `C0..C3` stoichiometry & enzymatic recycling (R31)
   - Multi-scale `1..128` gape whole-engulfment vs nipping (R28)
   - 8-bit lock-and-key venom/detox with pre-contact paid upkeep & rejection (R32)
   - Conserved 3-basin heterogeneous aperture-ring migration with globally unique body IDs (R39)
   - Bit-for-bit isolated realized-pedigree shadow genome across all 300 days (R20/R32/R36)
2. **Exact 300-Day Integer Photon & Matter Parity:**
   - **`gaia_evolve`:** 3 heterogeneous basins (`46% / 34% / 20%` light shares, distinct temp/turbidity), variable multi-timescale wave forcing + conserved periodic dimming pulses (zero oracle kills!), full evolution for `288,000` ticks.
   - **`gaia_stasis`:** Forks bit-for-bit from `gaia_evolve` at Day 30 (`t = 28,800`, verified identical state hash!), then gates live mutation off through Day 300 while keeping identical forcing and shadow mutation.
   - **`constant_single_basin`:** 1 homogeneous basin matching total volume, exact `TOTAL_MATTER`, and **exact identical 300-day cumulative integer incident photons** (`BigInt` verified equality across all 3 arms!).

## 2. Pre-Registered Benchmark Gates (`seeds 4001..4006`, 6 seeds × 3 arms = 18 × 300-day runs)
1. **E1-Direct (Separate per Opponent × Arena, paired RNG slot-swapped `4,800`-tick tournaments):**
   - Compete `Day-300 gaia_evolve` vs `Day-300 gaia_stasis` AND `Day-300 gaia_evolve` vs `Day-30 ancestral` across **3 separate arenas**: `Env-Evolve`, `Env-Stasis`, and `Neutral` (Day-30 fork abiotic state).
   - Mandatory symmetry test: identical-cohort self-play MUST equal exact `0.5` (`50.0%`).
   - Report all 6 `(opponent × arena)` cells separately (`>= 5/6` wins & 95% CI `> 0.50`); scope claims strictly to passing arenas!
2. **E2-Web + Red Queen (Days 30–300):**
   - 112-guild ecological interaction-graph detector: real vs shadow novel motifs, matched-count rarefied richness (`M = 200`), Newman modularity `Q` vs `Q_null`, and honest un-hardcoded `gaia_stasis` post-freeze novelty check!
   - 5-epoch Red Queen chemical time-shift assay (`Days 60, 120, 180, 240, 300`): `S_shift_excess = S_shift_func - S_shift_shadow` and `S_shift_common_excess` (`gaia_evolve` vs `0` and vs `gaia_stasis`).
3. **E3-Archipelago & Forcing (`gaia_evolve` vs `constant_single_basin`):**
   - Lineage turnover per 60 days, Day-300 max pedigree depth, and rarefied interaction-graph richness (explicitly noting this tests variable forcing + 3-basin heterogeneity jointly).
4. **Hard Integrity Tripwires:** `0` global matter errors across all `18 × 288,000` ticks, exact `BigInt` 300-day photon parity across all 3 arms, exact Day-30 fork hash match, exact `50.0%` self-play symmetry, and verified full-schema shadow isolation!
