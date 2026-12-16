# Round 33 (`signaling`) — Implementation & Scientific Review (Codex Sol 6.1 High)

**Auditor:** Codex Sol 6.1 (`gpt-6.1-sol`, `reasoningEffort: "high"`, read-only audit of `apps/lab/src/signaling/model.ts`, `apps/lab/test/signaling.test.ts`, `docs/ecology/rounds/33/{PLAN,RESULTS}.md`, `experiment.ts`, `evidence/results.json`).

## Verified Checks
- Zero matter-conservation or hidden-toxin oracle defects across both existing tests and 16 additional in-memory adversarial scenarios (nip/shrink, engulfment with gut overflow, catabolic death, and division across all 4 arms).
- All 4 mode summaries and all 9 bootstrap CIs/win counts reproduced from the 32 unique seed–mode rows. Exact `8^8` paired bootstrap for `lurePredFrac` (`evolve − signal_off`): `[-0.795, +24.413]` percentage points.

## Findings & Resolution

| Severity | Finding | Resolution Applied |
|---|---|---|
| **P2** | **Exact upkeep boundary fails due to IEEE-754 sequential subtraction** (`0.043 - 0.016 - 0.012 = 0.014999999999999996 < 0.015`); test masked it with `+ 1e-12` (`model.ts:808`, `signaling.test.ts:38`). | **Code patched** in [`apps/lab/src/signaling/model.ts`](../../../../apps/lab/src/signaling/model.ts#L795-L812) to compare affordability in integer nano-units (`round(b.energy * 1e9) >= round(cost * 1e9)`) and clamp post-debit energy at `0`; [`apps/lab/test/signaling.test.ts`](../../../../apps/lab/test/signaling.test.ts#L37-L50) now tests exact `0.043` (zero padding) AND just-below `0.043 - 1e-6`. |
| **P2** | **Batesian per-contact avoidance endpoint missing/biased** (surviving-only ratios, missing denominators) and counts classify by genetic `sigAmp` rather than active `activeSig`. | **Marked per-contact avoidance unevaluated** and relabeled mimic counts/fractions as **genotype proxies** in [`RESULTS.md`](RESULTS.md). |
| **P2** | **`defendedHueEntropy` additionally required `sigAmp >= 2`** (`model.ts:368`) beyond `PLAN.md:35` (`toxinLoad >= 4`). | **Disclosed protocol deviation** and narrowed table/prose wording to defended signaling bodies in [`RESULTS.md`](RESULTS.md). |
| **P2** | **Lure mechanism asserted beyond evidence** (founders have zero signal-steering weights; no attraction/capture ablation assay) and "did NOT evolve" overstated broad CIs. | **Reframed lure mechanism as a working hypothesis**, replaced "did NOT evolve" with "no evidence detected", and reported exact `8^8` lure CI `[-0.795, +24.413] pp` in [`RESULTS.md`](RESULTS.md). |
| **P2** | **`384u` support is centered on advected emitter `(3u, 1.5v, 3w)`**, and cue-swap measures conditional bite-gate opening rather than full encounter bite probability. | **Disclosed both qualifications** explicitly in [`RESULTS.md`](RESULTS.md) §1–§2. |
| **Minor** | Broken PNG link `seed3301-day30.png` (file on disk is `seed3301-day32.png`). | **Fixed link** in [`RESULTS.md`](RESULTS.md) §4. |
