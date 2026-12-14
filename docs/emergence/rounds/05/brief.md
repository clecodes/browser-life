# Round 5 council brief

A programme is trying to turn a hand-designed aquarium (Shallows: five authored species, fixed diets and depths, no birth or death) into one whose residents were not designed. Each round removes or replaces something an author wrote, and tests the result against controls on unseen seeds. This brief gives you the evidence from rounds 1 to 4 and nothing else: no candidate for round 5 has been chosen, and you have not been told what anyone else proposes.

Read only what is attached and the source files named at the end. Do not open `docs/emergence/ROADMAP.md`, `docs/emergence/JOURNAL.md`, `docs/emergence/SCAFFOLD.md` or anything else under `docs/emergence/rounds/`: they hold earlier opinions about what to do next, and your answer is wanted without them. Nothing enforces this but your word. The attached results page was written by the author of the world and carries the author's readings; treat its numbers as evidence and its readings as one opinion.

## What exists

**The water.** A 13 by 7 by 6 grid of cells with sun, tide, heat, currents and seasons driven from outside. Thirty rooted plants at fixed sites turn spent sediment into fresh matter in light and shed half of it as drifting particles, all of one size. Matter is closed and counted exactly in integers; energy enters only as light on plants.

**Round 1, Ballast.** One kind of body, a point made of oil (floats, is the fuel) and bone (sinks). Every tank became one armoured omnivore on the sand.

**Round 2, Lime.** Bone became a second conserved element in short supply. Two inherited types where lime is short, a boneless body and a bony one that eats it. Neither had a food of its own, and the planned test of coexistence failed.

**Round 3, Gape.** Lime and bone set aside. A body is a quantity of oil at a point; its width is the cube root of its oil; its mouth is an inherited share of that width; a mouth swallows whole anything no wider than itself and no narrower than half of itself. Particles are 16 wide, so a mouth wider than 32 cannot take one. One steering rule moved every body: toward the nearest thing it can swallow, else up the smell of particles if it can take one, else wander. Two inherited forms arose in 12 of 12 tanks, a small one that sips particles and a large one that swallows small ones, at the one setting where the author's line can be reached. Two of 12 tanks were empty by day 400.

**Round 4, Veer** (attached RESULTS.md). Gape with the steering rule removed. What an author wrote in this world:

- Everything in Gape about width, mouth, fit, swallowing whole, splitting in two at an inherited adult size, and dying below a quarter of it. Bodies have no extent beyond a width for mouths: they overlap freely and touch nothing but food.
- Four senses, each within one water cell: the summed pull of loose particles; of every narrower body, weighted by its oil; of every wider body; and which way is up. The body senses include bodies a mouth could not take.
- Five inherited whole numbers from −8 to 8 weigh those four pulls and a slowly turning heading of the body's own. The swimming a body wants is the weighted sum. Thrust is capped by the body's size and costs oil in proportion to its cube. Oil floats, so a body that does not swim rises.
- Eating is by touch. Nothing is told to approach anything.
- Nine inherited integers in all (adult size, mouth share, the most its tail can push, the five weights, and one that marks family and is read by nothing), each moving one step with chance 1 in 16 at birth.
- Founders are 160 identical small-mouthed bodies that follow the pull of food and wander, and take no notice of other bodies or of up.

## What happened in round 4 (12 unseen seeds an arm, seven arms, 400 tank days; four arms run on to day 900)

- **Two forms again, in all 12 tanks**: about 200 small-mouthed bodies and about 50 large-mouthed ones at day 200. Each breeds true. For 400 days the large-mouthed form is the one that sips particles while small and swallows bodies when grown; the mouth too wide for any particle becomes the common hunter only after day 400.
- **Hunters did not come to steer at smaller bodies** by day 200: the weight pointed that way in 5 tanks of 12. Removing that sense from them changed what they caught by nothing (median 1.00 times). At day 900 it pointed that way in 9 of 12.
- **Prey did not evolve a flight from hunters.** Small-mouthed bodies hold the weight on larger bodies below zero in 12 of 12 tanks, and equally in 12 of 12 tanks where no body can be eaten. Removing that sense raised how often they were eaten by a median of 9%.
- **A dive evolved in every tank.** The small-mouthed form's weight on up went from 0 to about −4, and it lives at a median height of 0.40 (0 is the sand, 1 the surface). The large-mouthed form's went to about −1.7 and it lives at 0.74. The same dive evolved with no hunters. In an arm where the weights are inherited and do nothing (the shadow), nearly every body sits under the surface and uneaten food hangs below.
- **Weights on other bodies stay near zero.** Bodies given strongly responding weights that nobody selected went from 960 to 88 in twenty days.
- **Both forms lasted to day 900 in 11 of 12 tanks, and no tank emptied.** The same is true of the shadow, where steering stays at the founders' setting for ever. Where each newborn takes its weights from a random living body, the large-mouthed form fell under ten bodies in 10 of 12 tanks.
- **Under round 3's steering rule, on the same seeds, 8 of 12 tanks were empty by day 900.** The shadow ran through as many generations (485) and grew hunters as large (adult size 94). Where steering evolves, the tank ran through 240 generations and hunters reached 44, still growing in 9 of 12 tanks.
- **Small-mouthed bodies mostly die by being eaten** (27,704 eaten, 5,542 starved, days 150 to 200), 5,135 of them by larger bodies of their own form.
- **Nobody lived on remains.** Where a meal's leftover leaves as one particle of its own size, remains were 5% to 8% of what was swallowed.
- **Through the glass.** Where steering evolves, bodies fill the water and the weed, larger ones sit under the surface, and the loose food is nearly all eaten. Nothing on screen shows a chase or a flight. The two forms can be told apart by depth and by size, and by nothing else: hue marks family and does nothing. A tank at day 900 holds the same two forms as at day 200. No body touches the weed, the rocks or the sand, and no body changes anything another body later meets, except by eating.

## The question for round 5

Four rounds have changed what a body is made of, what fits in its mouth, and how it steers. Each produced one distinction, each time along a single scale the author wrote, with one relationship between the two sides: one swallows the other. Giving bodies inherited steering changed where they live and how fast the tank changes, and it produced no third way of living and no behaviour directed at another body.

What single change to the world would most plausibly lead to more than two ways of living, or to a relationship between residents other than "swallows", that no rule states, that is still there after 500 generations with mutation on, and that a viewer could see and follow? You are free to conclude that the next step is about what bodies are built from, how they take up space, how they develop, what they sense, what they eat, what they leave behind them, the rule for who may eat whom, or something else, and free to disagree with how rounds 1 to 4 read their own results.

## Constraints

- A working tank in a browser that a person can watch, drawn from the real state of each body.
- Exact integer matter accounting, a full-state hash, deterministic replay, and an exact copy-and-change instrument for running tanks.
- No fitness function, no species table, and no rule that names a diet, a depth or a role.
- Founders are identical.
- A panel of about a hundred runs on a busy 10-core machine. Round 4's world, with ten tanks running at once, steps a tank of some 250 bodies at about 800 ticks a second: 900 tank days in 18 minutes (a tank day is 960 ticks). Whatever you propose must leave a tank of several hundred bodies running at hundreds of ticks a second.
- State plainly which quantities in your proposal an author still chooses, and for each whether that choice decides the outcome. Every named part, type or channel you introduce is something an author wrote: count them. If a rule says A may eat B, "A eats B" is not a finding. Say what your proposal could show that no rule states, and what a world with your rules but no selection would score on your own measure.
- The long run is planned in generations, to at least 500, and scored by sentences written first.
- The panel includes an arm in which the new thing is inherited and cannot act, run as long as the world.
- An intervention changes one thing. Any named cause needs the fork that removes only it.
- A measure is first checked on a world known to do the thing it measures.
- Round 5 must not be a tuning of Veer's constants, and not a second round on steering.

Source, for the architecture seat: `apps/lab/src/emergence/r04/model.ts` (the world, with its `fork` and `mark` instrument), `apps/lab/src/tidepool/water.ts` (the water), `apps/lab/src/emergence/kit/scene.ts` and `apps/lab/src/emergence/r04/look.ts` (how a body is drawn), `docs/emergence/rounds/04/run.ts` (the panel; the one file under `rounds/` besides the attached results that you may open).

Frames attached for the visual seat (no overlays unless the name ends in `-dive`, where each body is ringed by its inherited number for swimming up: blue down, white zero, orange up): veer-404-day200 (a typical tank at day 200), veer-404-day200-dive, veer-404-day900 and veer-404-day900-dive (the same tank 700 days on), shadow-404-day200 and shadow-404-day900 (the same seed where the steering numbers are inherited and do nothing), veer-412-day400 (another tank), gape-404-day400 (round 3's steering rule on the same seed), and day-open (Shallows, the hand-designed reference).
