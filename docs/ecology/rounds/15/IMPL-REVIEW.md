# Round 15 Implementation & Scientific Review — `larva`

**Auditor:** Independent read-only Codex Sol 6.1 (`gpt-6.1-sol`, high effort).

## Findings & Resolutions
1. **Verified:** All stored mode means, surviving-only summaries, 7 bootstrap contrasts, and frozen-assay means (`738.2 / 575.8 / 764.4`) reproduced cleanly; exact integer matter conservation (`0` errors across all 32 runs), exact per-tick integer incident photon parity, local zero-oracle settlement cue, irreversible stage progression, and upfront remodeling debit passed inspection.
2. **Predation gut-overflow defect patched:** `apps/lab/src/larva/model.ts` reduced prey mass on bite without expelling excess gut items when `gutCap` shrank. Fixed by calling `expelExcessGut(prey, gutCapOf(prey.mass, preyMg))` on bite and added explicit `gut.length <= gutCap` and positive remodeling cost assertions in `apps/lab/test/larva.test.ts`.
3. **Qualifications added to `RESULTS.md`:**
   - Replaced unpaired survivor difference (`+33.4`) with the exact 5 mutually surviving pairs contrast (`+31.87 [+23.68, +42.62]`, conditional on survival; all-8 contrast remains inconclusive).
   - Clarified that `adult_only` retains the 6-tick settlement/remodeling pause at `R = 0` (expressing `ax/lat` throughout), `uniform_world` alters both light patchiness and spatial storm correlation, the frozen assay samples the first 48 bodies, and the zero-crossing `normal − adult_only` CI establishes no detected fitness advantage rather than proving costs strictly outweigh benefits.
