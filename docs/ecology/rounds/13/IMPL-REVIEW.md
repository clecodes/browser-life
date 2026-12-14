# Round 13 Implementation & Scientific Review — `burrow`

**Auditor:** Independent read-only Codex Sol 6.1 (`gpt-6.1-sol`, high effort).

## Findings
1. **Accounting & statistics verified:** Zero matter conservation leaks across all 7 pools (`N_cell`, `bedSediment`, `burrows`, `sites`, `snow`, `bodies`, `guts`); anonymous shelter/holdfast admission uses zero builder/lineage IDs; both unit tests passed; independent Python recomputation matched every mode mean, all five 2,000-resample paired bootstrap CIs, and 3/8 secretion wins in `results.json`.
2. **Seed 1302 identical-endpoint check:** Confirmed that tucking alters dynamics only when an oversized predator attacks; with 0 blocked attacks and 0 storm anchoring, a 19,200-tick paired replay confirmed identical physical body states between `evolve` and `ghost_reef` with every-tick conservation.
3. **Qualifications & test gap identified and resolved:**
   - Extended `apps/lab/test/burrow.test.ts` past tick `2,400` (`2,650` ticks in `static_reef`) so the live storm window and holdfast anchoring (`stormAnchorFrac > 0`) are covered by automated tests.
   - Qualified `RESULTS.md` to label `40.6` as endpoint ensemble-mean mass (not steady-state average), explicitly describe holdfast anchoring as thresholded 82% velocity damping, note that anonymous rival capacity bounds occupancy without eliminating eligible non-builder free-riding, and narrow the nucleation-barrier interpretation because `static_reef` disables both erosion and secretion costs.
