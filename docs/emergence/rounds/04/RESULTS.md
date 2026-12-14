# Round 4 · Veer · results

[Plan, written first](PLAN.md) · [All tables](tables.md) · [Looks made afterwards](checks/after.txt) · [Journal](../../JOURNAL.md) · [Open the tank](http://127.0.0.1:5391/veer/)

**I took out the rule that told a body where to swim and gave each body five inherited numbers to steer by. Hunters did not evolve to chase and prey did not evolve to flee from them. What evolved was where each form lives: the small-mouthed bodies dive into the food, and the large-mouthed ones stay up and roam. Of ten claims written before the panel, three were met, and two of those three mean less than their names.**

Both forms were present on every day from 300 to 400 in all twelve tanks. Under round 3's authored rule, on the same seeds, that held in six of twelve. Three things limit what that means.

1. **It is not evolved steering that makes the tanks last.** A control where no steering can evolve lasted in eleven of twelve.
2. **The tanks have not settled.** The wide mouth that ended round 3's tanks arrived late here and was still spreading at day 400. These tanks have also lived through half as many generations.
3. **The senses for other bodies may be useless as I wrote them.** A body feels the summed pull of every smaller body in range, which points at the middle of a crowd and at no one in particular. So "hunters do not learn to chase" is a result about this sense, not about hunters.

The panel ran from commit `496da627` on seeds 401 to 412, which nothing had run: seven arms, 84 tanks, 400 days each (200 for `no-prey`), plus 144 common gardens, 144 deafened copies and 12 still copies. No job failed. No tank died out. No failure condition written beforehand was met.

## What happened in every `veer` tank

- Founders were identical bodies that follow the smell of food and wander, and do not respond to other bodies at all (weights: food 6, smaller 0, larger 0, up 0, roam 4).
- **A body swallowed another within about a day**, and the first body with a mouth too wide for particles when grown was born between day 3 and day 43 (median 9).
- **Two forms by day 200 in all twelve tanks**: 136 to 235 small-mouthed bodies (median 203) and 33 to 81 large-mouthed (median 51).
- **The large-mouthed form here is round 3's in-between form.** Its feeding gape is 33 to 40: it sips particles while small and swallows bodies when grown. By matter, 60% of what it swallowed was bodies and 40% was particles. In round 3 this form was a stage that the over-40 mouth replaced by day 130. Here the over-40 mouth was absent at day 200 in eleven of twelve tanks.
- **Each form breeds true.** Over days 150 to 200, 32,839 of 33,130 births to small-mouthed parents were small-mouthed, and 4,835 of 4,888 births to large-mouthed parents were large-mouthed.
- **Every tank evolved a dive.** The weight on swimming up went from 0 to about −4 in small-mouthed bodies (the range is −8 to 8). They sit at a median height of 0.40, where 0 is the sand and 1 the surface. The large-mouthed sit at 0.74, and 375 of 632 of them were in the top seventh of the water.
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

Deafening small-mouthed bodies to larger ones did raise how often they were eaten in all twelve tanks, by 5% to 123%. The median was 9%, and four tanks reached the quarter I asked for. So the sense protects a little, consistently. That count of twelve is one I made afterwards.

**Claim 5 does not show that hunting pays.** In the garden, large-mouthed bodies given weights that nobody selected went from 960 bodies to 88 in twenty days, while those keeping their own went from 936 to 1,470. But the weights that won are close to zero (a mean size of 0.5 on smaller bodies), and the ones that lost are large (3.4), in either direction. A large weight makes a body swim hard at or away from the crowd, and thrust is paid for by its cube. The losers starved more and were eaten more. What this garden shows is that **responding strongly to other bodies costs more than it brings**, which agrees with claims 1 and 7 failing.

**Claim 8: what the credit covers.** By the rule written first, lasting is "credited to steering inherited down a line": 12 of 12 against 3 of 12 where each newborn takes its steering from a random body. Two things narrow that.

- `shadow`, where every body steers by the founder's weights for ever, lasted in 11 of 12. Evolved steering is not needed for the two forms to last. What `veer`, `plain` and `shadow` share, and `gape` lacks, is that no rule sends a hunter at its prey.
- In all nine `scramble` tanks that failed, it was the large-mouthed form that fell under ten, and no tank lost its small-mouthed form. `scramble` hands most hunters the steering of the commoner form: dive, and wander little. They were fewer than half as many (median 20 against 51 at day 200).

So what `scramble` shows is this: **a hunter needs a hunter's steering, and it gets it only from its own line.**

## What I did not predict: the forms differ in depth and roaming

Claim 3 looked for the two forms to differ in how they answer to each other. They did not. They differ in the two weights I thought of as background. This is a look made afterwards, at lists the panel already held.

| | Large-mouthed mean weight on *up* is above the small-mouthed mean | The same for *roam* |
|---|---|---|
| `veer`, day 200 | 10 of 12 tanks (median gap 2.5) | 12 of 12 (1.6) |
| `veer`, day 400 | 11 of 12 (2.5) | 12 of 12 (2.6) |
| `plain`, day 200 | 12 of 12 (3.1) | 12 of 12 (1.9) |
| `shadow`, day 200 (the weights do nothing) | 5 of 12 (−1.3) | 8 of 12 (1.2) |
| `scramble`, day 200 (the weights are shared) | 4 of 10 (0.0) | 6 of 10 (0.0) |

The small-mouthed form dives and stays with the food. The large-mouthed form stays higher and keeps moving. `plain` is a second set of twelve tanks under a slightly different rule, and it shows the same. I found this after reading the tables, so it is a lead and not a result: it needs its own claim on new seeds.

Diving is foraging, not escape. It evolved to the same depth in `no-prey` (weight −4.0). In `shadow`, where nobody can dive, 867 of 1,005 small-mouthed bodies sit in the top seventh of the water and uneaten food hangs below them.

The dive has a side effect. It takes most small-mouthed bodies away from the layer where the hunters are, and nothing in the rules says so. In `shadow` and `gape` nine tenths of swallows happen in the top seventh of the water. In `veer` it is 62%.

## Why hunters do not chase

- The weight on smaller bodies in large-mouthed bodies sits near zero and points either way (5 tanks up, 7 down; mean −0.1).
- Deafening hunters to smaller bodies changes what they swallow by nothing (0.94 to 1.12 times; median 1.00).
- Their thrust still points slightly toward the nearest narrower body (a cosine of 0.056, against 0.001 in `shadow` and 0.074 under round 3's pursuit rule). They get there by following the smell of food, which is where the small bodies are. With the food sense removed as well, they swallowed 0.73 times as much (median). I cannot separate the two halves of that, because these hunters also eat particles.

**The limit on this:** the sense I supplied adds up the pull of every narrower body within range. In a crowd that sum points at the crowd. It cannot single out the one body within reach, which round 3's rule did by name. A sense that reported the nearest body, or a few directions, might evolve into pursuit. This round does not test that.

## Has it settled? I do not think so

By the rule, claim 8 is met, and the plan says that then round 3's premise ("an ordered trait cannot give lasting kinds") "is wrong for this world". I do not accept that reading on this evidence.

- **The over-40 mouth is arriving.** It was absent in eleven of twelve tanks at day 200 and present in seven at day 400, where it made up 6% to 81% of the large-mouthed form. The median count went 0, 0, 1, 8 at days 250, 300, 350 and 400.
- **Hunters are still growing**: median adult size 28, 32, 33 and 36 at days 100 to 400, and larger at day 400 than at day 300 in nine of twelve tanks. In `gape` the same number went 36, 51, 64 and 70.
- **`shadow` shows where this may lead.** It ran the same race faster (adult size 67 by day 400, nearly every hunter over 40, 93% of their matter from bodies) and still held both forms in eleven of twelve.
- `veer` passed through 128 generations and `gape` through 278. Some of the calm is slowness.

Whether `veer` ends like `shadow` (both forms, bigger) or like `gape` (half the tanks losing a form) needs the tanks run on. That was not in the plan, and I have not run it. I ask the reviewers whether it should be.

## Round 3's rule on fresh seeds

`gape` is round 3's world exactly. On these twelve new seeds it held both forms through days 300 to 400 in six. In four, the small-mouthed form fell to between 2 and 6 bodies and came back. In one, the hunters died out on day 319 and left 96 small-mouthed bodies. In one, the small-mouthed form was gone by day 391 and four hunters were left starving. That agrees with round 3's reading ("arose, did not settle") and makes it firmer.

## Remains

Where a swallowed meal's leftover leaves as one particle of its own size, remains were 5% to 8% of everything swallowed and nobody lived on them. The in-between mouth took the most (13% to 31%, on one to five bodies). Five of the twelve tanks lost their small-mouthed form between days 116 and 253 and ended with one to six in-between bodies. Only four of twelve held both forms, against six for `gape` on the same seeds. I made no claim about that and make none.

## What emerged, what is still supplied, what failed

**Emerged** (nothing in the rules states it):
- A dive for food, in every tank of three arms.
- Two ways of steering, one for each form of mouth, held in each form's own line (seen afterwards; needs confirming).
- A part of the prey out of the hunters' layer, as a side effect of the dive.
- Indifference to other bodies: weights on them stay near zero because a strong response costs more than it brings.

**Replaced:** round 3's steering rule (nearest thing that fits the mouth, else the smell of food if a particle fits, else wander) is gone from `veer`, `plain`, `shadow`, `scramble` and `no-prey`. The row of hunters under the surface is no longer told to be there.

**Still supplied:** the five senses and what each reports; that steering is five numbers and a sum; the cost of thrust and the limit on it; that eating is by touch and by the fit rule; one size of particle; splitting in two at a set size; a body that can be food.

**Failed:** pursuit and flight as evolved responses; a sense of size mattering; remains as a living. Also my own forecast on three of five counts.

## Limits

- Ten claims, no correction for their number.
- Everything under "What I did not predict", the count of twelve tanks for the deafened prey, and the reading of `shadow` beside claim 8 were made after the tables were read.
- Sol's third review of the code before the freeze asked for changes that were not reviewed again. They include the arithmetic of the garden scores. A rehearsal before and after gave the same numbers.
- `shadow` is a weak check on drift. It stayed under its bars, with 7 of 12 on claim 1 where `veer` had 5.
- Types are read from a line I drew (feeding gape 32).
