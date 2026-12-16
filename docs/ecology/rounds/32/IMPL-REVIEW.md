# Round 32 (`armsrace`) — Implementation & Scientific Review (Codex Sol 6.1 High)

**Auditor:** Codex Sol 6.1 (`gpt-6.1-sol`, `reasoningEffort: "high"`, read-only audit of `apps/lab/src/armsrace/model.ts`, `apps/lab/test/armsrace.test.ts`, `docs/ecology/rounds/32/{PLAN,RESULTS}.md`, `experiment.ts`, `evidence/results.json`).

## Verified Checks
- Physical conservation, gut-capacity invariants, and bit-for-bit realized-pedigree shadow isolation (`armsrace.test.ts`) passed independently.
- All numerical summaries in `evidence/results.json` reproduced exactly.

## Findings & Resolution

| Severity | Finding | Resolution Applied |
|---|---|---|
| **P1** | **`keys_frozen` had a mismatched shadow null** (`model.ts:579-580`): functional keys were frozen (`!keysFrozen`) while shadow keys still mutated at `p = 1/8`. | **Code patched** in [`apps/lab/src/armsrace/model.ts`](../../../../apps/lab/src/armsrace/model.ts#L578-L581) so shadow keys also check `!keysFrozen`; pre-patch provenance of archived `keys_frozen` rows disclosed explicitly in [`RESULTS.md`](RESULTS.md). |
| **P1** | **Triangular pooling in `S_shift` weights early/late prey epochs unequally**, so one-sided prey key drift can produce positive `S_shift_excess` without proving strictly reciprocal predator tracking. | **Qualified in [`RESULTS.md`](RESULTS.md)** (§3): reframed key-matching excess as suggestive/borderline rather than proof of reciprocal key tracking. |
| **P1** | **Exact enumeration of all `8^8 = 16,777,216` bootstrap resamples** for `S_shift_common_excess` (`evolve` vs `0`) gives `[-0.000014, +0.040462]`, narrowly spanning zero (whereas the 2,000-resample Monte Carlo draw gave `[+0.0003, +0.0405]`). | **Reported exact `8^8` CI alongside the 2,000-resample CI in [`RESULTS.md`](RESULTS.md)** and downgraded the key-matching headline from "statistically significant positive" to "borderline/suggestive" while preserving the strong `8/8` / `7/8` load-escalation positive result. |
| **P2** | **Omitted pre-registered null contrasts** (`evolve − keys_frozen` common-load `[-0.0089, +0.0300]`, diagonal contrasts all spanning `0`, `evolve − fast_mut` spanning `0`). | **Added all omitted contrasts** explicitly to Table 2 in [`RESULTS.md`](RESULTS.md). |
| **P2** | **Minor pre-run protocol amendments vs `PLAN.md`** (`id * 71` founder hash and dedicated `rChem` stream). | **Documented** in [`RESULTS.md`](RESULTS.md) §3. |
