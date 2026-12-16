# Round 24 (`biofilm`) — Held-Out Confirmation Results

**Verdict: Clean informative negative — benthic organisms deposit `1,298` conserved ECM units/run (`32/32` survived, `0` matter errors), yet abiotic turnover holds standing mats near zero (`totalEcm = 4.1`, `medianEcm = 0`), yielding null contrasts against `matrix_ghost` and `well_mixed_N`, and a lower benthic `ecmSecrete` in `evolve` than in `static_mat` (`0.988` vs `1.329`, `0/8` wins, `95% CI [-0.492, -0.185]`).**

---

## 1. Held-Out Ensemble Summary (`seeds 2401..2408`, 30 days = `28,800` ticks, 32 runs)

All 32 runs completed with `0` observed matter errors (`check()` every 2,400 ticks and at termination), matching identical per-seed initial `TOTAL_MATTER` and founder genotypes (`ecmSecrete = 1`) across all 4 arms.

| Mode | Survived | Final Pop | Max Gen | `ecmSecrete` (all) | `ecmSecrete` (benthic) | Benthic Biomass | Standing ECM (`total / med`) | ECM Deposited | `corr(ECM, bedN)` | `mat/bare N` Ratio |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** | **8/8** | 444.0 | 29.1 | 1.511 | 0.988 | 478.0 | 4.1 / 0 | 1,297.9 | +0.025 | 1.40 |
| **`matrix_ghost`** | **8/8** | 438.8 | 27.9 | 1.214 | 0.832 | 550.0 | 4.4 / 0 | 1,181.0 | +0.016 | 1.57 |
| **`well_mixed_N`** | **8/8** | 477.5 | 28.1 | 1.274 | 0.847 | 838.9 | 4.6 / 0 | 1,610.0 | +0.008 | 1.00 |
| **`static_mat`** | **8/8** | 385.6 | 26.6 | 1.591 | 1.329 | 378.1 | 624.0 / 8 | 0.0 | 0.000* | 1.00* |

*\*In `static_mat`, all 78 bed columns hold constant `ecmMass = 8` (zero bare columns), so `corr = 0.000` and `mat/bare N = 1.00` are undefined-denominator fallbacks in `experiment.ts`, not measured spatial equality.*

---

## 2. Paired Contrasts (Seed-Paired 2,000-Resample Bootstrap 95% CI)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Outcome |
|---|---:|---|---:|---|
| **F1:** `benthicEcmSecrete` (`evolve − matrix_ghost`) | `+0.156` | `[-0.147, +0.479]` | `4/8` | Null (CI spans 0) |
| **F2:** `benthicEcmSecrete` (`evolve − static_mat`) | `-0.341` | `[-0.492, -0.185]` | `0/8` | Negative (`evolve < static_mat`) |
| **F3:** `benthicEcmSecrete` (`evolve − well_mixed_N`) | `+0.140` | `[-0.219, +0.446]` | `6/8` | Null (CI spans 0) |
| **F4:** `corr(ECM, bedN)` (`evolve − matrix_ghost`) | `+0.008` | `[-0.009, +0.026]` | `5/8` | Null (CI spans 0; sparse `bedN`) |
| **F5 (preregistered):** `benthicBiomass` (`evolve − static_mat`) | `+99.88` | `[-81.25, +282.63]` | `4/8` | Null (CI spans 0) |
| Exploratory (`experiment.ts` F5): `benthicBiomass` (`evolve − matrix_ghost`) | `-72.00` | `[-282.75, +159.75]` | `3/8` | Null (CI spans 0) |

---

## 3. Mechanistic Diagnosis & Audit Qualifications
1. **Turnover outpaced nucleation:** Although benthic bodies deposited `1,298` ECM quanta over 30 days, abiotic decay plus bed-shear erosion continuously recycled the matrix back to `bedSediment`, leaving mean standing `totalEcm = 4.1` across 78 bed columns (`medianEcm = 0`).
2. **Treatment difference against `static_mat` (`0/8` wins):** Benthic `ecmSecrete` in `evolve` (`0.988`, near the founder value `1`) was significantly lower than in `static_mat` (`1.329`, `95% CI [-0.492, -0.185]`). Because `static_mat` simultaneously disables secretion payments AND holds a fixed 624-unit mat (altering sediment/nutrient availability, shading, and bounded braking — note that bounded shear braking can zero horizontal velocity when within its impulse budget), this contrast establishes a clear treatment difference rather than isolating secretion cost in isolation.
3. **Undefined/sparse spatial fallback caveat:** Because late-window `bedNTotal` averaged `0.0` at Day 30 and standing mats occupied only ~4 cells (`totalEcm = 4.1`), both `evolve` (`1.40`) and `matrix_ghost` (`1.57`) produced noisy `mat/bare N` ratios and near-zero `corr(ECM, bedN)` (`+0.025` vs `+0.016`), while `static_mat` hit the undefined-denominator fallback (`1.00` / `0.000`).

---

## 4. Artifacts & Visual Check
- Day-30 visual capture: [`docs/ecology/rounds/24/evidence/seed2401-day32.png`](evidence/seed2401-day32.png) & [`docs/ecology/evidence/r24-biofilm.png`](../../evidence/r24-biofilm.png) (rendered live a few ticks past `skip=28800`: HUD `pop 488`, `dep 1,384`; exact tick-28,800 record in `results.json` has `pop 482`, `dep 1,382`).
- Raw 32-run JSON: [`docs/ecology/rounds/24/evidence/results.json`](evidence/results.json).
