# Round 21 Implementation & Scientific Audit (`holdfast`)

**Auditor:** Codex Sol 6.1 (`gpt-6.1-sol`, `high` reasoning effort, independent read-only review)

## Audit Verdict

- **Accounting, dissolution & statistics passed:** All 3 unit tests passed; all 4 mode summaries and all 7 bootstrap CIs/win counts reproduced within floating-point rounding. Zero matter-transfer, surviving-body gut-capacity, abiotic dissolution, or mound-anonymity defects found; controls shared identical founders and `totalMatter = 3,249`.
- **Post-audit patches & qualifications applied:**
  1. **Storm denominator height alignment (`apps/lab/src/holdfast/model.ts`):** Aligned `stormBedTicks` eligibility from `y <= FLOOR_Y + 42` to `y <= FLOOR_Y + 48` so every anchored body counted in `stormAnchoredTicks` is strictly counted in the denominator.
  2. **Tiny-strength impulse guard & test coverage (`apps/lab/src/holdfast/model.ts`, `apps/lab/test/holdfast.test.ts`):** Replaced `jReq <= 1e-12` with `jReq === 0` so tiny `fHold` never exceeds `||J|| <= fHold`, and added unit tests for nonzero upward lift under positive `fHold`, vector impulse magnitude bounds, and tiny `fHold`.
  3. **Documentation & wording (`docs/ecology/rounds/21/RESULTS.md`):** Disclosed the 3D upward-lift holdfast amendment relative to `PLAN.md`, separated pre-registered contrasts (`M, P1, P2, P3a, P3b`) from exploratory contrasts (`P1b, P2b`), noted recorded `results.json` pre-patch provenance, and narrowed mechanistic claims strictly to endpoint nucleation failure and no detected secretion advantage.
