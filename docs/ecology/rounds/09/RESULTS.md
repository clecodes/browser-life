# Round 9 Results — `colony` (Major Evolutionary Transitions)

## 1. Headline Findings (8 Unseen Seeds `601..608`, 30 Days = 28,800 Ticks, Post-Fix Regenerated)

All **32/32 runs** survived with **0 matter conservation or dangling-link errors** (`docs/ecology/rounds/09/evidence/results.json`).

| Condition | Survived | `meanPop` | `livingMass` | `stickProb` (/15) | `col2Frac` | `col3Frac` | `maxComp` | `somaFrac` | `withinColSpec` | `energyShared` | `matterShared` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** | **8/8** | **355.5** | **3,103** | 1.83 | 0.081 | 0.002 | 2.3 | 0.082 | 0.120 | 22,490 | 460 |
| `adhesion_off` | 8/8 | 318.0 | 3,061 | 2.03 | 0.000 | 0.000 | 1.0 | 0.040 | 0.000 | 0 | 0 |
| `sharing_off` | 8/8 | 322.4 | 3,081 | 1.70 | 0.048 | 0.000 | 2.0 | 0.063 | 0.000 | 0 | 0 |
| `diff_off` | 8/8 | 354.3 | 3,082 | 2.44 | 0.089 | 0.007 | 2.4 | 0.000 | 0.016 | 38,357 | 220 |

### Paired Bootstrap 95% Confidence Intervals (All 8 Paired Surviving Seeds)

- **`evolve` vs `adhesion_off`:**
  - `Δ stickProb = -0.203 [-0.765, +0.411]` (adhesion did NOT invade above neutral drift).
  - `Δ col3Frac = +0.002 [0.000, +0.005]` (colonies remained transient pairs/triads).
  - **`Δ livingMass = +41.8 [+12.0, +68.3]`** and **`Δ pop = +37.5 [+2.9, +69.0]`** (modest total standing-biomass and zooid-count increase when transient sharing links are enabled!).
- **`evolve` vs `sharing_off`:** `Δ stickProb = +0.123 [-0.657, +0.799]`, `Δ pop = +33.1 [-5.1, +66.9]`, `Δ col2Frac = +0.033` (`8.1%` vs `4.8%`).
- **`evolve` vs `diff_off`:** `Δ stickProb = -0.614 [-1.662, +0.244]`, `Δ somaFrac = +0.082 [+0.065, +0.102]`.

## 2. Scientific Interpretation (Calibrated per Sol 6.1 Audit)

- **Verdict under Opus 5.5's pre-registered rubric: No major evolutionary transition observed; solitary forms dominated these runs.**
- **Why solitary individuality persisted:** Single articulated bodies already reach 9 segments with strong regional `ax/lat` compartmentalization (`divLabour = 14/16`), so paying `6` energy per link + remodeling costs + drag against opposing zooid headings + non-dividing soma offered no sustained multi-zooid (`>= 3`) evolutionary runaway over solitary reproduction (detached offspring rate `5.63` solitary vs `2.28` colonial per 100k matter-ticks). Nevertheless, transient resource-sharing pairs (`8.1%` of zooids, `22.5k` energy & `460` integer matter units transferred across live stolons, visible in `docs/ecology/rounds/09/evidence/seed601-day31.png` and `seed601-day31.mp4`) yielded a modest but statistically significant standing-biomass (`+41.8`) and population (`+37.5`) boost over `adhesion_off`.

## 3. Advancing to Round 10 (`pelagic` — Open-Ended Integrated Ecology)

Now we enter the programme finale — **Round 10 (`pelagic`)**: integrating the empirically validated discoveries across Rounds 1–9 into ONE unified, zero-oracle aquarium and testing **60-day Bedau–Packard shadow-normalized evolutionary activity** across episodic conserved upwelling/turbidity regime shifts (`evolve` vs `steady_forcing` vs `stasis`) plus a **Day-60 vs Day-15 common-garden adaptation assay**!
