# plan-opus · Claude Opus 5.5

# Round 01 · Ballast plan: experimental review

**Verdict:** the plan is honest about depth, but diet is supplied the same way. Rule 4 makes what a body can eat a step function of bone. Rule 6 makes bone track `frame`, so diet is effectively a gene again. Rule 3 then sends each body to whatever it can bite nearest, and food types sit at different depths. That means "diet with depth ignored" still mostly measures depth.

**Smallest decisive revisions, in priority order**

1. **Split `free` into two arms.** As written, `free` switches off rules 4 and 5 together, so you can't tell which one carries a result. Add `weightless` (bone gates biting but adds no weight) and `ungated` (bone adds weight but anyone can bite anything). Claim diet differentiation only if `evolve` beats both arms.

2. **Report how nested the diets are.** Bodies with more bone can bite everything softer bodies can, so access is nested by construction. That predicts a ladder, or a single high-bone generalist, rather than distinct guilds. Add a nestedness index (NODF) on the eater × food matrix. A perfectly nested ladder should not count as differentiation, however high the guild score.

3. **Replace `clone` as the main null with a `standing` arm.** Founders with no bone can never bite a leaf, so `evolve` beats `clone` by construction. In `standing`, seed the founders uniformly across the reachable `frame` × `adult` range and switch mutation off. If `evolve` is within the interval of `standing`, the result is environmental sorting of variation, not evolution.

4. **Drop the garden diet correlation as evidence of heredity.** Rule 3 has no food preference, only "nearest food it can bite". A garden diet is therefore bite capability, which is bone, which is the genome, so the correlation is guaranteed. Rely on the scaled variance against `mark`, the `shuffle` comparison and invasion from rare. If a garden test stays, neutralise buoyancy and make every food type equally available.

5. **Say how the development seeds may be used.** Constants such as the leaf hardness, the 3× bone weight, K and the ¼ leak can each quietly create the result. Tune seeds 1 to 4 only for persistence and population size, never for guild scores, and freeze the constants in the commit before the panel runs.

6. **Report firsts against the hardness threshold.** The first leaf bite is the moment bone count first exceeds leaf hardness. Give its tick next to the earliest possible crossing under drift alone. Otherwise the timeline shows a dial reaching a value.

7. **Check the visuals against `clone` and `standing`.** Tint, mouth angle and tail all come from a body's history, so clones will look different from each other too. A viewer-visible difference counts only if it exceeds the same anatomy measures in those arms.

**Main risk of a uniform equilibrium:** body hardness is bone + 1, so armour and biting escalate together. Expect either an arms race toward maximum bone or one mid-`frame` winner. Pre-register which you predict and what it would mean.
