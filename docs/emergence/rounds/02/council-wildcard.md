# council-wildcard · Claude Opus 5.5

# Wildcard seat: make predation fall hardest on the common type

**The premise I'd challenge.** The natural next step is to add a second resource or a cost to processing food, so that bone stops being a ladder. I think that only moves the problem. Two specialists then coexist only if the author sets the processing cost inside a narrow band. That is the "balance point picked by hand" that the constraints call tuning.

There is a deeper issue. In round 1 every food became oil and nothing else limited growth. Theory gives one stable type per limiting factor, so one winner was the expected result, not bad luck. A bigger tank won't fix it either. All four long runs converged on bone 5, which looks deterministic, not like drift in a small population.

**The other limiting factor is already in the tank: the bodies.** Round 1's bite rule is a ladder too: more bone and twice the mass beats less. Ladders have one top.

**Single change.** Replace the ladder with a window. A body may bite another only if it has at least twice the mass and their bone shares differ by at most *w* steps. Drop the "more bone" requirement.

- Whatever bone type is common faces the most biters, and the biters are its own kind.
- A mutant a few steps away escapes most of them. Rarity pays, which is the negative frequency dependence that mutual invasion needs.
- Bone already sets depth and whether a body can eat leaves. So a split in bone is a split in how a body lives (height, diet, who it can bite), and you can see it in the tank. It is not just a label.
- No diet or depth is named. Where the split falls comes from the population, not the author.

**What the author still chooses.** The window *w*. It roughly caps how many types fit in the bone range (about range ÷ *w*). It does not decide whether a split happens or where it falls. Report it as a cap.

**Controls that would make this clearly better than the resource plan:**

1. **`tag` arm:** the window is keyed on the unread gene instead of bone. That should give label polymorphism with identical diets. If `tag` matches `window` on diet-by-type, the method has only made labels, not ways of living.
2. **`ladder` arm:** round 1's rule. This is the baseline with no split.
3. **`wide` arm:** *w* larger than the bone range. This should collapse to one type.

**Pass looks like:**

- Two or more bone peaks in at least 10 of 16 unseen seeds, still present at day 417. That is the duration test round 1's split failed.
- The peaks differ in height and diet-by-type beyond `tag`.
- Mutual invasion: at least 3 replicates per direction and 20+ invaders placed at the resident's depth, each type growing when rare above same-type invaders.

**Risk and what to check first.** In round 1, flesh was 9% of intake. If bites cause too few deaths, the frequency dependence will be too weak to matter. Before the panel, measure the share of deaths caused by bites in `evolve`. If it is under about 20%, make biting easier, for example by lowering the twice-the-mass requirement. Do not add a second resource.

**Why this approach.** It tests whether the residents themselves can be the niche axis. A resource-based design can't test that, and if this works, the variety grows with the population instead of being set by the author's list of foods.
