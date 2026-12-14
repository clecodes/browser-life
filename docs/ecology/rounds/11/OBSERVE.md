# Round 11 Observation — Starting from Round 10 (`pelagic`) & Round 6 (`sense`)

## What Works Well Today
- Round 10 (`pelagic`) proved a 100% zero-oracle, exact-integer-matter aquarium can sustain 300+ multi-trophic articulated organisms, dynamic gardens, and calcified reefs for 60 full tank days (`18/18` survival, `0` matter errors).
- Visual richness rivals Shallows: layered sunlit god rays, distinct multi-capsule silhouettes, calcified seabed mounds, colonizing ribbon gardens, and honest visual feedback.

## Exact Bottleneck Blocking Adaptive Sensing (Diagnosed in Round 6 & 7)
1. **Coarse 512u chemical grid:** In Round 6 (`sense`), whiskers sampled a `13×7×6` cellular grid (`512u` cubes). Because bodies are ~70–130u long, left and right whisker tips almost always landed inside the same voxel or saw noisy integer step jumps — erasing bilateral directional gradients (`cL − cR`).
2. **Easy photosynthetic baseline:** Bright uniform surface light allowed pelagic autotrophs and blind cruisers to thrive without steering (`316.6` vs `331.5` omniscient; `Δmeals = -11,499` vs `blind_random`).
3. **High-dimensional unguided policy:** Round 6's 55 weights mutated too slowly for weak sensory gradients to overcome genetic drift; Round 7's compact 14-weight policy is much cleaner, yet still lacked sub-cell continuous gradients and strong foraging selection pressure.

## Round 11 Target (`plume`)
Replace coarse voxel plume reads with **continuous sub-cell body-frame chemical & irradiance sampling** (strictly local, zero target IDs, zero distance-to-nearest oracle) inside a **patchy-oasis / dim-pelagic regime** where blind cruising genuinely struggles, and test whether **true signed chemotaxis & phototaxis** evolve to beat BOTH `blind_random` AND `replay_shuffled_sensors`!
