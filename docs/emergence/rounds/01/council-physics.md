# council-physics · Sol 6.2 (High)

### A mouth that leaks

Give every swimmer a rigid 2 × 4 mouthplate. An inherited bitmask determines which ports are open. Founders have similar three-port plates. All swimmers use the same persistent random swim, drift with the water and reflect at the glass.

On each pump pulse, a leaf tip touching the plate can seal up to two adjacent open ports. With `u` uncovered open ports, suction pressure is `12 div (1 + u)`. An uncovered port draws in at most one loose particle directly in front of it. A sealed tip loses one unit of tissue if pressure times sealed-port count reaches 15. Each pulse checks eight local positions.

**The trade-off is leakage.** Two adjacent ports can seal together and exert 24 units of force. A third open port leaks enough to drop that force to 12. Wider mouths sample more water per pulse at the same energy cost. A two-port swimmer can still collect drifting particles, but it gives up most of the sampling area to crop leaves. Whether that cost is enough to sustain both strategies is the test.

Food transfers integer mass and stored energy. Pumping, thrust and maintenance dissipate energy as heat. Above common mass and energy thresholds, split both reserves between parent and offspring, assigning odd remainders to the parent. With seeded probability 1/32, flip one offspring port bit. At zero energy, return all body mass as sinking detritus. Resolve simultaneous claims in seeded order, transferring each food unit once.

**Through the glass**, look for repeated tip bites and thinning ribbon edges in the canopy, alongside swimmers clearing loose particles higher in the water as fresh clouds rise. Retire the species-specific animal scripts and label-drawn anatomy (S1–S14, S17). Keep rooted plants, particle drift and external forcing (S15, S16, S18), which supply the attached and drifting food patches.

**Experiment.** Run paired seeds for 200,000 ticks. In the control, a two-port seal temporarily valves off every uncovered port, letting a wide mouth crop leaves at full pressure while retaining its ordinary intake between contacts. After founder turnover, measure guild count from actual meals by food type and depth, and check whether the lineages responsible persist and reproduce across seasons. The proposal fails if one lineage takes over or if removing leakage leaves equally persistent guilds.
