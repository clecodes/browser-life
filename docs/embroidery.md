# Living embroidery and differential growth

Run `pnpm dev` and open [the microscope](http://localhost:5173/embroidery/).
Use `?mode=differential&seed=37` for the second experiment. Append `&paused` to start at tick zero.
Seed and mode go in the URL. Live slider changes are interventions and are not recorded there.
Restart uses the current settings from tick zero. Reset restores the recipe and restarts on the same seed.
Use the space bar for playback and F for a larger view when focus is on the page.
Raw bonds shows one dot per active unit, straight links and hair attachments.
The optical view interpolates links and adds highlights and texture. The camera fits the live bounds.
The view has no effect on dynamics.

## What is supplied

These are exploratory growth experiments. Each starts with one circular chain of 76 beads
and unconnected, randomly placed grains in four pigments. Both use the same seed procedure.
The ring, its orientation, the pigments, the material rules, the parameters and the well-mixed
bath are designed. The spatial layout after inoculation follows from the forces and local events.
There is no outline to track, assigned organ, target fold count, or body identity.

The two presets change several rates at once. To isolate a cause, use the paired comparisons below.

## Shared engine

[Bath](../apps/lab/src/filaments/engine.ts) owns storage, topology and mechanics.
One call to `advance` builds a two-bond spatial grid and visits each nearby pair once.
Nonbonded particles exclude one another. Matching grains attract at intermediate range,
while different pigments repel. Links pull toward one bond length. A discrete second
difference resists bending, with the opposite reaction split between the neighbors.
The ordered wall experiences inward pressure along the local normal. Damping, seeded
agitation and a velocity cap finish the mechanical step. The enclosing square has clamped edges.

[Growth](../apps/lab/src/embroidery/model.ts) runs after that step, using the recorded
contact counts. A grain can add another of its own pigment when space permits.
In living embroidery, contacts between unlike grains can convert one into the start of
a fiber, drawing another bead from the bath. Threads extend, insert beads between neighbors,
fray and dissolve at exposed ends. Hairs sprout along the outward normal and recede from
their tips as they age. The same factor that slows
growth as the bath empties also slows that recession, and it stops when the bath is empty. Differential growth starts with thread and hair rates at zero.
The wall incorporates new beads in stretched links. Excess growth also permits insertion
under much less tension. These two routes let the contour length and contents grow at
different rates. Wall beads remain in the wall. In a long run, accumulation can crowd out
other material and growth slows as the bath empties.

The stock is 12,000 units. Every active bead costs one. Allocation reuses released slots,
and an empty bath refuses insertion. No energy budget, selection or inheritance is tested here.
Soft bead repulsion approximates a barrier. It does not guarantee nonintersection or containment.
This standalone CPU worker and Canvas renderer leave the main jar's CPU and WebGPU rules untouched.

## Numerical limits

Positions use 1,024 integer units per rest length. The initial circle is rounded once from
sines and cosines. The step uses integer-valued state and truncates force divisions.
Coordinates are bounded by 262,144 in absolute value. Pair distance squared is below
2^40 and spring products are below 2^39. A contact contributes less than 1,024 units per axis.
Even 65,535 neighbors each contributing a 350,000-unit spring force would sum to less than
2^35. The force accumulators use Float64 for exact integers of that size. After multiplying
by 55 the value is still below 2^41. Velocity is capped at 120 per axis per tick.
Slot zero denotes no bead. Birth ticks and the random counter use 32 bits. Run lengths
must stay below 2^32 ticks. The random input is a hash of seed, tick, slot and channel.

## Paired probes

Run `deno run tools/embroidery.ts` for the default three seeds at tick 1,400 or
`deno run tools/embroidery.ts 6000 37` to sample a later state. Run
`pnpm vitest run apps/lab/test/embroidery.test.ts` for the regression checks.

The noThread comparison zeros only thread growth, retaining the hair rate.
The noExcess comparison zeros only excess wall growth, retaining uptake under tension.
Folding is perimeter squared divided by 4π times signed enclosed area, near 1 for a circle.
It also responds to elongation. Interpret it alongside the image, and discard it if
the wall crosses itself. Outside counts grain and thread centers outside the wall by
ray crossing at the observation tick. A zero endpoint cannot rule out an earlier escape.

### First observations, 16 December 2026

These three seeds were used during tuning. At tick 1,400 the initial ring had developed
the following features. Thread counts are beads, including isolated remnants.
The last two columns compare the shape measure for differential growth.

| Seed | Embroidery thread beads | With thread growth off | Excess growth on | Excess growth off |
| --- | ---: | ---: | ---: | ---: |
| 1 | 2,340 | 0 | 4.67 | 1.01 |
| 37 | 2,059 | 0 | 4.89 | 1.01 |
| 89 | 1,746 | 0 | 4.87 | 1.01 |

The bead ledger balanced and the outside count was zero in all twelve snapshots.
This shows the effect of the chosen rules on these starts. The colored pockets have
no tested independent function. Their appearance alone cannot establish separate
compartments or self-reproduction.
