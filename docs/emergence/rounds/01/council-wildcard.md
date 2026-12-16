# council-wildcard · Claude Opus 5.5

# Wildcard · Round 01

## The premise I'd challenge

The round asks whether similar inhabitants can find distinct depths and diets. The tank has only one limiting resource: everything edible comes from one sediment pool. Leaves, motes and waste are the same matter in different places. With one limiting resource, competitive exclusion predicts one winner, which is the "one generalist wins" failure this project keeps seeing. Depth partitioning on one resource is only positional, and Soft Roam already showed that position is cheap. The likely plan (a genome of buoyancy, diet preference and mouth size, plus birth and death by mass) will either collapse to one generalist or produce strata you can read straight off the buoyancy gene.

## What I'd do instead: two elements and fixed body recipes

- **Split matter into two conserved elements, A and B.** Each is exactly accounted for, with separate sediment pools. Plants take A by light at the leaf and B from sediment at the root, so leaf tips are A-rich. Waste and settled particles are B-rich because bodies excrete what they can't use. Free motes sit in between.
- **Give each body a fixed A:B recipe that it inherits.** It can only grow and split when it holds both elements in its own ratio, and it excretes the surplus. That turns excretion (S14) into chemistry instead of a schedule. The recipe isn't the outcome. Diet, depth and plant use are what a body must work out to meet its recipe under depletion.
- **Theory gives a falsifiable target.** Tilman's resource-ratio theory says two limiting resources can support two coexisting strategies, and patchy supply in space can support more. Tide, light and sinking already make that patchiness.
- **Behaviour is a small inherited integer table with no assigned meaning.** Inputs are binned light, flow, local A-rich and B-rich particle counts, and own deficit. Outputs are thrust up or down, forward, and bite. Movement costs matter (remove S13), and holding position against the tide costs more. Every body uses the same table format, so specialisation has to show up in behaviour, not in one dial.
- **Viewers can see it.** Tint each body by its A:B content and draw its shape from its state, not a species label (replacing S17). Leaf-croppers and sand-workers then look different without any labels.

## The control the obvious plan will skip

Run clones first: a single recipe, mutation off. Depletion alone can sort clones into a spread of depths (the ideal free distribution), so the clone guild count is the null. The evolutionary claim only holds if guilds with heredity exceed the clone null, judged by confidence intervals over at least 8 seeds at 200k ticks.

## What would make this clearly better than the obvious plan

1. Ecological sorting gets separated from evolution. One-element designs can't make that separation.
2. **Invasion test:** add a balanced-recipe generalist to an established tank. With real trade-offs it should be excluded or get stuck between the strategies. If it takes over, the design failed.
3. **Turnover check:** guild membership changes across lineages over time. That guards against the static-equilibrium failure.
4. **Collapse test:** set B to equal A everywhere (one effective resource). The guilds should collapse to about 1. That shows the second element, not the author, carries the result.

**Cost.** Two counters per cell and per body, and integer ratio checks. That's cheap enough for several hundred bodies at 12 ticks a second.
