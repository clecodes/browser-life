# Round 5 · Cling · tables · REHEARSAL on development seeds, not the panel

## Failure conditions

None met. 4 of 4 `cling` tanks reached generation 20. Empty at day 60: `cling` 0, `shadow` 0. In `shadow`, large mouths' mean `hold` was above small mouths' in 1 and below in 1 of 2 tanks scored (fewer than 8: no bar).

Made by `analyze.ts` from `rehearsal4.jsonl`. Seeds 1 to 4. Long arms run to median generation 20 (limit day 150, and never less than day 60); short arms to day 60. The late window is each tank's own days from median generation 18 to 20. The early window is days 45 to 60. Source: `8b89fc7824661b158a867caa06cc332ab9c96266+changed:64f07e83b435`.

## Verdicts

| # | Claim | Result | Verdict |
|---|---|---|---|
| **P** | Within the small-mouthed form, a lineage comes to live by holding beside one that does not | Late window: both conditions in 0 of 4 `cling` tanks (8 asked; the daily count alone in 0, children taking the parent's class alone in 0). Early window against `scramble`: 0 of 4 against 0 of 4; they disagree on 0 seeds, 0 to 0 (fewer than 5 disagree: no claim) | **not met** |
| S1 | Attachment is selected: mean `hold` in `cling` above `shadow` | Day 60: above in 2 of 4 (fewer than 8 scored: no claim); below in 2. Late window: above in 2 of 4 (fewer than 8 scored: no claim); below in 2 | not shown |
| S1b | Biting is selected beyond riding: `cling` above `ride` | Late window: above in 2 of 4 (fewer than 8 scored: no claim); below in 2 | not met |
| S2 | Holds spare the host | In 0 of 0 tanks scored (those that reached the late window with fewer than 30 followed hosts are left out), the hosts' share alive a day on was at least three quarters of their pairs' (fewer than 8 scored: no claim) | no claim |
| S3 | Holding, not biting alone, makes the class: P's daily count in `cling` against `nip` | 0 of 4 against 1 of 4; they disagree on 1 seeds, 0 to 1 (fewer than 5 disagree: no claim) | no claim |
| S4 | Riding pays with nothing taken: `ride` above `shadow` | Late window: above in 3 of 4 (fewer than 8 scored: no claim); below in 1 | not met |
| D | In `shadow` at day 30, large mouths' number for *up* is above small mouths' | 4 of 4 (fewer than 8 scored: no claim) of the tanks with 10 of each | no claim |

On the premise that one supplied food gives at most two ways of living: not contradicted here, which is less than confirmed. Round 6 goes to foods.

## P, tank by tank

Small-mouthed bodies only. A body's class is set once, when it first divides or when it dies: biter if half or more of what it had kept came from mouthfuls off bodies, non-biter if under a tenth, mixed between, unclassed under 8 units.

| Seed | Late window (days) | Fewest biters on a day | Fewest non-biters | Classed children of biters: took the class | Of non-biters | Both conditions | Early window: `cling` | `scramble` |
|---|---|---|---|---|---|---|---|---|
| 1 | 10 to 11 | 0 | 163 | 0 of 0 | 120 of 121 (99%) | no | no | no |
| 2 | 13 to 16 | 0 | 192 | 0 of 0 | 213 of 216 (99%) | no | no | no |
| 3 | 11 to 12 | 0 | 175 | 0 of 0 | 137 of 141 (97%) | no | no | no |
| 4 | 14 to 15 | 0 | 155 | 0 of 0 | 64 of 69 (93%) | no | no | no |

The same two conditions in every arm, and what the classes looked like on the last day of each window (small mouths: biters / non-biters / mixed / unclassed; medians over tanks).

| Arm | Early window: tanks meeting the daily count | Meeting both | Day 60 census | Late window: daily count | Both | Census at its end |
|---|---|---|---|---|---|---|
| `cling` | 0 | 0 | 1 / 168 / 4 / 67 | 0 | 0 | 0 / 170 / 2 / 95 |
| `shadow` | 0 | 0 | 0 / 163 / 0 / 71 | 0 | 0 | 0 / 190 / 0 / 93 |
| `nip` | 0 | 0 | 1 / 197 / 12 / 72 | 1 | 0 | 1 / 170 / 2 / 72 |
| `ride` | 0 | 0 | 0 / 174 / 0 / 65 | 0 | 0 | 0 / 154 / 0 / 67 |
| `scramble` | 0 | 0 | 1 / 177 / 4 / 54 | not run | |  |
| `any` | 0 | 0 | 32 / 20 / 45 / 61 | not run | |  |
| `weed` | 1 | 0 | 13 / 216 / 38 / 85 | not run | |  |

Children over every form, pooled over tanks: of the classed children of biters, how many were biters; of non-biters, non-biters. Not scored.

| Arm | Early window: children of biters | Of non-biters | Late window: children of biters | Of non-biters |
|---|---|---|---|---|
| `cling` | 4 of 19 (21%) | 2841 of 2953 (96%) | 0 of 0 | 598 of 611 (98%) |
| `shadow` | 0 of 0 | 3418 of 3418 (100%) | 0 of 0 | 909 of 909 (100%) |
| `nip` | 1 of 5 (20%) | 2929 of 3017 (97%) | 1 of 3 (33%) | 1040 of 1071 (97%) |
| `ride` | 0 of 0 | 3397 of 3397 (100%) | 0 of 0 | 846 of 846 (100%) |
| `scramble` | 2 of 4 (50%) | 3115 of 3221 (97%) | not run |  |
| `any` | 2807 of 5718 (49%) | 710 of 2433 (29%) | not run |  |
| `weed` | 21 of 98 (21%) | 2459 of 2751 (89%) | not run |  |

Where a body's first hold was, by the class that body came to have (pooled over tanks, holds begun in the window; a body whose class was never set is left out). Diet can pass down by place: a child is born beside what its parent holds. Every arm is read over the early window, the days P's comparison with `scramble` uses; the long arms are read again over the late window.

| Window | Arm | Biters: first holds | On what the parent held at its birth | On the parent | Non-biters: first holds | On what the parent held | On the parent |
|---|---|---|---|---|---|---|---|
| Early | `cling` | 22 | 0 (0%) | 2 (9%) | 237 | 0 (0%) | 2 (1%) |
| Early | `shadow` | 0 | none | none | 0 | none | none |
| Early | `nip` | 0 | none | none | 0 | none | none |
| Early | `ride` | 0 | none | none | 792 | 0 (0%) | 13 (2%) |
| Early | `scramble` | 17 | 0 (0%) | 3 (18%) | 211 | 0 (0%) | 2 (1%) |
| Early | `any` | 6130 | 239 (4%) | 3387 (55%) | 1273 | 5 (0%) | 81 (6%) |
| Early | `weed` | 142 | 1 (1%) | 14 (10%) | 581 | 0 (0%) | 5 (1%) |
| Late | `cling` | 5 | 0 (0%) | 0 (0%) | 48 | 0 (0%) | 0 (0%) |
| Late | `shadow` | 0 | none | none | 0 | none | none |
| Late | `nip` | 0 | none | none | 0 | none | none |
| Late | `ride` | 0 | none | none | 236 | 0 (0%) | 3 (1%) |

## The inherited number

Mean `hold` over all bodies of a tank (0 to 8; founders 0). Each row is one seed.

| Seed | Day 60: `cling` | `shadow` | `nip` | `ride` | `scramble` | `any` | `weed` | Late window: `cling` | `shadow` | `nip` | `ride` |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 0.96 | 0.66 | 0.18 | 0.31 | 0.52 | 4.84 | 3.02 | 0.10 | 0.21 | 0.72 | 0.09 |
| 2 | 0.20 | 0.22 | 0.55 | 3.09 | 1.08 | 6.66 | 1.15 | 0.13 | 0.09 | 0.26 | 1.58 |
| 3 | 0.24 | 0.95 | 0.58 | 1.88 | 0.53 | 7.54 | 2.01 | 0.11 | 0.13 | 0.14 | 0.35 |
| 4 | 1.85 | 0.98 | 2.19 | 1.13 | 1.16 | 5.93 | 7.93 | 1.19 | 0.09 | 0.93 | 0.39 |
| median | 0.60 | 0.81 | 0.57 | 1.50 | 0.81 | 6.30 | 2.52 | 0.12 | 0.11 | 0.49 | 0.37 |

By form, over the late window (medians over the tanks that have both forms on every day of it):

| Arm | Small mouths | Large mouths | Tanks |
|---|---|---|---|
| `cling` | 0.13 | 0.20 | 4 |
| `shadow` | 0.12 | 0.09 | 2 |
| `nip` | 0.49 | 0.31 | 4 |
| `ride` | 0.33 | 0.65 | 4 |

## When each tank got there

The day the median generation first reached 20 (limit day 150), and the day a tank emptied.

| Seed | `cling` | `shadow` | `nip` | `ride` |
|---|---|---|---|---|
| 1 | day 11 | day 11 | day 18 | day 12 |
| 2 | day 16 | day 16 | day 17 | day 20 |
| 3 | day 12 | day 12 | day 16 | day 13 |
| 4 | day 15 | day 20 | day 20 | day 15 |

| Arm | Reached generation 20 | Empty by day 60 | Empty by the end | Lasting: 10 of each of Veer's forms on every day of the late window | The same over the early window |
|---|---|---|---|---|---|
| `cling` | 4 of 4 | 0 | 0 | 3 of 4 | 3 of 4 |
| `shadow` | 4 of 4 | 0 | 0 | 2 of 4 | 4 of 4 |
| `nip` | 4 of 4 | 0 | 0 | 4 of 4 | 4 of 4 |
| `ride` | 4 of 4 | 0 | 0 | 3 of 4 | 4 of 4 |
| `scramble` | not run | 0 | 0 | not run | 4 of 4 |
| `any` | not run | 0 | 0 | not run | 4 of 4 |
| `weed` | not run | 0 | 0 | not run | 1 of 4 |

## Holds

Holds on bodies, pooled over tanks, in each arm's scored window (late for the long arms, early for the others). Oil saved is what a holder's own steering would have cost it while it held, in expectation.

| Arm | Holds ended | Median hold of the tank means (ticks) | Mouthfuls per hold | Oil torn per hold | Oil saved per hold | Ended: let go | Holder died | Host starved | Host swallowed | Host drained | Host gone, unnamed |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `cling` | 197 | 2 | 1.04 | 1.41 | 0.02 | 99% | 1% | 0% | 0% | 1% | 0% |
| `shadow` | 0 | none | none | none | none | none | none | none | none | none | none |
| `nip` | 0 | none | none | none | none | none | none | none | none | none | none |
| `ride` | 1849 | 1 | 0.00 | 0.00 | 0.01 | 99% | 1% | 0% | 0% | 0% | 0% |
| `scramble` | 2096 | 4 | 1.01 | 1.26 | 0.02 | 99% | 1% | 0% | 0% | 0% | 0% |
| `any` | 48176 | 32 | 1.88 | 5.50 | 0.23 | 21% | 2% | 1% | 21% | 54% | 0% |
| `weed` | 9713 | 5 | 0.97 | 1.13 | 0.06 | 90% | 6% | 1% | 0% | 3% | 0% |

Holds on leaves in `weed`, early window, pooled, kept apart from the holds on bodies above: 7018 ended; 45.68 ticks each on average; 1.80 mouthfuls, 4.33 oil torn and 0.21 oil saved per hold; ended by letting go 100%, by the holder dying 0%, otherwise 0%.

Which form holds which (holds ended in the scored window, pooled): holder → host.

| Arm | Small → small | Small → large | Large → small | Large → large | Share of bodies that are large-mouthed |
|---|---|---|---|---|---|
| `cling` | 135 | 62 | 0 | 0 | 8% |
| `shadow` | 0 | 0 | 0 | 0 | 10% |
| `nip` | 0 | 0 | 0 | 0 | 14% |
| `ride` | 1307 | 540 | 0 | 2 | 20% |
| `scramble` | 1496 | 592 | 0 | 8 | 15% |
| `any` | 34886 | 3475 | 3817 | 5998 | 27% |
| `weed` | 8316 | 1393 | 0 | 4 | 4% |

Mouthfuls off bodies per body-day, and the share of all oil swallowed that was mouthfuls off bodies, in the scored window (median over tanks).

| Arm | Mouthfuls per body-day | Share of oil swallowed: mouthfuls off bodies | Bodies swallowed whole | Leaf |
|---|---|---|---|---|
| `cling` | 0.04 | 1% | 16% | 0% |
| `shadow` | 0.00 | 0% | 19% | 0% |
| `nip` | 0.05 | 1% | 14% | 0% |
| `ride` | 0.00 | 0% | 20% | 0% |
| `scramble` | 0.04 | 1% | 19% | 0% |
| `any` | 4.99 | 42% | 8% | 0% |
| `weed` | 0.37 | 7% | 8% | 20% |

Who is bitten. Of the oil small-mouthed biters tore from bodies of any form in the scored window, the share from each class of body (classes by what a body has kept so far), pooled over tanks; and the number of tanks where more than half came from biters.

| Arm | From biters | From non-biters | From mixed | From unclassed | Tanks over half from biters |
|---|---|---|---|---|---|
| `cling` | 0% | 58% | 0% | 42% | 0 |
| `shadow` | none | none | none | none | 0 |
| `nip` | 10% | 56% | 14% | 20% | 0 |
| `ride` | none | none | none | none | 0 |
| `scramble` | 5% | 83% | 2% | 10% | 0 |
| `any` | 21% | 9% | 26% | 44% | 0 |
| `weed` | 6% | 64% | 14% | 16% | 0 |

## S2: what became of a host

One hold in 16 had its host followed for a day beside the unheld body of the same form whose oil was nearest. `cling`, late window.

| Seed | Hosts followed | Host alive or divided a day on | Its pair | Three quarters of the pair's share reached |
|---|---|---|---|---|
| 1 | 0 | none | none | not scored (fewer than 30) |
| 2 | 5 | 80% | 100% | not scored (fewer than 30) |
| 3 | 3 | 100% | 67% | not scored (fewer than 30) |
| 4 | 9 | 100% | 100% | not scored (fewer than 30) |

`any`, early window, pooled: 2838 hosts followed; 4% alive or divided a day on, against 24% of their pairs.

## Clumps

Share of bodies holding or held, and holding on to a host that has three or more holders, over the scored window (median over tanks; and the number of tanks where more than half were holding or held).

| Arm | Holding or held | On a host with three or more holders | Tanks over half |
|---|---|---|---|
| `cling` | 0% | 0% | 0 |
| `shadow` | 0% | 0% | 0 |
| `nip` | 0% | 0% | 0 |
| `ride` | 0% | 0% | 0 |
| `scramble` | 0% | 0% | 0 |
| `any` | 19% | 0% | 0 |
| `weed` | 1% | 0% | 0 |

## D: the dive, owed from round 4

`shadow` at day 30: mean inherited number for *up* in each form, and how many bodies of each.

| Seed | Small mouths | Large mouths | Bodies | Large above small |
|---|---|---|---|---|
| 1 | -3.83 | -0.30 | 254 / 100 | yes |
| 2 | -3.27 | -2.15 | 261 / 48 | yes |
| 3 | -4.00 | 0.81 | 308 / 58 | yes |
| 4 | -4.02 | -1.03 | 246 / 73 | yes |

Median height of each form at day 30 (0 the sand, 1 the surface; median over tanks; not claimed):

| Arm | Small mouths | Large mouths |
|---|---|---|
| `cling` | 0.48 | 0.98 |
| `shadow` | 0.41 | 0.98 |
| `nip` | 0.44 | 0.98 |
| `ride` | 0.37 | 0.98 |
| `scramble` | 0.38 | 0.98 |
| `any` | 0.48 | 0.31 |
| `weed` | 0.51 | 0.98 |

## Read, not claimed

- **`any`** (early window): P's daily count met in 0 of 4 tanks; the mixed class the largest in 4. Reading: **with the line out of the way, everybody bites a little**.
- **`weed`** (early window): at least 10 grazers on every day in 3 of 4 tanks. Reading: **grazing is not shown**. Holds on leaves ended in the window, pooled: 7018. Whether grazers are a class apart, by the three-quarters rule and not claimed: met for both parent classes in 0 of 4 tanks; pooled over tanks, of 683 classed children of grazers, 117 (17%) took the class; of 1347 classed children of non-grazers, 986 (73%) took the class.
- **Clumps**: more than half of all bodies holding or held over the late window in 0 of 4 `cling` tanks.
- **Lasting**: 10 of each of Veer's forms on every day of the late window, `shadow` against `cling`: 2 of 4 against 3 of 4; they disagree on 3 seeds, 1 to 2 (fewer than 5 disagree: no claim). Reading: **not shown to cost the tank a form**. Large-mouthed children born to small-mouthed parents by day 60, all tanks: `cling` 26, `shadow` 34. Round 4's `veer` kept 10 of each form in 11 of 12 tanks.
- **Which form is held**: table above.
