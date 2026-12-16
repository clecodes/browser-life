# Round 17 Plan — `gait` (Multi-Actuator Embodied Locomotion)

## 1. Core Mechanisms (`apps/lab/src/gait/`, `/gait/`)

1. **Exact matter & mechanical invariants:** `ΣN_cell + ΣbedSediment + Σsites + Σsnow + Σbodies.mass + Σbodies.gut === TOTAL_MATTER` (`0` errors). Implicit quadratic drag verified non-increasing KE in stationary flow (`apps/lab/test/gait.test.ts`).
2. **Conserved multi-actuator genome (`fin + jet + leg === 6`, founder `[2, 2, 2]`):**
   - Equal unit density, mass, and base upkeep across `fin`, `jet`, `leg` (so buoyancy cannot trivially confound `corr(leg, bedFrac)`).
   - Pairwise ±1 transfer mutation (`p = 1/4` per birth) preserves `fin + jet + leg === 6` identically.
   - `fin`: fires on `cycleTick < duty`, thrust `T_f = throttle * 54 * fin / duty`, slip `T_f² / (26000 * (fin + 1))`.
   - `jet`: fires ONLY on `cycleTick < k = min(2, duty)`, burst thrust `T_j = throttle * 96 * jet / k`, extra turning torque `+0.04 * jet` on firing ticks, burst slip `T_j² / (26000 * (jet + 0.5))`, refill drag `(1 + 0.12 * jet)` on non-firing ticks. Zero hardcoded vertical escape vector.
   - `leg`: **strictly unilateral contact traction** derived from the unconstrained normal update (`y + nvy_unconstrained <= FLOOR_Y => normalLoad = mEff * (FLOOR_Y - (y + nvy))`, else `normalLoad = 0`). `normalLoad === 0 => tractionForce === 0`. When `normalLoad > 0`, `F_l = min(throttle * 40 * leg, mu * normalLoad)` along horizontal heading (`0` in `no_bed_traction`). Off-bed swimming pays extra hydrodynamic drag `(1 + 0.10 * leg)`.
   - **Midpoint mechanical work + dissipation for ALL three actuators:** Every actuator pays discrete midpoint work `max(0, F · v_mid) / 14000` (water-relative for `fin`/`jet`, ground-relative for `leg`, so acceleration from rest always costs energy!), plus `fin`/`jet` slip dissipation and `leg` swing/reset cost `0.004 * leg * throttle`.
3. **4-Arm Pre-Registered Confirmation (`8` Unseen Seeds `1701..1708`, 30 Days = `28,800` Ticks):**
   - `evolve`: Full multi-actuator mechanics.
   - `single_actuator`: Physics uses fixed `[2, 2, 2]` while `[fin, jet, leg]` mutate & drift neutrally (neutral null for variance, silhouette, and `ρ(leg, bedFrac)`!).
   - `no_bed_traction`: `F_l === 0` while leg swimming drag & upkeep stay active (tests whether legs are actively purged without ground reaction!).
   - `free_thrust`: Unconstrained founder-mean directional thrust; actuator genes drift neutrally.
4. **Primary Endpoints (95% paired bootstrap CIs across `8` unseen seeds):**
   - Mean `[fin, jet, leg]` evolution (`evolve` vs `single_actuator` and `no_bed_traction`).
   - Spearman `ρ(leg, bedFrac)` (`evolve` vs `single_actuator` and `no_bed_traction`).
   - Best actuator-simplex silhouette (`k ∈ {2,3}`) vs `single_actuator` neutral baseline.
   - **Frozen-genome reciprocal habitat assay:** Standardized seabed vs mid-water cost-of-transport (`locoBurn / distance`) comparing evolved top-quartile `leg` vs top-quartile `fin+jet` specialists!
