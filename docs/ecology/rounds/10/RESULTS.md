# Round 10 Results — `pelagic` (Open-Ended Integrated Ecology)

## 1. Unified Integration & Conservation Verification

- **Architecture (`apps/lab/src/pelagic/`, `/pelagic/`):** Synthesizes the evidence-backed mechanisms from Rounds 1–9 into one 100% zero-oracle, exact-integer-matter aquarium: embodied body-axis stroke propulsion & implicit anisotropic quadratic drag (R2), conserved 3D `N_cell[546]` + finite column-conserved photons + living predation (R3), 2–9 capsule articulated trees with `ax`/`lat` compartmentalization (R4), conserved variable-clutch `prop`/`inv` reproduction (R5), zero-oracle mouth-contact feeding + 14-weight local sensing + 3D wakes + donor-debited exudate coupling (R6/R7), conserved calcified `reefMass` + dynamic seeding flora with `BASAL_REFUGE = 10` (R8), and optional stolon adhesion + snapshot energy sharing (R9).
- **Conservation & integrity checks:** `ΣN_cell + ΣbedSediment + ΣreefMass + ΣseedMotes + Σsites + Σsnow + Σbodies + Σguts === TOTAL_MATTER` passed with **`0` errors** across periodic (`every 2,400 ticks`) and endpoint checks in all 18 sixty-day runs plus endpoint checks in all 6 common-garden competitions; independent every-step checks in audit passed for 6,000 ticks per mode (`4/4` tests passing in `apps/lab/test/pelagic.test.ts`, including shadow-perturbation invariance and exact per-body determinism).
- **Live browser verification:** `/pelagic/?seed=701&skip=57960` ran 60+ full tank days interactively in Chrome (`383` living, `113` active coarse component types, `109` calcified reef units, lush dynamic ribbon gardens, visible exudate rings, storm upwelling turbidity veil, zero console errors). Evidence archived in `docs/ecology/rounds/10/evidence/seed701-day67.png`, `docs/ecology/evidence/r10-pelagic.png`, and `seed701-day60.mp4`.

## 2. Held-Out 60-Day Confirmation Results (`6` Unseen Seeds `701..706`, `57,600` Ticks)

| Condition | Survived | Final Pop | Dynamic Sites (`+born`) | Reef Mass | Stolon Links | Predation Bites | TP Spread (90–10%) | Live Coarse Types (`D_late`) | Shadow Coarse Types (`D_late`) | Persistent Novel Types (Live / Shadow) | `A_ex` (Days 40–60) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** (episodic storms) | **6/6** | 297.7 | 27.0 (+5.0) | 97.0 | 7.8 | **68,032** | **1.38** | 99.7 | 145.7 | **122.0** / 112.5 | +689.0 |
| **`steady_forcing`** (composite steady regime) | **6/6** | 289.7 | 26.5 (+4.5) | 90.8 | 9.7 | **82,835** | **1.57** | 91.1 | 140.2 | 111.8 / 113.8 | +483.7 |
| **`stasis`** (frozen at Day 15) | **6/6** | 412.0 | 27.0 (+5.0) | 18.5 | 7.5 | **6,342** | **0.028** | 13.3 | 14.1 | **0.0** / 0.0 | +1,424.4* |

*Forcing-design note:* `steady_forcing` matches the time-averaged coefficients for sediment-release probability (`4.0`), nutrient upwelling weight (`10.0`), and water attenuation (`9.0`), but storms also resuspend settled snow and reduce sinking without a steady counterpart; `evolve` vs `steady_forcing` therefore compares composite forcing regimes rather than pure temporal variability at fully matched forcing.

### Paired Contrasts (95% Paired Bootstrap CIs) & Day-60 vs Day-15 Common-Garden Assay

| Endpoint | Point Estimate | 95% Bootstrap CI | Interpretation |
|---|---:|---|---|
| **Day-60 vs Day-15 common-garden win share** (`evolve`, mutation off, 5 days) | **98.6%** (6/6 seeds: 94.3%–100.0%) | **[96.7%, 100.0%]** | **Strong positive:** Day-60 cohort advantage in this standardized competition |
| Post-Day-15 persistent novel coarse types (`evolve − stasis`) | **+122.0** | **[+98.7, +141.3]** | Clean instrument check: `stasis` produces `0` post-Day-15 novel coarse component types |
| Excess persistent novel coarse types (`evolve live − shadow`) | **+9.5** | **[-13.2, +31.3]** | **Informative negative / unresolved:** persistent novel turnover did not distinguishably exceed the realized-pedigree shadow |
| Excess Bedau–Packard activity `A_ex` Days 40–60 (`evolve`) | **+689.0** | **[-125.6, +1,442.6]** | **Unresolved:** positive point estimate on 4/6 seeds, CI crosses zero |
| Storm forcing effect on `A_ex` (`evolve − steady_forcing`) | **+205.3** | **[-1,112.1, +1,563.0]** | **Unresolved:** both retained multi-trophic activity; equivalence was not tested |

*Common-garden assay caveats:* Standardizes equal founder count (`28` vs `28`), initial mass (`8`), energy (`95`), empty guts, reset trophic state, and disabled mutation in one fresh-tank baseline-upwelling environment (essentially no storm exposure). Sampling follows body-array order into fixed alternating slots without reciprocal slot swaps, and the sampled Day-15 individuals represent the Day-15 cohort rather than guaranteed direct ancestors of the Day-60 cohort.

## 3. Honest Scientific Verdict

1. **Strong positive on unified zero-oracle ecosystem persistence & Day-60 cohort advantage:** All 18 sixty-day runs survived with zero matter errors at periodic and endpoint checks, dynamic flora + calcified reefs + stolon pairs + articulated multi-trophic webs coexisted smoothly, and continued post-Day-15 mutation maintained substantially higher final trophic-position spread (`1.38` vs `0.028` in `stasis`) and cumulative predation (`68,032` vs `6,342` bites). In head-to-head standardized mutation-off competition, the Day-60 cohort outperformed the Day-15 cohort **98.6% to 1.4%** across **6/6** unseen seeds.
2. **No claim of unbounded open-endedness beyond the realized-pedigree neutral shadow:** Live coarse component diversity (`99.7`) remained lower than shadow diversity (`145.7`) — consistent with selective filtering, though the mechanism was not isolated — and neither `A_ex` (`+689 [-126, +1,443]`) nor persistent novel excess (`+9.5 [-13.2, +31.3]`) distinguishably exceeded the realized-pedigree shadow. Both `evolve` and `steady_forcing` retained multi-trophic activity (`tpSpread` `1.38` vs `1.57`); equivalence was not tested.
3. **Diagnostic warning on raw `A_new` (`*` in table):** In `stasis`, `A_new` reached `11,046` (`A_ex = +1,424`) despite `0` post-Day-15 novel coarse component types because the `~13.3` surviving frozen coarse component types kept accumulating census abundance through the fixed `[θ, 2θ]` cumulative-activity window. Open-endedness assays must pair cumulative-activity metrics with explicit **novel-component** and **standardized competition** criteria rather than relying on raw `A_new` alone.
