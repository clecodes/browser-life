# Round 14 Results — `gape` (Gape-Limited Predation & Colonial Size-Refuge)

## 1. Held-Out 4-Arm Confirmation (`8` Unseen Seeds `1401..1408`, `28,800` Ticks = 30 Days)

All **32/32 runs survived** to 30 days with **0 matter conservation or graph-invariant errors** (atomic overstretch severing, live-endpoint pruning, degree `≤ 3`, and fresh union-find component match). Prior calibration on separate seed `1399` verified active predation (`237–263` bites in 10 days) and proper `predatorGape` scaling (`145 + 28 * jTot * (0.65 + 0.75 * sqrt(jawCrushFactor))`).

| Mode | Survived | Final Pop | Mean `stickProb` | `col3Frac` (D20–30) | Final Links | Max Comp | Attached Births | Colony Spores | Predation Bites | Gape Resisted | Pop-Mean Gape |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** | 8/8 | 360.1 | **1.946** | **1.88%** | 26.9 | 4.88 | 293.0 | 4.00 | 12,819 | **146.4** | **287.5** |
| `gape_off` | 8/8 | 360.4 | **1.926** | **1.95%** | 22.0 | 4.63 | 262.4 | 2.13 | 14,167 | **47.5** | **291.7** |
| `adhesion_off` | 8/8 | 363.6 | **2.939** | 0.00% | 0.0 | 1.00 | 0.0 | 0.00 | 17,414 | 39.9 | **315.1** |
| `predation_off` | 8/8 | 364.8 | **1.822** | 0.54% | 21.0 | 4.13 | 235.4 | 0.88 | 0 | 0.0 | **219.1** |

### Pre-Registered Paired Contrasts Across 8 Unseen Seeds (2,000-Resample 95% Bootstrap CIs)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Verdict |
|---|---:|---|---:|---|
| **`evolve − adhesion_off` `meanStickProb`** | **−0.993** | `[−1.738, −0.302]` | 2/8 | **Negative — adhesion suppressed below neutral drift** |
| **`evolve − gape_off` `meanStickProb`** | **+0.021** | `[−0.414, +0.405]` | 5/8 | **Null — projected-width gape did not elevate `stickProb`** |
| `evolve − gape_off` `col3Frac` (D20–30) | −0.0008 | `[−0.0079, +0.0057]` | — | **Null — colonial fraction indistinguishable from `gape_off`** |
| `evolve − predation_off` `meanStickProb` | +0.124 | `[−0.107, +0.339]` | — | Null |
| `evolve − gape_off` `meanPredGape` | −4.24 | `[−22.43, +11.47]` | — | Null — population-mean gape is elevated across all predatory arms (`288–315` vs `219` in `predation_off`) |

## 2. Scientific Verdict — Clean Informative Negative on Gape-Driven Colonial Transition

Round 14 demonstrates that **physical projected-width gape limitation operated mechanically, yet did not drive a major transition to multicellularity**:

1. **The physical gape-resistance mechanism increased resisted attacks (`3.1×` over `gape_off`).** Projected lateral colony width (`W_proj`) yielded **`146.4`** resisted attacks per run in `evolve` versus **`47.5`** in `gape_off` and **`39.9`** in `adhesion_off` (note that `gapeResistedBites` counts both colonial and singleton gape resistance), and living predation elevated endpoint population-mean `predatorGape` (`287.5` in `evolve`, `291.7` in `gape_off`, `315.1` in `adhesion_off` vs `219.1` in `predation_off`; note this averages all zooids rather than tracking predator-only time trajectories).
2. **Colonial adhesion remained suppressed below neutral drift (`adhesion_off`).** Starting from strictly solitary founders (`stickProb = 0`), `adhesion_off` drifted upward to `2.939`, whereas all three arms paying physical tethering (`evolve = 1.946`, `gape_off = 1.926`, `predation_off = 1.822`) held `stickProb` significantly lower (`evolve − adhesion_off = −0.993 [−1.738, −0.302]`).
3. **No gape-specific colonial gain over `gape_off`.** Comparing `evolve` against `gape_off` (identical adhesion, sharing, and spores, but single-zooid gape width only) shows no statistically distinguishable increase in `stickProb` (`+0.021 [−0.414, +0.405]`), `col3Frac` (`1.88%` vs `1.95%`), or population-mean gape (`287.5` vs `291.7`). A plausible hypothesis consistent with the high endpoint gape (`288–315u`) is that large-jawed predators reduce the marginal survival benefit of small 2–4 zooid clusters relative to the `4`-energy link cost and tethering constraints, though direct trajectory and cost-benefit decompositions were not measured here.

## 3. Visual Inspection & Browser Evidence

Live capture of `/gape-refuge/?seed=1401&skip=29160` (`docs/ecology/rounds/14/evidence/seed1401-day32.png` and `docs/ecology/evidence/r14-gape.png`): `345` zooids (`6` in `≥3`-zooid clusters, `21` active stolon links, `stick 1.9`), displaying emerald autotrophs, amber-gold jawed predators, and delicate tethered chains/pairs in sunlit mid-water.
