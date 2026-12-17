# Round 34 (`reggraph`) — Implementation & Scientific Review (Codex Sol 6.1 High)

**Auditor:** Codex Sol 6.1 (`gpt-6.1-sol`, `reasoningEffort: "high"`, read-only audit of `apps/lab/src/reggraph/model.ts`, `apps/lab/test/reggraph.test.ts`, `docs/ecology/rounds/34/{PLAN,RESULTS}.md`, `experiment.ts`, `evidence/results.json`).

## Verified Checks
- Matter conservation, gut-capacity handling (including forced bites, catabolism, death, and division), all 40,320 single-edge effort-bound cases, bit-for-bit `constitutive_only === neutral_edges` isolation across two neutral salts, exact seed-3401 replay (including `assayPlasticityPays`), and exact reproduction of all mode summaries and all 7 bootstrap CIs passed independently.

## Findings & Resolution

| Severity | Finding | Resolution Applied |
|---|---|---|
| **P1** | **`F` accumulated lifetime edge firings rather than the planned last-960-tick window** (`model.ts:702`, `1195`, `PLAN.md:30`), and saturation allows firing without share transfer. | **Disclosed endpoint deviation explicitly** in [`RESULTS.md`](RESULTS.md) §1–§2 and relabeled `F` as *Lifetime Edge-Firing Fraction*. |
| **P1** | **`cue_scrambled` is a lagged donor-cue control** (single random donor/tick sampled with replacement, synthetic Day-1 vectors, pre-upkeep donor energy), not exact population joint-distribution matching (`model.ts:636`, `687`). | **Qualified `cue_scrambled` explicitly** as a lagged donor-cue control in [`RESULTS.md`](RESULTS.md) §1 and removed exact-preservation claim. |
| **P2** | **Exact affordability boundaries underpaid edges** due to sequential IEEE-754 subtraction (`8 + 2*0.005` paid only 1 edge, `model.ts:674`; test used `1.5*cost`). | **Code patched** in [`apps/lab/src/reggraph/model.ts`](../../../../apps/lab/src/reggraph/model.ts#L671-L682) using exact nano-unit integer affordability (`floor(round((energy - floor)*1e9) / round(cost*1e9))`); added exact-boundary unit tests for `1..6` edges without padding in [`apps/lab/test/reggraph.test.ts`](../../../../apps/lab/test/reggraph.test.ts#L40-L49). |
| **P2** | **Mechanism prose in initial `RESULTS.md` misstated parameters** (`0.0025` vs `0.005`, 5 vs 4 cues, locomotion vs mouth feeding, nonexistent assay name). | **Corrected all mechanism descriptions** (`0.005/edge`, 4 cues `light/nutrient/energy/bed`, `M` mouth feeding, `assayPlasticityPays`, 50/50 competition) in [`RESULTS.md`](RESULTS.md). |
| **P2** | **Mechanistic conclusions exceeded zero-spanning CIs** and assay bundles switching + upkeep. | **Narrowed conclusions** in [`RESULTS.md`](RESULTS.md) §3 strictly to "no detected advantage under this protocol" with explicit scope limits. |
