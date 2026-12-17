# Round 23 (`brood`) — Held-Out Confirmation Results

**Verdict: Clean informative negative — no detected benefit of vertical symbiont packaging (`packBias`) or natal burrow retention (`nestBias`) across all pre-registered contrasts (`32/32` survived, `0` matter errors). All 95% bootstrap CIs span zero, while natal burrow retention never activated (`natalRetentions = 0` in 8/8 seeds) because starter mounds (`mass = 10`, capacity `1`) held zero extra daughter slot until reaching `mass >= 16`.**

---

## 1. Held-Out Ensemble Summary (`seeds 2301..2308`, 30 days = `28,800` ticks, 32 runs)

All 32 runs completed with `0` observed matter errors (`check()` every 2,400 ticks and at termination), matching identical per-seed initial `TOTAL_MATTER` and founder genotypes across all 4 arms. *(Provenance note: the saved 32-run ensemble ran prior to the post-audit `bodyById.set(child.id, child)` fix for same-tick resident-before-host division; `IMPL-REVIEW.md` documents the fix and regression test.)*

| Mode | Survived | Final Pop | Max Gen | `packBias` | `nestBias` | `dockAff` | `exportE` | `carriedFrac` | `E/host` (late) | `E` / `N` Exch. | Vert. Acq.* | Natal Ret. | Occ. Mound Ticks | `moundsGe8` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** | **8/8** | 362.9 | 43.8 | 1.821 | 2.172 | 2.353 | 1.780 | 4.25% | 15.46 | 5,833 / 146.6 | 68.0 | 0.0 | 71.9 | 0.000 |
| **`horizontal_only`** | **8/8** | 404.6 | 41.3 | 2.085 | 2.201 | 2.362 | 1.781 | 5.46% | 18.91 | 8,780 / 244.9 | 0.0 | 0.0 | 95.1 | 0.125 |
| **`exchange_off`** | **8/8** | 395.3 | 44.4 | 2.075 | 1.815 | 2.203 | 1.600 | 3.64% | 0.00 | 0 / 0 | 66.8 | 0.0 | 83.1 | 0.000 |
| **`solitary_only`** | **8/8** | 382.6 | 44.0 | 2.132 | 1.993 | 2.289 | 1.954 | 0.00% | 0.00 | 0 / 0 | 0.0 | 0.0 | 0.0 | 0.000 |

*\*`verticalAcquisitions` sums BOTH host-division resident packaging AND resident-division daughters retained inside their parent's host; the saved ensemble records do not split those two sub-counts.*

---

## 2. Pre-Registered Paired Contrasts (Seed-Paired 2,000-Resample Bootstrap 95% CI)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Outcome |
|---|---:|---|---:|---|
| **F1:** `packBias` (`evolve − solitary_only`) | `-0.311` | `[-0.904, +0.254]` | `3/8` | No detected difference (CI spans 0) |
| **F1:** `nestBias` (`evolve − solitary_only`) | `+0.180` | `[-0.383, +0.831]` | `3/8` | No detected difference (CI spans 0) |
| **F2:** `packBias` (`evolve − exchange_off`) | `-0.255` | `[-0.535, +0.147]` | `1/8` | No detected difference (CI spans 0) |
| **F3:** `exportE` (`evolve − horizontal_only`) | `-0.001` | `[-0.410, +0.453]` | `4/8` | No detected difference (CI spans 0) |
| **F3:** `E/host` late (`evolve − horizontal_only`) | `-3.45` | `[-9.33, +2.09]` | `3/8` | No detected difference (CI spans 0) |
| **F4:** `occupiedMoundTicks` (`evolve − horizontal_only`) | `-23.25` | `[-74.38, +7.00]` | `1/8` | No detected difference (CI spans 0) |
| **F4 (preregistered):** `moundsGe8` (`evolve − horizontal_only`) | `-0.125` | `[-0.375, 0.000]` | `0/8` | No detected difference (CI spans 0) |
| Exploratory: `recipFracLate` (`evolve − horizontal_only`) | `-0.10%` | `[-0.34%, +0.12%]` | `4/8` | No detected difference (CI spans 0) |

---

## 3. Mechanistic Diagnosis & Audit Qualifications
1. **No detected vertical-packaging advantage:** Vertical acquisition events averaged `68.0`/run in `evolve` (`66.8` in `exchange_off`, `0` in `horizontal_only`, combining host-division packaging and in-host resident division), yet `horizontal_only` maintained comparable late carried occupancy (`5.46%` vs `4.25%`) and `E`/`N` flux (`8,780` vs `5,833`), while `packBias` (`1.821` vs `2.075` `exchange_off` and `2.132` `solitary_only`) showed no detected upward selection under the division-time packaging energy debit (`packCost = 2 * eligiblePackCount`).
2. **Natal burrow retention never activated (`natalRetentions = 0` in 8/8 seeds):** Starter mounds initialize at `mass = 10` (slot capacity `1 + floor(10/16) = 1`), so an occupying parent leaves zero free daughter slot until mound mass reaches `16`. Because builders did not accrete mounds to `>= 16` (`moundsGe8 = 0.0` in `evolve`, `0.125` in `horizontal_only`; `occupiedMoundTicks = 71.9` vs `95.1`), the ensemble did not activate natal burrow retention; null `nestBias` contrasts therefore reflect lack of activation rather than proof against natal retention under higher-capacity shelters.

---

## 4. Artifacts & Visual Check
- Day-30 visual capture: [`docs/ecology/rounds/23/evidence/seed2301-day32.png`](evidence/seed2301-day32.png) & [`docs/ecology/evidence/r23-brood.png`](../../evidence/r23-brood.png) (rendered live a few ticks past `skip=28800`: HUD `pop 453`, `gen 58`, `116` vert, `9,199` E-flux; exact tick-28,800 JSON record has `pop 452`).
- Raw 32-run JSON: [`docs/ecology/rounds/23/evidence/results.json`](evidence/results.json).
