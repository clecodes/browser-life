# Round 14 Implementation & Scientific Review — `gape`

**Auditor:** Independent read-only Codex Sol 6.1 (`gpt-6.1-sol`, high effort).

## Findings & Resolutions
1. **Verified:** All 52 mode-summary means and all 5 seed-paired 2,000-resample bootstrap CIs reproduced within floating-point precision; 32/32 runs survived with zero sampled matter errors; horizontal projection geometry, initial sever/prune ordering, degree bounds, and mode switches passed inspection.
2. **Mid-tick bridge-kill severing, `compSize` synchronization, and division gut cap fixed:**
   - Added `rebuildLiveComponents()` called immediately upon any lethal predation bite (`prey.mass < MIN_MASS`) AND at the end of `step()`, so dead bridge zooids cannot shield disconnected neighbors within the same tick and every surviving body's `compId`/`compSize` stays exact.
   - Strengthened `check()` to assert exact per-body `b.compSize === unionFindSize` in addition to `componentCount`.
   - Added conserved gut-overflow transfer/expulsion on bite shrinkage and parent division so `b.gut.length <= gutCapOf(b.mass, b.genome)` holds continuously.
3. **Qualifications added to `RESULTS.md`:** Labeled `meanPredGape` accurately as population-mean gape (all zooids), noted that `gapeResistedBites` includes singleton resistance, and framed the large-gape profitability explanation explicitly as an untested hypothesis.
