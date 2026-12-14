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

It carries five inherited whole numbers from −8 to 8: one weight for each sense, and one (0 to 8) for roaming on a slowly turning heading. The swimming it wants is the weighted sum of the pulls. Its tail limits that to the stride Gape already gives a body of its size, and it pays Gape's price: oil burnt in proportion to the cube of thrust. A body whose weights are all near zero drifts, and pays only for being alive. Each weight moves one step with chance 1 in 16 at birth, like every inherited number.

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

Twelve unseen seeds each (401 to 412), to day 400 unless said. Every tank is copied at day 200 for the tests below and then runs on.

| Arm | What it is | What it is for |
|---|---|---|
| `veer` | The world above | The experiment |
| `plain` | One body sense: all other bodies, wider or not, weighted by oil. The `larger` weight is carried and read by nothing. | Is telling large from small needed? Does my sense decide the result? |
| `shadow` | Weights are inherited and mutate, and every body steers by the founder weights | What mutation and descent do to the weights with no selection on them, down real pedigrees, counted for each form apart. It is not a fair control for lasting: nothing in it ever swims toward a body. |
| `scramble` | `veer`, but a newborn takes its five weights from a body drawn from the whole tank, not from its parent, and then mutates | Steering that varies and is selected as a pool, but cannot differ by lineage, so the two forms cannot come to steer differently. The control for lasting. |
| `no-prey` | `veer`, but a body is never food. To day 200. | Lines with no history of being hunted, for the common garden |
| `gape` | Round 3's world, rule for rule (authored steering) | Reference on the same seeds, to day 400 |
| `remains` | `gape`, except that the part of a meal that passes through leaves as one particle, its width the cube root of its matter | The wildcard's test: does a food the residents size themselves become somebody's living? A second change to the model, kept apart from `veer` so neither confounds the other. |

`gape` in the new code must reproduce round 3's tank exactly, body for body, on a development seed. That is a test, not an assumption.

## Tests written into the plan

**1. Common garden for an evolved response** (skeptic, evolution, architecture). At day 200, in an exact copy of each `veer` tank with mutation off. Only the two weights on bodies (`smaller`, `larger`) are ever exchanged. A body keeps its own weights on food, up and roaming, its size, its oil and its place. That matters: lines from `no-prey` lived five times as crowded, and their other weights will differ for that reason alone.

- *Hunted garden.* Half of the small-mouthed bodies, chosen by a keyed draw, have their two body weights replaced by those of a small-mouthed body drawn from the same seed's `no-prey` tank. The other half are re-written with their own (a sham). Both halves are marked, and descendants are counted for 20 days.
- *Hunted garden, drifted donors.* The same, with donors from the same seed's `shadow` tank: weights nobody selected, in a tank that had hunters.
- *Unhunted garden.* The same mix made in a copy of the `no-prey` tank: half its bodies get the two body weights of small-mouthed bodies drawn from `veer`.
- *Hunters*, in a copy of its own. Half of the large-mouthed bodies get the two body weights of large-mouthed bodies from the same seed's `shadow` tank. If that tank has fewer than 5, founder weights, and the tank is flagged.

Every garden is scored the same way: the share of marked descendants at day 20 that carry weights raised in `veer`, less that share at the start (the split can be odd by one). If no marked body is left, the replicate is not scored. Three replicates of each with different luck. A tank's score is the median over its replicates.

**What this cannot separate.** Weights raised with hunters were also raised at a fifth of the density. The two gardens show whether those weights help where hunters are and not where they are not. They do not show that hunting, and not thin company, is what shaped them. Test 2 speaks to that from the other side.

**2. Removing the named mechanism.** At day 200, in copies with mutation off, for 10 days, each paired with an untouched copy that has the same luck:

- small-mouthed bodies do not sense larger bodies;
- large-mouthed bodies do not sense smaller bodies;
- large-mouthed bodies sense neither smaller bodies nor food, because the founders' pull toward food already carries a hunter into the plumes where prey feed, and may hide what the `smaller` weight does.

Only the named class is deafened. Counted from logged events over the time bodies of each class were alive: small bodies eaten per small body per day, and matter swallowed per large body per day. A copy in which the class is absent is not scored.

**2b. Does thrust point at anything?** Every 96 ticks over days 190 to 200, for each body: the part of its chosen thrust that points toward the nearest wider body, and toward the nearest narrower one, within sensing range. Averaged by class of mouth. In `shadow` no thrust depends on a body, so its number is what geometry alone gives.

**3. The long run and the still copy.** Every arm runs to day 400, with a count of each form saved every day, empty tanks included. Each `veer` tank is also copied at day 200 with mutation off and run to day 400. Mutation off freezes every inherited number, not only the weights.

**4. Who lives on remains.** A meal of a 20-unit body passes about 5 units, a particle 27 wide. By the fit rule that is too big for a founder's mouth, and within reach of both a large small-mouthed body and a grown hunter. So the test does not look in the gap between the forms. It records remains (any passed particle of more than one unit) as a food of their own and counts, by class of mouth, how much of each class's matter came from them, days 300 to 400. The number of forms and of bodies between them is reported beside `gape`.

## What will count

Types are Gape's: small-mouthed (feeding gape 32 or less) and large-mouthed (over 32). A tank is *testable* at day 200 if it holds 20 of each.

**The bar.** Where a claim is a count of tanks against a fair coin, the bar is the smallest count that a coin would reach with chance under 1 in 20, for the number of tanks that can be scored: 10 of 12 (1 in 52), 9 of 11, 9 of 10, 8 of 9, 7 of 8. Fewer than 8 tanks scored: no claim. Written below as "the bar".

**Why a direction and not a size.** A weight nobody selects still wanders: after some 160 generations at one step in 16, a tank's median can sit two or three steps from where it began, and as often it sits exactly where it began. So a tank's score on a weight is the share of the class holding it above 0 less the share holding it below 0, and a claim asks which way that score points, in how many tanks. Founders hold both body weights at 0 in a range of −8 to 8, so drift is as likely up as down. `shadow` checks that on real pedigrees, for each form apart, since the two forms pass through very different numbers of generations. A class of fewer than 10 bodies is not scored.

**Claim 1 is a low bar, and I say so now.** A wide mouth that eats what it touches gains by moving toward small bodies wherever there are any. That hunters come to seek is close to what the rules supply. The claims that could surprise are 2, 4 and 6.

| # | Claim | Asked for | What rules without selection would score |
|---|---|---|---|
| 1 | Hunters come to hunt | At day 200, the score of large-mouthed bodies on `smaller` is above 0 in the bar of `veer` tanks | A fair coin. `shadow` is scored the same way and must stay under its own bar. Also given: in how many seeds `veer`'s score is above `shadow`'s. |
| 2 | Prey come to flee | The score of small-mouthed bodies on `larger` is below 0 in the bar of `veer` tanks | A fair coin. `shadow` must stay under its bar. `no-prey` is reported: if it clears the bar too, avoiding larger bodies pays without hunters, and the claim is renamed "bodies avoid larger bodies". |
| 3 | The forms steer differently | Claims 1 and 2 both true in the same tank, in 7 of 12 | A quarter of tanks if the two are independent, which they nearly are, being counted on different lineages: 7 of 12 has chance 1 in 70. `shadow`, counted the same way, is the check on that: it must stay under 7. |
| 4 | Weights raised among hunters protect among hunters | Score above 0 in the hunted garden in the bar of testable tanks, **and** higher there than in the unhunted garden in the bar. The drifted-donor garden is reported beside it. | 0, by construction |
| 5 | Hunting weights pay | Score above 0 among large-mouthed bodies, in the bar | 0 |
| 6 | Sensing larger bodies is what protects prey | Small bodies eaten per head per day at least a quarter higher where larger bodies are not sensed than in the paired untouched copy, in the bar | Equal |
| 7 | Sensing smaller bodies is what feeds hunters | Matter swallowed per large body per day at least a quarter lower where smaller bodies are not sensed, in the bar. The copy with food also unsensed is reported beside it. | Equal |
| 8 | It lasts, and steering that runs in a line is why | 10 of each form on every day 300 to 400, mutation on, in 10 of 12 `veer` tanks, and no `veer` tank empty. **Credited to steering inherited down a line only if `scramble` does so in 5 fewer tanks or more.** | `scramble` is the comparison. `shadow` and `gape` are reported beside it with the seeds on which each pair disagrees, and credit nothing: each differs from `veer` in more than one way. Five tanks of twelve is the least difference twelve seeds can show. |
| 9 | Is a sense of size needed? | Read, not claimed. If `plain` meets its own version of claim 3 (hunters' score on bodies above 0, prey's below 0, in one tank, 7 of 12), a sense of size is not needed. If it does not, "not shown without one". | Twelve seeds cannot show that it is needed. |
| 10 | Remains become somebody's living | In 8 of 12 `remains` tanks, over days 300 to 400, some class of mouth (feeding gape 32 or less, 33 to 40, over 40) averaging at least 10 bodies took at least half of the matter it swallowed from remains, and at least twice the share remains make of everything swallowed in that tank. A class that swallowed nothing is not scored. | A mouth taking what it meets takes remains at the tank's share: that is the second half of the bar. It is a rough null, since what a mouth meets depends on where it lives and what fits it. |

**Failure conditions, decided first.** Any of these is printed before any other sentence: fewer than 8 of 12 `veer` tanks testable at day 200; the large-mouthed form never arising in `veer` (then the authored pursuit was doing the work in Gape, and that is the round's finding); `shadow` reaching the bar on claim 1, 2 or 3 (then drift on these pedigrees is not a fair coin, and no claim about weights stands). `shadow` staying under its bar is weak comfort and is not read as more; more `veer` tanks empty at day 400 than `gape` tanks.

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
3. **Tuning is done on `shadow` only**, where no weight is under selection and claims 1 to 3 cannot be seen. Two things may be changed there, the founder weights and the scale from pull to thrust, and for one reason only: founders do not survive 50 days on development seeds 1 to 4. Whether the large-mouthed form arises is watched in every arm and never tuned for. If it arises in one arm and not another, that is reported, not repaired.
4. The transplant leaves every body's position, oil and other numbers unchanged, and a transplant of a body's own weights leaves the hash unchanged.
5. A full rehearsal of the panel and analysis on development seeds, at reduced size.
6. Sol reviews the code until no blocker is left, three passes at most. Then the commit is frozen and the panel runs from a clean checkout of it.

## Limits set now

- One panel. One round of three reviews after it, one pass of fixes, one recount.
- Post hoc looks are limited to what tests 1 to 4 already hold, plus any check a reviewer asks for that needs no new arm.
- If the budget is short, `remains` goes first, then `plain`.
- Ten claims are counted and no correction is made for their number. The reader should expect one in twenty to pass by luck; a result that rests on one claim alone is called that.

## Prediction, written now

Hunters will come to seek (claim 1, likely). Prey will come to flee only weakly, because the bodies that flee also leave the food (claim 2, even odds). The common garden will show an advantage smaller than I would like (claim 4, less than even). Tanks will still empty now and then (claim 8, less than even). `remains` will feed the larger of the small-mouthed bodies in some tanks and make nobody's living in most (claim 10, one in three).

## What the plan reviews changed

Two reviews of this plan, made alone: [Opus](plan-opus.md), [Sol](plan-sol.md).

- **`shadow` was doing two jobs and was fair for one** (Opus). In `shadow` nothing ever swims toward a body, so "lasts longer than `shadow`" would credit pursuit, not inheritance. Added `scramble`, and claim 8 is credited against it.
- **Tuning for the large form in a world with no pursuit could bend the settings** (Opus). Tuning is now for founder survival only.
- **A median of exactly 0 scores nothing** (Opus). Each tank is scored by the share above 0 less the share below.
- **Claim 1 is mostly supplied** (Opus). Said in the plan, before the run.
- **The food pull may hide what the `smaller` weight does** (Opus). A third deafened copy.
- **"Facing the way it moves" makes every body look purposeful** (Opus, Sol). Test 2b measures where thrust points, against `shadow`.
- **Drifted donors as well as unhunted ones** (Opus). A second hunted garden.
- **Fork at day 200 and run on; deafen only the class in question; pair each copy with one of the same luck; score gardens by one rule; nine of twelve is not under one in twenty** (Sol). All taken.
- **Twelve seeds cannot show a sense of size is needed** (Sol). Claim 9 is now a reading.
- **Not taken:** an equivalence margin for "no benefit without hunters" (claim 4 asks for a difference between gardens, not for no benefit); a null for claim 10 by what each mouth could have met (too much machinery for a side arm; the limit is stated).

## What the code reviews changed, before the freeze

[Sol's first pass](prefreeze-sol-1.md) on the model, the runner and the analysis found five blockers. All were fixed before any panel seed was run.

- **A rehearsal or a part of a panel could print verdicts that looked real.** A rehearsal is now asked for by name (`--rehearsal`) and marked on every line it writes. The analysis refuses a file that is not the whole panel: seeds 401 to 412, every arm once at its full length, every test line once, no failed job. Only `remains`, then `plain`, may be named as dropped.
- **The window "days 300 to 400" began on day 301.** Both windows now include their first day: 150 to 200 and 300 to 400.
- **Tanks short of 20 of each form lost their still copy and their deafened copies.** Both are now made for every tank that holds a body at day 200, and the still copy is compared with all twelve originals. Only the gardens need 20 of each form.
- **`shadow` reaching its bar was printed as a failure but left the verdicts standing.** It now voids them. The plan's sentence is "no claim about weights stands", and I read it at its widest: claims 1 to 5 and the reading in claim 9 are printed as void. Claims 6, 7, 8 and 10 do not rest on drift being a fair coin and stand. Where `shadow` can be scored in fewer than 8 tanks, the check is missing and the verdict says so. Claim 2 is printed under its other name if `no-prey` clears its own bar. Claim 4 gets one verdict, which needs both of its counts.
- **A body could swim a little harder than its stride allows** (17, −2, 11 against a stride of 20). The wanted thrust is now compared by its square, scaled by a length rounded up, and each part rounded toward zero; a test checks it in every arm. Round 3's rule, in `gape` and `remains`, is untouched and still matches round 3 body for body.

Smaller points, also taken:

- **Rates in the deafened copies** are over body-days counted on every tick. **Zeros:** a replicate where nothing happened in either copy is not scored; one where something happened only in the deafened copy counts as higher by any factor; a replicate where the class is absent from either copy is not scored.
- **Garden donors:** any donor will do for prey. The fallback to the founder's weights is for hunters only, where `shadow` holds fewer than five.
- **`scramble`** draws a newborn's weights from bodies alive at that moment. **`remains`:** a rule-steered body smells only the particles its mouth fits.
- **Where thrust points** (test 2b) is the mean, over bodies sampled, of the cosine between the thrust a body chose and the direction of its nearest wider or narrower neighbour, over days 190 to 200. No minimum sample.
- Squares are written as products, since a power may differ in its last digit between browsers.

[Sol's second pass](prefreeze-sol-2.md) found no fault left in the model and three blockers in the analysis.

- **The whole-panel check trusted the runner's own summary line.** It now works out what each seed owes from the day-200 censuses inside the runs, and every line in the file must be one that is owed, once, at its full length and from the right parent tank. A fourth replicate, a one-day copy or a living tank with no tests is refused.
- **Words that outlived the veto.** A sentence about `no-prey` read a meaning into claim 2 even when the veto had voided it, and claims 1 and 2 could print "met" where `shadow` could not be scored in 8 tanks. Now: under the veto no reading is printed; where `shadow` cannot be scored the claim is "unresolved"; and claim 2 takes its other name only where `veer` and `no-prey` both clear their bars.
- **Claims 3 and 9 had gained a rule the plan never set** (at least 8 tanks scored). Seven tanks meet them, as written.

Smaller points, taken: a short rehearsal's two windows no longer overlap; exposure in the deafened copies is written as whole body-ticks, so a ratio of exactly 1.25 or 0.75 falls on the right side; the unhunted garden runs wherever the `no-prey` tank holds two small-mouthed bodies or more; a batch with a failed job is written to its own file.

[Sol's third pass](prefreeze-sol-3.md), the last the plan allows, again found no fault in the model, the windows, the deafened copies or the thrust limit. It found two more ways a damaged file could be scored, and both are closed: a seed written as text passed the check by name and then dropped out of the count; and a line could be present without what it owes. Every number is now checked to be a number; the bodies listed on a day must be the bodies counted on it; a garden must hold all five of its counts and start from its tank's bodies split in two; and every copy must name the hash its parent tank had at day 200, which each run now writes down.

Also taken from it: garden scores are compared as exact fractions, so a tie cannot count as a win; where a verdict is void or unresolved only counts are printed beside it; a filtered batch will not overwrite a file that exists.

**These last fixes were not reviewed again before the freeze**: three passes is the limit set above. They touch the check on the file, the wording of verdicts, one hash written by the runner, and the arithmetic of the garden scores that decide claims 4 and 5, which is now done in exact fractions. To check that last change, the rehearsal was run before and after it: every tank's hash and every number in the tables had to come out the same. The review of the code after the panel covers all of it.

## Seen while building, before the panel

- `gape` in the new code matched round 3's tank body for body over 6,000 ticks on seed 1.
- To time the code I ran every arm for 20 days on seed 2 and printed each tank's median weights. Nothing was changed afterwards: founders survive as first written (food 6, roam 4; scales 128 and 2,048), and the large-mouthed form arose in every arm where bodies are food, `shadow` included.
- **The rehearsal** (gate 5): seeds 1 to 4, 100 days, copies at day 50, on the code as fixed after Sol's first pass. All 20 jobs ran, and the analysis and its nine regression cases ran on the output. What it showed is written here so that nobody can say later that I had not seen it. None of it changed a setting; tuning was not needed, since founders survived as first written.
  - Small-mouthed bodies evolve a downward pull (mean `up` near −4) in `veer`, `plain` and `no-prey` alike. So diving is foraging and not escape: it happens with no hunters.
  - At day 50 the large-mouthed class holds its weight on smaller bodies **below** 0 in 3 of 4 `veer` tanks and in all 4 `plain` and `scramble` tanks. If the panel agrees, claim 1 fails outright: hunters do not come to seek, though they take three quarters of their matter from bodies.
  - Small-mouthed bodies hold the weight on larger bodies below 0 in 4 of 4 `veer` tanks, and in 3 of 4 `no-prey` tanks, so claim 2 may be met and renamed.
  - Where thrust points (test 2b) is within 0.05 of zero for every class in every arm that steers by weights. Round 3's rule gives 0.05 to 0.06 toward narrower bodies.
  - The mouth over 40 arose in `gape` and `remains` by day 100 and in no arm that steers by weights.
  - `shadow` stays in the top layer; `veer` and `plain` fill the water.
- **Gate 2** ([checks/gates.ts](checks/gates.ts)): on seed 3, every arm ran 19,200 ticks with both ledgers exact on every tick, an unsalted fork at day 10 that reached the same hash, and a replay that reached the same hash.
- The first-look frames in `evidence/r04-veer/look-*.jpg` were taken before the thrust limit was fixed. The panel's frames are taken from the frozen code.
