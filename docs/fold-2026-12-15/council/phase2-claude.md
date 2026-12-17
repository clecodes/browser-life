# Phase 2 council, Claude seat

## Q1. Separation: wall beads climb the food gradient

**Rule.**
1. If `kTaxis > 0`, after `bondForces` each W bead adds `fx += kTaxis*gx`, `fy += kTaxis*gy` (slot order).
2. `g` is a central difference of 3x3 block sums of the integer `food` grid, divided by `2*cell`; edges clamp. Only `+ - /`.
3. Every bead on a ring feels its own cell's field, so the ring drifts as one piece (internal stretch and bend sum to zero). Grains are untouched: the existing `gap` limit and wall-bond repulsion make the wall push its own contents along.
4. Sisters sit on food they have eaten, so the gradient points away from the clump and they spread. Lines then follow the drifting lit patches (waste back to food) and meet there.

**Dials.** `kTaxis` (start ~0.002), `taxisSpan` (block radius, 1 or 2), `taxisMax` (clamp on |g|).
Read-only on food, so the ledger is exact. O(n). Off: no phase and no extra draws, so digests are unchanged.

**Prediction.** This is a precondition more than a selector. Mixing index (share of a body's neighbours within R from another founder line) rises. G_WALL still moves. The one other byte I expect to shift is G_KB upward: stiff rings carry their contents, floppy ones lag and fold in place.

**Falsifier.** `kTaxis < 0`, and a gradient read from a cell shifted far away (same magnitude, unrelated to the body's surroundings). If mixing rises as much, the cause is drift noise, not food.

**Likely failure.** The whole clump drifts as one unit to the patch and re-packs there, so lines mix only trivially. The integer gradient is also noisy; `taxisSpan` is the remedy.

## Q2. Shape matters: bodies shade their own light

**Rule.**
1. Each tick count live particles (W, grains, P) per food cell into `dark[c]`. O(n).
2. In `light()`, the conversion rate in cell `c` becomes `max(shadeFloor, rate / (1 + kShade*dark[c]/n0))`. The stochastic rounding is unchanged.
3. Waste dying inside a packed body is recycled slowly. Waste in open water, or around lobes and hairs, is recycled fast.
4. Food reappears mostly outside dense bodies. `growth()` takes food from the bead's own cell (line 1009), so a bead inside a packed labyrinth starves. A bead on an exposed face, a lobe tip or a hair does not.

**Dials.** `kShade`, `n0`, `shadeFloor`.
Only a probability changes, so the ledger is exact. Off is bit-identical.

**Prediction.** Run with G_WALL and G_GRAIN equal across founders. I predict G_GRAIN (filling growth, which makes the dark interior) falls by 8 or more against the twin, and the G_WALL rise is at least halved against the unshaded live arm. G_HAIR should rise, because hairs reach lit food outside the body.

**Falsifier.** Shading read from a far-offset cell, and `kShade = 0` on the same founder draws. If G_GRAIN falls equally under the offset control, the effect is just less total light.

**Likely failure.** The cheap escape is to shrink: fewer grains and beads per cell, which reselects G_WALL and G_GRAIN in a small body. Or waste diffuses away faster than it is converted, so shading is too weak to see.

## Build first: Q1

Q2 needs lines that meet. Without that, "shape wins" cannot be told apart from "the founder sat in the lit patch", which is what S5 showed. Q1 is one phase and one dial. Q2 should wait for a mixing index that has risen on calibration seeds 11 to 13.
