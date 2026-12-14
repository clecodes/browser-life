# Round 40 (`gaia`) — Grand Finale 300-Day Benchmark Results

**Verdict (post-audit revision): Conditional-on-survival E1 dominance (`15/15` wins across surviving `gaia_evolve` seeds `4001..4005` vs `gaia_stasis`, `80.8%–87.4%`), `0` periodic global matter errors across `5,184,000` simulated ticks, and exact `10,910,159,676`-photon `BigInt` parity across all 18 runs — while FULL-ENSEMBLE E1 gates FAIL under strict extinction-as-loss scoring (`seed 4006` went extinct before Day 300; all 6 strict-loss E1 CIs span `50%`) and archived E2/fork/shadow comparisons carry material pre-patch implementation caveats discovered by Codex Sol 6.1 audit (all code defects patched post-audit; see §1 & [`IMPL-REVIEW.md`](IMPL-REVIEW.md)).**

---

## 1. Hard Integrity Tripwires & Pre-Patch Audit Disclosures (`seeds 4001..4006`, `18 × 288,000` ticks)

| Tripwire | Archived Run Result & Audit Qualification |
|---|---|
| **Global integer matter conservation** | **`0` errors across all 18 runs** at 30-day periodic + final `check()` (plus `8,640` additional per-tick Sol 6.1 audit checks); periodic rather than every-tick across all 18 runs |
| **Exact `BigInt` 300-day cumulative incident photons** | **`10,910,159,676` photons** — independently verified identical across all 18 runs & both schedules |
| **300-Day Survival (zero rescue floors)** | **`17/18`** (`5/6` `gaia_evolve` — **`seed 4006` extinct**, `seed 4003` bottlenecked at `pop=2`; `6/6` `gaia_stasis`; `6/6` `constant_single_basin`) |
| **Identical-cohort self-play symmetry** | **`0.500000`** on `5/5` surviving seeds (seed `4006` was empty-cohort fallback) |
| **Day-30 fork integrity (pre-patch caveat)** | Archived `exportForkState()` omitted `field` water/temp buffers and called `refreshWater()`, resetting Day-30 temperature history in `gaia_stasis` (patched post-audit & verified by uninterrupted-vs-same-mode-fork replay test in `gaia.test.ts`); archived `physicalStateHash` was partial-state (expanded post-audit) |
| **Shadow initialization (pre-patch caveat)** | Archived `writeBodyFromGenome` had 4 abbreviated shadow property names (`shToxKey` etc.), initializing 4 of 7 shadow columns to `0` at tick 0 (patched post-audit & verified all 7 fields equal live initially and perturb under `shadowSalt`) |
| **Bootstrap resampling (pre-patch caveat)** | Archived `experiment.ts` LCG LSB alternated even/odd indices; **exact `6^6 = 46,656` empirical bootstrap CIs** are reported below (and `experiment.ts` patched to exact enumeration) |
| **Other archived E2/E3 disclosures** | (a) Archived modularity null capped weights at `60` while dividing by original `total2M` (patched post-audit to per-graph `g2M`); (b) archived fork omitted pre-Day-30 `seenMotifs` baseline & event sequence capped at first `40,000` events (fork baseline patched post-audit); (c) E1 arenas export Basin 0 resource snapshots into a homogeneous constant-photon tank without equalizing initial cohort biomass; (d) `constant_single_basin` concentrated 3× matter/photons into 1× basin volume (departing from `PLAN.md:14` matched volume); (e) `lineageTurnover60d` measures founder-set attrition (including extinction), not lineage creation |

---

## 2. 300-Day Ensemble Summary (`seeds 4001..4006`, `288,000` ticks = 300 days, 18 runs)

| Mode | Survived | Final Pop | Max Gen | Mean Mass | `toxin / detox / rxRate` | Migrations | Archived Post-Fork Novel Motifs\* (Real / Shadow) | Archived Prefix Rarefied\* (`M=200`) | Archived `Q` (Unmatched-Norm Excess)\* | Archived 5-Epoch `S_shift_excess`\* (Load / Common=4) | 60-Day Founder Attrition |
|---|---:|---:|---:|---:|---|---:|---|---|---|---:|---:|
| **`gaia_evolve`** | `5/6` | 93.3 | 85.3 | 17.0 | `5.34 / 4.07 / 1.56` | 2,655 | `4,305 / 7,021` | `160.8 / 160.7` | `0.301` (`+0.081`) | `+0.1127 / +0.0105` | `0.177` |
| **`gaia_stasis`**\* | **6/6** | 198.8 | 139.0 | 12.3 | `3.65 / 2.37 / 1.69` | 6,250 | `1,436 / 11,466` | `90.7 / 151.8` | `0.359` (`+0.313`) | `-0.0517 / +0.0002` | `0.066` |
| **`constant_single_basin`**\* | **6/6** | 153.3 | **187.3** | 22.0 | `6.86 / 6.73 / 2.02` | 0 | `6,163 / 9,033` | `165.8 / 151.2` | `0.276` (`+0.099`) | `+0.0612 / +0.0309` | `0.042` |

---

## 3. E1-Direct Separate 6-Cell `(Opponent × Resource Snapshot)` Tournament Results (`4,800` Ticks)

All CIs below use **exact `6^6 = 46,656` empirical bootstrap enumeration** (replacing the archived LCG-stratified draw). Under **strict extinction-as-loss (`seed 4006 = 0.00`)**, **all 6 full-ensemble E1 gates FAIL** because their 95% CIs span `50%`; conditional on the 5 surviving seeds (`4001..4005`), `gaia_evolve` won **`15/15` (`100%`)** against `gaia_stasis` (`80.8%–87.4%`) and **`13/15`** against Day-30 ancestors (`82.3%–85.9%`).

| Opponent × Basin-0 Resource Snapshot | Strict Extinction-as-Loss Mean & Exact `6^6` 95% CI (`4006=0.00`) | Archived Draw-Fallback Mean & Exact `6^6` 95% CI (`4006=0.50`) | Surviving-5 Mean (`4001..4005`) | Seed Wins (`>50%`) | Full-Ensemble Gate (Strict Loss) |
|---|---:|---:|---:|---:|:---:|
| **`D300 evolve` vs `D300 stasis` — `Env-Evolve`** | `67.3%` **`[38.1%, 90.4%]`** | `75.7%` `[60.6%, 90.4%]` | **`80.8%`** | `5/6` (`5/5` surv.) | **FAIL** (CI spans 50%) |
| **`D300 evolve` vs `D300 stasis` — `Env-Stasis`** | `72.9%` **`[42.2%, 93.4%]`** | `81.2%` `[66.6%, 93.4%]` | **`87.4%`** | `5/6` (`5/5` surv.) | **FAIL** (CI spans 50%) |
| **`D300 evolve` vs `D300 stasis` — `Neutral` (D30)** | `71.8%` **`[41.0%, 92.8%]`** | `80.1%` `[65.7%, 92.8%]` | **`86.1%`** | `5/6` (`5/5` surv.) | **FAIL** (CI spans 50%) |
| **`D300 evolve` vs `D30 ancestral` — `Env-Evolve`** | `71.6%` *(spans 50%)* | `79.9%` `[65.0%, 92.8%]` | **`85.9%`** | `5/6` (`5/5` surv.) | **FAIL** (CI spans 50%) |
| **`D300 evolve` vs `D30 ancestral` — `Env-Stasis`** | `68.6%` *(spans 50%)* | `76.9%` `[59.5%, 93.5%]` | `82.3%` | `4/6` (`4/5` surv.) | **FAIL** (`4/6` & spans 50%) |
| **`D300 evolve` vs `D30 ancestral` — `Neutral` (D30)** | `68.6%` *(spans 50%)* | `76.9%` `[59.9%, 93.5%]` | `82.3%` | `4/6` (`4/5` surv.) | **FAIL** (`4/6` & spans 50%) |

*Per-seed shares (`evVsSt` `[EnvE, EnvS, Neut]` / `evVsAnc` `[EnvE, EnvS, Neut]`):*
`4001` (`pop 160`): `[86.8%, 90.8%, 88.0%]` / `[94.4%, 96.3%, 94.5%]`; `4002` (`pop 182`): `[76.4%, 80.2%, 74.2%]` / `[75.9%, 76.8%, 73.1%]`; `4003` (`pop 2`): `[50.6%, 71.4%, 71.8%]` / `[65.9%, 45.1%, 47.2%]`; `4004` (`pop 109`): `[98.4%, 96.9%, 100.0%]` / `[98.2%, 94.9%, 98.3%]`; `4005` (`pop 107`): `[91.7%, 97.8%, 96.5%]` / `[95.2%, 98.5%, 98.3%]`; `4006` (`pop 0` extinct): strict loss `0.0%` (archived fallback `50.0%`).

---

## 4. E2 & E3 Exact `6^6 = 46,656` Empirical Bootstrap Contrasts (Archived Inputs, Qualified per §1)

| Contrast | Mean Δ | Exact `6^6` 95% CI | Seed Wins | Audit-Qualified Reading |
|---|---:|---|---:|---|
| **E2:** Post-fork novel motifs (`evolve − stasis`)\* | `+2,868.8` | `[+1,256.3, +4,294.5]` | `5/6` | Positive direction (note `stasis` started with empty `seenMotifs` & reset water temp!) |
| **E2:** Prefix rarefied richness (`evolve` real − shadow)\* | `+0.17` | `[-14.33, +12.00]` | `4/6` | Null (samples first 40k events only) |
| **E2:** Modularity excess (`evolve`)\* | `+0.081` | `[+0.0488, +0.1143]` | `6/6` | **Invalid null norm in archived runs** (patched post-audit to per-graph `g2M`) |
| **E2:** Offline 5-epoch `S_shift_excess` (`evolve` vs `0`)\* | `+0.1127` | `[+0.0242, +0.2054]` | `5/6` | Positive load-preserving offline compatibility (pre-patch shadow init & triangular pooling caveats) |
| **E2:** Offline 5-epoch `S_shift_common_excess` (`evolve` vs `0`)\* | `+0.0105` | **`[-0.00782, +0.02658]`** | `4/6` | **Null under exact `6^6` bootstrap** (CI spans zero! Common-load `ev−st` contrast also omitted in `experiment.ts`) |
| **E2:** Offline 5-epoch `S_shift_excess` (`evolve − stasis`)\* | `+0.1644` | `[+0.0701, +0.2646]` | `5/6` | Positive direction (subject to pre-patch fork/shadow caveats) |
| **E3:** 60-day founder-set attrition (`evolve − single`)\* | `+0.136` | `[+0.0215, +0.2254]` | `5/6` | Higher founder attrition (includes extinction; jointly varies volume, density, forcing, basins) |
| **E3:** Day-300 `maxGeneration` (`evolve − single`)\* | `-102.0` | `[-129.0, -73.0]` | `0/6` | `constant_single_basin` (3× concentrated density) ran `2.2×` more generations (`187` vs `85`) |
| **E3:** Prefix rarefied richness (`evolve − single`)\* | `-5.0` | `[-16.67, +6.67]` | `2/6` | Null |

---

## 5. Honest Takeaway for the Programme Finale
Round 40 (`gaia`) proved that a unified 3-basin multi-chemistry + multi-scale gape + lock-and-key venom biosphere runs cleanly over **300 days (`288,000` ticks, `5.18M` total ticks)** with **zero conservation errors** and **exact `10,910,159,676`-photon parity**, and that **every surviving evolving seed (`5/5`, `15/15` matchups)** decisively outcompeted `gaia_stasis` (`80.8%–87.4%`) in Basin-0 resource-snapshot tournaments. Simultaneously, Codex Sol 6.1's audit exposed why full-ensemble certification requires: (1) surviving all seeds (or explicitly paying the extinction penalty, under which all 6 full-ensemble E1 CIs cross `50%`), (2) checkpointing water/temperature & E2 baselines at forks (patched post-audit), (3) matching shadow-column naming & per-graph null normalization (patched post-audit), and (4) matching spatial volume when comparing single-basin vs archipelago regimes.

---

## 6. Artifacts & Visual Check
- Day-30 visual capture: [`docs/ecology/rounds/40/evidence/seed4001-day32.png`](evidence/seed4001-day32.png) & [`docs/ecology/evidence/r40-gaia.png`](../../evidence/r40-gaia.png).
- Raw 18-run + 36-tournament JSON: [`docs/ecology/rounds/40/evidence/results.json`](evidence/results.json).
- Independent audit record: [`docs/ecology/rounds/40/IMPL-REVIEW.md`](IMPL-REVIEW.md).
