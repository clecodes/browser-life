# council-architect · Claude Opus 5.5

**Evidence:** Softening a distal edge cut `restored` from 2.41 to 0.63, while `rebound` (4.16 vs 4.13) and `sampled` (5.66 in every arm) did not change. Rebinding is just sampling. What changed is whether the rest of the path survived. Nothing remembers the injury.

**1. Site scars (memory held by water, not grains)**
- **Mechanism:** When a hard bond breaks, each endpoint's lattice site takes half the bond's stored charge as a scar, labelled with the direction of the lost link. An assembly trial on an edge whose two scars face each other gets a ×k bonus. A matching rebind uses up the scar, and unused scars leak charge into heat.
- **Conservation:** grain charge + scar charge + heat stays constant every tick.
- **Control:** Same scar energy, but with the direction labels shuffled.
- **Prediction:** `restored` goes up even after the original grains have left (`same` stays flat). The shuffled arm matches the current Kiln.

**2. Radical alternative: inherited bond grammar**
- **Mechanism:** Each grain carries a 2-bit tag, and bonds only form between complementary tags. A grain that binds copies its partner's tag, with a small mutation chance that costs energy from the kiln.
- **Control:** Tags that are fixed at random.
- **Prediction:** Cycles that rebuild from fresh grains have the same tag motif as the cycles they replaced.
