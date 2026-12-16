# Round 25 (`holobiont`) — Implementation & Scientific Review (Codex Sol 6.1)

## Audit Scope & Verification
Independent read-only Codex Sol 6.1 audit of `apps/lab/src/holobiont/model.ts`, `apps/lab/test/holobiont.test.ts`, and `docs/ecology/rounds/25/{PLAN.md,experiment.ts,RESULTS.md,evidence/results.json}`:
- **Core physics & invariants passed:** Both tests pass; independent every-tick checks through 600 ticks per arm confirmed exact 8-pool integer conservation, nonnegative pools, bounded guts, reciprocal carrying, no nesting, 3× mass eligibility, K caps, and `bodyById` registration for newborns. Lifeless ECM and mounds dissolved completely to exact `0` by tick `2,176` in every mode.
- **Reproducibility passed:** All arm summaries, coexistence counts, 5 bootstrap means/CIs, win counts, and paired initial states reproduced exactly from the 32 JSON records.

## Findings Addressed in `RESULTS.md`
1. **Eng− co-occupancy shading qualification:** Disclosed that Eng+ arms attenuate photon weights for burrow co-occupants (`model.ts:670`) while Eng− arms clear burrow occupancy (`model.ts:565`).
2. **Pool-breakdown qualification:** Replaced overclaiming ECM diversion with the exact decomposition (`0.092` pp in standing ECM/mounds, `0.337` pp in other nonliving pools) framed as a hypothesis.
3. **Coexistence threshold & screenshot precision:** Fixed table header `pel≥500` → `pel≥200` (matching `PLAN.md` and `experiment.ts`) and distinguished live screenshot HUD (`99.0%`, `3,663`) from exact tick-28,800 JSON (`98.76%`, `3,659`).
