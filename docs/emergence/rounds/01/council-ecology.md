# council-ecology · Claude Opus 5.5

# Ballast and jaw: one body, two uses for its matter

**Mechanism.** Every body is a whole number of matter units. Each unit is one of two kinds:
- **bone**: dense, and it lets the body bite;
- **oil**: buoyant.

The rules, all integer:
1. **Neutral height.** Heat already follows light (S18), so warm upper water is lighter. A body's neutral height is a fixed integer table lookup on its bone fraction, checked against the local heat in its column. Drifting to that height is free.
2. **Holding station costs matter.** Being Δ bands away from neutral height sheds one unit as waste every ⌊K/Δ²⌋ ticks. The waste sinks, so matter is conserved.
3. **What a body can eat.** Every body uses the same seek rule and the same range. It may eat anything whose toughness is no more than its bone count:
   - drifting motes: toughness 0;
   - settled detritus: toughness 0;
   - leaf tips: toughness 6, since plants become tougher with mass.

   Bites are taken up to the body's capacity.
4. **Birth.** At twice the birth mass a body splits in two. The child copies the parent's bone and oil counts, except that with probability 1/16 one unit converts from bone to oil or the reverse. Body mass is unchanged by this.
5. **Death.** A body below its minimum mass dissolves into waste particles at the spot where it is.

**Why a generalist loses.** To bite leaves a body needs bone, and bone makes it sink. Leaf tips sit high in the lit canopy, so a grazer pays the holding cost the whole time it feeds. Oil bodies ride high for free and meet blooms in their 94 ticks of lift, but they cannot bite leaves. Heavy bodies settle cheaply onto the 44-tick detritus window on the sand. The cost grows with the square of the distance from neutral height. So a mid-density generalist that commutes between bands pays more per meal than a specialist sitting where its food arrives. Rain falling through the middle water is a thin, intercepted flux, not a third niche that pays for both trades.

**What a viewer would see.** Bodies are drawn from their units, which replaces S17:
- bone is a dark, slim, armoured body;
- oil is a pale, round, translucent belly.

Over days the tank should sort into round pale drifters at the surface, slim dark bodies on the sand, and a middle class labouring at the leaf tips, visibly bobbing as it sheds waste. Births, deaths and dying lineages show up as changes in these numbers and shapes.

**Supplied behaviour removed or kept.**
- **Removed:** S1, S3, S4, S6, S11, S12, S13 and S17.
- **Flattened, not claimed as emergent:** S5 becomes one shared sensing range. S7 to S9 become one plain swim, with no schooling, no fear and no hunter this round.
- **Kept:** S10, S14 (now replaced by the holding cost and the bite rule), S15, S16 and S18.

**The outcome is not the gene.** The gene is a ratio of unit kinds. Diet and depth are consequences of buoyancy, heat and the bite threshold. The measured quantity is food type and depth band per meal, using the baseline guild measure in `tools/niche.ts`. I expect depth to track the gene, so diet is the real test.

**Experiment.** Eight seeds, 200,000 ticks each, starting from 200 identical bodies with bone equal to oil.
- **Control A (heredity broken):** a child takes its unit split from a random living body.
- **Control B (trade-off removed):** a flat holding cost that does not depend on Δ. This should produce one generalist.

**What would show I am wrong.** Any one of these:
- treatment guilds are no more than 0.3 above both controls in at least 6 of 8 seeds;
- the bone fraction at 200,000 ticks is unimodal;
- one founding lineage holds more than 90% of bodies;
- the leaf eaters go extinct, leaving two depth guilds that differ only in what the gene says.
