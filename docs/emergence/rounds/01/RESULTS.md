# Round 1 · Ballast · results

[Plan, written first](PLAN.md) · [Journal](../../JOURNAL.md) · [Open the tank](http://127.0.0.1:5391/ballast/) · Reviews: [science](review-science.md) · [code](review-code.md) · [eyes](review-eyes.md)

**Differentiation did not happen.** One kind of body, given bone that sinks and bites, ended as one bone type in every tank. All four pre-stated criteria were missed, including the one I expected to pass. Three independent reviews then cut back several of the positive claims in my first draft; this version reflects them.

## What happened in every tank

- In all 16 tanks a body bit another body (median day 3, latest day 11) and a body bit a leaf (median day 7, latest day 15). Founders can do neither.
- The population then settled near the sand: the inherited bone share ended near 6 sixteenths, bodies lived at 16% of the water's height, and the four foods were eaten in similar proportions in every tank.
- Plant mass fell to about half of what it is with no grazers (1,561 against 3,000) and the population fell from about 330 bodies to about 120.
- The inherited adult size (the oil at which a body splits) was still rising when the run ended: about 17 at day 10, 28 at day 90, and between 36 and 44 at day 208. Tanks followed to day 417 reached 46 to 51. The run is not at rest.

## Against the plan

| Criterion | Asked for | Found | |
|---|---|---|---|
| Differentiation | Diet guild excess at least 0.5, above `clone`, `standing` and `free` | 0.08. Not above `clone` (difference 0.01) or `free` (lower by 0.03). | Not met |
| Heredity | Cluster diet excess above `shuffle`; two distinct clusters in 10 seeds | Below `shuffle` by 0.009. Zero seeds. | Not met |
| Coexistence | Two clusters in 10 seeds; both invade when rare in 3 of 4 | 13 seeds, but they are neighbouring bins. No pair invades both ways. | Not met |
| Selection exists | Bone gene rises before the unread gene drifts, 13 of 16 | 11 of 16 | Not met |
| Failure condition | `evolve` equivalent to `clone` on diet excess | Triggered | Failed |

Two of these tests were poorly designed, and I say so without reading them the other way:

- **The selection test** compared two single births (the first newborn with three steps of bone against the first whose unread mark had moved three steps). It was missed. The better evidence that selection acted on bone is in the arms: where bone is nearly useless (`free`) the bone gene ends at 1.4, against 5.8 in `evolve`, and bone's spread among the living (0.75) is narrower than the unread mark's (1.29). The mark's own mean wandered by up to seven steps, so a shift in a mean is not evidence by itself.
- **The failure condition** used a margin of 0.15, wider than every diet excess observed (0.03 to 0.13). It would have triggered for almost any outcome. The differentiation criterion is the one that carries the verdict.

## Found afterwards, prompted by the visual review

None of this was a criterion. It is here because the frames showed something the summary numbers hid.

The visual reviewer, looking at day 208 of seed 101, saw "two kinds, bottom-dwellers and midwater swimmers". Colouring bodies by what they inherited showed that in that tank the eye was right: a light type (bone 4 to 5, 42 bodies, a quarter to two thirds of the way up, eating bloom and leaves and almost no flesh) and a heavy type (bone 7 to 9, 66 bodies, on the sand, eating scraps and 14 to 20% flesh). [Frame](../../evidence/r01-ballast/evolve-day208-types.jpg).

- At day 208 the bone gene had two separated peaks in **3 of 16** tanks (seeds 101, 103, 108). In the other 13 it had one. In all three the heavier peak lived lower and ate less bloom and more scraps and flesh. Only seed 101 has the clear picture described above; in 103 the heavy peak was 12 bodies.
- **It did not last.** Seeds 101, 103, 108 and 104 were run to day 417 and sampled every 52 days. Two peaks were present at three samples in a row in seed 101 (days 156 to 260, so at least 104 days), at two in seed 103, and at one in seed 108. In all four tanks one peak at bone 5 was all that remained by day 365.
- Across all tanks the bone gene and height are related (mean correlation -0.38), as rule 5 makes inevitable.

So two ways of living did appear together in a few tanks, for more than a hundred days in one of them, and then one displaced the other. That is a slow replacement, not coexistence. `posthoc.ts` and `posthoc-long.ts` reproduce it.

## What the controls say

- **Identical bodies score highest on the depth-and-type measure** (0.69 against 0.25). Clones spread through the water and eat whatever is at their depth, so knowing the eater tells you where it ate. That is position, not kind. It is a reason for caution about the 3.5 guilds measured in Shallows with the same instrument; Shallows itself was not retested here. From now on diet grouped by inherited type is the score that counts.
- **Parent-to-child inheritance was not needed to reach one best body.** `shuffle` reaches the same body and diet. This says nothing about worlds with more than one viable body, and a shuffled newborn still receives its parent's oil and bone.
- **Bone's weight is its main cost.** With weightless bone the population builds more bone (9.6), stays at 74% height and is smaller (72 bodies).
- **`ungated` holds 367 small bodies with adult size 11.** That arm both opens leaves to everyone and switches off body bites, so it cannot say which of the two keeps bodies small. I had written that being eaten drives size up. No arm isolates that.
- **Stirring the water changed nothing**, which fits depth not being a niche.
- **No mutual invasion.** Two of eight introductions grew. With five to eight invaders, one replicate each, boneless newcomers at random depths and a different tank seed per direction, nothing about direction can be read from it.

## What emerged, what is supplied, what failed

- **Selected within a range the rules supply**: the bone share (5.8, against 1.4 where bone is nearly useless) and the adult size (still rising). `standing`, which has variety but no mutation, reaches bone, grazing and predation too, so these are choices among bodies the rules already allow, not new behaviours.
- **Supplied**: what each body can eat (the bite rule is a step function of bone), where it rests (bone's weight), the steering rule, the plants, the water. Scrap eating is present with no evolution at all (31% of the clone diet).
- **Appeared without being asked for, and did not last**: two inherited types at different depths with different diets, clearly in one tank and more weakly in two others.
- **Failed**: more than one way of living that persists.

## Why: a hypothesis, not a result

A bony body can eat everything a boneless one can, plus leaves and flesh. The only thing it gives up is height in the water. So access is a ladder, and a ladder has one best rung for a given tank. The wildcard seat predicted this from there being a single resource chain. No arm varied what bone costs or added a second resource, so this is untested.

## Limits

- Sixteen seeds, one tank size, 208 tank days, and the tank was still changing. One bone type at day 208 or 417 does not rule out a later split.
- "One type" rests on fixed bins and on the bone gene's histogram. Minority specialists below 5% of intake would pass unseen.
- The size series tracks the inherited adult size; body mass was recorded only at the end. Flesh bites are counted whether or not the victim died. Scrap counts digestive waste and carrion together.
- The `shuffle` arm was rerun after a correction to its donor draw ([note in the plan](PLAN.md)). The first run is kept in `panel-0c303ae3.jsonl` and gave the same verdict.
- The replay hash covers positions, stores and genes, not velocities, bite cooldowns or particle ages. The model was left untouched after the panel; the next world's hash will cover them.
- The scripts behind the "found afterwards" section were written after the panel and have not had an independent code review yet.
- Other limits are listed in the plan's note from the second code review.

## Numbers

Reproduce with `node docs/emergence/tools/panel.mjs docs/emergence/rounds/01/run.ts out.jsonl` from commit `daf354c2`, then `deno run --no-lock --allow-read docs/emergence/rounds/01/analyze.ts`.

### Each arm, 16 seeds, last 28 tank days

| Arm | Died out | Bodies | Plant mass | Bone gene | Adult gene | Pace | Height | Bloom | Scrap | Leaf | Flesh |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `evolve` | 0 | 119 | 1561 | 5.8 | 40.1 | 3.9 | 0.16 | 28% | 35% | 28% | 9% |
| `clone` | 0 | 332 | 3000 | 0.0 | 16.0 | 4.0 | 0.91 | 69% | 31% | 0% | 0% |
| `standing` | 0 | 45 | 1818 | 7.9 | 107.0 | 2.6 | 0.14 | 40% | 30% | 28% | 3% |
| `shuffle` | 0 | 128 | 1568 | 7.0 | 33.7 | 4.2 | 0.14 | 27% | 36% | 27% | 11% |
| `weightless` | 0 | 72 | 1869 | 9.6 | 28.9 | 6.6 | 0.74 | 34% | 31% | 30% | 5% |
| `ungated` | 0 | 367 | 1529 | 7.1 | 10.7 | 6.8 | 0.24 | 34% | 32% | 34% | 0% |
| `free` | 0 | 284 | 1797 | 1.4 | 14.0 | 7.9 | 0.83 | 32% | 35% | 33% | 0% |
| `stirred` | 0 | 127 | 1552 | 6.1 | 37.6 | 3.8 | 0.17 | 28% | 34% | 28% | 9% |

### Differentiation scores (excess over the shuffled baseline; 0 means one guild)

| Arm | Type and depth | Diet only | Diet by genotype cluster | Seeds with 2+ distinct clusters | Looser count | 2+ clusters coexist | One cluster above 90% |
|---|---|---|---|---|---|---|---|
| `evolve` | 0.25 (0.23 to 0.28) | 0.08 (0.08 to 0.09) | 0.016 (0.011 to 0.021) | 0 | 0 | 13 | 2 |
| `clone` | 0.69 (0.67 to 0.71) | 0.08 (0.07 to 0.08) | 0.000 (0.000 to 0.000) | 0 | 0 | 0 | 16 |
| `standing` | 0.15 (0.09 to 0.24) | 0.05 (0.03 to 0.07) | 0.005 (0.000 to 0.015) | 0 | 1 | 2 | 14 |
| `shuffle` | 0.31 (0.29 to 0.33) | 0.11 (0.10 to 0.12) | 0.025 (0.020 to 0.029) | 0 | 2 | 16 | 0 |
| `weightless` | 0.50 (0.46 to 0.54) | 0.13 (0.12 to 0.14) | 0.003 (0.002 to 0.004) | 0 | 0 | 3 | 2 |
| `ungated` | 0.17 (0.16 to 0.18) | 0.03 (0.03 to 0.03) | 0.003 (0.002 to 0.003) | 0 | 0 | 13 | 0 |
| `free` | 0.55 (0.54 to 0.56) | 0.12 (0.11 to 0.12) | 0.001 (0.001 to 0.002) | 0 | 0 | 5 | 3 |
| `stirred` | 0.32 (0.29 to 0.34) | 0.08 (0.08 to 0.08) | 0.015 (0.011 to 0.019) | 0 | 0 | 14 | 0 |

### `evolve` minus each control, paired by seed (mean and 95% interval)

| Control | Type and depth | Diet only | Diet by genotype cluster |
|---|---|---|---|
| `clone` | -0.44 (-0.46 to -0.41) | 0.01 (-0.00 to 0.01) | 0.016 (0.011 to 0.021) |
| `standing` | 0.11 (0.00 to 0.18) | 0.04 (0.01 to 0.06) | 0.010 (-0.002 to 0.020) |
| `shuffle` | -0.05 (-0.09 to -0.02) | -0.03 (-0.04 to -0.01) | -0.009 (-0.016 to -0.001) |
| `weightless` | -0.24 (-0.28 to -0.21) | -0.05 (-0.06 to -0.04) | 0.013 (0.009 to 0.018) |
| `ungated` | 0.09 (0.06 to 0.11) | 0.05 (0.04 to 0.06) | 0.013 (0.009 to 0.019) |
| `free` | -0.29 (-0.32 to -0.27) | -0.03 (-0.04 to -0.03) | 0.014 (0.010 to 0.020) |
| `stirred` | -0.06 (-0.10 to -0.03) | 0.00 (-0.01 to 0.01) | 0.001 (-0.006 to 0.008) |

### Selection and firsts in `evolve`

- Bone gene rose three steps before the unread gene drifted three steps in **11 of 16** seeds (median day 5.5 against 10.5).
- First body bite: in 16 of 16 seeds, median day 3.3 (range 1.1 to 11.3). The biter's line was alive a season later in 13 of them.
- First leaf bite: in 16 of 16 seeds, median day 6.7 (range 3.1 to 15.2). The biter's line was alive a season later in 5 of them.
- Spread of each gene among the living at the end, in mutation steps squared: bone 0.75, adult size 0.62, pace 0.35, unread mark 1.29.
- Not a criterion, added after seeing the result: the bone gene's mean moved from 0 to between 5.1 and 6.8 across the 16 seeds, while the unread mark's mean stayed between 29.3 and 39.4 (it started at 32).
- Scramble: information between cluster and feeding depth was 0.037 nats before and 0.038 after.

### Mutual invasion (seeds 101 to 104)

| Seed | Resident (bone/adult/pace) | Invader | Residents | Placed | Invaders at days 5, 10, 15, 20 | Grew |
|---|---|---|---|---|---|---|
| 101 | 8/38/5 | 5/34/4 | 90 | 5 | 8, 28, 31, 31 | yes |
| 101 | 5/34/4 | 8/38/5 | 146 | 8 | 0, 0, 0, 0 | no |
| 102 | 5/44/4 | 6/46/4 | 112 | 6 | 0, 0, 0, 0 | no |
| 102 | 6/46/4 | 5/44/4 | 101 | 6 | 3, 3, 7, 12 | yes |
| 103 | 5/42/3 | 6/42/3 | 147 | 8 | 0, 0, 0, 0 | no |
| 103 | 6/42/3 | 5/42/3 | 146 | 8 | 5, 6, 7, 5 | no |
| 104 | 6/40/4 | 5/40/4 | 126 | 7 | 2, 3, 1, 5 | no |
| 104 | 5/40/4 | 6/40/4 | 120 | 6 | 0, 0, 0, 0 | no |

### Verdicts against the plan

- Differentiation (diet excess at least 0.5 and above `clone`, `standing` and `free`): **not met**. Mean 0.08; above clone false, standing true, free false.
- Heredity (cluster diet excess above `shuffle`, and 2+ distinct clusters in 10 seeds): **not met**. Above shuffle false; 0 seeds.
- Coexistence (2+ clusters in 10 seeds and both directions grow in 3 of 4): **not met**. 13 seeds; 0 of 4 invasions both ways.
- Selection exists (13 of 16): **not met**. 11 seeds.
- Failure conditions: **evolve is equivalent to clone on diet excess**.
