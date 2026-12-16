# Round 19 Plan — `symbio` (Cross-Kingdom Metabolic Symbiosis & Consortia)

## 1. Core Mechanisms (`apps/lab/src/symbio/`, `/symbio/`)

1. **Exact matter & tether invariants:** `ΣN_cell + ΣbedSediment + Σsites + Σsnow + Σbodies.mass + Σbodies.gut === TOTAL_MATTER` (`0` errors). `check()` independently verifies live tether endpoints, no duplicate links, degree `<= 1` per body, and exact `partnerId` symmetry.
2. **Anonymous 1-to-1 physical docking (zero lineage/species IDs):**
   - Genes: `dockAff ∈ 0..7` (founder `2`), `exportE ∈ 0..4` (founder `1`), `exportN ∈ 0..1` (founder `1`), `sanction ∈ 0..1` (founder `0`). Mutate by `±1` with `p = 1/4` at birth.
   - Every 4 ticks (in `evolve`, `partner_shuffle`, `exchange_off`), untethered bodies within `110u` roll `(dockAff_A * dockAff_B) / 64`; on success (and both having `energy >= DOCK_COST + 16`), both pay `DOCK_COST = 6` (dissipated) and form a physical spring tether (rest length `95u`, severs after 8 ticks stretched `> 260u` or upon death).
3. **Conserved direct `E↔N` exchange:**
   - **Energy export (every 4 ticks, from frozen snapshot):** For each tethered body, `f = floor(max(0, E - 45) * exportE / 16)`. In `evolve`/`partner_shuffle`, `actual = min(f, (78 + 10*m_p) - E_p)` moves directly `donor.energy -= actual`, `partner.energy += actual`. In `exchange_off`, donor pays the exact same `actual` (computed against partner room) as dissipated heat so donor costs match identically!
   - **Nutrient/mass export (on `digest()` else-branch):** When `exportN === 1`, tethered partner exists, `partner.mass < 24`, and `partner.energy >= TISSUE_BUILD_COST + 10`: in `evolve`/`partner_shuffle`, the 1 digested matter unit moves directly to `partner.mass++`, `partner.energy -= TISSUE_BUILD_COST`, rebuilding partner geometry (`0` matter leak!); in `exchange_off`, it enters `nutrient[cell(b)]++`.
   - **Partner sanctioning (every 48 ticks):** If `sanction === 1`, `sent > 0`, and partner reciprocated `0`, tether severs cleanly.
   - **Partner shuffle (`partner_shuffle`):** Every 32 ticks, pairs of tethered dyads within `280u` swap partners (`(A-B, C-D) -> (A-D, C-B)`), preserving tether count and spatial feasibility while breaking partner identity.
4. **4-Arm Pre-Registered Confirmation (`8` Unseen Seeds `1901..1908`, 30 Days = `28,800` Ticks):**
   - `evolve`, `partner_shuffle`, `exchange_off`, `solitary_only`.
   - **Primary endpoints (95% paired bootstrap CIs across `8` unseen seeds):**
     1. Mean `dockAff` (`evolve` vs `solitary_only` & `exchange_off`) and `tetheredFrac`.
     2. **Contact-matched complementarity (`Δ|photo_A − photo_B|` and `corr(photo_A, photo_B)`):** tethered pairs minus untethered contact-distance (`<= 110u`) neighbor pairs!
     3. **Bidirectional reciprocity:** fraction of tethered pairs exchanging `E` one way and `N` the other (`evolve` vs `exchange_off` and `partner_shuffle`), plus net `E` flow sign from higher-photo to lower-photo partner.
     4. **Frozen dissociation falsifier:** Day-30 `evolve` cohort run 4 days (mutation off) in `native` vs `tether_off` (`solitary_only`)!
