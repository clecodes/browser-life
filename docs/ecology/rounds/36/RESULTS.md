# Round 36 (`nicheweb`) — Held-Out Confirmation Results

**Verdict: Strong positive result on E1-Direct cross-arena adaptive progress (`24/24` head-to-head matchups won by Day-30 `evolve` vs Day-30 `stasis`, `85.1%–86.8%` mean biomass share across all three standardized arenas, exact `0.500000` self-play symmetry on `8/8` seeds), with qualified positive E2-Web interaction-graph richness (`32/32` survived, `0` observed matter errors, exact `371,836,218` cumulative integer incident photons across all 32 runs).** Directly competing `Day-30 evolve` against `Day-30 stasis` won **`8/8`** in `Neutral` (**`86.8%`**, `Δ = +36.8 pp [+26.5, +46.1]`), **`8/8`** in reconstructed `Env-Evolve` (**`85.9%`**, `Δ = +35.9 pp [+23.7, +45.1]`), and **`8/8`** in reconstructed `Env-Stasis` (**`85.1%`**, `Δ = +35.1 pp [+23.5, +44.9]`). On the 112-guild ecological interaction graph, `evolve` exceeded `stasis` on archived rarefied richness (`135.6` vs `59.4`, `8/8`) and exceeded the combined `chem_flat` ablation on persistent richness (`86.5` vs `38.2`, `8/8`) — subject to important Codex Sol 6.1 audit qualifications on archived E2 rarefaction ordering, transformed-weight modularity null, cell-level producer-history cross-feeding proxy, `chem_flat` pre-patch initial matter/combined ablation, and predation-loop energy accounting (see §1, §3 & [`IMPL-REVIEW.md`](IMPL-REVIEW.md)).

---

## 1. Held-Out Ensemble Summary (`seeds 3601..3608`, 30 days = `28,800` ticks, 32 runs)

All 32 runs survived (`32/32`) with `0` observed matter errors, exact `371,836,218` cumulative integer incident photons across all 4 arms, exact `0.500000` identical-cohort self-play symmetry on all 8 seeds, and verified 4,800-tick bit-for-bit shadow isolation (`apps/lab/test/nicheweb.test.ts` + independent Sol 6.1 full-exposed-state audit).

*Audit provenance & scope disclosures (see [`IMPL-REVIEW.md`](IMPL-REVIEW.md)):*
1. **E1-Direct `Env-Evolve` / `Env-Stasis` arenas:** Reconstructed Day-30 resource arenas (resident bodies & guts converted conservatively to `C3`, water restarted at Day 0) rather than exact full-state Day-30 water snapshots; both competing cohorts genuinely come from Day 30 with zero slot/ID bias.
2. **Archived E2 rarefaction ordering (patched post-audit):** In archived `results.json`, `rarefiedRichness` took the first 200 slots of the 600-slot reservoir (order-biased when `nEvents <= 600`). Post-audit, `model.ts:1422` was patched to unbiased Fisher-Yates subsampling without replacement.
3. **Modularity null (`Q_null`):** Rewires a transformed-weight graph (`min(20, max(1, round(w / 4)))`) rather than preserving exact raw edge strengths; treat `Q − Q_null` as excess above a capped-weight configuration null.
4. **Cross-feeding provenance:** `lastProducerGuild` records cell-level producer history (not molecule-tracked through advection/diffusion), so E2 metrics including cross-feed edges measure a local producer-history proxy.
5. **`chem_flat` combined ablation & pre-patch matter (patched post-audit):** In archived runs, `chem_flat` started with `156` fewer matter units (`3,130` vs `3,286` on seed 3601; patched post-audit to convert initial `C1/C2` into `C0`), disabled both catalysis and venom (while retaining upkeep), and structurally removed two interaction types; contrasts vs `chem_flat` test that combined ablation rather than isolated catalysis.
6. **Predation + catalysis energy bound:** While catabolism + catalysis is closed (`7 + 7 < 16`), prey digestion (`up to 15.3` for high-gut genotypes) plus `C3` catalysis (`+7`) can return `+6.3` before operating costs, invalidating a universal arithmetic loop-safety claim.
7. **E2 windows:** Richness/modularity averaged Days `21–30` (excluding Day 20) and late novelty used remaining future windows (sometimes `< 3`).

| Mode | Survived | Final Pop | Max Gen | Exact Photons | Persistent Richness `R` (Days 21–30) | Archived Rarefied Richness\* | Modularity `Q` (Capped-Weight Null `Q_null`, Excess)\* | Novel Motifs (Real / Shadow) | Activity Excess `A_ex` |
|---|---:|---:|---:|---:|---:|---:|---|---|---:|
| **`evolve`** | **8/8** | 206.0 | 37.8 | `371,836,218` | **86.5** | **135.6** | `0.179` (`0.052`, `+0.127`) | `101.1 / 112.3` | `+759.8` |
| **`stasis`** | **8/8** | 261.9 | 39.9 | `371,836,218` | 62.9 | 59.4 | `0.221` (`0.059`, `+0.163`) | `53.4 / 69.6` | `-9,275.5` |
| **`constant_env`** | **8/8** | 221.0 | 32.3 | `371,836,218` | 89.2 | 144.2 | `0.180` (`0.050`, `+0.130`) | `111.8 / 114.3` | `+3,327.1` |
| **`chem_flat`**\* | **8/8** | 181.9 | 37.3 | `371,836,218` | 38.2 | 115.3 | `0.248` (`0.063`, `+0.185`) | `50.6 / 54.1` | `-190.4` |

---

## 2. Pre-Registered Paired Contrasts (Seed-Paired 2,000-Resample Bootstrap 95% CI)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Outcome |
|---|---:|---|---:|---|
| **E1-Direct (`Neutral` arena):** `evolve` vs `stasis` (`share − 0.50`) | **`+36.8 pp`** (`86.8%`) | **`[+26.5, +46.1]`** | **8/8** | **Decisive positive** |
| **E1-Direct (`Env-Evolve` reconstructed):** `evolve` vs `stasis` (`share − 0.50`) | **`+35.9 pp`** (`85.9%`) | **`[+23.7, +45.1]`** | **8/8** | **Decisive positive** |
| **E1-Direct (`Env-Stasis` reconstructed):** `evolve` vs `stasis` (`share − 0.50`) | **`+35.1 pp`** (`85.1%`) | **`[+23.5, +44.9]`** | **8/8** | **Decisive positive** |
| **E2-Web:** Archived rarefied richness (`evolve − stasis`)\* | `+76.1` | `[+61.1, +94.7]` | `8/8` | **Positive** *(order-biased reservoir caveat §1)* |
| **E2-Web:** Persistent richness `R` (`evolve − chem_flat`)\* | `+48.3` | `[+39.1, +57.2]` | `8/8` | **Positive vs combined ablation** *(pre-patch matter caveat §1)* |
| **E2-Web:** Archived rarefied richness (`evolve − chem_flat`)\* | `+20.3` | `[+2.25, +39.9]` | `5/8` | **Positive vs combined ablation** *(caveats §1)* |
| **E2-Web:** Persistent richness `R` (`evolve − stasis`) | `+23.7` | `[-5.36, +52.9]` | `6/8` | Positive trend, CI spans 0 |
| **E2-Web:** Modularity excess `Q − Q_null` (`evolve` vs `0`)\* | `+0.127` | `[+0.118, +0.135]` | `8/8` | **Positive vs capped-weight null** *(§1)* |
| **E2-Web:** Modularity `Q` (`evolve − chem_flat`) | `-0.069` | `[-0.100, -0.040]` | `0/8` | **Negative** (sparser `chem_flat` graph has higher raw `Q`) |
| **E2-Web:** Novel motif excess `real − shadow` (`evolve` vs `0`) | `-11.1` | `[-24.6, +3.50]` | `2/8` | **Negative/null** (live novel motifs remained below neutral shadow) |

---

## 3. Scope of Conclusions
1. **Arena-robust head-to-head E1-Direct progress (`24/24` wins):** Across every seed (`3601..3608`) and all three standardized arenas (`Neutral`, reconstructed `Env-Evolve`, reconstructed `Env-Stasis`), Day-30 `evolve` cohorts decisively outcompeted Day-30 `stasis` cohorts (`85.1%–86.8%` mean share, per-seed `54.4%–100.0%`), with zero self-play bias (`sym = 0.500000` on `8/8` seeds).
2. **Qualified E2-Web findings & remaining open questions:** While `evolve` built denser multi-guild interaction graphs than `stasis` and the combined `chem_flat` ablation, (a) raw live novel motifs stayed below unconstrained neutral shadow drift (`101.1` vs `112.3`), (b) sparser graphs had higher raw `Q`, (c) `constant_env` matched/exceeded `evolve` on richness over 30 days, and (d) archived E2 metrics carried the reservoir-order, capped-weight null, and cell-history proxy caveats documented above.

---

## 4. Artifacts & Visual Check
- Day-30 visual capture: [`docs/ecology/rounds/36/evidence/seed3601-day32.png`](evidence/seed3601-day32.png) & [`docs/ecology/evidence/r36-nicheweb.png`](../../evidence/r36-nicheweb.png).
- Raw 32-run JSON: [`docs/ecology/rounds/36/evidence/results.json`](evidence/results.json).
- Independent audit record: [`docs/ecology/rounds/36/IMPL-REVIEW.md`](IMPL-REVIEW.md).
