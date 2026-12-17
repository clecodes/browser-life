# Round 4 Results — `morph` (Morphogenesis & Form–Function Coupling)

## 1. Headline Findings (8 Unseen Confirmation Seeds `101..108`, 30 Days = 28,800 Ticks)

All 32 runs (`4` modes × `8` unseen seeds) completed with **0 integer matter conservation errors** (`docs/ecology/rounds/04/evidence/results.json`).

| Condition | Survived | Auto+Hetero Coexist | Mean Pop | Mean MaxGen | `meanDivLabour` (0–16) | `shapeSD` | `corr(shapeRatio, TP)` | `corr(topoIdx, TP)` | `meanSegs` | `meanTPSpread` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** | **7/8** | **4/8** | 214.8 | 33.1 | **14.017** | **0.907** | **-0.426** | **-0.065** | 4.64 | 0.642 |
| `shape_decoupled` | 8/8 | 3/8 | 271.5 | 38.4 | 13.085 | 0.895 | -0.300 | +0.032 | 4.64 | 0.616 |
| `shape_shuffled` | 6/8 | 1/8 | 219.3 | 28.1 | 12.780 | 0.782 | -0.283 | +0.025 | 4.47 | 0.452 |
| `shape_neutral` | 7/8 | 0/8 | 148.0 | 25.8 | **6.213** | 0.730 | -0.352 | -0.006 | 4.26 | 0.154 |

### Paired Bootstrap 95% Confidence Intervals (Surviving Pairs Only)

- **`evolve` vs `shape_neutral` (`6` paired surviving seeds):**
  - **Regional allocation divergence (`ax` vs `lat` L1 distance):** **`Δ divLabour = +7.882 [+6.459, +9.229]`** (massive positive effect!).
  - **`corr(shapeRatio, TP)`:** **`Δ = -0.158 [-0.243, -0.072]`**.
  - **Final-census trophic coexistence:** `4/8` in `evolve` vs `0/8` in `shape_neutral` (`meanTPSpread = 0.642` vs `0.154`).
  - `shapeSD`: `Δ = +0.232 [-0.028, +0.440]` (positive trend, CI barely includes 0).
- **`evolve` vs `shape_decoupled` (`7` paired surviving seeds; isolates pure 4-gene branching grammar `budN, angle, aspect, axialBias`):**
  - **Pure branching topology vs trophic position (`corr(topoIdx, TP)`):** **`Δ = -0.115 [-0.245, -0.003]`** (modest, statistically significant negative shift: higher-TP predators evolved slightly more streamlined/axial chains while lower-TP phototrophs evolved broader lateral canopies).
  - `shapeSD` (`Δ = +0.016 [-0.190, +0.199]`), `morphSil` (`Δ = -0.012 [-0.051, +0.022]`), and `divLabour` (`Δ = +1.018 [-0.835, +2.322]`) intervals all cross zero.
- **`evolve` vs `shape_shuffled` (`6` paired surviving seeds; regenerated after fixing Sol 6.1's mass-rebuild catch):**
  - **`shapeSD`:** **`Δ = +0.100 [+0.002, +0.190]`**.
  - `corr(topoIdx, TP)`: `Δ = -0.102 [-0.224, +0.019]`.
  - Coexistence: `4/8` vs `1/8`.

## 2. Scientific Interpretation (Calibrated per Sol 6.1 Audit)

1. **What strongly holds up — Emergent Regional Compartmentalization (`ax` vs `lat`):**
   Giving organisms an articulated multi-segment body with separate axial (`ax`) and lateral (`lat`) tissue allocations triggered an overwhelming evolutionary divergence between body regions (`14.02/16` L1 distance vs `6.21/16` in `shape_neutral`). Rather than remaining either pure phototrophs or pure armored hunters, organisms evolved **armored/muscular axial spines** (`jaw`/`gut`/`fin`) carrying **translucent emerald-blue photosynthetic/buoyant lateral appendages** (`photo`/`vac`), cleanly circumventing Round 3's single-bag optical jaw–chloroplast conflict and supporting `4/8` final-census trophic coexistence vs `0/8` when axial and lateral allocations are pooled (`shape_neutral`).
2. **What is modest/weak (do not overstate):**
   Once axial/lateral compartmentalization is allowed, selection on the 4 pure branching-grammar genes (`budN, angle, aspect, axialBias`) produced only a modest topology–TP coupling (`Δ = -0.115` vs `shape_decoupled`) and small `shapeSD` gain over `shape_shuffled` (`+0.100`), with no emergence of sharply separated discrete morphotypes or survival advantage over fixed founder branching (`shape_decoupled` survived `8/8` vs `7/8`). Geometry proxies (`geometry.ts`) are geometry-derived effective coefficients rather than exact continuum fluid integrals.

## 3. Live Visual Observation & Silhouette Test

- Full color tank (`docs/ecology/rounds/04/evidence/seed101-day31.png`, MP4 `seed101-day31.mp4`) and pure-black silhouette diagnostic (`seed101-day31-silhouette.png`):
  - **What works visually:** Unmistakable multi-segment articulated bodies with continuous skin envelopes, paired golden mandibles on armored heads, and glowing blue-green photosynthetic lateral lobes running down the trunk. In pure-black silhouette mode, viewers can distinguish tiny 2-segment juvenile buds, compact ovals, elongated multi-segment chains, and multi-lobed V-branched silhouettes purely by outline.
  - **Honest visual limitation:** Looking broadside into the aquarium foreshortens lateral branches extending along local `z`, making horizontal fronds read as compact lobes along the spine unless viewed from oblique angles.

## 4. Next Bottleneck Advancing to Round 5 (`ontogeny`)

Every organism still reproduces via a single hardcoded 50/50 clonal split (`divMass / 2`) and expresses the exact same tissues from birth to death. **Round 5 (`ontogeny`)** replaces fixed splitting with evolving propagule size/clutch investment (`prop, inv`) and paid mass-triggered developmental metamorphosis (`jax, jlat, meta`).
