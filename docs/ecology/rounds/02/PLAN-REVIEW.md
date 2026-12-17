# Round 2 — Independent Plan Review & Revisions (`propel`)

Reviewed by **Codex GPT-6.1 Sol (High)** before writing any Round 2 code.

## Critical & Major Revisions Adopted

1. **Unconditionally Stable Implicit Quadratic Drag:** Replaced explicit Euler drag with implicit decay `w_new = w / (1 + C|w|/m_eff)` applied separately to axial (`C_a`) and lateral (`4·C_a`) relative water velocity. Proved drag-only kinetic energy strictly decreases for all speeds/masses; added dedicated unit test in `propel.test.ts`.
2. **Mechanically Consistent Unilateral Bed Contact:** Computed `N` directly from the unconstrained vertical velocity update (`y === FLOOR_Y && vy_unc < 0 ⇒ N = -m_eff * vy_unc, vy = 0`; upward thrust detaches cleanly with `N = 0`). Priced bed traction using exact midpoint kinetic work `F_tr * (v_h + 0.5*F_tr/m_eff)` to prevent free launch energy.
3. **Lighthill–Weihs Active-vs-Coasting Drag & Honest `constant_stroke` Control:** Modeled real burst-and-coast physics where actively undulating bodies incur `2.2×` passive coasting drag (`C_active` vs `C_coast`), trading off against quadratic slip loss `T² / duty`. Re-labeled `constant_stroke` honestly as an **impulse-matched continuous-stroke control** (`duty` locked to `8`, constant active drag).
4. **Cleanly Isolated Controls:**
   - `free_thrust` now matches environment, feeding, drag, force cap, and power law identically, varying ONLY the body-axis directional constraint.
   - `no_support` removes traction and charges active hover-slip power for floor support; floor occupancy is measured geometrically (`y <= FLOOR_Y + 8`) in all arms.
   - `neutral_loco` pins effective locomotor output (`fin_prop = 4, duty = 4`) while retaining structural simplex accounting.
5. **Narrowed Scientific Framing:** Described Round 2 cleanly as **evolved morphological & stroke-timing allocation under unified embodied fluid-and-contact mechanics**, separating trajectory-only kinematic metrics from trophic/genetic guild metrics.
