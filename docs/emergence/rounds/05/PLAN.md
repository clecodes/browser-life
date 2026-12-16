# Round 5 · Cling · plan

Written before any code for this round. [What the tank looks like now](observe.md) · [The council's brief](brief.md) · Council: [evolution](council-evolution.md) · [physics](council-physics.md) · [ecology](council-ecology.md) · [development](council-development.md) · [architecture](council-architecture.md) · [visual](council-visual.md) · [skeptic](council-skeptic.md) · [wildcard](council-wildcard.md) · [librarian](council-librarian.md)

**In one sentence:** let a mouth take hold of a body far too wide for it to swallow and tear mouthfuls from it, and see whether some lineage comes to live that way, beside the two forms that already exist, without killing what it holds.

## What the council said

Nine seats answered without seeing each other. Six proposed that bodies hold on to each other. That is two answers and not six:

- **Hold and bite** (evolution, ecology; both Opus). A mouth that touches something too wide to swallow takes a bite and can stay attached. One inherited number. The ecology seat adds plants as something to hold and bite.
- **Hold without taking anything** (physics, architecture, skeptic, development; all Sol). A bond between two bodies that shares their movement and moves no matter. The development seat's version is a pad that tethers to a plant tip or a body.
- **Residents make the food sizes** (wildcard). An inherited number splits a meal's leftover into crumbs. It challenged the premise: with one supplied food, a consumer and a consumer of consumers are all one should expect. It also asked that ways of living be counted from what bodies ate and not from my line at gape 32.
- **The visual seat**: draw a body from how it has lived (where it fed, what it ate), move family hue to a fin edge, add fading trails.
- **The skeptic's three traps**: a bond that makes towing by construction read as a discovery; sorting read as evolution; activity read as progress. Its controls are in this plan.
- **The librarian**: food-web models that evolve body size alone give fixed layers; those that also evolve where a feeding window sits and how wide it is give three or four levels with turnover (Allhoff and others 2014).

**The agreement is weaker than the count.** My brief said bodies "touch nothing but food" and asked for "a relationship other than swallows", which points at contact. And no seat proposed either of the two things the critics of round 4 asked for: bodies built from parts, and residents that build habitat. My own lean was parts. It got no support and I am not taking it.

## Candidates

| | Candidate | What it supplies | Why now, or why not |
|---|---|---|---|
| A | **Hold and bite.** A mouth takes hold of what is far too wide for it and tears mouthfuls. | That a small mouth may bite a large body; one inherited number; the size line for what can be held. | **Chosen.** It adds a relationship that runs against the order of the gape scale: the small feed on the large. Whether the host lives is not stated by any rule. |
| B | **Hold, and take nothing.** | That two bodies in contact move as one. | **Taken as an arm** (`ride`) of A, at the cost of one arm. Its sponsors' question, does riding pay, is answered there. |
| C | **Crumbs.** Leftovers leave as inherited numbers of pieces. | The range of piece counts. | Not this round. In round 4 leftovers were 5% to 8% of what was swallowed, and nobody lived on them. Kept. |
| D | **An inherited feeding window**: where it sits and how wide. | The cost of a wide window, which the literature sets by hand. | Not this round. With one size of particle it is a tuning of Gape's line. Kept for the round on foods. |
| E | **Bodies grown from parts that take up room** (carried; no seat proposed it). | Piece types, each with a job. | Not this round. Holding on is the cheaper way to ask the same thing: if bodies come to live attached, parts may come from bodies and need not be written. |
| F | **Residents build habitat** (carried; no seat proposed it). | Grains, what they deflect, how they wear. | Not this round. Kept for the round on what bodies leave behind. |
| G | **Anatomy from how a body lived; trails** (visual seat). | The mappings. | **Adopted for the picture.** |

**Minority views kept.** The wildcard: no change to bodies will give a third way of living while there is one supplied food. If Cling gives no third way, that view gains and round 6 goes to foods. The Sol seats: the interesting bond moves no matter. `ride` tests it.

## Hypothesis

In Veer every relationship is "swallows", and it runs one way along one scale. If a mouth can hold and bite what it cannot swallow, then (1) holding will be selected for; (2) some lineage will come to take most of its matter that way while others take almost none, and both will last; (3) most holds will end with the host alive. Each can fail separately. I expect (2) to be the one that fails: the likelier outcome is that everybody bites a little.

## The world

Veer, frozen at `496da627`, with one rule added. Senses, steering by five inherited numbers, mouths, the fit rule, swallowing whole, division, death, plants and water are unchanged.

**The new inherited number.** `hold`, a whole number from 0 to 8. Founders have 0. It moves one step with chance 1 in 16 at birth, like every other.

**The rule.**

- *Taking hold.* When its turn comes, a body first swallows whatever fits its mouth within reach, as in Veer. If it swallowed nothing, holds nothing and is held by nothing, and the nearest living body within that same reach is more than twice as wide as its own gape and is itself holding nothing, it takes hold of that body with chance `hold` in 8. Twice the gape reuses the fit rule's own ratio: a mouth swallows what lies between half its gape and its gape, and holds what is beyond twice its gape. Nothing between one and two gapes can be eaten or held. So holds are one deep: a holder is never held and never holds a holder.
- *A mouthful* is as much oil as a thing just as wide as the gape would contain, in whole units. A gape narrower than one particle contains none, so a mouth too small for particles cannot bite either: there is no living for a mouth that can take nothing else. A biter is a body that could also sip.
- *While holding.* The holder does not swim and pays nothing for swimming; it pays for living as every body does. It stays at the offset from its host at which it took hold, kept inside the glass, and goes where the host goes. It still swallows whatever fits its mouth and comes within reach. It has a turn at holding each time its handling time runs out: if it is not full it tears a mouthful from the host (or all the host has, if that is less), digests it like any meal (a quarter passes as scraps), and its handling time is set by the size of the mouthful as for any meal. Then it keeps its hold with chance `hold` in 8, and otherwise lets go.
- *The host.* It loses that oil. If that takes it below a quarter of its adult size it dies at once by the rule that already exists, and what is left of it stays in the tank as carrion. Its own thrust is spread over its oil and its holders' oil. A host can swallow a holder that fits its mouth.
- *Ends.* A hold ends when the holder lets go, when either dies, or when the host is swallowed. If the host divides, holders stay with the parent. If the holder divides, the parent keeps the hold and the child is born free, with its lifetime counts at zero.
- *Chance.* Taking hold and letting go each have their own keyed draw, apart from every draw Veer makes.

With `hold` at 0 nothing in this rule can happen, and the world is Veer. That is a test (gate 1), not an assumption.

**What an author still chooses, and whether it decides the outcome.**

| # | Choice | Decides the outcome? |
|---|---|---|
| C1 | That a small mouth may bite a large body at all | **Yes.** "A small body bites a large one" is supplied and is not a finding. |
| C2 | The line at twice the gape | **Probably.** The `any` arm moves it to "anything too wide to swallow". |
| C3 | That one number sets both how readily a body takes hold and how long it stays | Not tested. It lets one lineage be a passing biter and another a permanent rider. |
| C4 | The size of a mouthful (what the gape would contain) and its handling time (Veer's, by size) | Possibly. No new constant, but a choice. Not varied. |
| C5 | That a holder does not swim, and that a host carries its holders' weight | Possibly. `ride` shows what holding does with no biting. |
| C6 | What happens at division, death and swallowing; that holds cannot form rings; the order of turns | Not tested. |
| C7 | Founders at 0, on a scale that cannot go below 0 | **Yes, for any claim that the number rose.** Mutation alone raises the mean. Every claim about `hold` is made against `shadow` on the same seed. |
| | Everything Veer and Gape chose | As rounds 3 and 4 found. |

**What a rule now states, so it cannot be a finding:** a body with `hold` above 0 bites much wider bodies and rides on them. **What no rule states:** that holding pays; that any lineage lives by it while another does not; that a host survives being held; which form is held; whether hosts come to avoid holders.

## Arms

Twelve unseen seeds each (501 to 512).

| Arm | What it is | What it is for | Runs to |
|---|---|---|---|
| `cling` | The world above | The experiment | generation 500 |
| `nip` | Under the same conditions in which a `cling` body would take hold, a body takes one mouthful with chance `hold` in 8, waits out the same handling time, and is never attached | Biting without holding. If a bite-feeding class arises here as often, holding is not what makes it. It is also the control that can score: the inert arm cannot. | generation 500 |
| `ride` | Holding as in `cling`, with the same turns at the same intervals and the same chance of letting go, and no mouthful is ever taken | Holding without biting: the four Sol seats' candidate | generation 500 |
| `shadow` | `hold` is inherited and mutates, and does nothing. Steering evolves as in Veer: this is not round 4's `shadow`, which froze steering. | What mutation and descent do to the number, on real pedigrees. This is Veer on fresh seeds, so it also carries the claim about the dive owed from round 4. | generation 500 |
| `scramble` | `cling`, but a newborn takes its `hold`, and only that, from a body drawn from all living bodies | Holding that varies and is selected as a pool and cannot run in a line | day 400 |
| `any` | `cling`, but anything too wide to swallow can be held | The setting where my line at twice the gape is out of the way. I expect everybody to bite everybody. | day 400 |
| `weed` | `cling`, and a leaf can be held and bitten as a wide body can (never below the root every plant keeps) | The ecology seat's second half. A second change, kept apart. It is the one arm that could bring bodies to the scenery. | day 400 |

**"Generation 500"** means the day on which the median generation of the living bodies of the tank first reaches 500, with a limit of day 2,400. A tank that has not reached it by then is counted as failing every claim scored there, and as "not above" in every comparison. The median generation is saved every day. Veer took 900 days for 240, so I expect about 1,900 days. The **late window** is the days from median generation 450 to 500. Every tank's daily counts are also saved, so day 200 and day 400 can be read for all arms. Anything said of `scramble`, `any` and `weed` is about days 300 to 400, an earlier time than the late window, and comparisons with them are made on those same calendar days.

If the budget is short, `any` goes first, then `weed`.

## Measures

Every body carries a count of the oil it has kept since its own birth from each source: loose particles, bodies swallowed whole, mouthfuls from bodies, and (in `weed`) mouthfuls from leaves. A child starts at zero. These are part of the state and the hash.

- **A way of living is read from what a body ate**, not from its `hold`. A body is classed once, when it first divides or when it dies, if it has kept at least 8 units by then: a *biter* if half or more came from mouthfuls off bodies, a *non-biter* if under a tenth did, *mixed* otherwise. Bodies that die with fewer than 8 units kept are *unclassed* and are counted. In `weed`, a *grazer* is the same for leaves.
- **The daily census** uses the same rule on each living body's counts so far, and is saved every day with: bodies of each of Veer's forms; biters, non-biters, mixed and unclassed among the small-mouthed form (feeding gape 32 or less); the sum and count of `hold` in each form; the median generation; the share of bodies holding, held, and on a host with three or more holders.
- **Each hold is logged** when it begins and when it ends: who, on whom, the form of each, mouthfuls taken, oil saved by not swimming (what the holder's own steering would have cost it), how it ended, and whether it was on the holder's parent or its parent's host. Holds still open at the end of a run are logged as open.
- **Host fate.** For one hold in 16, chosen by a keyed draw at its start, the host is paired with the unheld living body of the same form whose oil is nearest (ties by id). One day later each is recorded as alive, divided, or dead.
- **Each birth is logged** with the child's id and the parent's class at that moment, and each body's class is logged when it is set.

**The measure is checked first on a tank known to do the thing** (gate 3): a planted tank with mutation off in which half the founders have `hold` 8 and half have 0, alike in everything else. If the planted line lives, the analysis must find a biter class that breeds true there, and must find none in the same tank with every `hold` at 0.

## What will count

**The bar** is as in round 4: the smallest count a fair coin reaches with chance under 1 in 20 (10 of 12, 9 of 11, 9 of 10, 8 of 9, 7 of 8; fewer than 8 scored, no claim). **Between two arms on the same seeds**, a claim that one arm meets a count more often is scored on the seeds where the two disagree: 5 of 5, 6 of 6, 7 of 7, 7 of 8, 8 of 9, 9 of 10, 9 of 11, 10 of 12. Fewer than 5 seeds disagreeing: no claim. A tie in a comparison of means is "not above".

**P's daily count**, used in three places: among the small-mouthed form, at least 10 biters and at least 10 non-biters on every day of the window. It is counted inside one form on purpose. Large mouths rarely touch anything twice their gape, so across the whole tank "biters beside non-biters" could be Veer's two forms under new names.

One primary claim, five secondary, and one owed from round 4.

| # | Claim | Asked for | What rules without selection would score |
|---|---|---|---|
| **P** | **Within one form, a lineage comes to live by holding beside one that does not** | In 8 of 12 `cling` tanks, over the late window: P's daily count; and at least 20 classed children of biter parents and 20 of non-biter parents, of which three quarters in each case take the parent's class. **And** over days 300 to 400, `cling` meets the same two conditions on more seeds than `scramble` by the between-arms rule. | `scramble`: `hold` cannot run in a line there. It is not a clean null. Gape still runs in a line, and a child is born beside its parent's host, so diet can pass down by place. The share of biter children's first holds that are on the parent's host is reported for that reason. `shadow` scores 0 by construction and is no null. |
| S1 | Attachment is selected | The tank's mean `hold` in `cling` is above the same seed's `shadow` in the bar of tanks: at day 400, and again as the mean over each tank's own late window. With "below": "selected against". Neither: "not shown". | A fair coin: both start at 0 and mutate alike. |
| S1b | Biting is selected beyond riding | The same comparison, `cling` above `ride`, over each tank's late window. If S1 is met and this is not, S1 reads "holding pays, and a holder that does not swim saves oil: biting is not shown to be why". | A fair coin. Reported beside it: per hold, oil gained in mouthfuls and oil saved by not swimming. |
| S2 | Holds spare the host | In the bar of `cling` tanks, over the late window, the share of paired hosts alive or divided one day after the hold began is at least three quarters of that share among their paired unheld bodies. A tank with fewer than 30 pairs is not scored. | Equal shares, if holding does nothing to a host. Reported beside it: how each hold ended, and `any`. |
| S3 | Holding, and not biting alone, is what makes the class | P's daily count over the late window is met on more seeds in `cling` than in `nip`, by the between-arms rule. | `nip` is the comparison. Reported with mouthfuls per body-day in each. |
| S4 | Riding pays with nothing taken | The tank's mean `hold` in `ride` is above the same seed's `shadow` in the bar of tanks, over each tank's late window. | A fair coin. Not swimming saves oil, so this may be met for that reason alone, and it is read as "holding pays", never as "being carried somewhere pays". |
| D | The two forms differ in the number for *up* (owed from round 4) | In `shadow`, at day 200, the large-mouthed form's mean number for *up* is above the small-mouthed form's, in the bar of tanks that hold 10 of each. | A fair coin. Round 4's steering shadow gave 5 of 12. This is a difference in an inherited number. Median height of each form is reported beside it and not claimed. |

Read, not claimed, each with its sentence fixed now:

- **`any`** (days 300 to 400): if no tank meets P's daily count and the mixed class is the largest in at least 8 tanks, "with the line out of the way, everybody bites a little". If at least 8 tanks meet P's daily count, "the line at twice the gape is not what makes the class". Anything else: "inconclusive".
- **`weed`** (days 300 to 400): if at least 10 grazers are present on every day in 8 of 12 tanks, "grazing arises where leaves can be held". Whether grazers are a class apart is reported by the same three-quarters rule and not claimed.
- **Clumps**: the share of bodies holding or held, and on hosts with three or more holders, per arm. If more than half of all bodies are holding or held over the late window in 8 of 12 `cling` tanks, the verdict line says "a tank of clumps" before anything else about P.
- **Lasting**: 10 of each of Veer's two forms on every day of the late window, per arm, beside round 4's 11 of 12, and how many tanks are empty.
- **Which form is held, and by which**: a table, no claim.

**Failure conditions, decided first.** Printed before any other sentence: fewer than 8 `cling` tanks reaching generation 500 by day 2,400; more `cling` tanks empty at day 400 than `shadow` tanks; in `shadow`, over the late window, the mean `hold` of one of Veer's forms above the other's in the bar of tanks (then descent alone sorts the number by form, and S1, S1b and S4 are void).

**On the wildcard's premise** (one supplied food gives at most two ways of living). P met: wrong for this world. P not met: the premise is not contradicted, which is less than confirmed, and round 6 goes to foods.

## Prediction, written now

Holding will be selected for in `cling` (S1, likely). A class apart will not form: most tanks will be mostly mixed (P, one in four). Where there are biters, most holds will end with the host alive, because a mouthful is small beside a wide host (S2, better than even). `nip` will do about as well as `cling` (S3 fails, likely). `ride` will not differ from `shadow` (S4, one in five). The dive will be confirmed (D, likely). `any` will be everybody biting. `weed` will give grazers (better than even), and they will be the same bodies that sip.

## What a viewer should be able to see

- **A hold**: the holder is drawn against its host with its mouth on it, and moves with it.
- **Motion**: a short fading trail behind each body. Outside the state: the hash must be the same with the drawing on and off, and that is tested.
- **How a body has lived**: body colour from the lifetime counts (particles, whole bodies, mouthfuls), mixed smoothly with no threshold. Family hue moves to the edge of the tail fin, so relatives can still be followed and hue no longer reads as kind.
- **Check**: the same drawing on a `nip` tank and a `scramble` tank, where diets vary and `hold` runs in no line. If kinds appear there that the numbers do not hold, the drawing is making them. Colour by diet shows how a body has lived, not what it inherited, and the table of cues will say so. After the panel every cue is listed as inherited, a state, or a rule of mine.

## Gates before the panel

1. `cling` with `hold` fixed at 0 equals Veer body for body over 6,000 ticks on a development seed, and `shadow` equals it too apart from the carried number.
2. Matter and energy ledgers exact on every tick of a 20-day run in every arm, with holds forming. Replay and an unsalted fork reproduce the hash. Hold state is in the hash and the fork.
3. **The planted tank** (above), on development seeds 1 to 4, watched through the glass before any panel machinery is built. Settings tried are fixed now: `hold` 2, 4 and 8, with the founders' mouth share (11 sixteenths) and with 8. **If no planted line lasts 50 days on any seed in `cling` or `any`**, I do not tune the mouthful or the line. The panel is then cut to `shadow`, `cling`, `any` and `weed` to day 400, the round is reported as "the living is not there under these rules", and round 6 takes the next candidate.
4. Nothing is tuned for holding to appear. The only settings that may change on development seeds are ones needed for the rule to be computable (for example a tie between two things in reach), and each change is written here.
5. A full rehearsal of the panel and analysis on development seeds, at reduced size, with the run to generation 500 timed on one tank.
6. Sol reviews the code until no blocker is left, three passes at most. Sol is told that a blocker is a wrong verdict from the real runner's output. Then the commit is frozen and the panel runs from a clean checkout of it.

## Limits set now

- One panel. One round of three reviews after it, one pass of fixes, one recount.
- Post hoc looks are limited to what the panel holds, plus any check a reviewer asks for that needs no new arm.
- Seven claims, no correction for their number. A result that rests on one of them is called that.
- No garden and no deafened copies this round. If the draft names a cause, the fork that removes only it is run before the cause is written down, or the cause is written as a guess.

## What the plan reviews changed

Two reviews of this plan, made alone: [Opus](plan-opus.md), [Sol](plan-sol.md). The plan as first written is commit `6e6585b9`.

- **P could be met by Veer's two forms under new names** (Opus). Large mouths rarely touch anything twice their gape. P's count is now taken inside the small-mouthed form.
- **P had no margin over its null, and the null is not clean** (Opus, Sol). P must now beat `scramble` on the seeds where they disagree, on the same calendar days. Diet can pass down by place as well as by `hold`, so the share of first holds made on the parent's host is logged.
- **Not swimming is a reward I supply** (Opus). Added S1b (`cling` against `ride`), the oil saved by each hold, and a fixed reading of S1 and S4 that does not credit biting or being carried.
- **"Host alive when the hold ends" follows from the chance of letting go, and short holds are counted most** (Opus, Sol). S2 now follows a host for one day from the start of a hold, against an unheld body of the same form and size.
- **A mouth narrower than a particle would take a mouthful of nothing** (Sol). True, and it removes the planted tank I had in mind, a mouth too small for particles. Said in the rule: a biter is a body that could also sip. The planted settings changed to match.
- **`shadow` must let steering evolve** (Sol). It does, and the table says so.
- **Unspecified corners of the rule** (Sol): what is eaten first, chains of holds, the glass, how `ride` lets go, separate draws, a dead host's matter. All now in the rule. Holds are one deep.
- **Lifetime counts must start at zero in a child, classes need a fixed moment and a least number, and unclassed bodies must be counted** (Sol). Taken.
- **`nip` must match `cling` in when a bite can happen** (Sol). Taken. **"Five more tanks" is a description, not a test** (Sol): comparisons between arms are now scored on the seeds that disagree.
- **A tank where everybody is stuck to somebody could pass** (Opus). The census counts clumps and the verdict says so first.
- **The drawing check on `shadow` shows nothing** (Opus). Moved to `nip` and `scramble`.
- **A failed P leaves the wildcard's premise unresolved** (Sol). Reworded.
- **Not taken:** charging a holder for the host's speed (a second new rule; the saving is measured instead); a null for S2 that deals the observed hold lengths to random hosts (the paired body is the simpler control); pedigree-based heredity beyond parent and child.

## Settled while building, before the panel

Each of these is a reading of the plan that the code had to fix one way. None was chosen after seeing panel seeds.

- **When a body's class is set.** At its first division, or at its death if it never divided. Under 8 units kept at that moment: unclassed, for good.
- **P's children are counted inside the small-mouthed form**, like P's daily count: small-mouthed children of small-mouthed parents, on the day the child's class is set. The same count over every form is printed beside it and not scored.
- **P's late-window count is 8 of 12 as written, not the bar.** S1 needs both of its readings (day 400 and the late window) to reach the bar.
- **Holds are tallied by day, not saved one by one.** A planted tank made 70,000 holds in 50 days. Each day's row holds the count, ticks, mouthfuls, oil torn and oil saved, by the form of holder and host, and how holds ended.
- **A followed host's pair** must hold nothing and be held by nothing when it is chosen. A hold chosen for following with no such body alive is counted and not scored. Hosts followed from the last day of a run are not scored.
- **The late window** runs from the first day the median generation is at least 450 to the first day it is at least 500. A long arm never stops before day 400, so that every arm has days 300 to 400.
- **Oil saved by not swimming** is the sum of the chances of a burn that the holder's own steering would have cost: an expectation, not units that left the ledger.
- **The failure condition on `shadow`** is scored on tanks that hold both forms on every day of the late window.

**Added after the planted tanks and the rehearsal, before the panel**, because post hoc looks are limited to what the panel holds:

- **Who is bitten.** The planted holders mostly held each other. Each day now records the oil torn in mouthfuls by the class of the biter and the class of the body bitten. Fixed sentence: if, in 8 of 12 `cling` tanks over the late window, more than half of the oil that small-mouthed biters tore, from bodies of either form, came from bodies that were biters themselves, the verdict says "biters feed mostly on each other" before anything about P.
- **Lasting, as a comparison.** On development seeds the large-mouthed form was missing at day 60 in 3 of 4 `cling` tanks and in no `shadow` tank. Four seeds, and the cause is not known: few large-mouthed children were born there (2, 0 and 4, against 14, 2, 8 and 10 in `shadow`) and none was bitten. Fixed sentence: if `shadow` keeps 10 of each form on every day of the late window on more seeds than `cling` by the between-arms rule, "holding cost the tank its large-mouthed form"; otherwise "not shown to cost the tank a form". Nothing is tuned for it.
- **S2 counts a tank that never reached generation 500 as failing.** Only tanks that reached it with fewer than 30 followed hosts are left out.

**Corrected after Sol's first reading of the code** ([its report](prefreeze-sol-1.md)), all before any panel seed was run. Where the code and this plan's rule differed, the code was changed to the rule:

- **The one nearest living thing is tested.** The code had looked for the nearest body that qualified, passing over nearer ones. The rule says the nearest living body within reach must itself be wide enough and holding nothing. This makes holds rarer. The planted tanks were run again under it ([gates](gates.md)).
- **A holder's first turn is on the tick it takes hold**, so its first mouthful falls on the same tick as a `nip` body's. Before, `nip` bit one tick sooner.
- **A hold ends in the tick its host dies.** A host killed by a mouthful had sometimes been counted as let go of, and a holder could be left holding a body that was gone.
- **A host carries what its holders weigh at that moment**, not what they weighed when the tick began.
- **In `weed` a leaf must pass the same width test as a body**, by the width of what it has above its root.
- **Oil saved is never more than one burn's worth a tick.**
- **Measures.** The median generation of an even number of bodies is the mean of the two middle ones. "On a host with three or more holders" counts the holders, not the host. First holds are counted by the class the holder itself came to have. Mouthfuls per body-day divide by body-ticks lived. A tank that never reached generation 500 is "not above" at day 400 as well. Means are compared as exact fractions, so a tie is a tie. Who is bitten counts every body a small-mouthed biter bit, of either form.

**Corrected after Sol's second reading** ([its report](prefreeze-sol-2.md)), again before any panel seed was run:

- **A death ends holds at the moment it happens**, not when the next body's turn finds out. A body freed by its host's death earlier in a tick may take hold again on its own turn that tick, and a body that swallowed its only holder counts as unheld at once. A hold whose host died first is never counted as "holder died".
- **In `ride` a turn takes as long as the mouthful it would have been in `cling`**: what the mouth takes, or what the host had if that is less. Before, `ride` waited for the mouth's full mouthful even on a host with less.
- **Measures.** A body-tick is a body alive going into a tick, so a newborn is not credited with the tick it was born in. Heights are kept unrounded and only the median over tanks is rounded. The mean length of a leaf hold is no longer cut to a whole tick. First holds are read over the early window in every arm, the same days P's comparison with `scramble` uses, and again over the late window in the long arms. The grazers' three-quarters rule is applied tank by tank, with the pooled counts beside it.
- **Provenance.** The panel tool stamps a batch with every file the run script loads (asked of deno, so a remapped import is followed), the checkout's configuration and the tool itself; it looks again before each job and at the end, and a batch whose source moved writes nothing. The analysis refuses lines without a source, a day reached that is not -1 or a day, and tallies that are not whole numbers.

## Gates passed

[What the gates found](gates.md).

Source, for reviewers: `apps/lab/src/emergence/r04/model.ts` (Veer, which Cling extends; `seek`, `eat`, `step`, `fork`, `hash`), `docs/emergence/rounds/04/run.ts` and `analyze.ts` (the last panel and its analysis), `docs/emergence/tools/panel.mjs`.
