# Round 26 (`reynolds`) — Pre-Registered Plan

## 1. Mechanism (`apps/lab/src/reynolds/model.ts`)
1. **Exact Backward-Euler Stokes + Inertial Drag (`solveReynoldsDrag`):**
   - Given relative velocity `w0 = (wx, wy, wz)`, body axis `â = (ax, ay, az)`, axial/transverse linear Stokes coefficients `(a_p, a_t) >= 0`, axial/transverse quadratic inertial coefficients `(b_p, b_t) >= 0`, mass `m > 0`, and timestep `dt > 0`:
   - Solve `w1 + (dt / m) * (D1 + |w1| * D2) * w1 = w0` by decomposing `w0 = w0_p * â + w0_t` (parallel + perpendicular to `â`).
   - With `k = dt / m` and unknown speed `s = |w1| ∈ [0, |w0|]`, `w1_p(s) = w0_p / (1 + k*(a_p + b_p*s))` and `|w1_t(s)| = |w0_t| / (1 + k*(a_t + b_t*s))`.
   - Find the unique root of the strictly increasing function `g(s) = s - hypot(w1_p(s), |w1_t(s)|) = 0` via safeguarded Newton/bisection to `< 1e-14`, guaranteeing normalized equation residual `<= 1e-12`, `K1 <= K0`, and exact Galilean invariance across every mass `1..128`, speed, orientation, and timestep!
2. **Calibration anchored at `m0 = 12`, `s0 = 8.0`:**
   - Length scale `L(m) = cbrt(m / 12)`; area factors `geom.frontalDrag`, `geom.lateralDrag` (both scale as `m^(2/3)` for homologous geometry).
   - At `m0 = 12`, `L = 1`, `A_p = geom.frontalDrag`, `A_t = geom.lateralDrag`.
   - Full (`evolve` & `mass_capped`):
     - `b_p = C_INERT_A * activeMult * geom.frontalDrag`, `b_t = C_INERT_L * activeMult * geom.lateralDrag` (`C_INERT_A = 0.0024`, `C_INERT_L = 0.0032`).
     - `a_p = C_INERT_A * s0 * activeMult * geom.frontalDrag / (L(m) ** 2) * L(m)` → concretely, define dimensionless shape factors `shapeA = geom.frontalDrag / (L(m) ** 2)` and `shapeL = geom.lateralDrag / (L(m) ** 2)` (independent of `m` for homologous shapes!), so:
       - `a_p = C_INERT_A * s0 * activeMult * shapeA * L(m)` (`∝ L ∝ m^(1/3)`)
       - `a_t = C_INERT_L * s0 * activeMult * shapeL * L(m)` (`∝ L ∝ m^(1/3)`)
       - `b_p = C_INERT_A * activeMult * shapeA * (L(m) ** 2)` (`∝ A ∝ m^(2/3)`)
       - `b_t = C_INERT_L * activeMult * shapeL * (L(m) ** 2)` (`∝ A ∝ m^(2/3)`)
     - At `m = 12` (`L = 1`) and `|w| = s0 = 8`: `a_p * s0 === b_p * s0^2` and `a_t * s0 === b_t * s0^2`, so `Re* = (b * |w|) / a === 1.0`!
   - **`pure_quadratic`:** `a_p' = 0, a_t' = 0`, `b_p' = b_p + a_p_at_m0 / s0 * (L^2)` — more cleanly, `b_p' = 2 * b_p`, `b_t' = 2 * b_t` (since `a_p(12) / s0 === b_p(12)` identically, exact `< 1e-15` force match at `m0 = 12, s0 = 8`!).
   - **`pure_stokes`:** `b_p' = 0, b_t' = 0`, `a_p' = 2 * a_p`, `a_t' = 2 * a_t` (exact `< 1e-15` force match at `m0 = 12, s0 = 8`!).
3. **Kleiber `3/4` Allometry & `1..128` Mass Range:**
   - `MIN_MASS = 1`, `MAX_MASS = 128` (`24` in `mass_capped`).
   - `divK ∈ 4..28` (`divMass = min(maxMass, round(2^(divK/4)))`; `divK <= 18` in `mass_capped`). `prop ∈ 1..min(divMass-1, floor(divMass/2))`.
   - `allo = (mass / 12) ** 0.75`. Basal maintenance `= 12 * allo * (5.6 + heat/95) / 720`, floor `= 0.035 * min(1, allo)`. Thrust scales with `allo`, slip loss divided by `(mass / 12) ** (2/3)` (Froude efficiency).
   - Immediate `expelExcessGut(b)` on every single mass decrement (including inside catabolism loop, bites, and division).

## 2. Controls & Held-Out Protocol
- **4 arms:** `evolve`, `pure_quadratic`, `pure_stokes`, `mass_capped`.
- **Unseen confirmation seeds:** `2601..2608` (8 seeds × 4 arms = 32 runs), `28,800` ticks (30 days), identical paired founders within `1..24` and identical `TOTAL_MATTER`.

## 3. Pre-Registered Endpoints
- **P1 (Size-gait coupling):** Late-window slope of coast fraction (`!stroking && |w| > s0/2`) vs `log2(mass)`, plus mean coast fraction, in `evolve` vs `pure_stokes` and `pure_quadratic`.
- **P2 (Multi-scale size divergence):** Biomass-weighted `SD(log2(mass))`, Sarle's bimodality coefficient on `log2(mass)`, and `p90Mass / p10Mass` ratio in `evolve` vs `pure_quadratic`, `pure_stokes`, and `mass_capped`.
- **P3 (Honesty & Reynolds-regime gates):** Report `reBelow1Frac`, `reAbove1Frac`, `speedClampFrac`, `burnFloorFrac`, and `0` matter / gut-cap errors across all 32 runs.
