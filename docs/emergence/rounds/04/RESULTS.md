# Round 4 · Veer · results

[Plan, written first](PLAN.md) · [All tables](tables.md) · [Looks made afterwards](checks/after.txt) · [Run on to day 900](checks/long.txt) · [Journal](../../JOURNAL.md) · [Open the tank](http://127.0.0.1:5391/veer/) · Reviews: [science](review-science.md) · [code](review-code.md) · [eyes](review-eyes.md)

**I took out the rule that told a body where to swim and gave each body five inherited numbers to steer by. With the senses I supplied, the panel did not show hunters evolving to steer at smaller bodies by day 200, nor prey evolving a flight from hunters. What evolved was a dive: the small-mouthed bodies go down into the food, and the large-mouthed ones do not follow them. Of ten claims written before the panel, three were met, and each of the three means less than its name.**

**The plainest result came from running the tanks on, which all three reviewers asked for. Under round 3's steering rule, eight of twelve tanks were empty by day 900. Without that rule, on the same twelve seeds, none was: not where steering evolved, not where it was scrambled at birth, and not where it stayed for ever at the founders' setting.** That is three arms on one set of seeds beside a fourth, and not a test of which part of the rule does it. Round 3's rule does two things the others lack: it sends a hunter straight at the nearest body its mouth fits, and it leaves a grown wide mouth smelling nothing, so that it floats up. No arm separates the two.

Three things limit what this round shows.

1. **It is not evolved steering that makes the tanks last.** Where no steering can evolve, both forms lasted in eleven of twelve tanks, through 485 generations.
2. **Nothing has settled.** In `veer`, `shadow` and `gape` the hunters were still growing at day 900. Where steering evolves the race is slow (240 generations in 900 days, hunters' adult size 44); where it cannot it is fast (size 94) and still nobody died out.
3. **This was a weak test of pursuit.** The sense of smaller bodies adds up every narrower body in range, including the many a mouth cannot take. The food sense already leads hunters to where the prey are. And hunters had a seventh as many births as prey for selection to work on. So the result is "with this sense, by day 200, hunters had not come to steer at smaller bodies", and not "hunters do not chase". By day 900 they leaned that way in nine tanks of twelve, one short of the bar.

The panel ran from commit `496da627` on seeds 401 to 412, which nothing had run: seven arms, 84 tanks, 400 days each (200 for `no-prey`), plus 144 common gardens, 144 deafened copies and 12 still copies. No job failed. No tank died out within the panel's 400 days. No failure condition written beforehand was met.

## What happened in every `veer` tank

- Founders were identical bodies that follow the smell of food and wander, and do not respond to other bodies at all (weights: food 6, smaller 0, larger 0, up 0, roam 4).
- **A body swallowed another within about a day**, and the first body with a mouth too wide for particles when grown was born between day 3 and day 43 (median 9).
- **Two forms by day 200 in all twelve tanks**: 136 to 235 small-mouthed bodies (median 203) and 33 to 81 large-mouthed (median 51).
- **The large-mouthed form here is round 3's in-between form.** Its feeding gape is 33 to 40: it sips particles while small and swallows bodies when grown. By matter, 60% of what it swallowed was bodies and 40% was particles. In round 3 this form was a stage that the over-40 mouth replaced by day 130. Here the over-40 mouth was absent at day 200 in eleven of twelve tanks.
- **Each form breeds true.** Over days 150 to 200, 32,839 of 33,130 births to small-mouthed parents were small-mouthed, and 4,835 of 4,888 births to large-mouthed parents were large-mouthed.
- **Every tank evolved a dive.** The weight on swimming up went from 0 to about −4 in small-mouthed bodies (the range is −8 to 8) and to about −1.7 in large-mouthed ones. The small-mouthed sit at a median height of 0.40, where 0 is the sand and 1 the surface. The large-mouthed sit at 0.74, and 375 of 632 of them were in the top seventh of the water.
- **The weight on food rose** from 6 to about 7.5 of a possible 8 in both forms. Wandering fell from 4 to about 1.6 in the small-mouthed and stayed near 3.4 in the large-mouthed.
- **Small-mouthed bodies mostly die by being eaten** (27,704 eaten, 5,542 starved over days 150 to 200). Large-mouthed bodies took 22,569 of them. Small-mouthed bodies took 5,135 more, smaller bodies of their own form, which is ten times what they took under round 3's rule on these seeds.
- A median of 128 generations in 400 days. `gape` on the same seeds ran through 278.

## Against the plan

| # | Claim | Asked for | Found | |
|---|---|---|---|---|
| 1 | Hunters come to hunt | Weight on smaller bodies above 0 in large-mouthed bodies, in 10 of 12 tanks | 5 of 12 | **Not met** |
| 2 | Prey come to flee | Weight on larger bodies below 0 in small-mouthed bodies, in 10 of 12 | 12 of 12. Also 12 of 12 with no hunters | Met, and **renamed "bodies avoid larger bodies"** as the plan required |
| 3 | The forms steer differently | 1 and 2 in the same tank, in 7 of 12 | 5 of 12 | **Not met** |
| 4 | Weights raised among hunters protect among hunters | Gain in the hunted garden in 10 of 12, and more there than in the unhunted garden in 10 of 12 | 8 of 12, and 10 of 12 | **Not met** (one half of two) |
| 5 | Hunting weights pay | Gain among large-mouthed bodies in 10 of 12 | 12 of 12 | Met; **shows something else** (below) |
| 6 | Sensing larger bodies protects prey | Eaten a quarter more often when deafened, in 10 of 12 | 4 of 12; median 1.09 times | **Not met** |
| 7 | Sensing smaller bodies feeds hunters | A quarter less swallowed when deafened, in 10 of 12 | 0 of 12; median 1.00 times | **Not met** |
| 8 | It lasts, and steering that runs in a line is why | 10 of each form every day 300 to 400 in 10 of 12, none empty; 5 tanks more than `scramble` | 12 of 12, none empty; `scramble` 3 of 12 | Met; **the credit is narrower than its wording** (below) |
| 9 | Is a sense of size needed? | A reading | `plain` met its own claim 3 in 0 of 12 | Not shown without one. But claim 3 failed with one too |
| 10 | Remains become somebody's living | Some class takes half its matter from remains, in 8 of 12 | 0 of 12 | **Not met** |
| | Failure conditions | Four | None met | |
| | `shadow` under its bars | Under 10, 10 and 7 | 7, 5 and 1 | Held |
| | The still copy | A written reading | 11 of 12 copies, 12 of 12 originals | "Cannot say" |

**My predictions, written with the plan.** Hunters would come to seek (likely): wrong. Prey would flee weakly (even odds): they avoid larger bodies, but so do bodies with no hunters. The gardens would show a small advantage (less than even): right, and too small to meet the bar. Tanks would still empty (less than even odds of lasting): wrong, none emptied. Remains would feed nobody in most tanks (one in three of a living): right.

## What the three met claims mean

**Claim 2, renamed.** Small-mouthed bodies hold the weight on larger bodies below 0 in every `veer` tank. They do the same in every `no-prey` tank, where nothing can eat them, and in `plain` and `scramble`. In `shadow`, where the weight does nothing, it points down in 5 of 12. So selection moves this weight, and hunters are not the reason. Bodies keep clear of other bodies, most likely because another body is a rival at the same food. The mean weights say the same: −0.5 on smaller bodies and −1.3 on larger ones with hunters, −1.0 and −0.9 without.

Deafening small-mouthed bodies to larger ones did raise how often they were eaten in all twelve tanks, by 5% to 123%. The median was 9%, and four tanks reached the quarter I asked for. That count of twelve is one I made afterwards. The science reviewer's reading, which I take: keeping clear of rivals evolved first, and it gives a small side benefit against hunters. That is an evolved response to other bodies. It is not a flight from predators.

**Claim 5 does not show that hunting pays.** In the garden, large-mouthed bodies given weights that nobody selected went from 960 bodies to 88 in twenty days, while those keeping their own went from 936 to 1,470. But in the tanks the winners came from, those weights are close to zero (a mean size of 0.5 on smaller bodies), and in the tanks the losers' weights came from they are large (3.4), in either direction. The losers starved more and were eaten more. The likeliest reading is that **responding strongly to other bodies costs more than it brings**: a large weight makes a body swim hard, and thrust is paid for by its cube. The garden did not measure thrust by mark, and it swapped both body weights at once, so that is a reading and not a measurement. It agrees with claims 1 and 7 failing.

The same goes for the garden of prey against weights nobody selected (a gain in 10 of 12, median 0.40): its donors' weights are large too, so it says little about claim 4.

**Claim 8: what the credit covers.** By the rule written first, lasting is "credited to steering inherited down a line": 12 of 12 against 3 of 12 where each newborn takes its steering from a random body. Two things narrow that.

- `shadow`, where every body steers by the founder's weights for ever, lasted in 11 of 12. Evolved steering is not needed for the two forms to last. What `veer`, `plain` and `shadow` share, and `gape` lacks, is that no rule sends a hunter at its prey.
- In all nine `scramble` tanks that failed, it was the large-mouthed form that fell under ten, and no tank lost its small-mouthed form. `scramble` hands most hunters the steering of the commoner form: dive, and wander little. They were fewer than half as many (median 20 against 51 at day 200).
- "Lasted" means ten of each form on every day. Both forms were *present* on every day 300 to 400 in ten `gape` tanks, where six cleared ten, and in all twelve still copies, where eleven did.
- `veer` reached day 400 after 128 generations and `gape` after 278, so the comparison at day 400 is not like for like. "Run on to day 900", below, is the better one.

So what `scramble` suggests is narrower: **a hunter does badly with the prey's steering.** `scramble` swaps all five weights at once, so it cannot say which of them matters, and I saw this after the tables. It needs new seeds.

## What I did not predict: the dive, and who does not take it

Claim 3 looked for the two forms to differ in how they answer to each other. They did not. They differ in a weight I thought of as background. This is a look made afterwards, at lists the panel already held.

| | Large-mouthed mean weight on *up* is above the small-mouthed mean |
|---|---|
| `veer`, day 200 | 10 of 12 tanks (median gap 2.5) |
| `veer`, day 400 | 11 of 12 (2.5) |
| `plain`, day 200 | 12 of 12 (3.1) |
| `plain`, day 400 | 11 of 12 (2.5) |
| `shadow`, day 200 (the weights do nothing) | 5 of 12 (−1.3) |
| `scramble`, day 200 (the weights are shared) | 4 of 10 (0.0) |

The small-mouthed form dives and stays with the food. The large-mouthed form dives much less. Most of that difference is the prey leaving the founders' setting (0) while the hunters stay nearer to it, as the science reviewer points out. `plain` is a second set of twelve tanks under a slightly different rule, and it shows the same. I found this after reading the tables, so it is a lead and not a result: it needs its own claim on new seeds.

**I first reported the same for wandering, and that was wrong.** The large-mouthed form holds the larger weight on *roam* in 12 of 12 `veer` tanks, but it also does in 8 or 9 of 12 `shadow` tanks, where the weight does nothing. That is mostly two lineages happening to differ.

Diving is foraging, not escape. The weight evolved to the same value in `no-prey` (−4.0). In `shadow`, where nobody can dive, 867 of 1,005 small-mouthed bodies sit in the top seventh of the water and uneaten food hangs below them.

Two cautions from the code reviewer. A weight is a coefficient, and where a body ends up also depends on currents, on the lift I gave every body, and on the limit on thrust. And with the same weight, small-mouthed bodies sit lower with hunters (0.40) than without (0.56). The hunters eat the ones near the top, so some of the depth in `veer` is who is left.

The dive has a side effect. It takes most small-mouthed bodies away from the layer where the hunters are, and nothing in the rules says so. In `shadow` and `gape` nine tenths of swallows happen in the top seventh of the water. In `veer` it is 62%.

## Why hunters did not come to chase

- The weight on smaller bodies in large-mouthed bodies sits near zero and points either way (5 tanks up, 7 down; mean −0.1).
- Deafening hunters to smaller bodies changes what they swallow by nothing (0.94 to 1.12 times; median 1.00).
- With the food sense removed as well, they swallowed 0.73 times as much (median). Prey sit on food, so the food sense takes hunters to them. I cannot say how much of the 0.73 is that, because these hunters also eat particles.

**This was a weak test, and all three reviewers said so.**

- **The sense does not match the mouth.** It adds up the pull of every narrower body within range, each weighted by its oil and by nearness. A lone neighbour is pointed at exactly, and a near one outweighs far ones. But the sum includes bodies too small for the mouth and bodies too wide for it, so food and not-food arrive as one signal. I first wrote that it "points at the middle of a crowd"; that overstates it.
- **Hunters had less time.** Over days 150 to 200 there were 4,888 births to large-mouthed parents and 33,130 to small-mouthed ones.
- **My measure of pursuit is blunt.** Round 3's rule, which steers straight at prey, scores only 0.074 on it (the cosine between thrust and the direction of the nearest narrower body, edible or not). `veer` scores 0.056 and `shadow` 0.001.

What is supported: with this sense, at this rate, hunters did not evolve to steer toward smaller bodies. A sense of what fits the mouth, or of the nearest body, might. This round does not test that.

## Run on to day 900

At day 400 I could not tell lasting from slowness: the widest mouths were only arriving in `veer` (absent in eleven tanks at day 200, present in seven at day 400), and `veer` had lived through 128 generations to `gape`'s 278. The science and code reviewers both asked for the tanks to be run on. I wrote [what would count](checks/long-criteria.md) and committed it before any tank ran, then ran `veer`, `shadow`, `scramble` and `gape` on to day 900 from the frozen commit, on the panel's seeds. Every long run repeats its panel tank's daily counts to day 400 and its hash at day 200. Scores are in [checks/long.txt](checks/long.txt).

| Arm | 10 of each form, every day 801 to 900 | Both forms present, every day 801 to 900 | Empty by day 900 | Generations (median) | Adult size of the large-mouthed form at day 900 |
|---|---|---|---|---|---|
| `veer` | 11 of 12 | 12 of 12 | 0 | 240 | 44 |
| `shadow` | 11 of 12 | 12 of 12 | 0 | 485 | 94 |
| `scramble` | 2 of 12 | 8 of 12 | 0 | 219 | 24 |
| `gape` | 4 of 12 | 4 of 12 | **8** | 487 in the four left | 92 |

By the sentences fixed beforehand:

- "The two forms lasted through as many generations as round 3's world had at day 400, and the race was still running." The count is right, 11 of 12 with none empty. **The sentence overstates the generations**: I had worked out that `veer` would reach 278 by day 870, and it reached 240, because lives got longer. The race half is as written: hunters were larger at day 900 than at day 800 in 9 of 12 tanks.
- "Credited to steering inherited down a line" (`scramble` 2 of 12). Read as before: a hunter does badly with the prey's steering. In ten `scramble` tanks the large-mouthed form fell under ten, and in four it was absent on some day.
- "Lasting does not need evolved steering" (`shadow` 11 of 12).

**What the eight empty `gape` tanks mean.** They emptied between days 412 and 872. The four `gape` tanks that were left had run through as many generations as `shadow` (487 and 485) and their hunters were as large (92 and 94), so a tank can go that far in the size race and keep both forms. That is a figure from the survivors only, and it does not show that the size race played no part in the eight that emptied. The difference between the arms is the steering rule: in `gape` a hunter swims straight at the nearest body its mouth fits, and a grown wide mouth smells no food at all; in `shadow` every body follows the smell of food and wanders. My guess is that a hunter told to close on its prey eats it out, and one that only happens upon it does not. It is a guess: this is a comparison across arms that I did not plan, the rule differs in those two ways at once, and the three arms without it share one set of twelve seeds. What was counted is 8 tanks of 12 empty against 0 of 12 in each of three other arms. The cause is open. The fork that would test the chase (round 3's rule with only the chase taken out, the food sense left as it is) is owed.

**What moved between day 400 and day 900 in `veer`,** which I did not ask of the long runs and report as seen:

- The over-40 mouth became the common hunter: a median of 24 against 8 in-between. In one tank (410) it never arrived.
- Small-mouthed bodies avoid larger ones more strongly: the mean weight went from −1.3 at day 200 to −2.0 at day 400 and −3.9 at day 900.
- The large-mouthed form's weight on smaller bodies rose from about 0 to about +1, and points up in 9 of 12 tanks, where it was 5 of 12 at day 200. The bar is 10. So pursuit may be coming, slowly, and claim 1 was asked at day 200.
- The dive holds: the large-mouthed weight on *up* is above the small-mouthed one in 12 of 12 tanks at day 900 (`shadow` 7 of 12).

**Limits.** These are the panel's twelve seeds again, looked at after the day-400 result was known. "Lasted on the panel's seeds" is what can be said. Whether `veer` holds at `shadow`'s 485 generations is not known.

## Round 3's rule on fresh seeds

`gape` is round 3's world exactly. On these twelve new seeds it held ten of both forms through days 300 to 400 in six. In four, the small-mouthed form fell to between 2 and 6 bodies and came back. In one, the hunters died out on day 319 and left 96 small-mouthed bodies, from which hunters arose again. In one, the small-mouthed form was gone by day 391 and four hunters were left starving. Run on, eight of the twelve were empty by day 900. Round 3 reported "arose, did not settle". On more seeds and more time, it is "arose, and mostly died out".

## Remains

`remains` steers by round 3's rule, like `gape`. A swallowed meal's leftover leaves as one particle of its own size, and the smell a body follows is that of the particles its mouth can take. Remains were eaten, and no class of mouth took half its matter from them, which is what the claim asked. In the seven tanks that kept their forms, remains were 5% to 8% of everything swallowed over days 300 to 400. The mouths too wide for particles took the most: 11% to 14% for the over-40 mouth and 13% to 31% for the in-between one, which was one to five bodies. In the other five tanks the small-mouthed form was gone between days 116 and 253, one to six in-between bodies were left, and no remains were eaten at all. Only four of twelve held ten of both forms, against six for `gape` on the same seeds. I made no claim about that and make none.

## Through the glass

Frames are in `docs/emergence/evidence/r04-veer/`. Seed 404 is the `veer` tank whose counts of the two forms at days 200 and 400 lie nearest the panel's medians, and every arm is shown on that seed. Two short films show `veer` and `shadow` at day 200.

What I saw, and the visual reviewer saw without the text:

- **`veer` looks like a stocked tank.** Bodies fill the water and the weed, a line of larger ones sits under the surface, and the loose food is nearly all eaten.
- **`shadow` and `gape` look like round 3.** Nearly every body is packed into the line under the surface, and long strands of uneaten food hang in mid-water below them.
- **Nothing on screen shows a chase or a flight**, in any arm. A still frame could not show one, and the numbers say there is none to show.
- **Who eats whom is almost invisible.** The red glow of a meal of bodies shows on a handful of bodies.

The reviewer's judgment on the cues, which I accept in full:

| What a viewer uses to tell the forms apart | What it is |
|---|---|
| Depth: a surface line against the lower water | Partly inherited (the weight on *up*). The straightness of the line is the ceiling of the water, which I supplied: `shadow` has the same line with no inherited depth |
| Length and bulk | Inherited adult size mixed with how much oil the body holds now. A young hunter looks like prey |
| Height of the head (the gape) | Inherited, and unreadable at this scale |
| Hue | Inherited, and does nothing. It matches form inside one tank only because each form is one family |
| Hollow belly, slim body, glow in the gut | Passing states |

- **Most misleading: hue reads as kind.** On seed 404 the hunters are purple and the prey green. On 412 the large bodies are green-striped and the prey pale blue. In `scramble` the whole tank is one magenta. Colour here is family, and a viewer comparing tanks will read it as species.
- **Most honest: where the food is.** Clear water with bodies among the plants is the dive, drawn directly. Hanging strands under a crowded surface is its absence.
- **The overlay I shipped showed the wrong number.** "Flee or follow" ringed every body by its weight on larger bodies, which hardly varies and which invites the reading the tables reject. After the reviews I changed it to "Dive or rise", the weight on *up*, which is the one the forms differ in. The frames named `-larger` were taken with the first overlay and are the ones the reviewer saw. The frames named `-dive` use the new one, and no reviewer has seen them. On seed 404 they show blue rings (dive) through the whole water in `veer` and orange ones (rise) along the surface in `shadow`. In `shadow` the ringed number does nothing: on that seed it has drifted upward, and the bodies are at the top because nothing takes them down.

Not done: the reviewer asked for a short fading trail behind each body, so that a chase could be seen if there were one. That belongs with the next world's drawing.

## What emerged, what is still supplied, what failed

**Emerged** (nothing in the rules states it):
- A dive for food by small-mouthed bodies, in every tank of three arms.
- The large-mouthed form not taking that dive (seen afterwards; needs confirming).
- A part of the prey out of the hunters' layer, as a side effect of the dive.
- A weak, consistent avoidance of larger bodies, with or without hunters, that protects a little.
- Weights on other bodies held near zero.

**Replaced:** round 3's steering rule (nearest thing that fits the mouth, else the smell of food if a particle fits, else wander) is gone from `veer`, `plain`, `shadow`, `scramble` and `no-prey`. The row of hunters under the surface is no longer told to be there. Taking the rule out cost nothing that I can find, and in the three arms run on without it no tank emptied (above, with its limits).

**Still supplied:** the five senses and what each reports, and that the sense of bodies is not tied to what a mouth can take; that steering is five numbers and a sum; that *up* and *roam* are single numbers with a large effect; the founders' habit of following food; the cost of thrust and the limit on it; the lift on every body and the flat ceiling of the water; that eating is by touch and by the fit rule; one size of particle; splitting in two at a set size; a body that can be food.

**Failed to appear:** pursuit by day 200 (leaning that way by day 900, short of the bar); flight from hunters as distinct from keeping clear of any larger body; any need for a sense of size; remains as a living; a settled coexistence. Also my own forecast on three of five counts.

## Limits

- Ten claims, no correction for their number.
- Everything under "What I did not predict", the count of twelve tanks for the deafened prey, the reading of `shadow` beside claim 8, and the run to day 900 were made after the tables were read.
- No test has an exact tie in a garden score as its fixture, which the code reviewer asked for. The scores are exact fractions and the reviewer recomputed claims 4 and 5 from them.
- Sol's third review of the code before the freeze asked for changes that were not reviewed again. They include the arithmetic of the garden scores. A rehearsal before and after gave the same numbers.
- `shadow` is a weak check on drift. It stayed under its bars, with 7 of 12 on claim 1 where `veer` had 5.
- Types are read from a line I drew (feeding gape 32).
