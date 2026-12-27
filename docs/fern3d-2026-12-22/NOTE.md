# A 3D fern: design note, nothing built (22 December 2026)

**Best-case sentence.** If this works completely, you will see one spore grow into a frond you can turn in your hand:
long and open where food is thin, short and tight where it is rich, and its daughters keep whichever form they inherited.

**Recommendation: grow it in the Soft Roam 3D engine, not in the lattice slab.** The first look there needs no new rule and
about one day. The slab needs a kernel edit before it can draw the first picture.

## What exists

| | Lattice slab | Soft Roam 3D |
|---|---|---|
| Rules | `packages/sim-ref/src/step3d.ts`, `packages/sim-gpu/src/shaders3d.ts` | `packages/softroam3d-ref`, `packages/softroam3d-gpu` |
| Has it got what makes a fern? | No. A slab refuses `polyPinK`, `abioShadeK`, `scales` and `shapeReach` | Partly. Cells are bonded, so a branch stays a branch. Each cell inherits a small growth plan, with copy errors |
| Holding still | Would need pinning in three directions | A `thrust: false` switch exists: nothing swims, though bodies still float, sink and get pushed |
| Uneven food | Needs a 3D version of this week's harness act | The same, for the water's food voxels |
| Drawing | `apps/lab/src/volume3d` (ray march, points, slices, skin) | The `/softroam3d/` page's own renderer |

`apps/lab/src/mycelium3d` draws a different world (particles that lay trail). It is useful for its look, not its rules.

## What October showed, and whether pinning or scarce food changes it

- The first grid ([the plan and its results](../3d-rung1b-plan-2026-10-23.md)) ran 180 worlds: all died, stayed sparse or
  carpeted. **Scarce food was then tried**, at 8 to 24 per cell, in 240 more. None passed. Fifty were sparse and shaded but
  had an empty floor; eleven were sparse and alive from top to floor but hardly shaded it. A 64-cube jar later filled from the top.
- **Those tests counted coverage, not form.** A cell with one unit of living matter counted as living. By that count the
  striped fern fills 85% of its tile by step 10,000 (seed 1, even food at 16, not stirred) and would have failed as a carpet.
  In the second grid almost 10% of all cells at most were dense, inside worlds that were 60 to 87% covered. So October ruled out its
  own three conditions together, on its grids. It does not show that no form was there: the readouts never asked.
- **Pinning might help.** In 2D it is what turned an even lattice or loops into stripes, fingers and spots, at the same food. It does not
  stop a carpet; it draws in it. In the slab nobody has tried it.
- **It might not.** Width follows the kernel radius. The slab senses 3 cells, so features would be about 3 cells wide in 8
  layers: closer to grain than to fronds. Radius 5 in a 64-cube would cost several times more per step.
- **Scarce food alone is not promising** in the slab. It has been tried, and what it drew was not looked at.

## The two routes

**Extend the slab.** Add `polyPinK` to the slab's flow (one factor per direction, CPU and GPU), new golden cases, and a
re-pin of whatever evidence seals those files. About 2 days to a first picture and 1 more to look. It keeps the first
jar's chemistry, and its likely result is this week's 2D patterns again, thicker. Slab cells
already inherit where and how strongly they gather (`mu`, `sigma`) and their controller, but not the kernel rings, so
inherited form might need a second new rule.

**Grow it in Soft Roam 3D.** Form is already inherited there, at an ordinary mutation rate, and it is made of parts that
stay joined. Two honest limits: a plan is a flat sheet that tilts with its body, so a frond would be flat (as a real one is)
and not a bush; and in 2D Soft Roam the authored Sierpinski body lost its edge cells to starvation, which is the same
danger here.

## The cheapest first look (about one day, existing keys only)

1. `thrust: false`, one founder with the existing `bush` plan (every cell branches; it never lets a
   daughter go) and one with `block`, food laid by the harness: rich on one side,
   thin on the other. Seeds 1 and 2. Half a day, most of it the harness act and its conservation test.
2. Watch it on a dev page and turn it. Does anything grow longer than it is wide, and does it last?
3. Only if it does: write a founder plan that branches and also lets daughters go, let plans mutate from it, then do this week's transplant (swap the food, compare the form).
   Half a day.

## What would sink it

- Outer cells starve before the inner ones feed them, so every body ends as a lump of a few cells.
- With nobody swimming, daughters pile up on their mothers and the tank fills from one spot.
- The two forms trade places when the food is swapped: the place makes the form, not the plan.
- The best plan is the same in rich and thin food, so there is only ever one kind.

Any one of these on both seeds is a no. **One warning is already on record:** with thrust off, the default tank ended its
year with 184 cells against about 4,000 (seed 11, [NOTE-6](../softroam-2026-11-25/NOTE-6.md)). Nobody looked into why. So
still bodies can live there, perhaps poorly fed, and the first look should start by laying food where they are. The days are estimates, not measurements.
