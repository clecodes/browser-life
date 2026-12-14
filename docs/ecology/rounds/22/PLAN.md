# Round 22 Plan — `endo` (Asymmetric-Mass Endosymbiosis & Surface-Adsorbed Micro-Symbionts)

## 1. Core Mechanisms (`apps/lab/src/endo/`, `/endo/`)

1. **Exact integer matter & structural invariants (`0` errors):**
   - `ΣN_cell + ΣbedSediment + Σsites + Σsnow + Σbodies.mass + Σbodies.gut === TOTAL_MATTER` every tick (carried residents live in `bodies[]`, counted once).
   - `check()` asserts exact matter parity, `gut.length <= gutCapOf(b.mass, b.genome)`, no nesting (a carried body has `residents.length === 0`), unique host ownership (`b.hostId === h.id <=> h.residents.includes(b.id)`), `residents.length <= hostCap(h.mass)`, and eligibility (`host.mass >= 3 * sym.mass` in `evolve`/`exchange_off`, or `|mA - mB| <= 3` in `equal_mass_only`).
2. **Scale-honest size continuum (zero hardcoded species):**
   - `MIN_MASS = 1`, `divMass ∈ 2..24`, `prop ∈ 1..10` (`prop <= divMass - 1`); founder `divMass` and `prop` drawn uniformly across valid ranges per founder (`k = 0..63`), mutating by `±1` (`p = 1/4`) or rare `±4` (`p = 1/16`).
   - `mEff = max(1, mass + 0.5 * gut)` (plus carried residents' mass/gut for hosts); energy cap `energyCap(m) = 12 + 12 * m`; bites on `mass === 1` prey engulf the whole body cleanly (`prey.mass = 0`, releasing any prey gut items as conserved motes).
3. **Anonymous physical adsorption & coupled host hydrodynamics (zero lineage/guild IDs, sanctions uniformly disabled):**
   - Genes: `dockAff ∈ 0..7` (founder `2`), `exportE ∈ 0..4` (founder `1`), `exportN ∈ 0..1` (founder `1`).
   - Every 4 ticks, free bodies within `110u` across `3×3×3` cells satisfying eligibility (`host.mass >= 3 * sym.mass`, `host.residents.length < min(4, floor(host.mass / 6))`, `host.hostId === -1`, `sym.residents.length === 0`, `sym.hostId === -1`; or `|mA - mB| <= 3` & `K = 1` in `equal_mass_only`) roll `(dockAff_h * dockAff_s) / 64`; on success both pay `DOCK_COST = 4` (dissipated) and attach!
   - **Coupled physics:** Carried symbionts skip independent propulsion/movement and ride at host offset (`x_h + dx, y_h + dy, z_h + dz`, `v = v_h`). Host integrates aggregate `M_eff = m_h + Σm_s`, aggregate drag `frontalDrag_h + 0.7 * ΣfrontalDrag_s`, and aggregate buoyancy `fBuoy_h + ΣfBuoy_s` once (zero tether shear, zero free KE). Carried symbionts share finite column photons with `0.78×` internal shading attenuation, cannot be bitten by predators, and cannot be eaten by their own host.
   - **Conserved `E↔N` exchange:**
     - Every 4 ticks (from frozen snapshot): carried symbionts with `energy > cap * 0.45` export `wantE = floor((energy - cap * 0.45) * exportE / 12)` to host (donor debited identically in `evolve`, `equal_mass_only`, and `exchange_off`; host credited only when `allowExchange`).
     - On host digestion (when host `exportN === 1` and a carried resident has `sym.mass < sym.genome.divMass` and `sym.energy >= TISSUE_BUILD_COST + 4` and `(host.mass >= 3 * (sym.mass + 1)` in asymmetric modes)): in `allowExchange`, 1 digested matter unit transfers directly to `sym.mass++` (`sym.energy -= TISSUE_BUILD_COST`, rebuilding geometry); in `exchange_off`, the unit enters `nutrient[cell(host)]++`.
   - **Lifecycle:** Host death releases all surviving residents alive at host velocity; host division deals eligible residents to daughter when `3×` ratio holds (logged separately as vertical vs horizontal acquisition) and ejects ineligible ones; symbiont division ejects daughter if host is at `K` or ratio fails; host shrink ejects excess/ineligible residents immediately.
4. **4-Arm Pre-Registered Confirmation (`8` Unseen Seeds `2201..2208`, 30 Days = `28,800` Ticks):**
   - `evolve`, `exchange_off`, `equal_mass_only`, `solitary_only` (note: no `host_shuffle` arm; strict 4-arm registration).
   - **Endpoints (95% paired bootstrap CIs):**
     - **P1:** `meanDockAff` (`evolve − solitary_only` AND `evolve − exchange_off`).
     - **P2:** Complementarity `Δphoto = photo_sym − photo_host` minus within-census same-size shuffled baseline (`evolve`), plus `|Δphoto|` excess (`evolve − equal_mass_only`).
     - **P3:** 48-tick bidirectional `E↔N` pair-window reciprocity (`evolve − equal_mass_only`).
     - **Held-out:** Body-size spread / bimodality (`sizeStd` & `smallFrac`) in `evolve` vs `solitary_only`.
