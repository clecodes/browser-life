# council-evolution · Claude Opus 5.5

# Heritable steering: bodies inherit what they move toward

**Mechanism.** Remove the one authored steering rule. Each tick, a body reads four local cues in its own cell and its six neighbours:

- **P:** the smell of particles.
- **S:** the smell of bodies narrower than itself.
- **L:** the smell of bodies wider than itself.
- **U:** a vertical gradient (light).

All four are relative to the body's own width, so no cue names prey or predator. It moves toward the neighbour that maximises `wP·P + wS·S + wL·L + wU·U`. It swims at an inherited effort `e`, and each tick of swimming costs oil in proportion to `e²`. Those five values are new inherited integers. They mutate as in round 3 (one step, 1 in 16). Founders are identical and carry the weights that reproduce Gape's rule exactly, so tick 0 is the same tank as round 3.

**The trade-off.** A body has one position and one oil budget.

- **Fleeing pulls prey off its food.** A small body that flees wider bodies (`wL < 0`) leaves the plumes, because the gulpers that follow S gather where small bodies gather, and that is at the plumes.
- **Staying low costs oil.** Buoyancy lifts any body that stops swimming. Staying deep means swimming all the time, which spends the oil that would have gone into growing to adult size.
- **Chasing costs the hunter.** A gulper that chases with high `e` pays `e²` per tick. One that waits at the surface pays nothing but starves once prey stop coming up.

No single weight vector can be at the plume, out of reach and cheap at once. That is the condition for more than one way of living, and two of these costs (buoyancy and swim cost) are physics round 3 already has.

**Removed and kept.** Removes the supplied steering rule, which round 3 showed produces the surface row. Keeps oil, gape, the slip bound and buoyancy. This is not a tuning of Gape's constants: it replaces an authored behaviour with an inherited one.

**What a viewer sees.** Movement, not colour:
- small bodies that scatter as a large one comes near;
- a band that holds itself deep, visibly working against the lift;
- hunters that cruise rather than hang under the surface.

**Author's choices.**
- The cue set: decisive, and stated as such.
- The exponent on swim cost: possibly decisive, so run arms with exponent 1 and 2.
- One-cell sensing range: probably not decisive.

**What no rule states.** That steering vectors fall into separate clusters, and that those clusters line up with gape class. It would also be unstated if a third cluster, deep swimmers, kept tanks from emptying.

**Neutral baseline.** A `marker` arm: bodies steer by the founder weights while the inherited weights drift unused. My measure there should give one spreading cloud and no link between weights and gape.

**Experiments that could prove me wrong** (12 unseen seeds an arm, to day 400, mutation on):

1. **`steer` against `marker` and Gape.** I'm wrong if steering stays one cloud, or if empty tanks at day 400 are no fewer than Gape's 2 of 12. With twelve seeds that difference is weak, so plan 24 seeds for this comparison.
2. **`blind-L`:** the L cue is set to zero, which takes away the escape mechanism. If tanks last as long as in `steer`, escape is not what keeps them going.
3. **Common garden for an evolved response.** Take sipper lines raised in `steer` and lines raised in a `no-prey` version of `steer`. Freeze them (mutation off) and put each among the same cloned gulpers. Only a difference in survival and depth between the two counts as a response evolved to being hunted.
4. **Performance.** Sensing seven cells and one dot product per body should cost little next to round 2's 1,900 ticks per second. Measure it before the panel.
