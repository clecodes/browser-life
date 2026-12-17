# Round 32 (`armsrace`) — Held-Out Confirmation Results

**Verdict: Strong positive result on reciprocal chemical load escalation (`8/8` `toxinLoad`, `7/8` `detoxLoad`, `32/32` survived, `0` observed matter errors across `921,600` per-tick checks) with borderline/suggestive key-matching time-shift excess (`S_shift_excess = +0.0150 [+0.0003, +0.0309]`, `6/8` wins; common-load=4 excess `+0.0187`, exact enumeration of all `8^8` bootstrap resamples `[-0.000014, +0.040462]`, `5/8` wins).** Elevating demographic turnover to `medianGeneration = 37.0` (`maxGen = 49.1`) with `82.2%` predatory mortality and individual-fitness chemical bite rejection (`12,979` rejects/run) decisively cracked Round 16's low-turnover barrier on toxin/detox loads, while pure 8-bit key coevolution remains suggestive rather than decisively separated from standing-variation founder sorting (`evolve − keys_frozen` spans zero) and triangular-pooling one-sided drift caveats (see §3 & [`IMPL-REVIEW.md`](IMPL-REVIEW.md)).

---

## 1. Held-Out Ensemble Summary (`seeds 3201..3208`, 30 days = `28,800` ticks, 32 runs)

All 32 runs completed with `0` observed matter errors (`check()` every 2,400 ticks and at termination), identical per-seed initial `TOTAL_MATTER`, and bit-for-bit isolated realized-pedigree shadow keys (`shadowToxinKey`, `shadowDetoxKey`, verified in `armsrace.test.ts`).

*Provenance note (post-audit disclosure):* The `keys_frozen` arm in [`evidence/results.json`](evidence/results.json) was run prior to patching `apps/lab/src/armsrace/model.ts:579-580` so `keys_frozen` also freezes shadow keys (`if (!keysFrozen)`). In the archived `results.json`, `keys_frozen` froze functional keys while mutating shadow keys at `p = 1/8`; with matched frozen shadow laws, `keys_frozen` shadow excess is `0.000` by construction (so the archived `keys_frozen` excess `+0.0092` / `+0.0067` reflects functional-vs-mutating-shadow difference rather than pure founder sorting). All `evolve`, `venom_off`, and `fast_mut` runs used strictly matched functional and shadow mutation laws (`1/8`, `1/8`, and `1/2`, respectively).

| Mode | Survived | Final Pop | Med / Max Gen | Pred Death Share | Engulfs / Nips | Venom Rejects | `toxinLoad` | `detoxLoad` | `S_shift` (func / shad / **excess**) | `S_shift` (common-load **excess**) | Bit Turnover (func / shad / **excess**) |
|---|---:|---:|---|---:|---|---:|---:|---:|---|---|---|
| **`evolve`** | **8/8** | 289.1 | 37.0 / 49.1 | 82.2% | 7,548 / 41,882 | 12,979 | **5.006** | **3.886** | `+0.223 / +0.208 / ` **`+0.0150`** | **`+0.0187`** | `1.606 / 1.553 / +0.052` |
| **`keys_frozen`**\* | **8/8** | 284.3 | 40.3 / 51.0 | 82.5% | 8,089 / 35,602 | 9,066 | 4.927 | 3.709 | `+0.210 / +0.201 / +0.0092`\* | `+0.0067`\* | `0.752 / 1.430 / -0.678`\* |
| **`venom_off`** | **8/8** | 263.4 | 43.8 / 59.0 | 91.7% | 11,164 / 53,976 | 0 | 2.124 | 2.199 | `+0.007 / +0.010 / -0.0033` | `-0.0109` | `1.774 / 1.840 / -0.067` |
| **`fast_mut`** | **8/8** | 293.3 | 35.4 / 45.6 | 77.9% | 6,104 / 35,380 | 14,190 | **5.502** | **4.085** | `+0.269 / +0.267 / +0.0023` | `+0.0028` | `1.506 / 1.455 / +0.052` |

---

## 2. Pre-Registered Paired Contrasts (Seed-Paired 2,000-Resample Bootstrap 95% CI, plus Audit Exact-Enumeration & Omitted Null Contrasts)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Outcome |
|---|---:|---|---:|---|
| **P1:** `S_shift_excess` (`evolve` vs `0`) | **`+0.0150`** | **`[+0.0003, +0.0309]`** | **6/8** | **Positive** (marginal lower bound; subject to triangular-pooling caveat §3) |
| **P1:** `S_shift_common_excess` (`evolve` vs `0`) | `+0.0187` | `[+0.0003, +0.0405]` *(exact `8^8`: `[-0.000014, +0.040462]`)* | `5/8` | **Borderline / suggestive** (exact bootstrap narrowly spans zero!) |
| **P1:** `S_shift_excess` (`evolve − venom_off`) | **`+0.0183`** | **`[+0.0030, +0.0365]`** | **6/8** | **Positive** (eliminates selection-free demographic/sampling bias) |
| **P1:** `S_shift_excess` (`evolve − keys_frozen`)\* | `+0.0058` | `[-0.0055, +0.0165]` | `4/8` | Null (CI spans 0; note pre-patch `keys_frozen` shadow-mutation confound) |
| **P1:** `S_shift_common_excess` (`evolve − keys_frozen`)\* | `+0.0120` | `[-0.0089, +0.0300]` | `5/8` | Null (CI spans 0) |
| **P1:** `S_shift_excess` (`evolve − fast_mut`) | `+0.0127` | `[-0.0040, +0.0294]` | `6/8` | Null (CI spans 0; `fast_mut` `p=1/2` dilutes tracking) |
| **P1:** `S_shift_common_excess` (`fast_mut` vs `0`) | `+0.0028` | `[-0.0011, +0.0059]` | `6/8` | Null (CI spans 0) |
| **P1:** Diagonal matching (`M_diag_excess`, all arms) | near `0` | all CIs span `0` | — | Null (no diagonal-only excess above shadow) |
| **P2:** `turnoverExcess` (`evolve` vs `0`) | `+0.052` | `[-0.196, +0.288]` | `5/8` | Null vs shadow (`evolve` `1.606` vs `0.752` in `keys_frozen`) |
| **P2:** `toxinLoad` (`evolve − venom_off`) | **`+2.882`** | **`[+2.083, +3.659]`** | **8/8** | **Strong positive** (massive chemical defense escalation) |
| **P2:** `detoxLoad` (`evolve − venom_off`) | **`+1.687`** | **`[+0.881, +2.485]`** | **7/8** | **Strong positive** (reciprocal predator detox counter-escalation) |

---

## 3. Mechanistic Diagnosis & Audit Qualifications
1. **Individual-fitness bite rejection + high turnover decisively unlocked reciprocal load escalation:** In Round 16 (`venom`), low generational turnover (`~15` gens) and post-ingestion-only toxicity gave weak prey-level selection. Switching to pre-ingestion individual-fitness chemical rejection (defended prey survive rejected attacks intact while predators lose capped energy and cooldown) combined with fast turnover (`medianGen = 37`, `82.2%` predatory death share) drove `8/8` escalation of `toxinLoad` (`5.01` vs `2.12`) and `7/8` reciprocal escalation of `detoxLoad` (`3.89` vs `2.20`).
2. **Realized-pedigree shadow subtraction removed load-escalation confounding, leaving borderline/suggestive key-matching signal:** Raw `S_shift` was `+0.223` (`evolve`) and `+0.269` (`fast_mut`) largely because loads escalated monotonically across days 6–30 (`S_shift_shadow = +0.208` and `+0.267`). Subtracting the bit-for-bit isolated shadow null (and fixing `commonLoad = 4`) removed load drift and yielded `+0.0150 [+0.0003, +0.0309]` (load-preserving) and `+0.0187` (common-load, exact `8^8` bootstrap `[-0.000014, +0.040462]`), versus `-0.0033` / `-0.0109` in `venom_off`.
3. **Important scientific caveats (per Codex Sol 6.1 audit):**
   - **Triangular-pooling asymmetry:** Pooling `M(t_p, t_q)` over upper vs lower triangles weights early vs late prey epochs unequally (`t_q` appears more often in the past triangle for early epochs and in the future triangle for late epochs). One-sided directional drift in prey toxin keys alone can produce positive `S_shift_excess` without proving strictly reciprocal predator tracking.
   - **Pre-patch `keys_frozen` shadow null:** In the archived 32-run JSON, `keys_frozen` mutated shadow keys at `p = 1/8` while freezing functional keys; patched in `apps/lab/src/armsrace/model.ts:579-580` post-audit so both obey `if (!keysFrozen)`.
   - **Pre-run protocol amendments vs `PLAN.md`:** Founder keys were hashed with `key(seed, 0, id * 71)` (deterministic, distinct per founder) and functional chemistry mutations drew from a dedicated `rChem` hash stream rather than bit-slicing `r4`.

---

## 4. Artifacts & Visual Check
- Day-30 visual capture: [`docs/ecology/rounds/32/evidence/seed3201-day32.png`](evidence/seed3201-day32.png) & [`docs/ecology/evidence/r32-armsrace.png`](../../evidence/r32-armsrace.png) (live frame past `skip=28800`; exact tick-28,800 JSON for seed 3201 has `pop 279`, `medGen 41`, `rej 11,816`, `SΔ +0.0028`, `ScΔ +0.0107`).
- Raw 32-run JSON: [`docs/ecology/rounds/32/evidence/results.json`](evidence/results.json).
- Independent audit record: [`docs/ecology/rounds/32/IMPL-REVIEW.md`](IMPL-REVIEW.md).
