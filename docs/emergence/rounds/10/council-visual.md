# council-visual · Claude Opus 5.5

## Visual design and aquarium experience

**What makes veer-905 day 500 worth watching**

- **There are two layers you can read without the rings.** Red, blunt-headed bodies sit in a row under the surface, and an amber school sits in the plant bed. A trickle of yellow particles links the two. A viewer can see the tank's structure in about five seconds.
- **Moments of action.** A swallowed body going down, and the clumps where a red body sits among amber ones (top right, centre) are the frame's focal points. They are the only places where something happens.
- **What weakens it.**
  - The surface strip looks like a row of stickers.
  - Amber sippers are close in colour to amber scraps and yellow particles against the teal.
  - The striped tail mark grabs more attention than diet does.
  - With rings on, the bed becomes clutter: about 60 amber circles hide the fish.
- **The mouth no longer tells anyone apart.** observe-r10 shows median mouths end at 12 in both ways of living. A head drawn as tall as its gape now looks the same on hunters and sippers. What really differs is adult size (about 40 against 20) and history. The anatomy has to draw those.

**Anatomy computed from physical state** (rendering only, no rule changes, no thresholds, so there is never a hidden species switch)

| Drawn feature | Computed from | Why it separates ways of living |
|---|---|---|
| Length | cube root of oil (keep) | true scale |
| Girth and belly | oil ÷ inherited adult size, from a quarter to one | Lean means close to starving; plump means close to dividing. Near one, the waist pinches toward the coming split. Hunters swing between gorged and lean; sippers stay steady. |
| Jaw | lifetime share of kept oil from bodies → heavier lower jaw and a darker lip line, smooth from 0 to 0.5 | A hunter's history shows as shape, not only colour, so it still reads where colour fails (deep water, small bodies) |
| Gill rakers or barbels | share of kept oil from particles | A sipper's equivalent, giving each way its own part instead of "red vs not red" |
| Tally notches on the dorsal fin | count of bodies swallowed in its own life, up to 5 | Shows predation history at a glance, a record not a label |
| Gape opening, animated | 0 to 1 by how many neighbours currently fit its mouth window | A hunter near prey opens its jaws; a sipper among particles opens and closes softly. Behaviour drawn from live state. |
| Eye size and pectoral fins | absolute values of the inherited sense weights | Bodies that steer strongly toward other bodies look alert; drifters look smooth |
| Flinch | inside some larger body's mouth window → paler, tail raised | Lets a viewer see a chase start before the swallow |

Then shrink the tail mark to a thin band, and push particles toward white so diet colour stands alone.

**What this should be checked against** (a measurement for the panel, not a rule): compute these features for every grown body in the window and test whether a nearest-centroid split of the drawn features alone recovers the diet labels. Agreement of 80% or more on 6 of 8 tanks would let the page say "you can tell them apart by eye". Report it per seed.

**The tank page**

- **Default:** a living tank with no rings, plus a "first swallow" clock and a running hunter count.
- **Controls:**
  - mouth-9 founders beside mouth-11 founders, same seed, side by side
  - mutation off, which forks a copy of the current tank
  - scrub back to the day the first hunter appeared
- **Rings:** show them only on hover or as a filter, never all at once.
- **What it must not claim:** that hunters are a species, or that they "evolved to hunt". Diet labels are a reading of history, and the shapes are drawn from history.

**Held for the next programme:** a higher top to the mouth's range, so heads could differ again.
