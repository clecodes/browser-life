# Round 26 (`reynolds`) — Council Synthesis

## Seat 1: Multi-Scale Reynolds Ecology (Opus 5.5)
- **Unified Reynolds drag across `mass 1..128`:** Couple viscous Stokes drag (`∝ L·w`, `L = cbrt(m/12)`) and inertial quadratic drag (`∝ A·|w|·w`, `A ∝ m^(2/3)`) calibrated so the viscous-to-inertial crossover (`Re* = 1`) sits at founder scale `m0 = 12` and cruise speed `s0 = 8`.
- **Kleiber `3/4` allometry anchored at `m0 = 12`:** Scale basal maintenance, thrust mass factor, and burn floor by `allo(m) = (m/12)^(3/4)` and divide slip loss by fin area `(m/12)^(2/3)` (Froude efficiency), keeping storage isometric (`energyCap` linear in mass).
- **Log-coded `divMass` (`2..128`):** Encode `divMass = round(2^(divK/4))` (`divK ∈ 4..28`, mutating ±1) so lineages traverse 2 orders of magnitude cleanly; cap `divK <= 18` (`divMass <= 24`) in `mass_capped`.
- **Honesty diagnostics:** Track `speedClampFrac` (`< 0.1%` target), `burnFloorFrac`, `Re*` distribution on both sides of `1`, coast fraction vs `log2(mass)` slope, and biomass-weighted `log2(mass)` spread/bimodality.
- **No endosymbiosis confound:** Keep organisms strictly solitary so carrying caps cannot confound multi-scale hydrodynamics.

## Seat 2: Physics & Skepticism (Sol 6.1)
1. **Dissipative backward-Euler drag:** Solve `w1 + (dt/m) * [D1·w1 + |w1|·D2·w1] = w0` with nonnegative axial/transverse coefficients to normalized residual `<= 1e-12` and `K1 <= K0 + 1e-12 * max(1, K0)` across masses `1..128`, extreme speeds/timesteps, orientations, and zero-coefficient limits, preserving exact Galilean invariance.
2. **Exact integer matter conservation:** Enforce `ΣN + Σsed + Σsites + Σsnow + Σ(body.mass + gut.length) === TOTAL_MATTER` across `mass 1..128`, including boundary failures and actual body-mass ceiling enforcement (`<= maxMass`).
3. **Immediate gut-capacity bounds:** Enforce `gut.length <= gutCapOf(mass, genome)` immediately after every single mass decrement (including inside catabolism loops, bites, and division with mutated daughter caps).
4. **Fair control calibration:** Freeze `m0 = 12`, `s0 = 8` before outcome runs; calibrate `pure_quadratic` via `b' = b + a/s0` (`a'=0`) and `pure_stokes` via `a' = a + b*s0` (`b'=0`) so total drag force matches `evolve` at `(m0, s0)` within `1e-12` relative error! Paired identical founders within `1..24`.
5. **Publish viscous/inertial ratio `Re*`:** Require realized trajectories on both sides of `Re* = 1` before attributing any divergence to a Reynolds transition.

## Council Resolution
Implement exact backward-Euler `solveReynoldsDrag` (1D monotonic solve for `s = |w1|`, residual `< 1e-12`), Kleiber `3/4` allometry anchored at `m0 = 12`, log-coded `divMass` (`1..128`), exact `1e-12`-calibrated `pure_quadratic` and `pure_stokes` controls plus `mass_capped` (`<= 24`), immediate per-decrement `expelExcessGut`, and full Reynolds/coasting/clamp honesty telemetry.
