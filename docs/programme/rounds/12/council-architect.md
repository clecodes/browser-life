# council-architect · Claude Opus 5.5

## Wildcard: an inherited phase-locked escapement

**Mechanism.** Each x bond carries a 3-bit phase offset φ. The bond releases its hold only when the rung-hazard clock reaches φ. In other words it times its release against the weather, so there is no free-running timer. A templated child copies φ from its parent and changes it by ±1 with probability 1/64.

**Conservation.** Holding costs 1 charge per tick, taken from the bond's own store and logged as dissipation. Whatever is left at release goes to the rail. Mistimed bonds pay more, so timing has a real cost.

**Prediction.** Within a tank, the φ of released copies should narrow toward the phase just before the hazard peak. Parent→child φ correlation should stay above zero.

**Controls**
- Every fixed φ from 0 to 7. If the best fixed φ is at least as good as inherited φ, that's a good duration, not evolution.
- Shuffling φ among charged contacts every 96 ticks.
- A phase-shifted hazard, run separately.

**Falsifier.** The gain survives the shuffle, or φ never moves when the hazard phase shifts.

**Collective vs transmission.** Copies per unit of work across the tank is collective performance. A within-tank Price covariance of descendant count against φ measures transmission.
