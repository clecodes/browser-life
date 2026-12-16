# Round 36 (`nicheweb`) — Implementation & Scientific Review (Codex Sol 6.1 High)

**Auditor:** Codex Sol 6.1 (`gpt-6.1-sol`, `reasoningEffort: "high"`, read-only audit of `apps/lab/src/nicheweb/model.ts`, `apps/lab/test/nicheweb.test.ts`, `docs/ecology/rounds/36/{PLAN,RESULTS}.md`, `experiment.ts`, `evidence/results.json`).

## Verified Checks
- Both unit tests + broader full-exposed-state 4,800-tick shadow isolation passed independently.
- Exact integer matter conservation across all 4 chemical pools, sediment, sites, snow, bodies, and guts + post-shrink gut bounds passed across catabolism, death, and division fixtures.
- Exact `371,836,218` cumulative incident photons across all 32 runs and exact `0.5` self-play symmetry on all 8 seeds verified; tournament sampling/slots/IDs showed zero arm-specific bias.
- All 4 mode summaries and all 10 bootstrap CIs/win counts reproduced within floating-point tolerance.

## Findings & Resolution

| Severity | Finding | Resolution Applied |
|---|---|---|
| **P1** | **Rarefaction took the first 200 reservoir slots** (biased by event insertion order, `model.ts:1422`). | **Code patched** in [`apps/lab/src/nicheweb/model.ts`](../../../../apps/lab/src/nicheweb/model.ts#L1422-L1435) to unbiased Fisher-Yates subsampling without replacement; pre-patch provenance of archived `rarefiedRichness` disclosed in [`RESULTS.md`](RESULTS.md). |
| **P1** | **Modularity null capped weights at `min(20, max(1, round(w/4)))`** (`model.ts:374`) rather than exact raw-strength degree preservation. | **Qualified** in [`RESULTS.md`](RESULTS.md) as a capped-weight configuration null rather than exact strength-preserving degree matching. |
| **P1** | **Cross-feeding `lastProducerGuild` is a persistent cell label** rather than advected molecule provenance (`model.ts:811, 822`). | **Qualified** in [`RESULTS.md`](RESULTS.md) as a local cell producer-history proxy. |
| **P1** | **Predation digestion (`up to 15.3`) + `C3` catalysis (`+7`) exceeds build cost `16`** (`model.ts:1010, 1090`), invalidating universal loop-safety claims. | **Disclosed explicitly** in [`RESULTS.md`](RESULTS.md) §1 (narrowing closure to catabolism + catalysis). |
| **P2** | **`Env-E`/`Env-S` are reconstructed Day-30 resource arenas** (bodies converted to `C3`, water restarted at Day 0) rather than full Day-30 water snapshots. | **Qualified** in [`RESULTS.md`](RESULTS.md) §1–§3 (noting opponents are genuinely Day-30). |
| **P2** | **`chem_flat` started with `156` fewer matter units** (`3,130` vs `3,286` on seed 3601, `model.ts:603`) and combined catalysis+venom ablation. | **Code patched** in [`apps/lab/src/nicheweb/model.ts`](../../../../apps/lab/src/nicheweb/model.ts#L603-L610) to add initial `C1+C2` to `C0` in `chem_flat` (tested in `nicheweb.test.ts`); archived combined-ablation scope and pre-patch matter disclosed in [`RESULTS.md`](RESULTS.md). |
| **P2** | **E2 windows used Days `21–30` and fewer future persistence windows** for late novelty; `nicheweb.test.ts` omitted snow/sites/velocities/guts & 4-arm photon checks. | **Disclosed window deviations** in [`RESULTS.md`](RESULTS.md) §1 and **expanded [`apps/lab/test/nicheweb.test.ts`](../../../../apps/lab/test/nicheweb.test.ts)** to verify velocities, guts, sites, snow, 4-arm matched initial matter, and 4-arm 2-day photon parity. |
