# Round 17 Council Synthesis — `gait` (Multi-Actuator Embodied Locomotion)

## Seat 1 — Biomechanics & Evolutionary Ecology (Opus 5.5)
- **Conserved actuator simplex (`fin + jet + leg === 6`):** Clonal founder `[2, 2, 2]`, mutated by pairwise ±1 transfers; `duty ∈ 1..8`. Equal unit density/mass/maintenance across all three actuators so buoyancy never trivially confounds `corr(leg, bedFrac)`!
- **Three distinct mechanics:**
  - `fin`: fires on `cycleTick < duty`, continuous thrust `T_f = throttle * 54 * fin / duty`, cruise slip `T_f² / (26000 * (fin + 1))`.
  - `jet`: burst impulse firing ONLY on `cycleTick < min(2, duty)`, `T_j = throttle * 96 * jet / k`, extra turning authority on firing ticks, burst slip `T_j² / (26000 * (jet + 0.5))`, refill drag `(1 + 0.12 * jet)` on non-firing ticks, ZERO built-in vertical escape vector.
  - `leg`: ground traction ONLY when unilateral bed contact has `normalLoad > 0`: `F_l = min(throttle * 40 * leg, mu * normalLoad)`. Zero thrust off bed; extra swimming drag `(1 + 0.10 * leg)` off bed.
- **Endpoints & stop rule:** Spearman `ρ(leg, bedFrac)`, actuator-simplex silhouette (`k ∈ {2,3}`) vs `single_actuator` neutral null, and bed-vs-midwater cost-of-transport ratio. If all `evolve` seeds converge to one simplex corner, report "single optimum" honestly.

## Seat 2 — Physics, Energy Accounting & Skepticism (Sol 6.1)
- **Strict physical gates:** Exact integer matter conservation (`0` errors); implicit quadratic drag verified never to increase water-relative KE in stationary flow; **true unilateral contact** deriving `normalLoad = mEff * (FLOOR_Y - (y + vy_unconstrained))` from the unconstrained normal update (`normalLoad === 0 => tractionForce === 0` and `|F_trac| <= mu * normalLoad`; never use buoyancy-only `chi` for leg eligibility!).
- **No free actuators:** Charge `fin`, `jet`, AND `leg` discrete midpoint mechanical work `max(0, F · v_mid)` plus actuator-specific dissipation (fin slip, jet slip + refill drag, leg swing/reset cost `0.004 * leg * throttle` when stepping). Acceleration from rest must cost energy; negative work never refunds reserves.
- **Decisive falsifier:** Replicated frozen-genome reciprocal habitat assay comparing evolved high-`leg` vs high-`fin/jet` genomes on seabed vs mid-water, testing for a true specialist-by-habitat performance crossover, plus `single_actuator` neutral-drift baseline for silhouette/variance!

## Consensus Design Adopted for Round 17
Implement `apps/lab/src/gait/` built on Round 11's continuous zero-oracle `plume` substrate with conserved `fin + jet + leg === 6`, exact unilateral contact reaction `normalLoad`, midpoint mechanical work + slip/swing dissipation for all three actuators, zero actuator-specific depth preference, 4-arm held-out confirmation (`evolve`, `single_actuator`, `no_bed_traction`, `free_thrust` on `1701..1708`), and frozen-genome reciprocal seabed-vs-midwater cost-of-transport crossover assay!
