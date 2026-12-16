# Round 36 (`nicheweb`) — Pre-Registered Plan

## 1. Mechanism (`apps/lab/src/nicheweb/model.ts`)
Unifies the three major validated Phase III positive mechanisms inside a single zero-oracle, exact-integer-conservation biosphere:
1. **Conserved 4-Species Stoichiometry (`C0..C3`, R31):** `G = [0, 2, 4, 7]`, `TISSUE_BUILD_COST = 16`, `CATABOLISM_RETURN = 7`, heritable `(rxIn, rxOut, rxRate ∈ 0..3)` with continuous enzyme upkeep (`0.004 * rxRate`) and zero perpetual-motion loops.
2. **Multi-Scale `1..128` Gape Predation + 8-Bit Lock-and-Key Venom/Detox (R28 + R32):** Whole-engulfment (`wPrey <= gPred && room >= prey.mass`) vs 1-unit nipping, pre-contact paid `toxinLoad`/`detoxLoad` upkeep (`0.004 * load`, unpaid goes `0`), individual-fitness chemical bite rejection (`dose = max(0, 8*aTox - aDetox*(8 - popcount8(tKey^dKey)))`).
3. **Bit-for-Bit Isolated Realized-Pedigree Shadow Genome:** Every body carries `shadow = { rxIn, rxOut, rxRate, toxinKey, detoxKey, divMass }` initialized from functional founder traits (or perturbed via `shadowSalt` for isolation testing), copied at birth and mutated with the EXACT same per-locus rates from a strictly domain-separated RNG stream (`seed ^ shadowSalt`). Never read by physics!
4. **E2-Web Ecological Interaction-Graph Detector (`InteractionWeb`):**
   - Frozen 112-guild taxonomy (zero arm/time/lineage inputs): `guild = (sizeBin ∈ 0..3) * 28 + (chemRole ∈ 0..6) * 4 + (toxinKey >> 6)`.
   - Tracks 4 realized ecological interaction types `{engulf=0, nip=1, chemReject=2, crossFeed=3}` in 960-tick windows (Days 1–30), logging both real motif counts `c_m(w)` and shadow-relabeled counts `c'_m(w)` on the exact same realized events!
   - Metrics:
     - `novelMotifsReal` / `novelMotifsShadow` (first window after Day 8 reaching `c >= 8` and staying `>= 8` in `>= 3` of next 5 windows — run identically in `stasis` with ZERO hard-coding!).
     - `activityExcess = A_real - A_shadow` (Bedau–Packard cumulative post-onset activity).
     - `persistentRichness` (mean motifs with `c >= 8`, Days 20–30) AND **`rarefiedRichness`** (subsampled without replacement to `M = 200` events per window across all 4 arms to eliminate population/event-count confounds!).
     - `modularityQ` vs `modularityNullQ` (Newman `Q` on Days 20–30 guild interaction graph vs degree-preserving edge-swap null).
5. **E1-Direct Head-to-Head Cross-Arm Tournament (`runDirectTournament()`):**
   - Takes same-seed Day-30 `evolve` (`E`) and `stasis` (`S`) worlds (identical burn-in through Day 8 = `7,680` ticks).
   - Samples 32 bodies per cohort ranked by `hash(seed, id)`, trimmed to equal initial matter.
   - Evaluates **all 3 arenas separately**: `Neutral` (fresh Day-0 environment), `Env-E` (`E`'s exact Day-30 `C0..C3`, sediment, sites, snow, water), and `Env-S` (`S`'s exact Day-30 snapshot).
   - Checkerboard slot sets `P0`/`P1` with slot-assigned body IDs, mutation off, `4,800` ticks, paired RNG across `(E->P0, S->P1)` and `(S->P0, E->P1)` (`score = 0.5 * (share_AB + share_BA)`).
   - **Mandatory symmetry gate:** `E` vs `E` MUST score **exact `0.5` (`50.0%`)** in unit tests!

## 2. Controls & Held-Out Protocol
- **4 arms (`seeds 3601..3608`, 8 seeds × 4 arms = 32 runs, 30 days = `28,800` ticks, plus 3-arena E1-Direct tournaments per seed):**
  1. `evolve`: full 4-species chemistry + gape + venom/detox + variable photon forcing (`sin` modulation, exact matched 30-day integer photon total!)
  2. `stasis`: identical burn-in through Day 8 (`7,680` ticks), then `noMutation = true` identically — direct cross-arm tournament opponent & post-freeze E2-Web detector test!
  3. `constant_env`: full evolution under **exact matching 30-day integer total incident photons** without temporal wave forcing.
  4. `chem_flat`: full evolution with single nutrient pool `C0` (`catalysis_off` / `venom_off`) — isolates whether multi-species chemistry + venom expands interaction-graph richness & modularity!

## 3. Pre-Registered Endpoints
- **E1-Direct:** `evolve` biomass share vs `0.50` reported **separately** in `Neutral`, `Env-E`, and `Env-S` across 8 paired seeds (`>= 6/8` wins & 95% CI `> 0.50` in all 3 arenas for general dominance).
- **E2-Web:** `persistentRichness`, `rarefiedRichness`, `modularityQ` (and `Q - Q_null`), `novelMotifsReal` vs `novelMotifsShadow` (and honest `stasis` post-freeze novelty!), comparing `evolve` vs `stasis`, `constant_env`, and `chem_flat`.
- **Integrity:** `0` matter errors, `0` gut-cap violations, exact `4,800`-tick full-schema shadow isolation test, exact `50.0%` tournament symmetry test, and exact `evolve === constant_env` 30-day integer photon parity!
