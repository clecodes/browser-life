# Round 27 (`cilia`) — Implementation & Scientific Review (Codex Sol 6.1)

## Audit Scope & Verification
Independent read-only Codex Sol 6.1 audit of `apps/lab/src/cilia/model.ts`, `apps/lab/test/cilia.test.ts`, and `docs/ecology/rounds/27/{PLAN.md,experiment.ts,RESULTS.md,evidence/results.json}`:
- **Core physics & reproducibility passed:** Frozen-source single-withdrawal nutrient transport prevents overdrawing/cascading; integer matter transfers conserve total quanta; unaffordable beats contribute zero field; signed vectors superpose without any colony multiplier; final live graph & `context` rebuild runs before `step()` returns; control payment/drag rules match; all JSON summary fields, bootstrap CIs, win counts, and flux ratios reproduce exactly.

## Findings Addressed Post-Audit
1. **Pre-run parameter amendments disclosed:** Documented in `RESULTS.md` that the implementation used nutrient divisor `512` (vs `1024`), clonal founder `stickProb = 0` (vs `0..3`), and `maxChain ∈ 3..10` (vs `2..12`) identically across all 4 arms.
2. **Mismatched capture window removed:** Removed the unsupported "zero per-capita capture advantage" claim comparing full-run capture counts against days 20–30 `col2Frac`.
3. **Preregistered P2 contrasts vs `solitary_only` added:** Reported both `stickProb` (`Δ = -0.882 [-1.193, -0.561]`, `0/8` wins) and `col2Frac` (`Δ = +10.46% [+7.94%, +13.29%]`, `8/8` wins) directly in `RESULTS.md`.
4. **Mechanistic qualifications tightened:** Noted single `cilia ∈ {6, 7}` bodies already exceed `T = 80`, noted `unaligned_cancel` also alters temporal persistence/mouth direction, and replaced "tether drag" with the implemented `LINK_ENERGY_COST = 4` + spring impulse.
5. **Colonial & equal-power test coverage expanded:** Added a deterministic test in `apps/lab/test/cilia.test.ts` exercising `stickProb = 15` attached births, stolon sharing, severing/death pruning, live `context` transitions (`solo`/`tip`/`interior`), and equal-power solitary vs colonial vector superposition.
6. **Return-time gut-cap invariant noted:** Documented that all surviving bodies satisfy `gut.length <= gutCapOf` at return, while lethal prey bites and terminal catabolism clear guts cleanly during death carcass emission.
