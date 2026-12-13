# Round 2 · Lime · plan

[Journal](../../JOURNAL.md) · [Roadmap](../../ROADMAP.md) · [Round 1 results](../01/RESULTS.md) · Council: [evolution](council-evolution.md) · [physics](council-physics.md) · [ecology](council-ecology.md) · [development](council-development.md) · [architecture](council-architecture.md) · [visual](council-visual.md) · [skeptic](council-skeptic.md) · [wildcard](council-wildcard.md) · [sources](council-librarian.md)

Written before any round 2 code. Seeds 1 to 4 are for development. The panel uses seeds 201 to 212, which nothing has run.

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

If bone needs an element that is scarce and separate, bony bodies are limited by lime and boneless bodies by fresh matter. Each is then held back by something the other does not need, and both should persist and recover when made rare.

The evolution seat's caveat is taken seriously: in a mixed tank with one supply ratio, theory favours a single recipe that matches the supply. This design relies on lime lying on the sand and bloom rising in the light, with bone's own weight tying the recipe to a place.

## Mechanism

Ballast, with these changes and no others intended:

1. **Lime is a second element**, conserved separately. It exists as grit (grains on or sinking to the sand) and as bone inside bodies. It never burns and never becomes sediment.
2. **Bone is made only from lime.** A burnt unit of oil is always shed as spent matter. A body keeps bone up to its inherited share of its oil, as before.
3. **A body treats grit as something to bite only while it holds less bone than its inherited share allows.** A body with no bone gene ignores grit.
4. **Death returns bone to the sand as grit** where the body died. Division halves bone between parent and child, as before.
5. **Bone above a body's share is shed as grit where the body is**, one unit a tick. This happens when a body burns oil down, and when a newborn's genes allow less bone than it was handed (the `shuffle` arm).
6. Everything else is Ballast: one steering rule, bone sinks, a leaf needs two units of bone, a body needs more bone and twice the mass to bite another.

Founders are identical and boneless, with a bone gene of zero. All lime starts as grit scattered on the sand.

**What an author chooses, and whether it decides the outcome.** The total lime. It does decide the outcome, and that is the prediction: with no lime the tank is boneless, with unlimited lime it is round 1, and two types can only exist in between. So lime is varied as a dose over a ninefold range and the claim is about the shape of the response, not about one level. Also still authored: the appetite in rule 3, the two bite thresholds and bone's weight.

**A known way this could supply the answer.** If lime is scarce, some bodies will hold bone and others will not, whatever their genes: haves and have-nots by luck. That is a difference in state, not two ways of living. Bone is also handed down at division, so "bony families" can exist with identical genes. The measures below separate inherited genes from inherited matter.

## Development gates, before freezing

Development may change rules for viability and coherence, never by looking at a differentiation score. At most four iterations; if the gates are not met by then, the representation changes and the round says so.

- **G1 Viable.** Bodies persist to day 100 in every arm on seeds 1 to 4.
- **G2 At rest.** Round 1's adult size never stopped rising, which makes any invasion test unreadable. On development seeds the mean adult size must change by less than 5% between day 150 and day 200. The first thing to try is physical: a mouthful takes time in proportion to its size, which removes the unbounded advantage a large grazer had. If that fails, adult size is bounded and the bound is reported.
- **G3 Bone is reachable.** Founders float and all lime starts on the sand. In `lime-3` on seeds 1 to 4, at least a quarter of the lime must be held in bone by day 50. If it is not, the allowed fixes are, in this order: a share of the lime starts as grains drifting down through the water; a body that wants bone steers toward grit by the same scent rule it uses for food. Not allowed: giving founders bone, or a bone gene above zero.
- **G4 The instrument works.** A fork with no change reproduces its parent tick for tick; two forks with different stream salts diverge; the hash covers every field that affects the next tick.

## Arms

Twelve seeds, 200 tank days.

| Arm | Change | Question |
|---|---|---|
| `lime-1`, `lime-3`, `lime-9` | Lime at 96, 288 and 864 units | The dose response |
| `plenty` | Bone is made from burnt oil, as in round 1. Lime is not needed. | The pooled control: one currency |
| `idle` | Lime at 288. Bone weighs nothing and opens nothing: any mouth may bite a leaf, none may bite a body. | The neutral trade-off: does scarcity alone make types? |
| `clone` | Lime at 288, mutation off | What identical bodies do |
| `shuffle` | Lime at 288, a newborn takes a random living body's genes | Genes against inherited matter |

864 is about the bone a round 1 tank held when bone was free.

## Measures

From the last 28 days, and from forks taken at day 200.

- **Two gene types present**: the bone gene among the living has two peaks, each at least 10% of bodies, with a valley below half the smaller peak. Read at days 150, 175 and 200; "persistent" means all three.
- **Diet by gene type** (the round 1 score, food type only, against the unit-shuffled baseline) and **distinct diets** (each type has a food of its own).
- **Mutual recovery, the main test.** For every tank with two persistent gene types, fork at day 200 with mutation off. In one fork cull the light type to 5% of bodies; in another cull the heavy type to 5%. In each, also mark a random group of the common type of the same size as the survivors. Run 40 days. A type recovers if the survivors' descendants grow by more than the marked group's. Three replicate forks per direction with different stream salts.
  - Culled bodies are removed from the water whole: their oil goes to the sediment store and their bone is scattered as grit across the whole sand by the fork's own stream, not left where they were. Otherwise heavy survivors would recover on the carcasses of their own kind.
  - A **sham fork** per tank culls the same number of bodies at random across both types, as the yardstick for what a cull of that size does by itself.
  - Growth is counted from day 10 of the fork to day 40, after the pulse from the cull has passed.
  - A type is defined by gene alone. Whether it should also need held bone is a question put to the plan reviewers.
- **Lime ledger**: share of lime held in bone, and its turnover.
- **What is limiting**: for each division, which a body lacked longer on the way, oil or bone.
- **Haves and have-nots**: among bodies with the same bone gene, the share holding less than half the bone their gene allows.
- **At rest**: change in mean adult size and bone gene between day 150 and day 200.
- **The view**: paired frames at days 1, 50, 100, 200 at the same tick, with and without the inheritance overlay, for `lime-3`, `plenty` and `clone`.

## What will count

Whole-seed bootstrap over the 12 seeds, 10,000 draws, percentile 95% interval. No criterion compares two single events.

- **Two types persist**: two persistent gene types in at least 8 of 12 seeds in at least one lime arm, and in at most 2 of 12 in `plenty`.
- **Mutual recovery**: among tanks tested, both directions recover in at least two of three replicates, in at least two thirds of tanks. A direction counts only if the culled type had at least five survivors. At least six tanks must be tested across the lime arms; with fewer the criterion is not met.
- **Only in between**: two persistent types in fewer seeds of `lime-9` than of the better of `lime-1` and `lime-3`, by at least four, and `lime-9` within two seeds of `plenty`. A rising share of bony bodies with more lime is reported but does not count: conservation alone would produce it.
- **Not just scarcity**: fewer seeds with two persistent types in `idle` than in `lime-3`, by at least four.
- **Inherited by genes**: diet by gene type in `lime-3` exceeds `shuffle`, interval above zero.
- **Failure**, any of: two persistent types in fewer than 4 of 12 seeds in every lime arm; mutual recovery in fewer than a third of tested tanks; `plenty` shows two persistent types as often as the lime arms; extinction in more than 3 seeds of any lime arm.

If two types persist but do not recover from rarity, the result is "slow replacement again" and is reported as a failure of coexistence. If types are haves and have-nots with the same genes, it is reported as a difference in state.

**Prediction, before the panel.** Bone will be rediscovered within days. At 96 and 288 units most lime will be locked in bone, a boneless floating type will persist beside a bony sand type, and the bony share will rise with lime. I expect the gene types to be less clean than the body types: many bodies carrying a bone gene and no bone. I give mutual recovery about even odds. `plenty` will repeat round 1.

## Build

- `apps/lab/src/emergence/r02/model.ts`: all state in one object, so a tank can be copied. `fork(salt)`, `cull`, `mark`. A hash over the full state.
- `apps/lab/lime/`: the page, on the shared kit. Grit drawn on the sand; bone drawn as before.
- `apps/lab/test/emergence-r02.test.ts`: both ledgers every tick in every arm; fork equals parent; forks diverge by salt; cull and mark conserve; pinned hash.
- `docs/emergence/rounds/02/run.ts`, `analyze.ts`. The panel runs from a detached checkout of the frozen commit.
