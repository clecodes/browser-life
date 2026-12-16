# Round 8 council brief

A programme is trying to turn a hand-designed aquarium (Shallows: five authored species, fixed diets and depths, no birth or death) into one whose residents were not designed. Each round removes or replaces something an author wrote, and tests the result against controls on unseen seeds. Seven rounds are done. Three are left, at about two hours each: about 8 fresh seeds, few arms, one code review. The last must be an integrated tank worth watching.

Read only what is attached and the source files named at the end. Do not open `docs/emergence/ROADMAP.md`, `docs/emergence/JOURNAL.md`, `docs/emergence/SCAFFOLD.md` or other files under `docs/emergence/rounds/`: they hold earlier opinions about what to do next, and your answer is wanted without them. Nothing enforces this but your word. The attached results page and observation note were written by the author of the worlds; treat their numbers as evidence and their readings as one opinion. You have not been told what anyone else proposes, or what the author leans to.

## What exists

**The water.** A 13 by 7 by 6 grid of cells with sun, tide, heat, currents and seasons driven from outside. Matter is closed and counted exactly in integers. A tank holds about 4,300 units of matter and 150 to 350 bodies. A tank day is 960 ticks.

**A body.** A quantity of oil at a point. Its width is 16 times the cube root of its oil. Its mouth is an inherited share of that width, 1 to 12 sixteenths. A mouth swallows whole anything no wider than itself and no narrower than half of itself. It divides at an inherited adult size (8 to 120 units, mutating in steps of 2) and starves below a quarter of it. It steers by five inherited weights on four senses and a wandering heading. Each inherited number mutates by one step with a chance of 1 in 16 at a birth.

**Veer's world (round 4).** Thirty rooted plants at fixed sites make one-unit particles. A small-mouthed form that sips particles and a wide-mouthed form that swallows the small ones arise in every tank. Both last 1,200 days with mutation on, and the hunters last with mutation off in 11 tanks of 12.

**Bask (round 6).** No plants and no supplied food. The part of a body's surface that is not mouth catches light and turns spent matter in reach into oil. Every tank lives unfed. Every tank makes wide eaters within fifty days. Ten wide eaters on every one of the last hundred days of 800: 1 tank of 8. Where a mouth costs no light (`free`): 6 of 8.

**Bud (round 7, attached RESULTS-r07.md and tables-r07.md).** Bask with the split at division inherited. Tanks went back to dividing nearly in half; small young are swallowed; no third way of living. Beside that:

| On days 451 to 550 | Tank, mutation on | Its copy from day 150, mutation off |
|---|---|---|
| Bask: ten wide eaters every day | 0 of 8 | 6 of 8 |
| Bud: ten wide eaters every day | 0 of 8 | 5 of 8 |
| Bud from founders with small young and no mouth: ten middle-mouthed eaters of small young every day | 1 of 8 | 6 of 8 |

So a second way of living appears in every tank and lasts 400 days when nothing may change, and the living tanks lose it. The attached observation note (observe-r08.md) tables what the censuses show about which inherited numbers moved: in every tank adults grew and wide mouths narrowed, together.

## What has failed to give two lasting ways of living, in order

A second element (round 2). A mouth that takes what fits (round 3: two forms arose, tanks emptied). Inherited steering (round 4). Holding on and biting (round 5). A mouth that costs light (round 6). An inherited size of young (round 7).

## Your job

Say what round 8 should be: the one thing you would build or test, on which base world, with which control, and the result that would make you drop it. It may be a new mechanism, the removal of something supplied, or a test of what the seven rounds already show. Be concrete about rules: what is inherited, what is conserved, what a body can and cannot do. Then say in two or three sentences what rounds 9 and 10 should be if round 8 comes out as you expect, and if it does not.

Constraints: a working browser tank a person can watch; exact integer matter accounting; deterministic replay; no fitness function, no species table, and no rule that names a diet or a depth; a control in which the new thing cannot act. The tank can be copied at any tick and a copy changed (this is how the mutation-off copies were made). Still supplied in Bask: the rule that lit surface makes oil, its yield, how spent matter spreads; the mouth's range (1 to 12 sixteenths) and the fit rule; that nothing ages; the cost of living and of thrust; the four senses; where a newborn appears (beside its parent).

Source files you may read: `apps/lab/src/emergence/r07/model.ts` (the world) and `docs/emergence/rounds/07/run.ts` (how the panel measured it).
