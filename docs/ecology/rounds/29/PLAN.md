# Round 29 (`pelagobenthic`) — Pre-Registered Plan

## 1. Mechanism (`apps/lab/src/pelagobenthic/model.ts`)
1. **Unified 3-Mesa Terrain (`bedY(x, mode)`):**
   - `W = 13 * 512 = 6656`. Three sunlit reef mesas span `x ∈ [256, 1792]` (mesa 0), `[2560, 4096]` (mesa 1), and `[4864, 6400]` (mesa 2), each `1536u` wide (`3` grid columns each, `9` mesa columns total, `4` trench columns total).
   - Mesa elevation: `MESA_Y = FLOOR_Y + 420` (`478u`); trench elevation: `FLOOR_Y = 58u`.
   - Flood-fill of sunlit substrate cells returns **3** connected components in `evolve` / `no_metamorphosis` / `free_remodel`, and **1** in `continuous_reef` (flat bed at `MESA_Y`).
   - **Swept wall collision:** A body moving horizontally from `x0` at `y0 < MESA_Y` toward a mesa column cannot tunnel through or snap onto the mesa top — its `x` is clamped outside the mesa wall with damped rebound unless `y0 >= MESA_Y` (swimming over the mesa!).
2. **Exact Per-Tick Photon Parity Across All Arms:**
   - Compute total surface photons `P_total(t)` identically per tick across all 4 arms.
   - In `continuous_reef`: distribute `P_total` uniformly across all `13 × 6 = 78` columns.
   - In 3-mesa arms: set all `4 × 6 = 24` trench columns to **0** surface photons and distribute `P_total` across the `9 × 6 = 54` mesa columns via exact integer largest-remainder apportionment, guaranteeing `Σ_col I(col, t) === P_total(t)` every tick!
3. **Deterministic Single-Mesa Storms (`STORM_PERIOD = 960`):**
   - At every `t > 0 && t % 960 === 0`, pick `k = key(seed, t, 8801) % 3`.
   - In 3-mesa arms, target mesa `k`; in `continuous_reef`, target virtual third-width strip `k` (`x ∈ [k*W/3, (k+1)*W/3)`).
   - Clear every body in stage `"adult"` or `"remodeling"` on that footprint (preserving `"larva"` swimmers and the other two mesas/strips). Each victim drops exact `mass` carcass motes + `gut.length` waste motes; exact integer matter residual `= 0` asserted immediately, including empty-target storms.
4. **Multi-Scale Life History & Irreversible Paid Remodeling:**
   - **Genome:** `lax, llat` (larval tissue mixes, sum 8), `ax, lat` (adult mixes, sum 8), `larvaMass ∈ 1..4` (brooded propagule mass), `divMass ∈ 10..48` (adult division threshold), `cueThr ∈ 0..6`, `budN, angle, aspect, axialBias, duty, whiskerLen, eyeSize, w[14]`. Adult growth cap = `64`.
   - **Stage state machine (`"larva" -> "remodeling" -> "adult"`):**
     - Newborns spawn in `"larva"` stage with mass `larvaMass` and express `(lax, llat)` geometry (`no_metamorphosis` pins `lax=ax, llat=lat` permanently).
     - Settlement eligibility requires: stage `"larva"`, `age >= 24`, on a sunlit mesa top (`isSunlitMesa(x, mode)` and `y <= bedY(x, mode) + 52`), local light `>= cueThr * 12`, and `energy >= D + 18` (where `D = metaDistance(genome)` in `evolve`, `0` in `free_remodel` and `no_metamorphosis`).
     - Upon settling: debit `energy -= D_pay` once, set `stage = "remodeling"`, `remodelLeft = 6 + (metaDistance(genome) >> 1)` (using `metaDistance` in `free_remodel` too so duration & vulnerability match!).
     - During `"remodeling"`: feeding and reproduction are disabled; `remodelLeft` decrements monotonically each tick regardless of shrinkage/starvation/darkness (no rollback!). When `remodelLeft === 0`, stage becomes `"adult"`, geometry switches to `(ax, lat)`, and `expelExcessGut(b)` runs immediately in the same tick!
   - **Scale-honest drag & gut bounds:** Stokes + quadratic implicit drag (`L ∝ cbrt(mass)`), `expelExcessGut(b)` immediately after every mass decrease (bites, catabolism, division, metamorphosis completion).

## 2. Controls & Held-Out Protocol
- **4 arms:** `evolve`, `no_metamorphosis`, `continuous_reef`, `free_remodel`.
- **Unseen confirmation seeds:** `2901..2908` (8 seeds × 4 arms = 32 runs), `28,800` ticks (30 days), identical founders & initial `TOTAL_MATTER` (seeded with living adults across all 3 mesas so no island starts empty!).

## 3. Pre-Registered Endpoints
- **P1 (Directional larval–adult divergence):** `dispShift = (lax.vac + llat.vac + lax.fin + llat.fin) - (ax.vac + lat.vac + ax.fin + lat.fin)` and `metaDist = ||lax-ax||_1 + ||llat-lat||_1` in `evolve` vs `continuous_reef` and `evolve` vs `free_remodel`.
- **P2 (Recolonization & resilience):** Mean post-storm recolonization ticks (time for hit mesa adult biomass to recover to `>= 50%` pre-storm), run-mean total living biomass, and survival across `evolve` vs `no_metamorphosis`, `continuous_reef`, and `free_remodel`.
- **P3 (Diagnostics):** Realized storm victims, trench-crossing larvae count, metamorphoses completed, and absorbed photon totals across arms.
- **Safety gate:** `0` matter errors, `0` gut-cap violations, `0` stage rollbacks, exact photon parity across all 32 runs.
