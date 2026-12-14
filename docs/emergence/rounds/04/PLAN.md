# Round 4 · Veer · plan

Written before any code for this round. [What the tank looks like now](observe.md) · [The council's brief](brief.md) · Council: [evolution](council-evolution.md) · [physics](council-physics.md) · [ecology](council-ecology.md) · [development](council-development.md) · [architecture](council-architecture.md) · [visual](council-visual.md) · [skeptic](council-skeptic.md) · [wildcard](council-wildcard.md) · [librarian](council-librarian.md)

**In one sentence:** take the steering rule away from the author and hand each body five inherited numbers that say how hard it swims toward or away from what it senses, then see whether hunters come to hunt and prey to flee without a rule that says so.

## What the council said

Nine seats answered without seeing each other. The brief named no candidate, but it was not blind: it said plainly that one steering rule moves every body, the attached results call height and steering "the next" thing an author still writes, and the seats were kept from earlier opinions only by being asked. So agreement among them is weaker evidence than it looks.

- **Four seats proposed inherited steering**, each in a different form: weights on the smell of particles, of narrower bodies, of wider bodies and on which way is up (evolution); two weights, on particles and on body matter with no sense of size (architecture, skeptic); one weight on water stirred by swimming (ecology).
- **Two seats proposed a way to hold on to the scenery**: a feeding fan that grips a stem (physics), a tether grown out of meals that pins to a solid (development). Both drop Gape's lower bound on what a mouth holds.
- **The wildcard challenged the count.** Gape has two foods, particles of one size and bodies, so two forms may be the ceiling and not a failure. Its proposal: the part of a meal that passes through leaves as one particle whose width follows from its size, so residents make food sizes no author chose.
- **The visual seat** asked that every drawn feature be a smooth function of one stored quantity, with no thresholds, and checked on a tank where nothing varies.
- **The skeptic** named the three ways this round fools us: an authored placement read as a tactic, removal by predators read as an evolved response, and activity read as progress. Its controls are in this plan.
- **The librarian**: predator and prey persist where space lets prey be somewhere else (Huffaker 1958) and where each form is limited by its own crowding (Loeuille and Loreau 2005). A shadow run with selection off is the established null (Bedau and others 1998).

## Candidates

Five came from this council. Two were carried from earlier rounds and are set beside them here, stated without their sponsors and with what each supplies.

| | Candidate | What it supplies | Why now, or why not |
|---|---|---|---|
| A | **Inherited steering.** Each body carries weights on what it senses. | The list of senses, and whether a body can tell larger from smaller. | **Chosen.** Four seats proposed it. It removes the rule that round 3's picture was mostly made of. |
| B | **Remains.** What passes through a mouth leaves as one particle sized by its matter. | The share that passes through, which Gape already has. | **Taken as a side arm**, on Gape's own rules. It adds no constant and tests a claim no other candidate tests: that two foods cap the tank at two forms. |
| C | **Holding on**: a fan that grips, or a tether that pins. | Grip, drag and pinning geometry, six or more constants. | Not this round. A body must first be able to choose where it goes. Kept for round 5, where bodies take up room. |
| D | **Wake.** Bodies sense water stirred by swimmers. | Decay and spread of the stir, and that large bodies are louder. | Folded into A as a question, not built: A's `plain` arm asks whether a sense that cannot tell large from small is enough. |
| E | **Bodies grown from tiles**, whole-body swallowing suspended (carried). | Budding and breakage rules, a lattice. | Not this round. The largest build on the list, and it gives form before any form has a behaviour to serve. Its sponsor's exit condition is kept below. |
| F | **A lock-and-key bite**: who may eat whom depends on matching inherited strings (carried). | The matching rule, which makes rarity pay by design. | Not this round. Its main result would be half supplied. Its premise, that an ordered trait cannot give lasting kinds, stays open and is scored again below. |
| G | **Anatomy as a gauge** (visual seat). | The mappings from quantity to drawn feature. | **Adopted for the picture**, whatever the world. |

**Minority views kept.** C and E say the next step is a body with parts or a hold on the world. E's sponsor would retire the present bodies if two inherited shapes last to day 400 with mutation off in 8 of 12 seeds and reshaping one cuts a neighbour's food and offspring by a quarter. F says no ordered trait can give lasting kinds. If Veer's tanks empty as Gape's did, C, E and F each gain.

## Hypothesis

In Gape nothing chooses where it goes: one rule of mine steers every body, and it is the same rule for the eater and the eaten. If steering is inherited, and swimming costs oil, then (1) lineages of large-mouthed bodies will come to swim toward smaller bodies, (2) lineages of small bodies will come to swim away from larger ones, and (3) fewer tanks will end with the hunters eating the last of the prey. Each of the three can fail separately.

## The world

Gape, frozen at `db75770f`, with one rule replaced. Mouths, widths, the slip ratio of 2, the one particle size, swallowing whole, division, death, plants and water are unchanged.

**Removed.** The steering rule: "toward the nearest thing it can swallow within one cell, else up the smell of particles if it can take one, else wander".

**In its place.** Every tick a body senses four things within one water cell of itself:

- **Food**: every loose particle, as a pull toward it that weakens with distance. Whether the particle fits the mouth plays no part.
- **Smaller**: every body narrower than itself, as a pull weighted by that body's oil.
- **Larger**: every body wider than itself, the same.
- **Up**: which way is up.

It carries five inherited whole numbers from −8 to 8: one weight for each sense, and one (0 to 8) for roaming on a slowly turning heading. The swimming it wants is the weighted sum of the pulls. Its tail limits that to the stride Gape already gives a body of its size, and it pays Gape's price: oil burnt in proportion to the cube of thrust. A weight near zero is a body that drifts and pays nothing. Each weight moves one step with chance 1 in 16 at birth, like every inherited number.

**Eating is contact.** A body swallows the nearest thing that fits its mouth and lies within reach, as in Gape. It no longer closes on that thing by rule. Whether it approaches is the weights' business.

**Founders** are Gape's founders with weights that make them follow food and roam, and take no notice of bodies or of up: food 6, smaller 0, larger 0, up 0, roam 4. The founder weights may be changed on development seeds so that founders survive. They are fixed before the panel.

**What an author still chooses, and whether it decides the outcome.**

| Choice | Decides the outcome? |
|---|---|
| The list of senses | Yes. A body cannot respond to what it cannot sense. |
| That a body can tell wider from narrower | Possibly. The `plain` arm removes it. |
| Sensing range, one cell | Not tested. |
| How pull falls with distance, and the scale from pull to thrust | Not tested. Fixed on development seeds, then frozen. |
| The cost of thrust | Gape's. Possibly decisive: free swimming would make every response maximal. Not varied this round. |
| Founder weights | The starting point only, if the result is the same weights changing. |
| Everything Gape chose | As round 3 found: the line between forms is mine. |

**What a rule now states, so it cannot be a finding:** a wide mouth swallows a small body it touches. **What no rule states:** that any lineage swims toward or away from anything but food, that the two forms come to differ in how they steer, or where either sits in the water.

## Arms

Twelve unseen seeds each (401 to 412), to day 400 unless said.

| Arm | What it is | What it is for |
|---|---|---|
| `veer` | The world above | The experiment |
| `plain` | One body sense: all other bodies, wider or not, weighted by oil. The `larger` weight is carried and read by nothing. | Is telling large from small needed? Does my sense decide the result? |
| `shadow` | Weights are inherited and mutate, and every body steers by the founder weights | What mutation and descent do to the weights with no selection on them, down real pedigrees. Also the control for lasting: `shadow` has contact eating and no authored pursuit, as `veer` has, and lacks only inherited steering. |
| `no-prey` | `veer`, but a body is never food. To day 200. | Lines with no history of being hunted, for the common garden |
| `gape` | Round 3's world, rule for rule (authored steering) | Reference on the same seeds, to day 400 |
| `remains` | `gape`, except that the part of a meal that passes through leaves as one particle, its width the cube root of its matter | The wildcard's test: does a food the residents size themselves become somebody's living? A second change to the model, kept apart from `veer` so neither confounds the other. |

`gape` in the new code must reproduce round 3's tank exactly, body for body, on a development seed. That is a test, not an assumption.

## Tests written into the plan

**1. Common garden for an evolved response** (skeptic, evolution, architecture). At day 200, in an exact copy of each `veer` tank with mutation off. Only the two weights on bodies (`smaller`, `larger`) are ever exchanged. A body keeps its own weights on food, up and roaming, its size, its oil and its place. That matters: lines from `no-prey` lived five times as crowded, and their other weights will differ for that reason alone.

- *Hunted garden.* Half of the small-mouthed bodies, chosen by a keyed draw, have their two body weights replaced by those of a small-mouthed body drawn from the same seed's `no-prey` tank. The other half are re-written with their own (a sham). Both halves are marked, and descendants are counted for 20 days.
- *Unhunted garden.* The same mix made in a copy of the `no-prey` tank: half its bodies get the two body weights of small-mouthed bodies drawn from `veer`.
- *Hunters.* Half of the large-mouthed bodies in the `veer` copy get the two body weights of large-mouthed bodies from the same seed's `shadow` tank, which drifted unselected. If that tank has fewer than 5, founder weights.

Three replicates of each with different luck. A tank's score is the median over replicates of the home half's share of descendants at day 20.

**What this cannot separate.** Weights raised with hunters were also raised at a fifth of the density. The two gardens show whether those weights help where hunters are and not where they are not. They do not show that hunting, and not thin company, is what shaped them. Test 2 speaks to that from the other side.

**2. Removing the named mechanism.** At day 200, in copies with mutation off, for 10 days: one copy where no body senses larger bodies, one where none senses smaller bodies, one untouched. Counted: small bodies eaten per small body per day, and matter swallowed per large body per day.

**3. The long run and the still copy.** Every arm runs to day 400. Each `veer` tank is also copied at day 200 with mutation off and run to day 400.

**4. Who lives on remains.** A meal of a 20-unit body passes about 5 units, a particle 27 wide. By the fit rule that is too big for a founder's mouth, and within reach of both a large small-mouthed body and a grown hunter. So the test does not look in the gap between the forms. It records remains (any passed particle of more than one unit) as a food of their own and counts, by class of mouth, how much of each class's matter came from them, days 300 to 400. The number of forms and of bodies between them is reported beside `gape`.

## What will count

Types are Gape's: small-mouthed (feeding gape 32 or less) and large-mouthed (over 32). A tank is *testable* at day 200 if it holds 20 of each.

**The bar.** Where a claim is a count of tanks against a fair coin, the bar is the smallest count that a coin would reach with chance under 1 in 20, for the number of tanks that can be scored: 10 of 12 (1 in 52), 9 of 11, 9 of 10, 8 of 9, 7 of 8. Fewer than 8 tanks scored: no claim. Written below as "the bar".

**Why a sign and not a size.** A weight nobody selects still wanders: after some 160 generations at one step in 16, a tank's median can sit two or three steps from where it began. So no claim asks how far a weight moved. Each asks which way, in how many tanks. Founders hold both body weights at 0 in a range of −8 to 8, so drift is as likely up as down, and `shadow` checks that on real pedigrees.

| # | Claim | Asked for | What rules without selection would score |
|---|---|---|---|
| 1 | Hunters come to hunt | At day 200, the median `smaller` weight of large-mouthed bodies is above 0 in the bar of `veer` tanks | Up or down alike: about half the tanks or fewer, since a median of exactly 0 does not count. `shadow` is counted the same way and must stay under its own bar. A `shadow` tank with fewer than 10 large-mouthed bodies is not scored. |
| 2 | Prey come to flee | The median `larger` weight of small-mouthed bodies is below 0 in the bar of `veer` tanks | About half or fewer. `shadow` and `no-prey` counted the same way; `shadow` must stay under its bar. `no-prey` is reported: if it clears the bar too, avoiding larger bodies pays without hunters, and the claim is renamed "bodies avoid larger bodies". |
| 3 | The forms steer differently | Claims 1 and 2 both true in the same tank, in 7 of 12 | A quarter of tanks: 7 of 12 has chance 1 in 70. `shadow`: under 7. |
| 4 | Weights raised among hunters protect among hunters | Home half's share above one half in the hunted garden in the bar of testable tanks, **and** higher in the hunted garden than in the unhunted one in the bar | One half, by construction |
| 5 | Hunting weights pay | Home half's share above one half among large-mouthed bodies, in the bar | One half |
| 6 | Sensing larger bodies is what protects prey | Small bodies eaten per head per day at least a quarter higher where larger bodies are not sensed than in the untouched copy, in 9 of 12 | Equal |
| 7 | Sensing smaller bodies is what feeds hunters | Matter swallowed per large body per day at least a quarter lower where smaller bodies are not sensed, in 9 of 12 | Equal |
| 8 | It lasts, and inherited steering is why | 10 of each form on every census day 300 to 400, mutation on, in 10 of 12 `veer` tanks, and no `veer` tank empty. **Credited to inherited steering only if `shadow` does so in 5 fewer tanks or more.** | `shadow` is the comparison: it differs from `veer` only in whether the weights are used. `gape` is reported beside both and credits nothing, because it differs twice (authored pursuit, and no inherited weights). |
| 9 | A sense of size is needed | Claim 3 met in `veer`, and `plain` under the bar on its own version (hunters' weight on bodies above 0, prey's below 0, both in one tank, 7 of 12) | If `plain` meets it, the size sense is not needed, and I say so |
| 10 | Remains become somebody's living | In 8 of 12 `remains` tanks, over days 300 to 400, some class of at least 10 bodies (small, middle or large mouth) took at least half its matter from remains, and at least twice the share remains make of everything swallowed in that tank | A mouth taking what it meets takes remains at the tank's share: that is the second half of the bar. Remains are recorded as a food of their own. |

**Failure conditions, decided first.** Any of these is printed before any other sentence: fewer than 8 of 12 `veer` tanks testable at day 200; the large-mouthed form never arising in `veer` (then the authored pursuit was doing the work in Gape, and that is the round's finding); `shadow` reaching the bar on claim 1, 2 or 3 (then drift on these pedigrees is not a fair coin, and no claim about weights stands); more `veer` tanks empty at day 400 than `gape` tanks.

**The still copy** (test 3) has no criterion of its own. Its written reading: if mutation-off copies keep both forms in 10 of 12 and mutation-on originals do not, the forms are stable and evolution is what undoes them; the reverse, or neither, reads "cannot say".

**On the premise carried from round 3** (an ordered trait cannot give lasting kinds). It is scored by claim 8 alone. Met: the premise is wrong for this world. Not met: it stands, and candidate F moves up.

## What a viewer should be able to see

- A chase or a flight, if either evolves: bodies are drawn facing the way they are moving.
- Lineages: body hue comes from the inherited `mark`, which nothing reads, so relatives look alike and a takeover shows as a change of colour.
- Hunger: a body low on oil for its adult size is drawn hollow.
- Work: a body that has swum hard for long is drawn slimmer than one that drifts.

Each mapping is smooth, with no threshold. **Check:** the same drawing on a `shadow` tank and on `gape`. If kinds appear there that the numbers do not hold, the drawing is making them. After the panel, every cue a viewer uses to tell kinds apart is listed as inherited, a state, or a rule of mine. Control frames come from a tank chosen as typical by a stated measure, not by seed.

## Gates before the panel

1. `gape` in the new code equals round 3's world body for body over 2,000 ticks on a development seed.
2. Matter and energy ledgers exact on every tick of a 20-day run in every arm. Replay and unsalted fork reproduce the hash.
3. **Tuning is done on `shadow` only**, where no weight is under selection and claims 1 to 3 cannot be seen. Two things may be changed there, the founder weights and the scale from pull to thrust, and only for two reasons: founders do not survive 50 days, or the large-mouthed form does not arise by day 100 on development seeds 1 to 4. Once `shadow` passes, `veer` is run on the same seeds and nothing in the world is changed for anything seen in it. If the large form arises in `shadow` and not in `veer`, that is reported, not repaired.
4. The transplant leaves every body's position, oil and other numbers unchanged, and a transplant of a body's own weights leaves the hash unchanged.
5. A full rehearsal of the panel and analysis on development seeds, at reduced size.
6. Sol reviews the code until no blocker is left, three passes at most. Then the commit is frozen and the panel runs from a clean checkout of it.

## Limits set now

- One panel. One round of three reviews after it, one pass of fixes, one recount.
- Post hoc looks are limited to what tests 1 to 4 already hold, plus any check a reviewer asks for that needs no new arm.
- If the budget is short, `remains` goes first, then `plain`.

## Prediction, written now

Hunters will come to seek (claim 1, likely). Prey will come to flee only weakly, because the bodies that flee also leave the food (claim 2, even odds). The common garden will show an advantage smaller than I would like (claim 4, less than even). Tanks will still empty now and then (claim 8, less than even). `remains` will feed the larger of the small-mouthed bodies in some tanks and make nobody's living in most (claim 10, one in three).
