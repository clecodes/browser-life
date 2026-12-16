# Round 2 council brief

A programme is trying to turn a hand-designed aquarium (Shallows: five authored species, fixed diets and depths, no birth or death) into one whose residents were not designed. Each round removes or replaces something an author wrote, and tests the result against controls on unseen seeds. This brief gives you the evidence from round 1 and nothing else: no candidate for round 2 has been chosen, and you have not been told what anyone else proposes.

## What round 1 built

**Ballast.** A 13 by 7 by 6 grid of water cells with sun, tide, heat, currents and seasons driven from outside. Thirty rooted plants turn spent sediment into fresh matter in light and shed half of it as drifting particles. Matter is closed and counted exactly in integers; energy enters only as light on plants.

One kind of body, a point with a position. It is made of oil (fresh, floats, is the fuel) and bone (burnt oil, sinks). It steers by one authored rule: toward the nearest food it is able to bite within one cell, else toward the neighbouring cell that smells richest, else it wanders. Any mouth may take a loose particle; a leaf needs two units of bone; a body needs more bone and twice the mass to bite another. A body splits in two when its oil reaches an inherited adult size and dies when its oil falls below a quarter of that. Four inherited integers: bone share, adult size, pace, and one that nothing reads. Each moves one step with chance 1 in 16 at birth.

## What happened (16 unseen seeds, eight arms, 208 tank days; details in the attached RESULTS.md)

- Every tank ended as one bone type living near the sand and eating all four foods in similar proportions. Diet grouped by inherited type was no different from identical clones. Scrambling which parent a newborn copies changed nothing.
- In 3 of 16 tanks, two inherited types (a lighter one higher in the water eating bloom and leaves, a heavier one on the sand eating scraps and flesh) were present together at day 208, for over a hundred days in one tank. By day 365 one type was left in every tank followed.
- The inherited adult size rose throughout and was still rising at twice the panel length.
- A bony body can eat everything a boneless one can, plus more. Its only cost is height in the water. Stirring the water so that no depth is richer than another changed nothing.
- Every food becomes the same thing inside a body: oil.
- Bodies have no extent. They overlap freely, press into a one-deep line under the surface and stack against the glass.
- Introducing one type at 5% into a tank of the other (five to eight invaders, one replicate) gave no pair that invaded both ways, and the test was too weak to say more.
- A guild measure that uses where a body feeds scored identical clones highest, because spreading out is enough to make "who" predict "where".

## The question for round 2

What single change to the world would most plausibly let more than one way of living arise from one founder and persist, in a way a viewer could see? Round 1's failure is the evidence. You are free to conclude that the next step is about resources, bodies, space, movement, development, or something else, and free to disagree with how round 1 read its own result.

## Constraints

- A working tank in a browser that a person can watch, drawn from the real state of each body.
- Exact integer matter accounting, a full-state hash, and deterministic replay.
- No fitness function, no species table, and no rule that names a diet or a depth.
- Founders are identical. A split, if any, has to arise.
- A panel of about a hundred runs of a few minutes each on a busy 10-core machine.
- State plainly which quantity in your proposal an author still chooses, and whether that choice decides the outcome. A trade-off whose balance point is a constant picked by hand is tuning.
- The main test will be mutual invasion: each type gains when rare in the other's tank, with replicates, against same-type invaders as the baseline.

Frames attached for the visual seat (seed 101, no controls): evolve-day100, evolve-day208, evolve-day208-types (the same moment with rings coloured by inherited type), clone-day208 (the same seed with mutation off).
