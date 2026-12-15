# council-wildcard · Claude Opus 5.5

# Round 9 · Wildcard

## The premise I'd challenge

Every eater the programme has counted may have been put there by the founders. Here is the arithmetic. A gape is `width·mouth/16`, and width is `16·∛oil`. So a body of oil *h* swallows another body only if that body's oil is at most *h·(mouth/16)³*.

- With **mouth 11** that limit is **0.325·h**. A founder about to divide (h = adult − 1) can swallow its own kin while they are starving (oil between adult/4 and 0.325·adult). The founders arrive able to eat bodies.
- With **mouth 10** the limit is **0.244·h**, and (adult − 1)·0.244 is less than adult/4. A body can never swallow a body of its own genome. It can still take a particle at any oil of 5 or more. Starvation is at 4, so it loses almost nothing.

The 6-against-11 comparison suggested in round 8 is confounded: mouth-6 founders die wherever there are plants. The clean line is between **10 and 11**.

## 1. Round 9: is the hunter made or given?

- **Base:** Veer's world (`inert`), the only world whose two forms have lasted.
- **Arms on seeds 901–908:**
  - `inert-11`: the baseline.
  - `inert-10`: the test.
  - `inert-10-frozen`: the control, with mutation off from tick 0. In it no body can ever eat a body, so the new thing (an evolved hunter) cannot act. If it has any wide eater, the arithmetic or the code is wrong.
  - `both-10`: cheap, and it was never panelled.
- **Rule:** count A as before. A form counts only if its copy on day 300 with mutation off also keeps it.
- **Before freezing:** check the 10/11 boundary against the model's integer `gape()` and `width()` tables at every oil from 4 to 120. The >>4 rounding could shift the edge. If it does, use the largest mouth that cannot take its own kin.
- **Drop it if** `inert-10` keeps hunters in fewer than 5 of 8. Then Veer's hunter is given, and the programme should stop claiming a predator.
- **Why this beats the obvious plan:** another new mechanism tested in Bask fights a tank that already loses eaters in 0 of 16 living tanks. This test instead settles whether round 10 can honestly say "nobody designed the hunter". Its control works by arithmetic, not by a stop.

## 2. Round 10's tank

- **If made:** Veer's world from mouth-10 founders. If `both-10` also passes, use that, because it has bodies through the whole depth and mixed diets.
- **If not:** don't claim two ways of living. Build `both-11` as one population that visibly splits by size and depth, and label the hunter as supplied.
- **Staked today:** Veer's world.

## 3. What a viewer should see

The goal is to see who eats what, without rings. Round 8 showed that the copies that pass count A can be the duller tanks to watch, and that in no copy could a viewer tell who eats what.

- **True size.** Draw each body at its real width. Veer's two forms differ in adult size, so a bimodal crowd should be visible at a glance.
- **A visible jaw.** Draw a wedge whose opening is the actual gape in world units, not the share. A wide gape is then visibly a hunter.
- **Diet as skin.** Tint each body by where its last ~200 ticks of oil came from: amber for particles, green for light, red for bodies. This is the "skin from diet" drawing layer.
- **Swallowing as an event.** Draw the prey being pulled into the mouth over the swallow time the model already has ("a mouthful takes time in proportion to its size"), then the hunter swelling.

Without the swallow drawn as it happens, no rule change will make predation watchable.
