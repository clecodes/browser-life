# council-ecology · Claude Opus 5.5

# Seat: Ecology and animal behaviour. Bites without swallowing: **Graze**

**Mechanism.** Today anything wider than a mouth cannot be eaten. Change that with one local rule. When a mouth touches a body, or a plant, that is **wider than the mouth can swallow**, it may **bite**:

- It grips the target and is carried along with it.
- Every H ticks it moves oil from the target into its own body, `min(m³ · b/8, target oil)`. Here `m` is the mouth width and `b` is a new inherited integer from 0 to 8.
- The grip breaks when the biter is full, when the target's thrust pulls them apart (the biter's own thrust cap against the target's thrust), or when the target dies.

Founders have `b = 0`, so nobody bites at the start. Swallowing whole stays exactly as it is.

**Why no single generalist wins.** Three physical costs pull against each other:

1. **The fit window.** Particles need a mouth between 16 and 32. A bigger mouth swallows larger prey but loses particles.
2. **Bite yield goes with mouth³.** A small mouth takes tiny bites and has to hold on for a long time.
3. **Holding on costs.** A gripped biter cannot eat anything else. It is also towed at the host's speed, so it pays drag with no thrust gain, unless it is large.

Three ways of living become possible:

- **A sipper:** small mouth, `b = 0`.
- **A swallower:** large mouth, `b = 0`.
- **A small-mouthed, high-`b` rider** that drains hosts too large to swallow, or grazes plant tissue.

The plant half matters: weed becomes a fixed food that cannot run, and that rewards staying put rather than diving.

**What no rule states:**
- Whether biting kills (predation by attrition) or leaves a living host (parasitism).
- Which form is bitten.
- Whether hosts evolve to shed riders (a burst of thrust, or a negative weight on narrower bodies).

Any of these would be a relationship other than "swallows". The rule only allows biting.

**What a viewer sees without overlays:** small bodies riding on larger ones and moving with them, hosts thinning and later recovering, and bodies grazing in the weed instead of sitting in the water above it.

**What it removes and what it keeps.** It removes the author's rule that a too-wide body or plant is untouchable. It keeps the fit rule for swallowing, the senses, the five steering weights, thrust and its cost, splitting, and death.

**What an author still chooses:**

| Quantity | Decides the outcome? |
|---|---|
| H, the ticks per bite | Could decide it. Freeze two values before the panel; do not tune afterwards. |
| The m³·b/8 yield scale | Probably not; it sets rates, and inheritance moves `b`. |
| The grip-break rule | Yes. |
| `b` itself | One added trait. |

Named parts: one rule (bite and grip), one trait, two constants.

**Experiment.** About 12 unseen seeds per arm, at least 500 generations, scored by sentences written first.

- **`graze`:** the full rule.
- **`shadow`:** `b` is inherited and mutates but does nothing.
- **Single-cause forks:** `bite-plants-only` and `bite-bodies-only`, each removing one target type.

**The measure.** A third class, clustered on mouth and `b` (clusters of `b = 0` do not count). It must take at least half its matter from bites. It must also show *host survival*: at least 60% of grips end with the host alive and later splitting. Check the measure first on a tank seeded with a hand-planted rider (fixed `b = 8`, small mouth). In `shadow` it should score 0, because nothing can bite there.

**What proves me wrong:**
- `b` stays near 0, no better than `shadow`.
- Biters become plain predators (most grips end in the host's death). That is "eats" again under another name.
- A rider class appears in fewer than 10 of 12 tanks, or is gone by generation 500.
- Riders are just juvenile swallowers that `b` happened to mark: the class's adult size is no different from young hunters'.

**The risk I would name.** Holding on through drag may cost too much for any rider to pay. The planted-rider check tells you before the panel whether the niche is even possible.
