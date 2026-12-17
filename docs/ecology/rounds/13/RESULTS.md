# Round 13 Results — `burrow` (Private-Goods Micro-Shelters & Reef Holdfasts)

## 1. Held-Out 4-Arm Confirmation (`8` Unseen Seeds `1301..1308`, `28,800` Ticks = 30 Days)

All **32/32 runs survived** to 30 days with **0 matter conservation errors** across all 7 pools (`ΣN_cell + ΣbedSediment + Σburrows + Σsites + Σsnow + Σbodies + Σguts === TOTAL_MATTER`). In addition, `apps/lab/test/burrow.test.ts` verified deterministic lifeless abiotic dissolution of pre-loaded burrows to `0` mass with exact matter return to `bedSediment`, exact ghost-reef inertness (`blockedAttacks === 0`, `tuckedFrac === 0`, `stormAnchorFrac === 0`), and live storm-window holdfast anchoring past tick `2,400`.

| Mode | Survived | Final Pop | Mean `secrete` | Final Burrow Mass | Total Deposited | Predation Bites | Blocked Attacks | Tucked Frac | Storm Anchor Frac |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** | 8/8 | 382.0 | **1.187** | 40.6 | 1,692.6 | 10,050.0 | **2.88** | 0.003% | 0.72% |
| `ghost_reef` | 8/8 | 389.9 | **1.200** | 30.4 | 1,696.6 | 10,211.6 | 0.00 | 0.000% | 0.00% |
| `static_reef` | 8/8 | 367.8 | **1.683** | 204.0 | 0.0 | 9,152.1 | **514.75** | 0.495% | **33.98%** |
| `calm_world` | 8/8 | 394.6 | **1.227** | 29.0 | 1,950.6 | 8,411.4 | 0.38 | 0.002% | 0.00% |

### Paired Contrasts Across 8 Unseen Seeds (2,000-Resample 95% Bootstrap CIs)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Interpretation |
|---|---:|---|---:|---|
| **`evolve − ghost_reef` `meanSecrete`** | **−0.014** | `[−0.129, +0.114]` | 3/8 | **Null — no adaptive secretion gain over cost-matched ghost** |
| `evolve − calm_world` `meanSecrete` | −0.040 | `[−0.329, +0.217]` | — | Null — storm shear did not elevate evolved secretion |
| `evolve − ghost_reef` `finalPop` | −7.88 | `[−24.38, +5.75]` | — | Null |
| `evolve − ghost_reef` `predationBites` | −161.6 | `[−919.0, +729.4]` | — | Null |
| `static_reef − ghost_reef` `predationBites` | −1,059.5 | `[−10,000.0, +5,235.5]` | — | Wide variance across seeds; not statistically distinguished on total bites |

## 2. Scientific Verdict — Clean Informative Negative on Self-Built Shelters Under Erosion

Round 13 demonstrates a clear contrast between pre-existing physical habitat (`static_reef`) and costly self-built engineering (`evolve`) under these grid, erosion, and upkeep parameters:

1. **Physical aperture occlusion and thresholded storm holdfasts operate in `static_reef`.** With `204` conserved mass units pre-allocated into non-eroding bed mounds, `static_reef` blocks **`514.8`** predator attacks per run (range `330–853` across `8/8` seeds), supports **`0.50%`** active pore tucking, and triggers **`34.0%`** storm-holdfast anchoring (`29.9–36.9%` on `8/8` seeds; implemented as thresholded 82% horizontal velocity damping whenever estimated storm drag stays within `F_hold`). Because `static_reef` disables secretion, its higher endpoint `meanSecrete = 1.683` reflects neutral upward drift from the founder value `1` on `[0, 5]`.
2. **Self-built mounds (`evolve`) show no adaptive secretion advantage over `ghost_reef`.** Although `evolve` organisms deposit a mean of `1,693` matter units over 30 days, deposits are distributed across `312` discrete 256u seabed cells while continuous abiotic erosion (`1 + (mass >> 3) + (storm ? 8 : 0)` per tick) steadily dissolves small mounds. Endpoint ensemble-mean total burrow mass is only `40.6` units across the seabed, and individual mounds rarely reach the `mass >= 8` physical activation threshold:
   - On seeds `1303` and `1304`, zero tucking, zero anchoring, and zero blocked attacks occurred, leaving `evolve` dynamically identical to `ghost_reef`.
   - On seed `1302`, tiny tucking (`0.0006%`) occurred with zero blocked attacks and zero storm anchoring; because tucking affects dynamics only when an oversized predator attacks, `evolve` and `ghost_reef` again finished with identical physical endpoints.
   - On the remaining 5 seeds (`1301, 1305, 1306, 1307, 1308`), occasional mounds crossed `mass >= 8` (`1–14` blocked attacks, `0.0–4.6%` storm anchoring), causing dynamical divergence from `ghost_reef`, yet these rare shelter events did not overcome immediate per-builder mass (`s`) and energy (`3s`) costs.
   - Consequently, selection suppresses `secrete` relative to neutral `static_reef` (`1.187` in `evolve` and `1.200` in `ghost_reef` vs `1.683` in `static_reef`), with **no detected adaptive difference between `evolve` and `ghost_reef`** (`Δ = −0.014 [−0.129, +0.114]`).

### Qualifications & Methodological Notes (Per Independent Audit)
- **Mechanism attribution:** Because `static_reef` disables both erosion and secretion costs simultaneously, this 4-arm comparison establishes an informative negative for self-built shelters under the tested erosion/grid/cost regime, rather than strictly isolating a construction Allee effect from erosion rate, grid cell width, or maintenance cost (which would require erodible pre-seeded reefs and parameter sweeps).
- **Free-riding remains possible:** Anonymous admission with rival capacity (`floor(mass / 8)`) bounds concurrent occupancy rather than eliminating post-construction free-riding by eligible non-builders.
- **Holdfast mechanics:** Anchoring is implemented as a thresholded 82% horizontal velocity damping rule when estimated storm drag is below `F_hold`, not a force-clamped spring reaction.

## 3. Visual Inspection & Browser Evidence

Live capture of `/burrow/?seed=1301&skip=29160` (`docs/ecology/rounds/13/evidence/seed1301-day32.png` and `docs/ecology/evidence/r13-burrow.png`): patchy sunlit shafts, benthic and pelagic bodies, and sparse low calcified mounds scattered along the seabed — matching the low endpoint burrow mass measured in the 32-run confirmation.
