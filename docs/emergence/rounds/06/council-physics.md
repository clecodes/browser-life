# council-physics · Sol 6.2 (High)

**Let food settle and compact.** Round 5’s leaf eaters kept the same inherited traits as swimmers. I’d make access to food carry a cost that offspring inherit.

Keep the same one-oil, width-16 particles. Add downward drift of one cell per 30 ticks. At the floor, stack particles in their landing cell. The exposed grain’s extraction threshold rises from 1 to 4, one step per 30 ticks since landing. At each existing feeding attempt, a mouth with inherited gear \(g\) sweeps a stroke of length \(2R/g\), where \(R\) is its current reach. It takes the first gape-compatible particle within the stroke whose threshold is at most \(g\). Loose particles have threshold 1. Founders start at \(g=2\), with mutations bounded to integers 1–4.

Force times stroke is fixed. A gear that can pull old grains sweeps less water per attempt. Intermediate gears give up reach and leave the hardest grains behind. Common feeders deplete the food they reach efficiently, leaving opportunities for rare feeders. Whole-body predation supplies another possible way to live.

This replaces permanent drift and equal access to loose food, and drops Cling. It keeps Veer’s steering, gape, whole-body swallowing and integer oil-to-ash recycling. One food gains one physical state and one inherited setting. The author chooses settling and compaction rates, gear bounds, founder gear and stroke scale. Those choices set supply and trade-off strength and could erase coexistence. The rules specify no number of lineages. Cell-local stacks and integer landing ticks keep updates cheap and replayable.

Through the glass, grains would collect in visible patches. Viewers could see short strokes pulling grains off the floor, long passes intercepting falling grains, and larger mouths swallowing bodies.

**Test on 12 paired unseen seeds.** Run active and equally long inert arms, with gear inherited but fixed at 2 in feeding calculations. Fork active tanks with mutation off and, separately, with only extraction thresholds flattened to 1. Freeze clusters defined by clone-level meal shares and stroke lengths before forking. Calibrate on a planted three-lineage tank with independently verified recovery. A neutral birth–death control should score zero qualifying lineages because thinning gives no restoring growth.

Thin each candidate separately to five in mutation-off forks, returning removed oil as local ash. Compare with mass-matched random thinning. Require three lineages to keep breeding, each holding at least ten bodies throughout the final 100 days both intact and after thinning. Fewer than three recoveries, or comparable recovery with thresholds flattened or gear inert, would refute the proposal.
