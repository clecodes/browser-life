# Round 27 (`cilia`) — Held-Out Confirmation Results

**Verdict: Clean informative negative on cooperative colonial selection — aligned pumping produced `3.4×` more conserved nutrient draws and `3.3×` more displaced motes than `unaligned_cancel` (`32/32` survived, `0` matter errors), yet `cilia` showed only a borderline non-significant increase over `suction_off` (`Δ = +0.195 [-0.005, +0.395]`, `6/8`), `stickProb` was selected *down* relative to neutral `solitary_only` drift (`1.867` vs `2.749`, `Δ = -0.882 [-1.193, -0.561]`, `0/8` wins), and neither `stickProb` nor `col2Frac` exceeded `suction_off` or `unaligned_cancel`.**

---

## 1. Held-Out Ensemble Summary (`seeds 2701..2708`, 30 days = `28,800` ticks, 32 runs)

All 32 runs completed with `0` observed matter errors (`check()` every 2,400 ticks and at termination), matching identical per-seed initial `TOTAL_MATTER` and founder genotypes across all 4 arms. *(Pre-run implementation amendments vs `PLAN.md`: nutrient draw denominator `512` instead of `1024`, clonal founder `stickProb = 0`, `maxChain ∈ 3..10`; all 4 arms share these parameters identically.)*

| Mode | Survived | Final Pop | Max Gen | `cilia` | `stickProb` | `col2Frac` (days 20–30) | `col3Frac` (days 20–30) | N Drawn | Motes Displaced | Active Suction Cell-Ticks | Full-Run Suction Captures (`col / solo`) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** | **8/8** | 333.0 | 27.9 | 0.828 | 1.867 | 10.46% | 1.48% | 389.1 | 4,615 | 144,437 | 27.0 / 239.4 |
| **`suction_off`** | **8/8** | 357.0 | 27.6 | 0.633 | 1.928 | 11.29% | 1.65% | 0.0 | 0 | 0 | 0.0 / 0.0 |
| **`solitary_only`** | **8/8** | 343.1 | 28.3 | 0.734 | 2.749 | 0.00% | 0.00% | 265.5 | 3,757 | 106,319 | 0.0 / 196.5 |
| **`unaligned_cancel`** | **8/8** | 352.8 | 28.0 | 0.739 | 2.012 | 11.34% | 1.67% | 115.8 | 1,399 | 56,272 | 16.5 / 127.4 |

---

## 2. Pre-Registered Paired Contrasts (Seed-Paired 2,000-Resample Bootstrap 95% CI)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Outcome |
|---|---:|---|---:|---|
| **P1:** `cilia` (`evolve − suction_off`) | `+0.195` | `[-0.005, +0.395]` | `6/8` | Borderline null (CI narrowly spans 0) |
| **P1:** `cilia` (`evolve − unaligned_cancel`) | `+0.089` | `[-0.082, +0.309]` | `5/8` | Null (CI spans 0) |
| **P2:** `stickProb` (`evolve − suction_off`) | `-0.061` | `[-0.456, +0.358]` | `4/8` | Null (CI spans 0) |
| **P2:** `stickProb` (`evolve − unaligned_cancel`) | `-0.145` | `[-0.621, +0.323]` | `3/8` | Null (CI spans 0) |
| **P2 (preregistered):** `stickProb` (`evolve − solitary_only`) | `-0.882` | `[-1.193, -0.561]` | `0/8` | Negative (`evolve < solitary_only` neutral drift) |
| **P2:** `col2Frac` (`evolve − suction_off`) | `-0.83%` | `[-4.70%, +3.31%]` | `3/8` | Null (CI spans 0) |
| **P2:** `col2Frac` (`evolve − unaligned_cancel`) | `-0.88%` | `[-5.33%, +3.72%]` | `4/8` | Null (CI spans 0) |
| **P2 (preregistered):** `col2Frac` (`evolve − solitary_only`) | `+10.46%` | `[+7.94%, +13.29%]` | `8/8` | Structural (`solitary_only = 0%` by construction) |
| **P3:** `finalPop` (`evolve − solitary_only`) | `-10.13` | `[-35.75, +13.13]` | `4/8` | Null (CI spans 0) |

---

## 3. Mechanistic Diagnosis & Audit Qualifications
1. **Transport vs random-direction control:** `evolve` generated `3.4×` more conserved nutrient draws (`389.1` vs `115.8`) and `3.3×` more displaced motes (`4,615` vs `1,399`) than `unaligned_cancel` at identical paid energy and drag rules. Note that `unaligned_cancel` randomizes beat direction every tick (altering temporal persistence and mouth alignment as well as inter-body cancellation), so aggregate flux differences reflect directional coherence broadly rather than cancellation alone.
2. **Why cooperative pumping did not favor colonies:** First, `solitary_only` already generated `68%` of `evolve`'s nutrient draws (`265.5` vs `389.1`) and `81%` of its mote displacements (`3,757` vs `4,615`) — both because a single `cilia ∈ {6, 7}` body (`96..112 > T = 80`) can exceed the dead-zone alone and because dense solitaries share `512u` voxels without paying `LINK_ENERGY_COST = 4` or spring-tether impulses. Second, `stickProb` evolved significantly below the neutral `solitary_only` drift baseline (`1.867` vs `2.749`, `0/8` wins) and matched `suction_off` (`1.928`), while `cilia` declined from the founder mean (`~1.5`) across all four arms under continuous `0.018 * cilia` beat cost and `0.02 * cilia` organ drag. *(Note: full-run suction capture totals `27.0` colonial vs `239.4` solitary are reported descriptively only, as matching-window per-capita body-tick denominators were not logged separately from the days 20–30 `col2Frac` window.)*

---

## 4. Artifacts & Visual Check
- Day-30 visual capture: [`docs/ecology/rounds/27/evidence/seed2701-day32.png`](evidence/seed2701-day32.png) & [`docs/ecology/evidence/r27-cilia.png`](../../evidence/r27-cilia.png) (live frame past `skip=28800`; exact tick-28,800 JSON for seed 2701 has `pop 315`, `cilia 0.78`, `N-draw 58`).
- Raw 32-run JSON: [`docs/ecology/rounds/27/evidence/results.json`](evidence/results.json).
