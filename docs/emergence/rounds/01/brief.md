# Round 1 brief · Ecological specialization

## The programme

Ten rounds. The ambition is to grow an aquarium from first principles: a rich, evolving, watchable ecosystem from increasingly fundamental local rules. Shallows (`apps/lab/src/shallows/`, `docs/shallows/README.md`) is the experiential reference: a designed 3D tank drawn through the front glass, with ribbon plants, four schools of silversides, six reef grazers, a striped hunter, three jellies and four sand shrimp. It is beautiful and legible, and every behaviour in it is authored. Each round removes supplied behaviour and replaces it with something that can emerge and evolve.

Principles that bind every proposal: closed material accounting with open energy flow (sun, tide, heat, currents, seasons stay); simple composable local rules; integer state and deterministic replay; physical consequences decide success; no fitness functions, assigned objectives or scripted species strategies; extinction and surprise are allowed; scaffolding is allowed if inventoried and justified.

## This round's question

Can initially similar inhabitants discover distinct feeding depths, diets and relationships with plants? Before any evolutionary claim, the round must establish a minimal mechanism for heritable variation and differential persistence.

## What we observed in the reference

Frames are in `docs/emergence/evidence/r01-shallows/`. Watching it: the schools, the grazers bending to leaf tips, the hunter's pass through a school and the shrimp on the sand are immediately readable. Nothing changes over days. The same 46 bodies repeat the same loops; no one is born, dies, grows or changes its habits. Feeding looks purposeful because each species is told what to look for and at what height.

Measured (`docs/emergence/rounds/01/baseline.ts`, four seeds, 42 tank days): 3.5 effective feeding guilds among individuals, where a guild count is exp of the information between an eater and the food type and depth band of its meals. One kind of resident would score 1. Mean heights by species: shrimp 0.04 of the tank, grazers 0.33, schools, jellies and hunter 0.54 to 0.58. Matter is conserved exactly: 4,310 units.

The world: a tank 13 x 7 x 6 water cells (`apps/lab/src/tidepool/water.ts`). Light is cast down each column and shaded by plants. Heat follows light. A tide reverses every 443 ticks with opposite flow at depth, a roll rotates with the sun, a day is 960 ticks, a season seven days. Thirty rooted plants draw from one sediment pool in light, shed buoyant particles that rise for 94 ticks and then sink, and can be bitten at the tip. Waste sinks faster. Settled particles return to the sediment.

## What is supplied today

See `docs/emergence/SCAFFOLD.md` for the full inventory (S1 to S18). In short: species traits, lanes, diet by species, feeding depth by species, sensing range by species, floors and ceilings by species, movement style by species, schooling by school label, fear of one named species, no death, no birth, free movement, and anatomy drawn from the species label.

## What has failed before in this project

- Heredity that only turns a dial we wrote. Several earlier worlds evolved a number whose meaning the author had assigned, and the outcome was read straight off the gene.
- One generalist wins. Worlds with bonded bodies, droplets and vesicles repeatedly ended with a single family filling the tank and no roles.
- Occupying depth is cheap. In Soft Roam 3D, sinking food plus inherited buoyancy put about 83% of cells above the floor, which said little about ways of living.
- Static equilibria. Tidepool plateaued; the last ten-round programme found that ancestry can persist while capability stays fixed.
- Microscopic activity without macroscopic ecology. Chemistry, strands and inheritance were measurable, and there was nothing to watch.

## What we need from you

Your seat's instruction is in the prompt above this brief. Constraints on any mechanism: it must run for several hundred bodies in a browser at 12 ticks a second and headlessly for at least 200,000 ticks across many seeds; it must keep matter exactly conserved; the measured outcome must not itself be a gene; a viewer watching the plain aquarium must be able to tell what changed.
