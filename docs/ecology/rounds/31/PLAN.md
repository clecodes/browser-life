# Round 31 (`chemnet`) — Pre-Registered Plan

## 1. Mechanism (`apps/lab/src/chemnet/model.ts`)
1. **Conserved 4-species integer dissolved pool (`chem = Int32Array(4 * N)`):**
   - Species potentials: `G = [0, 2, 4, 7]` (`C0` mineral, `C1` & `C2` intermediates, `C3` dissolved organic waste).
   - Tissue thermodynamics: `TISSUE_BUILD_COST = 16`, `CATABOLISM_RETURN = 7`. Building 1 tissue unit from `C0` spends `16` energy; catabolizing it returns `7` energy + 1 `C3` (`G = 7`), and the maximum possible catalytic cascade `C3 -> C2 -> C1 -> C0` yields `3 + 2 + 2 = 7` energy (`7 + 7 = 14 < 16`, strictly dissipative across every possible closed loop!).
   - Sediment remineralization credits `C0`. Phototroph and plant-site assimilation withdraw strictly from `C0`. Digestion leftover & catabolism credit `C3` (or `C0` in `single_pool`, dissipating the removed chemical potential with zero credit).
   - **Abiotic decay (every arm):** Each unit of `Ck` (`k >= 1`) decays `Ck -> C_{k-1}` with probability `1/256` per tick (`(amt >> 8) + bernoulli((amt & 255) / 256)`), relabeling matter with zero energy credit.
2. **Heritable catalytic enzyme (`rxIn ∈ 1..3`, `rxOut ∈ 0..rxIn-1`, `rxRate ∈ 0..3`):**
   - Founders start at `rxIn = 3, rxOut = 2, rxRate = 1` identically across all 4 arms.
   - Yield per converted unit: `Y(in, out) = (G[in] - G[out]) - (span - 1)` where `span = rxIn - rxOut`:
     - Single steps (`span = 1`): `3->2: 3`, `2->1: 2`, `1->0: 2` (chain total `= 7`).
     - Multi-step jumps: `3->1: 4`, `2->0: 3`, `3->0: 5` (higher per-reaction yield, strictly lower than full chain `7`).
   - **Pre-reaction paid upkeep (all 4 arms):** Every tick before catalysis, charge `cost = 0.004 * rxRate * span`. If `energy >= cost`, debit and set `activeRxRate = rxRate`; else set `activeRxRate = 0` (deactivated for that tick).
   - **Authoritative single withdrawal:** In each cell `ci`, living bodies with `activeRxRate > 0` take turns in rotating order `(t + ci) % len`, withdrawing up to `activeRxRate` quanta directly from `chem[rxIn * N + ci]`, crediting `chem[rxOut * N + ci]`, adding `Y` energy (capped at `maxEnergyOf(mass)`), and updating `lastProducer[rxOut][ci] = b.founderId` (recording cross-lineage conversion whenever `lastProducer[rxIn][ci] !== 0 && lastProducer[rxIn][ci] !== b.founderId`).
3. **Controls:**
   - `evolve`: Full 4-species catalysis + spatial plumes.
   - `catalysis_off`: Identical upkeep, genomes, transport, and decay; catalytic conversions skipped.
   - `single_pool`: All dissolved matter collapsed to `C0` (`C1 = C2 = C3 = 0` always, removed potential dissipated); upkeep paid identically.
   - `well_mixed_chem`: Every tick, redistribute global totals of `C1`, `C2`, `C3` uniformly across all `N` cells via exact deterministic `apportionIntegers` (preserving exact integer species totals; `C0` stays spatial so phototroph uptake is matched).

## 2. Held-Out Confirmation Protocol
- **Unseen seeds:** `3101..3108` (8 seeds × 4 arms = 32 runs), `28,800` ticks (30 days).

## 3. Pre-Registered Endpoints
- **P1 (Catalytic selection & guild diversity):** Mean `rxRate`, catalytic guild count (`>= 5%` population share), and dissolved `C1..C3` Shannon entropy in `evolve` vs `catalysis_off`, `single_pool`, and `well_mixed_chem`.
- **P2 (Syntrophic cross-feeding):** Total catalytic reactions, cross-lineage conversion count (`xfeedTotal`), and final living population across arms.
- **Safety gate:** `0` matter errors, `0` gut-cap violations, darkness exhaustion verified, and all cycle net energies `<= 0`.
