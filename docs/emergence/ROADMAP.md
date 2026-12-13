# Roadmap

[Journal](JOURNAL.md) · [What is still supplied](SCAFFOLD.md)

The destination is a tank whose residents were not designed: different ways of living that appeared, were inherited, and kept changing, in a view worth watching. The route is reconsidered after every round. This file always shows the current plan and why it changed.

## How a round is run

1. **Observe** the previous world through the glass and through its numbers.
2. **Research** what is known about the next step.
3. **Council**: nine independent seats answer from the evidence alone. Minority proposals are kept.
4. **Plan** at least three different candidates, choose one, and write the hypothesis, controls, measures and criteria before the main experiment.
5. **Plan review** by two independent reviewers.
6. **Build** a working tank in the browser, with its own page.
7. **Experiment** on seeds that were not used to build it. Development seeds are 1 to 4; panels use fresh seeds.
8. **Watch** the tank and capture frames and a short recording. A visual review answers: is this legible and alive, or only different in a table?
9. **Implementation review**: science, code and eyes.
10. **Reflect** with the council, update this file, commit, move on.

Rules that hold for every round:

- The code is committed before its panel runs, and the panel runs from that commit.
- A result is called emergent only against a control that lacks the mechanism.
- A negative result is written up as carefully as a positive one. The roadmap is not a list of results to be delivered.
- Two rounds in a row that only change constants trigger a change of representation, not a third tuning round.
- Each earlier world keeps its own page and its own tests.

## Where each round stands

| Round | Theme | Status |
|---|---|---|
| 1 | Ecological specialization from one kind of body | Done, negative: [Ballast](rounds/01/RESULTS.md). One bone type in every tank. Two types were present together in three tanks at day 208 (for over a hundred days in one of them) and then one replaced the other. |
| 2 | Emergent metabolism (moved up from round 3) | Done, not shown: [Lime](rounds/02/RESULTS.md). With lime short, a boneless and a bony inherited type in 12 of 12 tanks, still together at day 400. The planned test of coexistence failed: the bony type recovered from rarity in 7 of 15 tanks. Neither type has a food of its own. |
| 3 | **Bodies with size** (geometry brought forward from round 4) | Next. What a body can eat should follow from shapes and sizes meeting in space, not from a threshold of bone. A fair rarity test on Lime runs beside it. |
| 4 | Embodied locomotion and inherited steering (was round 2, then 3) | Not yet planned |
| 5 | Morphogenesis: bodies grown from parts | Not yet planned. May be absorbed by round 3 if its council chooses tiles. |
| 6 | Reproduction and development | Not yet planned |
| 7 | Sensory evolution | Not yet planned. Holds prey recognition and fear. |
| 8 | Ecological relationships and ecosystem engineering (two themes in one round) | Not yet planned |
| 9 | Major evolutionary transitions | Not yet planned |
| 10 | Open-ended ecology | Not yet planned |

## Why the order changed after round 2

Lime put a cap on the ladder and did not remove it. The bony type still eats everything the boneless type eats, plus the boneless type, so no type has anything the other cannot take, and what keeps two types in the tank is the amount of lime, not anything about the two types. Both critics, asked separately, drew the same conclusion ([Opus](rounds/02/reflect-opus.md), [Sol](rounds/02/reflect-sol.md)): bodies need extent, so that being large costs room and loses small food, and so that prey can be the wrong size or somewhere else. Steering evolved on top of the present ladder would make faster climbers. So locomotion moves back again, and body geometry comes forward.

The critics differ on the form, and round 3's council chooses between them:

- **A size window** (Opus). One inherited gape. A mouth swallows only what is no wider than its gape, and its mesh lets through what is much smaller, so a wide mouth loses the bloom. Bodies take up room and push each other apart. Control: the same world with no lower bound, where the ladder should come back.
- **Bodies grown from tiles** (Sol). A body is a small cluster of attached tiles. Exposed faces collect food, growth adds a tile, and flow or collision can break a bond and release a fragment that grows on. Attachment direction and bond strength are inherited.

What round 3 must do differently, taken from the reviews of round 2:

- **A fair rarity test, written first.** Culled matter stays where the body was. Mutation stays on. The marked line of the other type must be large enough not to die out by chance. Recovery is counted in descendants of the survivors.
- **Run that fair test on frozen Lime too**, as a reference arm on fresh seeds, with culled lime released in place in one fork and on the sand in the other. This tests whether lime access is what failed the bony type (Sol's minority hypothesis: bony bodies collectively keep lime within reach, so there is a minimum viable number of them).
- **Record who bites whom from the start**, by inherited type of eater and eaten, and births by type of parent and child.
- **A failure must read as a failure.** The analysis decides the failure conditions first and cannot print a positive sentence after one.
- **State the supplied part of any relationship before the run.** If a rule lets A eat B, "A eats B" is not a finding. The finding has to be something no rule states.
- **Each type needs something the other cannot take.** The main measure stays diet by inherited type, and the bar stays where it was.
- **Bites must be visible without an overlay**, and types should differ in a way the eye can see.

## Why the order changed after round 1


Both critics, asked separately, gave the same answer ([Opus](rounds/01/reflect-opus.md), [Sol](rounds/01/reflect-sol.md)). In Ballast a capability never costs another capability, and every food becomes the same currency. That gives small differences in fitness and nothing that protects a type when it is rare. Giving such bodies better ways to move would produce better climbers of the same ladder, and round 2 would fail for a reason we already know. So the resource question comes first.

What round 2 must do differently, taken from the reviews of round 1:

- **Mutual invasion is the main test.** Each type must gain when rare in the other's tank, with several replicates per direction, invaders taken from the resident tank and matched for starting place. Round 1's version could not answer the question.
- **A control where the resources are one pool** with the same totals. If types coexist there too, the second resource is not why.
- **Build the fork instrument**: copy a running tank, change one thing, run both.
- **No criterion that compares two single events**, and no margin wider than the effects it is meant to bound.
- **Only diet by inherited type counts** as differentiation. Position alone fools the depth measure.
- **Report whether the tank has come to rest.** If a trait is still moving at the end, say so and claim nothing about the end state.
- **Capture paired frames at the same tick, with and without the inheritance overlay.**

## Proposals waiting for a round

- **Bodies grown from tiles** (development seat, round 1; Sol critic, round 2). Whichever of the two forms round 3 does not take.
- **Prey recognition and fear** (minority view of round 2's council). A window in which prey is too big or too small to eat, and senses that let a body tell. Held for the sensing round.
- **Does lime cap the predator?** (author's hypothesis after round 2). Vary lime inside one running tank by adding or removing grains and see whether bony numbers follow and whether the boneless type survives the change. Not tested.
- **Were Ballast's two types holding each other up?** (Sol critic, after round 1). Still open. Lime's result makes it less likely to matter: there too the heavier type could do everything the lighter could.
- **Retire point bodies** (Sol critic's exit condition, round 1). Met in spirit: a second resource gave one type an advantage and never mutual recovery. Round 3 acts on it. Sol's sharper version after round 2: retire them for good if Lime passes a fair rarity test in at most four of ten seeds while bodies with extent pass in at least seven.

Taken up: **two conserved resources** (wildcard seat, round 1) was round 2. **The fork instrument** (architecture seat, round 1) was built in round 2 and is how every later intervention is made. **Mouth geometry** (physics seat, round 1) is one of round 3's two forms.
