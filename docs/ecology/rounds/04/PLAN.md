# Round 4 Plan — Morph (Developmental Morphogenesis & Functional Body Plans)

**Slug:** `morph`  
**Central Question:** Starting from identical 2-segment clonal founding buds with zero preset body plans, can inherited local developmental rules grow **genuinely diverse, functional multi-part anatomies** (radial sunlit fronds, elongated sinuous swimmers/hunters, bilateral winged mixotrophs, wide benthic crawlers) whose **grown geometry itself** determines light capture, drag, propulsion leverage, inertia, and feeding reach?

---

## 1. Three Materially Different Candidate Approaches

| Dimension | Candidate A: Parametric Mesh Deformation | Candidate B: Bounded Developmental Articulated Capsule Tree (Selected) | Candidate C: Voxel Cellular Automata Growth |
|---|---|---|---|
| **Representation** | Continuous Fourier outline on fixed 1-part hull | **2–9 conserved-mass articulated segments** grown sequentially via `(budN, angle, aspect, axialBias, tissueAx, tissueLat)` | 3D 7×7×7 cellular grid per organism |
| **Ontogeny** | Static scaling only | **True developmental growth:** every offspring starts as a 2-segment bud and adds capsules as it assimilates conserved mass | True cell-by-cell growth |
| **Physics coupling** | Approximate contour ratios | **Exact geometry cache:** overhead `A_top` minus self-occlusion, axial-occluded `A_front` drag, parallel-axis `I_rot`, moment-arm thrust, head-tip reach, ventral bed area | Expensive per-tick voxel sweep |
| **Visual distinctness** | Fish-like blobs | **Genuine phyla-level silhouette diversity** (passes pure-black silhouette test!) | Blocky voxels |

**Selection:** **Candidate B (`morph`)**.

---

## 2. Frozen Developmental Grammar & Geometry → Physics Equations

### 2.1 Conserved-Mass Developmental Growth (`2..9` Segments)
- Every organism holds integer structural `mass` (`MIN_MASS = 3 .. divMass + 2`), and develops `segCount = clip(Math.floor(mass / 2), 2, 9)` articulated capsules in local body coordinates (`+x` forward, `+y` dorsal, `+z` lateral):
  - Segment 0 (Head) & Segment 1 (Trunk) form the universal **2-segment founding bud** (`tissueAx`).
  - Each additional segment `k = 2 .. segCount - 1` is added deterministically by the heritable heterochronic rule:
    - If `budN === 0` OR `axialDepth * 8 < axialBias * (lateralCount + 1)`: append a new **axial tail segment** behind the last axial node (`tissueAx`, length `L_ax`, radius `R_ax`).
    - Otherwise: attach a **lateral appendage segment** (`tissueLat`, length `L_lat`, radius `R_lat` controlled by `aspect ∈ 1..8`) at angle `angle * 22.5°` from the parent axial node, distributed in 3D azimuth according to `budN` (`1` = dorsal/ventral fin, `2` = bilateral left/right pair, `3` = 120° tri-radial whorl, `4` = 90° quad-radial star/canopy!).
- **Genome (`MorphGenome`):**
  - Shape grammar: `budN ∈ [0, 4]`, `angle ∈ [1, 7]`, `aspect ∈ [1, 8]`, `axialBias ∈ [0, 7]`.
  - Axial tissue mix `ax`: 5 integers (`photo, jaw, gut, fin, vac`) summing to `8`.
  - Lateral tissue mix `lat`: 5 integers (`photo, jaw, gut, fin, vac`) summing to `8`. (Total tissue budget = `16`, matching Round 3!)
  - `duty ∈ [1, 8]`, `divMass ∈ [10, 20]` (even).
  - **Clonal Founder:** `budN=2, angle=4, aspect=4, axialBias=3`, `ax=[2,2,1,2,1]`, `lat=[2,1,1,2,2]`, `duty=5`, `divMass=14` (symmetric 2-segment bud growing modest bilateral appendages).

### 2.2 Geometry → Physics Integrals (`apps/lab/src/morph/geometry.ts`)
Recomputed ONLY when `segCount` or `mass` changes (cached O(1) per tick!):
1. **Exposed Overhead Photo Area (`A_top`):** For each segment `i`, horizontal footprint `w_i · l_i · (0.35 + 0.65 * horizFactor_i)` multiplied by unshaded `photo` fraction (`clarity = max(0, 1 - segJaw / 4)`), discounted by actual 2D `(x, z)` overlap with higher segments on the same body (true self-shading!).
2. **Frontal Cross-Section Drag (`A_front`):** Forward-facing projected cross-section `(y, z)` minus axial slipstream shadowing behind upstream segments + total surface skin friction (`0.18 * Σ surface_i`). Long chains (`budN=0`) achieve sleek low `A_front`; wide radial fronds (`budN=3..4, aspect=7..8`) pay high drag!
3. **Propulsion Leverage (`thrustLever`) & Moment of Inertia (`I_rot`):**
   - `I_rot = Σ m_i * (r_i² + distToCOM_i²)` (parallel-axis theorem!).
   - `thrustLever = Σ (segFin_i * (0.4 + distRear_i)) * (axialDepth >= 3 ? 1.35 : 1.0)` (long articulated tails get real undulation leverage!).
   - `turnLever = Σ (segFin_i * lateralArm_i)` (bilateral paddles turn briskly!).
4. **Mouth-Tip Reach & Jaw Leverage (`reach`, `jawForce`):**
   - `reach = 115 + headTipX * 2.2 + mass * 2.5`.
   - `jawForce = 1.8 * totalJaw² * (headRadius / max(0.6, headLen))` (short stout head crushes hard; long slender probe reaches farther!).
5. **Ventral Bed Contact (`A_bed`):** Projected area of segments reaching within lower ventral envelope → scales traction & settled detritus pickup!
6. **Net Buoyancy:** Exact weighted sum of segment densities (`vac` is STILL the sole tissue lighter than water!).

---

## 3. Pre-Registered Controls & Endpoints (8 Unseen Seeds `101..108`, `28,800` Ticks = 30 Tank Days)
Four matched modes (`32` runs, 4-core parallel → ~90–120 seconds):
1. **`evolve`**: Full geometry → physics coupling.
2. **`shape_decoupled`**: Identical growth, tissue allocation, and rendering; geometric multipliers `(A_top/photo, A_front, thrustLever, I_rot, reach, A_bed)` pinned to founder-shape constants — isolates **functional selection on shape** from tissue selection!
3. **`shape_shuffled`**: Geometric multipliers randomly permuted across living bodies every 32 ticks — breaks gene → shape heredity while preserving geometric variance!
4. **`shape_neutral`**: Developmental grammar genes `(budN, angle, aspect, axialBias)` mutate freely while physics uses founder shape constants — exact drift baseline for morphological disparity!

**Primary Readouts:**
- Exact integer matter conservation (`0` errors) + `evolve` vs `shape_decoupled` equivalence test at founder shape.
- **Functional shape disparity** (`SD` of `log(A_top / A_front)`, `budN` diversity, `aspect` spread) & **shape–niche correlation** (`corr(log(A_top/A_front), y)` and `corr(log(A_top/A_front), TP)`) in `evolve` vs `shape_decoupled`, `shape_shuffled`, `shape_neutral` (paired 95% CIs).
- **Anatomical division of labour:** Mean L1 distance `|tissueAx − tissueLat|` (proving axis and appendages genuinely specialize into different tissues rather than duplicating!).
- **Black-silhouette & unaided aquarium visual check (`seed=101`):** Can a viewer distinguish evolved body plans purely by silhouette?
