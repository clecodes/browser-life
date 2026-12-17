# Round 20 Results — `biosphere` (Unified 60-Day Open-Ended Biosphere)

**Verdict: Pre-registered numerical gate `E1` passed (`6/6` seeds in both reconstructed Day-15 and Day-60 environments, exceeding within-mode `stasis` Day-60-vs-Day-15 gains on `6/6` seeds) alongside all validity checks (`0` observed matter errors, exact cumulative integer photon parity, `0` false-positive `stasis` novelty); pre-registered open-ended novelty gate `E2` cleanly failed (`real < shadow` on `6/6` seeds).**

Across **18 60-day confirmation runs** (`6` unseen seeds `2001..2006` × `3` modes, `57,600` ticks each) plus **24 slot-balanced within-mode Day-60-vs-Day-15 tournament pairs (`48` 5-day competitions)**, **18/18 runs survived** with **0 observed matter conservation errors** (checked every `2,400` ticks and at termination) and **exact cumulative integer incident photon parity (`696,963,852` photons)** across every `evolve`, `steady_forcing`, and `stasis` run.

---

## 1. Held-Out 60-Day Ensemble Summary (`n = 6` Unseen Seeds `2001..2006`)

| Metric (Day 60 / Days 15–60 Window) | `evolve` | `steady_forcing` | `stasis` (frozen Day 15) |
|---|---:|---:|---:|
| Survival (`n=6`) | **6/6** | **6/6** | **6/6** |
| Observed matter conservation errors | **0** | **0** | **0** |
| Exact cumulative incident photons (`t = 1..57,600`) | **`696,963,852`** | **`696,963,852`** | **`696,963,852`** |
| Final population (`MAX_POP = 400`) | `399.0` | `396.5` | `400.0` |
| Final tethered partner pairs | `21.2` | `17.3` | `24.3` |
| Max pedigree depth (`maxGeneration`) | **`43.8`** | `19.0` | `43.7` |
| Mean `leg` actuator allocation (`fin+jet+leg = 6`) | **`3.460`** | `1.403` | `3.109` |
| Mean `toxinLoad` (`0..7`) | `3.073` | `2.450` | `1.637` |
| Mean `dockAff` (`0..7`) | `2.122` | `1.954` | `1.872` |
| Mean chemotaxis weight (`wChemo`) | `-0.147` | `+0.146` | `+0.090` |
| Post-Day-15 persistent novel live bins (`realPersistNovel`) | **`23.3`** | `11.2` | **`0.0`** |
| Post-Day-15 persistent novel shadow bins (`shadowPersistNovel`) | `38.8` | `10.3` | **`0.0`** |
| **Novelty excess (`real − shadow`, E2)** | **`-15.5`** | `+0.83` | **`0.0`** |
| **Late novel activity excess (`A_ex`, Days 40–60, E2)** | **`-7,644.5`** | `-5,627.8` | **`0.0`** |
| **Within-mode tournament: Day-60 share in reconstructed Day-15 env (E1)** | **`86.9%`** | `—` *(not run)* | `78.0%` |
| **Within-mode tournament: Day-60 share in reconstructed Day-60 env (E1)** | **`88.5%`** | `—` *(not run)* | `79.2%` |

*(Note: `tourneyInDay15Env` and `tourneyInDay60Env` were only executed for `evolve` and `stasis` per the pre-registered E1 factorial design; `0.5` placeholders in `results.json` for `steady_forcing` indicate unrun tournaments, not empirical 50% ties.)*

---

## 2. Pre-Registered Decision Gates (`95%` Paired Bootstrap CIs, `2,000` Resamples)

| Pre-Registered Gate / Contrast | Mean | 95% Bootstrap CI | Seed Wins | Gate Verdict |
|---|---:|---|---:|---|
| **Validity 1:** Exact integer matter & photon parity | `0` observed errors / `696,963,852` exact | — | 18/18 | **PASS** |
| **Validity 2:** `stasis` post-Day-15 novel excess & `A_ex` | **`0.0` / `0.0`** | **`[0, 0]` / `[0, 0]`** | 6/6 zero | **PASS** (fixes R10 `A_new` artifact) |
| **E1a:** `evolve` Day-60 share − `50%` in **reconstructed Day-15 env** | **`+36.9%`** (`86.9%`) | **`[+33.8%, +40.3%]`** | **6/6** | **PASS** |
| **E1b:** `evolve` Day-60 share − `50%` in **reconstructed Day-60 env** | **`+38.5%`** (`88.5%`) | **`[+34.7%, +41.4%]`** | **6/6** | **PASS** |
| **E1c:** `evolve − stasis` within-mode gain in **reconstructed Day-15 env** | **`+8.90%`** | **`[+6.75%, +11.64%]`** | **6/6** | **PASS** |
| **E1d:** `evolve − stasis` within-mode gain in **reconstructed Day-60 env** | **`+9.28%`** | **`[+4.91%, +12.85%]`** | **6/6** | **PASS** |
| **E2a:** `evolve` persistent novel bins (`real − shadow`) | **`-15.5`** | **`[-23.2, -8.0]`** | **0/6** | **FAIL (informative negative)** |
| **E2b:** `evolve` late novel activity `A_ex` (`real − shadow`) | **`-7,644.5`** | **`[-12,948.7, -2,871.8]`** | **1/6** | **FAIL (informative negative)** |
| **E3a:** `evolve − steady_forcing` persistent novel excess | **`-16.33`** | **`[-22.00, -10.50]`** | 0/6 | **Reported effect** |
| **E3b:** `evolve − steady_forcing` `A_ex` | `-2,016.7` | `[-8,303.3, +4,722.0]` | 2/6 | **Reported effect** (CI spans zero) |

---

## 3. Scientific Interpretation & Audit Qualifications

1. **Within-mode Day-60 vs Day-15 tournaments support an adaptive advantage associated with continued post-Day-15 mutation (`E1` passed `6/6`).**
   - In both reconstructed Day-15 and Day-60 environments, `stasis` (mutation frozen at Day 15) still achieved **`78.0%`** and **`79.2%`** (`6/6` seeds) from 45 days of sorting standing Day-15 variation.
   - Continuing mutation in `evolve` raised within-mode Day-60 vs Day-15 share to **`86.9%`** in reconstructed Day-15 environments (`+8.90% [+6.75%, +11.64%]` above `stasis`, `6/6` seeds) and **`88.5%`** in reconstructed Day-60 environments (`+9.28% [+4.91%, +12.85%]` above `stasis`, `6/6` seeds).
   - **Audit qualifications:** Tournaments always paired Day-60 against Day-15 *within each mode* rather than directly competing Day-60 `evolve` against Day-60 `stasis`, and Day-60 reconstructed environments differed between modes; thus environmental mediation and frequency-dependent effects are not fully excluded. In addition, slot-swapped tournament halves used distinct seeds (`+71000` vs `+72000`, balancing slot assignment without identical stochastic realizations), cohort sampling used strided body-array indices (`floor(i*N/32)`), and snapshot restoration rebuilt fresh water/heat buffers (reconstructed environments rather than full thermal snapshots).
2. **Realized-pedigree novelty fell strictly below neutral shadow diffusion (`E2` clean negative).**
   - `evolve` generated `23.3` post-Day-15 persistent novel coarse bins (`12–31`) versus `38.8` (`32–43`) for the isolated neutral shadow attached to the realized pedigree (`excess = -15.5 [-23.2, -8.0]`, `0/6` positive; `A_ex = -7,644.5 [-12,948.7, -2,871.8]`).
   - **Qualification:** Lower live novelty is *consistent with the hypothesis* that natural selection constrains exploration relative to unconstrained neutral drift, but because the shadow rides a pedigree selected by real genomes, diverges before Day 15, uses its own pre-Day-15 exclusion set, and is evaluated in a finite coarse-bin space, this does not establish deleterious-drift purging or a general law about unboundedness.
3. **Matched-photon fluctuating forcing vs `steady_forcing` (`E3`):** Under exact cumulative integer photon parity (`696,963,852` photons), fluctuating forcing (`evolve`, which also varies seasonal currents and temperature alongside illumination and drifting shafts) reached **`2.3×` greater maximum pedigree depth** (`43.8` vs `19.0`), higher `leg` allocation (`3.46` vs `1.40`), more live persistent novel bins (`23.3` vs `11.2`), and more shadow novel bins (`38.8` vs `10.3`), resulting in deeper negative novelty excess (`-15.5` vs `+0.83`, `Δ = -16.33 [-22.00, -10.50]`).
4. **Co-present unified mechanisms:** By Day 60, `evolve` maintained all integrated genome subsystems as co-present traits and structures (`pop = 399`, `21.2` live partner pairs, `meanLeg = 3.46`, `meanToxinLoad = 3.07`, `meanDockAff = 2.12`), while `wChemo` varied in sign across seeds (`-0.61` to `+0.44`, mean `-0.147`).

---

## 4. Visual Evidence

![Round 20 biosphere live tank at Day 32](../../evidence/r20-biosphere.png)

In the live interactive aquarium (`/biosphere/`, [seed2001-day32.png](evidence/seed2001-day32.png)), sunlit drifting shafts illuminate articulated multi-trophic morphs carrying visible sub-cell whiskers/eyespots, fin/jet/leg actuator allocations, chemical defense auras, and glowing metabolic partner tethers over dynamic ribbon flora under exact integer matter conservation (`0` observed errors).
