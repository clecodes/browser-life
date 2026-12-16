# What the aquarium discovered

[Run Afterlight](Neritic.html) · [Watch the archive and inspect daily counts](Fieldbook.html) · [Journal and replay instructions](README.md)

**The swimmers found an effective way of living near the roots. They did not sustain several different ways of living.** Across six independently seeded, 112-day populations, descendants displaced the original founders when both started again in fresh water. The tank kept producing births while its range of body outlines contracted. This is evidence for a heritable competitive advantage in a bounded model. Open-ended innovation remains an unsolved problem.

A good place to see the tension is [swimmer 82 releasing a pearl](plates/05.mp4). A drifting core can acquire matter, build fins, move and eventually release a bud. The strongest challenge came from its own control. More young reached parenthood when their ability to build fins was removed.

## Where the water went quiet

![Seed 1 near the end of day 364](plates/overnight.jpg)

The empty water above the garden prompted a second look at the numbers. In [the height replay](data/habitat.jsonl), each living body was counted every 40 ticks in one of four equally tall bands. Values below are the percentage of body observations in the lowest band. A quarter here is 28 days. Each tank contributes equally.

| Condition | Days 1–28 | 29–56 | 57–84 | 85–112 |
|---|---:|---:|---:|---:|
| Inherited variation | 51.08% | 75.39% | 82.95% | 83.19% |
| Light response disconnected | 51.72% | 71.55% | 82.47% | 82.41% |
| Mutation frozen at the ancestor | 48.02% | 50.14% | 48.72% | 49.35% |

The reference habitat already favours the bed. The mutating populations concentrated there much more strongly. They had 85.79% of final-quarter meals and 82.82% of births there. This post hoc analysis uses the very same trajectories that suggested it. The physical cause is still open. Rooted plants, rising particles, dissipative movement, the glass boundary and a shared sediment store could all favour residence.

## What survived a change of starting conditions

The [long trial](rounds/10.md) used 36 initially similar swimmers per tank. The six live tanks produced 13,932 births and 13,921 deaths. The first daily census with just one founding family occurred on day 44, 29, 63, 49, 33 and 36 for seeds 1001–1006. Each family traces back to one founder. Mutation continued within the last family, so a single ancestry could still contain many different genotypes. Mean daily counts of distinct lobe strings, including an empty string, declined from 16.68 to 7.18 between the first and final quarters.

For each population we sampled 18 surviving trait sets uniformly with replacement, gave their carriers the same starting reserves as 18 ancestors in a fresh tank, disabled mutation and repeated with placements swapped. We counted all descendants on each side. The **mean terminal share of swimmer matter was 99.41% for the evolved pools** after 14 days. All six pools held a majority. They retained 98.58% with their light response disconnected. This distinguishes inherited effects from simply starting near good food. It leaves a weak ancestral opponent and the same kind of landscape.

The light response failed the planned test. Final-quarter births beat disconnection in three of six tanks. The switched-on pools beat the same pools tested with the response silenced against ancestors in only two of six paired means. Neither the live comparison with the instantaneous response nor the scrambled controller isolated the value of recent history. No learning rule was implemented.

### The competition that proved more informative

We then competed each survivor draw against a copy with **one** coordinate returned to the ancestral value. These [seven-day competitions](data/reset.jsonl) used fresh seeds and both placements. The six samples contain 108 draws, including repeats. Wins require over half of swimmer matter. The last column requires a majority in each placement separately.

| Coordinate reset in the opponent | Founder | Mean sampled | Intact mean share | Wins by paired mean | Wins both ways |
|---|---:|---:|---:|---:|---:|
| Pigment | 8 | 1.00 | 98.04% | 6/6 | 6/6 |
| Adhesion | 8 | 14.59 | 95.67% | 6/6 | 6/6 |
| Buoyancy | 0 | −3.17 | 81.79% | 6/6 | 6/6 |
| Light gain | 0 | −5.57 | 71.48% | 6/6 | 3/6 |
| Stroke power | 10 | 12.19 | 52.08% | 4/6 | 1/6 |
| Assembly rate | 8 | 11.30 | 40.70% | 1/6 | 0/6 |

Reducing pigment extends the supplied feeding radius. Adhesion slows departure from plant tips. Negative buoyancy pulls downwards. Their combination is consistent with profitable residence near the garden. The experiments changed one coordinate in its evolved background. They cannot identify independent contributions, the order of acquisition or the advantage of the same values in other environments.

In a separate [controller comparison](data/sensory.jsonl) the temporal rule won five paired means against a blockwise sign scramble, three when both placements had to win. It beat instantaneous and sign-reversed responses in both placements for all six pools. Perturbing the signal also changes the distribution of motion. This is a reason to test the controller again with matched movement, with no basis yet to credit memory. Both follow-ups reuse the six evolved pools and are exploratory.

## An overnight timescale

The [longest replay](data/overnight.jsonl) used seed 1 for 349,440 ticks, equivalent to 8 h 5 min 20 s at 12 Hz. It ran accelerated. The [film](plates/overnight.mp4) shows its final seconds. At day 364 there had been 8,203 births and 8,203 deaths. The population was back at 36 and the highest generation reached was 120. All 3,932 material units were still accounted for.

| Days | Births | First sightings of new trait sets | Eligible for follow-up | First carriers budding within four days |
|---|---:|---:|---:|---:|
| 1–91 | 1,905 | 1,134 | 1,091 | 340 |
| 92–182 | 2,106 | 678 | 652 | 190 |
| 183–273 | 2,097 | 503 | 486 | 126 |
| 274–364 | 2,095 | 305 | 298 | 55 |

A trait set is a six-value tuple. We exclude first sightings in each interval’s final four days to give every eligible carrier the same follow-up. Declining counts can arise through repeated sampling of a bounded space. The measure gives no credit for a repeated combination finding a new role and can count a neutral mutation as novel. This single seed shows continued turnover and diminishing first appearances. It gives no evidence of increasing organizational complexity.

## What replaced Shallows

The [original reference](../shallows/README.md) has 46 persistent mobile inhabitants across five authored forms. Its 42-day reference replay conserved 4,310 units under a recorded feeding history. It has no reproduction. Neritic retains the light cycle, thermal response, tide, seasonal variation, drifting particles and responsive garden. It starts with 36 equivalent consumers, different total material and no manual feeding. The comparison is experiential, with different initial conditions.

| Experience or assumption | Neritic mechanism and evidence | Remaining intervention |
|---|---|---|
| Recognizable schools, hunter, grazers, shrimp and jellies | A single starting body with inherited variation. Pearl, vane and sail silhouettes track development. No recovered school or distinct predator. | A body already has an identity, stores and a center. Eyes, stripes, glints, distant reef and light shafts are illustrations. Colour encodes state. |
| Assigned depths, diets and target seeking | Local contact chooses the closest admissible food. Buoyancy and tip adhesion vary by descent. [01](rounds/01.md) found poor repeatability of family diets. | Capacity, capture radii, cooldown, plant thresholds, nearest-contact resolution and boundary reflection are specified. No preference, kin label or hunger-directed pursuit controls motion. |
| Free cruise and scripted vertical motion | [02](rounds/02.md) replaced both with paid paired impulses, torque, drag and currents. Four extinctions show that motion alone can be costly. [10](rounds/10.md) adds tilt from recent light. | The phase oscillator, light trace, force law, work schedule and signed gain are supplied. No evolved sensor or learned policy. |
| Fixed feeding surfaces and immediate mature offspring | [03](rounds/03.md) trades solar capture against reach. [04](rounds/04.md) builds sequential sails and vanes, with variation even in clones. [05](rounds/05.md) releases an eight-unit core and charges assembly. | Two lobe types, their coupling to thrust and light, and the four-unit allocation are prescribed. The core can feed and collect light directly. [06](rounds/06.md) remains separate because moving the extra collector failed its rigid comparison. |
| Assigned attacks and protected consumers | [07](rounds/07.md) allows any hungry body to graze its closest eligible neighbour. Cost, mass and a proportional energy transfer are real. Repeated imbalances appear. No automatic rescue. | Grazing is a supplied action. The stronger role result weakened after matching transfer counts. Contact history, hunger and size remain possible explanations. No demonstrated trophic specialization. |
| Static scenery and group identity | [08](rounds/08.md) traps waste at stems and couples it to drag and shade. Later occupants encounter material from dead bodies. [09](rounds/09.md) tested flexible links and passive energy exchange. | Thirty rooted sites retain a minimum. Sticking, erosion and hydraulic response are supplied. Juvenile retention failed. Pair dependence had one discordant survival win. Links stay in Tandem alone. |
| Permanent lives | Energy loss, grazing, mortality, matter recycling and differential budding now change the population. Traits pass through explicit descent. | At 32 matter and at least 440 reserve the rule creates a child, partitions reserves, displaces the child and mutates a bounded copy. Division and the unit of inheritance are still authored. Family labels are observational in the live tank. |

Afterlight combines 01–05, 07 and 08 with the temporal controller. Keeping a mechanism means it is compatible, visible or informative. Several of those mechanisms failed their direct benefit tests. The integration is a working hypothesis.

## Accounting and scope

One unit sits in sediment, a plant, a particle, a body or a retained deposit. Growth draws from sediment. Meals, shedding, budding, lodging, erosion and death move units. The initial allocation varies by seed. No scheduled replacements occur. All principal headless runs check exact matter and reserve balances every tick.

Plant tissue and edible particles carry 180 chemical energy per unit. Sediment, deposits and waste carry zero. Direct solar capture adds reserve. Expenditure, overflow and settlement dissipate it. At every check, remaining energy plus expenditure must equal the initial store plus cumulative capture. Light sharing is stochastic with expected attenuation. It is not a strict photon ledger. The externally driven flow, velocity changes and springs have no mechanical energy balance.

This browser branch uses CPU TypeScript with integer stores, a keyed random stream, rounded motion and water updates every three ticks. It imports the initial Shallows garden and particle field and uses Tidepool water. The code does not solve full fluid dynamics. A body can intersect another body. The two-dimensional drawing can hide separation along the third axis. Diagnostics reveal identities and fluxes that unaided viewing cannot.

## Next programme, in priority order

1. **Make opportunities move.** Replace the single sediment store with local conserved deposits and transport. Let depleted patches recover only when matter arrives. Retain identical initial totals and include a spatially mixed arm. On fresh seeds, compare patch turnover, upper-water births, depth-specific meals and the fraction of time an individual spends near its birthplace. Do not add a reward for swimming or a penalty for touching the bed. Abandon this explanation if concentration persists when the supply moves.
2. **Let inherited structure change length.** Start with a material chain that can add or lose local binding and catalytic sites. Charge exposed area and construction from the same ledgers. Compare fixed-length copies, shuffled ordering and disabled binding. Require a descendant to reconstruct a new functional arrangement from a smaller fragment through multiple successive generations. Use an ablation that preserves its mass and disables only the new connection.
3. **Test coexistence before naming inhabitants.** Sample independent late families or recurring trait clusters before viewing outcomes in new gardens. Place each at low frequency in an established population of the other, swap placements, freeze mutation and repeat after exchanging habitats. Require growth from rarity in both directions and persistence across environmental cycles. A one-way replacement would explain the present result.
4. **Separate history from proximity.** Fork at the first qualifying juvenile contact with a dead donor’s deposit. Vary drag and shade independently, preserve the material and track the same juvenile for six days. For the sensory question replay a time-shifted signal preserving the observed tilt distribution and work. Keep post hoc samples separate from the next held-out panel.
5. **Replace the final guarantees.** Test whether growth and local fracture can produce viable descendants without a global mass trigger. Infer lineages from material transfer and reconstruction. Require an observer to recognize a recurring body, its resource use and a consequential change without seeing a family label. Compare blind, matched-time films with Shallows and a homogeneous control.

The most useful failure is the one a viewer can see. The upper water emptied while births accelerated. The next experiment should change what is physically possible there and ask whether a new way of life can persist when rare.
