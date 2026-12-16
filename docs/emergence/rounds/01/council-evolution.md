# council-evolution · Claude Opus 5.5

## Ballast from diet: you float or sink on what you ate

**Rules.** Each matter unit carries a two-state tag. Plant particles are *light* (photosynthate). Waste and settled detritus are *dense*. A body is a count of tagged units it has eaten and kept. Its net buoyancy is a fixed integer function of light units minus dense units. Every tick, holding a depth costs energy in proportion to |buoyancy offset| times the local current. Energy is a separate integer store, never matter. Fresh particles carry a lot of energy, which decays as they age. Detritus carries little but is concentrated on the floor. Biting a leaf tip gives the most energy, but you have to hold station against the tide to do it. A body divides when its matter and energy pass a threshold, and each daughter takes half its units. It dies when energy reaches 0 and drops all its units as dense particles. Matter is just tagged units changing hands, so conservation holds exactly.

**What is inherited.** Three signed small integers set how a body turns in response to the light gradient, particle density and flow, plus one gut-capacity integer. Diet and depth are *not* genes. They come out of what a reflex brings a body near and what that meal does to its density.

**Why one generalist can't win.** Density is a physical result of diet. A mixed diet makes a body neutral, which parks it in mid-water, where particles only pass through. Feeding at both the surface and the floor means paying swim costs against its own ballast in both directions. Specialists rest for free where their food piles up: floaters under the surface catching rising motes, sinkers on the sediment. That is a physical cost on being in between, with no fitness term written anywhere. Tip-biters lower plant shedding, which links them to both other guilds.

**What a viewer sees.** All founders start alike. Over days the uniform mid-water cloud splits apart. Pale, swollen bodies hang under the surface. Dark, compact ones settle and crawl the sand. A few hold on at the plant tips in the tide. Bodies split when they reproduce and sink when they die. Anatomy is drawn from tag ratio and mass (S17 now reads state).

**What it removes and keeps.** Removes S1, S3, S4, S6, S11 and S12, plus S13 as far as holding depth goes. S8 and S9 also go, since there is a single founder kind. Keeps S15, S16 and S18. S16 matters most here: it is what makes depth carry information about food.

**Experiment.** 16 seeds × 200k ticks, identical founders. Measure guild count with `tools/niche.ts`, the parent–offspring regression of realised meal depth, and energy spent holding depth, so that occupying a depth is shown to cost something.

**Controls that could prove me wrong:**
1. *Ballast cut:* tags are ignored and buoyancy is fixed. If guilds still reach ≥1.5, as in the treatment, density was not the cause.
2. *Frozen genomes* (no mutation): separates a plastic split from an evolved one.
3. *Daily genome shuffle* among living bodies: removes heredity. If the depth regression doesn't fall, the layering isn't inherited.

**It fails if** the treatment stays below 1.5 guilds, or one lineage holds more than 90% of body matter by day 30.
