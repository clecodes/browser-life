# Round 39 (`archipelago`) — Implementation & Scientific Review (Codex Sol 6.1 High)

**Auditor:** Codex Sol 6.1 (`gpt-6.1-sol`, `reasoningEffort: "high"`, read-only audit of `apps/lab/src/archipelago/model.ts`, `apps/lab/test/archipelago.test.ts`, `docs/ecology/rounds/39/{PLAN,RESULTS}.md`, `experiment.ts`, `evidence/results.json`).

## Verified Checks
- All 4 mode summaries, all 7 bootstrap means/CIs/win counts, exact per-tick photon parity (`1,047,772,908` per run across all 28,800 ticks), shared ID allocation, single-step end-of-tick migration queues, forced catabolism/division conservation (`7,539` matter units) & gut bounds, and salt-1 observer-label independence passed independently.

## Findings & Resolution

| Severity | Finding | Resolution Applied |
|---|---|---|
| **P1** | **Uniform-arm transplant assays used `HETERO_PROFILES` light weights** (`model.ts:878`, `410`), giving uniform transplants `46%/34%/20%` light instead of thirds. | **Code patched** in [`apps/lab/src/archipelago/model.ts`](../../../../apps/lab/src/archipelago/model.ts#L878) via `profilesOverride: profiles`; archived pre-patch `LA` provenance disclosed explicitly in [`RESULTS.md`](RESULTS.md). |
| **P2** | **Transplant environments varied with source index `s`** (`seed ^ (0x3900 + s * 10 + d)`), yielding `LA = +10.17` on identical founder genomes. | **Code patched** in [`apps/lab/src/archipelago/model.ts`](../../../../apps/lab/src/archipelago/model.ts#L878) to matched destination seed `seed ^ (0x3900 + d)` independent of source `s`; pre-patch noise disclosed in [`RESULTS.md`](RESULTS.md). |
| **P1** | **Protocol departures from `PLAN.md`** (`duty` + fixed bins vs `toxinLoad` + quantile bins, widened aperture/double nutrient rate/stronger panmictic drift/temp offsets). | **Disclosed explicitly** in [`RESULTS.md`](RESULTS.md) §1 and removed "pre-registered confirmation" phrasing. |
| **P1** | **Zero-spanning contrasts cannot prove pure drift or rule out adaptation**, and panmixia jointly alters drift & nutrient flux. | **Narrowed conclusions** in [`RESULTS.md`](RESULTS.md) §3 to stronger differentiation under connected treatment and no detected `LA` advantage, removing "proving"/"identical" wording. |
| **P2** | **Ensemble integrity ran every `2,400` ticks** rather than every tick; `labelSalt: 0x5a5a` left `birthBasin` unchanged (`0x5a5a % 3 === 0`); population wins were `7/8`, not `8/8` (seed 3903). | **Patched [`apps/lab/test/archipelago.test.ts`](../../../../apps/lab/test/archipelago.test.ts)** to `labelSalt: 1` with full basin-state assertions; disclosed periodic `2,400`-tick check scope, observer-label qualification, and corrected `7/8` population wins in [`RESULTS.md`](RESULTS.md). |
