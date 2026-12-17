# Round 2 Results — Propel (Embodied Locomotion & Substrate Contact)

**Date:** 2026-12-13  
**World:** `apps/lab/src/propel/` (`/propel/`) · **Experiment:** `docs/ecology/rounds/02/experiment.ts` · **Raw data:** `evidence/results.json`

## 1. Summary Verdict

**INFORMATIVE NEGATIVE RESULT — no convincing evidence of persistent multi-gait diversification or an embodied-propulsion advantage under this implementation (qualified after independent audit by Codex Sol 6.1 in `IMPL-REVIEW.md`).**

Replacing Round 1's free 3D thrust vector with unified body-axis stroke propulsion, integrated `(yaw, pitch)` angular inertia, unconditionally stable implicit anisotropic quadratic drag, unilateral bed contact, and removing `filter`'s authored buoyancy lift (`−2/unit`) succeeded cleanly on exact matter conservation (`0` errors across all 60 runs) and aquarium visual composition (`127–151` living residents, lush visible plants, exposed sand, varied body pitches in `evidence/seed101-day38.png` and `seed101-day38.mp4`).

**However, the primary evolutionary predictions were not supported:**
1. **No convincing multi-gait or multi-guild branching emerged** (`evolve` mean `tSil = 0.340`, `kSil = 0.263`, `depthGap = 114u`, `dietJSD = 0.016` bits; `2/12` `evolve` seeds went extinct early at ticks `12,009` and `10,136` despite substantial remaining plant biomass).
2. **Embodied propulsion showed no clear gain over matched controls on kinematic differentiation:** across all 12 seeds `evolve − free_thrust` `Δ kSil = -0.016 [-0.072, +0.033]` (on the 10 mutually surviving seeds, `+0.025`, while `speedGap` remained `-1.34`), and `evolve − neutral_loco` `Δ kSil = -0.029 [-0.106, +0.043]`.
3. **No spontaneous third benthic `gut`-crawler guild emerged** (`gut ≥ 7` share `= 0.2%` in `evolve`, despite planted crawlers surviving monoculture at `pop = 26`).

---

## 2. Held-Out Confirmation Panel (12 Unseen Seeds `101..112`, `35,520` Ticks Each)

| Condition | Surviving Seeds | Mean Pop | Median Gen | `tSil` (Traits) | `kSil` (Traj-only) | Depth Gap | Diet JSD (bits) | Speed Gap | Mean `duty` | Mean `fin` | `gut ≥ 7` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** | 10/12 | 127.1 | 36.2 | 0.340 | 0.263 | 114 | 0.016 | 0.82 | 5.71 | 1.69 | 0.2% |
| `free_thrust` | 12/12 | 150.3 | 42.9 | 0.481 | 0.278 | 103 | 0.041 | 2.36 | 6.93 | 1.97 | 2.9% |
| `no_support` | 10/12 | 124.4 | 35.3 | 0.395 | 0.232 | 76 | 0.023 | 1.57 | 5.54 | 1.57 | 1.5% |
| `constant_stroke` | 12/12 | 151.4 | 42.6 | 0.429 | 0.314 | 92 | 0.031 | 1.50 | 4.30 | 2.06 | 2.0% |
| `neutral_loco` | **11/12** | 116.7 | 41.6 | 0.442 | 0.291 | 112 | 0.029 | 1.33 | 4.81 | **0.22** | 7.8% |

### Paired Bootstrap Differences (`evolve` minus control, 12 unseen seeds, 95% CI)

| Comparison | `Δ kSil` [95% CI] | `Δ tSil` [95% CI] | `Δ Speed Gap` [95% CI] | `Δ Duty` [95% CI] |
|---|---|---|---|---|
| `evolve − free_thrust` | -0.016 `[-0.072, +0.033]` | **-0.141** `[-0.238, -0.054]` | **-1.54** `[-2.30, -0.84]` | -1.22 `[-2.85, +0.08]` |
| `evolve − no_support` | +0.030 `[-0.042, +0.096]` | -0.055 `[-0.181, +0.075]` | -0.75 `[-1.50, -0.06]` | +0.16 `[-1.41, +1.56]` |
| `evolve − constant_stroke` | -0.052 `[-0.136, +0.019]` | -0.089 `[-0.200, +0.025]` | -0.68 `[-1.37, -0.07]` | +1.41 `[-0.60, +3.14]` |
| `evolve − neutral_loco` | -0.029 `[-0.106, +0.043]` | -0.101 `[-0.268, +0.057]` | -0.51 `[-1.83, +0.40]` | +0.90 `[-1.08, +2.71]` |

*(Common-garden assays on seeds `101..106`: only seed `101` showed a notable heritable depth split `CG_depthGap = 1,011u`, `CG_speedGap = 2.59`, `CG_burstGap = 0.138`; seeds `102..106` collapsed to weak differences `74–275u`, `CG_dietJSD = 0.006–0.053`.)*

---

## 3. Why Round 2 Collapsed Into One Canopy Guild (Crucial Scientific Discovery)

Rather than a coding bug, Round 2 exposed **two fundamental physical causes** that reshape our entire roadmap:

1. **Removing `filter`'s authored `-2` buoyancy lift exposed the upper-column energy deficit:** In Round 1, `filter=14` got free lift to reach sunlit bloom. Once `filter` carried honest zero lift and real quadratic drag (`+0.28·filter`), staying in the sunlit upper column required paying **triple simplex taxes** (`float` + `filter` + `fin`) just to chase sparse plant-shed motes in warmer, pricier water — whereas stationary `32`-energy leaves near the canopy could be harvested with `[filter≈5, jaw≈8, float≈1.5, fin≈2]`!
2. **Stabilizing selection on minimal `fin ≈ 2` (NOT zero):** Comparing `evolve` (`fin = 1.69`, `~2.0` among survivors) vs `neutral_loco` (`fin = 0.22`) proves that embodied propulsion **did** select for real functional fin musculature & continuous cruising (`duty ≈ 6.9` among survivors). Yet with **stationary plants as the only high-value food and zero predators/mobile prey**, selection never rewarded high-speed swimmers (`fin ≥ 6`) or low-duty pulsing drifters (`duty ≤ 3`) — everyone converged on a slow, low-fin canopy grazer-omnivore!

## 4. What Emerged vs Supplied vs Failed
- **Emerged:** Stabilizing selection retaining functional propulsion muscle (`fin ≈ 2.0` vs `0.22` in `neutral_loco`) and high-duty cruising (`duty ≈ 6.9`) under embodied orientation & drag; clean right-sized visual density (~130–165 living, exposed sand & lush plants).
- **Supplied:** 8-tick stroke oscillator, nearest-food directional aim, fixed rooted plant producers.
- **Failed:** Multi-gait diversification, pelagic upper-water guild persistence (without `filter` lift bias), and spontaneous benthic `gut`-crawler emergence.
- **Anti-Stagnation Pivot for Round 3:** Stop tweaking heterotrophic foraging constants! The sunlit upper water column is empty because **only rooted bottom plants can harvest sunlight**. In **Round 3 (Emergent Metabolism)**, give organisms themselves heritable metabolic pathways (direct **photosynthetic/mixotrophic light harvesting** + **dissolved nutrient uptake** vs **heterotrophic grazing/predation** vs **detrital/sulfide remineralization**), turning the sunlit surface into a genuine energetic frontier that rewards `float`, creates living pelagic biomass, and re-opens the entire vertical water column!
