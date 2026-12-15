# Growing an aquarium: research journal

[Synthesis](SYNTHESIS.md) · [What next](NEXT.md) · [After: the mirror arm](next/01/RESULTS.md) · [Roadmap](ROADMAP.md) · [What is still supplied](SCAFFOLD.md) · [Gallery](http://127.0.0.1:5391/emergence/) · Rounds: [1 Ballast](rounds/01/RESULTS.md) · [2 Lime](rounds/02/RESULTS.md) · [3 Gape](rounds/03/RESULTS.md) · [4 Veer](rounds/04/RESULTS.md) · [5 Cling](rounds/05/RESULTS.md) · [6 Bask](rounds/06/RESULTS.md) · [7 Bud](rounds/07/RESULTS.md) · [8 Stay](rounds/08/RESULTS.md) · [9 Deep](rounds/09/RESULTS.md) · [10 Kin](rounds/10/RESULTS.md)

This programme starts from [Shallows](../shallows/README.md), an aquarium whose five species, diets, depths and habits were all written by hand, and tries to replace each written behaviour with something the residents find for themselves. Each round takes one step, tests it against controls on seeds that were not used to build it, and says plainly what emerged, what is still supplied and what failed.

How to read the evidence labels used below:

- **Supplied**: an author wrote the behaviour as a rule.
- **Inherited**: the behaviour differs between bodies because of numbers copied from a parent.
- **Learned**: the behaviour changes within one body's life. Nothing here does this yet.
- **Emergent**: a pattern across bodies that no rule states and that a control without the mechanism does not show.

## Round 0 · What Shallows is (13 December 2026)

Watched in the browser before changing anything ([frames and a recording](evidence/r01-shallows/)). It is a handsome tank with a visible food web: silversides school near the top, grazers work the leaf tips, a lancer darts into the school, jellies pulse, shrimp crawl on the sand.

Every one of those sentences is a rule somebody wrote. The inventory in [SCAFFOLD.md](SCAFFOLD.md) lists eighteen. There is no birth and no death, so nothing can change across generations.

One number to carry forward. Measured without using species labels (the information between an eater and the type and depth of its food), Shallows has **3.5 effective feeding guilds** on four seeds over 42 tank days. That is the authored target. A world with one kind of resident scores 1.

## Round 1 · Ballast: one kind of body

**Question.** With one kind of body and no species rules, do different ways of feeding appear and persist?

**Council.** Nine seats answered independently from the evidence alone ([record](rounds/01/)). Five separate seats proposed some form of a body-composition trade-off. The wildcard seat dissented: one resource chain predicts one winner, and only a second conserved element gives two bodies something to disagree about. The skeptic asked for a clone control, a meal-shuffle baseline and a test that separates "bodies at different depths" from "bodies that are different". The visual seat asked that anatomy be computed from what a body is and has done, never from a label.

**Chosen.** One body made of two things: oil, which floats and is fuel, and bone, which is burnt oil, sinks, and lets a mouth bite leaves and softer bodies. Four inherited numbers. Birth by splitting, death by starvation, carrion. The two-element idea is kept for round 3 and mouth geometry for round 4. Full plan, written before the panel: [rounds/01/PLAN.md](rounds/01/PLAN.md).

**Three ways to a dull tank, found while making it viable.** Development used seeds 1 to 4 only and never looked at a guild score. Each first attempt collapsed to uniformity for a different reason, and each is a small result about what a rule set needs:

1. *The starving swarm.* If a body lives until its last unit, the best strategy is to be tiny and many. About 860 bodies of mass 3 sat at the surface and none could ever hold one whole unit of bone. A body needs a minimum viable size.
2. *The cannibal ladder.* If any bonier body may bite any softer one, bone is an arms race with one winner. A two-layer tank appeared around day 17 and collapsed into 30 armoured cannibals. Predation needs a size relation, not only a rank.
3. *Eating the factory.* If plants grow at a fixed rate and can be cropped to nothing, grazers hold them at nothing and the particle rain that feeds everyone else stops. A producer needs a part that cannot be eaten.

**Reviews before the run.** Two plan reviewers and one code reviewer each changed the experiment. The plan reviews split the "bone does nothing" control into its two halves and added a control with variety but no mutation. The code review found that one arm started with a third more energy than the others, that the shuffle control could crash, that the baseline for the guild score moved food totals, and that my test for "diets differ in both directions" was true of any two different diets. All were fixed before any panel seed was run ([review](rounds/01/prepanel-sol.md)).

**Result: no lasting differentiation.** Sixteen fresh tanks, eight arms, 208 tank days ([results](rounds/01/RESULTS.md)). Every tank ended as one bone type living near the sand and eating all four foods. Diet grouped by inherited type was no different from clones, and scrambling inheritance changed nothing. All four criteria written beforehand were missed.

**What the reviews changed.** Three independent reviewers read the draft. The science reviewer cut back most of my positive claims: bone, grazing and predation are choices among bodies the rules already allow (the no-mutation arm with variety reaches them too), the move to the sand is the buoyancy rule doing what it says, and scrap eating needs no evolution at all. Two of my own tests were badly designed, and the results now say so. The code reviewer found the size series tracks the inherited adult size, not body mass, and that one control changes two things at once.

**What the glass showed that the numbers hid.** The visual reviewer saw "two kinds, bottom-dwellers and midwater swimmers" at day 208. I had drawn every feature from a body's current state, so I assumed that was one kind looking different after different meals. Colouring by inheritance showed the eye was right in that tank: a light midwater grazer and a heavy sand scavenger, inherited, with different diets. Then a longer run showed it was temporary. Two types were present together at day 208 in 3 of 16 tanks. They lasted at least 104 days in that one tank and less in the other two, and by day 365 one type was left in all four tanks I followed.

![Day 208, seed 101, rings coloured by inherited type](evidence/r01-ballast/evolve-day208-types.jpg)

Three things to carry forward:

1. **A ladder is not a niche.** If a better-equipped body can do everything a simpler one can, there is one best body. Differences must cost something that cannot be bought back.
2. **Position fools the guild measure.** Identical clones scored highest on "who eats what where". Only diet by inherited type counts from here.
3. **Watch with an inheritance overlay as well as without.** State-drawn anatomy is honest about the body and silent about its lineage. The unaided view raised the right question and the overlay answered it.

**Still supplied after round 1**: the steering rule, the bite rules, sensing range, the plants, food buoyancy and the water. **Removed**: species tables, lanes, floors and ceilings, schooling, fear. **Replaced by a mechanism**: birth, death, the cost of moving, excretion, and anatomy.

**A note added after round 2's code review.** The reviewer looked again at round 1's two post hoc scripts and found that the valley flag can accept bins that are not peaks, and that the long-run script drops bone genes outside 2 to 12. No number printed in round 1's results is wrong because of either. The scripts are left as they ran.

## Round 2 · Lime: a second element (13 December 2026)

**Question.** If bone must be made from a scarce second element, do a boneless and a bony way of living coexist?

**Why this round came first.** Both critics of round 1 said the same thing: in Ballast every food becomes one currency and a capability never costs another capability, so better movement would only make better climbers of one ladder. Metabolism moved ahead of locomotion.

**Council.** Nine seats, alone ([record](rounds/02/)). Candidates: a second conserved element (chosen); a jaw whose shape limits what it bites (kept for a later round); a window in which prey is too big or too small to eat (kept as the minority view); bodies with volume (kept). Plan and criteria, written first and revised after two plan reviews: [rounds/02/PLAN.md](rounds/02/PLAN.md).

**Chosen.** Lime is a conserved element: loose grains that sink and are lifted by rising water, or bone in a body. An inherited recipe says how much bone a body must hold before it can divide. A body with its adult oil but short of bone eats nothing and waits. Eight arms: four amounts of lime, bone that does nothing, two clone controls, and scrambled inheritance. A new instrument copies a running tank exactly, so one thing can be changed and both run on.

**Before the run.** The code reviewer found that copying a tank nudged the water's heat by one step, so a copy was not a copy, and that my diet eligibility counted units where the plan said bites. A second pass found that the analysis could print a hopeful reading beside a failure. All were fixed before the world was frozen, and the panel ran from that commit on seeds 201 to 212.

**Result: two types, and the test for coexistence failed.** ([results](rounds/02/RESULTS.md)) With lime short, all 12 tanks held a boneless and a bony inherited type through day 200. With a little more, 5 of 12 did. With plenty, none did, and none where bone buys nothing. Then each type was made rare in a copy of its own tank. The boneless type came back in 15 of 15. The bony type came back in 7 of 15, where 10 were needed. By the rules written beforehand that is a failure, and it is reported as one. Neither type has a food of its own: the bony type eats everything the boneless one eats, and the boneless one as well.

**What the reviews changed.** The science reviewer said my draft blamed the test too much. I had scattered culled bone on the sand, out of reach of survivors at the surface; but the matching controls scatter bone too and the bony type grew there, so being rare is itself bad for it. The reviewer also called the predator "supplied", since biting softer bodies is a rule I wrote, and suggested that mutation simply keeps re-making boneless bodies. The code reviewer pointed out that nobody had counted who eats whom. The visual reviewer could not see one bite, and showed that my overlay hid what each body eats.

**Four looks afterwards, none of them planned.** On the panel's own tanks, checked by hash:

1. Both types were still there at day 400 in all 17 two-type tanks.
2. Rare bony survivors mostly sat full at the surface, unable to finish their recipes, while the boneless type doubled or more around them.
3. The boneless type breeds true (40 of 20,349 births had a bony parent), lives about a day and dies by being eaten. The bony type lives about fifty days and takes nine tenths of its flesh from the boneless type.
4. With mutation switched off, both types still held to day 400.

So mutation is not what keeps the boneless type in the tank late on, though it did put it back early in at least four tanks where it had gone. What is in the tank is a fast prey and a slow predator that last. Why they last is a guess: lime caps how many predators there can be.

![Day 200, seed 201, 96 grains of lime. Rings show the inherited recipe: blue calls for no bone.](evidence/r02-lime/lime-1-day200-rings.jpg)

**Through the glass.** The three lime levels look like three different worlds with no text at all: a striped raft at the surface when lime is short, bony bodies crowded on the sand beside a white heap of unused grit when it is not. Within one tank the two types cannot be told apart without the overlay, and both live at the surface. A viewer sees a crowd, not a hunt. Bites on bodies are now drawn as short red strokes, and they are still too small to follow at this scale.

Three things to carry forward:

1. **A cap is not a niche.** Lime did not break the ladder of round 1. It limited how many bodies can stand on the upper rungs. That is enough for two types to last and not enough for each to have something the other cannot take.
2. **A test can fail for the world's reasons and the test's reasons at once.** Where the culled matter goes is part of the experiment. Next time it stays where the body was, and mutation stays on.
3. **Count who does what to whom before telling a story about it.** The predator story was a third of a diet table until the bites were counted by eater and eaten.

**Still supplied after round 2**: the steering rule, the bite rules (predation included), sensing range, the plants, food buoyancy, the water, and now the amount of lime, how grit sinks, and the rule that a full body stops eating. **Replaced by a mechanism this round**: how much bone a body carries is now limited by matter in the tank and set by an inherited recipe, where in round 1 any body could turn burnt oil into bone.

**Next.** Both critics, asked separately, said to give bodies size in space ([Opus](rounds/02/reflect-opus.md), [Sol](rounds/02/reflect-sol.md)). They differ on how: a mouth that is too wide for small food and too narrow for large, or bodies grown from attached tiles. Both want a fair rarity test on Lime run beside it. See the [roadmap](ROADMAP.md).

**A note added after round 3 (13 December 2026).** Round 3 ran its own rarity test on Lime, on fresh seeds (321 to 332), with the dead left where they died and mutation on. The bony type recovered in 12 of 12 tanks. Looked at afterwards, with round 2's cull and round 3's scoring: it also recovered in 12 of 12 with mutation off, and failed (3 of 12) only when mutation was off *and* the dead bodies' bone was carried to the sand. Where the oil went did not change the count, though 10 of 36 forks ended differently. No sham with mutation on was run for the cull, so "only with mutation off" rests on one matched comparison. That sits badly with my sentence in round 2 that "a fairer cull would not turn these forks into passes", and with lesson 2 above, which blamed where the matter went and did not mention mutation. It is not a replay of round 2's test, which matched its shams by head count and scored recovery by another rule, and it does not turn round 2 into a pass: the sentence written for it beforehand reads "unclear". Round 2's files and verdict are as they were.

## Round 3 · Gape: a mouth takes what fits (13 December 2026)

**Question.** If what a mouth can take is bounded below as well as above, do two inherited forms arise from identical founders, breed true and last?

**Why this round.** Both critics of round 2 said bodies needed size: in Lime the bony type could eat everything the boneless one could, and the boneless one as well. A ladder with a cap on it is still a ladder.

**Council.** Nine seats, alone ([record](rounds/03/)). Candidates: a mouth with a window (chosen); bodies grown from tiles (kept); attack and defence both drawn from lime (kept as a proposal; the cycle it relies on is close to supplied). The wildcard held that no ordered trait can give two protected types and asked for an unordered interaction; the plan wrote down what result would count against that. By that sentence the premise reads "wrong for a trait with a window", but the sentence leans on the recovery test, which the reviews later showed proves little here, and the two forms did not last. I count the premise as undecided. Plan and criteria, written first and revised after two plan reviews: [rounds/03/PLAN.md](rounds/03/PLAN.md).

**Chosen.** A body's width is the cube root of its oil. Its mouth is an inherited share of that width. A mouth swallows whole whatever is no wider than itself and no narrower than half of itself. Every particle is one size, so a grown mouth wider than two particles can no longer hold one and must swallow bodies. Five arms: the world; no lower bound; nobody is food; a wider window; no mutation.

**Before the run.** Three code reviews, with seven blockers in the first and none in the third. None was in the world's rules; all were in how I would have measured it: a rehearsal file a real run could have picked up, a verdict that could print a hopeful sentence beside a failure, a claim about one arm inferred from head counts. I also broke one of my own gates, by reading a rehearsal on development seeds that I had said I would not read, and the plan says so. The world, runner and analysis were frozen and the panel ran from that commit on seeds 301 to 312.

**Result: two forms in every tank, at the one setting where my rule could make them, and not lasting.** ([results](rounds/03/RESULTS.md)) From 160 identical small-mouthed founders, all 12 tanks held two inherited forms by day 200: a small sipper and a large gulper that lives on sippers, with almost nobody between them (26 bodies of 1,312, and none with a grown mouth from 34 to 38). Without the lower bound, 1 tank of 12 met the same two census criteria. Every criterion written beforehand was met.

Then the limits, which are most of what the round taught:

- With the window widened (ratio 3) no mouth ever reached the floor and nothing happened. The result holds at one setting of two constants I chose.
- The science reviewer showed that four of my eight criteria were low bars once a body can be food, and that "each recovers when rare" is mostly the rule: a rare hunter sits among its food.
- Run on to day 400, two of twelve tanks emptied. The sippers were eaten out, and the gulpers, which can eat nothing else, were gone within 23 days. Gulpers were larger at the last census than at day 200 in all twelve tanks, and still rising at the last step in five.
- I called this a size race in my draft. Two reviewers called that a story told from two trends, and it is: gulpers eating gulpers would grow gulpers with no sipper involved, and thinned sippers each get more food.

![Day 332, seed 305. No sipper is left. The gulpers cannot eat the bloom rising under them.](evidence/r03-gape/gape-305-day332.jpg)

**Through the glass.** At day 200 this is the first world where two kinds can be told apart with no overlay: a row of large red bodies under the surface, small yellow-green ones in the bloom below. The visual reviewer then took the picture apart. Red is diet, which repeats my rule. The row at the surface is my buoyancy and my steering: a grown gulper smells nothing it can eat and floats up. Remove the gulpers and four fifths of the sippers are in the top layer within a day, though the removal also leaves a pulse of food there, so this does not separate the two causes. Only size is inherited, and it is modest. The most striking image of the round is mostly authored. The end of a tank is striking too, and that one nobody wrote.

Three things to carry forward:

1. **A new distinction is not a new kind of life.** Three rounds, three pieces of physics, and each produced exactly the one split it could: bone or none, lime-limited or not, too wide for particles or not. Each time one side eats the other because a rule says a body is food. Nothing yet has made a third kind or a behaviour.
2. **Where a rule draws a line, show a setting where it does not bite.** The ratio-3 arm was the most useful thing in the panel, and it said the result lives at one point.
3. **Day 200 is not the end.** For the second time in three rounds the long run changed the reading. From now on a long run and a copy with mutation off are in the plan, with their own written criteria.

**Still supplied after round 3**: that a body is food for any mouth it fits, the slip ratio, the one particle size, the cap on the mouth, the steering rule, sensing range, buoyancy, the plants and the water. **Removed this round**: bone thresholds for biting; in their place, geometry. **Emerged, narrowly**: a lineage that crosses an authored line, stays across it and breeds true, with the middle empty; a hunter that from birth can eat nothing else.

## Round 4 · Veer: steering by five inherited numbers (14 December 2026)

**Question.** If no rule tells a body where to swim, and each body steers by five inherited numbers, do hunters come to hunt and prey to flee, and do fewer tanks end with the hunters eating the last of the prey?

**Why this round.** Round 3's picture was mostly my steering rule: one rule moved the eater and the eaten, and put the row of hunters under the surface. "No body does anything", as one critic put it.

**Council.** Nine seats, alone ([record](rounds/04/)). Four proposed inherited steering in different forms. Two proposed a hold on the scenery (a fan that grips, a tether that pins). The wildcard said two foods may cap a tank at two forms, and proposed that what passes through a mouth leave as a particle of its own size. Tiles and the lock-and-key bite were carried from earlier rounds and set beside them. Chosen: steering, with the wildcard's remains as a side arm. The brief named no candidate but was not blind, and the plan says so. Plan and criteria, written first: [rounds/04/PLAN.md](rounds/04/PLAN.md).

**Chosen.** Gape with one rule replaced. A body senses the pull of loose food, of every narrower body, of every wider body, and which way is up. Four inherited whole numbers from −8 to 8 weigh those, and a fifth from 0 to 8 weighs a roaming heading. Food and bodies are sensed within one water cell. Thrust is limited by the body's size and paid for by its cube. Eating is by touch. Founders follow food and wander, and take no notice of bodies. Seven arms: the world; one body sense with no size in it; a shadow where the numbers are inherited and do nothing; newborns given a random body's numbers; no body is food; round 3's rule; round 3's rule with remains.

**Before the run.** Three code reviews by Sol, with five blockers, then three, then two. As in round 3, none was in the world's rules apart from one thrust that could exceed its limit; the rest were in how I would have scored it: a rehearsal file a real run could pick up, a window off by one day, a veto that did not void what it should, rows that could pass without their evidence. The fixes after the third review were not reviewed again, which the plan and results state. The panel ran from the frozen commit on seeds 401 to 412: 84 tanks, 144 common gardens, 144 deafened copies, 12 still copies, no job failed.

**Result: a dive evolved, and a chase was not shown.** ([results](rounds/04/RESULTS.md)) Of ten claims written beforehand, three were met, and each of the three means less than its name.

- **The panel did not show hunters coming to steer at smaller bodies** by day 200 (the number pointed that way in 5 tanks of 12, where 10 were needed). With that sense removed, the matter a hunter swallowed in a day was 1.00 times what it had been (median; 0.94 to 1.12), and no tank showed the drop of a quarter I had asked for.
- **A flight from hunters was not shown.** The small-mouthed form's number for larger bodies leans away from them in every tank (median −1.3), and it leans the same way in every tank where nothing can eat them (−0.9). The plan required that the claim be renamed in that case, and it was. This is a number, not a watched movement: where thrust actually points, measured against the nearest wider body, is −0.004 with hunters and +0.081 without, on a scale where −1 is straight away.
- **What evolved, in every tank of three arms, was a dive.** The small-mouthed bodies' number for swimming up went from 0 to about −4, with or without hunters. I had seen that in the rehearsal on development seeds and the plan says so. What I found only after the tables is that in `veer` the large-mouthed form's number is about −1.7: the prey go down into the food and the hunters mostly do not follow. That comparison is a lead and needs its own claim on new seeds.
- **Both forms lasted in all twelve tanks to day 400**, and no tank emptied.

**The reviews, and the run they asked for.** Three reviewers read the draft ([science](rounds/04/review-science.md), [code](rounds/04/review-code.md), [eyes](rounds/04/review-eyes.md)). The code seat rebuilt every table from the panel file, byte for byte. The science seat took back one of my findings (that the forms differ in how much they wander: the shadow shows the same), and said the test of pursuit was weak: the sense of smaller bodies adds up bodies a mouth cannot take with those it can, the food sense already leads hunters to their prey, and hunters had a seventh as many births. All three asked for the tanks to be run on, because at day 400 `veer` had lived 128 generations and round 3's world 278. I wrote what would count, committed it, and ran four arms to day 900.

| Arm | Ten of each form, every day 801 to 900 | Empty by day 900 |
|---|---|---|
| Steering evolves | 11 of 12 | 0 |
| Steering inherited but unused (shadow) | 11 of 12 | 0 |
| Steering scrambled at birth | 2 of 12 | 0 |
| Round 3's steering rule | 4 of 12 | **8** |

Three things to carry forward:

1. **The tanks that emptied were the ones under the rule I wrote to make hunters hunt.** Under round 3's rule eight of twelve emptied; in three arms without it, on the same seeds, none did. Why is open. This is a comparison across arms that I did not plan, round 3's rule differs from the others in two ways at once, and the figures for how far its size race went come only from the four tanks that were left. The fork that takes out only the chase is owed.
2. **Evolved steering was not needed for the forms to last on these seeds.** The shadow, which cannot evolve steering, met the same count (11 of 12). What evolved steering changed is the picture (bodies through the whole water, the food eaten) and the pace (240 generations in 900 days against 485).
3. **A weak test gives a weak negative.** "Hunters do not chase" is not what was shown. With this sense, at day 200, they had not come to. By day 900 they leaned that way in nine tanks of twelve, one short of the bar.

![Day 200, seed 404. Small-mouthed bodies are down among the plants and the loose food is nearly gone. The larger bodies keep to the top.](evidence/r04-veer/veer-404-day200.jpg)

**Through the glass.** `veer` looks like a stocked tank: bodies through the water and the weed, larger ones under the surface, clear water. The shadow and round 3's rule look like round 3: a crowded line at the top and strands of uneaten food hanging under it. Nothing on screen shows a chase or a flight. A still frame could not show one, and the panel's measures did not find one. The visual reviewer found that hue, which is family and does nothing, is what a viewer reads as kind, and that the overlay I shipped ringed bodies by the one number that hardly varies. I changed the overlay to the number for up. No reviewer has seen the new frames.

**Where this leaves the programme.** Veer kept Gape's two forms and added none. Every kind of resident is still a position on one scale I wrote (the gape), with one relationship (swallow what fits). Giving bodies steering did not add a third, and what limits the number of forms is still open. Both critics now say the next change has to be in what a body is or in what it leaves behind, and they differ on which ([Opus](rounds/04/reflect-opus.md), [Sol](rounds/04/reflect-sol.md)).

**Still supplied after round 4**: the four senses and what each reports, that steering is five numbers and a sum, the founders' habit of following food, the cost of thrust, the lift on every body, the fit rule, the one particle size, splitting in two, that a body is food. **Removed this round**: the steering rule. **Emerged**: a dive for food. **Seen in the inherited numbers, not as movement**: a lean away from larger bodies, hunted or not, growing from −1.3 at day 200 to −3.9 at day 900; the hunters' number for smaller bodies near zero at day 200 and about +1 at day 900. **Not shown**: pursuit, flight from hunters, a living on remains, a third kind, a settled tank.

## Round 5 · Cling: a mouth that holds on (14 December 2026)

**Question.** If a mouth can take hold of a body far too wide for it to swallow, ride on it and tear mouthfuls from it, does some lineage come to live that way beside the two forms that already exist, without killing what it holds?

**Why this round.** Every relationship so far was "swallows", and it runs one way along one scale. Round 4's critics asked for a change in what a body is or in what it leaves behind.

**Council.** Nine seats, alone ([record](rounds/05/)). Six proposed that bodies hold on to each other, in two forms: hold and bite (the two Opus seats) and hold and take nothing (the four Sol seats). The wildcard said that with one supplied food a consumer and a consumer of consumers is all one should expect, and proposed that residents make the food sizes. No seat proposed either thing round 4's critics had asked for. My own lean, bodies built from parts, got no support and I did not take it. Chosen: hold and bite, with hold-and-take-nothing as an arm. Fixed in the plan: if no third way of living came of it, the wildcard's view gains and round 6 goes to foods. [Plan and criteria, written first](rounds/05/PLAN.md).

**Chosen.** Veer with one rule added. A body that swallowed nothing this turn may take hold of the one nearest body in reach if it is wider than twice its own gape, with a chance set by one inherited number, `hold`, from 0 to 8. Founders have 0. A holder does not swim, its host carries it, and each turn it tears a mouthful or waits. Seven arms: the world; the number inherited and unused; bite once and never attach; hold and take nothing; the number not handed down a line; anything too wide to swallow can be held; leaves can be held too.

**Before the run.** Three code reviews by Sol: twenty blockers, then six, then one. Unlike rounds 3 and 4, some were in the world's own rules: the first review found five (a nearer body was passed over for one that could be held, bodies that never attach bit a tick early, a host's thrust used a rider that was gone, a leaf could be held however small), and the second one more (a hold could outlive a death inside one tick). The rest were in how I would have scored it. The measure was checked first on tanks with a planted line of holders: it found them in 4 of 4, but only when the line was also given a narrow mouth. Five small fixes after the third review were not read again. The panel ran from the frozen commit on seeds 501 to 512: 84 tanks, four arms to median generation 500 (days 1,165 to 2,279), no job failed, no tank emptied.

**Result: no lineage came to live by holding, and tanks where small bodies hold and bite did not keep their hunters.** ([results](rounds/05/RESULTS.md)) Of seven claims two were met.

- **The primary claim failed, 0 of 12.** In no tank were there ten biters among the small-mouthed bodies through the late window, and a biter's children were biters about one time in four. Mouthfuls were 2% of the oil bodies swallowed. A body with a high `hold` is a particle feeder that takes a mouthful when something wide is beside it.
- **The number rose all the same** wherever a mouthful comes with it: to about 6 of 8 in the world, 5.6 where bodies bite and never attach, 7.9 where leaves can be held, against 2.5 where it does nothing and 1.2 where bodies hold on and take nothing. By the rule I wrote this is "not shown": the bar was met over the late window and missed at day 400, because the rise is slow.
- **A held body was worse off**: alive or divided a day later about seven tenths as often as an unheld body like it (median tank). I had expected most holds to leave the host no worse.
- **The hunters were not kept.** By the sentence fixed before the panel (ten of each form through a tank's late window), 9 control tanks lasted and no tank of the world did. On the same calendar days, 1,101 to 1,200, no tank of the world had ten of each form on every day. All twelve had where the number does nothing, all twelve where bodies hold on and take nothing, and six of eleven where bodies bite once and never attach. The form kept arising again, and three tanks had some on their last day. It began by day 150, when few bodies yet held on. This I did not predict.

**The reviews, and the fork they asked for.** Three reviewers read the draft ([science](rounds/05/review-science.md), [code](rounds/05/review-code.md), [eyes](rounds/05/review-eyes.md)). The code seat streamed all 84 tanks and corrected five of my summaries. Both it and the science seat said my account of the hunters (small bodies hang on a wide one and weigh it down) did not fit its timing. I counted again and wrote a second account (bites make the small form shrink, so fewer wide-mouthed children are born). Then I ran the fork both had asked for, with its reading committed first: the same world where a large-mouthed body cannot be held, and where a small-mouthed body cannot.

| Who can be held and bitten | Tanks of 12 with ten hunters every day, 301 to 400 |
|---|---|
| Nobody | 12 |
| Small-mouthed bodies only | 11 |
| Large-mouthed bodies only | 4 |
| Both, bitten once and never held | 5 (4 with ten of each form asked for) |
| Both | 1 |

By the table I had fixed this gives no reading, because 4 is neither "kept" nor "lost". What it shows without the table: my second account was wrong (small bodies bitten more than in the world did not shrink, and the median tank had more hunters than the control), and my first was a third right. It points at what is done to the hunters themselves, and set beside the arms where they are only bitten or only ridden, most likely the mouthfuls. Hunters took about 0.4 a day each where the median tank had half as many. That is a rate seen and not a dose tested.

**What I then called the round's real finding was wrong.** I counted, over the first 400 days and in all four long arms including the control, that the hunters' own births fall short of their deaths, while wide-mouthed children were born to small-mouthed parents. I wrote that the hunters do not replace themselves, that they are a form topped up from outside, and that this is why a small extra loss halves them. I gave it to both critics as a fact, and both built on it. When I called the round ready to close, a reviewer of the closing records pointed out that the count is an identity: any form that holds its number while new members arrive shows exactly that shortfall, whether or not it would last alone. Checked against my own table, it is one, to the body.

So I ran the fork that tests it, with its reading fixed first ([plan](rounds/05/FORK2.md), [counts](rounds/05/checks/alone.md)): the twelve control tanks, which are Veer's world, run on from day 400 to day 800 with mutation switched off, so that no small-mouthed parent can bear a wide-mouthed child.

| | Tanks of 12 with ten hunters on every day, 701 to 800 | Median hunters at day 400 | 600 | 800 |
|---|---|---|---|---|
| Mutation off from day 400 | 11 | 47.5 | 35.5 | 33 |
| Mutation on (the panel) | 12 | 47.5 | 42.5 | 37 |

**The hunters replace themselves.** With heredity frozen each tank sorted down to two to four exact kinds of body, at least one of each form; both forms were there on every day in all twelve, and the hunters fell from a median of 47.5 to 33. "Kept up by mutation" is withdrawn, and so is my arithmetic for what the mouthfuls do: that is unexplained again. The same reviewer found that my calendar table had counted two stopped tanks as keeping their hunters; recounted with ten of each form asked for, the arm where bodies bite and never attach sits between the world and the control on every stretch, and is not "nearer the control" as I had written. A second code read of the scripts behind all of this ([report](rounds/05/review-code-2.md)) found five faults. Four were fixed before a rerun; rates moved in the second or third decimal and one adult size from 17.5 to 17.9.

I should not have needed the fork to doubt the claim. Round 2 had copied Lime's tanks with mutation off and round 3 Gape's, and in both the two types lasted 200 days (Gape: both forms present in 12 copies of 12, ten of each in 11). What this fork adds is Veer's world on seeds nothing had run, for 400 days. It is one arm, read by census, with prey that could gain no new variant, and it does not show that either form would come back from a handful.

Three more things to carry forward:

1. **Where leaves can be held, bodies settle on them.** At day 400 about 35 bodies a tank were sitting on a leaf, fatter than the swimmers, and the plants were cropped. The leaf holds that had ended had lasted 66 days on average, nearly all until the holder died. They are not a lineage: a sitter's children are born free, and all but 47 of 15,614 fed on particles. One kind of body, two lives, decided by what it touched.
2. **Where anything too wide to swallow can be held, bodies inherit a push away from larger bodies**, in all twelve tanks, beside half the pull toward food. No escape was measured.
3. **Two tanks stopped without emptying.** The small-mouthed form died out and a few dozen bodies lived on for over a thousand days with no birth and almost no death. Nothing in this world ages.

![Day 900, seed 510. Where bodies hold and bite: one kind of body through the whole water.](evidence/r05-cling/cling-510-day900.jpg)

![The same seed and day where the number does nothing: red large-mouthed bodies at the top and in open water.](evidence/r05-cling/shadow-510-day900.jpg)

**Through the glass.** The world ends as the duller tank: more bodies and one kind of them, where the control still has red hunters several times the length of their prey. Holding itself cannot be seen in a frame; a hold lasts a tenth of a day. The grazed tank reads as a changed landscape, and the tank where anything can be held is the only one that looks new. The visual reviewer found that the overlay I shipped ringed the hunters most heavily, though they almost never hold, and ringed the control where nothing can. I changed it to show bodies that are holding on now. No reviewer has seen the new frames.

**Where this leaves the programme.** Five worlds. Three of them (Lime, Gape, Veer) hold two inherited forms that last with heredity frozen, for 200 to 400 days, and none holds three. Three times a second food has been offered (leftovers, mouthfuls off bodies, leaf) and each time the bodies already there took it as an extra, because feeding more widely costs them nothing. I convened the two critics twice. The first sitting was given the withdrawn finding as a fact, and Opus concluded from it that no way of living here pays for itself; those reports are kept ([Opus](rounds/05/reflect-1-opus.md), [Sol](rounds/05/reflect-1-sol.md)). At the second, on the corrected counts ([Opus](rounds/05/reflect-opus.md), [Sol](rounds/05/reflect-sol.md)), Opus says instead that no body ever has to give up one way of feeding to gain another, and that a pair of forms undone where hunters take half a mouthful a day is thin. Sol says another optional meal is a weak bet and that one surface should have to serve two uses. Each puts a mutation-off test and a recovery-from-rarity test inside its design, and I have made both the standing rule. They still differ on the next step: a smooth range of food sizes with a mouth's window made inherited and costly, or the supplied food taken away so that bodies must make it from light.

**Still supplied after round 5**: everything Veer supplied, and all of holding: that a mouth can hold at all, the line at twice the gape, the size of a mouthful, the handling time, that a holder does not swim and is carried, that only the nearest thing is tried. **Removed this round**: nothing. **Met as claims made first**: the readiness to hold is higher where a mouthful follows than where bodies only ride (12 of 12), and the two forms' different numbers for swimming up (12 of 12). **Seen, and not by a planned test**: a readiness to take a mouthful wherever one is to be had; smaller bodies and fuller tanks where bodies hold and bite; settling on leaves and cropped plants where leaves can be held; an inherited push away from larger bodies where anything can be held. **Read by a sentence fixed before the panel**: the hunters were not kept where bodies hold and bite (9 seeds to 0). **Shown by a fork made afterwards, with its reading fixed first**: in the control, which is Veer's world, the hunters kept ten bodies through days 701 to 800 with mutation off from day 400 (11 of 12). **Not shown**: a lineage that lives by holding, a third way of living, holds that spare the host, clumps, what the mouthfuls do to the hunters, and whether any form here comes back from rarity.

## Round 6 · Bask: nobody feeds the tank (14 December 2026)

[Plan](rounds/06/PLAN.md) · [Results](rounds/06/RESULTS.md) · [Tables](rounds/06/tables.md) · [The tank](http://127.0.0.1:5391/bask/)

**What I looked at first.** In round 5's control, small-mouthed bodies ate 67% plant bloom and 32% scraps, and hunters ate 74% bodies. Every particle in the tank is one unit, and the plants make about as much a day as bodies burn. So the tank's food is one size, from one source, made by us.

**What the council said.** Nine seats, alone. Two of them independently proposed a gut: food stays in a body for an inherited time and what is not taken up is shed as smaller pellets, so residents make a range of food sizes. Others proposed an inherited best age of food, a feeding fan with drag, plants that inherit a seed width, and settling with gear. Nobody proposed light. I chose it anyway, as the candidate that removes the largest thing we still supply, and kept the gut for round 7. Both plan reviewers later advised stopping Bask after its spike and running the gut.

**The world.** Veer with the plants and their food taken out. The part of a body that is not mouth catches light and turns spent matter in the water back into oil. Nothing new is inherited: the number that sets the mouth sets what is left to catch light with.

**The owner changed the pace during this round.** Asked why the programme was slow, the owner chose smaller panels (about 8 seeds, few arms), one code review before a freeze, and no forks after a panel unless the result is positive. Round 6's plan was cut to 32 tanks on the spot and the change is in the [roadmap](ROADMAP.md).

**What the panel found.** Eight fresh seeds, four arms.

| | `bask` | `free` (a mouth costs no light) | `bask6` (founders on the light side) |
|---|---|---|---|
| Alive at the end | 8 of 8 | 8 of 8 | 8 of 8 |
| Ten wide eaters and ten narrow light-catchers on day 300 | 2 of 8 | 0 of 8 | 2 of 8 |
| Ten wide eaters on every one of the last hundred days | 1 of 8 | 6 of 8 | 2 of 8 |
| Fewer than half the bodies in the top tenth of the water, on most of the last hundred days | 4 of 8 | 2 of 8 | 7 of 8 |

- **The tank keeps itself.** No plants, no supplied food, 32 tanks of 32 alive at the end.
- **Two ways of living were not shown.** Every `bask` tank made wide eaters within fifty days. Seven had fewer than ten after day 384 and one kept them to the end. Where a mouth costs no light, six of eight kept ten on every one of the last hundred days. So the cost of a mouth did not make two specialists; where it applied, the eaters went.
- **Eaters arose from light-catchers twice** (2 of 8 from founders with a narrow mouth), under the plan's line for saying so.
- **Bodies left the surface.** I forecast a film at the top in every tank, from four development seeds. On fresh seeds half the `bask` tanks and seven of eight `bask6` tanks filled the water, with the inherited number for up at −4 or −5. Tank 605 at day 800 is the first view in this programme, with nothing fed, that both critics called worth watching.

**What I got wrong.** Two of six forecasts. The spike's four seeds kept wide eaters to about day 600 and kept every body at the surface; eight fresh seeds did neither. A copy with mutation off, taken on day 300, decided nothing, because most tanks had already lost their eaters by then.

**The sitting afterwards.** One sitting, given tables and frames. Opus: the tank has one scarce thing, matter, and both ways of living draw on it, so one wins; build the gut on Bask, where pellets would be the only particles. Sol: build an inherited best age of food on Veer, where plants supply a steady stream of particles. Both said depth is a lead and not a result.

**Where this leaves the programme.** Six rounds, and still no two ways of living that last side by side. What is new is a second base world with nothing supplied as food, and one tank in eight that looks like an aquarium. Round 7 was to be the gut. The council for round 7 proposed something I prefer, and it is in that round's entry.

## Round 7 · Bud: a parent chooses the size of its young (14 December 2026)

[Selection](rounds/07/SELECT.md) · [Plan](rounds/07/PLAN.md) · [Results](rounds/07/RESULTS.md) · [Tables](rounds/07/tables.md) · [The tank](http://127.0.0.1:5391/bud/)

**What I looked at first.** What there is to swallow in Bask and in Veer's world. Bodies come in a narrow range of sizes: the median body swallowed is 7 units in Veer's world and 12 in Bask. A mouth takes only what fits, so a narrow range of sizes is a narrow range of mouths.

**What the council said.** Nine seats, alone. Three of them (evolution, development and the wildcard) independently proposed the same thing in place of the gut I had on the roadmap: let the split at division be inherited. Every world since round 1 has supplied that a body divides into two equal halves. Kept as minority proposals: a meal's leftovers leaving as one piece (two seats), shade that takes light from what is below, and bloom that sticks.

**The world.** Bask, with a tenth inherited number: the share of a parent's oil a newborn takes, 1 to 8 sixteenths. An eleventh number does nothing and mutates the same way, to show drift. With the rule off the code is round 6's body for body, and a test holds it to that.

**What the rehearsal caught.** Founders with a wide mouth swallow their own two-unit newborns as fast as they make them. The rules state it and I had missed it. So the arm with small young starts from founders that cannot swallow anything, and a body's diet no longer counts its own young.

**What the panel found.** Eight fresh seeds; four arms; every tank copied on day 150 with mutation off; 64 tanks.

- **The tank keeps the even split.** From founders giving 2 sixteenths, the median share on day 800 was 5 to 8, at or above the number that does nothing in 8 tanks of 8 and 2 or more above it in 6. From founders at 8 it stayed at 7 or 8. Residents put back the rule I took out.
- **Small young are swallowed.** Of 346 thousand bodies born at 1 to 3 units, 2% divided. A fifth were swallowed by their own parent and most of the rest by another body. A young of 8 to 15 units divides about eleven times as often.
- **No third way of living**, in any tank or copy.
- **What was there on day 150 lasted with heredity off.** Ten wide eaters on every day from 451 to 550: in 6 of 8 copies of Bask and 0 of 8 Bask tanks; in 5 of 8 copies of `bud` and 0 of 8 tanks. Middle-mouthed eaters of small young: 6 of 8 copies of `low` and 1 of 8 tanks. So this world's eaters are lost to change in inherited numbers, and not to the arithmetic of who eats whom.

**All eight forecasts held**, which mostly says I forecast the dull outcome eight times. The one I held loosely, that Bask's loss of eaters needs evolution, is the one that told me something.

**What I do not know.** Which numbers moved. Adults grew in every tank and wide mouths narrowed in every tank, together. Either prey outgrow the widest mouth, or the eaters' own descendants give up eating for light. The panel cannot tell these apart.

**The sitting afterwards.** One sitting, given tables and frames. Both critics said the same thing about round 8 without seeing each other: do not add a mechanism; stop mutation in one thing at a time and see which stop keeps the eaters. Opus would stop it by number, Sol by line of descent. I am taking both.

**Through the glass.** The inherited split changed nothing a viewer can see in seven tanks of eight. The eighth of the `low` tanks filled the water with bodies and kept its eaters, and it is the picture in the gallery, labelled as the best of eight.

**Where this leaves the programme.** Seven rounds. The wall is no longer "nothing makes a second way of living": Bask makes one in every tank within fifty days, and it holds for 400 days if nothing may change. The wall is that evolution takes it away again. Round 8 asks who does the taking.

## Round 8 · Stay: which number, in whom, takes the eaters away (14 December 2026)

[Selection](rounds/08/SELECT.md) · [Plan](rounds/08/PLAN.md) · [Results](rounds/08/RESULTS.md) · [Tables](rounds/08/tables.md) · [The tank](http://127.0.0.1:5391/stay/)

**What I looked at first.** Round 7's censuses of Bask and of its copies with mutation off. In the living tanks adults grew and wide mouths narrowed together, in every tank. Two accounts fitted and nothing told them apart.

**What the council said.** Nine seats, alone. Asked for a test and not a mechanism, most of them still proposed a mechanism, and those are kept in the selection: sails that drag, lift that falls with size, a ceiling on light for thick bodies, a jaw grown from oil, a drawing layer that shows a body's anatomy. Five seats named the top of the mouth's range, 12 sixteenths, as the next thing to move. The wildcard asked for a copy across time: day-150 eaters put into the day-550 tank.

**The instrument.** No rule of the world changed. The model gained stops on mutation: a number that does not mutate, in everyone or in one marked line of descent. With no stop set, a tank is round 7's body for body, and a test holds it to that.

**What the first design got wrong.** I first stopped all mutation in one line. On both development seeds the stopped line died out whichever line it was, so the arm could say nothing. The plan's two reviewers and I replaced it with one number held still in one line.

**What the panel found.** Eight fresh seeds, nine arms, each a copy of the seed's Bask tank from day 150, run to day 550. 72 tanks, none failed.

- **By the plan's rule, nothing is named.** The test needed five seeds where the fully stopped copy kept ten wide eaters through days 451 to 550. Four did. My first forecast, the one the test stood on, failed.
- **A living tank kept its eaters in 0 of 8.** With round 7, 0 of 16, against 10 of 16 fully stopped copies.
- **Mouth and adult size held together: 6 of 8.** Mouth alone 3, adult size alone 1. The fully stopped copy had 4, which is two fewer than a copy that stops less. So the panel itself shows that a gap of two tanks can have nothing behind it, and the 3 against 1 stays a count.
- **The line I marked as "the eaters' line" is the founders' mouth.** All 1,167 of its bodies had a mouth of 11 or 12; a quarter of them were eaters by diet. In living tanks it died out in three and in the other five took the tank while narrowing its mouths, with 83 to 100% of its oil from light.

**What that points at, untested.** Bask's founders have a mouth of 11, one step under the top of the range. Round 6 started eight tanks from a mouth of 6 and eaters arose in two. So the eaters in every Bask tank since may be mostly what I started the tank with, and what a living tank does is leave them. Both critics read it that way. It is a comparison across rounds and seeds.

**Through the glass.** One seed, two arms. The copy that keeps its eaters is a strip of fish at the surface over empty water. The living tank that lost them fills the water. In neither can a viewer tell who eats what.

**The sitting afterwards.** Both critics would build the last tank on Veer's world, the only one where two forms arose in every tank and lasted 1,200 days alive. They differ on round 9. Opus: raise the top of the mouth's range and start Bask from narrow mouths, to see whether an eater can be reached from below. Sol: plants and light in one tank against Veer alone, from narrow-mouthed founders.

**Where this leaves the programme.** Eight rounds. Two rounds asked why Bask loses its eaters and the answer so far is that they were never the tank's own. Round 9 is the last experiment before the integrated tank, and it has to choose that tank's base.

## Round 9 · Deep: which world the last tank stands on (14 December 2026)

[Selection](rounds/09/SELECT.md) · [Plan](rounds/09/PLAN.md) · [Results](rounds/09/RESULTS.md) · [Tables](rounds/09/tables.md) · [The tank](http://127.0.0.1:5391/deep/)

**What I looked at first.** Development seeds of four worlds from two founder mouths, 600 days each. Veer's world from the usual founders holds about a hundred sippers and 13 to 24 wide eaters throughout. Veer's world and plants-with-light from a mouth of 6 both go empty. Plants-with-light from the usual founders lives, mostly on a mixed diet, and its wide eaters thin out.

**What the council said.** Nine seats, alone. All eight who proposed would stake the last tank on Veer's world. Six asked for a drawing layer that shows a body's true size, gape and diet. The evolution seat proposed a lift that falls with size, so that depth is something a body pays for. The wildcard asked whether the hunters are made or given, and worked out that the founders' genome can already swallow its own small kin.

**What was chosen, and what was put off.** The falling lift, run in Veer's world and in plants-with-light, with a rule written first for choosing round 10's base from the result. Made or given was kept for round 10. The roadmap had named it for round 9, and the council and I chose the base question over it because the last tank cannot be built without a base.

**What the first design got wrong.** The seat's still point, three particle widths, sits above the size any body reaches, so the rule barely acted. I moved it to two and wrote that down as tuning with a reason. The plan's reviewers then took out two counts that development seeds had already decided.

**What the panel found.** Eight fresh seeds, four arms, each tank copied on day 300 with mutation off, run to day 550. 64 runs, none failed.

- **Veer holds.** Ten hunters and ten sippers on every day of the last hundred, alive and in the copy, in 6 tanks of 8. That is the floor I forecast, and the two misses were by one and two hunters.
- **Light erodes the hunters.** With light added, 0 of 8. The tank becomes one mixed way of living with narrower mouths and larger adults, as Bask did.
- **The falling lift earns no name.** 8 of 8 against 6 is a gap of two. The hunters moved down by a quarter of the water on 1 seed and I had forecast 6.
- **Read after the panel:** the hunters did sit lower in every tank, by 12 to 32 points. Swallowing about halved. The inherited pull upward ended on the other side of zero in every tank. Large bodies were lower, by growth and not by descent. All of it is about a rule that changes slope and level at once.

**By the rule written first, the base is Veer's world as it was.** The fuller tank through the glass is the one with the falling lift, and the rule does not pick it. I am keeping to the rule.

**Through the glass.** In Veer's world a viewer can tell hunters from sippers with no rings: red wide-jawed fish in a row under the surface, striped small ones among the plants. With light, nobody can be told apart.

**The sitting afterwards.** Both critics read the same two names and the same base. Both said the thing nine rounds have not asked is whether the hunters are made by the tank or handed to it by founders whose mouth is already wide. Both would leave light, the falling lift and Bud's split out of the last tank.

**Where this leaves the programme.** One round. The last tank is Veer's world with a drawing layer that changes no rule, and its one panel starts tanks from founders who cannot eat their own kind.

## Round 10 · Kin: are the hunters made or given (14 December 2026)

[Selection](rounds/10/SELECT.md) · [Plan](rounds/10/PLAN.md) · [Results](rounds/10/RESULTS.md) · [Tables](rounds/10/tables.md) · [The blind sort](rounds/10/blind.md) · [The tank](http://127.0.0.1:5391/kin/)

**What I looked at first.** The model's whole-number tables, founder by founder. With the mouth every tank has started from, 11 sixteenths, a founder near its dividing size can swallow a founder that is starving. With a mouth of 9, no body can swallow another of its own inherited numbers at any size. Then two development seeds from a mouth of 9: with mutation on they read like Veer's world from about day 200; with mutation off, three hundred sippers for 600 days and not one swallow.

**What the council said.** Nine seats, alone. Four of them drew the same four arms without seeing each other, one with the mouth held at 9. The skeptic drew its mirror, only the mouth free, which was not run. The wildcard asked whether a hunter is a kind or a stage of life, and that became a measure: who each body's parent was. Kept for a next programme: a mouth that costs drag, a mouth that leaks, a jaw that sets under load, a higher top to the mouth's range.

**No rule changed.** The last tank is Veer's world. What changed is where it starts, and a drawing layer: bodies to scale, the jaw at its true gape, colour from what a body has eaten, a swallow drawn as it happens, and a chart of the tank's own hunters and sippers day by day.

**What the reviews caught.** The plan's two reviewers moved "a kind" off a measure that nearly restated the definition of a hunter, and gave "the mouth is needed" a test that does not depend on diet. The code reviewer found seven ways a damaged file or a rounded number could have put a name on the wrong result. My own test caught an error in my arithmetic: I had written that a large body with a mouth of 9 could eat its own kind. It cannot, at any size.

**What the panel found.** Eight fresh seeds, four arms, 550 days, three arms copied on day 300 with mutation off. 56 runs, none failed.

| | Usual founders (mouth 11) | Narrow founders (mouth 9) | Narrow, mouth held still | Narrow, nothing may change |
|---|---|---|---|---|
| Ten hunters and ten sippers every day, 451 to 550, tank and copy | 4 of 8 | 7 of 8 | 0 of 8 | 0 of 8 |
| Tanks where any body was ever swallowed | 8 | 8 | 8 | 0 |
| Bodies swallowed per tank | about 33,000 | about 25,000 | 21 to 68 | 0 |

- **Made.** Founders who cannot swallow one another gave tanks with hunters in every case, and kept them beside sippers in seven of eight.
- **Never where nothing may change.** Not one swallow in eight tanks.
- **The mouth is needed.** With only the mouth held still, no tank ever had more than one hunter on any day.
- **A hunter is a kind, by descent.** Nine in ten hunters had a hunter for a parent; about one sipper in fifty did.

**How small "made" is.** The mouth went from 9 back to 11 and 12 within a few dozen generations, in hunters and in sippers, because a wide mouth costs nothing. The hunters' mouths end at 12, the top I allowed, and most sippers' one step under it. The hunters are the lines that then divide late, at about twice the sippers' size, so that their grown gape cannot hold a particle. That line is drawn by a rule I wrote in round 3. The tank found its way across it from founders on the far side, and that is the whole of the claim.

**What I got wrong.** Two of five forecasts and one check. The reference arm kept both ways in 4 of 8 where I said at least 5; its four misses dipped to 6 to 9 hunters against a line of 10. I forecast that a viewer could sort hunters from sippers by size in six tanks, and it was none. And the sentence I fixed for the page in advance said mouths end at the top in hunters and sippers alike; the sippers mostly stop one step under it. The page says what the table says, and the plan records the change.

**7 against 4.** Narrow founders beat the usual ones by three tanks. I had named the opposite case and not this one, both critics give it almost no weight, and with the line at nine hunters it is 7 against 6. It stays a count.

**Through the glass.** The opening tank at day 500 reads as a stocked aquarium: small striped bodies thick among the plants, red wide-jawed ones near the top and in open water. The tank where nothing can change is a strip at the surface over uneaten food. Then the check I owed: red is a colour I paint from a body's diet. One fresh reader (a model subagent shown one still and nothing else) given the frame in colour found 7 hunters in its ten surest picks. Another given it in grey found 3, which is about chance, and reached for the wide jaw instead. So the page shows who lives how because I colour them.

**Is the page the experiment?** Stepped tick by tick, the page's tank had the panel's counts to the body on days 5, 40, 100 and 300 of the opening seed.

**The sitting afterwards.** Both critics read the same four names. Opus: the obstacle is a mouth that costs nothing and runs to a top I set; charge for it and raise the top, as a two-by-two, with the mirror arm beside it. Sol: grow bodies from parts so that contact surfaces decide feeding, and swap inherited numbers between a hunter and a sipper to see whether diet follows the numbers or the neighbourhood.

**Where this leaves the programme.** Ten rounds. One tank in which two ways of living arise from identical founders who have neither, run in families, and last with heredity frozen. No third way, no behaviour toward another body that was measured as movement, and no kind a viewer can pick out without my paint. What it all adds up to is in the [synthesis](SYNTHESIS.md); what I would do next, in order, is in the [proposal](NEXT.md).

## After the ten rounds · The mirror arm: is the mouth enough (15 December 2026)

[Plan](next/01/PLAN.md) · [first look](next/01/look.md) · [tables](next/01/tables.md) · [results](next/01/RESULTS.md)

The first experiment of [the proposal](NEXT.md), asked for by the owner. No new rule and no new world: Kin's tank, founders with a mouth of 9, and one new arm in which the mouth is the only inherited number that may change. Beside it Kin's own `narrow` (everything free) and `locked` (everything but the mouth), on eight fresh seeds.

**Before the panel.** Two development tanks showed something the proposal had not allowed for: hunters came and went. So the plan counted making apart from keeping, and set aside both of the proposal's lines as written. One code review found seven faults in the tables script and in the plan's wording and none in the arm.

**What happened.** Labelled **emergent**, against two controls.

| | Only the mouth free | Everything free | Everything but the mouth |
|---|---|---|---|
| Tanks that make hunters | 8 of 8 | 8 of 8 | 0 of 8 |
| Tanks that keep hunters and sippers, alive and in a mutation-off copy | 0 of 8 | 5 of 8 | 0 of 8 |
| Tanks with hunters in waves | 8 of 8 | 0 of 8 | 0 of 8 |

- **The mouth alone makes hunters and does not keep them.** In every tank the median mouth reached 12 and came back to 9 or less. On the days a tank had ten hunters or more its middle mouth was 12; on the days it had two or fewer, 9 or 10.
- **Round 10's "the mouth is needed" repeats** on fresh seeds: no `locked` tank ever had more than one hunter on a day.
- **The reference held at the bar exactly**, 5 of 8. With round 10 that is 12 of 16.
- **One forecast of eight failed**: four copies of eight kept ten hunters, where I expected five. Read after the panel, from its own file and not fixed beforehand: every copy ended with one mouth in every body, the one its tank leaned to on the day it was taken.

**What it changes.** The second way of living needs the mouth and something more. Which other number is not shown, because the arm holds ten at once; the dividing size is the first to try. And a wide mouth is not simply free: with size held, it does not stay wide. We wrote no cost for it, and what acts against it is not known.

**Through the glass.** The mirror tank is the fifth choice on the Kin page. On tank 1101 the page matched the panel to the body on four days. A viewer sees the crowded band under the surface turn from orange-red to yellow-green as the hunters go, which is our paint again, and nothing else.

