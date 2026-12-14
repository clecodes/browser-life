# council-ecology · Claude Opus 5.5

# Wake: an inherited response to moving water

**Mechanism.** Every tick, a swimming body adds the oil it burns, as integer "stir", to its cell. Each tick, stir decays by a fixed shift and spreads to the six neighbouring cells, the way heat already moves in `water.ts`. Stir is conserved bookkeeping only, not matter. Every body also inherits a sixth integer, a signed gain `g` (founders 0, one step per mutation, range −8…8). Steering becomes:

1. Close on the nearest thing it can swallow within one cell. This is kept.
2. Otherwise, add `g` times the local stir gradient to the particle-smell vector. This replaces the bare wander.

No rule names predators. Big bodies burn more, so they are louder. Small sippers in a plume stir too.

**Trade-off.** Moving water is where the food is. Plumes stir because feeders swim in them. A body with `g < 0` leaves both hunters and its own feeding crowd, and it pays oil to hold depth against buoyancy. A body with `g > 0` finds crowds of prey and also crowds of rivals and hunters. No single `g` is best for both a sipper and a gulper, and a sipper's best `g` should depend on how many gulpers there are. That gives a moving optimum rather than a fixed one. This is the "second way to be out of reach" that Gape lacked: escape now costs something.

**What a viewer sees.** Ripples, drawn from the real stir field, follow the gulper row. Small bodies scatter from an approaching large one, or sit in still water below the plumes. Gulpers may trail the stir downward. Movement is something no rule states, it is visible without colour, and it would bring the lower water into play.

**What the author still chooses.**
- Stir decay and spread: these set how far warning travels, and so they may decide the outcome. Run two settings.
- Stir proportional to oil burned: this decides that large bodies are louder, and I state it as supplied.
- Gain range and step: unlikely to decide the outcome.
- Everything else is Gape, unchanged and frozen.

**Experiment.** Arms on 12 unseen seeds each, run to day 400:
- `wake`
- `deaf`: the stir is computed but each body reads the gradient of a random cell, so it has the same noise and cost
- `g-fixed`: mutation off for `g` only
- Gape as reference

**Prediction.** In `wake`, sipper median `g` falls below 0 and gulper median `g` rises above 0 in 8 of 12 tanks. Both forms survive to day 400 in more `wake` tanks than in `deaf` (Gape had 10 of 12).

**Null with no selection.** `g` drifts symmetrically, about ±3 steps after around 160 generations at 1 in 16. It is uncorrelated with gape, so a split by form in under 1 of 12 tanks.

**Evolved response.** Common garden: take sipper lines from `wake` and from `wake`-without-prey (gulpers never present), and put each into the same tank with the same frozen gulpers. Compare `g`, survival and depth.

**Removing the mechanism.** Fork at day 200 with the gradient scrambled. If the swallow rate and the sippers' height do not change, wake is not why the forms differ.

**How I'd be wrong.**
- `g` does not split from the null.
- It splits but persistence is no better than in `deaf`.
- Everything evolves `g < 0` alike, so it is just dispersal, not a response to hunters.

**Cost.** One integer field over 546 cells: well within budget.
