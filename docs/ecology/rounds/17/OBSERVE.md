# Round 17 Observation — `gait` (Multi-Actuator Embodied Locomotion)

## 1. What We Learned From Round 2 (`propel`) and Round 11 (`plume`)

- **Round 2 (`propel`)** replaced authored force vectors with a single body-axis stroke actuator (`fin`, `duty`, yaw/pitch torque, implicit quadratic drag, unilateral bed contact) — but in the uniform tank with oracle steering it produced **no survival or speed-gap advantage** over `free_thrust` (and suffered 2/12 early extinctions from foraging failure).
- **Round 11 (`plume`)** gave organisms zero-oracle sub-cell chemotaxis (`8/8` seeds evolved positive steering) in a tank with **patchy sunlit pelagic oases** AND a **productive benthic canopy/detritus floor**.
- Yet across all rounds so far, every organism still shares **one single locomotion modality** (a caudal stroke fin with incidental bed friction).

## 2. Three Physically Distinct Aquatic Actuators on One Finite Budget

In real marine ecologies, organisms partition water-column and seabed habitats via distinct mechanical actuators that obey different physical scaling laws:
1. **Caudal fin (`fin`):** High steady cruise efficiency in open water (`slip ∝ T² / fin`, moderate drag, smooth continuous propulsion).
2. **Mantle pulse-jet (`jet`):** High peak burst acceleration and tight turn torque (`burst ∝ jet` during short duty strokes, high resting streamlining, high slip energy cost at steady cruise — ideal for ambush/burst pursuit or escaping benthic currents!).
3. **Articulated benthic traction legs (`leg`):** High-efficiency ground reaction propulsion (`F_trac <= min(legForce, mu * N)`) **only when in physical substrate contact** (`onBed && normalLoad > 0`), with zero thrust in mid-water and high hydrodynamic drag if swimming in open water!

All three actuators compete inside one **fixed integer motor budget** (`fin + jet + leg === 8`, or inside the structural tissue budget), with zero behavioral labels or gait classes written into the code!

## 3. Question for the Round 17 Council

When organisms inherit a conserved multi-actuator allocation (`fin`, `jet`, `leg` summing to a fixed integer budget, plus stroke timing `duty`) inside a tank with **patchy pelagic oases + benthic substrate/reef terrain**, do lineages spontaneously **diverge into physically distinct locomotor modalities** (e.g., pelagic cruisers/bursters vs benthic leg-crawlers, measurable by unsupervised gait-space bimodality/silhouette, actuator–habitat correlation `corr(leg, bedFrac)`, and energetic work-per-distance specialization) above `single_actuator` and `free_thrust` controls?
