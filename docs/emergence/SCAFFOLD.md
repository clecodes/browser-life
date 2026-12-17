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

## Round 2 · Lime

Ballast with bone made of a second conserved element. [Results](rounds/02/RESULTS.md). Rows not listed are as round 1 left them.

| # | After round 2 | State |
|---|---|---|
| S3 | The same two bite thresholds, still a diet table written in bone. Bone can no longer be made from burnt oil: it is lime, and lime is scarce. Predation is one of these written rules. | Still written |
| S7 | The steering rule now also heads for a grain of lime when the body is short of its recipe, and follows the smell of lime. | Still written, longer |
| S12 | A body splits only when it holds its adult oil and the bone its inherited recipe calls for. | Replaced by a mechanism, now with a second requirement |
| S14 | Burnt oil is always shed as ash. Bone above the recipe is shed as lime, one unit a tick. A dead body's bone returns as lime. | Replaced by a mechanism |
| B1 | Unchanged: bone lets a mouth bite leaves and softer, smaller bodies. Still a ladder; lime limits how many bodies can climb it. | Still written |
| B4 | Division now needs bone as well as oil. The recipe is the product of two inherited numbers. | Still written |

New things an author wrote in round 2:

| # | Supplied in Lime | Why it is there |
|---|---|---|
| L1 | How much lime the tank holds (96 to 2,592 units by arm) | The round's independent variable |
| L2 | Grit sinks at 2 a tick and is lifted by rising water | So that lime has a place, the sand, and a way back up |
| L3 | A body bites grit only while short of its recipe | Otherwise any body could hoard the scarce element |
| L4 | A body holding its adult oil eats nothing | Without it a waiting body keeps growing and the recipe stops limiting anything. It also strands rare bony bodies. |
| L5 | A mouthful takes time in proportion to its size | A cost to large bites; fixed by hand |
| L6 | Where an experimenter's cull puts matter (oil to the sediment, bone to the sand) | A choice in the instrument that turned out to matter |

What moved this round, with its control:

| Behaviour | Was | Now | Control that lacks it |
|---|---|---|---|
| How much bone a body carries | Any body could turn burnt oil into bone, and all did | Settles by the lime in the tank: about 3 units a body at 96 grains, 4 to 6 at 288 | `idle`, where bone buys nothing: recipes with bone stay rare |
| How many kinds of body a tank holds | One, in every Ballast tank | Two inherited types that breed true, where lime is short. Found to last 400 days, with and without mutation, only after the panel. | `lime-27`: one type. `clone`, `clone-k`: one type |

**Nothing in this round is marked Emerged without qualification.** The two-type tank is real and lasting on the seeds run, but the test meant to show the types protect each other failed, and the relationship between them (one eats the other) uses a rule that was written.

## Round 3 · Gape

Lime with the lime taken out, and one change of physics: a body has a width and a mouth, and a mouth takes what fits it. [Results](rounds/03/RESULTS.md). Rows not listed are as round 2 left them. Lime and bone are set aside in this world, so rows L1 to L4 and B1 and B2 do not apply here; they are not solved.

| # | After round 3 | State |
|---|---|---|
| S1 | One body. Its width is the cube root of its oil, and its mouth an inherited share of that width. | Removed, with two new authored constants (below) |
| S3 | No thresholds of bone. A mouth swallows whole anything no wider than itself and no narrower than half of itself. Leaves cannot be bitten. This is shorter than a diet table and it is still a rule about who can eat what: wide mouths eat bodies because it says so. | Still written, as geometry |
| S7 | The same steering rule. A body follows the smell of particles only if it can take one, so a grown wide mouth smells nothing. | Still written |
| S12 | A body splits at its inherited adult oil. Five inherited integers, two of them (adult size, mouth share) doing the work. | Replaced by a mechanism |
| S17 | Drawn to scale: a body, its mouth and a particle are in proportion on the glass. | Replaced by a mechanism |

New things an author wrote in round 3:

| # | Supplied in Gape | Why it is there | Does it decide the outcome? |
|---|---|---|---|
| G1 | The slip ratio: a mouth loses anything narrower than half of it | The round's mechanism, a floor under what a mouth can take | **Yes.** Two forms at 2. At 3 the floor was never reached in 200 days and nothing happened. |
| G2 | One size of particle (16) | Kept from Lime | **Yes.** With G1 it puts the line at 32, just where mouths go anyway without a floor (33 to 40). |
| G3 | A mouth is at most three quarters of the body's width | So that prey must be smaller than its eater | Not tested |
| G4 | Width is the cube root of oil, in whole numbers | The simplest size | 940 of 33,000 feeding states are decided by rounding |
| G5 | A body is swallowed whole, by any mouth it fits | So that bodies are things and not a supply of bites | Yes: it is why the large form eats the small |
| G6 | Bodies have a width for mouths and none for room | Not yet built | Bodies overlap and identical ones stack |

What moved this round, with its control:

| Behaviour | Was | Now | Control that lacks it |
|---|---|---|---|
| How many kinds of body a tank holds | Two in Lime where lime is short, held by the amount of lime | Two inherited forms with an empty middle, in 12 of 12 tanks to day 200. Not lasting: 2 of 12 tanks empty by day 400. | `no-slip`: 1 of 12 met both census criteria. `clone`: 0 of 12 |
| What the large form eats | Everything the small form eats, and the small form | Only bodies, from birth, once its parents' adult size passes 42 (a body that starves down can sip again). It has lost the small form's food. | `no-slip`: wide mouths keep taking particles |

**Marked Emerged, narrowly:** a lineage crosses an authored line, stays across it and breeds true, and the middle of the distribution empties. **Not emerged:** what each form eats, where the line falls, where the forms sit in the water, and the rebound of a rare type. The first, second and fourth follow from rules above. Where the forms sit is mostly buoyancy and steering; the one test of it (removing the gulpers) also fed the surface, so it does not say how much.

**A second look at row L6, made after the panel.** L6 said the cull's placing of matter "turned out to matter". On round 3's seeds, with round 2's cull and round 3's scoring: where the oil goes did not change how often a rare bony line recovered (10 of 36 forks still ended differently), and where the bone goes mattered with mutation off. With mutation on there was no matched sham for the cull, so that half is not a clean comparison. With the dead left where they died, the bony type recovered in 12 of 12 tanks with mutation on or off. This is not a replay of round 2's test, which matched its shams and scored recovery differently, and round 2's verdict is left as written.

## Round 4 · Veer

Gape with the steering rule taken out. [Results](rounds/04/RESULTS.md). Rows not listed are as round 3 left them.

| # | After round 4 | State |
|---|---|---|
| S5 | One range for every body: food and other bodies are sensed within one water cell (512 units). Not inherited. | Still written |
| S7 | No steering rule. A body swims along the sum of four sensed pulls and a roaming heading, each weighed by an inherited number (−8 to 8 for the four pulls, 0 to 8 for roaming). Founders follow loose food. | Replaced by a mechanism, with five new authored items (below) |
| S9 | The small-mouthed form's number for larger bodies leans away from them in 12 of 12 tanks (median −1.3), and in 12 of 12 tanks with no hunters (−0.9). Where thrust points, against the nearest wider body, is −0.004 with hunters and +0.081 without (−1 is straight away). Fear of a hunter is not shown. | Not emerged |
| S17 | As round 3. One overlay rings each body by its inherited number for swimming up. Hue still marks family and still does nothing. | Still written |

New things an author wrote in round 4:

| # | Supplied in Veer | Why it is there | Does it decide the outcome? |
|---|---|---|---|
| V1 | Four senses: loose food, narrower bodies, wider bodies, which way is up | Physical quantities a body could feel, none of them "something I can eat" | **Yes.** The dive runs on the fourth. |
| V2 | The body senses add up every narrower (or wider) body in range, by oil and nearness, whether or not a mouth could take it | So that the sense does not name a diet | **Probably.** It is the first reason given for pursuit not evolving. Not tested. |
| V3 | Steering is five whole numbers and a sum | The smallest thing that can be inherited and can differ | Not tested against a richer controller |
| V4 | *Up* and *roam* are single numbers | So that depth and wandering can be inherited at all | **Yes.** One number moves a body through the whole water. A dive is selection on a dial I supplied. |
| V5 | Founders follow food and wander (6, 0, 0, 0, 4) | So that founders survive | Not separated. Tanks held at these numbers for ever (`shadow`) held ten of each form through days 801 to 900 in 11 of 12, the same count as `veer`, over 485 generations to `veer`'s 240. No other founder setting was run. |
| V6 | Thrust is capped by size and costs its cube | Kept from Gape | Not known. It is one possible reason the numbers for other bodies are small. Thrust was not measured by mark and the cost was not varied. |
| V7 | A sense of which neighbour is larger | The council's question | Unresolved. `plain`, without it, matched `veer`'s count of lasting tanks at day 400 (12 of 12) and showed a similar dive. It was not run to day 900, and the claim it was to be compared on failed in `veer` too. |

What moved this round, with its control:

| Behaviour | Was | Now | Control that lacks it |
|---|---|---|---|
| Where the small-mouthed form lives | Under the surface, by buoyancy and my rule | Down in the food: inherited number for up about −4, median height 0.40 | `shadow` (numbers inherited, not used): 5 of 12 tanks show the gap in that number between forms that 10 to 11 of 12 `veer` tanks show, and bodies stay at the top |
| Whether tanks empty | Under round 3's rule: 2 of 12 empty by day 400 on round 3's seeds; on round 4's seeds, 0 of 12 at day 400 and 8 of 12 by day 900 | 0 of 12 empty by day 900 in each of three arms without the rule | `gape` on the same seeds. An association across arms: the rule differs in two ways at once, no arm separates them, and the cause is open |
| Answer to other bodies | None | The inherited number for larger bodies leans away, hunted or not (12 of 12 tanks) | `no-prey`: 12 of 12. `shadow`: 5 of 12 |

**Marked Emerged:** a dive for food, in every tank of `veer`, `plain` and `no-prey`. It is selection on a dial I supplied (V4), and what no rule states is which form takes it. That the large-mouthed form does not is a look made afterwards and needs new seeds. **Not shown:** pursuit, flight from hunters, a living on remains, a third kind of body, a settled tank. **Unresolved:** whether a sense of size is of any use. **Narrowed:** "steering inherited down a line is why it lasts" holds against `scramble` and not against `shadow`.

## Round 5 · Cling

Veer with one rule added: a mouth can take hold of a body far too wide for it and tear mouthfuls. [Results](rounds/05/RESULTS.md). Nothing supplied was taken out this round. Rows not listed are as round 4 left them.

| # | After round 5 | State |
|---|---|---|
| S3 | As round 3, and a second way to eat beside it: a mouthful torn from a body (or, in one side arm, a leaf) that is too wide to swallow. Which bodies bite is inherited; that a body may is written. | Still written, with one more written rule |
| S9 | Where anything too wide to swallow can be held, both forms' inherited number for larger bodies went to about −7.6 of −8 in 12 of 12 tanks, and the small-mouthed form's number for smaller bodies to −5.4. A push away from larger bodies, and for the small-mouthed form from smaller ones too. No escape was measured, and it is one 400-day side arm. | A lead, not emerged |
| S15 | The same thirty sites. In one side arm a leaf can be held and bitten down to a root that cannot be eaten: leaf became 30% of what bodies ate and the plants were cropped. | Still written |
| S17 | As round 4. The overlay now rings a body that is holding on and the body it holds, with a line between them. | Still written |

New things an author wrote in round 5:

| # | Supplied in Cling | Why it is there | Does it decide the outcome? |
|---|---|---|---|
| C1 | That a mouth can take hold at all, and that a holder tears mouthfuls | The council's question | It is the round. |
| C2 | Only a body wider than twice the holder's gape can be held | So that what can be held is what cannot be swallowed, with a gap | **Yes.** With the line at the gape itself (`any`) the tank is a different world: a third of all food taken in mouthfuls, six times the generations, and ten of each form on every day from 300 to 400 in 11 tanks of 12. |
| C3 | Only the one nearest thing is tried | So that taking hold is contact and not a search | Not tested |
| C4 | A mouthful is what the mouth could hold; ten ticks to handle each unit | Kept from how a mouth swallows | Not varied |
| C5 | A holder does not swim and its host carries it | What holding on means | Riding with nothing taken (`ride`) gained a body little, and the number fell below the drift control in 8 of 12 tanks |
| C6 | One inherited number sets both the chance of taking hold and of keeping it | The smallest thing that can be inherited | Not separated. What a body does while it holds is not inherited at all. |
| C7 | A leaf can be held and has a root that cannot be eaten (`weed` only) | The ecology seat's proposal | **Yes** for that arm: every tank's number went to the top of its range. |
| C8 | Nothing ages | Never written, and true since round 1 | **Seen for the first time.** Two tanks ended as a few dozen bodies that fed and never divided for over a thousand days, with one and three deaths in their last 400. |

What moved this round, with its control:

| Behaviour | Was | Now | Control that lacks it |
|---|---|---|---|
| Readiness to take a mouthful | Founders never do | The inherited number at about 6 of 8 over the late window; 5.6 where bodies bite and never attach | `shadow`: 2.5 by drift. `ride` (hold, take nothing): 1.2. By the planned rule "not shown": 9 of 12 above `shadow` at day 400 and 10 of 12 late, with 10 needed on both. |
| The large-mouthed form | Ten of them on every day in 12 of 12 tanks (days 1,101 to 1,200, `shadow`) | In 0 of 12 where small bodies hold and bite | `shadow` and `ride`: 12 of 12. A fork after the panel: 11 of 12 where no hunter can be held, 4 of 12 where only hunters can. |
| Size and number of the small-mouthed form | Divides at about 20; about 250 bodies a tank | Divides at about 12.6; about 490 a tank | `shadow`. Which came first, smaller bodies or fewer hunters, is not settled. In the fork, where hunters cannot be held and stay, the small form is bitten more and does not shrink. |
| Where bodies live, with leaves holdable | Swimming | About 35 a tank sitting on a leaf at day 400; the leaf holds that ended had lasted 66 days on average | No control has leaves without holding. The sitters are not a lineage: 47 of 15,614 children of grazers were grazers. |

**Marked Emerged, by claims made first and met:** the readiness to hold is higher where a mouthful follows than where bodies only ride (`cling` above `ride`, 12 of 12). Against the drift control the same readiness missed its planned bar on one reading of two, so it is not marked. The loss of the hunters was read by a sentence fixed beforehand (9 seeds to 0) and is the firmest thing in the round; it is a loss. **Met as a claim made first:** the two forms' different numbers for swimming up, 12 of 12, owed from round 4. **Not shown:** a lineage that lives by holding, a third way of living, holds that spare the host, clumps. **Found by a fork made afterwards, and it reaches back:** in round 4's world unchanged (`shadow`), with mutation switched off from day 400, the large-mouthed form kept ten bodies on every day from 701 to 800 in 11 tanks of 12, and the small-mouthed form in all 12 ([counts](rounds/05/checks/alone.md)). The rows above for round 4 are as they were measured then, by census with mutation on; this fork is a separate measurement of the same world. An earlier version of this paragraph said the second form was kept up by mutation from the first; that rested on a count that cannot show it, and is withdrawn. Recovery from rarity was not tested. Round 3 had made the same kind of copy of its own world for 200 days (both forms present in 12 of 12, ten of each in 11).

## Round 6 · Bask

Veer with the plants taken out. [Results](rounds/06/RESULTS.md). Rows not listed are as round 5 left them, and Bask does not have round 5's holding on.

| # | After round 6 | State |
|---|---|---|
| S15 | In Bask there are no plants, no bloom and no sediment pool. Bodies turn spent matter back into oil with light. The tank kept itself in 32 tanks of 32. | **Replaced**, by a rule we wrote (B1) |
| S16 | No supplied food to rise or sink. Scraps still sink; spent matter drifts and spreads (B3). | Replaced by a written rule |
| S2 | Height still comes from buoyancy and the inherited number for up. In 4 of 8 `bask` tanks and 7 of 8 from light-side founders that number went to −4 or −5 and bodies filled the water. | As round 4: a dive, not controlled for here |
| S3 | As round 3. Where a wide mouth costs light, 1 tank of 8 kept ten wide eaters through the last hundred days; where it costs nothing, 6 of 8. | Still written |
| S17 | A sail drawn as tall as the share of the body that catches light; body colour from what the body has itself kept. | Still written |

New things an author wrote in round 6:

| # | Supplied in Bask | Why it is there | Does it decide the outcome? |
|---|---|---|---|
| B1 | The part of a body that is not mouth catches light, and turns one unit of spent matter within reach into oil | The round's question: take the plants out | It is the round. `free`, where the share is fixed, kept eaters in 6 of 8 tanks against 1 of 8. |
| B2 | A yield of 16 | The smallest power of two at which founders lived on four development seeds | Not varied. At this yield light is about fifty times what a body can use, so matter is what is short. |
| B3 | Spent matter does not settle: it drifts at half the water's speed and spreads up and down by up to 64 units a tick, lopsided by one unit upward | With a spread of 3 every founder died | Not varied |
| B4 | A lit surface shades the water below it | Carried from the plants' leaves | It costs no body light where bodies are in the top cells; it moves the currents a little |
| B5 | 160 founders and 2,720 units of spent matter at the start; founder mouth 11 or 6 | A tank has to start | **Yes**: wide eaters appeared in 8 of 8 tanks from mouth 11 and 2 of 8 from mouth 6 |

What moved this round, with its control:

| Behaviour | Was | Now | Control that lacks it |
|---|---|---|---|
| Who makes the food | Thirty plants | Bodies, from light and spent matter; 3 to 9% of oil from scraps and 0 to 7% from bodies over the last hundred days | None: it is the rule we wrote |
| Bodies eating bodies | Kept through 1,200 days in Veer's world (round 5's control) | Ten wide eaters on every one of the last hundred days in 1 `bask` tank of 8 | `free`: 6 of 8 |
| A body that cannot eat | None | The under-16 band holds most bodies at the end in 4 of 8 `bask` tanks and 8 of 8 `bask6` tanks | `free`: none in any tank |

## Round 7 · Bud

Bask with the split at division inherited. [Results](rounds/07/RESULTS.md). Rows not listed are as round 6 left them.

| # | After round 7 | State |
|---|---|---|
| S12 | A body that holds its inherited adult oil divides, and the newborn takes an inherited share of it, 1 to 8 sixteenths. From founders at 2 the median went back to 5 to 8; from founders at 8 it stayed at 7 or 8. | **Removed, and put back by residents**: 2 or more above a number that does nothing in 6 of 8 `low` tanks |
| S3 | As round 6. Wide eaters arose in every tank from wide-mouthed founders and were kept to the end in 0 of 8 (`bud`) and 0 of 8 (`half`); copies with mutation off kept them through days 451 to 550 in 5 and 6 of 8. | Still written; the loss needs evolution |

New things an author wrote in round 7:

| # | Supplied in Bud | Why it is there | Does it decide the outcome? |
|---|---|---|---|
| D1 | The share runs from 1 to 8 sixteenths, so a newborn never takes more than half | A newborn larger than its parent is the parent | In `bud` the share starts at the top and can only step down; `low` carries the claim |
| D2 | A newborn appears beside its parent, inside its parent's reach | Carried from every earlier world | A fifth of young born at 2 to 3 units were swallowed by their parent, and more by others. Not varied. |
| D3 | A body starves below the largest of one unit, a quarter of its adult size scaled by its size at birth against an even half, and a quarter of the most it has held | The old rule (a quarter of adult size) kills every small newborn at once | Written on sizes alone after an advisor showed the first wording pushed the share down. Not varied. |
| D4 | A second inherited number that does nothing | The baseline for drift | No; it is a measure |
| D5 | The top of the mouth's range is 12 sixteenths | Carried from round 3 | **Open**: if prey outgrow mouths, this is where an eater can no longer follow by its mouth |

What moved this round, with its control:

| Behaviour | Was | Now | Control that lacks it |
|---|---|---|---|
| The size of young | Half the parent, by rule | Half the parent, or close, by inheritance | `mock`, the number that does nothing: 1 to 6 where the share is 5 to 8 |
| Eating small young | None to eat | Within 44 days in every `low` tank; 2% of young born at 1 to 3 units divide | `narrow`: no young under 4 units |
| A second way of living that lasts | 1 of 8 (round 6) | 0 of 8 in a living tank; 6 of 8 and 5 of 8 with mutation off | The tank itself, mutation on |

## Round 8 · Stay

Bask unchanged, copied on day 150 with stops on mutation. [Results](rounds/08/RESULTS.md). No rule was added to the world or taken from it, so every row is as round 7 left it. What changed is how two rows should be read.

| # | After round 8 | State |
|---|---|---|
| B5 | Founder mouth 11. The line of bodies with an inherited mouth of 11 or 12 on day 150 holds every wide eater; a quarter of that line eats bodies. In living tanks it died out in 3 of 8 and narrowed to a median mouth of 4 to 9 in the other 5. From a founder mouth of 6 (round 6, other seeds) eaters arose in 2 of 8. | **Decides the outcome, more than was marked.** Whether Bask makes eaters or is handed them is untested |
| D5 | The top of the mouth's range is 12 sixteenths | Still open. Not moved this round |
| S3 | Wide eaters kept through days 451 to 550: 0 of 8 living tanks, 4 of 8 fully stopped copies, 6 of 8 with mouth and adult size held, 3 of 8 with mouth held, 1 of 8 with adult size held | Still written. The plan's rule named nothing (4 standing seeds of the 5 needed) |

Things an experimenter wrote in round 8, none of them in the world:

| # | Supplied in Stay | Why it is there | Does it decide the outcome? |
|---|---|---|---|
| T1 | A number can be held still at births, in every body or in one marked line | The test | It is the test. With no stop a tank is round 7's, body for body |
| T2 | The mark: on day 150, a body whose grown mouth is too wide for a particle is "the eaters' line" | A line had to be drawn before the panel | **Yes, for what the by-line arms can mean**: the line is by gape, 7 times in 8 the larger one, and 637 of its 1,167 bodies had no diet class yet |
| T3 | Ten wide eaters on every day of a hundred | Carried from round 7 | Five copies with ten on the last day failed it |

## Round 9 · Deep

Veer's world and plants-with-light, each with and without a lift that falls with size. [Results](rounds/09/RESULTS.md). By the plan's rule the falling lift is not kept, so the base for round 10 has every row as round 4 left it.

| # | After round 9 | State |
|---|---|---|
| L1 | Every body is lifted by the same 16, whatever its size. With a lift that falls with size the hunters sat 12 to 32 points lower on 8 of 8 seeds (read after the panel); the plan's bar was a quarter of the height on 6 seeds and 1 met it | **Kept, by the plan's rule.** Still supplied. An arm with a flat, lower lift is owed before the slope can be credited |
| B5 | Founder mouth 11. In Veer's world the median mouth is still 11 or 12 on day 550 in 8 of 8, and copies with mutation off keep hunters as well as living tanks | **The largest untested supplied thing.** Round 10 starts tanks from a mouth of 9, which cannot swallow its own kind at any size |
| F1 | Light as a food, added to Veer's world | **Tried and left out.** Hunters kept in 0 of 8; the tank becomes one mixed way of living |
| S4 | Hunters beside sippers through days 451 to 550, tank and copy: 6 of 8 in Veer's world, 8 of 8 with the falling lift, 0 of 8 and 0 of 8 with light | Written. A way of living is now read from what a body kept in its own life, not from its gape |

Things an experimenter wrote in round 9:

| # | Supplied in Deep | Why it is there | Does it decide the outcome? |
|---|---|---|---|
| T4 | The still point of the falling lift: two particle widths | The seat's three barely acted on development seeds | **Yes.** It was moved after a look, and it sets the level as well as the slope |
| T5 | "Moved down" means a quarter of the water's height | A bar had to be written before the panel | **Yes, for the name.** The shift was real and smaller |
| T6 | A hunter is a grown body with a fifth or more of its kept oil from bodies not its own young | Diet in place of gape, asked for by round 8's reviews | It moves a few tanks across the bar of ten: both `veer` misses were by one and two hunters |

## Round 10 · Kin

Veer's world with no rule changed, started four ways. [Results](rounds/10/RESULTS.md).

| # | After round 10 | State |
|---|---|---|
| B5 | Founder mouth 11. From founders with a mouth of 9, who cannot swallow one another at any size, hunters arose in 8 tanks of 8 and were kept beside sippers in 7, alive and in a copy with mutation off. With every child an exact copy, no body was ever swallowed in 8 of 8 | **Replaced as the source of the hunters.** The founders' mouth still sets how long the tank takes: first ten hunters by day 4 to 78 from 9, by day 2 to 4 from 11 |
| M1 | The top of the mouth's range, 12 sixteenths. Hunters' median mouth is 12 in 8 of 8 tanks and the sippers' 11 or 12 | **Still supplied, and now the largest supplied thing.** Every tank ran to it. No arm moved it |
| M2 | A wide mouth costs nothing: no drag, no lost light, no leak of small food | **Still supplied.** It is why the mouth widens in sippers as well as hunters, and so why the mouth does not mark a way of living |
| G1 | A mouth swallows whole what is no wider than itself and no narrower than half of itself; every particle is one size | **Still supplied.** Together with M1 these draw the line a late-dividing body crosses to become a hunter |
| S4 | A hunter is a kind by descent: at least four fifths of hunters and at most a fifth of sippers had a hunter for a parent, in 6 of 7 copies | Written, at its bar exactly. Not a kind by size: size alone sorted the two in 0 tanks of 7 |

Things an experimenter wrote in round 10:

| # | Supplied in Kin | Why it is there | Does it decide the outcome? |
|---|---|---|---|
| T7 | Founders' mouth 9 | The widest mouth with which no founder can swallow another at any size, by the model's tables | It sets the question. A look from 8 on two development seeds also made hunters; that was not a panel |
| T8 | The mouth held still in every body (`locked`) | To ask whether hunters arise without it | **Yes, for one name.** Only the mouth was held. The mirror arm, only the mouth free, was not run in round 10. Run on 15 December 2026: hunters in waves, none kept ([results](next/01/RESULTS.md)) |
| T9 | Body colour drawn from a body's kept diet; a jaw drawn at its true gape; a swallow drawn as an event | So that a viewer can see who lives how | It decides what the page shows and nothing in the water: the page's tank matched the panel's line to the body on days 5, 40, 100 and 300 of the opening seed. A reader with the colour removed picked hunters at about chance |

## At the end of ten rounds

The last tank is [Kin](http://127.0.0.1:5391/kin/): Veer's world from founders who cannot swallow one another. Against the eighteen things Shallows supplied (S1 to S18 at the top of this file), by what became of each. The same list, in plain words for the gallery, is in [supplied.json](supplied.json).

**Replaced by a mechanism, with a control.**

| Shallows supplied | What stands in its place in the last tank | Shown in |
|---|---|---|
| S1 Five species from a table | One body. Reach, stride, width and gape follow from its oil and inherited numbers. Two ways of living arise from identical founders and breed true with mutation off | Rounds 3, 4, 10 |
| S2, S4, S6 Lanes, feeding depths, floors and ceilings | Height comes from buoyancy and an inherited number for swimming up. The small bodies evolved a dive in every tank; a tank that cannot change stays a strip at the surface | Round 4; `still` in round 10 |
| S7 Movement style by species | No steering rule. A body swims along a sum of what it senses, each weighed by an inherited number | Round 4 |
| S11 Nobody dies | Starvation below a quarter of adult size, and being swallowed. Matter stays in the tank | Round 1 |
| S12 Nobody is born | Division at an inherited size, with one-step mutation. In Bask's world the even split itself was made inherited and the residents held to it | Rounds 1, 7 |
| S13, S14 Free movement, an excretion schedule | Living and thrust burn oil; a share of each meal passes through as a scrap | Round 1 |
| S17 Anatomy from the species label | Drawn to scale from what the body is and has eaten | Rounds 1, 9, 10 |
| The hunters themselves (S3 in part, B5) | Lines that divide late and can no longer hold a particle, arising from founders who cannot eat each other | Round 10 |

**Removed, with nothing in its place.** S8 schooling. S9 fear: an inherited lean away from larger bodies appeared, with and without hunters, and no escape was ever measured. S5's range by species: there is one range for every body.

**Still ours in the last tank**, largest first.

1. **The fit rule and its two constants** (G1): what counts as food for whom. The second way of living is a body crossing a line this rule draws.
2. **The top of the mouth's range, and that a mouth is free** (M1, M2).
3. **One particle size, from thirty plants at fixed sites** (S15, S16). Round 6 took the plants away in another world, and that world lost its hunters.
4. **The four senses and the one-cell range** (S5), and that steering is a weighted sum.
5. **A uniform lift of 16** (L1). The falling lift acted and missed its bar.
6. **Division into two equal halves** in this world (B4). Made inherited in Bask's world only.
7. **Mutation: one step, chance 1 in 16 per number** (B5 of round 1). Never made evolvable.
8. **Nothing ages.** A body that does not starve and is not swallowed lives for ever.
9. **The water** (S18): sun, tide, heat and currents. The open energy flow, kept by design.
10. **What we paint** (T9): colour from diet. A viewer told nothing cannot yet sort the kinds by shape.

**Tried as a replacement and failed or left out.** Bone as the price of biting (round 1). Lime as a scarce second element (round 2). Leftovers as a food (round 4). A mouth that holds on (round 5). Light as a food in the same tank as hunters (rounds 6 and 9). An inherited split (round 7, no new way of living). A lift that falls with size (round 9).
