# plan-opus · Claude Opus 5.5

## Round 7 plan review: experimental scientist's seat

I read `PLAN.md`, the division and structure code in `r07/model.ts` (lines 238, 787–796, 854–871) and `spike/try.ts`. The share's mutation is clean: it has its own stream, and the "mutate?" bits are separate from the "which way?" bit.

**1. What the plan would wrongly claim if it ran as written**
- **Eaters can be made by eating one's own young.** A parent with a low share stays near adult size, buds, and swallows the bud (5,810 of 5,816 young in development). That oil started as the parent's own light, but it is counted as eaten bodies. So a light-catcher can be classed as a middle eater. In `bud` and `low`, counts 4 and 5 could be manufactured by this loop, and "Eaters kept" or "Three ways" would then be false.
- **Count 3 breaks the plan's own unit.** It counts *bodies* with a share of 4 or less, not grown bodies. Low-share parents shed broods of specks, so the brood itself can pass count 3.

**2. What the rules already state**
- **Where young are born.** A newborn appears within ±64 of its parent. Under a small share the parent is near adult size, with a gape that fits 1 to 4 units. Under the even split neither half can swallow the other. So "small young lose" may come from being born next to a mouth that fits them, not from their size as such. This is the same kind of fault as the first structure wording.
- **Rounding in structure.** At adult 16, share 1 is born exactly on its line (oil 1, need 1), so its first cost kills it. At adult 20, share 3 is born at three times its line, while share 8 is born at twice. The rounding favours some share values for reasons other than size.
- **Where the share starts.** Founders sit at the top of the range (8), so mutation can only move the share down at first. In `low`, ±1 mutation between 1 and 8 drifts toward a median of about 4 to 5 with no selection at all. "5 or more" therefore barely separates "small young lose" from drift.

**3. Can each named outcome be decided from the listed measures?**
- **"Keeps the even split" and "Small young lose":** not without a neutral baseline.
- **"Three ways" and "Eaters kept":** not until eating one's own young is removed from the diet.
- **The `frozenh` outcomes:** yes. Also report median share in the copies, to tell sorting from evolution.

**4. The changes I'd make before the freeze**
1. **Record what happens to every newborn.** Log each one's fate by birth size: swallowed by its parent, by its own founder line, by another mouth, starved, or grew to divide. Record age at death too. `probe.bite` already passes both bodies, so this costs no arm. It is the single measure that makes a panel that only confirms the forecast worth its 40 tanks. It would show whether any new size class is harvested by the mouth that already dominates, which could explain why six rounds have kept at most two ways of living. In the same pass, drop oil from one's own young from the diet, and count grown bodies in count 3.
2. **Add a neutral copy of the share.** In every arm, carry a share that mutates in the same way but does nothing, on its own stream. Dynamics are untouched, so the hashes hold. Restate the share outcomes as the real share minus this copy, in the same tanks. This also gives the drift baseline for `low` and for the top-of-range start in `bud`.
