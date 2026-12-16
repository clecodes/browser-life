# Round 9 council brief

A programme is trying to turn a hand-designed aquarium (Shallows: five authored species, fixed diets and depths, no birth or death) into one whose residents were not designed. Each round removes or replaces something an author wrote, and tests the result against controls on unseen seeds. Eight rounds are done. Two are left, at about two hours each: about 8 fresh seeds, few arms, one code review. **Round 9 is the last experiment. Round 10 must be one integrated tank worth watching through the glass, and round 9 has to choose what it is made of.**

Read only what is attached and the source file named at the end. Do not open `docs/emergence/ROADMAP.md`, `docs/emergence/JOURNAL.md`, `docs/emergence/SCAFFOLD.md` or other files under `docs/emergence/rounds/`: they hold earlier opinions about what to do next, and your answer is wanted without them. Nothing enforces this but your word. The attached results page and observation note were written by the author of the worlds; treat their numbers as evidence and their readings as one opinion. You have not been told what anyone else proposes, or what the author leans to.

## What exists

**The water.** A 13 by 7 by 6 grid of cells with sun, tide, heat, currents and seasons driven from outside. Matter is closed and counted exactly in integers. A tank holds about 4,300 units of matter and 150 to 350 bodies. A tank day is 960 ticks.

**A body.** A quantity of oil at a point. Its width is 16 times the cube root of its oil. Its mouth is an inherited share of that width, 1 to 12 sixteenths. A mouth swallows whole anything no wider than itself and no narrower than half of itself. It divides in two at an inherited adult size (8 to 120 units, mutating in steps of 2) and starves below a quarter of it. It steers by five inherited weights on four senses (loose food, narrower bodies, wider bodies, up) and a wandering heading. Each inherited number mutates by one step with a chance of 1 in 16 at a birth. Nothing ages.

**Veer's world (round 4; `inert` in the model).** Thirty rooted plants at fixed sites turn sediment into one-unit particles, 16 wide. A form that sips particles and a larger form that swallows the sippers arise in every tank. Both lasted 1,200 days with mutation on in 12 tanks of 12 (ten of each on every one of the last hundred days), and the hunters lasted 400 days with mutation off in 11 of 12. Chasing and fleeing did not evolve; a dive toward the food did.

**Bask (round 6).** No plants and no particles. The part of a body's surface that is not mouth catches light and turns spent matter in reach into oil. Every tank lives unfed. Wide eaters appear in every tank within fifty days and are lost: ten of them on every day from 451 to 550 in 0 living tanks of 16.

**Bud (round 7).** Bask with the split at division inherited. Tanks went back to dividing nearly in half. No third way of living.

**Stay (round 8, attached RESULTS-r08.md).** Bask copied on day 150 with mutation stopped in one thing at a time. By the plan's rule nothing was named. Counts that stand: a living tank kept its eaters in 0 of 8, a copy with mouth and adult size both held still in 6 of 8, the fully stopped copy in 4 of 8.

**A look on two development seeds (attached observe-r09.md).** Not a panel. It shows that the founders' mouth of 11 sixteenths is the narrowest that takes a particle at every size a founder lives at; that in Veer's world every mouth stays at 9 or more after 600 days, so its two forms differ in adult size and not in mouth; that founders with a mouth of 6 die wherever there are plants; that plants and light together (an arm the model has, never panelled) stays alive with most bodies on a mixed diet and its wide eaters dwindling; and that Bask from a mouth of 6 made no eater in 600 days.

## What has failed to give two lasting ways of living, in order

A second element (round 2). A mouth that takes what fits (round 3: two forms arose, tanks emptied). Inherited steering (round 4: the forms lasted, with or without it). Holding on and biting (round 5: cost the tank its hunters). A mouth that costs light (round 6). An inherited size of young (round 7).

## What has not been tried, from earlier councils

Sails that drag. Lift that falls with size. A ceiling on light for thick bodies. A jaw that grows with the body by an inherited rule, in place of a fixed share. A higher top to the mouth's range. Particles of more than one size. A drawing layer that changes no rule and shows anatomy: outline from thrust, jaw from gape, skin from diet.

## Your job

1. **Say what round 9 should be**: the one thing you would build or test, on which base world, with which control, and the result that would make you drop it. It may be a new mechanism, the removal of something supplied, or a head-to-head of candidate tanks. Be concrete about rules: what is inherited, what is conserved, what a body can and cannot do. Keep to what one person can build, review and run on 8 seeds in about two hours.
2. **Say what round 10's integrated tank should be made of** if round 9 comes out as you expect, and if it does not. Name the base world you would stake it on today.
3. **Say what a viewer should be able to see without an overlay** in that tank, and what in the drawing would have to change for them to see it.

Constraints: a working browser tank a person can watch; exact integer matter accounting; deterministic replay; no fitness function, no species table, and no rule that names a diet or a depth; a control in which the new thing cannot act; a way of living counts only if it lasts with mutation on and its copy lasts with mutation off. The tank can be copied at any tick and a copy changed. Still supplied in every world: the fit rule and its half; the mouth's range; one size of particle; thirty plants at fixed sites (where there are plants); the rule that lit surface makes oil and its yield (where bodies catch light); the cost of living and of thrust; the four senses; where a newborn appears; founders' numbers.

Source file you may read: `apps/lab/src/emergence/r08/model.ts` (the world, with every arm named above).
