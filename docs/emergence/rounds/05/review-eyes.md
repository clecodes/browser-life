# review-eyes · Claude Opus 5.5

## Eyes seat: round 5, seed 510 (and `nip` 504)

**What a viewer can tell without the text**

- **Day 1.** Pale bodies that all look alike, with long wavy trails. Every ring in the overlay is white.
- **`cling` days 100–200.** There are two kinds of body. Large orange-red ones swim in a row under the surface, and a few hang in open water. Small yellow-green ones crowd the weed. It reads as Veer: hunters at the top, sippers below.
- **`cling` day 400.** About three red bodies are left. **Day 900:** none. A dense school of one yellow-green kind runs from the surface row down to the sand. **Day 1400:** the same, but the frame is much darker, apparently a lighting change.
- **`shadow` 400/900.** Large red hunters are still at the surface and in mid-water, some of them several times the length of the small bodies. There are fewer bodies than in `cling`.
- **`weed`.** The tall grasses and leafy stems are clearly shorter and sparser than in any other arm by day 100, and the red coral shows through. No red hunters after day 100.
- **`any`.** Many hues (pink, violet, striped). Large dark-mouthed bodies sit at every depth, not just the surface, and uneaten yellow particles are scattered everywhere. Bodies bunch together in mid-water.
- **`nip` 504.** About 40 bodies of one kind, in small knots, under columns of uneaten particles. It reads as a stalled tank.

**Holding.** Without the overlay I could not pick out a single hold in any frame. Tethers look the same as the motion trails, which are everywhere and longer. The overlay adds nothing about holding either: it shows the inherited number, not what a body is doing. It goes white → lilac → violet from day 1 to day 900, which matches table D, and that is all it shows.

**Against the measurements**

- The loss of hunters in `cling` against `shadow` is plain to see and matches tables A/E (`cling` 510: last ten on day 809, last one on day 855).
- "Bodies on leaves as a second life": not readable from stills. The cropped plants *are* readable and match leaf at 30% of oil.
- `any`'s many depths and uneaten food fit food-weight 3.4 and large-mouthed median height 0.50. Flight cannot be seen in a still.
- **Compared with Veer:** `cling` ends as the duller tank, one kind of body and more of them. `any` is the only arm that looks new. `weed` shows a changed landscape. `nip` 504 looks dead.

**Most misleading: the "Who holds on" overlay.** Two problems:
1. **The `shadow` frame at day 900 is ringed lilac to violet nearly as heavily as `cling` at day 400**, so a viewer would infer holders in the arm where holding cannot happen.
2. **At days 100–200 the biggest, most saturated violet rings sit on the red hunters at the surface.** Ring size follows body size, so the hunters look like the holders. The tables say almost all holds were small → small (125,269 of 125,687).

Together with tethers that look like trails, the picture invites exactly the reading the panel rejects.

**Most honest: the hunters fading out of `cling`** (red at day 100 → a few at day 400 → none at day 900), shown next to the red hunters in `shadow` at day 900. It needs no legend and matches the 9-to-0 count.

**One improvement.** Give the `-hold` frames a *state* overlay instead of the genome ring:
- turn trails off;
- draw each current hold as a short, high-contrast tether;
- put a halo on its host, scaled by mouthfuls taken from it today;
- print the number of live holds in a corner.

Holds last about 92 ticks, so render a 1–2 second clip, or a stack of the last 100 ticks, rather than one tick. Keep the lighting phase the same across frames that are compared (day 1400 is darker).

Without these, the frames can show what holding *cost* the tank, but not holding itself.
