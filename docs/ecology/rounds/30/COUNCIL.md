# Round 30 (`gaitscale`) — Council Synthesis

## Seat 1: Reynolds-Coupled 4-Actuator Ecology (Opus 5.5)
- **Single Reynolds law (no hand-coded mass windows):** Define per-body Reynolds number `Re = L * max(|w_prev|, S0 * L) / S0` (`L = cbrt(m / M0_REF)`), spanning `~0.19` at `mass 1`, `1.0` at `mass 12`, and `~4.8` at `mass 128`.
- **Unified water-actuator efficiency (`cilia, fin, jet`):** `η_k(Re) = Re^p / (1 + Re^p)` with `p = -1` (cilia), `p = +1` (fin), `p = +2` (jet) — all three cross identically at `Re = 1` with zero hand-tuned actuator constants!
  - Duty schedules: cilia fire every tick (`D = 8`), fin over `duty`, jet over `jetK = min(2, duty)`.
  - Delivered thrust `= η_k * raw_k`; unused force pays slip heat `(1 - η_k) * raw_k^2 / (K_SLIP * (u_k + 1) * L^2)`. Jet's burst concentration naturally gives fin the sustained cruising niche at intermediate `Re`!
- **Unilateral benthic leg (`leg`):** Unconstrained normal reaction `N >= 0`; `F_leg = min(throttle * F_UNIT * u_leg * allo, μ * N)`, strictly zero off the bed (`N === 0 => F_leg === 0`), zero water slip (only swing cost), no ad-hoc off-bed drag penalty.
- **Static Cost-of-Transport (COT) gate:** Run static COT assay across pure actuators × `mass ∈ {1, 2, 4, ..., 128}` × `{water, bed}` and report whether each actuator wins its predicted regime.

## Seat 2: Physics & Skepticism (Sol 6.1)
1. **Equal tissue budget:** Exhaust all `165` integer allocations `cilia + fin + jet + leg === 8` across `mass 1..128`; allocation leaves mass, volume, density, buoyancy, inertia, and basal upkeep strictly identical (zero buoyancy cheat).
2. **Pre-collision midpoint actuator work:** For every impulse `J`, charge `W = max(0, J · [(v^- + v^+)/2 - u])` using actual substep endpoints (`u` = water velocity for swim, `0` for stationary ground traction) BEFORE speed clamps and wall reflections; from-rest charges `J^2 / (2m)`; shorter jet duty strictly increases quadratic slip loss.
3. **Exact backward-Euler drag dissipation:** Verify residual `<= 1e-12 * max(1, |w0|)` and exact dissipation identity `K0 - K1 = dt * w1 · D(w1) + (m/2) * |w0 - w1|^2` across anisotropy, zero limits, and Galilean boosts.
4. **Unilateral traction:** Complementary contact (`gap >= 0, N >= 0, |F_leg| <= μ * N`), strictly zero when airborne/separating/unloaded/`leg === 0`; measure leg work immediately across its traction substep.
5. **Exact matter & gut capacity:** Exact integer conservation across `1..128` after every transition/tick; immediate gut-cap enforcement on every shrink.
6. **Fair controls:** `scale_flat_actuators` (`η = 0.5` flat for all water actuators, retaining ambient drag & unilateral leg contact), `mass_capped` (`divMass <= 24`, `MAX_MASS = 24`), `single_actuator` (true `fin = 8`, others `= 0`, actuator mutation off).

## Council Resolution
Build Round 30 (`gaitscale`) on Round 26's exact backward-Euler Reynolds kernel with the 4-actuator equal-density simplex (`cilia + fin + jet + leg === 8`), unified `η_k = Re^p / (1 + Re^p)` water efficiency, unilateral normal-load leg traction, pre-collision midpoint work accounting (`swim` then `drag` then `contact+leg` before clamps/walls), static COT assay across masses `1..128`, and all 4 paired arms (`evolve`, `scale_flat_actuators`, `mass_capped`, `single_actuator`).
