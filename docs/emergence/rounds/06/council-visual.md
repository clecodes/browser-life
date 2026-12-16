# council-visual · Claude Opus 5.5

## What makes Shallows worth watching

- **You can tell the kinds apart in a thumbnail.** About 30 large bodies, and each kind has its own shape: deep banded discs, a long torpedo, slim schooling fish, bell-shaped jellies, shrimp on the sand. You tell them apart by outline, not by colour.
- **Each kind keeps to its own depth and moves its own way.** Schools sit high, the discs among the weed, the jellies drift, the shrimp crawl. The scene reads as layers.

**What the round-5 frames show instead.** They hold 250 to 490 bodies about 15 px long, all built from one boxy template. Trails clutter the water and a row of bodies lines the surface. In `shadow` the hunters stand out only by being red and bigger. In `any`, family colour makes the tank look varied, but the variety is only kinship. `nip-504` is the one frame where food shows, as uneaten dots.

`look.ts` already reads real state (girth from work, belly from fullness, colour from what a body has kept). But every one of those features changes a few pixels inside one outline, so at tank scale they disappear.

## Proposal: give each trait its own channel, and let measured behaviour set the outline

Each feature is a smooth function of a slow running average of the body's real state. Nothing has a threshold.

| Drawn feature | Driven by | Why |
|---|---|---|
| Outline: fusiform to deep disc; tail shape crescent to paddle | Running average of swim work and speed | Cruisers and loiterers then differ in outline, which you can read at 15 px |
| Eye position and belly shading | Average height in the water | A bottom-dweller gets eyes on top and a flat pale belly, as in nature |
| Jaw: tiny upturned mouth to long jaw with teeth | Gape, with jaw length weighted by the body share of its diet | Separates the mouth a body has from what it does with it |
| Sucker or hook at the lip | Fraction of its life spent holding | Makes a sitter like those in `weed` show up without tether lines |
| Body colour | Diet only | Exists already |
| Family | Fin edge and a small pattern only, never body hue | Stops `any`'s problem, where kinship looked like kind |

**Rules for this:**
1. **Use lifetime state, not genes.** The drawing should show how a body lives, not what it could do. Newborns start neutral and grow into a shape, so a sitter's free-swimming children look like swimmers, which matches the 47-of-15,614 finding.
2. **Make food visible.** Draw particles by where they came from (bloom, scrap, leaf), 1.5× their true radius. Briefly flash the meal colour at the mouth when a body feeds. Show a visible gut load.
3. **Fix readability at the glass.** Turn trails off by default. Offer a "lens" that follows one body at 4×, so outlines can be read. Keep sizes to scale.

## Check that the drawing does not invent kinds

Render every body's portrait at a fixed size and cluster the pixels blind. Then compare the clusters with the measured classes (diet shares, depth, holding).

- **Null run:** the same rules with selection off (random parents). It should give a single blob of outlines. If it shows clusters, the drawing is inventing kinds.
- **Positive control:** a planted tank known to hold two ways of living should give two clusters.

## What an author still chooses

- **Six mappings plus the averaging window.** These set how kinds look, not whether they exist. They cannot create a cluster the state lacks; the null run checks this.
- **The particle exaggeration.** Cosmetic only. It misstates true width, so the to-scale toggle stays available.
