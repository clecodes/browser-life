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

- *Taking hold.* A body that holds nothing, and touches a living body more than twice as wide as its own gape, takes hold of it with chance `hold` in 8, each turn. "Touches" is the reach that eating already uses. Twice the gape reuses the fit rule's own ratio: a mouth swallows what lies between half its gape and its gape, and holds what is beyond twice its gape. Nothing between one and two gapes can be eaten or held.
- *While holding.* The holder does not swim and pays nothing for swimming. It keeps its place against what it holds and goes where that goes. It still swallows whatever fits its mouth and comes within reach. Each time it has finished handling its last mouthful and is not full, it tears a mouthful from what it holds: as much oil as a thing just as wide as its gape would contain. The mouthful is digested like any meal. Then it keeps its hold with chance `hold` in 8, and otherwise lets go.
- *The host.* It loses that oil. If it falls below a quarter of its adult size it dies by the rule that already exists, and its matter stays in the tank. Its own swimming moves it and everything holding it, so its thrust is spread over the oil of all of them. A host can swallow a holder that fits its mouth.
- *Ends.* A hold ends when the holder lets go, when either dies, or when the host is swallowed. If the host divides, holders stay with the parent. If the holder divides, the parent keeps the hold and the child is born free.
- *No rings.* A body can take hold only of a body that is itself holding nothing.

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
| `nip` | A body touching something more than twice its gape takes one mouthful with chance `hold` in 8 and is never attached | Biting without holding. If a bite-feeding class arises here as often, holding is not what makes it. It is also the control that can score: the inert arm cannot. | generation 500 |
| `ride` | Holding as in `cling`, and no mouthful is ever taken | Holding without biting: the four Sol seats' candidate | generation 500 |
| `shadow` | `hold` is inherited and mutates, and does nothing | What mutation and descent do to the number, on real pedigrees. This is Veer on fresh seeds, so it also carries the claim about the dive owed from round 4. | generation 500 |
| `scramble` | `cling`, but a newborn takes its `hold`, and only that, from a body drawn from all living bodies | Holding that varies and is selected as a pool and cannot run in a line | day 400 |
| `any` | `cling`, but anything too wide to swallow can be held | The setting where my line at twice the gape is out of the way. I expect everybody to bite everybody. | day 400 |
| `weed` | `cling`, and a leaf can be held and bitten as a wide body can (never below the root every plant keeps) | The ecology seat's second half. A second change, kept apart. It is the one arm that could bring bodies to the scenery. | day 400 |

**"Generation 500"** means the day on which the median generation of the living bodies of the tank first reaches 500, with a limit of day 2,400. A tank that has not reached it by then is counted as failing every claim scored there. Veer took 900 days for 240, so I expect about 1,900 days. The **late window** is the days from median generation 450 to 500. Every tank's daily counts are also saved, so day 200 and day 400 can be read for all arms.

If the budget is short, `any` goes first, then `weed`.

## Measures

Every body carries a count of the oil it has kept in its life from each source: loose particles, bodies swallowed whole, mouthfuls from bodies, and (in `weed`) mouthfuls from leaves. These are part of the state and the hash.

- **A way of living is read from what a body ate**, not from its mouth or its `hold`. A body that has kept at least 8 units is a *biter* if half or more came from mouthfuls off bodies, a *non-biter* if under a tenth did, and *mixed* otherwise. In `weed`, a *grazer* is the same for leaves.
- **Each hold is logged** from start to end: who, on whom, the mouth class of each, mouthfuls taken, how it ended (let go, host died while held, host swallowed, holder died or was swallowed), and whether the host later divided.
- **Each birth is logged** with the parent's class at that moment, and each body's class is logged when it dies or divides.

**The measure is checked first on a tank known to do the thing** (gate 3): a planted tank with mutation off in which half the founders have `hold` 8 and a mouth too small for particles, and half are ordinary. If the planted line lives, the analysis must find a biter class that breeds true there, and must find none in the same tank with `hold` 0.

## What will count

**The bar** is as in round 4: the smallest count a fair coin reaches with chance under 1 in 20 (10 of 12, 9 of 11, 9 of 10, 8 of 9, 7 of 8; fewer than 8 scored, no claim).

One primary claim, four secondary, and one owed from round 4.

| # | Claim | Asked for | What rules without selection would score |
|---|---|---|---|
| **P** | **A lineage comes to live by holding, beside others that do not** | In the late window, in 8 of 12 `cling` tanks, on every day: at least 10 biters and at least 10 non-biters. And of bodies born in the window to biter parents that go on to be classed, three quarters are biters; likewise three quarters for non-biters. | `scramble`, where `hold` cannot run in a line, is scored the same way at day 300 to 400, and `cling` is scored there too for a like-for-like count. `shadow` scores 0 by construction and is no null. |
| S1 | Holding is selected | The tank's mean `hold` in `cling` is above the same seed's `shadow` in the bar of tanks, at day 400 and again in the late window. The same sentence with "below" reads "selected against". Neither: "not shown". | A fair coin: both arms start at 0 and mutate alike. |
| S2 | Holds spare the host | In the bar of `cling` tanks, of holds by biters that ended in the late window, at least half ended with the host alive. | None. Reported with `any`. A tank with fewer than 50 such holds is not scored. |
| S3 | Holding, and not biting alone, is what makes the class | P's daily count (10 biters and 10 non-biters every day of the late window) is met in at least 5 more `cling` tanks than `nip` tanks. | `nip` is the comparison. Five of twelve is the least difference twelve seeds can show. |
| S4 | Riding pays with nothing taken | The tank's mean `hold` in `ride` is above the same seed's `shadow` in the bar of tanks, in the late window. | A fair coin. |
| D | The large-mouthed form dives less (owed from round 4) | In `shadow`, at day 200, the large-mouthed form's mean number for *up* is above the small-mouthed form's, in the bar of tanks that hold 10 of each. | A fair coin. Round 4's steering shadow gave 5 of 12. |

Read, not claimed, each with its sentence fixed now:

- **`any`**: if no tank meets P's daily count at days 300 to 400 and the mixed class is the largest in most tanks, "with the line out of the way, everybody bites a little". Otherwise "the line at twice the gape is not what makes the class".
- **`weed`**: if at least 10 grazers are present on every day 300 to 400 in 8 of 12 tanks, "grazing arises where leaves can be held". Whether grazers are a class apart is reported by the same three-quarters rule and not claimed.
- **Lasting**: 10 of each of Veer's two forms on every day of the late window, per arm, beside round 4's 11 of 12, and how many tanks are empty.
- **Which form is held, and by which**: a table, no claim.

**Failure conditions, decided first.** Printed before any other sentence: fewer than 8 `cling` tanks reaching generation 500 by day 2,400; more `cling` tanks empty at day 400 than `shadow` tanks; `hold` in `shadow` differing between Veer's two forms in the bar of tanks (then descent alone sorts the number by form, and S1 and S4 are void).

**On the wildcard's premise** (one supplied food gives at most two ways of living). P met: wrong for this world. P not met: it stands, and round 6 goes to foods.

## Prediction, written now

Holding will be selected for in `cling` (S1, likely). A class apart will not form: most tanks will be mostly mixed (P, one in four). Where there are biters, most holds will end with the host alive, because a mouthful is small beside a wide host (S2, better than even). `nip` will do about as well as `cling` (S3 fails, likely). `ride` will not differ from `shadow` (S4, one in five). The dive will be confirmed (D, likely). `any` will be everybody biting. `weed` will give grazers (better than even), and they will be the same bodies that sip.

## What a viewer should be able to see

- **A hold**: the holder is drawn against its host with its mouth on it, and moves with it.
- **Motion**: a short fading trail behind each body. Outside the state: the hash must be the same with the drawing on and off, and that is tested.
- **How a body has lived**: body colour from the lifetime counts (particles, whole bodies, mouthfuls), mixed smoothly with no threshold. Family hue moves to the edge of the tail fin, so relatives can still be followed and hue no longer reads as kind.
- **Check**: the same drawing on a `shadow` tank. If it shows kinds the numbers do not hold, the drawing is making them. After the panel every cue is listed as inherited, a state, or a rule of mine.

## Gates before the panel

1. `cling` with `hold` fixed at 0 equals Veer body for body over 6,000 ticks on a development seed, and `shadow` equals it too apart from the carried number.
2. Matter and energy ledgers exact on every tick of a 20-day run in every arm, with holds forming. Replay and an unsalted fork reproduce the hash. Hold state is in the hash and the fork.
3. **The planted tank** (above), on development seeds 1 to 4, watched through the glass before any panel machinery is built. Settings tried are fixed now: `hold` 2, 4 and 8, with mouth shares 3, 5, 8 and 11 sixteenths. **If no planted line lasts 50 days on any seed in `cling` or `any`**, I do not tune the mouthful or the line. The panel is then cut to `shadow`, `cling`, `any` and `weed` to day 400, the round is reported as "the living is not there under these rules", and round 6 takes the next candidate.
4. Nothing is tuned for holding to appear. The only settings that may change on development seeds are ones needed for the rule to be computable (for example a tie between two things in reach), and each change is written here.
5. A full rehearsal of the panel and analysis on development seeds, at reduced size, with the run to generation 500 timed on one tank.
6. Sol reviews the code until no blocker is left, three passes at most. Sol is told that a blocker is a wrong verdict from the real runner's output. Then the commit is frozen and the panel runs from a clean checkout of it.

## Limits set now

- One panel. One round of three reviews after it, one pass of fixes, one recount.
- Post hoc looks are limited to what the panel holds, plus any check a reviewer asks for that needs no new arm.
- Six claims, no correction for their number. A result that rests on one of them is called that.
- No garden and no deafened copies this round. If the draft names a cause, the fork that removes only it is run before the cause is written down, or the cause is written as a guess.

Source, for reviewers: `apps/lab/src/emergence/r04/model.ts` (Veer, which Cling extends; `seek`, `eat`, `step`, `fork`, `hash`), `docs/emergence/rounds/04/run.ts` and `analyze.ts` (the last panel and its analysis), `docs/emergence/tools/panel.mjs`.
