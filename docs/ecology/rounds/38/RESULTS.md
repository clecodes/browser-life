# Round 38 (`paleo`) — Held-Out 300-Day Confirmation Results

**Verdict (post-audit qualified): Informative negative on impact-triggered mass-extinction radiation (`24/24` 300-day runs survived `~245` generations with `0` observed consumer matter errors across periodic checks and full every-tick audit replay on seed `3801`), paired with a clear descriptive result on 300-day mutational guild maintenance (`6/6` pairs higher Day-300 occupied guilds vs `stasis_extinction`: `22.0` vs `5.2`; exploratory census guild-occurrence proxy `4.50` vs `0.67`, `Δ = +3.83 [+1.83, +6.17]`, `5/6`).** Crucially, the **manipulation check confirmed that the 10-day 90%-dimming solar pulse (`Days 120–130`) did NOT cause a `< 50%` mass-extinction bottleneck**: independent per-tick replays over Days 120–135 measured true minimum biomass ratios of **`69.5%, 77.9%, 70.9%, 77.2%, 75.7%, 65.3%`** (mean **`72.8%`**, recovering to **`98.1%`** by the Day-130 endpoint; `0/6` fell below `50%`). Archived P3 (`-0.303` live vs shadow disparity rebound) is **withdrawn** from selection inference because archived live and shadow disparity used non-homologous traits (patched post-audit; see §1 & [`IMPL-REVIEW.md`](IMPL-REVIEW.md)).

---

## 1. Held-Out 300-Day Ensemble Summary (`seeds 3801..3806`, `288,000` ticks, 24 runs)

All 24 runs survived (`24/24`, zero consumer population floors or extinction-triggered rescues; note inherited plant sites retain `BASAL_REFUGE = 12` in `accelerator/model.ts:1686`) with `0` observed matter errors across 15-day periodic checks, daily Days 120–130 checks, and termination (plus every-tick 300-day verification on seed `3801` and Days 0–135 on all other pulse seeds by Sol 6.1). Both disturbance arms share an exact `9,000` per-mille-day deficit (`3,584,578,530` photons in pulse arms vs `3,585,021,960` in `gradual_cooling`, `+0.0124%` difference from 7-day sky phase & integer flooring).

*Audit disclosures & pre-patch provenance (see [`IMPL-REVIEW.md`](IMPL-REVIEW.md)):*
1. **Archived P3 non-homologous traits (patched post-audit):** Archived `computeRarefiedDisparity` used live `[log2(mass), jaw, toxinLoad, detoxLoad, rxRate]` vs shadow `[log2(shDivM), shRxPath, popcount(shToxKey), popcount(shDetKey), shRxRate]`. Archived P3 (`-0.303`) is reported for numerical reproducibility only and **withdrawn** from causal selection interpretation; `paleo/model.ts` was patched post-audit to align 4 of 5 traits (`rxPath, popcount(toxKey), popcount(detKey), rxRate`).
2. **Sparse 64-tick lineage updates (patched post-audit):** Archived runs updated `lineageOfId` every 64 ticks (which could drop tags to `-1` if a parent died within 64 ticks of birthing; reproduced once in seed `3801` without altering its final lineage count or `BC_300`). Patched post-audit to update every tick.
3. **Exploratory guild-occurrence proxy:** `novelGuildsPostImpact` counts guilds with `≥2` bodies in `≥2` (not necessarily consecutive) post-impact census snapshots absent from pre-impact snapshots — an exploratory guild-occurrence proxy rather than `PLAN.md:17`'s consecutive interaction-motif endpoint.
4. **Stored field timing deviations:** In `evidence/results.json`, `bio135` stores the Day-130 endpoint biomass (`98.1%`, not the Days 120–135 minimum `72.8%`!), and `disp250` stores the Day-255 census (125-day post-pulse lag vs 120-day in `gradual_cooling`).

| Mode | Survived | Final Pop | Max Gen | Total Photons | Day-130 Endpoint Ratio (True D120–135 Nadir) | Lineages (`D115 → D135 → D300`) | Bray–Curtis `BC_300` | Live / Archived-Shadow Disparity Rebound\* | Exploratory Post-Impact Novel Guilds\* | Day-300 Occupied Guilds |
|---|---:|---:|---:|---:|---|---:|---:|---|---:|---:|
| **`evolve_extinction`** | **6/6** | 155.2 | 246.0 | `3,584,578,530` | `98.1%` (**`72.8%`** nadir) | `231.7 → 14.8 → 1.7` | `0.990` | `0.722 / 1.025`\* | **`4.50`** | **`22.0`** (`6/6` > stasis) |
| **`no_extinction`** | **6/6** | 150.7 | 243.8 | `3,698,288,802` | `101.1%` | `231.7 → 16.2 → 1.8` | `0.990` | `0.579 / 0.973`\* | `4.17` | `18.8` |
| **`stasis_extinction`** | **6/6** | 204.7 | 237.8 | `3,584,578,530` | `93.7%` | `220.7 → 24.8 → 4.3` | `0.976` | `0.537 / 1.029`\* | `0.67` | `5.2` |
| **`gradual_cooling`** | **6/6** | 164.8 | 250.5 | `3,585,021,960` | `98.6%` | `192.7 → 9.8 → 1.5` | `0.990` | `0.940 / 0.883`\* | `4.33` | `20.5` |

---

## 2. Seed-Paired Contrasts (2,000-Resample Bootstrap 95% CI)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Audit-Qualified Outcome |
|---|---:|---|---:|---|
| **P1:** Disparity rebound `D300/D115` (`evolve_ext − stasis_ext`) | `+0.185` | `[-0.295, +0.583]` | `4/6` | **Null** (CI spans 0) |
| **P1 (proxy):** Exploratory post-impact novel guilds (`evolve_ext − stasis_ext`)\* | **`+3.83`** | **`[+1.83, +6.17]`** | **5/6** | **Positive on guild-occurrence proxy** (matched by `no_extinction` `4.17`; Day-300 occupied guilds `22.0` vs `5.2`, **`6/6` pairs**) |
| **P2:** Bray–Curtis turnover `BC_300` (`evolve_ext − no_extinction`) | `-0.0002` | `[-0.0023, +0.0018]` | `4/6` | **Null** (coalescence saturates near `0.99` in both!) |
| **P3:** Live minus archived-shadow disparity rebound (`evolve_ext`)\* | `-0.303` | `[-0.510, -0.105]` | `1/6` | **Withdrawn** (non-homologous live vs shadow traits in archived runs!) |
| **P4:** Bray–Curtis turnover `BC_300` (`evolve_ext − gradual_cooling`) | `-0.0005` | `[-0.0045, +0.0039]` | `3/6` | **Null** |
| **P4:** Stored lag disparity contrast (`ev_255 − gradual_300`)\* | `+0.076` | `[-0.639, +0.539]` | `5/6` | **Null** (125d vs 120d lag deviation disclosed) |

---

## 3. Scope of Conclusions & Hypotheses
1. **Failed deep-bottleneck manipulation check (`72.8%` mean nadir, `0/6 < 50%`):** The 10-day 90%-dimming solar pulse dipped biomass to `65.3%–77.9%` of Day-115 baseline before recovering to `98.1%` by Day 130—too mild to test post-extinction ecological release. One plausible working hypothesis (requiring targeted ablation to verify) is that standing plant biomass (`BASAL_REFUGE = 12`), sinking detritus, and `C3` catalytic reserves buffered consumers across the 10-day dimming window.
2. **Sustained 300-day mutational guild maintenance (`6/6` pairs):** Across ~245 generations, freezing mutation at Day 100 (`stasis_extinction`) collapsed Day-300 occupied guilds fourfold (`5.2` vs `22.0` in `evolve_extinction`, `6/6` pairs higher; `18.8` in `no_extinction`, `20.5` in `gradual_cooling`), confirming that ongoing mutation continuously replenishes guild diversity over multi-hundred-generation horizons.

---

## 4. Artifacts & Visual Check
- Day-30 visual capture: [`docs/ecology/rounds/38/evidence/seed3801-day32.png`](evidence/seed3801-day32.png) & [`docs/ecology/evidence/r38-paleo.png`](../../evidence/r38-paleo.png).
- Raw 24-run JSON: [`docs/ecology/rounds/38/evidence/results.json`](evidence/results.json).
- Independent audit record: [`docs/ecology/rounds/38/IMPL-REVIEW.md`](IMPL-REVIEW.md).
