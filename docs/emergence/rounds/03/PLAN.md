# Round 3 · Gape · plan

[Brief the council saw](brief.md) · [Roadmap](../../ROADMAP.md) · [Round 2 results](../02/RESULTS.md)

Written on 13 December 2026, before any code for this round, and revised the same day after two plan reviews, still before any code. What the reviews changed is listed at the end.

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

If what a mouth can take is bounded below as well as above, a large mouth no longer does everything a small one does. Starting from identical small-mouthed founders, the tank should come to hold at least two inherited forms that breed true: one that lives on loose particles, and one whose mouth has outgrown particles and lives on bodies. Each should recover when made rare, and the hunted form should evolve differently from an unhunted one. Where the lower bound is removed, the largest mouth should take everything and one form should be left.

## The world

Gape is built from Lime's code, copied, with Lime left frozen. One thing changes.

**Set aside, and said so.** There is no lime in this world and no bone: the recipe gene is fixed at none. Round 2's result stands in its own world. Leaves cannot be bitten: plants only produce. Both removals are choices to keep the round to one change, not solutions.

**The change.**

1. **A body has a width**: the cube root of its oil, in sixteenths of a particle's width, from an integer table. A loose particle (bloom or scrap) has width 16.
2. **A mouth has a gape**: the body's width times an inherited share, from 1 to 12 sixteenths, rounded down. A mouth is never wider than three quarters of its body, and it grows and shrinks with the body.
3. **Fit.** A mouth swallows a thing whole if the thing's width is no more than its gape. There are no partial bites.
4. **Slip.** A thing whose width times the slip ratio (2) is less than the gape slips out and is not eaten.
5. Bodies are things. A swallowed body's oil becomes the eater's, less the one unit in four that already passes through as scraps. Swallowing takes time in proportion to the oil swallowed, as in Lime.
6. One test, `fits`, decides what a body turns toward, what it swallows, and whether it follows the smell of particles. A body that cannot take a particle does not follow their smell; with nothing in reach it wanders.

Everything else is Lime's: the water, the plants' growth and shedding, burning by size and thrust, division at an inherited adult size, death below a quarter of it, mutation one step with chance 1 in 16.

Founders: adult size 16, gape share 11 sixteenths. Such a body's gape runs from 17 at its smallest living size (4 oil) to 26 just before it divides, so it can take a particle (16) at every size and a particle never slips (limit 32). The plan's first draft gave founders a share of 8, and the code reviewer pointed out that such a newborn loses the ability to eat after burning one unit.

**Types, defined now.** A body's **feeding gape** is its gape at one unit under its adult size, the widest mouth it ever feeds with. A **sipper** has a feeding gape of at most 32, so a particle never slips from it. A **gulper** has a feeding gape over 32: it loses particles before it is grown and must swallow bodies to finish. A gulper is **clear** if its feeding gape is over 40, a quarter beyond the line, and **marginal** otherwise. The type is read from the two inherited numbers, not from what the body has done. In `slip-3` the line is 48 and clear is over 60. In `no-slip` there is no line in the physics: the labels at 32 and 40 are used there only to compare shapes of the gape distribution.

**What an author still chooses, and whether it decides the outcome.**

- The slip ratio (2). It decides how wide the window is, so it could decide the outcome. One arm runs at 3.
- The largest gape share (three quarters). It sets the smallest prey-to-eater size step.
- That width goes as the cube root of oil.
- That particles are one size. With one size of particle the bottom of the web is one niche by construction.
- "A mouth takes what fits" is a rule. So **"gulpers eat bodies and sippers eat particles" is not a finding**, a gulper that recovers among plentiful prey is close to predator and prey by construction, and no criterion rests on diet.

## Arms

Twelve unseen seeds each (301 to 312), 200 tank days.

| Arm | What it is | Why |
|---|---|---|
| `gape` | The world above | The experiment |
| `no-slip` | Fit without slip: a mouth takes anything no wider than itself | The control that lacks the mechanism. Predicted: one cloud of wide mouths. |
| `no-prey` | Fit and slip, but a body is never food | Gulpers here exist only because mutation makes them. This is the level the gulper type must stand above. It also shows how sippers evolve with nobody hunting them. |
| `slip-3` | Slip ratio 3 | Does the authored constant decide the result |
| `clone` | Mutation off | One form. A check that a body's stage of growth alone cannot pass for two types. |

The first draft had a `shuffle` arm as the test of inheritance. It is dropped: copying a random living body's numbers copies whatever mix the tank already has, and round 2 already found it could not answer the question. The birth ledger answers it directly.

## What is recorded

In every tank, from the first tick: a census of each type on every tank day (sippers, marginal gulpers, clear gulpers); every birth by type of parent and of child; every swallow of a body by type of eater and of eaten; every death by type and cause. At days 150, 175 and 200: the full list of adult size and gape share.

## The rarity test, redesigned

On every `gape` and `slip-3` tank that has at least 20 of each type at day 200, in exact copies of the tank:

- **Mutation stays on.**
- **Removal is a death in place.** The bodies to be removed are marked dead and the world's own rule turns each into scraps where it was. Nothing is moved by the experimenter.
- Two directions (sipper rare, gulper rare) by two kinds by 3 replicates, 60 days. *Rare*: all but 8 of the focal type die. *Sham*: bodies die in a random order, whatever their type, until at least as much oil has been released as in the paired rare fork. The two forks of a pair share a replicate number and a water stream.
- In the rare fork the 8 survivors are marked, and the mark is inherited. In the sham every body is marked by its type at the start.
- **The line** of a type is its marked founders that are still alive plus their descendants that are still of that type. Bodies of the focal type born outside the line are counted separately and never count as recovery.
- A replicate **recovers** if the focal line at day 60 is at least 17 bodies (more than double the 8), its per-head growth is higher than the same type's line in the paired sham, and the other type has at least 10 bodies at day 60.
- A tank **passes** if both directions recover in at least 2 of 3 replicates. If no tank is eligible, the criterion is not met.

Saved for every fork: bodies removed and oil released; and at days 0, 10, ..., 60 the count of each type by mark, so every number above can be recounted.

## A fair test on Lime, beside it

Small and secondary. Its only question: did the bony type fail round 2's rarity test because of where I put the culled lime?

Frozen Lime, arm `lime-1`, twelve unseen seeds (321 to 332), day 200, tanks with at least 40 of each type. Forks with mutation on, 60 days, 3 replicates. In every fork the removed bodies die in place, so their oil becomes scraps where they were. The same bodies are removed in both bony-rare forks of a replicate. The only thing varied is the bone:

- **in place**: the bony type made rare; its bone becomes grit where each body died;
- **on the sand**: the same bodies; their bone is first taken from them and scattered as grit over the sand, as in round 2;
- **sham**: random deaths in place releasing at least as much oil;
- the boneless type made rare in place, with its sham.

Recovery as defined above, with the line counted by recipe type. **Written now**, for at least six tested tanks: if the bony type recovers in at least two thirds of tested tanks with bone in place, and in fewer than half with bone on the sand, lime access explains round 2's failure and Lime passes a fair test in that direction. If it recovers in fewer than half with bone in place, the failure stands and was not my test. Anything else, or fewer than six tested tanks, is reported as unclear. The frozen model is not edited: a death is made by setting a body's own flag in the copy, and bone is moved with the model's own grain function, so the lime ledger stays exact.

## What will count

All of these are decided by `analyze.ts` from the panel file. Failure conditions are decided first and override every other sentence.

| Criterion | Asks for |
|---|---|
| Two forms arise and persist | In at least 8 of 12 `gape` seeds: at least 10 sippers and at least 10 gulpers on every day from 150 to 200 |
| Not mutation alone | In at least 8 of 12 `gape` seeds: on every day from 150 to 200 the gulper count is above the largest gulper count seen in any `no-prey` tank on any of those days |
| Each breeds true | In at least 8 of 12 `gape` seeds, over days 150 to 200: at least 90% of gulper births have a gulper parent, and at least 90% of sipper births a sipper parent, with at least 50 births of each |
| Two humps, not one cloud | In at least 8 of 12 `gape` seeds at day 200: at least 10 clear gulpers, and fewer marginal gulpers than clear ones |
| The lower bound is why | `no-slip` meets "two forms" and "two humps" together in at least four fewer seeds than `gape` does |
| Each recovers when rare | At least six `gape` tanks tested, and at least two thirds pass both directions |
| A response no rule states | The median adult size of sippers at day 200 lies on the same side of the `no-prey` median in at least 10 of 12 `gape` seeds. Hunted sippers evolved a different size from unhunted ones. The direction is reported, and I predict larger. |
| A check on me | Two forms in 0 of 12 `clone` seeds |

Failure conditions, any of which makes the reading a failure whatever else holds:

- at least 10 gulpers at day 200 in fewer than 4 `gape` seeds;
- mutual recovery in fewer than a third of tested `gape` tanks, or no tank eligible;
- every body dead in more than 3 seeds of `gape`.

**On the wildcard's premise.** The wildcard holds that an ordered trait cannot give two protected types. If `gape` meets "two forms", "two humps" and "each recovers" and `no-slip` does not, that premise is wrong for a trait with a window. If `gape` misses "two forms" or "each recovers", the premise is supported for this world, and round 4 takes an unordered interaction. One world cannot settle the general claim either way.

Reported, with no bar: who swallows whom by type; adult size and gape share by type; days on which the gulper type was absent and how often it was founded again from sipper parents; the gulper count in `no-prey` and what those bodies are doing; `slip-3` beside `gape`; whether traits are still moving at day 200; and the paired outcome of every seed across arms.

## What a viewer should be able to see

Fixed before the panel, checked by the visual reviewer after it.

- A body is drawn at its true width, and its mouth at its true gape, open when it feeds.
- A swallow is drawn as what it is: the eaten body is drawn at the eater's mouth and shrinks as it is handled.
- **A grown gulper and a grown sipper in the same frame can be told apart without the ring.** A young gulper sips, and will look like a sipper; that is true and stays.
- The overlay shows the inherited type, as a ring.
- Paired frames at the same tick with and without the overlay, and a clone tank, where bodies must look alike apart from their stage of growth.

## Gates before the panel

On development seeds 1 to 4 only, never looking at a rarity test:

- G1. Every arm alive at day 100 on all four seeds.
- G2. Matter and fresh energy exact every tick. A swallowed body is counted as one death and releases nothing twice. A copy equals its parent tick for tick, compared field by field and not only by hash. A death in place loses nothing.
- G3. Every feeding state a founder's line can reach by single mutations is listed, with what it can and cannot take, so that no body is left unable to eat anything by rounding.
- G4. In `gape`, a gulper exists at some time on at least one development seed. If on none, the hypothesis is already in trouble, and I will say so and run the panel anyway.
- G5. A tank day of 400 crowded bodies with probes on costs under two seconds.
- Code review by Sol until no blocker is left, then freeze, commit, and run the panel from that commit.

## Prediction, written now

I expect marginal gulpers to arise in most `gape` tanks within 100 days, because the path is short: a slightly larger body with the widest mouth can sip nearly all its life and finish on a newborn sipper. I expect sippers to answer by growing, so that their young no longer fit. I am not confident the two forms separate: the easy outcome is one cloud sitting across the line, which the "two humps" criterion is there to catch. A predator that cannot fall back on particles may also eat its prey down and starve. One chance in three that `gape` meets "two forms", "not mutation alone" and "two humps" together in 8 of 12 tanks. If it does, I expect both types to recover from rarity. `no-slip`: one cloud of wide mouths.

## What the plan reviews changed

Two reviewers read the first draft independently ([Opus](plan-opus.md), [Sol](plan-sol.md)).

- **The types could have been one cloud cut in two** (Opus). The line at 32 cuts a continuous trait, and mutation keeps pushing bodies across it. Added: the `no-prey` arm as the level mutation alone gives, the "two humps" criterion, and persistence on every day from 150 to 200 with a minimum count, in place of presence on three days.
- **`shuffle` cannot test inheritance** (both). Dropped. The birth ledger tests it directly.
- **Recovery of a predator among prey is close to supplied** (Opus). Said so above. Added one criterion the rule cannot satisfy: an evolved response of the hunted type, measured against the unhunted arm.
- **Founders could not eat** (Sol). A newborn with the draft's gape lost particles after one burn. Founder share is now 11, and gate G3 lists every reachable feeding state.
- **The type was read from a mouth the body never feeds with** (Sol). A body divides on reaching its adult size, so the type now uses the gape at one unit below it.
- **Equal head counts release unequal food** (both). The sham now releases at least as much oil as its paired rare fork.
- **The Lime contrast changed two things at once** (Sol). Moving culled oil to the sediment as well as bone to the sand would have mixed a food difference into a lime difference. Now oil always stays in place and only the bone is moved, on the same bodies.
- **Scoring rules were loose** (Sol). The line, the counts saved, what happens with no eligible tank, and the order of failure conditions are now written down.
- **A crash and a re-founding could pass for persistence** (Opus). The daily census and the re-founding count are recorded, and absence on any day from 150 to 200 fails persistence.
- **Not taken:** a fork with swallowing switched off to show that gulpers depend on bodies (Sol). By definition a gulper cannot finish growing without them, so it would be a check on the code, which the `no-prey` arm already provides. Matching the places of sham deaths to the rare fork's is not feasible and is listed as a limit.

## Source, for reviewers

- `apps/lab/src/emergence/r02/model.ts`: Lime, the world this one is copied from, with its `fork`, `cull` and `mark` instrument and its probes (`bite`, `birth`, `death`).
- `docs/emergence/rounds/02/run.ts`, `analyze.ts`, `posthoc.ts`: how round 2's panel, forks and counts were made.
- `docs/emergence/rounds/02/RESULTS.md`: what round 2 found and what its reviewers said.
