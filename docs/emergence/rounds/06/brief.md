# Round 6 council brief

A programme is trying to turn a hand-designed aquarium (Shallows: five authored species, fixed diets and depths, no birth or death) into one whose residents were not designed. Each round removes or replaces something an author wrote, and tests the result against controls on unseen seeds. This brief gives you the evidence from rounds 1 to 5 and nothing else: no candidate for round 6 has been chosen, and you have not been told what anyone else proposes.

Read only what is attached and the source files named at the end. Do not open `docs/emergence/ROADMAP.md`, `docs/emergence/JOURNAL.md`, `docs/emergence/SCAFFOLD.md` or anything else under `docs/emergence/rounds/`: they hold earlier opinions about what to do next, and your answer is wanted without them. Nothing enforces this but your word. The attached results page and observation note were written by the author of the world and carry the author's readings; treat their numbers as evidence and their readings as one opinion.

## What exists

**The water.** A 13 by 7 by 6 grid of cells with sun, tide, heat, currents and seasons driven from outside. Thirty rooted plants at fixed sites turn spent sediment into fresh matter in light and shed it as drifting particles, all 16 wide and each holding one unit of oil. Matter is closed and counted exactly in integers; energy enters only as light on plants. Burning oil leaves ash, which sinks and returns to the sediment.

**Rounds 1 and 2, Ballast and Lime.** A body of oil and bone; then bone as a scarce second element. One armoured omnivore; then two inherited types with no food of their own.

**Round 3, Gape.** A body is a quantity of oil at a point; its width is the cube root of its oil; its mouth is an inherited share of that width; a mouth swallows whole anything no wider than itself and no narrower than half of itself. A mouth wider than 32 cannot take a particle. Two inherited forms arose in every tank: a small-mouthed one that sips particles and a large-mouthed one that swallows small ones.

**Round 4, Veer.** The steering rule replaced by five inherited weights on four senses (the pull of loose particles, of narrower bodies, of wider bodies, and which way is up) and a wandering heading. A dive for food evolved in every tank. Pursuit and flight were not shown. The same two forms.

**Round 5, Cling** (attached RESULTS-r05.md, and the author's note on the tank as it stands, observe.md). A mouth may take hold of the nearest living thing far wider than itself, ride it and tear mouthfuls, with a readiness set by one inherited number starting at 0.

## What happened in round 5 (12 unseen seeds an arm, seven arms, four of them run to median generation 500)

- **No lineage came to live by holding, 0 tanks of 12.** The readiness to hold rose wherever a mouthful came with it, and mouthfuls stayed 2% of what bodies swallowed. A body ready to hold is an ordinary particle feeder that takes a mouthful when something wide is beside it.
- **Before the panel, a planted line of holders** and the ordinary line were both alive at day 50 in 12 tanks of 12 when the holders had a narrow mouth (8, against the founders' 11), and in 2 of 12 with the founders' mouth. In the panel mouths stayed at 11.7.
- **Tanks where small bodies hold and bite did not keep the large-mouthed hunters.** Ten of each form on every day from 1,101 to 1,200: 0 tanks of 12, against 12 of 12 in the control and 12 of 12 where bodies hold and take nothing. Hunters there took about 0.4 mouthfuls a day each. What the mouthfuls did to them is not explained; no dose was varied.
- **In the control, which is round 4's world, the hunters last without mutation.** Forked at day 400 with mutation off: ten hunters on every day from 701 to 800 in 11 tanks of 12. Rounds 2 and 3 had found the same of their pairs over 200 days. Nothing has been shown to come back from a handful.
- **Where leaves can be held** (a side arm, 400 days): leaf became 30% of all oil swallowed, plants were cropped to stumps, and about 35 bodies a tank sat on a leaf for life. A sitter's children are born free and eat particles: 47 of 15,614 children of grazers were grazers.
- **Where anything too wide to swallow can be held** (a side arm): 35% of oil came in mouthfuls, generations ran six times as fast, and both forms inherited a strong push away from larger bodies. Still two forms.
- **What bodies eat in the control** (days 701 to 800): the small-mouthed form 67% fresh particles, 32% remains of the dead, 1% bodies. The hunters 74% bodies and 26% particles. Hunters take 21% of all oil swallowed. Everything the plants make is eaten within about an eighth of a day; the tank is short of matter to recycle, not of light.
- **Three times a second food has been offered** (leftovers of a meal, mouthfuls off bodies, leaf). Each time bodies that already ate particles took it as an extra.
- **Through the glass.** The control is still the best tank: small striped bodies below, red hunters above. The main arm ends as one kind of body. Food is a pale dot that vanishes at once: a viewer cannot see what anything lives on.

## The question for round 6

The plan for round 5 fixed in advance that if no lineage came to live by holding, round 6 would be about food. It did not.

Every world so far has one supplied food of one size, made by plants no body can touch, and at most two inherited ways of living, divided by a line the author drew through the particle's width. What single change to what there is to eat, who makes it, or what it costs a body to eat it would most plausibly lead to three or more inherited ways of living that no rule names, each of which lasts with mutation switched off and comes back when made rare, and that a viewer could see and tell apart? You are free to conclude that food is the wrong place to look, and free to disagree with how rounds 1 to 5 read their own results.

## Constraints

- A working tank in a browser that a person can watch, drawn from the real state of each body. What a body lives on should be visible.
- Exact integer matter accounting, a full-state hash, deterministic replay, and an exact copy-and-change instrument for running tanks, which this round must also be able to remove chosen bodies and return their matter to the water, counted.
- No fitness function, no species table, and no rule that names a diet, a depth or a role.
- Founders are identical.
- A panel of about a hundred runs on a busy 10-core machine. Round 5's world, with ten tanks running at once, steps a tank of some 250 bodies at upwards of 1,000 ticks a second with eight running at once (a tank day is 960 ticks; 800 tank days took under ten minutes). Whatever you propose must leave a tank of several hundred bodies running at hundreds of ticks a second.
- State plainly which quantities in your proposal an author still chooses, and for each whether that choice decides the outcome. Every named food, part, type or channel you introduce is something an author wrote: count them. If the author chooses three food sizes and three feeders appear, that is not a finding. Say what your proposal could show that no rule states, and what a world with your rules but no selection would score on your own measure.
- A way of living counts only if it lasts with mutation off and recovers from a handful of bodies, both tested as arms of the panel and not afterwards. The measure is first checked on a planted tank known to do the thing.
- The panel includes an arm in which the new thing is inherited and cannot act, run as long as the world. Any named cause needs the fork that removes only it, inside the panel.
- A count offered as a mechanism must be one that could have come out otherwise.
- Round 6 must not be a tuning of Cling's constants, and not a second round on holding.
- Four rounds remain after this one, and the last is an integrated tank worth watching.

Source, for the architecture seat: `apps/lab/src/emergence/r05/model.ts` (the world, with its `fork` and `mark` instrument), `apps/lab/src/tidepool/water.ts` (the water), `apps/lab/src/emergence/kit/scene.ts` and `apps/lab/src/emergence/r05/look.ts` (how a body is drawn), `docs/emergence/rounds/05/run.ts` (the panel; the one file under `rounds/` besides the attachments that you may open).

Frames attached for the visual seat (no overlays unless the name ends in `-holding`, where a body holding on is ringed violet and its host gold): shadow-510-day900 (the control, round 4's world), cling-510-day900 (the same seed where bodies hold and bite), weed-510-day400 (where leaves can be held), any-510-day400 and any-510-day400-holding (where anything too wide to swallow can be held), nip-504-day400 (a tank that stopped: the small form died out and the rest never divide), and day-open (Shallows, the hand-designed reference).
