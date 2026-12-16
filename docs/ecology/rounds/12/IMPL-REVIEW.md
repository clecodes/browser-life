# Round 12 Implementation & Scientific Review (Codex Sol 6.1, High Effort)

Read-only independent audit of `apps/lab/src/drift/model.ts`, `apps/lab/test/drift.test.ts`, `docs/ecology/rounds/12/experiment.ts`, `docs/ecology/rounds/12/evidence/results.json`, and `docs/ecology/rounds/12/RESULTS.md`:

- **Verified:** Exact immutable owner-ID exclusion on center and bilateral probes; advection moves puff positions while velocity decays by `0.94` without injecting background velocity into puff KE; all four modes retain identical organ maintenance and drag formulas; all reported means and all seven bootstrap intervals reproduced identically from raw runs.
- **Audit defects caught & fixed in code (`apps/lab/src/drift/model.ts` + `drift.test.ts`):**
  1. **[P1] Multi-drafter simultaneous puff overspend:** Frozen per-body KE guards allowed 400 colocated bodies (`vx = -2`) drawing on one external puff (`mass = 4, vx = 16`) to increase combined KE (`6,912 → 6,965.8`) in one tick. *Fixed* by tracking sequential running puff velocities (`runVx, runVy, runVz`) across bodies so no puff budget can be double-spent, removing the velocity-halving fallback.
  2. **[P1] Joint shedding energy budget:** `eDrag` now draws strictly from the actual accepted post-drag/post-debit `keRoom` (`<= 55%` of `keRoom`), guaranteeing joint `bodies + debited puffs + newborn puffs` kinetic energy never increases.
  3. **[P2] Fallback work accounting:** Rejected coupling fallback now sets `effLoc = uBg`, eliminating phantom work discounts.
  4. Added Sol 6.1's exact **400-colocated-body + 1 external puff KE stress test** to `apps/lab/test/drift.test.ts` (passing).
- **Wording & scope corrections applied in `RESULTS.md`:** Distinguished the recorded 32 runs (bounded-puff wakes prior to the multi-drafter closure patch) from the post-audit closure fix; updated `draftFrac` description to wake magnitude above threshold; used "no detected increase" instead of "did not select"; replaced "zero sham bias" with "small mean sham response"; corrected negative `wWakeLR` (`6/8`) vs negative assay turns (`5/8`); and removed the unsupported `< 5% of total maintenance` claim.
