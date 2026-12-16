# Round 18 Implementation & Scientific Review — `devnet`

**Auditor:** Independent read-only Codex Sol 6.1 (`gpt-6.1-sol`, high effort).

## Findings & Resolutions
1. **Verified:** Both unit tests pass; exact integer matter conservation (`0` errors across 32/32 runs), acyclic deletion repair, per-genome point targeting, continuous upkeep, and mode branches verified; all mode means, all 7 paired 2,000-resample bootstrap CIs, and both frozen assay means (`61.84%` and `47.84%`) reproduced identically.
2. **Gut-capacity overflow fixed:** Added conserved gut-overflow waste expulsion on prey bite and catabolism mass loss in `apps/lab/src/devnet/model.ts`, replaced the hardcoded child gut cap (`3`) on division with exact computed `cCap`, and added `b.gut.length <= gutCapOf(b)` assertion inside `check()`.
3. **Qualifications added to `RESULTS.md`:** Disclosed slight rotational-inertia decrease under identical-module subdivision (`484.2 → 445.7`), unswapped even/odd slot order in frozen competitions, `neutral_duplication`'s mutation-dilution and `minLen = 2` asymmetries, and tempered wording regarding "no detected fitness penalty" and whole-cohort competition.
