# Round 25 (`holobiont`) — Held-Out Confirmation Results (Arc A Synthesis)

**Verdict: Clean informative negative on Arc A 2×2 super-additive synergy — all 32 runs survived with `0` observed matter errors (`livingMatterShare ~ 98.8%–99.2%`), yielding a slightly negative interaction contrast on living matter share (`−0.43% [−0.80%, −0.05%]`, `1/8` wins) and null contrasts on `E/host`, `packBias`, and `ecmSecrete`. Benthic–pelagic coexistence occurred in `4/8` `evolve` tanks vs `2/8` (`no_symbiosis`, `no_engineering`) and `3/8` (`solitary_only`).**

---

## 1. Held-Out 2×2 Factorial Summary (`seeds 2501..2508`, 30 days = `28,800` ticks, 32 runs)

All 32 runs completed with `0` observed matter errors (`check()` every 2,400 ticks and at termination), matching identical per-seed initial `TOTAL_MATTER` and founder genotypes across all 4 arms.

| Mode | Survived | Coexist (`ben≥200 & pel≥200`) | Final Pop | Max Gen | Living Share | Benthic / Pelagic Mass | `packBias` | `ecmSecrete` | `carriedFrac` | `E/host` (late) | `E` / `N` Exch. | Vert. Acq.* | Standing ECM |
|---|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---|---:|---:|
| **`evolve`** (`Sym+Eng`) | **8/8** | 4/8 | 457.6 | 41.3 | 98.76% | 236.1 / 3,061.8 | 2.253 | 1.403 | 6.95% | 17.39 | 9,935 / 399.9 | 106.4 | 2.38 |
| **`no_symbiosis`** (`Eng`) | **8/8** | 2/8 | 416.5 | 44.8 | 98.90% | 181.0 / 3,239.8 | 1.711 | 1.672 | 0.00% | 0.00 | 0 / 0 | 0.0 | 2.50 |
| **`no_engineering`** (`Sym`) | **8/8** | 2/8 | 424.9 | 40.0 | 99.21% | 166.5 / 3,244.8 | 2.170 | 1.481 | 7.34% | 20.68 | 13,591 / 456.1 | 116.6 | 1.25 |
| **`solitary_only`** (`Neither`) | **8/8** | 3/8 | 432.8 | 45.5 | 98.91% | 143.6 / 3,240.0 | 2.190 | 1.731 | 0.00% | 0.00 | 0 / 0 | 0.0 | 1.00 |

*\*`verticalAcq` sums both host-division resident packaging and in-host resident daughter retention.*

---

## 2. Pre-Registered Paired Contrasts (Seed-Paired 2,000-Resample Bootstrap 95% CI)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Outcome |
|---|---:|---|---:|---|
| **P1 (2×2 interaction):** `(evolve − no_eng) − (no_sym − solitary)` on `livingShare` | `-0.43%` | `[-0.80%, -0.05%]` | `1/8` | Negative (slightly sub-additive) |
| **P1b:** `livingShare` (`evolve − solitary_only`) | `-0.15%` | `[-0.71%, +0.48%]` | `3/8` | Null (CI spans 0) |
| **P3:** `E/host` late (`evolve − no_engineering`) | `-3.29` | `[-10.92, +3.62]` | `5/8` | Null (CI spans 0) |
| **P4:** `packBias` (`evolve − solitary_only`) | `+0.063` | `[-0.605, +0.616]` | `5/8` | Null (CI spans 0) |
| **P4:** `ecmSecrete` (`evolve − solitary_only`) | `-0.328` | `[-0.723, +0.164]` | `2/8` | Null (CI spans 0) |

---

## 3. Arc A Synthesis Diagnosis & Audit Qualifications (Rounds 21–25)
Combining asymmetric-mass endosymbiosis + vertical packaging (R22–R23) with benthic ECM mats + anonymous mounds (R21, R24) produced a stable, densely populated ecosystem (`pop 457.6`, `9,935` E and `400` N exchanged per run, `106.4` vertical acquisitions, `benthicBiomass = 236.1` vs `143.6` in `solitary_only`), yet **did not generate super-additive synergy**:
1. **Ceiling saturation & pool breakdown:** All four arms converted `~98.8%–99.2%` of total world matter into living bodies + flora, leaving almost no headroom for an aggregate living-share synergy. Note that endpoint standing ECM/mound stocks account for only `0.092` percentage points of the `-0.429` percentage-point interaction (the remaining `0.337` pp lies in other nonliving pools: snow, dissolved `N`, and sediment), so direct ECM sequestration is only a partial hypothesis.
2. **Independent component limits carried over & shading caveat:** Standing ECM remained sparse (`totalEcm = 2.38`), benthic engineering did not boost endosymbiont `E/host` (`17.39` vs `20.68` in `no_engineering`), and neither `packBias` nor `ecmSecrete` exceeded neutral `solitary_only` drift. *(Implementation qualification: Eng+ arms apply a mound co-occupant photon-weight reduction whenever multiple bodies occupy a burrow, whereas Eng− arms have zero burrow occupancy, so photon shading differed slightly during co-occupancy.)*

---

## 4. Artifacts & Visual Check
- Day-30 visual capture: [`docs/ecology/rounds/25/evidence/seed2501-day32.png`](evidence/seed2501-day32.png) & [`docs/ecology/evidence/r25-holobiont.png`](../../evidence/r25-holobiont.png) (live frame past `skip=28800`: HUD `livN 99.0%`, `E-flux 3,663`; exact tick-28,800 JSON for seed 2501 has `livingMatterShare = 98.76%`, `energyExchanged = 3,659`).
- Raw 32-run JSON: [`docs/ecology/rounds/25/evidence/results.json`](evidence/results.json).
