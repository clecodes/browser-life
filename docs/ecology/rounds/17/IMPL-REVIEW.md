# Round 17 Implementation & Scientific Review — `gait`

**Auditor:** Independent read-only Codex Sol 6.1 (`gpt-6.1-sol`, high effort).

## Findings & Resolutions
1. **Verified:** All 52 summary fields and all 6 paired 2,000-resample bootstrap CIs reproduced within floating-point precision; 32/32 runs survived with zero sampled conservation or unilateral-contact errors; both unit tests passed.
2. **Pre-wall midpoint work accounting & gut-overflow fixes applied:**
   - Moved `fin`/`jet`/`leg` discrete midpoint work calculations in `apps/lab/src/gait/model.ts` (and proactively in `apps/lab/src/biosphere/model.ts`) BEFORE speed clamping and wall reflection, using energy-consistent thrust-substep midpoints (`(vx0 + vxPre)*0.5 - uCell`).
   - Added conserved gut-overflow expulsion on prey bite and catabolism mass reduction plus `b.gut.length <= gutCapOf(...)` assertion inside `check()`.
3. **Qualifications added to `RESULTS.md`:** Separated exploratory `meanJet` (`−1.352 [−1.928, −0.764]`) and `totalMeals` (`+12,482 [+4,126, +20,662]`) contrasts from the 6 pre-registered null contrasts, documented exact `single_actuator`/`free_thrust` control mechanics, and disclosed `cotCrossover` `2.0`-capping and bed/water decomposition (`0.0016` vs `0.6371`).
