# Round 12 Observation — Starting from Round 11 (`plume`) & Round 7 (`web`)

## What Works Well Today
- Round 11 (`plume`) broke Round 6's chemotaxis bottleneck: replacing coarse `512u` voxel reads with continuous sub-cell additive spatial-hash kernels allowed zero-weight founders to evolve signed chemotaxis (`8/8` seeds positive, `+47%` meals, `1.77×` carcass contact rate) while keeping `0` matter errors and `100%` survival.

## Exact Bottleneck Blocking Active Collective Motion (Diagnosed in Round 7)
1. **Coarse voxel wakes & weak directional cues:** Round 7's wake lived on `512u` voxels and barely altered individual drag; flow-relative polarization excess (`+0.156`) persisted almost unchanged in `social_sensors_off` (`+0.143`, `Δ = +0.013 [-0.053, +0.097]`), showing alignment came from shared habitat/patch cues rather than active social steering.
2. **Missing real hydrodynamic drafting payoff:** Without sub-cell trailing slipstreams that measurably lower drag work behind a swimmer (plus lateral-line velocity-vector sensing of relative shear), there is little individual energetic return to active alignment or drafting.

## Round 12 Target (`drift`)
Combine Round 11's proven **sub-cell continuous spatial-hash physics** with **persistent trailing hydrodynamic wake puffs** that BOTH physically lower fluid drag in `applyImplicitQuadDrag` (genuine slipstream drafting) AND stimulate bilateral **lateral-line mechanoreceptors** (velocity-difference & shear sensing, zero target IDs), tested against `social_sensors_off`, `drafting_off`, and a **synthetic moving-wake acute perturbation assay**!
