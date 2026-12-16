# council-ecology · Claude Opus 5.5

# Ecology seat: shade that takes light

**World:** Bask. **Change:** light becomes a resource that bodies use up. It stops being a field that every body reads in full.

## The rule

Each tick, each water column gets its sun from above. Going down the column, each body takes a share of the light that is left. That share is the cross-section of its light-catching surface divided by the cross-section of the cell, capped at one. The body below gets what remains. Catching works as in round 6: the chance per tick scales with the light that reaches the body times its lit surface, and each catch still needs one unit of spent matter within reach. Shade that the body does not use still counts, because the surface is opaque. That is one new channel and no new food. Light is not part of matter accounting, so the integer conservation is untouched.

## Why one generalist can't win

This is the classic opposing-gradient setup from plankton ecology, where light and nutrients run in opposite directions down the water (deep chlorophyll maxima). Light comes from the top and is used up there. Spent matter pools low (93–95% of matter sat in bodies in tanks that went down). A body has one depth and one sail:

- A body at the surface has full light but little matter.
- A body on the sand has matter but sits under everyone else's shade, so it needs a large sail and gets a weak rate.
- A body in the middle gets less light than the top layer and less matter than the bottom one.

Today light is about 50× surplus, so shade changes nothing and depth is a single trade-off with one winner. That fits 1 of 8 kept eaters and one way winning.

## What a viewer would see

- A bright, thin layer at the surface.
- A visible shadow under it, drawn from the real remaining light.
- Pale bodies with large sails on the sand.
- Wide bodies without sails crossing between the layers.

Depth, sail and size are all readable without the ring.

## What it removes and what it keeps

- **Removes:** the supplied assumption that light is unlimited and free of competition.
- **Keeps:** the lit surface, the yield, the spread of spent matter, the mouth rules and the identical founders.

## Author choices

1. **How dark a body is.** I'd set it fully opaque and derived from geometry rather than tuned. It decides the outcome: a weak value reproduces the control.
2. **Sun strength.** Unchanged from round 6, but it now matters, because it sets how many layers of bodies a column can feed. A pre-panel check should confirm that a full surface layer takes most of the light.

Nothing names a depth or a diet.

## Experiment (32 tanks, 800 days, seeds unseen)

| Arm | What it is |
|---|---|
| `shade` | The new rule. |
| `bask` | Control: identical, but shade is drawn and not counted. |
| `shade-frozen` | Copy of `shade` at day 300 with mutation off. |
| `shade-thin` | Copy of `shade` at day 400 with the rarest cluster cut to 5 bodies, to test return from rarity. |

**Pre-stated count:** at least 10 bodies in each of three clusters. Lineages are grouped by median depth, mouth band and inherited weight for swimming up, with the clusters defined before the panel. All three must be present on every one of the last 100 days in at least 5 of 8 `shade-frozen` tanks, and in at most 2 of 8 `bask` tanks.

## What proves me wrong

- **No split:** depth is single-peaked in `shade`, as in the control.
- **Not inherited:** bodies split by depth but their inherited numbers for up do not differ between layers, so where they sit comes from the currents.
- **Not kept:** the layers collapse in `shade-frozen`.
- **Head start only:** one layer's shade pre-empts the other, and which layer wins changes from seed to seed. That would be a priority effect, not coexistence.

My honest risk is the last one. Shade hits the competitor's limiting resource, so stable coexistence is not guaranteed. A null result would still settle whether partitioning by depth is available in this physics at all.
