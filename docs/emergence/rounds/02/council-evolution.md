# council-evolution · Claude Opus 5.5

# Two elements instead of one fuel (ecological stoichiometry)

**Diagnosis.** Round 1 had one currency and one trait that only ever helped. Every food turned into oil, and bone could only add things a body could eat. When there is a single limiting resource and access works like a ladder, one best rung wins. That is competitive exclusion, and the world was built so it would happen. Coexistence needs each type to be held back by a different thing. It also needs each type, as it lives, to supply what holds the *other* back.

**Mechanism (local rules).**
1. **Bone becomes its own counted element.** Bodies no longer make bone by burning oil. Bone gets into a body only by eating matter that contains bone. Plants take bone up from the sediment and pass some into what they shed. Carcasses and scraps carry their own oil-to-bone mix. Both elements are still counted exactly in integers.
2. **Fixed body recipe.** The inherited bone share *s* sets what a body must hold to split: oil ≥ A and bone ≥ s·A.
3. **Surplus is excreted.** Whichever element a body has beyond its recipe leaves as a particle. Oil floats and bone sinks.

Steering, the bite rules, the plants and the physics stay as they are.

**The trade-off.** One recipe can't fit two supply mixes. Any ratio *s* leaves the body short of one element and wasting the other. Buoyancy creates a gradient nobody authored: oil collects near the surface and bone near the sand. A light-recipe body does best high in the water. A heavy-recipe body does best low, and its own bone weight already puts it there. Each type excretes the other's limiting element. Light bodies drop bone pellets that sink to the heavy ones. Heavy bodies release oil droplets that rise to the light ones. This gives each type the advantage when rare, which is the condition the invasion test looks for, without naming a diet or a depth.

**Removed:** oil and bone as one interchangeable currency, and the burning of oil into bone. **Kept:** the steering rule, the bite gates, splitting and death thresholds, and bone's weight.

**What a viewer sees.** Each body is tinted by its real oil-to-bone content. If it works, there are pale bodies in midwater and dark bodies on the sand, with pale specks sinking from the upper band and bright droplets rising from the lower one. You can see the cross-feeding happen.

**What the author still chooses.** Two numbers do: how much bone plants put into what they shed, and how fast sediment releases bone. They set *where* the supply ratio sits. Physics, not those numbers, creates the gradient. I would test three values. If a split appears at only one of them, it is tuning and I am wrong.

**Experiment.** Main test: mutual invasion on unseen seeds. Use 8 resident pairs, both directions, 3 replicates each, and invaders at 10% placed at the resident's depth profile. The baseline is same-type invaders.

Controls:
- `stirred`: mixing removes the gradient, so I predict one type.
- `hoard`: surplus is stored as dead weight instead of excreted, which cuts the cross-feeding, so I predict one type.
- `clone`.

**This would show I'm wrong:**
- Two types fail to invade each other in the main arm.
- They invade each other just as well in `stirred` or `hoard`. That would mean the gradient and cross-feeding are not the cause.
- Tissue ratio grouped by inherited type does not separate more than it does in `clone`.

A caveat from theory: with one well-mixed supply ratio, the recipe matching that ratio wins alone. The proposal therefore depends on buoyancy keeping two supply mixes apart. The `stirred` arm tests exactly that.
