# Round 28 (`giant`) — Held-Out Confirmation Results

**Verdict: Major breakthrough positive result on multi-scale gape-structured predation and colonial gape refuge (`32/32` survived, `0` matter errors) — widening the physical mass range to `1..128` with true whole-engulfment vs 1-unit nipping and 3D attack-plane projected width drove `8/8` somatic gigantism above `mass_capped` (`divMass = 29.0` vs `22.4`), `7/8` stronger predator–prey mass asymmetry (`log2(m_pred/m_prey) = +1.165` vs `+0.966` `gape_free`), and doubled late colonial occupancy (`col2Frac = 33.1%` vs `16.9%` in `gape_free`, `7/8` wins; `col3Frac = 15.1%` vs `5.6%`; `stickProb = 3.98` vs `2.40`, `6/8` wins) — while `stickProb` vs neutral `solitary_only` drift (`3.32`) remained positive-trending with CI spanning zero (`Δ = +0.67 [-0.68, +1.91]`, `5/8`).**

---

## 1. Held-Out Ensemble Summary (`seeds 2801..2808`, 30 days = `28,800` ticks, 32 runs)

All 32 runs completed with `0` observed matter errors (`check()` every 2,400 ticks and at termination), matching identical per-seed initial `TOTAL_MATTER` and founder genotypes across all 4 arms. *Pre-run protocol disclosure (Sol 6.1 audit):* `experiment.ts` used uniform `divMass ∈ 6..24` founders (vs `PLAN.md`'s uniform `4..24` wording) and `model.ts` retained a `0.10` minimum nip-efficiency floor for oversized targets; both were fixed prior to running the held-out seeds `2801..2808` and were identical across all 4 arms.

*Post-audit provenance disclosure (Sol 6.1 audit):* The archived `results.json` was generated prior to two post-audit code fixes in `apps/lab/src/giant/model.ts`: (a) passing `newborns` into `rebuildLiveComponents(extraLive)` so a later death within the division loop cannot prune a newborn's new stolon link, and (b) replacing the 8-angle projected-width loop with exact analytical pairwise 2D disk diameter `max_{i,j}(dist2D(p_i, p_j) + r_i + r_j)` for exact rigid 3D rotation invariance (`< 1e-10`). Both fixes are now covered by regression tests (`3/3` tests passing).

| Mode | Survived | Final Pop | Max Gen | `divMass` | Mean / p90 / Max Mass | `stickProb` | `col2Frac` (late) | `col3Frac` (late) | Engulfments | Nips (`oversized`) | Engulf Share | `log2(m_p / m_prey)` |
|---|---:|---:|---:|---:|---|---:|---:|---:|---:|---|---:|---:|
| **`evolve`** | **8/8** | 157.8 | 26.0 | 29.02 | 18.6 / 27.3 / 62.6 | 3.984 | **33.14%** | **15.09%** | 1,654.6 | 15,115 (5,474) | 9.93% | **+1.165** |
| **`gape_free`** | **8/8** | 152.0 | 32.4 | 29.15 | 19.0 / 27.8 / 100.9 | 2.404 | 16.87% | 5.59% | 2,600.5 | 16,669 (5,912) | 13.33% | +0.966 |
| **`solitary_only`** | **8/8** | 140.3 | 28.4 | 31.43 | 20.7 / 29.3 / 108.3 | 3.315 | 0.00% | 0.00% | 2,354.3 | 16,716 (4,958) | 12.48% | +0.968 |
| **`mass_capped`** | **8/8** | 204.9 | 25.4 | 22.38 | 14.1 / 19.9 / 24.0 | 3.664 | 34.20% | 16.03% | 1,832.6 | 18,635 (6,455) | 9.06% | +1.195 |

---

## 2. Pre-Registered Paired Contrasts (Seed-Paired 2,000-Resample Bootstrap 95% CI)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Outcome |
|---|---:|---|---:|---|
| **P1:** `meanEngulfLogRatio` (`evolve − gape_free`) | `+0.199` | `[+0.060, +0.344]` | **7/8** | **Positive** (gape-structured predation) |
| **P1:** `engulfShare` (`evolve − gape_free`) | `-3.40%` | `[-6.86%, -0.72%]` | 3/8 | **Negative** (gape blocks oversized engulfs) |
| **P2:** `divMass` (`evolve − mass_capped`) | `+6.64` | `[+4.16, +9.85]` | **8/8** | **Positive** (somatic gigantism above 24) |
| **P2:** `divMass` (`evolve − gape_free`) | `-0.13` | `[-3.71, +4.60]` | 2/8 | Null (gut capacity & nipping already favor size) |
| **P2:** `stickProb` (`evolve − gape_free`) | `+1.579` | `[+0.404, +2.777]` | **6/8** | **Positive** (colonial adhesion rescued by gape refuge) |
| **P2:** `col2FracLate` (`evolve − gape_free`) | `+16.27%` | `[+8.53%, +24.02%]` | **7/8** | **Positive** (2× late colonial occupancy; 2.7× `col3Frac`) |
| **P2:** `stickProb` (`evolve − solitary_only`) | `+0.669` | `[-0.683, +1.913]` | 5/8 | Positive trend, CI spans 0 vs neutral drift |

---

## 3. Mechanistic Interpretation (Why Round 28 Cracked Round 14's Barrier)
1. **True whole-engulfment vs nipping + geometric nip attenuation create a real predation stake:** In Round 14 (`gape`), every attack was only a 1-unit bite with continuous probability attenuation. Here, an exposed singleton whose projected width satisfies `wProj <= gPred` can be swallowed **whole** in one event (`1,655` engulfs in `evolve`, `2,601` in `gape_free`, `2,354` in `solitary_only`), whereas a connected 2–3-zooid colony expands its 3D attack-plane projected width above `gPred`, blocking whole-engulfment AND reducing 1-unit nip probability via `min(1, max(0.10, gPred / wProj))`.
2. **Causal isolation via `gape_free`:** Removing geometric gape mechanics collectively (`gape_free`, which disables both engulfment exclusion and nip attenuation while keeping identical gut capacity, handling time, jaw costs, toughness, and drag) cut `col2FracLate` in half (`33.14% -> 16.87%`, `7/8`), cut `col3FracLate` nearly threefold (`15.09% -> 5.59%`), dropped `stickProb` from `3.984` to `2.404` (`6/8`), and increased engulfment mortality by `+57%` (`1,655 -> 2,601`). The `evolve` vs `gape_free` contrast therefore isolates geometric gape mechanics as a whole (engulfment exclusion + nip attenuation together) rather than engulfment discontinuity alone.
3. **Important qualification vs `solitary_only` & `mass_capped`:** First, while `stickProb` in `evolve` (`3.984`) exceeded neutral `solitary_only` drift (`3.315`) on `5/8` seeds, the paired CI spanned zero (`[-0.683, +1.913]`), so selection is definitively established *relative to `gape_free`* (cost-matched adhesion without gape refuge) rather than unambiguously above unexpressed drift. Second, `mass_capped` ALSO achieved high `col2FracLate` (`34.2%`, `col3Frac = 16.0%`), showing that **true whole-engulfment vs nipping** drove colonial gape refuge even below `mass = 24`, while lifting the cap to `128` unlocked `8/8` somatic gigantism (`divMass = 29.0`, observed giants up to `mass 83` in `evolve` and `128` in `gape_free`/`solitary_only`).

---

## 4. Artifacts & Visual Check
- Day-30 visual capture: [`docs/ecology/rounds/28/evidence/seed2801-day32.png`](evidence/seed2801-day32.png) & [`docs/ecology/evidence/r28-giant.png`](../../evidence/r28-giant.png) (`pop 161`, `divM 27.6`, `engulf 1,634`, `nips 14,210`; exact tick-28,800 JSON for seed 2801 has `pop 161`, `divM 27.6`, `engulf 1,633`, `nips 14,204`).
- Raw 32-run JSON: [`docs/ecology/rounds/28/evidence/results.json`](evidence/results.json).
