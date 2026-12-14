# Round 39 (`archipelago`) — Held-Out Confirmation Results

**Verdict: Positive on spatial phenotypic differentiation (`P_ST`) and `β`-diversity under the connected vs panmictic treatment (`8/8` wins on both, `32/32` survived, `0` periodic integrity errors across `2,400`-tick checkpoints, exact `1,047,772,908` cumulative integer incident photons across all 32 runs), with no detected local-adaptation (`LA`) advantage in the archived assay — subject to important Codex Sol 6.1 audit qualifications on the archived transplant assay and protocol departures from `PLAN.md` (see §1, §3 & [`IMPL-REVIEW.md`](IMPL-REVIEW.md)).** Conserved geometric aperture-ring migration (`2,185` arrivals/run, `604` established migrants/run, `603` conserved nutrient transfers) maintained **`9.0×` higher between-basin phenotypic divergence `P_ST`** (`0.0641` vs `0.0072` in `well_mixed_panmictic`, `Δ = +0.0570 [+0.0436, +0.0732]`, **`8/8` wins**) and **`8/8` higher regional `β`-diversity** (`1.626` vs `1.354`, `Δ = +0.272 [+0.213, +0.325]`; `γ = 45.7` vs `36.0`). Meanwhile `uniform_archipelago` achieved similar `P_ST` (`0.0767`, `Δ = -0.0126 [-0.0385, +0.0203]`, `1/8`) and `β` (`1.646`), and all `LA` contrasts spanned zero.

---

## 1. Held-Out Ensemble Summary (`seeds 3901..3908`, 30 days = `28,800` ticks, 32 runs)

All 32 runs survived (`32/32`) with `0` errors detected at `2,400`-tick periodic `check()` checkpoints and termination (checking global 3-basin conservation, unique body IDs, nonnegative energy, and gut capacity), exact `1,047,772,908` cumulative integer incident photons across all 4 arms, and verified observer-label (`birthBasin`) independence (`apps/lab/test/archipelago.test.ts`; note numerical body IDs intentionally seed stochastic physics).

*Audit disclosures & pre-patch provenance (see [`IMPL-REVIEW.md`](IMPL-REVIEW.md)):*
1. **Archived transplant assay flaws (patched post-audit):** In the archived `results.json`, `assayReciprocalTransplant()` initialized `isolated_basins` with `HETERO_PROFILES` light weights even for `uniform_archipelago` (so `uniform_archipelago` transplants received `46%/34%/20%` light instead of thirds!) AND included source index `s` in the assay seed (`seed ^ (0x3900 + s * 10 + d)`), causing different starting environments/random streams across sources tested in the same destination (`LA = +10.17` noise on identical founders!). Post-audit, `model.ts:878` was patched with `profilesOverride: profiles` and matched destination seed `seed ^ (0x3900 + d)`; archived `LA` numbers below are reported transparently with this caveat and cannot support causal local-adaptation conclusions.
2. **Protocol departures from `PLAN.md`:** Implemented guild/trait binning uses `duty` and fixed bins rather than `toxinLoad` and quantile bins (`PLAN.md:19`); `apertureConfig` widened the narrow aperture, doubled its nutrient transfer rate, and increased panmictic drift relative to `PLAN.md:14`; temperature offsets and crossing boundaries also differ, and ensemble integrity ran every `2,400` ticks rather than every tick.

| Mode | Survived | Total Pop | Max Gen | Exact Photons | Late `P_ST` | Late `α` / `γ` / **`β`** Diversity | Migrant Arrivals / Established | Conserved Nutrient Flux | Archived `LA`\* |
|---|---:|---:|---:|---:|---:|---|---:|---:|---:|
| **`evolve_connected`** | **8/8** | 848.4 | 39.0 | `1,047,772,908` | **`0.0641`** | `28.1 / 45.7 / ` **`1.626`** | `2,185 / ` **`604`** | 603.1 | `-11.1`\* |
| **`isolated_basins`** | **8/8** | 856.5 | 38.4 | `1,047,772,908` | **0.0983** | `26.5 / 44.7 / 1.688` | `0 / 0` | 0.0 | `+1.0`\* |
| **`well_mixed_panmictic`** | **8/8** | 774.4 | 38.8 | `1,047,772,908` | `0.0072` | `26.5 / 36.0 / 1.354` | `63,506 / 9,584` | 13,995.9 | `-12.0`\* |
| **`uniform_archipelago`** | **8/8** | 828.8 | 37.0 | `1,047,772,908` | `0.0767` | `28.0 / 46.0 / 1.646` | `2,395 / 617` | 581.0 | `+30.1`\* |

---

## 2. Seed-Paired Contrasts (2,000-Resample Bootstrap 95% CI)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Outcome |
|---|---:|---|---:|---|
| **E1:** Late `P_ST` (`evolve_connected − well_mixed_panmictic`) | **`+0.0570`** | **`[+0.0436, +0.0732]`** | **8/8** | **Strong positive** (`9.0×` higher spatial divergence) |
| **E1:** Late `β`-diversity (`evolve_connected − well_mixed_panmictic`) | **`+0.272`** | **`[+0.213, +0.325]`** | **8/8** | **Strong positive** (`γ = 45.7` vs `36.0`) |
| **E1:** Archived `LA` (`evolve_connected − well_mixed_panmictic`)\* | `+0.875` | `[-30.19, +32.73]` | `4/8` | **No advantage detected** *(pre-patch assay caveats §1)* |
| **E2:** Archived `LA` (`evolve_connected − uniform_archipelago`)\* | `-41.17` | `[-96.94, +17.73]` | `2/8` | **No advantage detected** *(pre-patch assay caveats §1)* |
| **E2:** Late `P_ST` (`evolve_connected − uniform_archipelago`) | `-0.0126` | `[-0.0385, +0.0203]` | `1/8` | **No advantage detected** (CI spans 0) |
| **E2:** Archived `LA` (`isolated_basins − uniform_archipelago`)\* | `-29.08` | `[-57.96, +1.29]` | `2/8` | **No advantage detected** *(pre-patch assay caveats §1)* |
| **E3:** Established migrants (`evolve_connected − isolated_basins`) | **`+604.0`** | **`[+564.5, +644.9]`** | **8/8** | **Strong positive** (active colonization across basins) |

---

## 3. Scope of Conclusions
1. **Stronger differentiation under the connected treatment vs panmixia (`8/8` on `P_ST` and `β`):** Compared to `well_mixed_panmictic` (which jointly widens the aperture, increases cross-basin drift, and increases nutrient transfer), `evolve_connected` maintained `9.0×` higher `P_ST` (`0.0641` vs `0.0072`), higher `β`-diversity (`1.626` vs `1.354`, `γ = 45.7` vs `36.0`), and higher standing population on `7/8` seeds (`848.4` vs `774.4`, all except seed `3903`).
2. **Limits on mechanistic attribution:** Because `P_ST` did not exceed `uniform_archipelago` (`Δ = -0.0126 [-0.0385, +0.0203]`) and the archived `LA` assay had the pre-patch `HETERO_PROFILES` and source-seeded environment confounds (and CIs spanning up to `+17.73` without an equivalence margin), these runs establish stronger differentiation under limited-aperture connectivity and **no detected local-adaptation advantage** under this protocol—without proving pure neutral drift or ruling out modest habitat specialization.

---

## 4. Artifacts & Visual Check
- Day-30 visual capture: [`docs/ecology/rounds/39/evidence/seed3901-day32.png`](evidence/seed3901-day32.png) & [`docs/ecology/evidence/r39-archipelago.png`](../../evidence/r39-archipelago.png).
- Raw 32-run JSON: [`docs/ecology/rounds/39/evidence/results.json`](evidence/results.json).
- Independent audit record: [`docs/ecology/rounds/39/IMPL-REVIEW.md`](IMPL-REVIEW.md).
