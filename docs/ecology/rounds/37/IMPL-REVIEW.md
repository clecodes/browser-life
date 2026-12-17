# Round 37 (`accelerator`) — Implementation & Scientific Review (Codex Sol 6.1 High)

**Auditor:** Codex Sol 6.1 (`gpt-6.1-sol`, `reasoningEffort: "high"`, read-only audit of `apps/lab/src/accelerator/model.ts`, `apps/lab/test/accelerator.test.ts`, `docs/ecology/rounds/37/{PLAN,RESULTS}.md`, `experiment.ts`, `evidence/results.json`).

## Verified Checks
- AB/BA ordering, equal training warm-ups, serialized execution, and exact reproduction of geometric mean **`1.233688426×`**, bootstrap CI **`[1.110591037×, 1.377041241×]`**, median **`1.196456841×`**, and high-pop mean **`313,402.498 body-ticks/s`** verified independently.
- Existing Vitest suite passed, AND an expanded in-memory audit covering all omitted state fields passed every tick `0..4,800` on seed `3701`.

## Findings & Resolution

| Severity | Finding | Resolution Applied |
|---|---|---|
| **P1** | **`compareSnapshotsBitwise` omitted 15 body fields, 5 site fields, 3 snow fields, and array lengths** (`model.ts:1967`); `SnapshotState` also omits static morphology/policy/cached-geom/water fields. | **Code patched** in [`apps/lab/src/accelerator/model.ts`](../../../../apps/lab/src/accelerator/model.ts#L1965-L2015) to compare every field in `SnapshotState`; added single-field mutation tests in [`apps/lab/test/accelerator.test.ts`](../../../../apps/lab/test/accelerator.test.ts#L45-L55); disclosed pre-expansion archived-run provenance and `SnapshotState` scope in [`RESULTS.md`](RESULTS.md). |
| **P2** | **Fractional/NaN capacity options (`maxBodies`, `maxSnow`) permitted silent typed-array failure** (`model.ts:952`). | **Code patched** in both `aosReference` and `soaAccelerator` constructors to reject non-integer or `< 1` capacities explicitly; added unit tests in `accelerator.test.ts`. |
| **P2** | **"Zero allocation" / "zero GC pauses" and "~65%" bottleneck attribution were unsupported** (`computeShaftNormalization` & `buildBodyGeometry` still allocate). | **Corrected wording** in [`RESULTS.md`](RESULTS.md) to "flat typed-array SoA layout (low-allocation)" and removed unprofiled percentage claims. |
| **P2** | **`experiment.ts` checked conservation only on standard endpoints and froze stasis at `t=2,400` rather than Day 8 (`7,680`)**; `addEmitter` returned silently at cap; `PLAN.md` had `5×` gate / `64` gut cap vs `3×` / `132`. | **Patched `addEmitter`** in both engines to throw explicitly on overflow, corrected `5×` gate and `MAX_GUT_PER_BODY=132` disclosure, and documented early-freeze smoke test & endpoint-only check scope in [`RESULTS.md`](RESULTS.md). |
