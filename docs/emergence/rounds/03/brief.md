# Round 3 council brief

A programme is trying to turn a hand-designed aquarium (Shallows: five authored species, fixed diets and depths, no birth or death) into one whose residents were not designed. Each round removes or replaces something an author wrote, and tests the result against controls on unseen seeds. This brief gives you the evidence from rounds 1 and 2 and nothing else: no candidate for round 3 has been chosen, and you have not been told what anyone else proposes.

## What exists

**The water.** A 13 by 7 by 6 grid of cells with sun, tide, heat, currents and seasons driven from outside. Thirty rooted plants turn spent sediment into fresh matter in light and shed half of it as drifting particles (bloom). Matter is closed and counted exactly in integers; energy enters only as light on plants.

**Round 1, Ballast.** One kind of body, a point with a position, made of oil (floats, is the fuel) and bone (sinks). It steers by one authored rule: toward the nearest thing it is able to bite within one cell, else toward the neighbouring cell that smells richest, else it wanders. Any mouth may take a loose particle; a leaf needs two units of bone; a body needs more bone and twice the mass to bite another. A body splits in two at an inherited adult size and dies below a quarter of it. Inherited integers move one step with chance 1 in 16 at birth. Result: every tank became one armoured omnivore on the sand.

**Round 2, Lime.** Bone became a second conserved element, lime, which lies in the tank as a fine grain. An inherited recipe says how much bone a body must hold before it can divide. A body with its adult oil but short of bone eats nothing and waits.

## What happened in round 2 (12 unseen seeds an arm, eight arms, 200 tank days; details in the attached RESULTS.md)

- Where lime is short, all 12 tanks held two inherited types: a boneless body and a bony one. With three times the lime, 5 of 12 did. With plenty, none did, and none where bone costs but buys nothing.
- The planned test of coexistence failed. Each type was made rare in an exact copy of its own tank. The boneless type recovered in 15 of 15 tanks, the bony type in 7 of 15. The bony type does worse when rare: a few bodies cannot keep lime in circulation near the surface, and they sit full, short of bone, eating nothing.
- No type has a food of its own. The bony type eats everything the boneless type eats, plus the boneless type. Diet grouped by inherited type was 0.09 above shuffled, against a bar of 0.25.
- Found after the panel, on the same tanks: both types were still present at day 400 in 17 of 17 two-type tanks, with and without mutation. The boneless type breeds true, lives about a day and dies by being eaten (97% of deaths). The bony type lives about fifty days and takes nine tenths of its flesh from the boneless type. Remove most of the bony bodies and the boneless ones double or more.
- The author's untested guess: lime caps how many predators there can be, and a capped slow predator cannot eat out a prey that breeds fifty times faster. This is a cap on a ladder, not two niches.
- What one body can eat is still a step function of the bone it holds. Predation is an authored rule. Bodies are points: they overlap freely, press into a one-deep raft under the surface, and both types live there together. Nothing separates them in space.
- Through the glass, the three lime levels look like three different worlds with no text. Within one tank the two types cannot be told apart without an overlay, and a viewer cannot see a bite.

## The question for round 3

What single change to the world would most plausibly give each way of living something the other cannot take, so that more than one kind arises from one founder, each recovers when rare, and a viewer can see who is who without an overlay? Two rounds have changed what bodies are made of and left them as points steered by one rule. You are free to conclude that the next step is about bodies, space, movement, senses, development, resources, or something else, and free to disagree with how rounds 1 and 2 read their own results.

## Constraints

- A working tank in a browser that a person can watch, drawn from the real state of each body.
- Exact integer matter accounting (two elements now), a full-state hash, deterministic replay, and an exact copy-and-change instrument for running tanks.
- No fitness function, no species table, and no rule that names a diet or a depth.
- Founders are identical. A split, if any, has to arise.
- A panel of about a hundred runs of a few minutes each on a busy 10-core machine. Measured on one idle core: the present world steps a tank of about 190 bodies and 1,400 loose particles at about 1,900 ticks a second; a tank day is 960 ticks.
- State plainly which quantity in your proposal an author still chooses, and whether that choice decides the outcome. If a rule says A may eat B, "A eats B" is not a finding: say what your proposal could show that no rule states.
- The main test will again be recovery from rarity in both directions, this time with mutation on and removed matter left where it was, against matched random removal.
- Two rounds in a row that only change constants would trigger a change of representation. Round 3 must not be a tuning of Lime.

Source, for the architecture seat: apps/lab/src/emergence/r02/model.ts (the world, with its `fork`, `cull` and `mark` instrument), apps/lab/src/tidepool/water.ts (the water), apps/lab/src/emergence/kit/scene.ts and r02/look.ts (how a body is drawn), docs/emergence/rounds/02/run.ts (the panel).

Frames attached for the visual seat (seed 201, no controls unless said): lime-1-day200-strokes (lime short, day 200, as a viewer sees it), lime-1-day200-rings (the same tank with a ring on each body coloured by its inherited recipe: blue calls for no bone, yellow to orange for more), lime-27-day200 (lime plentiful), and day-open (Shallows, the hand-designed reference).
