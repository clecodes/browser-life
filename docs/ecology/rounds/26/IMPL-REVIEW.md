# Round 26 (`reynolds`) — Independent Implementation & Scientific Audit (Codex Sol 6.1)

- **Reviewer:** Codex `gpt-6.1-sol` (`reasoningEffort: high`, read-only audit).
- **Independent Verification:** Passed exact backward-Euler drag verification across 23,040 test cases (max residual `3.82e-15`), verified 383 full-gut shrinkage/division cases with zero matter or capacity leaks, reproduced `seed 2601` bit-for-bit, and verified `2/2` unit tests.

## Findings & Resolution
1. **[P1 — Fixed in code] Historical-vs-terminal `coastMassSlope`:** `coastMassSlope()` originally regressed surviving bodies' cumulative lifetime coast fractions against their terminal mass at tick `28,800`. **Action:** Patched `apps/lab/src/reynolds/model.ts` to accumulate contemporaneous `(log2(mass), coasting)` observations (`lateSumX/Y/XX/XY`) during the late window (`t >= 20*DAY`), verified `2/2` tests pass, and disclosed pre-patch provenance in `RESULTS.md`.
2. **[P2 — Fixed in `RESULTS.md`] Sarle BC wording:** Changed "unimodal" to "no elevated Sarle bimodality (`BC < 0.555`)" since low Sarle BC alone does not prove strict unimodality.
3. **[P2 — Fixed in `RESULTS.md`] Missing pre-registered CIs:** Added all 5 remaining paired bootstrap CIs from `results.json` (`coastFracLate` vs `pure_quadratic`, `bimodalityCoef` vs `mass_capped`, and `p90/p10` vs all 3 controls).
4. **[P2 — Fixed in `RESULTS.md`] Honesty-gate wording & formulas:** Clarified that `pure_stokes` reached `0.218%` speed clamping (exceeding `< 0.1%`), fixed the `pure_stokes` crossover speed formula to `8 / cbrt(m / 12)`, and corrected the `evolve` per-seed `maxMass` range to `34–66` (mean `45.1`).
