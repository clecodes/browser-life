# Round 27 (`cilia`) — Council Synthesis

## Seat 1: Colonial Filter-Pumping (Opus 5.5)
- **Anonymous zero-colony-bonus flow rule:** Add heritable `cilia ∈ 0..7` (mutating ±1). Every tick in every mode, each body pays pumping energy `cilia * C_PUMP` and organ drag `cilia * 0.02`.
- **Frozen-step signed intake field:** After colony graph update, build voxel grids `sU, sV, sW` from frozen start-of-tick poses: each affording body adds `cilia * (-axis) * 16` to its mouth cell. Opposite orientations cancel physically while still paying full energy cost.
- **Viscous low-Re dead-zone (isotropic):** Only net vector magnitude exceeding viscous threshold `T` generates macroscopic intake flow `ex`, so one solitary pumper moves little fluid while 2+ aligned bodies in the same cell superpose cleanly without any `compId` lookup.
- **Conserved advection:** Suspended motes (`y > 0`) receive suction drift before mouth-contact feeding; neighbor-cell dissolved nutrients are drawn conservatively from the upstream cell along `-dominantAxis(ex)`.
- **Risks flagged:** Coarse 512u cells allow untethered solitaries to co-pump in the same cell; lack of explicit alignment torque means alignment must arise via clonal steering/policy sharing; report clustered solitaries vs tethered colonies honestly.

## Seat 2: Physics & Skepticism (Sol 6.1)
1. **Exact matter ledger:** Assert `sediment + nutrient + snow.length + Σsite.mass + Σ(body.mass + gut.length) === totalMatter` after every suction phase and every completed tick; nonnegative safe integers throughout.
2. **Single-withdrawal nutrient transport:** Freeze `srcN` before transport; resolve competing outgoing requests from any cell against one shared budget `Σ outgoing(src) <= srcN[src]`; incoming nutrient cannot fund another draw in the same tick; rebuild spatial hashes after mote advection.
3. **Paid beats:** Debit `P_pump(cilia)` atomically every tick in every arm (including failed/cancelled beats); unaffordable beats contribute zero field; test isolated energy deltas.
4. **Honest superposition:** Sum signed vectors before dead-zone/rounding; opposite pumps cancel; aligned pumps add without any `compSize` multiplier; measure emergent flux gain against equal-power solitary pumps.
5. **Live graph:** Before `step()` returns, prune dead endpoints and rebuild components, sizes, degree contexts, and counts (including newborns), closing the stale-`context` gap from R14.
6. **Fair controls:** `suction_off` (zeros transport only, retains energy & drag), `solitary_only` (disables stolon links, keeps pumping), `unaligned_cancel` (keyed random pump axis per body per tick, retains power/topology/drag).

## Council Resolution
Adopt the isotropic dead-zone signed vector field (`T = 80`) with strict frozen-source single-withdrawal nutrient transport, atomic paid-beat gating, full post-step live graph & `context` rebuild, and all 4 arms (`evolve`, `suction_off`, `solitary_only`, `unaligned_cancel`).
