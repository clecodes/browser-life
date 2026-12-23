# Fern in a volume: first look (22 December 2026)

Label: **Explored, by eye, seed 1 (and seed 2 once).** Only an agent has watched it.

**Yes to free-flowing form in 3D; not yet a fern.** Flat Fern's chemistry, grown in a box, makes one continuous body: a spore sends
out fingers that branch, fold and join until the box is full. It looks like coral. With half the food it stays smaller and a cut
through it shows leaflets either side of a midrib.

Hoped for: "one spore grows into a smooth, folding, branching form you can turn and cut open". That can be seen. Not hoped for and not seen:
a small frond repeated inside a big one. Flat Fern never drew that either.

The bead version (draft PR #256) was a different thing: bonded cells growing by an inherited plan.

## What it is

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
- Fingers are about 3 to 5 cells wide, so they are drawn with few cells. Finer ones need a longer sensing distance and a bigger box.
- Copying errors run at the jar's own rate and nobody looked at heredity here.

## Checks

Matter was exact at every look. The GPU and CPU versions agree bit for bit for 60 steps in four settings, one of them coral's
(`experiments/fern-volume/twin.ts`: a small box, a smaller founder and many more copying errors). Energy is checked on the CPU version only. Tests: `apps/lab/test/fern-volume.test.ts`.

## Watch it

`pnpm dev`, then `http://localhost:5173/fern-volume/` (development only, needs WebGPU). Pictures and film: `experiments/fern-volume/look.ts`.
