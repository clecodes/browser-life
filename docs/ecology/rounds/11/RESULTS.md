# Round 11 Results — `plume` (Sub-Cell Continuous Sensory Fields & Patchy Oases)

## 1. Calibration Gate & Conservation Verification

- **Separate-seed calibration gate (`seed 1099`, 12 days, mutation off — run BEFORE touching held-out seeds `1101..1108`):**
  - `blind_random` survived cleanly (`pop=15, meals=697`) with mutation frozen, eliminating extinction confounds.
  - Zero-oracle gradient follower using identical noisy sub-cell receptors achieved **`2.63×` higher meals** (`1,833` vs `697`) and **`3.80×` higher population** (`57` vs `15`), confirming genuine physical foraging headroom.
- **Exact conservation & anti-oracle locality:** All **32/32** held-out runs survived with **`0` matter errors** across periodic (`every 2,400 ticks`) and endpoint checks (`3/3` tests passing in `apps/lab/test/plume.test.ts`; independent audit verified constant `3,242` matter across 1,800 ticks in all four modes). Chemical plumes sum **every** emitter within `R_chem = 512u` (including misleading spent waste and living bodies), apply Michaelis saturation after superposition, and inject independent PRNG noise before `L−R` / `U−D` differencing; feeding remains strict mouth-contact collision. Continuous shaft multipliers have floating-point column mean `≈ 1.0` (`±3e-16`), with tiny per-column integer photon rounding differences (e.g., `7,802` vs `7,800` at tick 0), giving approximately matched surface irradiance.
- **Live browser verification:** `/plume/?seed=1101&skip=29160` observed live at Day 32 (`433` living, `wChemo = +1.7`, `wLight = +0.4`, visible sunlit oasis shafts and long-whiskered trackers; archived in `docs/ecology/rounds/11/evidence/seed1101-day32.png` and `docs/ecology/evidence/r11-plume.png`).

## 2. Held-Out 30-Day Confirmation Results (`8` Unseen Seeds `1101..1108`, `28,800` Ticks)

| Condition | Survived | Final Pop | Total Meals | Meals / 1k Body-Ticks | Predation Bites | Whisker Len | Eye Size | `wChemoLR` (`w[0]`) | `chemoApproach` (Normal / Crossed) | Geometric Proximity Rate | `wLightLR` (`w[1]`) | `lightApproach` (Normal / Crossed) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** (patchy + sub-cell) | **8/8** | 392.0 | **18,956** | **2.18** | **9,710** | 1.99 | 1.56 | **+1.52** (8/8 > 0) | **+1.443** / +0.205 | **43.1%** | -0.10 | +0.076 / +0.095 |
| **`blind_random`** (costs kept) | **8/8** | 378.8 | 12,883 | 1.62 | 4,786 | 1.84 | 1.94 | -0.71 | +0.444 / +1.186 | 24.4% | +1.18 | +0.553 / -0.177 |
| **`replay_shuffled`** (donor stream) | **8/8** | 394.8 | 14,698 | 1.83 | 6,295 | 2.03 | 1.68 | -0.26 | +0.901 / +0.844 | 26.3% | +0.64 | +0.192 / -0.061 |
| **`uniform_world`** (approx. matched light) | **8/8** | 363.8 | 15,894 | 1.96 | 6,738 | 1.69 | 2.14 | **+0.93** (8/8 > 0) | +1.008 / +0.416 | 30.8% | -0.27 | +0.095 / +0.111 |

*Assay & control definitions:*
- `chemoApproach` (and `lightApproach`) equals `(endD_sham − endD_real) / startDist` averaged over 8 headings: **normalized endpoint proximity improvement over a `q = 0` sham**, which can exceed `1.0` when the sham swims away and can reflect cue-dependent speed modulation as well as turning (paired with the crossed-wire `L↔R` test to verify bilateral gradient sign; `7/8` `evolve` seeds scored higher normal than crossed). `Geometric Proximity Rate` measures body-center arrival within `reach` of the target emitter (not mouth-contact ingestion), and the isolated assay retained slightly higher organ-drag weights (`0.04/0.02`) than the ecology (`0.025/0.015`).
- `replay_shuffled` uses index rotation `(i + 13) % n`, preserving instantaneous population marginals and channel covariance; however, births/deaths shift donor identity over time, donor organ characteristics replace recipient sensing, and weights remain expressed on donor inputs (not unexpressed).

### Paired Contrasts (95% Paired Bootstrap CIs across `8` Unseen Seeds)

| Endpoint | Point Estimate | 95% Bootstrap CI | Interpretation |
|---|---:|---|---|
| **Chemotactic endpoint improvement (`evolve − blind_random`)** | **+0.999** (**8/8** seeds) | **[+0.597, +1.421]** | **Strong positive:** directed chemotaxis evolved from zero-weight founders |
| **Total in-situ meals (`evolve − blind_random`)** | **+6,074** (+47%) | **[+1,886, +10,726]** | **Strong positive:** substantially higher foraging & predation (`9,710` vs `4,786` bites; co-evolving traits may also contribute) |
| Chemotactic improvement (`evolve − replay_shuffled`) | +0.541 | [-0.113, +1.235] | Positive trend (`+0.541`, proximity `43.1%` vs `26.3%`), CI crosses zero at `n = 8` |
| Total in-situ meals (`evolve − replay_shuffled`) | +4,258 | [-769, +8,968] | Positive trend (+29%), CI crosses zero at `n = 8` |
| Phototactic improvement (`evolve − blind_random`) | -0.477 | [-0.565, -0.377] | **Informative negative:** no convincing selected horizontal phototaxis detected (`evolve` `wLight ≈ -0.10`, `A_l = +0.076`) |
| Final population (`evolve − blind_random`) | +13.3 | [-3.8, +31.3] | Modest shift (standing count remains bounded by conserved total matter) |

## 3. Honest Scientific Verdict

1. **Strong positive on zero-oracle chemotaxis evolution:** Under continuous sub-cell additive chemical fields and patchy oases, zero-weight founders evolved positive `wChemoLR` on **8/8** unseen seeds (`+1.52`, vs `-0.71` in `blind_random` and `-0.26` in `replay_shuffled`), strong isolated chemotactic endpoint improvement (`+1.443` vs `+0.444`, `Δ = +0.999 [+0.597, +1.421]` on `8/8` seeds; `7/8` seeds drop under crossed `L↔R` whiskers to mean `+0.205`), `43.1%` vs `24.4%` geometric target proximity, and `+6,074 [+1,886, +10,726]` more in-situ meals (`9,710` vs `4,786` predation bites). `uniform_world` also evolved positive `wChemoLR` on 8/8 seeds (`+0.93`, `A_c = +1.008`, proximity `30.8%`), consistent with sub-cell plume structure supporting chemotaxis even under uniform light (a matched coarse-voxel ablation was not run here to isolate resolution alone).
2. **Qualifications & informative negative on phototaxis:** Contrasts against `replay_shuffled` trended positive without excluding zero at `n = 8`, and **no convincing selected horizontal phototaxis was detected** (`evolve` `A_light = +0.076` vs crossed `+0.095`; `eyeSize = 1.56` vs `1.94` in `blind_random`). A plausible hypothesis for future testing is that broad drifting shafts (`σ = 620u`) generate weaker horizontal gradients across `±100u` eye spans than sharp `512u` food plumes relative to eye upkeep and drag.
