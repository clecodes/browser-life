# Round 4 council brief

A programme is trying to turn a hand-designed aquarium (Shallows: five authored species, fixed diets and depths, no birth or death) into one whose residents were not designed. Each round removes or replaces something an author wrote, and tests the result against controls on unseen seeds. This brief gives you the evidence from rounds 1 to 3 and nothing else: no candidate for round 4 has been chosen, and you have not been told what anyone else proposes.

Read only what is attached and the source files named at the end. Do not open `docs/emergence/ROADMAP.md`, `docs/emergence/JOURNAL.md` or anything under `docs/emergence/rounds/`: they hold earlier opinions about what to do next, and your answer is wanted without them. Nothing enforces this but your word.

## What exists

**The water.** A 13 by 7 by 6 grid of cells with sun, tide, heat, currents and seasons driven from outside. Thirty rooted plants at fixed sites turn spent sediment into fresh matter in light and shed half of it as drifting particles (bloom), all of one size. Matter is closed and counted exactly in integers; energy enters only as light on plants.

**Round 1, Ballast.** One kind of body, a point made of oil (floats, is the fuel) and bone (sinks). Result: every tank became one armoured omnivore on the sand.

**Round 2, Lime.** Bone became a second conserved element in short supply. Result: two inherited types where lime is short, a boneless body and a bony one that eats it. No type had a food of its own, and the planned test of coexistence failed.

**Round 3, Gape** (attached RESULTS.md). Lime and bone set aside. What an author wrote in this world:

- A body is a quantity of oil at a point. Its width is the cube root of its oil. It has no other extent: bodies overlap freely.
- Its mouth is an inherited share of its width, at most three quarters. A mouth swallows whole anything no wider than itself and no narrower than half of itself. A particle is 16 wide, so a mouth wider than 32 cannot take one. Leaves cannot be eaten.
- One steering rule for every body: toward the nearest thing it can swallow within one cell; else up the smell of particles, if it can take a particle; else wander. Oil floats, so a body that is not swimming rises. Swimming burns oil.
- A body splits in two halves at an inherited adult size and dies below a quarter of it. Its matter stays in the tank.
- Five inherited integers, each moving one step with chance 1 in 16 at birth. Two matter: adult size and mouth share. None concerns where a body goes or what it does.
- Founders are 160 identical small-mouthed bodies.

## What happened in round 3 (12 unseen seeds an arm, five arms, 200 tank days, then looked at to day 400)

- All 12 tanks came to hold two inherited forms by day 200: a small body that sips particles and a large one whose grown mouth is too wide for particles and that lives on small bodies (91% of its food). Almost nobody lies between (26 bodies of 1,312). Without the lower bound on what a mouth holds, 1 tank of 12 met the same criteria.
- Where the line between the forms falls is the author's: half the mouth, times the one particle size. With a third in place of a half, the bound was never reached and nothing happened.
- Every criterion written beforehand was met, and the reviewers judged four of them low bars that the rules nearly satisfy by themselves. "Each form recovers when made rare" is mostly supplied: a rule that makes one form the other's food makes the eaten form rebound when the eater is thinned.
- Run on to day 400, 2 of 12 tanks emptied: the small form was eaten out, and the large form, which can eat nothing else, was gone within 23 days. In the other ten both forms remained, with as few as 4 or 5 small bodies on some day in two tanks.
- The large form was larger at its last census than at day 200 in all 12 tanks (median adult size 53, then 69.5), and still rising at the last step in five. An arms race between the forms was the author's first reading; the reviewers found it not shown.
- Of twelve copies made at day 200 with mutation off, none had lost a form by day 400; of twelve with mutation on, three had lost the small form. The sentence written beforehand for that outcome reads "cannot say".
- Of 43,224 swallows over days 150 to 200, 40,336 happened in the top seventh of the water. At day 200, 665 of 677 large bodies and 244 of 609 small ones were there. Small bodies die by being eaten (33,470 eaten, 18 starved) and live about a day.
- When the large form was removed, the small form's share in the top layer went from 40% to 82% within a day. The removal also left a pulse of food there, so this does not say why.
- The whole result stands at one particle size and one slip ratio.
- Through the glass: at day 200 a file of large red bodies lies under the surface and small yellow ones gather in the plumes of bloom below. This is the first world where two kinds can be told apart with no overlay. The visual reviewer found that most of what tells them apart is authored: the colour is diet, the row is buoyancy and the steering rule. Only size is inherited. A surviving tank at day 400 looks the same as at day 200. The lower two thirds of the water, the weed, the rocks and the sand play no part in any body's life.

## The question for round 4

Three rounds have each changed what a body is made of or what fits in its mouth. Each produced one distinction, each time one side of it eats the other, and none has yet lasted or produced a third way of living. What single change to the world would most plausibly lead to inhabitants that do something no rule states, that are still there at day 400 with mutation on, and that a viewer could tell apart and follow? You are free to conclude that the next step is about what bodies do, what they are built from, how they take up space, what they sense, how they develop, what they eat, the rule for who may eat whom, or something else, and free to disagree with how rounds 1 to 3 read their own results.

## Constraints

- A working tank in a browser that a person can watch, drawn from the real state of each body.
- Exact integer matter accounting, a full-state hash, deterministic replay, and an exact copy-and-change instrument for running tanks.
- No fitness function, no species table, and no rule that names a diet, a depth or a role.
- Founders are identical.
- A panel of about a hundred runs on a busy 10-core machine. Round 2's world, measured on one idle core, steps a tank of about 190 bodies and 1,400 loose particles at about 1,900 ticks a second; a tank day is 960 ticks. Runs go to day 400 this round.
- State plainly which quantities in your proposal an author still chooses, and for each whether that choice decides the outcome. If a rule says A may eat B, "A eats B" is not a finding. Say what your proposal could show that no rule states, and what a world with your rules but no selection would score on your own measure.
- Any claim that a kind evolved a response to another needs a test in which lines raised with and without the other are put in the same conditions and compared. Any named mechanism needs an intervention that removes it.
- Round 4 must not be a tuning of Gape's constants.

Source, for the architecture seat: `apps/lab/src/emergence/r03/model.ts` (the world, with its `fork` and `mark` instrument), `apps/lab/src/tidepool/water.ts` (the water), `apps/lab/src/emergence/kit/scene.ts` and `apps/lab/src/emergence/r03/look.ts` (how a body is drawn), `docs/emergence/rounds/03/run.ts` (the panel; the one file under `rounds/` you may open).

Frames attached for the visual seat (no overlays unless the name ends in `-mouths`): gape-305-day200 (a typical tank at day 200), gape-305-day200-mouths (the same with a ring on each body coloured by its inherited mouth), no-slip-301-day200 (a typical tank of the control with no lower bound), gape-305-day332, gape-305-day336 and gape-305-day343 (one of the two tanks that emptied), gape-301-day400 (a tank that kept both forms), and day-open (Shallows, the hand-designed reference).
