# Round 30 (`gaitscale`) — Pre-Registered Plan

## 1. Mechanism (`apps/lab/src/gaitscale/model.ts`)
Built directly on Round 26 (`reynolds`) exact backward-Euler Stokes+inertial drag (`mass 1..128`, Kleiber `3/4` allometry anchored at `m0 = 12, s0 = 8`), adding the **equal-density 4-actuator simplex `u = { cilia, fin, jet, leg }` (`cilia + fin + jet + leg === 8`)**:
1. **Equal-density, equal-upkeep budget (zero buoyancy cheat):**
   - Founder starts balanced `[2, 2, 2, 2]` in `evolve`, `scale_flat_actuators`, and `mass_capped`, and `[0, 8, 0, 0]` (actuator mutation disabled) in `single_actuator`.
   - Mutation transfers `1` unit between a random pair of actuators with probability `1/4` (rejected if donor is `0`), preserving `Σu === 8` identically.
   - Actuator allocation never changes body mass, displaced volume, `netDensity`, buoyancy `fBuoy`, rotational inertia, or basal maintenance!
2. **Unified Reynolds-coupled water actuators (`Re = L * max(|w_prev|, S0 * L) / S0`, `L = cbrt(m / 12)`):**
   - Efficiency curves (crossing identically at `Re = 1`):
     - `evolve` & `mass_capped` & `single_actuator`: `η_cilia = 1 / (1 + Re)`, `η_fin = Re / (1 + Re)`, `η_jet = (Re * Re) / (1 + Re * Re)`.
     - `scale_flat_actuators`: `η_cilia = η_fin = η_jet = 0.5` (identical flat Reynolds-independent water efficiency, retaining ambient Reynolds drag and unilateral leg contact).
   - Duty schedules: cilia fire every tick (`D_cilia = 8`), fin over `duty`, jet over `D_jet = min(2, duty)`.
   - Raw per-tick force when firing: `raw_k = throttle * F_UNIT * u_k * allo(m) / D_k` (`F_UNIT = 10.5`).
   - Delivered water impulse `J_k = η_k * raw_k`; total water impulse `J_w = J_cilia + J_fin + J_jet`.
   - Slip heat per firing actuator: `slip_k = (1 - η_k) * raw_k^2 / (K_SLIP * (u_k + 1) * L^2)` (`K_SLIP = 4200`), so shorter jet duty strictly raises quadratic slip cost!
3. **Exact pre-collision midpoint actuator work & unilateral leg traction:**
   - **Substep A (water propulsion):** Apply `v1 = v0 + (J_w / mEff) * â`. Compute water work strictly from pre-drag substep endpoints:
     `W_water = max(0, (J_w * â) · [0.5 * (v0 + v1) - u_cell]) / 14000` (from rest: `J_w^2 / (2 * mEff) / 14000`).
   - **Substep B (buoyancy + exact backward-Euler Reynolds drag):** Add buoyancy `(fBuoy / mEff)` to `v1_y`, then call `solveReynoldsDrag` to obtain `v2` (verifying `K0 - K1 = dt * w1 · D(w1) + (m/2) |w0 - w1|^2` to `<= 1e-12`).
   - **Substep C (unilateral floor contact + leg traction BEFORE clamps/walls):**
     - Unconstrained normal gap `y_pred = y + v2_y`. If `y_pred <= FLOOR_Y && v2_y < 0`, compute normal impulse `N_imp = mEff * (FLOOR_Y - y_pred) > 0` and set `v3_y = FLOOR_Y - y`; else `N_imp = 0`, `v3_y = v2_y`.
     - Leg traction `F_leg = (N_imp > 0 && u_leg > 0) ? min(throttle * F_UNIT * u_leg * allo(m) / 4, μ * N_imp) : 0` (strictly `0` off bed or unloaded!).
     - Apply horizontal traction along `(ax, az)/hypot(ax, az)` to get `v3`, and compute leg work IMMEDIATELY from `(v2, v3)` endpoints against stationary ground (`u = 0`):
       `W_leg = max(0, J_leg · [0.5 * (v2 + v3)]) / 14000`, plus swing cost `u_leg * throttle * 0.004`, zero water-slip loss!
   - **Substep D (speed clamp & tank wall reflections):** Run strictly AFTER all work charges!
4. **Static Cost-of-Transport (COT) Assay:** Export `assayGaitscaleCOT()` evaluating pure `[8,0,0,0]`, `[0,8,0,0]`, `[0,0,8,0]`, `[0,0,0,8]` across `mass ∈ {1, 2, 4, 8, 16, 32, 64, 128}` in `{water, bed}`!

## 2. Controls & Held-Out Protocol
- **4 arms:** `evolve`, `scale_flat_actuators`, `mass_capped` (`MAX_MASS = 24`), `single_actuator` (`[0, 8, 0, 0]`, actuator mutation off).
- **Unseen confirmation seeds:** `3001..3008` (8 seeds × 4 arms = 32 runs), `28,800` ticks (30 days), identical founders (`[2,2,2,2]` in first 3 arms, `[0,8,0,0]` in `single_actuator`) and `TOTAL_MATTER`.

## 3. Pre-Registered Endpoints
- **P1 (Scale-coupled water actuators):** Population correlation `corr(cilia, log2(mass))` (predicted negative) and `corr(jet, log2(mass))` (predicted positive) in `evolve` vs `scale_flat_actuators` and `mass_capped`.
- **P2 (Benthic leg specialization):** `corr(leg, bedFrac)` (predicted positive) in `evolve` vs `scale_flat_actuators` and `mass_capped`, plus mean `[cilia, fin, jet, leg]` allocations.
- **P3 (Fitness & honesty):** `finalPop`, `maxGeneration`, realized `Re` coverage (`Re < 1` and `Re >= 1`), `speedClampFrac`, static COT regime map, and `0` matter / gut-cap errors across all 32 runs.
