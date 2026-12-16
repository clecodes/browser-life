# Round 29 (`pelagobenthic`) — Held-Out Confirmation Results

**Verdict: Clean informative negative on positive larval dispersal-shift specialization (`32/32` survived, `0` observed matter errors, exact `349,257,636`-photon parity across all 4 arms) — while three elevated sunlit mesas separated by dark benthic trenches drove `790.3` inter-mesa crossings and `3,174.8` paid irreversible metamorphoses per run (`meanMetaDist = 15.98`, `meanBiomass = 2,064.2` vs `1,911.0` `no_metamorphosis`, `6/8` wins, `Δ = +153.1 [-6.0, +302.5]`), `dispShift` (`larval − adult` buoyancy-vacuole + fin allocation) did not increase above `continuous_reef` (`-0.959` vs `+0.367`, `Δ = -1.327 [-3.059, +0.259]`, `2/8` wins) or `free_remodel` (`+0.438`, `2/8` wins), and the archived recolonization-latency metric is disqualified as a larval resettlement test (see audit disclosure below).**

---

## 1. Held-Out Ensemble Summary (`seeds 2901..2908`, 30 days = `28,800` ticks, 32 runs)

All 32 runs completed with `0` observed matter errors (`check()` every 2,400 ticks and at termination), identical per-seed initial `TOTAL_MATTER`, and exact **zero-discrepancy incident photon parity (`349,257,636` incident photons)** across all 4 arms.

*Pre-run protocol disclosures & post-audit provenance (Sol 6.1 audit):*
1. **Recolonization metric eligibility mismatch (P1):** In the archived `results.json` runs, `runSingleMesaStorm()` killed only benthic bodies within `bedY + 64`, whereas `preStormAdultMass` and `updateStormRecoveries()` summed `stage === "adult"` across *all heights*. On seed `2901`'s first storm, `208/213` adult mass remained alive above `bedY + 64`, immediately satisfying `>= 50%` recovery at `0` ticks (whereas newly settling larvae require `>= 6` remodeling ticks). Consequently, archived `meanRecolonizationTicks` (`0.00` vs `0.45`) measures surviving pelagic/midwater adults rather than larval resettlement and is **disqualified as evidence of faster recolonization**. Post-audit, `apps/lab/src/pelagobenthic/model.ts` was patched so both storm baseline and recovery count strictly benthic adults (`y <= bedY + 64`).
2. **Pre-run parameter differences vs `PLAN.md`:** Actual sunlit mesa spans are `[0, 1536)`, `[2560, 4096)`, and `[5120, 6656)` (still 3 disconnected flood-fill components in `evolve`/`no_metamorphosis`/`free_remodel` and 1 in `continuous_reef`), and `divMass` mutation/validation allowed `8..64` (vs `10..64` in `PLAN.md`); all 4 arms shared these parameters identically.
3. **Collision scope:** `resolveMesaCollision()` prevents tunneling under the simulation's 62u speed cap; it is not a general arbitrary-displacement segment-box intersection test.

| Mode | Survived | Final Pop | Max Gen | Mean Biomass | `metaDist` | `dispShift` (`vac+fin`, `L−A`) | `larvaMass` | `cueThr` | Max Adult Mass | Meta Completed | Trench Crossings | Storm Victims | Recol. Ticks* | Absorbed Photons |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** | **8/8** | 404.8 | 20.5 | 2,064.2 | 15.98 | -0.959 | 3.23 | 2.32 | 34.6 | 3,174.8 | 790.3 | 119.3 | 0.00* | 86.02M |
| **`no_metamorphosis`** | **8/8** | 378.0 | 20.9 | 1,911.0 | 0.00 | 0.000 | 2.86 | 1.80 | 35.6 | 4,061.3† | 1,228.6 | 557.9 | 0.45* | 69.91M |
| **`continuous_reef`** | **8/8** | 438.3 | 22.1 | 2,160.1 | 15.06 | +0.367 | 3.34 | 1.68 | 34.9 | 3,519.5 | 0.0 | 278.5 | 0.00* | 92.27M |
| **`free_remodel`** | **8/8** | 484.9 | 25.3 | 2,090.1 | 17.06 | +0.438 | 3.25 | 1.20 | 34.4 | 4,384.0 | 753.1 | 151.0 | 0.00* | 85.73M |

*\*Archived pre-patch metric confounded by surviving midwater adults above `bedY + 64`; not valid as larval resettlement latency.*  
*†In `no_metamorphosis`, settlement/adult-state transitions still run with identical larval and adult tissue genomes (`metaDist === 0`, zero remodeling fee).*

---

## 2. Pre-Registered Paired Contrasts (Seed-Paired 2,000-Resample Bootstrap 95% CI)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Outcome |
|---|---:|---|---:|---|
| **P1:** `dispShift` (`evolve − continuous_reef`) | `-1.327` | `[-3.059, +0.259]` | `2/8` | Null / opposite trend (CI spans 0) |
| **P1:** `dispShift` (`evolve − free_remodel`) | `-1.397` | `[-2.703, +0.018]` | `2/8` | Borderline negative (`free_remodel > evolve`) |
| **P1:** `metaDist` (`evolve − continuous_reef`) | `+0.920` | `[-0.102, +1.891]` | `6/8` | Borderline positive trend (CI narrowly spans 0) |
| **P1:** `metaDist` (`evolve − free_remodel`) | `-1.073` | `[-2.660, +0.542]` | `2/8` | Null (paid remodeling slightly constrains divergence) |
| **P2:** `meanRecolonizationTicks`* (`evolve − no_metamorphosis`) | `-0.447` | `[-0.895, -0.138]` | `0/8` | **Disqualified** (midwater adult survival artifact) |
| **P2:** `meanBiomass` (`evolve − no_metamorphosis`) | `+153.15` | `[-6.03, +302.52]` | `6/8` | Borderline positive trend (CI narrowly spans 0) |
| **P2:** `meanBiomass` (`evolve − continuous_reef`) | `-95.94` | `[-273.42, +57.69]` | `5/8` | Null (CI spans 0) |

---

## 3. Mechanistic Diagnosis
1. **Why paid metamorphosis persisted at `metaDist = 15.98` without positive `dispShift`:** `evolve` sustained `metaDist = 15.98` (above `continuous_reef` `15.06` on `6/8` seeds) and absorbed `+23%` more photons than `no_metamorphosis` (`86.0M` vs `69.9M`) with `4.7×` fewer storm victims (`119.3` vs `557.9`) and `+153` higher mean biomass (`6/8` seeds). However, larval-to-adult remodeling did *not* take the form of positive larval `(vac + fin)` minus adult `(vac + fin)` (`dispShift = -0.959` in `evolve` vs `+0.367` in `continuous_reef`). A plausible hypothesis is that dark trenches were narrow enough for larvae to cross frequently (`790` crossings/run in `evolve`, `1,229` in `no_metamorphosis`) without specialized dispersal morphology, though logged crossings do not separate passive current advection from active swimming.

---

## 4. Artifacts & Visual Check
- Day-30 visual capture: [`docs/ecology/rounds/29/evidence/seed2901-day32.png`](evidence/seed2901-day32.png) & [`docs/ecology/evidence/r29-pelagobenthic.png`](../../evidence/r29-pelagobenthic.png) (live frame past `skip=28800`; exact tick-28,800 JSON for seed 2901 has `pop 346`, `bio 1,751`, `metaD 15.73`, `xTr 788`, `meta 2,171`).
- Raw 32-run JSON: [`docs/ecology/rounds/29/evidence/results.json`](evidence/results.json).
