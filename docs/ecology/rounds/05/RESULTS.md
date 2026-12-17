# Round 5 Results — `ontogeny` (Reproduction & Developmental Metamorphosis)

## 1. Headline Findings (8 Unseen Seeds `201..208`, 30 Days = 28,800 Ticks, 2×2 Factorial)

All **32/32 runs** survived with **0 matter conservation errors** (`docs/ecology/rounds/05/evidence/results.json`).

| Condition | Survived | `meanPop` | `meanProp` | `smallProp` (≤4) | `meanInv` (/8) | `meanClutch` | `r+K` Coexist | `activeMetaFrac` | `meanMetaDist` | `stageDepthGap` | `stageTPGap` | Semelparous / tank |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** | **8/8** | 332.0 | 7.29 | **1.1%** | **5.41** | **1.17** | 0/8 | **0.133** | **16.64** | 0.100 | -0.076 | 104.0 |
| `fixed_split` | 8/8 | 341.3 | 7.27 | 12.5% | 3.58 | 1.00 | 1/8 | 0.172 | 18.18 | 0.104 | -0.020 | 0.0 |
| `no_ontogeny` | 8/8 | 307.8 | 7.54 | 2.0% | 5.55 | 1.25 | 0/8 | **0.450** | **19.41** | 0.062 | -0.066 | 135.4 |
| `both_off` | 8/8 | 364.8 | 6.93 | 18.4% | 4.03 | 1.00 | 2/8 | 0.434 | 19.71 | 0.027 | -0.029 | 0.0 |

### Paired Bootstrap 95% Confidence Intervals (All 8 Paired Surviving Seeds)

- **`evolve` vs `no_ontogeny` (isolating expressed metamorphosis + remodeling cost):**
  - **Active metamorphosis genotype window (`activeMetaFrac`):** **`Δ = -0.318 [-0.423, -0.182]`** (`0.133` vs `0.450`) — strong **purifying selection against expressed ontogeny**!
  - **Juvenile–adult tissue divergence (`meanMetaDist`):** **`Δ = -2.766 [-4.479, -0.818]`** (`16.64` vs `19.41`).
  - **Within-stage depth & trophic niche shifts:** `Δ stageDepthGap = +0.038 [-0.049, +0.120]` and `Δ stageTPGap = -0.010 [-0.093, +0.049]` — **no stage niche shift above `no_ontogeny`**.
- **`evolve` vs `fixed_split` (isolating variable propagule & investment mechanics):**
  - **Reproductive investment (`inv`):** evolved upward to **`5.41/8`** (vs `3.58/8` neutral drift in `fixed_split`), raising `meanClutch` to **`1.17`** (`Δ = +0.171 [+0.124, +0.233]`) and generating `104` semelparous exhaustion-breeding events/tank.
  - **Small-propagule depletion:** `prop <= 4` genotypes dropped from `12.5%` neutral drift (`fixed_split`) to **`1.1%`** in `evolve`, while `meanProp` stayed near `7.29` (vs `7.27` neutral).

## 2. Scientific Interpretation (Calibrated per Sol 6.1 Audit)

1. **Informative negative on spontaneous metamorphosis & `r+K` coexistence:** Under our pre-registered kill rule, **direct development won cleanly** over costly metamorphosis (`activeMetaFrac = 0.133` vs `0.450` drift, `Δ = -0.318 [-0.423, -0.182]`), and no endpoint `r+K` coexistence emerged (`0/8`). Why? Because in this continuous aquarium, tiny fragile propagules (`prop <= 4`) suffer severe size-dependent mortality (`smallProp` depleted to `1.1%`), while regional axial/lateral compartmentalization (`ax` vs `lat`) already resolves the armor–chloroplast trade-off within a single stage without paying temporal remodeling costs.
2. **Real life-history adaptation (qualified):** Organisms genuinely evolved higher reproductive investment (`inv = 5.41/8`), multi-propagule broods (`meanClutch = 1.17`), semelparous terminal breeding (`104/tank`), and strong depletion of small fragile propagules (`1.1%` vs `12.5%`). (Per Sol 6.1's audit, `sdLogProp` is NOT used as evidence of strategy diversification since it compares different birth-mass mechanisms, and `0/8` trophic `coexist` in `both_off` reflects rewritten growth caps rather than Round 5's mechanisms.)

## 3. Live Observation & Next Bottleneck (Round 6 — `sense`)

Live viewing of `/ontogeny/?seed=201&skip=28800` (`docs/ecology/rounds/05/evidence/seed201-day31.png`, MP4 `seed201-day31.mp4`) confirmed a richly varied aquarium (`261 living`, `avg prop 9.0`) with buoyant pelagic forms, emerald photosynthetic chains, and large opalescent-amber adults.

**Largest remaining authored scaffold:** Through Rounds 1–5, EVERY organism still uses `findNearestTarget()` (an omniscient 768u radius scan) plus hardcoded light-climbing and mid-depth homing! **Round 6 (`sense`)** deletes ALL three completely and replaces them with **paid local sensory organs** and a **zero-weight evolvable recurrent sensorimotor controller (`5 × 11` int8 matrix `W`)**!
