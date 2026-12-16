# council-development · Sol 6.2 (High)

### Grow a jaw or a sieve

Start with near-identical founders. Each grows a 12-tile body from a bud. A growing tile reads its occupied-neighbour mask and uses an inherited table to choose which free face to extend from, relative to its parent link. Each tile costs one unit of matter. Adults keep their shape. An adult with enough stored food funds a new bud from that reserve and copies the table, occasionally swapping two directions in one entry. The table encodes growth directions. Feeding depth and diet are measured from meals.

Each tick, all bodies use the same steering rule toward the strongest adjacent organic cue. A powered stroke gives each exposed tile one contact impulse. Impulses on the same food packet add. A loose mote needs one impulse to collect. A rooted tip takes four simultaneous impulses to break off a unit. Resolve claims in stable ID order. Use integer positions and velocities, with slightly negative buoyancy and drag proportional to projected area. Strokes and maintenance spend food energy and send spent matter to sinking waste. Starved bodies become detritus. Each rule touches only the body’s tiles and their immediate surroundings.

**Trade-off.** Four tiles reaching one tip commit their impulses to one mouthful. Spreading those tiles lets them intercept separate motes and increases drag, slowing descent. A hybrid can do both at reduced throughput under the same tile and energy budgets. In the plain aquarium, I’d expect open frames to drift through rising mote clouds while tight clusters repeatedly brace around leaf tips and visibly shorten them.

**Scaffolding.** Replace S1–S14 and S17. Body geometry supplies anatomy, contact supplies feeding access, and currents, drag and paid strokes supply movement. Every resident uses the same cue range, wall collision rule and waste rule. Keep fixed rooted plants, particle buoyancy and external water forcing (S15–S16, S18) to supply the contrasting food patches.

**Falsification.** Run 24 paired seeds for 200,000 ticks. In the control, one impulse also detaches a leaf unit. Keep growth, drag, costs and initial conditions identical. Across the final four seasons, compare coexisting descendant lineages by their meal type and depth distributions. The mechanism fails if one lineage consistently takes over, if diet and depth differences disappear across generations, or if durable separation is just as common when any single tile can nip a leaf.
