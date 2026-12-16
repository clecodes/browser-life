# council-visual · Claude Opus 5.5

## What makes the reference worth watching

- **Depth carries meaning.** Light shafts fade toward the sand, so how high a body swims reads at once as a way of life. At day 208 the eye picked out "bottom-dwellers and midwater swimmers" before any number did. Ring colouring later confirmed it.
- **The food web shows on screen.** Grazed plants in `evolve` are thin next to the lush beds in `clone`. Bloom particles float as yellow dust, and you can see bodies clearing it.
- **The failures are visible too.** In `clone`, bodies press into a one-deep line under the surface and overlap like a film strip. Bodies without extent look wrong, and viewers notice.

**What's weak:** every body uses the same fish sprite. Stripes and roundness vary slightly, but the light and heavy types in seed 101 needed coloured rings to tell apart. That means the drawing isn't carrying the state. A viewer should never need a legend to see what the physics already separates.

## Anatomy computed from state (each part reads one real quantity)

| Drawn feature | Source in state | Why it separates ways of living |
|---|---|---|
| Body length and girth | total mass (oil + bone), area proportional to mass | Mass decides who can bite whom, so size should look like the threat it is |
| Translucent pale belly (float bladder) | oil ÷ mass | Floaters look like balloons and sinkers look dense, and this is the buoyancy force itself |
| Dorsal plates or ribs, one per bone unit | bone count | Bone is armour and jaw; counting plates makes the bite ladder visible |
| Jaw size, in 3 steps | which bite thresholds the body passes right now (particle / leaf / body) | Shows capability straight from the rule, not from the genome |
| Gut tint | rolling 4-slot count of where the last bites' oil came from (bloom, leaf, scrap, flesh) | Diet is the round's score, so show it |
| Fin span and tail beat rate | pace gene and current speed | Cruisers versus sitters |
| Pose | vertical velocity and contact with the sand | Sand-dwellers lie belly-flat, hoverers stay level, sinkers tilt nose-down |
| Growth stage | oil ÷ adult size | Juveniles have big eyes; near splitting, a waist pinches in at mid-body |
| Starvation | oil approaching ¼ adult | Ribs show through a shrunken belly |
| Scars | count of bites received, fading over days | Prey look scarred |

**Rules:**
1. The renderer never reads a cluster ID or uses hue for lineage.
2. The unread gene should be drawn as a neutral fin speckle. Viewers can then watch drift happen next to selection, which works as a built-in visual control.
3. The gut tint needs a 4-integer diet tally per body. It's cheap and should go in the hash so replays draw the same thing.
4. Drawn size must match a real collision radius. Otherwise the surface line and stacking against the glass will keep looking broken. I recommend round 2 give bodies extent.

**Caveat on gut tint:** colour by diet will also paint *clones* by depth, which is the same position-not-kind trap the guild measure fell into. The visual test should mirror the numeric one. In `clone`, tint changes smoothly with height. A real split shows **two tints and two plate counts at the same depth**. Ship a side-by-side `clone` view so viewers can calibrate their eye.

**Author-chosen:** the mapping scales (plates per bone unit, girth curve, tint mix). These affect what can be seen, not what happens, as long as rendering stays outside the simulation step.
