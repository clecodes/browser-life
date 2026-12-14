# Growing an aquarium: research journal

[Roadmap](ROADMAP.md) · [What is still supplied](SCAFFOLD.md) · [Gallery](http://127.0.0.1:5391/emergence/) · Rounds: [1 Ballast](rounds/01/RESULTS.md) · [2 Lime](rounds/02/RESULTS.md) · [3 Gape](rounds/03/RESULTS.md)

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
