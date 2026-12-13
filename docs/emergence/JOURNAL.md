# Growing an aquarium: research journal

[Roadmap](ROADMAP.md) · [What is still supplied](SCAFFOLD.md) · [Gallery](http://127.0.0.1:5391/emergence/) · Rounds: [1 Ballast](rounds/01/RESULTS.md)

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
