# Round 24 (`biofilm`) — Implementation & Scientific Review (Codex Sol 6.1)

## Audit Scope & Verification
Independent read-only Codex Sol 6.1 audit of `apps/lab/src/biofilm/model.ts`, `apps/lab/test/biofilm.test.ts`, and `docs/ecology/rounds/24/{PLAN.md,experiment.ts,RESULTS.md,evidence/results.json}`:
- **Accounting, conservation & physics passed:** All four arms passed `3,000` ticks checked every tick with zero matter errors; ECM accounting, gut-cap repairs (secretion, bites, catabolism, division), well-mixed conservation, and sediment debit for `static_mat` all verified clean. Lifeless max-mass ECM (`48`/col) dissolved completely to `0` at tick `2,564`.
- **Reproducibility passed:** Every table aggregate and bootstrap CI in `results.json` reproduced exactly.

## Findings Addressed in `RESULTS.md`
1. **Preregistered vs exploratory F5:** Added the exact preregistered `benthicBiomass (evolve − static_mat)` contrast (`+99.88 [-81.25, +282.63]`, `4/8` wins) alongside the `evolve − matrix_ghost` biomass contrast (`-72.00 [-282.75, +159.75]`, `3/8` wins) labeled as exploratory.
2. **Undefined-denominator fallbacks:** Flagged `static_mat`'s `corr = 0.000` and `mat/bare N = 1.00` as undefined-denominator fallbacks (zero bare columns) and noted sparse `bedNTotal = 0.0` at Day 30.
3. **Causal scope of `static_mat` contrast:** Replaced "neutral founder expectation / purifying selection on secretion cost" with the stricter statement that founders start at `1` and `static_mat` alters persistent ECM, sediment/nutrient pool, shading, and braking alongside disabling secretion.
4. **Braking & screenshot precision:** Noted that bounded braking can zero velocity within its impulse budget (not "never pinning"), and distinguished live-captured HUD (`pop 488, dep 1,384` a few frames past `skip=28800`) from exact tick-28,800 JSON (`pop 482, dep 1,382`).
