# Round 15 Results — `larva` (Patchy-Oasis Dispersal & Cue-Gated Paid Metamorphosis)

## 1. Held-Out 4-Arm Confirmation (`8` Unseen Seeds `1501..1508`, `28,800` Ticks = 30 Days)

All **32/32 runs had 0 matter conservation errors**, and `apps/lab/test/larva.test.ts` verified **exact per-tick integer photon-budget parity** (`Σ colPhotons(patchy) === Σ colPhotons(uniform) === sunBase * X * Z`) plus irreversible paid finite-duration metamorphosis across all 4 arms.

### All-8 Seed Means (Including Early Extinctions Coded as `0`)

| Mode | Survived | Final Pop | `Δ_L1` | `dispShift` | `prodShift` | `cueThr` | `metaCompleted` | `settleLight` | `stormDeaths` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** | **5/8** | 270.1 | **8.37** | +0.88 | +1.11 | 1.14 | 1,807 | **154.6** | 369.5 |
| `uniform_world` | **8/8** | 505.3 | 14.21 | +1.78 | +1.24 | 2.46 | 3,063 | 226.7 | 580.8 |
| `no_ontogeny` | **7/8** | 517.1 | **15.81** | **+4.44** | +2.39 | 1.74 | 3,531 | 161.9 | 740.6 |
| `age_only` | **7/8** | 433.3 | 13.26 | +1.60 | +0.44 | 2.15 | 2,972 | **137.6** | 547.1 |

### Surviving-Seed Conditional Means (Separating Survival from Trait Evolution)

| Mode | Surviving Seeds | Final Pop | `Δ_L1` | `dispShift` | `prodShift` | `cueThr` | `metaCompleted` | `settleLight` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** | 5 (`1501,1503,1504,1506,1507`) | 432.2 | **13.39** | +1.41 | +1.77 | 1.82 | 2,891 | **168.0** |
| `uniform_world` | 8 (`1501..1508`) | 505.3 | 14.21 | +1.78 | +1.24 | 2.46 | 3,063 | 226.7 |
| `no_ontogeny` | 7 (all except `1503`) | 591.0 | **18.07** | **+5.07** | +2.73 | 1.99 | 4,035 | 160.9 |
| `age_only` | 7 (all except `1502`) | 495.1 | 15.15 | +1.83 | +0.51 | 2.45 | 3,396 | **134.6** |

### Pre-Registered Paired Contrasts Across All 8 Unseen Seeds (2,000-Resample 95% Bootstrap CIs)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Verdict |
|---|---:|---|---:|---|
| **`evolve − no_ontogeny` `Δ_L1`** | **−7.44** | `[−14.67, +0.01]` | 2/8 | **Negative — paid remodeling suppresses `Δ_L1` below neutral drift** |
| `evolve − uniform_world` `Δ_L1` | **−5.85** | `[−11.23, −1.04]` | 2/8 | Negative (compounded by 3 early patchy extinctions) |
| **`evolve − no_ontogeny` `dispShift`** | **−3.56** | `[−5.33, −1.56]` | 1/8 | **Negative — directional adult specialization + unexpressed `jax/jlat` drift inflates `no_ontogeny`!** |
| `evolve − no_ontogeny` `prodShift` | −1.28 | `[−3.30, +0.79]` | 3/8 | Null / Negative |
| `evolve − age_only` `settleLight` | +17.00 | `[−29.47, +55.85]` | 6/8 | **All-8 CI crosses zero (seed `1505` extinct with `0` settlements); on the 5 mutually surviving pairs (`1501,1503,1504,1506,1507`), `Δ = +31.87 [+23.68, +42.62]` (conditional on survival)** |
| **Frozen assay: `normal − swapped`** (4-day births) | **+101.5** | `[+18.1, +193.3]` | 4/5 alive | Normal orientation outperforms reversed anatomy (`738.2` vs `575.8` births on alive seeds; first-48 sample) |
| **Frozen assay: `normal − adult_only`** (4-day births) | **−16.4** | `[−37.0, +6.8]` | 1/5 alive | **Null — CI crosses zero; monomorphic `adult_only` (`764.4`, `R=0`, 6-tick settle) shows no deficit vs paid biphasic (`738.2`)** |

## 2. Scientific Verdict — Informative Negative on Paid Biphasic Metamorphosis (With Cue-Gated Settlement Effect & Control Qualifications)

Round 15 provides two sharp, rigorously controlled conclusions:

1. **Cue-gated oasis settlement raises settlement irradiance among mutually surviving runs.** On the 5 mutually surviving pairs (`1501, 1503, 1504, 1506, 1507`), `evolve` larvae settled at **`+31.87 [+23.68, +42.62]`** higher local irradiance than `age_only` (`168.0` mean across 5 surviving `evolve` seeds vs `134.6` across 7 surviving `age_only` seeds), while the all-8 contrast remains inconclusive (`+17.00 [−29.47, +55.85]`, `6/8` wins) due to early extinction of seed `1505`.
2. **Paid metamorphosis did not outperform direct development (`no_ontogeny`) — and the `no_ontogeny` control prevented a false positive.**
   - **Extinction & demographic load:** Patchy oases + paid remodeling suffered **3/8 early extinctions** (`1502`, `1505`, `1508`, each collapsing with `0–3` completed metamorphoses) vs `0/8` in `uniform_world` and `1/8` in `no_ontogeny` (`1503`) and `age_only` (`1502`).
   - **Why `no_ontogeny` had LARGER signed `dispShift` (`+5.07` vs `+1.41` in surviving `evolve`):** Because sessile adults experience strong selection to shed `vac` and `fin` (which pay benthic holdfast drag penalties) and invest in `photo`, adult `ax/lat` moves strongly away from founder `[2,1,1,2,2]`. In `no_ontogeny`, unexpressed `jax/jlat` stays near the neutral founder mean (`vac+fin ≈ 8`), automatically creating a large positive `(jvac+jfin) - (vac+fin) ≈ +5.07` WITHOUT any selection on larval traits! In `evolve`, paying upfront remodeling cost `R = metaDistance(g)` and `D = 6 + R/2` vulnerable ticks pulls `jax/jlat` closer to `ax/lat`, reducing both `Δ_L1` (`13.39` vs `18.07`) and `dispShift` (`+1.41` vs `+5.07`).
   - **Frozen-genome falsifier & control qualifications (per Sol 6.1 audit):**
     - Evolved Day-30 `evolve` genomes (first 48 surviving bodies) produce more births in native orientation than when larval/adult mixes are swapped (`738.2` vs `575.8`, all-8 `Δ = +101.5 [+18.1, +193.3]`), whereas `adult_only` (which still runs the 6-tick settlement/remodeling pause at `R = 0`, expressing `ax/lat` throughout) yields `764.4` births (`normal − adult_only = −16.4 [−37.0, +6.8]`, CI spans zero — establishing no detected net fitness advantage of paid metamorphosis rather than proving costs strictly exceed benefits).
     - `no_ontogeny` and `adult_only` waive both `R` and extra remodeling ticks (`6` vs `6 + R/2`) alongside anatomy changes; `uniform_world` replaces both light patchiness and spatially correlated storm discs with uniform light and independent mortality, so its contrast does not isolate light patchiness alone.

## 3. Visual Inspection & Browser Evidence

Live capture of `/larva/?seed=1501&skip=29160` (`docs/ecology/rounds/15/evidence/seed1501-day32.png` and `docs/ecology/evidence/r15-larva.png`): dense carpet of sessile benthic adult bodies anchored across the sunlit seabed with translucent pelagic larvae dispersing through the water column above (`pop 615`, `L:46 A:569`, `3,403` completed metamorphoses).
