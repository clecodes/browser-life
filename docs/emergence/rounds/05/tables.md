# Round 5 · Cling · tables

## Failure conditions

None met. 12 of 12 `cling` tanks reached generation 500. Empty at day 400: `cling` 0, `shadow` 0. In `shadow`, large mouths' mean `hold` was above small mouths' in 6 and below in 5 of 11 tanks scored (bar 9).

Made by `analyze.ts` from `panel.jsonl`. Seeds 501 to 512. Long arms run to median generation 500 (limit day 2400, and never less than day 400); short arms to day 400. The late window is each tank's own days from median generation 450 to 500. The early window is days 300 to 400. Source: `22681c9de0f25c66fc79a6d2c6415f8452c3d949`.

## Verdicts

| # | Claim | Result | Verdict |
|---|---|---|---|
| **P** | Within the small-mouthed form, a lineage comes to live by holding beside one that does not | Late window: both conditions in 0 of 12 `cling` tanks (8 asked; the daily count alone in 0, children taking the parent's class alone in 0). Early window against `scramble`: 0 of 12 against 0 of 12; they disagree on 0 seeds, 0 to 0 (fewer than 5 disagree: no claim) | **not met** |
| S1 | Attachment is selected: mean `hold` in `cling` above `shadow` | Day 400: above in 9 of 12, bar 10; below in 2. Late window: above in 10 of 12, bar 10; below in 1 | not shown (met on one of the two readings) |
| S1b | Biting is selected beyond riding: `cling` above `ride` | Late window: above in 12 of 12, bar 10; below in 0 | met |
| S2 | Holds spare the host | In 4 of 12 tanks scored (those that reached the late window with fewer than 30 followed hosts are left out), the hosts' share alive a day on was at least three quarters of their pairs', bar 10 | not met |
| S3 | Holding, not biting alone, makes the class: P's daily count in `cling` against `nip` | 0 of 12 against 0 of 12; they disagree on 0 seeds, 0 to 0 (fewer than 5 disagree: no claim) | no claim |
| S4 | Riding pays with nothing taken: `ride` above `shadow` | Late window: above in 3 of 12, bar 10; below in 8 | not met |
| D | In `shadow` at day 200, large mouths' number for *up* is above small mouths' | 12 of 12, bar 10 of the tanks with 10 of each | met |

On the premise that one supplied food gives at most two ways of living: not contradicted here, which is less than confirmed. Round 6 goes to foods.

## P, tank by tank

Small-mouthed bodies only. A body's class is set once, when it first divides or when it dies: biter if half or more of what it had kept came from mouthfuls off bodies, non-biter if under a tenth, mixed between, unclassed under 8 units.

| Seed | Late window (days) | Fewest biters on a day | Fewest non-biters | Classed children of biters: took the class | Of non-biters | Both conditions | Early window: `cling` | `scramble` |
|---|---|---|---|---|---|---|---|---|
| 501 | 1433 to 1627 | 0 | 172 | 25 of 142 (18%) | 8073 of 8289 (97%) | no | no | no |
| 502 | 1356 to 1458 | 0 | 230 | 6 of 69 (9%) | 4493 of 4652 (97%) | no | no | no |
| 503 | 1216 to 1370 | 0 | 244 | 25 of 70 (36%) | 6187 of 6333 (98%) | no | no | no |
| 504 | 1208 to 1373 | 0 | 244 | 23 of 70 (33%) | 6432 of 6579 (98%) | no | no | no |
| 505 | 1259 to 1443 | 0 | 221 | 30 of 118 (25%) | 7177 of 7375 (97%) | no | no | no |
| 506 | 1279 to 1442 | 0 | 215 | 72 of 194 (37%) | 6405 of 6634 (97%) | no | no | no |
| 507 | 1240 to 1359 | 0 | 213 | 7 of 68 (10%) | 4686 of 4855 (97%) | no | no | no |
| 508 | 1352 to 1467 | 0 | 101 | 76 of 275 (28%) | 3548 of 4311 (82%) | no | no | no |
| 509 | 1385 to 1544 | 0 | 195 | 30 of 90 (33%) | 6146 of 6339 (97%) | no | no | no |
| 510 | 1355 to 1486 | 0 | 243 | 36 of 134 (27%) | 5279 of 5472 (96%) | no | no | no |
| 511 | 1183 to 1345 | 0 | 237 | 20 of 103 (19%) | 6472 of 6735 (96%) | no | no | no |
| 512 | 1529 to 1743 | 0 | 249 | 13 of 71 (18%) | 8170 of 8364 (98%) | no | no | no |

The same two conditions in every arm, and what the classes looked like on the last day of each window (small mouths: biters / non-biters / mixed / unclassed; medians over tanks).

| Arm | Early window: tanks meeting the daily count | Meeting both | Day 400 census | Late window: daily count | Both | Census at its end |
|---|---|---|---|---|---|---|
| `cling` | 0 | 0 | 3 / 220 / 8 / 90 | 0 | 0 | 6 / 285 / 11 / 191 |
| `shadow` | 0 | 0 | 0 / 171 / 0 / 44 | 0 | 0 | 0 / 173 / 0 / 54 |
| `nip` | 0 | 0 | 2 / 183 / 15 / 57 | 0 | 0 | 5 / 170 / 43 / 84 |
| `ride` | 0 | 0 | 0 / 167 / 0 / 45 | 0 | 0 | 0 / 173 / 0 / 58 |
| `scramble` | 0 | 0 | 3 / 264 / 21 / 173 | not run | |  |
| `any` | 1 | 0 | 18 / 18 / 42 / 112 | not run | |  |
| `weed` | 2 | 0 | 5 / 161 / 12 / 148 | not run | |  |

Children over every form, pooled over tanks: of the classed children of biters, how many were biters; of non-biters, non-biters. Not scored.

| Arm | Early window: children of biters | Of non-biters | Late window: children of biters | Of non-biters |
|---|---|---|---|---|
| `cling` | 230 of 870 (26%) | 43382 of 46551 (93%) | 363 of 1404 (26%) | 73250 of 76122 (96%) |
| `shadow` | 0 of 0 | 47972 of 47972 (100%) | 0 of 0 | 94853 of 94853 (100%) |
| `nip` | 143 of 440 (33%) | 38097 of 42227 (90%) | 182 of 475 (38%) | 57830 of 64075 (90%) |
| `ride` | 0 of 0 | 48222 of 48222 (100%) | 0 of 0 | 89903 of 89903 (100%) |
| `scramble` | 293 of 1474 (20%) | 43487 of 47885 (91%) | not run |  |
| `any` | 16383 of 41302 (40%) | 7737 of 23065 (34%) | not run |  |
| `weed` | 451 of 1681 (27%) | 34217 of 38772 (88%) | not run |  |

Where a body's first hold was, by the class that body came to have (pooled over tanks, holds begun in the window; a body whose class was never set is left out). Diet can pass down by place: a child is born beside what its parent holds. Every arm is read over the early window, the days P's comparison with `scramble` uses; the long arms are read again over the late window.

| Window | Arm | Biters: first holds | On what the parent held at its birth | On the parent | Non-biters: first holds | On what the parent held | On the parent |
|---|---|---|---|---|---|---|---|
| Early | `cling` | 1600 | 28 (2%) | 141 (9%) | 7133 | 3 (0%) | 91 (1%) |
| Early | `shadow` | 0 | none | none | 0 | none | none |
| Early | `nip` | 0 | none | none | 0 | none | none |
| Early | `ride` | 0 | none | none | 4036 | 0 (0%) | 26 (1%) |
| Early | `scramble` | 2276 | 40 (2%) | 126 (6%) | 10164 | 4 (0%) | 124 (1%) |
| Early | `any` | 47600 | 2010 (4%) | 27917 (59%) | 12615 | 45 (0%) | 512 (4%) |
| Early | `weed` | 4137 | 41 (1%) | 70 (2%) | 4039 | 0 (0%) | 4 (0%) |
| Late | `cling` | 2686 | 22 (1%) | 69 (3%) | 8160 | 1 (0%) | 50 (1%) |
| Late | `shadow` | 0 | none | none | 0 | none | none |
| Late | `nip` | 0 | none | none | 0 | none | none |
| Late | `ride` | 0 | none | none | 9991 | 1 (0%) | 162 (2%) |

## The inherited number

Mean `hold` over all bodies of a tank (0 to 8; founders 0). Each row is one seed.

| Seed | Day 400: `cling` | `shadow` | `nip` | `ride` | `scramble` | `any` | `weed` | Late window: `cling` | `shadow` | `nip` | `ride` |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 501 | 2.91 | 1.23 | 1.94 | 4.20 | 4.71 | 4.24 | 7.97 | 5.95 | 4.24 | 3.31 | 1.18 |
| 502 | 1.46 | 1.82 | 0.86 | 3.30 | 4.14 | 7.01 | 7.95 | 5.99 | none | 4.75 | 2.46 |
| 503 | 1.07 | 1.52 | 3.75 | 0.38 | 5.31 | 7.61 | 7.96 | 6.76 | 1.75 | 5.88 | 1.47 |
| 504 | 1.96 | 1.40 | 2.09 | 0.87 | 3.54 | 5.25 | 7.96 | 6.13 | 2.48 | none | 3.40 |
| 505 | 5.41 | 1.39 | 0.92 | 3.08 | 5.63 | 4.78 | 7.96 | 4.60 | 3.87 | 7.31 | 1.14 |
| 506 | 6.98 | 1.25 | 2.04 | 0.72 | 4.19 | 7.56 | 7.94 | 7.27 | 3.52 | 3.62 | 0.98 |
| 507 | 0.80 | 2.32 | 2.96 | 1.34 | 3.23 | 7.48 | 7.96 | 6.36 | 0.82 | 6.23 | 1.23 |
| 508 | 4.47 | 1.71 | 1.89 | 0.74 | 3.97 | 7.20 | 7.94 | 4.41 | 5.48 | 6.55 | 1.21 |
| 509 | 3.64 | 3.17 | 1.25 | 2.43 | 3.06 | 7.17 | 7.95 | 5.98 | 3.11 | none | 1.09 |
| 510 | 3.22 | 1.47 | 1.95 | 0.85 | 3.77 | 6.78 | 7.92 | 5.91 | 1.39 | 3.49 | 1.78 |
| 511 | 4.74 | 1.36 | 4.50 | 3.48 | 5.28 | 7.19 | 7.96 | 5.89 | 2.40 | 5.35 | 1.25 |
| 512 | 2.15 | 2.09 | 4.82 | 1.75 | 3.21 | 7.52 | 7.94 | 6.52 | 1.57 | 6.10 | 1.44 |
| median | 3.07 | 1.50 | 1.99 | 1.55 | 4.06 | 7.18 | 7.95 | 5.98 | 2.48 | 5.61 | 1.24 |

By form, over the late window (medians over the tanks that have both forms on every day of it):

| Arm | Small mouths | Large mouths | Tanks |
|---|---|---|---|
| `cling` | none | none | 0 |
| `shadow` | 2.48 | 2.45 | 11 |
| `nip` | 5.55 | 5.10 | 7 |
| `ride` | 1.22 | 2.68 | 12 |

## When each tank got there

The day the median generation first reached 500 (limit day 2400), and the day a tank emptied.

| Seed | `cling` | `shadow` | `nip` | `ride` |
|---|---|---|---|---|
| 501 | day 1627 | day 1729 | day 1827 | day 1813 |
| 502 | day 1458 | not reached (generation 437) | day 1351 | day 1767 |
| 503 | day 1370 | day 1787 | day 1331 | day 2154 |
| 504 | day 1373 | day 1877 | not reached (generation 92) | day 1924 |
| 505 | day 1443 | day 2012 | day 1795 | day 1855 |
| 506 | day 1442 | day 2000 | day 1360 | day 1842 |
| 507 | day 1359 | day 1954 | day 1646 | day 1947 |
| 508 | day 1467 | day 1816 | day 1762 | day 1912 |
| 509 | day 1544 | day 1958 | not reached (generation 281) | day 1780 |
| 510 | day 1486 | day 2048 | day 1351 | day 1777 |
| 511 | day 1345 | day 1999 | day 1901 | day 1824 |
| 512 | day 1743 | day 2279 | day 1165 | day 1879 |

| Arm | Reached generation 500 | Empty by day 400 | Empty by the end | Lasting: 10 of each of Veer's forms on every day of the late window | The same over the early window |
|---|---|---|---|---|---|
| `cling` | 12 of 12 | 0 | 0 | 0 of 12 | 1 of 12 |
| `shadow` | 11 of 12 | 0 | 0 | 9 of 12 | 12 of 12 |
| `nip` | 10 of 12 | 0 | 0 | 5 of 12 | 4 of 12 |
| `ride` | 12 of 12 | 0 | 0 | 11 of 12 | 12 of 12 |
| `scramble` | not run | 0 | 0 | not run | 0 of 12 |
| `any` | not run | 0 | 0 | not run | 11 of 12 |
| `weed` | not run | 0 | 0 | not run | 0 of 12 |

## Holds

Holds on bodies, pooled over tanks, in each arm's scored window (late for the long arms, early for the others). Oil saved is what a holder's own steering would have cost it while it held, in expectation.

| Arm | Holds ended | Median hold of the tank means (ticks) | Mouthfuls per hold | Oil torn per hold | Oil saved per hold | Ended: let go | Holder died | Host starved | Host swallowed | Host drained | Host gone, unnamed |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `cling` | 125687 | 92 | 1.00 | 1.26 | 0.07 | 78% | 11% | 1% | 1% | 9% | 0% |
| `shadow` | 0 | none | none | none | none | none | none | none | none | none | none |
| `nip` | 0 | none | none | none | none | none | none | none | none | none | none |
| `ride` | 24739 | 7 | 0.00 | 0.00 | 0.05 | 95% | 5% | 0% | 0% | 0% | 0% |
| `scramble` | 225044 | 14 | 0.68 | 0.82 | 0.03 | 95% | 3% | 0% | 0% | 2% | 0% |
| `any` | 663594 | 36 | 1.80 | 4.66 | 0.16 | 21% | 3% | 1% | 23% | 52% | 0% |
| `weed` | 49802 | 229 | 2.82 | 3.71 | 0.32 | 12% | 36% | 5% | 5% | 42% | 0% |

Holds on leaves in `weed`, early window, pooled, kept apart from the holds on bodies above: 464 ended; 63294.28 ticks each on average; 693.33 mouthfuls, 996.42 oil torn and 223.98 oil saved per hold; ended by letting go 7%, by the holder dying 93%, otherwise 0%.

Which form holds which (holds ended in the scored window, pooled): holder → host.

| Arm | Small → small | Small → large | Large → small | Large → large | Share of bodies that are large-mouthed |
|---|---|---|---|---|---|
| `cling` | 125269 | 415 | 2 | 1 | 0% |
| `shadow` | 0 | 0 | 0 | 0 | 11% |
| `nip` | 0 | 0 | 0 | 0 | 8% |
| `ride` | 13808 | 10785 | 1 | 145 | 11% |
| `scramble` | 209698 | 15290 | 1 | 55 | 4% |
| `any` | 512993 | 26755 | 31058 | 92788 | 34% |
| `weed` | 49800 | 2 | 0 | 0 | 0% |

Mouthfuls off bodies per body-day, and the share of all oil swallowed that was mouthfuls off bodies, in the scored window (median over tanks).

| Arm | Mouthfuls per body-day | Share of oil swallowed: mouthfuls off bodies | Bodies swallowed whole | Leaf |
|---|---|---|---|---|
| `cling` | 0.11 | 2% | 10% | 0% |
| `shadow` | 0.00 | 0% | 15% | 0% |
| `nip` | 0.35 | 4% | 15% | 0% |
| `ride` | 0.00 | 0% | 15% | 0% |
| `scramble` | 0.15 | 4% | 11% | 0% |
| `any` | 2.83 | 35% | 10% | 0% |
| `weed` | 0.14 | 4% | 6% | 30% |

Who is bitten. Of the oil small-mouthed biters tore from bodies of any form in the scored window, the share from each class of body (classes by what a body has kept so far), pooled over tanks; and the number of tanks where more than half came from biters.

| Arm | From biters | From non-biters | From mixed | From unclassed | Tanks over half from biters |
|---|---|---|---|---|---|
| `cling` | 4% | 70% | 8% | 19% | 0 |
| `shadow` | none | none | none | none | 0 |
| `nip` | 6% | 68% | 14% | 12% | 0 |
| `ride` | none | none | none | none | 0 |
| `scramble` | 3% | 71% | 15% | 11% | 0 |
| `any` | 13% | 9% | 21% | 56% | 0 |
| `weed` | 8% | 53% | 8% | 31% | 0 |

## S2: what became of a host

One hold in 16 had its host followed for a day beside the unheld body of the same form whose oil was nearest. `cling`, late window.

| Seed | Hosts followed | Host alive or divided a day on | Its pair | Three quarters of the pair's share reached |
|---|---|---|---|---|
| 501 | 455 | 64% | 88% | no |
| 502 | 109 | 47% | 87% | no |
| 503 | 155 | 65% | 92% | no |
| 504 | 310 | 58% | 87% | no |
| 505 | 465 | 60% | 88% | no |
| 506 | 344 | 56% | 92% | no |
| 507 | 198 | 69% | 89% | yes |
| 508 | 4504 | 78% | 82% | yes |
| 509 | 341 | 65% | 86% | yes |
| 510 | 442 | 64% | 90% | no |
| 511 | 296 | 75% | 89% | yes |
| 512 | 244 | 65% | 91% | no |

`any`, early window, pooled: 40917 hosts followed; 5% alive or divided a day on, against 35% of their pairs.

## Clumps

Share of bodies holding or held, and holding on to a host that has three or more holders, over the scored window (median over tanks; and the number of tanks where more than half were holding or held).

| Arm | Holding or held | On a host with three or more holders | Tanks over half |
|---|---|---|---|
| `cling` | 1% | 0% | 0 |
| `shadow` | 0% | 0% | 0 |
| `nip` | 0% | 0% | 0 |
| `ride` | 0% | 0% | 0 |
| `scramble` | 1% | 0% | 0 |
| `any` | 14% | 0% | 0 |
| `weed` | 15% | 0% | 0 |

## D: the dive, owed from round 4

`shadow` at day 200: mean inherited number for *up* in each form, and how many bodies of each.

| Seed | Small mouths | Large mouths | Bodies | Large above small |
|---|---|---|---|---|
| 501 | -4.01 | -2.71 | 235 / 35 | yes |
| 502 | -3.02 | -2.87 | 201 / 45 | yes |
| 503 | -4.21 | -0.83 | 224 / 46 | yes |
| 504 | -4.01 | -0.41 | 204 / 51 | yes |
| 505 | -3.74 | -2.38 | 243 / 39 | yes |
| 506 | -3.98 | -0.82 | 187 / 55 | yes |
| 507 | -4.22 | -1.24 | 204 / 54 | yes |
| 508 | -2.98 | -2.87 | 232 / 52 | yes |
| 509 | -3.06 | 0.69 | 179 / 49 | yes |
| 510 | -4.03 | -1.32 | 230 / 38 | yes |
| 511 | -4.48 | -2.03 | 281 / 30 | yes |
| 512 | -3.90 | -3.87 | 132 / 85 | yes |

Median height of each form at day 200 (0 the sand, 1 the surface; median over tanks; not claimed):

| Arm | Small mouths | Large mouths |
|---|---|---|
| `cling` | 0.39 | 0.98 |
| `shadow` | 0.36 | 0.98 |
| `nip` | 0.44 | 0.91 |
| `ride` | 0.33 | 0.92 |
| `scramble` | 0.50 | 0.98 |
| `any` | 0.45 | 0.50 |
| `weed` | 0.25 | none |

## Read, not claimed

- **`any`** (early window): P's daily count met in 1 of 12 tanks; the mixed class the largest in 12. Reading: **inconclusive**.
- **`weed`** (early window): at least 10 grazers on every day in 12 of 12 tanks. Reading: **grazing arises where leaves can be held**. Holds on leaves ended in the window, pooled: 464. Whether grazers are a class apart, by the three-quarters rule and not claimed: met for both parent classes in 0 of 12 tanks; pooled over tanks, of 15614 classed children of grazers, 47 (0%) took the class; of 20417 classed children of non-grazers, 20323 (100%) took the class.
- **Clumps**: more than half of all bodies holding or held over the late window in 0 of 12 `cling` tanks.
- **Lasting**: 10 of each of Veer's forms on every day of the late window, `shadow` against `cling`: 9 of 12 against 0 of 12; they disagree on 9 seeds, 9 to 0, 8 needed. Reading: **holding cost the tank its large-mouthed form**. Large-mouthed children born to small-mouthed parents by day 400, all tanks: `cling` 780, `shadow` 1714. Round 4's `veer` kept 10 of each form in 11 of 12 tanks.
- **Which form is held**: table above.
