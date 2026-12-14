# Round 30 (`gaitscale`) — Observe

## Context
Round 17 (`gait`) tested a 3-actuator simplex (`fin + jet + leg = 6`) within the narrow `mass 3..24` regime and found an informative negative (`leg` did not separate cleanly by bed residence because buoyancy/drag at a single scale did not force actuator specialization). Round 30 (`gaitscale`) closes **Arc B** by coupling **4 physically distinct actuators (`cilia + fin + jet + leg = 8`)** directly to the **`100×` Reynolds dynamic range (`mass 1..128`)** and **unilateral benthic contact mechanics**!

## Physical Reynolds-coupled actuator laws
1. **Cilia (`cilia`):** Viscous low-`Re` propulsion whose thrust scales linearly with surface area (`∝ L²`, effective at small `mass 1..6` where viscous Stokes drag dominates, weak at high `mass` because surface-to-volume drops `∝ m^(-1/3)`).
2. **Fin (`fin`):** Oscillatory inertial caudal propulsion (`∝ A·v_stroke²`), efficient at intermediate-to-large `Re` (`mass 8..64`) for sustained cruising.
3. **Jet (`jet`):** Pulsed high-peak inertial impulse (`duty`-concentrated thrust), effective at large `Re` (`mass 16..128`) for burst-coast sprints and macro-predator lunges, paying quadratic slip energy at low duty.
4. **Leg (`leg`):** Unilateral normal-load-limited benthic traction (`F_leg <= μ · N_contact`), strictly zero off the bed, zero water-slip loss when walking on reef/sediment — effective for heavy negatively buoyant benthic bodies.

All four actuators share equal unit tissue density and mass (zero buoyancy cheat), pay exact pre-collision mechanical work + slip energy (Sol 6.1 R17 gate!), and preserve exact integer matter conservation and gut-capacity bounds.

## Research question for Round 30 (`gaitscale`)
Across the `100×` mass/Reynolds dynamic range (`mass 1..128`), does **Reynolds-coupled 4-actuator physics** drive repeatable **scale-by-habitat actuator specialization** (`cilia` enriched in low-`Re` pico-bodies, `fin`/`jet` enriched in high-`Re` pelagic swimmers, `leg` enriched in heavy benthic crawlers) relative to `scale_flat_actuators` (identical Reynolds-independent thrust efficiency per unit across all 4 actuators), `mass_capped` (`divMass <= 24`), and `single_actuator` (`fin`-only) controls?
