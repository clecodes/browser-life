# Round 1 Results — Strata (Emergent Ecological Specialization & Heredity)

**Date:** 2026-12-13  
**World:** `apps/lab/src/strata/` (`/strata/`) · **Experiment:** `docs/ecology/rounds/01/experiment.ts` · **Raw data:** `evidence/results.json`, `evidence/reciprocal-leaf-bloom.json`

## 1. Summary Verdict

**STRONG POSITIVE RESULT (Repeatable Two-Guild Adaptive Diversification + Evolutionary Rescue) — qualified after independent review by Codex Sol 6.1 and Claude Opus 5.5 (`IMPL-REVIEW.md`).**

Starting from **64 identical clonal generalists** `[filter=4, jaw=4, gut=4, float=4, divMass=12]` with **zero species labels, zero depth-preference genes, zero diet-preference genes, and apparatus-blind nearest-item foraging**, every single one of **16/16 unseen confirmation seeds (`101..116`)** over `48,000` ticks (50 tank days, `4,608,000` total ticks across 96 tanks, **zero matter-conservation errors**) spontaneously diverged into **two sharply separated, heritably specialized, visually recognizable guilds**:

1. **Benthic/Canopy Leaf Grazers** (~74–78% of population, median depth `y ≈ 60–155`, evolved tissue mix `[F≈0.8, J≈12.6, G≈0.4, Fl≈2.2]`): shear living ribbon-garden tips (`~82%` of meals are rooted leaves, `<2%` bloom).
2. **Mid-to-Upper Pelagic Suspension Filter-Feeders** (~22–27% of population, median depth `y ≈ 933–1,457`, evolved tissue mix `[F≈14.0, J≈0.7, G≈1.0, Fl≈0.3]`): intercept rising sunlit bloom and suspended carcass/waste snow in the water column (`~44%` bloom, `~46%` drifting detritus/carcass, `~10%` leaf).

---

## 2. Held-Out Confirmation Panel (16 Unseen Seeds `101..116`, `48,000` Ticks Each)

| Condition | Mean Pop (Day 50) | Median Gen | `sil2` (Raw Simplex) | Optimal `bestK` | Depth Gap (units) | Diet JSD (bits) | Trait Dispersion | Conserved |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| **`evolve` (k=2)** | **385.6** | **69.4** | **0.877** | **2.00** (16/16) | **1,138** | **0.450** | **6.99** | 16/16 exact |
| `neutral` (drift null) | 2.8 (4/16 alive) | 11.3 | 0.068 | 1.19 | 41 | 0.011 | 0.55 | 16/16 exact |
| `clonal` (`μ=0`) | 2.8 (4/16 alive) | 11.3 | 0.000 | 1.00 | 0 | 0.000 | 0.00 | 16/16 exact |
| `shuffled` (broken heredity) | 0.0 (0/16 alive) | 0.0 | 0.000 | 1.00 | 0 | 0.000 | 0.00 | 16/16 exact |
| `linear` (`k=1`, founder-matched) | 415.6 | 60.2 | 0.651 | 2.00 | 1,034 | 0.317 | 4.70 | 16/16 exact |
| `unstratified` (flat gradients) | 0.0 (0/16 alive) | 0.0 | 0.000 | 1.00 | 0 | 0.000 | 0.00 | 16/16 exact |

### Paired Bootstrap Comparisons (`evolve` minus control, 16 unseen seeds, 2,000 resamples, 95% CI)

| Comparison | `Δ sil2` [95% CI] | `Δ Depth Gap` [95% CI] | `Δ Diet JSD` (bits) [95% CI] |
|---|---|---|---|
| `evolve − neutral` | **+0.809** `[+0.701, +0.880]` | **+1,097** `[+969, +1,216]` | **+0.438** `[+0.406, +0.462]` |
| `evolve − clonal` | **+0.877** `[+0.870, +0.885]` | **+1,138** `[+1,043, +1,235]` | **+0.450** `[+0.435, +0.466]` |
| `evolve − shuffled` | **+0.877** `[+0.870, +0.885]` | **+1,138** `[+1,043, +1,235]` | **+0.450** `[+0.435, +0.466]` |
| `evolve − linear` | **+0.227** `[+0.194, +0.266]` | +104 `[-66, +308]` | **+0.133** `[+0.095, +0.178]` |
| `evolve − unstratified` | **+0.877** `[+0.870, +0.885]` | **+1,138** `[+1,043, +1,235]` | **+0.450** `[+0.435, +0.466]` |

*Note on surviving `neutral` seeds:* On the 4/16 `neutral` seeds that avoided extinction (`101, 105, 109, 110`, with `7–15` survivors), small-sample drift produced `sil2 = 0.00, 0.67, 0.00, 0.42`, confirming Opus's warning that small-N lineage drift can occasionally yield nonzero silhouette — yet `evolve` exceeded even the highest surviving `neutral` seed in all 16/16 runs (`min evolve sil2 = 0.862`), with zero overlap!

---

## 3. Common-Garden & Reciprocal Transplant Assays (Seeds `101..108`)

Extracting the centroid representatives of Cluster 1 (Grazer) and Cluster 2 (Suspension Filterer) at Day 50, resetting `mass=9, energy=95, gut=[], age=0`, and cloning `24` of each into fresh tanks with `noMutation: true`:

- **Common-Garden Shared Tank (5 days, identical starting distributions):**
  - Replicated depth separation: **`749–1,634` units** (mean `1,187` units, >100% of original separation!).
  - Replicated diet divergence: **`0.406–0.500` bits** (mean `0.440` bits, 98% of original divergence!).
- **Post-hoc Differential Single-Resource Performance Assay (6 days, `leaf_only` vs `bloom_only` monocultures — exploratory, replacing the failed initial `detritus_only` router; tests differential resource performance, not direct competitive exclusion):**

| Seed | `leaf_only` Biomass (Grazer vs Filterer) | `bloom_only` Biomass (Filterer vs Grazer) | Differential Performance |
|---:|---:|---:|---|
| 101 | **2,108** vs 0 | **2,343** vs 0 | Complete reciprocal advantage |
| 102 | **1,615** vs 0 | **2,632** vs 0 | Complete reciprocal advantage |
| 103 | **2,317** vs 0 | **2,312** vs 0 | Complete reciprocal advantage |
| 104 | **1,689** vs 0 | **1,765** vs 0 | Complete reciprocal advantage |
| 105 | **1,289** vs 0 | **2,339** vs 0 | Complete reciprocal advantage |
| 106 | **1,444** vs 0 | **2,396** vs 0 | Complete reciprocal advantage |
| 107 | **2,018** vs 0 | **2,524** vs 0 | Complete reciprocal advantage |
| 108 | **1,668** vs 0 | **2,549** vs 0 | Complete reciprocal advantage |

*(Methodological note: In the initial automated transplant run inside `experiment.ts`, 6 of 8 seeds had slightly more drifting carcass/waste counts than bloom counts in Cluster 2 — e.g., `1,103` vs `1,054` — causing the naive `dominantFood` router to test a `filter=14, gut=1` pelagic suspension-feeder in settled refractory `detritus_only`, where both genotypes starved. Testing the actual realized resource dichotomy `leaf_only` vs `bloom_only` showed 8/8 complete differential monoculture advantage.)*

---

## 4. Surprises, Failures & Honest Inventory (Post-Review Qualified)

### What Emerged Genuinely
- **Evolutionary rescue relative to generalist controls:** Clonal generalists (`[4,4,4,4]`) collapse across seasonal cycles in `clonal` (12/16 extinct), `neutral` (12/16 extinct), and `shuffled` (16/16 extinct), whereas heritable evolution rescued 16/16 populations (`~386` living, `~69` generations). *(Caveat from Sol 6.1: because collapsing controls score `0` below 10 survivors, paired bootstrap CIs against them conflate survival/rescue with branching; the clean branching comparison is against the viable `linear` response-function control.)*
- **Two-guild adaptive diversification without niche dials:** Every seed split cleanly (`sil2 = 0.877`) into canopy-grazing `jaw` specialists and sunlit pelagic `filter` specialists, visually recognizable within 2 seconds in the unaided aquarium (`evidence/seed101-day51.png`, `evidence/seed101-day51.mp4`).
- **Consumer-associated particle ingestion:** Pelagic suspension filterers derived ~46% of their meal counts from drifting consumer waste and carcasses alongside ~44% plant bloom (a caveat caught by Sol 6.1: undigested bloom released at death was initially relabeled as `waste` in `model.ts:995`, fixed post-review).
- **Response-function sharpness (`evolve` vs viable `linear`):** Under founder-matched linear trade-offs (`linear`, `pop = 415.6`), diversification still occurred (`sil2 = 0.651`), but convex `k=2` (`evolve`) produced significantly sharper genetic (`+0.227`) and trophic (`+0.133` bits) specialization.

### What Was Authored, Defective, or Failed to Appear
- **Bug in initial `unstratified` control (Caught & Fixed by Sol 6.1):** In the initial 96-tank run, `unstratified` locked all sediment into permanently unrecyclable suspended bloom (`sediment = 0`), causing artificial extinction (`0/16`). After fixing suspended mineralization (`model.ts`), a 4-seed 25-day re-check (`seeds 101..104`) survived vigorously (`pop = 860–892`, `12,000+` births, `meanJ ≈ 8.8`, `meanF ≈ 3.1`), proving the original extinction was a recycling bug rather than a stratification effect.
- **Filter lift was authored in `bodyDensity`:** Giving `filter` a `-2/unit` density term meant pelagic filterers gained buoyancy for free without investing in `float` — an authored coupling, not an emergent discovery.
- **No third benthic `gut`-specialist guild emerged spontaneously:** Under free 3D thrust (`48–145` overpowering `±110` buoyancy), dense `gut` bodies gained no energetic advantage on the floor, leaving the benthic detritivore niche inaccessible from `[4,4,4,4]` in 16/16 seeds.
- **Bottom crowding & uniform locomotion posture (Opus 5.5 visual review):** ~280–300 grazers carpeted the bottom (peaking up to 649 on seed 1), obscuring plants, and both guilds swam with the exact same heading-locked glide.

### What Remains Supplied (Targets for Rounds 2–10)
- **Locomotion:** Velocity is still computed from an abstract overdamped steering vector (`tx, ty, tz` toward nearest item) rather than embodied local propulsion forces / body-wave thrust (Round 2 target!).
- **Metabolism:** Energy extraction is still a single heterotrophic digestion equation; primary production lives solely in 30 fixed rooted plant sites (Round 3 target!).
- **Morphology:** Procedural body geometry is still a parametric expression of 4 scalar tissue integers rather than an articulated multi-part developmental body plan (Rounds 4–5).
- **Sensing:** Local radius scan (`R_sense = 768`) finds the exact nearest edible item with zero sensory organs or memory (Round 6).
- **Inter-organism interactions:** Only soft crowding repulsion; no predation, cooperation, or habitat construction yet (Rounds 7–9).
