# Round 16 Implementation & Scientific Review — `venom`

**Auditor:** Independent read-only Codex Sol 6.1 (`gpt-6.1-sol`, high effort).

## Findings & Resolutions
1. **Verified:** All 44 mode-summary means, 7 paired 2,000-resample bootstrap CIs, seed wins, and cross-epoch matrix values reproduced within floating-point precision; 32/32 runs survived with zero sampled conservation errors; spit energy capping, non-negative assimilation, unconditional chemical upkeep, and control gating passed 1,200-tick independent probes.
2. **Gut-capacity overflow on prey bite & catabolism patched:** Added conserved gut-overflow waste expulsion whenever prey/catabolism mass decreases in `apps/lab/src/venom/model.ts`, and added `b.gut.length <= gutCapOf(b.mass, b.genome)` validation inside `check()` (exercised automatically by `apps/lab/test/venom.test.ts`).
3. **Qualifications added to `RESULTS.md`:** Explicitly labeled `neutral_tags` as mean-Hamming-matched (`h = 4`, noting nonlinear dose clipping/spit/assimilation), reframed the `detoxLoad` diversity explanation as a hypothesis consistent with the treatment contrast, and flagged `alignDeltaH` as a non-contemporaneous diagnostic rather than evidence on contact alignment.
