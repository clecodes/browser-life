# Round 23 (`brood`) — Implementation & Scientific Review (Codex Sol 6.1)

## Audit Scope & Verification
Independent read-only Codex Sol 6.1 audit of `apps/lab/src/brood/model.ts`, `apps/lab/test/brood.test.ts`, and `docs/ecology/rounds/23/{PLAN.md,experiment.ts,RESULTS.md,evidence/results.json}`:
- **Exact accounting & reproducibility passed:** Seed `2301` reproduced the saved 28,800-tick population and event totals exactly with zero matter, gut-capacity, or carrying violations checked every tick; initial founders/matter match across arms for all 8 seeds; reciprocity counters reset cleanly on host transfers; sham packaging debits match; all table values and bootstrap CIs reproduce exactly.

## Findings Addressed Post-Audit
1. **[P1] Newborn residents missing from `bodyById`:** Added `bodyById.set(child.id, child)` immediately upon creating `child` inside the division loop in `apps/lab/src/brood/model.ts` so a resident daughter born earlier in the same tick is properly partitioned if its host divides later in the same tick; added a deterministic regression test in `apps/lab/test/brood.test.ts`. Disclosed pre-patch provenance of the saved 32-run JSON in `RESULTS.md`.
2. **[P2] Combined `verticalAcquisitions` counter:** Explicitly qualified in `RESULTS.md` that `68.0` sums both host-division packaging and in-host resident births (unsplit in the saved records).
3. **[P2] Upkeep tax error:** Removed the fabricated `0.002·packBias` maintenance text and cited the actual implemented division-time packaging energy debit (`packCost`).
4. **[P2] Zero natal-retention activation & causal phrasing:** Replaced stronger negative claims with "no detected difference" and explained that starter mounds (`mass = 10`, capacity `1`) never reached the `mass >= 16` threshold needed for a daughter slot, so natal retention was never activated in this ensemble.
5. **[P2] Preregistered `F4 moundsGe8` & screenshot note:** Added `F4 moundsGe8` (`Δ = -0.125 [-0.375, 0.000]`, `0/8` wins) to the Results table and clarified live-rendered HUD (`pop 453`) vs exact tick-28,800 JSON (`pop 452`).
