# Round 22 Council — `endo` (Asymmetric-Mass Endosymbiosis)

## Seat 1: Evolutionary Symbiosis & Ecology (Claude Opus 5.5)
- **Emergent asymmetric sizes (zero species classes):** Lower `MIN_MASS` from `3` to `1`, widen `divMass ∈ 2..24`, add propagule gene `prop ∈ 1..10` (`prop <= divMass - 1`), and draw founder `divMass`/`prop` uniformly across valid ranges with `±1` (plus rare `±4`) mutation steps.
- **Three essential scale-honesty fixes:**
  1. `mEff = max(1, ...)` instead of `max(4, ...)` so tiny cells feel true mass scaling.
  2. Mass-1 prey can be engulfed whole (`prey.mass = 0`, releasing any prey gut items as conserved motes) rather than becoming unbiteable.
  3. Energy capacity scales proportionally (`10 + 12 * mass`, not `78 + 10 * mass`) so mass-1 bodies do not receive 88× per-mass energy storage.
- **Asymmetric carrying (`host.mass >= 3 * sym.mass`, `K = min(4, floor(host.mass / 6))`):** Zero nesting, unique carrier, immediate ejection if host shrinks below `3×` ratio; carried symbionts skip independent motion while host integrates combined mass, drag, and buoyancy (eliminating Round 19's tether shear!).
- **Pre-registered endpoints (`2201..2208`):** P1 (`dockAff`: `evolve > solitary_only` AND `evolve > exchange_off`, CI > 0 on ≥6/8), P2 (`photo_sym - photo_host` vs within-census same-size shuffle, and vs `equal_mass_only`), P3 (48-tick bidirectional `E↔N` reciprocity: `evolve` vs `equal_mass_only`).

## Seat 2: Physics, Conservation & Skepticism (Codex Sol 6.1)
- **Matter & lifecycle gates:** Residents are counted once (ownership metadata only). Direct `N` transfer consumes 1 donor digested unit and credits 1 recipient tissue unit (or returns it to `nutrient[cell]` when ineligible or in `exchange_off`). Host bites remove only bitten host tissue and eject residents only if `3×` ratio or `K` fails; host death releases surviving residents alive with their existing mass/energy/gut; host & symbiont division partition residents without copying and expel excess gut conservatively.
- **Honest carrying & shading costs:** Aggregate integrates `M_eff = host.mass + Σsym.mass + gut`, combined drag/volume, and combined buoyancy once with zero free kinetic energy on adsorption/ejection. Carried symbionts share the exact finite incident-photon column budget with host tissue and incur internal shading attenuation (`0.78×`).
- **Control fairness:** Sanctions disabled uniformly across all 4 primary arms (`evolve`, `exchange_off`, `equal_mass_only`, `solitary_only`) so `exchange_off` never suppresses sanctions silently. `exchange_off` retains carrying, shielding, and donor debits while dissipating exported `E` and returning uncredited `N` to `nutrient[ci]`. `equal_mass_only` replaces only the eligibility gate (`|mA - mB| <= 3`, `K = 1`). `solitary_only` disables attachment while retaining neutral `dockAff` mutation.
