# council-visual · Claude Opus 5.5

**Why the reference is worth watching**

- **You can read the strata at a glance.** Shrimp sit on the sand, grazers in the ribbon tops, schools and jellies in open water. The tank's depth reads as a set of addresses (day-open).
- **Each kind has a different silhouette and gait.** The needle-shaped schooling fish, the deep-bodied grazers, the long hunter, the bell and the crawling shrimp stay distinct even when they overlap (feed-8s). The silhouettes come from the label, but they promise something real: shape tells you how something lives.
- **Things happen to watch.** Food falls, the hunter passes through a school, and dusk dims the tank.
- **Weaknesses:**
  - `night.png` is lit like full day, with the same light shafts, so night isn't visible there.
  - The hunter overlaps grazers and nothing happens (night, follow-grazer).
  - No body ever looks hungry, old, pregnant or different from its siblings, so nothing hints at a history.

**Proposal: draw anatomy only from physical state**

`drawAnimal` would take one small vector computed from the body's integer state. It would never read the genome or a kind label for these traits. Each term below is a slow running average (half-life about one tank day) so shapes change as the animal grows up rather than flickering.

| Drawn feature | Computed from | Why it is honest |
|---|---|---|
| **Body tint** | The share of the body's matter that came from leaf, mote, waste or flesh. Each unit carries its origin as a tag, and the tags are conserved with the matter. | Matter is closed, so a body is literally what it ate. Leaf eaters turn green, detritus eaters brown, flesh eaters red. |
| **Mouth angle** | The average height of food relative to the body at the moment of each bite | Upturned mouths mean surface feeders, underslung mouths mean bottom feeders. This follows diet and depth together, so simply sitting at a depth doesn't change the face. |
| **Mouth gape** | Average bite size divided by body mass | Separates grazers that take small bites from engulfers. |
| **Elongation and tail fork** | Distance travelled per tick, weighted by what moving costs | Cruisers become long with a forked tail. Animals that hold station become deep-bodied with broad pectoral fins. |
| **Eye size** | Average light where the body has been | Animals that live in shade or are active at night get large eyes. |
| **Countershading** | Average height | This is the only feature that depth alone sets, and it's deliberately faint. Cheap depth (the Soft Roam failure) should not look like a niche. |
| **Girth and belly** | Stored reserve relative to body structure | Starving animals look sunken; animals near reproduction look swollen. |
| **Wear** | Age and bites survived: scars and ragged fins | Shows that time has passed. |
| **Stripe and spot pattern** | A hash of the genome | Shows only family resemblance, never ecology. A viewer sees kin; ecology shows through the features above. |

**Rules**

1. **Ecological features can't read genes.** A gene can only change behaviour, and the anatomy shows what that behaviour did. This avoids the "evolved a dial we wrote" failure.
2. **Twin check.** Clone one genome into two very different spots in the tank. After a few days the two clones must look different.
3. **Match the drawings to the measure.** Cluster bodies by the drawn vector and compare the clusters with the guilds from `tools/niche.ts`. If the guild count rises but the drawings stay alike, the visuals are hiding something. If the drawings split but the guild count doesn't rise, they are exaggerating.
4. **Map each number to a visible range.** For example, mouth angle covers ±35° and tint is a blend of three colours. Fixed ranges keep a near-generalist tank honestly uniform instead of stretching small differences into rainbows.
5. **Explain it in the Field guide.** Replace species names with readings like "Green, underslung, deep-bodied: eats leaf tips low in the plants," generated from the same vector.

**Cost:** eight integer averages per body, updated when it bites or moves, plus a 24-byte descriptor per body. That stays small at several hundred bodies at 12 ticks a second. Replay is untouched, because rendering reads the state and never writes it.
