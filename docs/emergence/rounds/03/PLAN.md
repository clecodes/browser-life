# Round 3 · Gape · plan

[Brief the council saw](brief.md) · [Roadmap](../../ROADMAP.md) · [Round 2 results](../02/RESULTS.md)

Written on 13 December 2026, before any code for this round. Changes after the plan reviews are listed at the end, with their reasons.

## What the council said

Nine seats answered alone ([record](.)). They did not know that round 2's two critics had already suggested bodies with size.

| Seat | Proposal | Its trade-off |
|---|---|---|
| Evolution | Split bone into jaw and shell; A bites B if A's jaw exceeds B's shell | Attack and defence draw on the same lime |
| Physics | An inherited mouth width; a packet enters if it fits and the pull over that width can detach it | A wide mouth admits clumps and cannot pull a leaf tip |
| Ecology | Bodies and plants take up room; gape follows width | A body small enough to hide among plants cannot swallow what lives there |
| Development | A jaw lever: sweep times force is constant | Narrow jaws tear, wide jaws catch |
| Architecture | An inherited mouth diameter; force over area | The same |
| Visual | Draw only what is state; give bodies an inherited quantity that both acts and is drawn; draw a bite as an event on bodies | |
| Skeptic | Hull length against bends and slits; a control where bodies pass through obstacles | Reach against turning |
| Wildcard | A lock and a key: A bites B only if A's key matches B's lock | None is needed: the trait is not ordered |
| Librarian | In the cases it could read, lasting types each hold something of their own: a place, a resource only they can use, or another's waste | |

Three seats that could not see each other (physics, development, architecture) proposed an inherited mouth whose width decides what it can take. The wildcard disagreed with the whole direction: any trait that is ordered, size included, rebuilds the ladder, because the top can still take everything below it.

## Candidates

| | Candidate | For | Against | Decision |
|---|---|---|---|---|
| A | **Fit and slip.** A body has a true width and a mouth with an inherited gape. It swallows whole what fits and loses what is much smaller than its mouth. Bodies are food by the same rule. | One geometric rule replaces both bite thresholds. Prey sizes are made by the bodies themselves. A swallow is an event a viewer can see. It meets the wildcard's objection head on: with slip, the top cannot take the bottom. | The window is authored. Foods of fixed size would give diets by rule. | **Chosen**, with the criteria placed where the rule cannot satisfy them |
| B | **Room.** Bodies and plants take up space; small bodies hide where large ones do not fit. | Gives a place of one's own, which the librarian's cases point to. | Needs collisions and habitat geometry, a larger build, and belongs with movement. | Kept for round 4, with embodied locomotion |
| C | **Jaw and shell.** Attack and defence compete for lime. | A cycle of three gives each type an advantage when rare. | Keeps bodies as points and keeps bite-by-comparison; the cycle is close to supplied. Lime access strands rare types. | Kept as a proposal |
| D | **Lock and key.** | The only unordered trait on the table. | Rarity advantage is written into the rule; types would differ in a label before they differ in a way of living. | Kept as the minority hypothesis. This round tests its premise directly: see "What will count". |
| E | **Tiles.** A body is a grown cluster of parts. | The most generative. | The largest build; no result yet says extent is the missing thing. | Kept for the morphogenesis round, whose turn comes sooner if A works |

## Hypothesis

If what a mouth can take is bounded below as well as above, a large mouth no longer does everything a small one does. Starting from identical small-mouthed founders, the tank should come to hold at least two inherited forms: one that lives on loose particles, and one whose mouth has outgrown particles and lives on bodies. Each should recover when made rare. Where the lower bound is removed, the largest mouth should take everything and one form should be left.

## The world

Gape is built from Lime's code, copied, with Lime left frozen. One thing changes.

**Set aside, and said so.** There is no lime in this world and no bone: the recipe gene is fixed at none. Round 2's result stands in its own world. Leaves cannot be bitten: plants only produce. Both removals are choices to keep the round to one change, not solutions.

**The change.**

1. **A body has a width**: the cube root of its mass, in sixteenths of a particle's width. A loose particle (bloom or scrap) has width 16.
2. **A mouth has a gape**: the body's width times an inherited share, between 1 and 12 sixteenths. A mouth is never wider than three quarters of its body.
3. **Fit.** A mouth swallows a thing whole if the thing's width is no more than its gape. There are no partial bites.
4. **Slip.** A thing less than half as wide as the gape slips out and is not eaten.
5. Bodies are things. A swallowed body's oil becomes the eater's, less the one unit in four that already passes through as scraps. Swallowing takes time in proportion to the mass swallowed, as in Lime.
6. Steering is Lime's rule with "able to bite" read as "fits and does not slip".

Everything else is Lime's: the water, the plants' growth and shedding, burning by size and thrust, division at an inherited adult size, death below a quarter of it, mutation one step with chance 1 in 16.

Founders: adult size 16, gape share 8 sixteenths. At birth such a body is 32 wide with a gape of 16, exactly a particle. At adult size its gape is 20.

**Types, defined now.** A **sipper** is a body whose gape at its adult size is at most 32, so it can take a particle all its life. A **gulper** is one whose gape at adult size is over 32: it can take particles when young and must swallow bodies to finish growing. The type is read from the two inherited numbers, not from what the body has done.

**What an author still chooses, and whether it decides the outcome.**

- The slip ratio (2). It decides how wide the window is, so it could decide the outcome. One arm runs at 3.
- The largest gape share (three quarters). It sets the smallest prey-to-eater size step.
- That width goes as the cube root of mass.
- That particles are one size. With one size of particle the bottom of the web is one niche by construction.
- "A mouth takes what fits" is a rule. So **"gulpers eat bodies and sippers eat particles" is not a finding** and no criterion rests on diet.

## Arms

Twelve unseen seeds each (301 to 312), 200 tank days.

| Arm | What it is | Why |
|---|---|---|
| `gape` | The world above | The experiment |
| `no-slip` | Fit without slip: a mouth takes anything no wider than itself | The control that lacks the mechanism. Predicted: one form, the widest mouth. |
| `slip-3` | Slip ratio 3 | Does the authored constant decide the result |
| `clone` | Mutation off | One form; shows what variation adds, and whether a body's stage of growth alone passes for two types |
| `shuffle` | A newborn takes the inherited numbers of a random living body | Keeps the window and removes family resemblance. If two types persist here, inheritance is not why. |

## The rarity test, redesigned

On every `gape`, `no-slip` and `slip-3` tank that has at least 30 of each type at day 200, in exact copies of the tank:

- **Mutation stays on.**
- **Removal is a death in place.** The bodies to be removed are marked dead and the world's own rule turns each into scraps where it was. Nothing is moved by the experimenter.
- Two directions (sipper rare, gulper rare) by two kinds (all but 8 of the focal type removed; the same number removed at random) by 3 replicates, 60 days.
- The 8 survivors are marked, and the mark is inherited. So are 8 bodies of the other type, and in the sham every body is marked by its type at the start.
- **Recovery is counted in descendants of the survivors that are still of the focal type.** A replicate recovers if that count more than doubles, its per-head growth is higher than the same type's marked line in the matched sham, and the other type is still present at day 60. Bodies of the focal type born to other parents are counted separately and do not count as recovery.
- A tank passes if both directions recover in at least 2 of 3 replicates.

Recorded from the first tick in every tank: every swallow by type of eater and type of eaten, and every birth by type of parent and child.

## A fair test on Lime, beside it

Small and secondary. Its only question: did the bony type fail round 2's rarity test because of where I put the culled lime?

Frozen Lime, arm `lime-1`, twelve unseen seeds (321 to 332), day 200, tanks with at least 40 of each type. Forks with mutation on, 60 days, 3 replicates each:

- bony type made rare, removal as death in place;
- bony type made rare, culled matter moved as in round 2 (oil to the sediment, bone to the sand);
- random removal of the same number, death in place;
- boneless type made rare, death in place, with its random removal.

Recovery as defined above. **Written now:** if the bony type recovers in place in at least two thirds of tested tanks, and in fewer than half when its lime is moved to the sand, lime access explains round 2's failure and Lime passes a fair test in that direction. If it recovers in fewer than half in place, the failure stands and was not my test. Anything between is reported as unclear. The frozen model is not edited: the death is made by setting a body's own flag in the copy.

## What will count

All of these are decided by `analyze.ts` from the panel file, failure conditions first.

| Criterion | Asks for |
|---|---|
| Two types arise and persist | Both types present on days 150, 175 and 200 in at least 8 of 12 `gape` seeds |
| The lower bound is why | At least four fewer seeds do so in `no-slip` |
| Each recovers when rare | At least six `gape` tanks tested, and at least two thirds pass both directions |
| Inherited, not sorted | Both types persistent in at most 2 of 12 `shuffle` seeds |
| Not a stage of growth | Both types persistent in 0 of 12 `clone` seeds (true by definition unless the type definition is wrong; a check on me) |
| Gulpers live on bodies | In `gape`, the median gulper line in the sham forks is self-replacing: at least as many gulper births to gulper parents as gulper deaths over the 60 days, in at least two thirds of tested tanks |

Failure conditions, any of which makes the reading a failure whatever else holds:

- gulpers present at day 200 in fewer than 4 `gape` seeds;
- mutual recovery in fewer than a third of tested `gape` tanks;
- extinction of all bodies in more than 3 seeds of `gape`.

**On the wildcard's premise.** The wildcard holds that an ordered trait cannot give two protected types. If `gape` meets the first three criteria, that premise is wrong for a trait with a window. If `gape` fails them and `no-slip` looks the same, the premise is supported and round 4 takes an unordered interaction.

Reported, with no bar: who swallows whom by type; adult size and gape share by type; how many distinct gape classes a tank holds (a count the rule does not state); `slip-3` beside `gape`; whether traits are still moving at day 200; extinctions and re-appearances of the gulper type.

## What a viewer should be able to see

Fixed before the panel, checked by the visual reviewer after it.

- A body is drawn at its true width, and its mouth at its true gape, open when it feeds.
- A swallow is drawn as what it is: the eaten body is drawn inside the eater's mouth and shrinks as it is handled.
- No overlay is needed to tell a wide mouth from a narrow one. The overlay shows the inherited type, as a ring.
- The same checks as before: paired frames at the same tick with and without the overlay, and a clone tank, where bodies must look alike apart from their stage of growth.

## Gates before the panel

On development seeds 1 to 4 only, never looking at a rarity test:

- G1. Every arm alive at day 100 on all four seeds.
- G2. Both ledgers exact every tick; a copy equals its parent tick for tick; a death in place loses nothing.
- G3. In `gape`, a gulper exists at some time on at least one development seed. If on none, the plan's hypothesis is already in trouble, and I will say so and run the panel anyway.
- G4. A tank day of 400 bodies costs under two seconds.
- Code review by Sol until no blocker is left, then freeze, commit, and run the panel from that commit.

## Prediction, written now

I expect gulpers to arise in most `gape` tanks within 100 days, because the path is short: a slightly larger body with a slightly wider mouth can still sip when young and swallow newborn sippers when grown. I expect sippers to answer by growing, so that their young no longer fit. I am not confident the two settle: a predator that cannot fall back on particles may eat its prey down and starve, and re-arise later, which would read as failure of persistence at the census days. Even odds that both types are present on all three census days in 8 of 12 tanks. If they are, I expect the gulper to recover from rarity (plenty of prey, no lime to find) and the sipper too. `no-slip`: one wide-mouthed form.

## Source, for reviewers

- `apps/lab/src/emergence/r02/model.ts`: Lime, the world this one is copied from, with its `fork`, `cull` and `mark` instrument and its probes (`bite`, `birth`, `death`).
- `docs/emergence/rounds/02/run.ts`, `analyze.ts`, `posthoc.ts`: how round 2's panel, forks and counts were made.
- `docs/emergence/rounds/02/RESULTS.md`: what round 2 found and what its reviewers said.
- No code for round 3 exists yet.
