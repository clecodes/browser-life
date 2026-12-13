# Round 2 · Lime · plan

[Journal](../../JOURNAL.md) · [Roadmap](../../ROADMAP.md) · [Round 1 results](../01/RESULTS.md) · Council: [evolution](council-evolution.md) · [physics](council-physics.md) · [ecology](council-ecology.md) · [development](council-development.md) · [architecture](council-architecture.md) · [visual](council-visual.md) · [skeptic](council-skeptic.md) · [wildcard](council-wildcard.md) · [sources](council-librarian.md) · Plan reviews: [Opus](plan-opus.md) · [Sol](plan-sol.md)

Written before any round 2 code, and revised once after the two plan reviews, still before any code. [What the reviews changed](#what-the-reviews-changed) is at the end. Seeds 1 to 4 are for development. The panel uses seeds 201 to 212, which nothing has run.

## Where round 1 left us

One kind of body ended as one bone type in every tank. A bony body could eat everything a boneless one could, plus more, and bone cost nothing but height: it was made from oil that was being burnt anyway. Every food became the same thing inside a body.

## Candidates

Nine seats answered from the evidence alone. They split four ways.

| | Candidate | Who proposed it | What stops one body winning | What an author still chooses | Decision |
|---|---|---|---|---|---|
| A | **A second conserved element.** Bone can only be built from lime, which is counted separately and never becomes oil. | Evolution, ecology (and both critics after round 1) | A body's own recipe: it cannot be built without the element it is made of, and there is only so much. | How much lime the tank holds. | **Selected** |
| B | **A jaw that trades reach for force.** A wide mouth sweeps up drifting specks; a narrow one can tear attached food. | Physics, development, skeptic (as handling time) | Geometry of one mouth. | The work per stroke, and with it which widths can tear. The inherited width maps straight onto a diet. | Kept for round 4, where a mouth can be grown and not declared |
| C | **Predation falls on the common type.** A body may bite only bodies whose bone share is close to its own. | Wildcard | Being common attracts your own kind's bites. | The similarity window. The rule itself hands rare types an advantage. | Kept as a minority hypothesis for round 7: can recognition of prey evolve, so that this arises instead of being written? |
| D | **Bodies with volume.** A body occupies space and cannot overlap another. | Architecture, visual | Crowding of one's own kind. | Packing density. At 120 bodies the sand is a quarter full, so crowding would not bind. | Moved to round 3 with locomotion |

Why A. It is the direct test of round 1's explanation, and its trade-off is a conservation law, not a curve I draw: no number says how good a bony body is at anything. B is the most watchable but an inherited jaw width is close to an inherited diet, which is the trap the advisor and the science reviewer both named. C writes the answer into the rule.

## Hypothesis

If bone needs an element that is scarce and separate, a bony body is limited by lime and a boneless one by fresh matter. Each is then held back by something the other does not need, and both should persist and recover when made rare.

The evolution seat's caveat stands: with one supply ratio, theory can favour a single recipe that matches the supply. And the Opus reviewer's: if a bone gene costs nothing while it is unexpressed, the expected end is one genotype whose members hold bone or not by luck. The recipe rule below is meant to remove that free ride. Whether it does is part of the test.

## Mechanism

Ballast, with these changes:

1. **Lime is a second element**, conserved separately. It exists as grit and as bone inside bodies. It never burns and never becomes sediment.
2. **Grit is a fine grain.** It sinks slowly, the water carries it, and rising water lifts it off the sand. (Measured in Ballast before writing this: the water rises faster than such a grain sinks about a third of the time at the two ends of the tank and almost never in the middle.) All lime starts as grit on the sand.
3. **A body's recipe is inherited and complete.** The bone gene sets how much bone a body must hold to divide: its adult size times the gene, over sixteen. A body divides only when it holds its adult oil and that much bone. A body with no bone gene needs none.
4. **A body bites grit while it is short of its recipe.** A burnt unit of oil is always shed as spent matter; bone is made from grit and nothing else. Bone beyond the recipe is shed as grit, one unit a tick (this happens when a newborn's genes call for less than it was handed).
5. **A full body eats nothing.** A body holding its adult oil and waiting for bone does not bite food.
6. **A mouthful takes time in proportion to its size.** In Ballast a large mouth took a large bite in the same time as a small one, and adult size never stopped rising.
7. **Death returns bone as grit** where the body died. Division halves bone between parent and child, as before.
8. Everything else is Ballast: one steering rule (toward the nearest thing a body can bite, else up the smell of such things, else wander), bone sinks, a leaf needs two units of bone, a body needs more bone and twice the mass to bite another.

Founders are identical and boneless, with a bone gene of zero.

**What an author chooses, and whether it decides the outcome.** The total lime. It should decide the outcome, and that is the prediction: with no lime the tank is boneless, with more lime than bodies can use it is round 1, and two types can only exist in between. So lime is varied over a 27-fold range and the claim is about the shape of the response. Also authored: how fast grit sinks, the two bite thresholds, bone's weight, and rules 5 and 6.

## Development gates, before freezing

Development may change rules for viability and coherence, never by looking at a coexistence or diet score. At most four iterations; if the gates are not met by then, the representation changes and the round says so.

- **G1 Viable.** Bodies persist to day 100 in every arm on seeds 1 to 4.
- **G2 At rest.** In `lime-3` on seeds 1 to 4, mean adult size, mean bone gene and the number of bodies each change by less than 10% between day 150 and day 200, read from weekly censuses.
- **G3 Bone is reachable.** In `lime-3` on seeds 1 to 4, at least a quarter of the lime is held in bone by day 50. Not allowed as a fix: giving founders bone, or a bone gene above zero.
- **G4 Lime-27 is more than bodies use.** On seeds 1 to 4, less than half of the lime in `lime-27` is in bone at day 200. Otherwise the top of the ladder is raised.
- **G5 The instrument works.** An unsalted fork equals its parent after every tick; salted forks diverge; the hash covers every field that affects the next tick.

## Arms

Twelve seeds, 200 tank days.

| Arm | Change | Question |
|---|---|---|
| `lime-1`, `lime-3`, `lime-9`, `lime-27` | Lime at 96, 288, 864 and 2,592 units | The dose response. The top level is the control with the same rules and no shortage. |
| `idle` | Lime at 288. Bone weighs nothing and does not count toward a body's size; any mouth may bite a leaf and none may bite a body. The recipe still demands it. | A bone gene that only costs: how common is it by mutation alone? |
| `clone` | Lime at 288, mutation off, bone gene 0 | What identical boneless bodies do |
| `clone-k` | Lime at 288, mutation off, every founder with the same bone gene k above zero. k is the commonest nonzero bone gene at day 200 in `lime-3` on the development seeds, fixed before the freeze. | What one bony genotype does when lime is short: how different are its members by state alone? |
| `shuffle` | Lime at 288, a newborn takes a random living body's genes | The gene histogram with no selection on genes |

## Measures

Types are defined by genes alone, the same way in every arm and at every census: **light** is a recipe that calls for no bone, **heavy** is a recipe that calls for at least one unit. Held bone is tracked separately. (First written as "a bone gene of zero or not". See the note of 13 December below.)

- **Both types present**: each is at least 10% of bodies. Read at days 150, 175 and 200; "persistent" means all three.
- **Weekly censuses**: bodies, mean adult size, bone gene histogram, mean height of each type, lime in bone, share of bodies that are full and waiting for bone.
- **State inside a type**: among heavy bodies, the share holding less than half their recipe; and diet and height of those against the rest.
- **Diet by type**, last 28 days: the round 1 score over the four foods (grit is not food), against the unit-shuffled baseline. Distinct diets: each type has a food that is at least 20% of its diet and at most 5% of the other's. A window with fewer than 200 bites by either type is scored as no difference.
- **Mutual recovery, the main test.** Every `lime-1`, `lime-3` and `lime-9` tank with at least 40 bodies of each type at day 200 is forked at day 200 with mutation off. (Each direction needs 16 of the focal type and 40 of the other, and a tank is tested both ways.) A fork has its own stream for interventions, separate from the tank's.
  - *Rare fork*: all but 8 bodies of the focal type are removed, chosen by the fork's stream. Eight random bodies of the other type are marked.
  - *Sham fork*: the same number of bodies is removed, drawn at random from all bodies.
  - Removed bodies leave the water whole. Their oil goes to the sediment store and their bone is scattered as grit over the whole sand.
  - Each fork runs 60 days. Three salts per direction, for both rare and sham: 12 forks a tank.
  - Per-head growth of a group is (descendants at day 60 + 0.5) / (members at day 0 + 0.5).
  - A direction **recovers** in a replicate if the 8 survivors' line grows (above 1), grows more than the marked line in the same fork, and grows more per head than the same type does in the matched sham. It counts only if the survivors' line reached at least two generations past the cull; a line that died out counts as not recovered.
  - A tank **passes** if both directions recover in at least two of three replicates.
  - Reported with it: lime and oil freed by each cull. Culling heavy bodies frees lime and culling light ones does not; that is the mechanism and is not symmetric.
- **The view**: paired frames at days 1, 50, 100 and 200 at the same tick, with and without the inheritance overlay, for `lime-3`, `lime-27`, `clone-k`, `idle` and `shuffle`.

## What will count

Criteria on numbers of seeds are plain counts. Continuous comparisons use a bootstrap over seeds paired across arms, 10,000 draws, percentile 95% interval. A missing or duplicated job stops the analysis.

- **Two types persist**: both types persistent in at least 8 of 12 seeds in `lime-1` or `lime-3`.
- **Not by mutation alone**: at most 2 of 12 seeds in `idle`.
- **Only in between**: at least four fewer seeds in `lime-27` than in the better of `lime-1` and `lime-3`. A rising share of heavy bodies with lime is reported but does not count; conservation alone would produce it.
- **Mutual recovery**: at least six tanks tested across `lime-1`, `lime-3` and `lime-9`, and at least two thirds of them pass. With fewer than six tested the criterion is not met and the reason is reported as "could not be tested".
- **Types differ in what they do**: diet by type in `lime-3` above its baseline by at least 0.25, interval above zero.
- **State, not type**: if in `clone-k` the diet score between heavy bodies short of half their recipe and the rest is as large as the diet score between types in `lime-3` (interval of the difference includes zero), what looks like two kinds is reported as one kind in two states, whatever the other criteria say.
- **Failure**, any of: both types persistent in fewer than 4 of 12 seeds in every lime arm; mutual recovery in fewer than a third of tested tanks; extinction in more than 3 seeds of any lime arm.

`shuffle` has no criterion. It removes selection through births and keeps selection through deaths, and it shows what that looks like.

If two types persist but do not recover from rarity, the result is "slow replacement again" and is reported as a failure of coexistence.

**Prediction, before the panel.** In `lime-1` and `lime-3` nearly all lime will be in bone, light floaters will persist beside heavy bodies, and heavy bodies will mostly carry a small bone gene, enough to bite a leaf and not enough to sink. So I expect the two types to share the upper water more than the hypothesis hopes. `lime-27` will end almost wholly heavy. I give mutual recovery about even odds, and the heavy direction better odds than the light one.

## Build

- `apps/lab/src/emergence/r02/model.ts`: all state in one object, so a tank can be copied. `fork(salt)`, `cull`, `mark`. A hash over the full state: every entity in order, velocities, cooldowns, particle ages, heat, counters and stream keys.
- `apps/lab/lime/`: the page, on the shared kit. Grit drawn as pale grains; bone drawn as before.
- `apps/lab/test/emergence-r02.test.ts`: both ledgers every tick in every arm and after every intervention; grit never digested or mineralised; odd splits; shedding; death; cull; fork equals parent every tick; forks diverge by salt; pinned hash.
- `docs/emergence/rounds/02/run.ts`, `analyze.ts`. The panel runs from a detached checkout of the frozen commit.

## What the reviews changed

Both reviews were read before any code was written.

- **The recipe rule (3 and 5)** replaces "a body takes grit when it is short and divides regardless". Opus: an unexpressed bone gene was free, so one genotype in two states was the expected end. Sol: with division on oil alone, nothing could show that lime limits anyone.
- **Types are fixed by gene alone**, not by peaks in a histogram (Sol: peaks and valleys were not countable; Opus: a gene clamped at zero makes peaks without selection).
- **`plenty` is replaced by `lime-27`**, the same rules with no shortage (Sol: `plenty` changed how bone is acquired as well as how much there is).
- **`clone-k` added**, and the state-not-type rule made a criterion (both).
- **`idle` also removes bone from a body's size** (Sol).
- **Mutual recovery rebuilt** (both, and the advisor): a feasible rarity (8 survivors), a matched sham, growth compared three ways, a generation floor, 60 days, a minimum number of tanks, a stated outcome when it cannot be tested, removed bodies not left as carcasses.
- **Seed-count criteria are counts**, not bootstraps (Opus).
- **Rule 6, handling time, is in the mechanism from the start** and is listed as authored (Opus asked that it not arrive unannounced as a fix).
- **Grit physics (rule 2)** is new. Founders float and lime is on the sand; the advisor asked how a floating body reaches it. I measured the vertical currents first.
- Not taken: Opus asked for the recovery test on `shuffle` too. Forks run with mutation off and inheritance intact, so a shuffled fork is a different experiment; `shuffle` is kept as the no-selection picture only. Sol asked for separate lime and food additions; the lime ladder and the share of bodies waiting for bone stand in for it this round.

## Notes from development, 13 December, before the freeze

Seeds 1 to 4 only. No diet score was looked at. The fork runner was smoke-tested once on seed 3 with a 50-day tank and 5-day forks, to see that it ran; nothing was changed in response to its numbers.

Changes to the plan:

- **Types by recipe, not by the bone gene.** A body with a small adult size and a bone gene of 1 has a recipe that rounds to no bone at all. In `idle` on seed 1 such bodies were 12 to 37% of the tank, by drift, and the first wording would have counted them as heavy. A type is now what the recipe calls for.
- **`shuffle` still selects.** On seed 1 the light type vanished under shuffled inheritance. Bodies that die do not pass genes on, however newborns are assigned. The plan's sentence about drift was wrong and is corrected.
- **The steering rule, stated exactly.** The smell a body follows is of loose food, leaf and grit. It does not include other bodies, and it includes scraps a few ticks too fresh to bite. This is Ballast's rule unchanged; rule 8 above says "such things" more loosely than the code.
- **The +0.5 in per-head growth** pulls a group of eight toward 1 more than a group of fifty. It counts slightly against the survivors in the comparison with the sham. Kept as written.

Changes to the world after Sol's code review ([prepanel-sol.md](prepanel-sol.md)), before any panel seed ran:

- **A fork moved the water on.** Making a fork recomputed the currents, which also relaxes the heat field one extra step. An unsalted fork then differed from its parent unless the heat happened to be at rest. Fixed, and the test now forks at four different moments.
- **A particle lifted off the sand kept its clock running** and could turn to sediment in mid-water. This came from Ballast. The clock now runs only while a particle lies on the sand. Every gate below was rerun after this change.
- **Diet eligibility counted units, not bites.** Now bites, as the plan says, and the bite counts are saved.
- The hash now also covers the arm, the plants' fixed fields and removal flags. The analysis prints one overall reading, counts how many `clone-k` tanks could be scored by state, and tabulates what every removal freed.

After Sol's second review ([prepanel-sol-2.md](prepanel-sol-2.md)), which found the world's faults fixed and one fault left in the analysis:

- **The overall reading** could come out positive while a failure condition was met, and ignored the `idle` and `lime-27` criteria. A failure condition is now stated first, and a positive reading needs every criterion.
- **The state comparison needs at least six `clone-k` tanks** in which bodies short of half their recipe took 200 bites. With fewer it is reported as not compared, and it neither clears nor condemns the result. (Before this, two scores of zero could have read as "one kind in two states".)

Gates, with the world as frozen:

- **k is 5**, the commonest heavy bone gene at day 200 in `lime-3` on all four seeds (22, 51, 54 and 54 bodies).
- **G1 met**: all eight arms alive at day 100 on seeds 1 to 4.
- **G2 not met on one seed, and kept as a finding.** Between days 150 and 200 in `lime-3`, bodies changed by 11%, 5%, 0% and 10%, adult size by 3%, 5%, 4% and 3%, and the mean bone gene by 10%, 0%, 3% and 3%. Seeds 1 and 4 lost their light type before day 50 and are slowly thinning heavy tanks whose adult size is still creeping up, as in round 1 but several times slower. I did not find a physical rule to stop it that was not a cap, so there is none. Such a tank has one type and is not forked. Where a tank is forked, the matched sham runs over the same 60 days and carries the same drift.
- **Two of the four `lime-3` development tanks held both types at day 200** (50 and 92 bodies; 59 and 81). The other two were heavy only.
- **G3 met**: 97 to 100% of lime was in bone by day 50 on all four seeds. Grit is lifted in bulk when the water turns over, not only at the ends of the tank.
- **G4 met**: 37 to 39% of lime in bone at day 200 in `lime-27` on all four seeds.
- **G5**: in the test file.
