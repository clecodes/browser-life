# Round 20 Plan — `biosphere` (Unified 60-Day Open-Ended Biosphere)

## 1. Core Unified Architecture (`apps/lab/src/biosphere/`, `/biosphere/`)

1. **Exact integer matter ledger (`0` errors):** `ΣN_cell + ΣbedSediment + Σsites + Σsnow + Σbodies.mass + Σbodies.gut === TOTAL_MATTER`. Atomic partner pruning & gut-cap enforcement on every bite, catabolism, and division.
2. **Exact cumulative integer photon parity (`steady_forcing` vs `evolve`):**
   - `totalSeasonalSun(T)` sums exact `max(0, round(sky(t + originTick, "ocean").sun * 0.45))` for `t = 1..T`.
   - In `steady_forcing`, deterministic Bresenham accumulator emits `sunBase` each tick so `Σ_{t=1..T} sunBase_steady === Σ_{t=1..T} sunBase_evolve` identically, and `apportionColumnPhotons(sunBase, shafts, false, colPhotons)` guarantees `Σ colPhotons === sunBase * X * Z` every tick (stationary shafts at `t = 0` in `steady_forcing` vs drifting shafts in `evolve`/`stasis`).
3. **Unified Phase I + Phase II Zero-Oracle Mechanics:**
   - **Sensing (R11 `plume`):** Continuous sub-cell additive chemical plumes + local irradiance (`whiskerLen`, `eyeSize`, 14-weight policy).
   - **Morphology (R4 `morph`):** Articulated 3D capsule geometry from `budN, angle, aspect, axialBias, ax, lat`.
   - **Multi-actuator propulsion (R17 `gait`):** Conserved `fin + jet + leg === 6`, unilateral bed contact `normalLoad`, midpoint work + fluid slip/swing dissipation.
   - **Chemical defense & detox (R16 `venom`):** 8-bit `toxinKey`, `detoxKey`, `toxinLoad`, `detoxLoad`, continuous upkeep `0.004 * (toxinLoad + detoxLoad)`, contact-only spit/swallow.
   - **Anonymous symbiosis (R19 `symbio`):** 1-to-1 partner tethers (`dockAff`, `exportE`, `exportN`, `sanction`), sequestered conserved `E↔N` exchange.
4. **Realized-pedigree shadow genome:** Every body carries `shadow: BiosphereGenome` mutated identically on births using independent salt `seed ^ 0xB105` (frozen whenever mutation freezes, e.g., `stasis` after Day 15 and all tournaments). Verified bit-for-bit physically isolated in `apps/lab/test/biosphere.test.ts`!

## 2. Pre-Registered 3-Arm 60-Day Confirmation & Reciprocal Tournaments (`6` Unseen Seeds `2001..2006`, `57,600` Ticks)

- **Arms:** `evolve`, `steady_forcing`, `stasis` (mutation frozen at Day 15 = tick `14,400`).
- **Reciprocal factorial tournaments (mutation off, 4,800 ticks each, reciprocal slot-swapped pairs averaged):**
  - Restore immutable **Day-15 ecological snapshot** and **Day-60 ecological snapshot** (`nutrient`, `bedSediment`, `sites`, `snow`, `t`), return resident body/gut matter to `nutrient`, and seed 32 Day-15 + 32 Day-60 abundance-sampled genomes at standardized `mass = 8, energy = 92` (exact `TOTAL_MATTER` preserved!).
  - Run for BOTH `evolve` and `stasis` in BOTH Day-15 and Day-60 states (24 balanced pairs = 48 tournament runs total!).
- **Pre-registered decision gates (95% paired bootstrap CIs across `6` seeds):**
  - **Validity:** `0` matter errors; `stasis` post-Day-15 novel bins & `A_ex` CI includes `0`.
  - **E1 (Reciprocal evolutionary progress):** Day-60 biomass share `> 0.50` in BOTH Day-15 and Day-60 environments (`>= 5/6` seeds) AND `winShare(evolve) − winShare(stasis) > 0` (CI > 0) in BOTH environments.
  - **E2 (Open-ended novelty excess):** Post-Day-15 persistent novel functional bins (`real − shadow`) > 0 (CI > 0) and `A_ex` (Days 40–60, `real − shadow`) > 0 (CI > 0).
  - **E3 (Forcing effect):** Report `evolve − steady_forcing` on E2 as effect size + CI.
