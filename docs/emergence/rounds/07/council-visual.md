# council-visual · Claude Opus 5.5

**Seat: visual design and aquarium experience**

**Why Shallows is worth watching** (day-open)
- **You can tell bodies apart by shape before colour.** There are four outlines: a tall banded disc, a torpedo, a bell, and a slim schooling fish. Each differs in proportion (height against length) and in how it moves.
- **Each kind holds a layer.** Bells sit high, schools in the middle, discs low, shrimp on the sand.
- **Few large bodies over many small ones,** with saturated orange and blue against the teal water.

**What the Bask frames show**
- 605, 601 and m6 are 150 to 300 copies of one translucent green dome, about 20 px each. Fill alpha is 0.72, so the water bleeds through. Girth only varies from 34 to 48, which is too little to see. Width only varies about 1.6× across bodies of 13 to 48 oil. A mouth difference is a few pixels.
- The eaters in 605 differ only in hue (brown), and you have to hunt for them.
- The Veer frame (shadow-510) reads better. Red, larger hunters stand out from yellow sippers, and the trails show motion. That still separates them on one channel only.
- So bodies do differ, but the differences are drawn too small and almost all in hue.

**Proposal: draw anatomy from what a body has done, not from its genes**
Each feature is a smooth, monotone map from a measured quantity, widened so differences that exist reach the silhouette:

1. **Proportion ← how hard it swims.** Average thrust over its life (`work`, `swum`) sets length to height. A drifter is a 1:1 disc, a sprinter a 4:1 torpedo. Today's 48→34 girth range becomes roughly 70→25.
2. **Head and jaw ← gape × how often it swallows bodies.** The gape stays to scale. A body that has actually swallowed bodies gets a deeper, hinged jaw. A wide gape that never caught anything stays a plain blunt head, which tells potential apart from use.
3. **Fin area ← light actually caught,** summed over its life, not the inherited lit share. A narrow-mouthed body that dove into the dark loses its glowing sail. This would split 605's "green everywhere" into surface baskers and deep ones.
4. **Belly ← the meal it is holding.** A swallowed body is a third to half of the eater's oil and stays in it about ten ticks per unit. Draw that bulge to scale: it is the one eating event a viewer can catch in a still.
5. **Opacity ~0.95 and full saturation for lived colour.** Keep the inherited `mark` bands for kin, but faint.
6. **Pitch ← vertical velocity.** A diving body points head-down.

**What an author still chooses**
Six channels and their ranges. These decide how legible bodies are, not what happens: `look.ts` writes nothing back into the simulation, so the same hash and the same outcome hold. No channel has a threshold, so the drawing cannot create a kind that the numbers do not hold. A third way of living, such as a slow, blunt, unlit scrap-grazer on the sand, would get its own outline from these existing maps with no new rule.

**How to test it without a species label**
- Freeze stills on day 300 and at the end. Give people the outlines with the colour removed and ask them to sort the bodies.
- Score their groups against the panel's ring classes (light share, body share). Agreement well above chance counts as "seen through the glass".
- Separately, cluster the six-number anatomy vector without labels. The number of clusters could come out as one, which makes it a real count.

**Scale**
Keep size to scale against particles, which is honest. Add a follow-cam loupe at about 3×, since the 13×7×6 tank with 300 bodies will never read at full frame. Shallows reads because it shows about 30 large bodies, not 300 small ones.
