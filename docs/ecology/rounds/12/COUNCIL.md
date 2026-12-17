# Round 12 Council — `drift` (Hydrodynamic Wake Drafting, Lateral-Line Sensing & Collective Motion)

## Seat 1: Collective Behaviour & Biomechanics (Claude Opus 5.5)
- **Sub-cell energy-bounded wake puffs:** Shed at the tail `x − (L/2)·f̂` with mass `m_k = 0.5·m_eff` and hull-entrainment velocity `v_k` strictly energy-capped by actual drag dissipation `E_drag = ½ m_eff (|w|² − |w'|²)` from `applyImplicitQuadDrag`.
- **Convex weighted sampling with exact owner-ID self-exclusion:** `u_wake(x) = Σ_{owner≠self} K_k m_k v_k / (M_0 + Σ K_k m_k)` over spatial-hash biweight kernel (`R_wake = 256u`, `M_0 = 8`), ensuring `|u_wake| ≤ max|v_k|` and zero runaway feedback.
- **Momentum closure:** Drag impulse extracted by a drafter is debited back from contributing puffs (`v_k -= J_k / m_k`), so used-up wakes decay honestly.
- **Bilateral lateral line (`lineLen 0..4`):** Side probes reading puff flow only (never neighbor IDs/positions) with pre-differencing receptor noise (`wakeLR`, `wakeAlign`, `wakeSpeed`) and paid upkeep/drag; all wake weights start at `0`.
- **Arms (`8` unseen seeds, 30 days) & synthetic moving-wake assay:** `evolve`, `social_sensors_off`, `drafting_off`, `no_wakes`, plus an isolated synthetic passing-wake ghost (`±160u` offset, normal vs crossed `L↔R` vs `v_k=0` sham).

## Seat 2: Hydrodynamic Skepticism & Controls (Codex Sol 6.1, High Effort)
- **Energy & sign discipline:** Reject velocity-derived wake fuel. Every puff needs an immutable never-reused owner ID excluded from both drag and sensors; freeze reads before updates; newborn puffs act next tick. Require combined body-plus-wake kinetic energy in propulsion-off still water never to increase (gate implementation on isolated self-wake & two-swimmer loop tests!).
- **Separate behavioral and energetic evidence:** Measure both flow-relative polarization excess & trailing-cone occupancy AND charged propulsive work per distance (`drafting_off` isolates energy savings from information). Run the synthetic moving-wake assay first with mechanical coupling disabled (isolating pure signed steering before contact) and also with coupling enabled (capture & savings).
- **Honest rendering:** Short fluid ribbons built exclusively from live puff positions, velocities, radii, and decay — zero decorative trails or boids arrows.
