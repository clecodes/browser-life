# Round 21 Plan — `holdfast` (Site-Fidelity Sessile Reef Builders & Local Accretion)

## 1. Core Mechanisms (`apps/lab/src/holdfast/`, `/holdfast/`)

1. **Exact integer matter & gut-capacity ledger (`0` errors):**
   - `ΣN_cell + ΣbedSediment + Σsites + Σsnow + Σburrows.mass + Σbodies.mass + Σbodies.gut === TOTAL_MATTER`.
   - `expelExcessGut()` invoked after every mass decrease (secretion, prey bite, catabolism, division); `check()` asserts exact matter parity, `gut.length <= gutCapOf(b.mass, b.genome)`, and `mound.mass >= 0`.
2. **Anonymous `128u` micro-sites (`52 × 24 = 1,248` slots, zero builder/lineage IDs):**
   - Each mound stores `{ mass, rPore, erodeAcc, occupants }` (type-verified zero body/lineage IDs).
   - Finite geometric capacity `1 + floor(mass / 8)`; functional occlusion requires `mass >= 8` and `r_body <= rPore` (blocks predator bites with `r_pred > rPore` when tucked/anchored).
   - Abiotic erosion every tick (except `static_reef`): `erodeAcc += 1 + (mass >> 3) + (storm ? 8 : 0)`; when `erodeAcc >= 256`, `erodeAcc -= 256`, `mass--`, `bedSediment[bedCol]++`. Lifeless tank dissolves to exact `0` within `<= 256 * maxMass` ticks deterministically.
   - Local mound mass adds self-shading (`field.shade` incremented proportionally to column mound mass).
3. **Heritable sessile anchoring (`anchor ∈ 0..3`, founder `1`) & bounded holdfast impulse:**
   - On-bed bodies (`y <= FLOOR_Y + 48`, age `>= 256` ticks; disabled in `mobile_only`) attempt attachment onto their occupied `128u` slot every `64` ticks with probability `anchor / 4`, subject to slot capacity.
   - **Truly bounded contact reaction (fixing R13):** For anchored bodies, horizontal unconstrained velocity change `v_free` (from drag + storm shear, with zero swimming thrust while anchored) produces required holding impulse `J_req = m_eff * hypot(vx_free, vz_free)`. Holding budget is `F_hold = F_bare + (allowReefProtect ? 1.4 * mound.mass : 0)` (`F_bare = 5.5 * bedContact`, `dt = 1`).
     - If `J_req <= F_hold`: impulse cancels horizontal slip exactly (`vx = 0, vz = 0`).
     - If `J_req > F_hold`: impulse removes at most `F_hold / m_eff` along `v_free`, producing real slip, and if `J_req > 1.35 * F_hold` the holdfast tears loose (`anchored = false`, `anchorSlot = -1`)!
   - Anchored bodies (and mobile on-bed bodies in `mobile_only`) with `secrete > 0`, `mass > MIN_MASS + dep`, `energy >= 24 + 4 * dep` deposit `dep` units onto their current `128u` slot every `64` ticks (paying `dep * 3` dissipated energy and updating mass-weighted `rPore`). Daughters spawn mobile (`age = 0`, unsettled for `256` ticks).
4. **4-Arm Pre-Registered Confirmation (`8` Unseen Seeds `2101..2108`, 30 Days = `28,800` Ticks):**
   - `evolve`, `ghost_reef` (identical bare-bed attachment, deposition debits, self-shading & erosion; reef occlusion & `1.4 * M` reef hold disabled), `mobile_only` (`anchor` unexpressed), `static_reef` (pre-built non-eroding benchmark, `secrete` neutral).
   - **Endpoints (95% paired bootstrap CIs):**
     - **M (manipulation check):** `moundsGe8` (`evolve − mobile_only`).
     - **P1 (primary selection):** `meanSecrete` (`evolve − ghost_reef`, CI lower bound `> 0` required!).
     - **P2 (co-selection):** `cov(anchor, secrete)` (`evolve − ghost_reef`).
     - **P3 (function):** `blockedAttacks` and `stormAnchoredFrac` (`evolve − mobile_only`, plus benchmark fraction of `static_reef`).
