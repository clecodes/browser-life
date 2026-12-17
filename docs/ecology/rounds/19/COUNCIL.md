# Round 19 Council Synthesis — `symbio` (Cross-Kingdom Metabolic Symbiosis & Consortia)

## Seat 1 — Symbiosis & Holobiont Mutualism (Opus 5.5)
- **Anonymous 1-to-1 partner tethers:** Separate `partners: { aId, bId, since, stretchTicks, sentE_AB, sentE_BA, sentN_AB, sentN_BA }[]` list with zero `founderId` or species checks. Two untethered bodies within `110u` dock with probability `(dockAff_A * dockAff_B) / 64`, each dissipating `DOCK_COST = 6`. New heritable genes: `dockAff ∈ 0..7` (founder `2` so docking occurs from Day 1 and can be selected up OR down!), `exportE ∈ 0..4` (founder `1`), `exportN ∈ 0..1` (founder `1`), `sanction ∈ 0..1` (founder `0`).
- **Sequestered conserved `E↔N` exchange:**
  - Every 4 ticks from a frozen snapshot: `f = min(floor(max(0, E - 45) * exportE / 16), (78 + 10*m_p) - E_p)` transfers conserved energy directly from donor to partner (donor debit === partner credit).
  - On `digest()` excretion branch: if `exportN === 1` and partner has `m_p < 24` and `E_p >= TISSUE_BUILD_COST + 10`, the exact 1 digested matter unit moves directly to `partner.mass++` (debiting `partner.energy -= TISSUE_BUILD_COST`); otherwise `nutrient[ci]++` as usual. Zero matter leak!
  - Every 48 ticks, if `sanction === 1`, `sent > 0`, and partner returned nothing (`recE + 14*recN === 0`), tether severs cleanly.
- **Spatially matched null for complementarity:** Compare tethered pair `|photo_A - photo_B|` and `corr(photo_A, photo_B)` against **untethered contact-distance (`<= 110u`) neighbor pairs**, NOT random pairs (which would be confounded by kin proximity!).

## Seat 2 — Mutualism Skepticism & Accounting (Sol 6.1)
- **Close every ledger & prune atomically:** Exact integer matter residual `0` every tick across all pools; bound transfers by donor availability and recipient capacity; remove dead/overstretched tethers atomically before `step()` returns; verify unique 1-to-1 degree `<= 1` and live endpoints in `check()`.
- **Fair controls:** `exchange_off` executes identical docking, tether costs, drag, and donor export debits (routing exported E to dissipation and exported N to `nutrient[ci]++`); `partner_shuffle` swaps partners between nearby tethered pairs (`<= 280u`) every 32 ticks without teleportation or free rewiring (preserving tether occupancy while breaking sustained partner fidelity); `solitary_only` disables docking so genes drift neutrally.
- **Immediate dissociation falsifier:** Clone Day-30 evolved populations into paired `native` vs `tether_off` (mutation off) 4-day common-garden assays to test whether evolved populations actually suffer when symbiosis is severed!

## Consensus Design Adopted for Round 19
Implement `apps/lab/src/symbio/` with anonymous 1-to-1 partner tethers, snapshot-bounded conserved `E↔N` exchange, optional partner sanctioning, atomic tether pruning + `check()` verification, 4-arm held-out confirmation (`evolve`, `partner_shuffle`, `exchange_off`, `solitary_only` on `1901..1908`), contact-matched untethered complementarity null, and Day-30 frozen dissociation falsifier (`native` vs `tether_off`)!
