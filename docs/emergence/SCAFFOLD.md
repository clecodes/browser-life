# What is still supplied

[Journal](JOURNAL.md) · [Roadmap](ROADMAP.md) · [Gallery](http://127.0.0.1:5391/emergence/)

This is the running inventory of behaviour that an author wrote into the aquarium, and of the mechanisms that have replaced it. A row moves from **Supplied** to **Replaced** only when a completed round shows the behaviour arising without the authored rule, with a control. A row marked **Kept** is scaffolding we still lean on and have said why.

## Round 0 · Shallows, the reference

Everything a viewer recognises in [Shallows](../shallows/README.md) is authored. The list below was read from `apps/lab/src/shallows/model.ts`, `scene.ts` and `anatomy.ts`.

| # | Supplied behaviour | Where it is written |
|---|---|---|
| S1 | Five species with fixed starting mass, cruising speed, bite reach and rest time | `traits` table |
| S2 | A lane for every school: preferred height, distance from the glass and heading | `schools`, the `level` and `lane` terms in `steer` |
| S3 | Diet by species: hunters see only silversides, grazers only leaves, the rest only motes; silversides refuse waste | first loop of `seek` |
| S4 | Feeding depth by species: shrimp ignore food above 485, silversides below 740, others below 455; grazers ignore leaf tips below 380 | height tests in `seek` |
| S5 | Sensing range by species and by food (620 to 2,160 units), and a scent bonus for dropped food | `range` and `scent` in `seek` |
| S6 | Floors and ceilings by species: each body is clamped to its own band of heights | the three `turn()` calls |
| S7 | Movement style by species: schooling terms, a pulsing bell, a bottom crawl, a slow patrol | branches of `steer` |
| S8 | Schooling: alignment, cohesion and spacing with same-school neighbours only | `fish && q.school === school` |
| S9 | Fear: silversides are pushed away from the hunter, nothing else reacts to anything | `q.kind === "hunter"` |
| S10 | Turning at the glass by a stored left or right heading | `headings` |
| S11 | Nobody dies. A bitten silverside loses one unit and is never bitten below 12 | `p.mass < 12` in `seek` |
| S12 | Nobody is born. Forty-six bodies for ever, each with a protected minimum mass | no birth code |
| S13 | Free movement: swimming, turning and holding station cost nothing | no cost in `step` |
| S14 | Excretion schedule: a body sheds one unit at a chance set by its species' mass | end of `step` |
| S15 | Thirty plants at fixed sites, growth by light from one sediment pool, shedding above a mass of 37 | `grow` |
| S16 | Food buoyancy: fresh plant particles rise for 94 ticks, then sink; waste sinks faster | `drift` |
| S17 | Anatomy drawn from the species label, not from the body's state | `drawAnimal` |
| S18 | The water: sun, tide, heat, currents and seasons are driven from outside | `tidepool/water.ts` |

Measured on four seeds for 42 tank days, those rules give **3.5 effective feeding guilds** among the 46 residents (information between eater and the type-and-depth of its food, see `tools/niche.ts`). That number is the authored target. A world with one kind of resident scores 1.

S18 is the open energy flow and stays for the whole programme. Matter is closed: 4,310 units, checked every tick.

## Round 1 · Ballast

One kind of body made of oil and bone. [Results](rounds/01/RESULTS.md).

| # | After round 1 | State |
|---|---|---|
| S1 | One body. Reach, stride and bite size follow from its mass and oil. Four inherited integers. | Removed |
| S2 | No lanes. Height follows from buoyancy: oil lifts, bone sinks. | Removed |
| S3 | Any mouth may take a loose particle. A leaf needs two units of bone. A body needs more bone and twice the mass to bite another. This is still a diet table, written in bone. | Still written |
| S4 | No depth limits on feeding. | Removed |
| S5 | One sensing range for everybody: one water cell, plus the smell of the six neighbouring cells. | Still written |
| S6 | Only the sand and the surface, as walls at fixed heights. | Removed |
| S7 | One steering rule for everybody: nearest bitable food, else the richer neighbouring cell, else wander. | Still written |
| S8 | No schooling. | Removed |
| S9 | No fear. Nothing reacts to being hunted. | Removed |
| S10 | Bodies stop at the glass and turn when wandering. | Still written, simpler |
| S11 | A body dies when its oil falls below a quarter of its adult size. Its matter becomes scraps and spent particles. | Replaced by a mechanism |
| S12 | A body that reaches its inherited adult size splits. The child copies four integers, each one step off with chance 1 in 16. | Replaced by a mechanism |
| S13 | Living and swimming burn oil, by size and by thrust cubed. | Replaced by a mechanism |
| S14 | Burnt oil becomes bone or is shed. One bite in four passes through as a scrap. | Replaced by a mechanism |
| S15 | The same thirty sites. Growth follows the plant's mass, half of it is shed, and half of each plant cannot be eaten. | Still written, changed |
| S16 | Unchanged. | Still written |
| S17 | Anatomy is computed from the body's state and recent meals. Only the bands read an inherited number. | Replaced by a mechanism |
| S18 | Unchanged. | Kept for the programme |

New things an author wrote in round 1, which did not exist in Shallows and are now on the list to be removed:

| # | Supplied in Ballast | Why it is there |
|---|---|---|
| B1 | Bone lets a mouth bite leaves and softer, smaller bodies | The round's trade-off. It made access a ladder with one best rung. |
| B2 | Bone sinks at three times the rate oil lifts | The other half of the trade-off |
| B3 | A minimum viable size, a quarter of adult size | Without it the tank fills with starving specks |
| B4 | Division at a fixed inherited size, into two halves | The simplest heredity that conserves matter |
| B5 | Mutation: one step, chance 1 in 16 per gene | Fixed by hand, not evolvable |

**Nothing in this round is marked Emerged.** Bone share and adult size were selected, within a range the rules supply. Two inherited types with different depths and diets were present together at day 208 in 3 of 16 tanks, clearly in one, and did not last.
