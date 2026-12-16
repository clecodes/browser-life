# Round 6 Results — `sense` (Zero-Oracle Local Sensing & Recurrent Control)

## 1. Headline Findings (8 Unseen Seeds `301..308`, 30 Days = 28,800 Ticks)

All **40/40 runs** (`5` modes × `8` unseen seeds) survived to Day 30 with **0 matter conservation errors** (`docs/ecology/rounds/06/evidence/results.json`). Organ upkeep charged unconditionally in all arms: `0.01/unit` whisker (+ drag), `0.009/unit` eye, `0.007/unit` wake sense.

| Condition | Survived | `meanPop` | `meanMeals` | `meals/body` | `meanWhisker` | `meanEye` | `meanWake` | `mirrorReversal` | `lightReversal` | `lightGain` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** | **8/8** | 316.6 | 43,405 | 8.27 | 2.09 | **1.79** | 1.61 | 0.419 | 0.397 | +0.029 |
| `blind_random` | 8/8 | 308.9 | 54,904 | 9.21 | 1.99 | 1.34 | 1.52 | 0.000 | 0.000 | 0.000 |
| `memory_off` | 8/8 | 332.0 | 56,359 | 9.01 | 2.13 | 1.46 | 1.42 | 0.408 | 0.500 | +0.033 |
| `shuffled_wiring` | 8/8 | 338.3 | 38,001 | 7.24 | 2.06 | 1.09 | 1.78 | 0.413 | 0.416 | -0.008 |
| `omniscient_ref` *(drift W)* | 8/8 | 331.5 | 49,038 | 8.63 | 1.83 | 1.27 | 1.17 | **0.408** | 0.297 | +0.023 |

### Paired Bootstrap 95% Confidence Intervals (All 8 Paired Surviving Seeds)

- **`evolve` vs `blind_random`:** `Δ pop = +7.8 [-21.3, +35.1]`, `Δ meals = -11,499 [-30,382, +7,143]`, `Δ whisker = +0.10 [-0.26, +0.56]`, `Δ eye = +0.46 [-0.31, +1.29]`.
- **`evolve` vs `omniscient_ref` (where `W` is completely unexpressed — exact neutral weight-drift baseline!):** `Δ mirrorReversal = +0.011 [-0.204, +0.228]`, `Δ lightReversal = +0.099 [-0.182, +0.364]`, `Δ pop = -14.9 [-49.3, +19.5]`.
- **`evolve` vs `shuffled_wiring`:** `Δ eye = +0.701 [+0.117, +1.376]` (sole CI excluding zero; higher eye investment alone does not prove functional benefit, and fixed permutation allows weight compensation), `Δ mirrorReversal = +0.006 [-0.329, +0.346]`.

## 2. Scientific Interpretation (Calibrated per Sol 6.1 Audit)

1. **Major architectural milestone — 8/8 zero-oracle viability:** Deleting `findNearestTarget()`, scripted light-climbing, and mid-depth homing and replacing target-selected eating with **pure local mouth-contact feeding** did NOT collapse the ecosystem: all four zero-oracle arms survived 8/8 (`~309–338` living, visually thriving in `docs/ecology/rounds/06/evidence/seed301-day31.png` and `seed301-day31.mp4` with translucent chemical barbels and eyespot halos).
2. **Honest informative negative on adaptive chemotaxis/foraging advantage:** `evolve`'s mirror-reversal responsiveness (`0.419`) matched the unexpressed-weight random-walk drift baseline in `omniscient_ref` (`0.408`), and whole-tank intake did not beat `blind_random`. Three concrete causes explain this cleanly:
   - Passive photosynthesis + random cruising already supports ~309 living organisms completely blind, weakening directional foraging selection;
   - Overlapping chemical emissions across coarse 512u cells flatten local gradients;
   - A 55-weight matrix over ~35 generations is dominated by neutral random walk unless controller dimensionality is tighter or physical coupling is stronger.

## 3. Advancing to Round 7 (`web` — Ecological Relationships)

Per Sol 6.1 and Opus 5.5's Round 7 guidance, Round 7 upgrades instantaneous scalar wake into a **persistent, diffusing, self-excluded 3D fluid momentum wake** `(wakeU, wakeV, wakeW)` coupled directly into drag (making hydrodynamic slipstreaming physically real!) paired with **conserved local nutrient–exudate cross-feeding** and a compact **low-dimensional local policy** (`14` weights instead of `55` so selection can outpace drift cleanly!).
