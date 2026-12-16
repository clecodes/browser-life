# plan-opus · Claude Opus 5.5

# Round 4 plan review: experimental scientist

**Verdict:** the plan mostly avoids building in the behaviour it claims to find. The main weakness is the `shadow` arm, which is used as two different controls and is fair as only one of them.

**1. Fix the control for lasting (claim 8).** In `shadow` every body steers by the founder weights, so its weights on bodies stay at 0 forever. Hunters there never approach prey and catch it only when they happen to touch it. That makes `shadow` a world with no steering toward bodies at all, not one where steering is present but not inherited. "Five fewer tanks than `shadow`" therefore credits pursuit, not inheritance.

Gate 3 makes this worse. Thrust scale and founder weights are tuned until large bodies arise in `shadow`, which is a world with no pursuit. That could push the settings toward something `veer` would never pick.

*Revision:* keep `shadow` as the null for drift. Add a `scramble` arm: at birth, a body takes the weights of a living body chosen by a keyed draw, not its parent's. Steering then varies as much as in `veer` but is not passed down. Credit claim 8 only against `scramble`, and run gate 3's tuning on `scramble` too.

**2. Stop scoring by the sign of a median.** With changes of 1 in 16 starting from 0, many tanks, in `shadow` especially, will have a median of exactly 0. The plan drops those, so the number of tanks that can be scored shrinks, and fewer than 8 means no claim. *Revision:* score each tank by (share of bodies above 0) minus (share below 0). The same fair-coin bar then applies.

**3. Say now that claim 1 is mostly supplied by the rules.** Eating on contact plus a wide mouth means moving toward narrower bodies pays wherever hunters exist. This is the same kind of low bar the reviewers found in round 3. The founder pull toward food makes it more so: it ignores whether a particle fits, so it already brings would-be hunters into the plumes where prey are. Make claims 2 to 4 the headline. Run test 2 with the food sense also removed, so that pull is not hiding how much the `smaller` weight does.

**4. Measure drift separately for each form.** Small bodies live about a day; large ones live much longer, so they pass through different numbers of generations by day 200. `shadow`'s spread must be counted for each form on its own pedigree, and the bar must be checked against that spread.

**5. The drawings.** Drawing every body facing its direction of travel, with a roaming heading on, makes all of them look purposeful. In the check against `shadow` and `gape`, add a measure: how strongly heading lines up with the nearest larger or smaller body. If that lines up equally in `shadow`, a viewer's "chase" is just geometry. The "slimmer after hard swimming" cue is a mapping you wrote; list it as authored.

**6. Sorting versus evolution.** The common garden answers this well. One addition: in the hunted garden, also transplant weights from `shadow` small bodies. That separates "raised with hunters" from "raised at a fifth of the density" better than relying on `no-prey` alone.

Order: 1, 2, 3; 4 to 6 are cheap.
