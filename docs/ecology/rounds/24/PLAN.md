# Round 24 Plan — `biofilm` (Benthic Biofilm Mats, Extracellular Matrix & Diffusive Micro-Niches)

## 1. Core Mechanisms (`apps/lab/src/biofilm/`, `/biofilm/`)

1. **Exact matter, ECM dissolution & gut-cap ledger (`0` errors):**
   - `ΣN_cell + ΣbedSediment + ΣecmMass + Σsites.mass + snow.length + Σbodies.mass + Σbodies.gut === TOTAL_MATTER`.
   - `bedSediment` starts at `14` per column; `static_mat` debits `8` per column cleanly from `bedSediment` before freezing `TOTAL_MATTER`.
   - `ecmMass = Int32Array(78)`, `ecmAcc = Int32Array(78)`, `ECM_MAX = 48`. Abiotic decay every tick (except `static_mat`): `ecmAcc[c] += 1 + (ecm >> 3) + (storm ? 8 : 0) + ((abs(u) + abs(w)) >> 3)`; at `>= 256`, `ecmMass[c]--`, `bedSediment[c]++`. Lifeless tank dissolves to exact `0` within `<= 256 * maxEcm` ticks.
2. **Benthic secretion (`ecmSecrete ∈ 0..4`, founder `1`):**
   - Every 16 ticks, bodies on the bed (`y <= FLOOR_Y + 32`) with `ecmSecrete > 0`, `mass > MIN_MASS + 4`, `energy >= 12`, and `ecmMass[col] < 48` roll `(key & 15) < ecmSecrete`; on success, `b.mass--`, `b.energy -= 8`, `ecmMass[col]++`, rebuild geometry, and `expelExcessGut(b)`. Identical eligibility/costs across `evolve`, `matrix_ghost`, and `well_mixed_N`.
3. **Conservative `N`-trapping & bounded shear braking:**
   - In `stepNutrients()` (`y === 0`), `r = allowRetention ? min(ecmMass[col], 32) : 0`; outgoing neighbor weights scale to `max(1, floor(w * 32 / (32 + r)))` so low-N cells retain positive escape probability while self-retention absorbs the difference with exact `ΣN` conservation!
   - In `well_mixed_N`, after `stepNutrients()`, pool all `N` across the `78` bottom cells (`y === 0`) and redistribute with `apportionIntegers(bedNTotal, ones78, out78, t % 78)` (exact `ΣN_bed` conserved!).
   - Bounded ECM shear braking on the bed (`y <= FLOOR_Y + 32`): `fEcm = allowShearDamp ? min(20, ecmMass[col] >> 1) : 0` via `applyBoundedHoldfast(nvx, 0, nvz, mEff, fEcm)` (resisting horizontal shear up to `fEcm`, never pinning!).
   - Self-shading: `ecmMass[col] >> 2` added to bottom-cell background light absorption identically across all arms with ECM.
4. **4-Arm Pre-Registered Confirmation (`8` Unseen Seeds `2401..2408`, 30 Days = `28,800` Ticks):**
   - `evolve`, `matrix_ghost`, `well_mixed_N`, `static_mat`.
   - **Pre-registered endpoints (95% paired bootstrap CIs):**
     - **F1:** benthic `meanEcmSecrete` (`evolve − matrix_ghost`).
     - **F2:** benthic `meanEcmSecrete` (`evolve − static_mat`).
     - **F3:** benthic `meanEcmSecrete` (`evolve − well_mixed_N`).
     - **F4:** spatial `corr(ecmMass, bottom N)` (`evolve` & `evolve − matrix_ghost`) and mat-vs-bare bottom-N ratio.
     - **F5:** `medianEcm`, `totalEcm`, and benthic biomass (`evolve` vs `static_mat`).
