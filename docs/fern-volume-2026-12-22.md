# Fern in a volume: first look (22 December 2026), and a frond (23 December)

Label: **Explored, by eye, seeds 1 to 3.** The owner has seen the coral film and said this is what they had in mind. Only an agent has watched the frond.

**Yes to free-flowing form in 3D.** The first day gave coral, the second a frond (next section). Flat Fern's chemistry, grown in a box, makes one continuous body: a spore sends
out fingers that branch, fold and join until the box is full. It looks like coral. With half the food it stays smaller and a cut
through it shows leaflets either side of a midrib.

Hoped for: "one spore grows into a smooth, folding, branching form you can turn and cut open". That can be seen. Not hoped for and not seen:
a small frond repeated inside a big one. Flat Fern never drew that either.

The bead version (draft PR #256) was a different thing: bonded cells growing by an inherited plan.

## The frond (23 December)

**Yes, a frond, when the food has a shape.** Hoped for: "one spore grows up toward the food as an open, smooth, branching frond you can turn and
cut open". It does climb, it is smooth, and a cut shows a midrib with paired, slanting leaflets, about ten pairs by step 6,000. **Only half open:** the
leaflets are free along the edges, but a thin skin joins them on the two faces, so the full fern shows once it is cut. Leaflets carry no smaller leaflets.

Two changes, both only on this page:

- **Food from one side.** The box is tall, the spore sits near the foot, and the food rises from 96 a cell at the foot to 384 at the top. It lies in an
  upright sheet (12 cells thick; 8 on the coarser grid). Only the starting water differs: nothing is added later, so matter stays closed.
- **A finer grid.** A cell senses twice as far with the same number of reads: one extra pass smooths mass over the nearest cells, then every second cell is read (`stride` 2).
  The frond senses 12 cells away, the coral 6.

What the food's shape does (seed 1, by eye, about 30 short runs on the coarser grid):

| Food | Form |
|---|---|
| Fills the depth, rising 24 to 48 | A solid cone of nested sheets round a midrib. Cut, it looks like a leaf |
| Upright sheet, rising 96 to 384 | The frond: tall and narrow |
| The same sheet, 192 to 384, looser tissue | A sea fan: as wide as it is tall |
| Leaner (72 to 256, or a sheet 4 thick) | Stunted: a bare stem with a few leaflets at its foot |
| Walls close against the sheet (depth 16) | Tissue coats both walls: a slab with fern veins inside |

**How much of the fern is ours?** The flatness and the upward growth come from where we put the food. The midrib, the pairing, the slant and the spacing
come from the chemistry: nothing in the rules mentions them. Seeds 2 and 3 climb as far as seed 1 in 4,000 steps, on the coarser grid.

The box's top and foot are joined, so a root that grows far enough down comes out in the rich end. It did by step 6,000 on the coarser grid; the barren
water below the foot is now half as deep again, which puts that off. It is not a wall.

## What it is

The settings here are the coral's; the frond's changes are above.

The first jar's 3D rules (`packages/sim-ref/src/step3d.ts` and its GPU twin), with these differences. No file of that engine is edited:
the CPU version is a subclass, and the GPU version rewrites three shaders on their way to the graphics card.

| | 3D jar | Here | Why |
|---|---|---|---|
| Light | From above, shaded | The same everywhere | Flat Fern is lit evenly |
| Hold (polymer slows tissue) | None | As on the flat page, K = 8 | It keeps old tissue where it grew |
| Sensing distance | 3 cells | 6 | It sets the width of every finger |
| Blur (`spread`) | 8 | 1 | See below |
| Pull (`dtQ`) | 51 | 204 | See below |
| Wanted density (`mu`, `sigma`) | 154, 24 | 120, 80 | At flat Fern's 60 the tissue is too thin to feed itself |

Box 96 by 96 by 64. x and y wrap round; top and bottom are walls. One ball of radius 6, mean 256 a cell, food 64 a cell. Nutrient spreads at 50, as on the flat page.

## What we saw

- **With the jar's own blur and pull we saw only lumps**, sometimes with nested shells inside, in 22 settings of food, hold and density. Ribs, lobes and
  fingers came when the blur was cut to 0 or 1 and the pull made four times stronger. Cutting the blur alone left a ball (two settings); at blur 2 with the
  strong pull the ribs were mostly gone. Our reading, not tested: a denser spot must pull in its surroundings faster than the blur spreads it, and that is
  harder in 3D and at a shorter sensing distance.
- **Food decides how open and how large.** At 64 a cell, 67% of all matter is bound in tissue (biomass and polymer) by step 2,000 and the body meets the walls. At 32 it is a
  ribbed body about half the box wide.
- **Hold does not make the pattern here; it keeps it.** Without hold the fingers still form, but the heart dissolves behind the growing edge and the outer
  walls follow the grid. With hold the first fingers are still there at step 6,000. On the flat page hold was what made the patterns.
- **Then it is full, but not still.** Bound matter levels off (90% at step 4,000, 91% at 6,000) while the tissue keeps rearranging: of the thick cells at
  either step, 73% are thick at both.
- **Seed 2** grows the same kind of body with different fingers.

## Limits

- The settings were found by looking for something handsome in about 50 short runs, so "it works" means at these settings.
- **The grid shows.** Fingers prefer the grid's own directions, and smaller bodies have a diamond outline.
- The coral, fins and ribs setups have fingers 3 to 5 cells wide, so they are drawn with few cells. The fronds use the finer sensing.
- A world may hold 2^26 matter in all, so a much larger or finer frond would have to be fed less.
- Copying errors run at the jar's own rate and nobody looked at heredity here.

## Checks

Matter was exact at every look. The GPU and CPU versions agree bit for bit for 60 steps in seven settings: one of them coral's,
three with the finer sensing, two of those with rising food in a sheet (`experiments/fern-volume/twin.ts`: small boxes, a smaller founder and many more copying errors). Energy is checked on the CPU version only. Tests: `apps/lab/test/fern-volume.test.ts`.

## Watch it

`pnpm dev`, then `http://localhost:5173/fern-volume/` (development only, needs WebGPU). Pictures and film: `experiments/fern-volume/look.ts`.
