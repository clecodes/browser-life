# council-architect · Claude Opus 5.5

**1. Stacking-cooperative rungs, for longer copies.** Make a rung's heat hazard fall with the number of paired rungs next to it: `h = h0 >> n_adj`, so a rung with two paired neighbours breaks at h0/4. In a hot phase, triples melt but 5- and 6-mers mostly survive. Add a second hot level at about 4× h0 that melts the long duplexes.

- **Conservation:** only bonds change. Grain count, letters and per-grain port occupancy stay fixed every tick (audit).
- **Prediction:** under the two-level clock, at least 4/6 of serial words are 6-mers in most worlds. With flat hazard they stay at 3.

**2. Exothermic bonding, for autonomous timing and selection.** Each lateral bond puts integer heat `q` into its voxel. Heat diffuses, and breaking a bond takes `q` back. Rung hazard is a function of local heat. Remove the clock. Let A–A, A–B and B–B bonds release different `q`, so each word's phenotype is how hot it makes its own neighbourhood.

- **Conservation:** heat plus bond energy is constant, as an exact integer.
- **Prediction:** serial releases follow local heat spikes with a positive lag, and words that release more heat come to dominate.
