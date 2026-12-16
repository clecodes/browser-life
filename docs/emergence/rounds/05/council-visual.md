# council-visual · Claude Opus 5.5

## What makes Shallows worth watching, and what Veer lacks

**Shallows (`day-open`).** There are about 25 bodies, drawn large, and each way of living has its own silhouette: a torpedo cruiser, deep-bodied disc fish in the weed, a slim school high up, jellies that pulse, shrimp on the sand. You can read a role from the outline before you see any motion, and every layer of the water is used, including the floor. Colour is mostly countershading and pattern. It is not what tells the kinds apart.

**Veer (404, 412).** Here 250 bodies about 15 px long all use one template, and the size range is under 3×. The forms differ only by depth band and family hue, and the reviewer showed the hue is misleading. On seed 412 the same two forms have different colours. Nothing touches the sand, and day 900 looks like day 200. Oddly, the most readable picture is in `shadow` and `gape`: hanging strands of uneaten bloom under a crowded surface. Food you can see makes a story. In the `-dive` frames, the blue-ringed bodies through the weed against the white and orange rings at the surface are the first picture that shows behaviour rather than family.

## Proposal: anatomy as a record of how the body actually lived

Each feature below comes from integrated physical history: exponential averages kept for drawing, outside the hash, or derived from the existing `work`, `swum` and `ate`. None comes from an inherited weight, because in `shadow` the weights are inherited and do nothing, and drawing them would show a difference that isn't real. Every mapping stays smooth with no thresholds, as `look.ts` already does.

1. **Body colour from depth over time.** The back darkens and the belly goes silver in proportion to the light the body has received. Diving foragers turn dark and surface sitters pale, so a still frame shows the dive with no overlay. Move `mark` down to a thin fin edge, so family stays visible but no longer reads as kind.
2. **Mouth direction from where meals were.** The mean height of each swallowed item relative to the body tilts the mouth: upturned for feeding from above, downturned for feeding from below.
3. **Fins from how the body works against lift.** Sustained downward thrust against buoyancy grows large paired fins and a keel. Drifting grows a rounded back. Fast straight swimming grows a forked tail and a slim body, extending the current link between girth and `work`.
4. **Jaw from lifetime diet share** (not the recent gut glow). A high flesh share gives a heavy jaw with visible teeth; a high particle share gives fringed gill-rakers or barbels.
5. **Eye size from realised use of the body senses:** the correlation between thrust and the body-sense vector. It reads zero in `shadow` by construction, and it grows only if pursuit really appears.
6. **Fading trails** (owed from round 4) and a loupe that follows one body at Shallows scale. Keep sizes true; zoom rather than exaggerate.

**Author choices.** There are six visual mappings plus the decay constant of the averages. They decide only the look, not the outcome, because they are outside the hash.

**Measure.** Cluster bodies on the six drawn features and count the separable clusters. First check it on Shallows, where it should find its five species. A no-selection world (`shadow`) should collapse to roughly two groups, by size and depth only. In the inherited-but-inert arm, any extra cluster that appears is drift that the drawing has made visible, and the measure should say so.
