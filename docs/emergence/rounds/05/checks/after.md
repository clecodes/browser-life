# Round 5 · looks made after the tables were read

Made by `checks/after.ts` from `panel.jsonl`. Not planned, not claims. Twelve tanks an arm unless a cell says otherwise; a tank that had stopped before a day is left out of that day.

## A. When the large-mouthed form went

Tanks (of 12) with at least 10 large-mouthed bodies, and with at least 1, on the day.

| Arm | day 50 | day 100 | day 200 | day 300 | day 400 | day 800 | day 1200 | last day |
|---|---|---|---|---|---|---|---|---|
| `cling` | 9 / 11 | 7 / 9 | 5 / 7 | 5 / 5 | 4 / 8 | 2 / 3 | 0 / 0 | 1 / 3 |
| `shadow` | 12 / 12 | 12 / 12 | 12 / 12 | 12 / 12 | 12 / 12 | 12 / 12 | 12 / 12 | 12 / 12 |
| `nip` | 9 / 10 | 9 / 11 | 10 / 11 | 7 / 10 | 9 / 12 | 10 / 10 | 8 / 11 (of 11) | 9 / 12 |
| `ride` | 12 / 12 | 12 / 12 | 12 / 12 | 12 / 12 | 12 / 12 | 12 / 12 | 12 / 12 | 11 / 12 |
| `scramble` | 11 / 12 | 11 / 12 | 5 / 8 | 4 / 9 | 3 / 5 |  |  |  |
| `any` | 3 / 5 | 7 / 8 | 11 / 11 | 11 / 11 | 12 / 12 |  |  |  |
| `weed` | 8 / 11 | 0 / 2 | 0 / 0 | 0 / 0 | 0 / 0 |  |  |  |

The last day each tank had 10 large-mouthed bodies, and the last day it had one (`cling`, `shadow`, `nip`, `ride`; "end" if it still had them on its last day; "never" if it never did).

| Seed | `cling`: 10 / 1 | `shadow`: 10 / 1 | `nip`: 10 / 1 | `ride`: 10 / 1 |
|---|---|---|---|---|
| 501 | 858 / 1538 | end / end | end / end | end / end |
| 502 | 1363 / 1448 | end / end | end / end | 1766 / end |
| 503 | 1142 / 1156 | end / end | end / end | end / end |
| 504 | 1115 / 1128 | end / end | end / end | end / end |
| 505 | 430 / end | end / end | 1761 / end | end / end |
| 506 | 910 / 1344 | end / end | end / end | end / end |
| 507 | 1185 / 1343 | end / end | 1633 / end | end / end |
| 508 | 1330 / 1433 | end / end | end / end | end / end |
| 509 | end / end | end / end | end / end | end / end |
| 510 | 809 / 855 | end / end | end / end | end / end |
| 511 | 419 / end | end / end | 1897 / end | end / end |
| 512 | 413 / 991 | end / end | end / end | end / end |

## B. How large-mouthed bodies died, and how often they were bitten (days 1 to 400, pooled over tanks)

| Arm | Large-mouthed deaths | Starved | Swallowed | Bitten to death | Large-mouthed body-days | Mouthfuls taken off large-mouthed bodies, per body-day | Off small-mouthed bodies, per body-day | Holds ended with a small-mouthed holder on a large-mouthed host |
|---|---|---|---|---|---|---|---|---|
| `cling` | 20616 | 38% | 60% | 2% | 98935 | 0.41 | 0.28 | 33272 |
| `shadow` | 40285 | 40% | 60% | 0% | 214495 | 0.00 | 0.00 | 0 |
| `nip` | 24701 | 47% | 52% | 1% | 150461 | 0.49 | 0.34 | 0 |
| `ride` | 43919 | 42% | 58% | 0% | 243257 | 0.00 | 0.00 | 30462 |
| `scramble` | 22741 | 36% | 58% | 6% | 100399 | 0.95 | 0.32 | 71884 |
| `any` | 305597 | 4% | 20% | 76% | 367588 | 1.95 | 5.70 | 91174 |
| `weed` | 5047 | 35% | 60% | 5% | 17060 | 1.05 | 0.35 | 14542 |

## C. Large-mouthed children born to small-mouthed parents (all 12 tanks together)

| Arm | days 1 to 100 | days 101 to 200 | days 201 to 300 | days 301 to 400 | Small-mouthed births, days 1 to 400 | Large-mouthed children per 1,000 of them |
|---|---|---|---|---|---|---|
| `cling` | 158 | 207 | 179 | 236 | 441291 | 1.8 |
| `shadow` | 152 | 384 | 529 | 649 | 301792 | 5.7 |
| `nip` | 228 | 418 | 280 | 201 | 344591 | 3.3 |
| `ride` | 219 | 504 | 787 | 919 | 305479 | 8.0 |
| `scramble` | 259 | 244 | 116 | 95 | 426206 | 1.7 |
| `any` | 504 | 495 | 399 | 463 | 2655220 | 0.7 |
| `weed` | 134 | 10 | 1 | 1 | 507485 | 0.3 |

## D. The inherited number `hold` over time (mean over a tank's bodies; median, lowest and highest tank)

| Arm | day 50 | day 100 | day 200 | day 300 | day 400 | day 800 | day 1200 | last day |
|---|---|---|---|---|---|---|---|---|
| `cling` | 0.53 (0.16 to 1.42) | 1.12 (0.10 to 2.00) | 1.53 (0.51 to 4.46) | 2.97 (1.13 to 5.49) | 3.07 (0.80 to 6.98) | 6.16 (1.80 to 7.47) | 6.78 (2.73 to 7.53) | 6.19 (4.20 to 7.29) |
| `shadow` | 0.68 (0.13 to 1.85) | 0.72 (0.17 to 1.30) | 0.80 (0.24 to 1.00) | 0.97 (0.43 to 3.10) | 1.50 (1.23 to 3.17) | 2.31 (0.90 to 6.34) | 1.92 (0.88 to 4.90) | 2.77 (0.57 to 5.87) |
| `nip` | 0.58 (0.13 to 1.46) | 1.12 (0.25 to 1.90) | 1.71 (0.43 to 3.26) | 1.83 (0.66 to 3.64) | 1.99 (0.86 to 4.82) | 2.80 (2.09 to 5.51) | 3.94 (0.78 to 6.35) | 5.05 (0.86 to 7.17) |
| `ride` | 0.76 (0.33 to 2.80) | 1.11 (0.08 to 4.31) | 1.27 (0.63 to 4.61) | 1.56 (0.46 to 5.18) | 1.55 (0.38 to 4.20) | 1.95 (0.66 to 3.65) | 1.44 (0.34 to 3.93) | 1.35 (0.67 to 4.44) |
| `scramble` | 0.51 (0.30 to 1.44) | 1.24 (0.57 to 2.16) | 2.41 (1.05 to 3.91) | 3.51 (2.20 to 4.71) | 4.06 (3.06 to 5.63) |  |  |  |
| `any` | 7.71 (7.35 to 7.80) | 7.70 (6.54 to 7.83) | 7.50 (4.85 to 7.83) | 7.49 (3.98 to 7.72) | 7.18 (4.24 to 7.61) |  |  |  |
| `weed` | 1.95 (1.09 to 5.01) | 7.33 (3.28 to 7.93) | 7.90 (5.96 to 7.96) | 7.95 (6.41 to 7.98) | 7.95 (7.92 to 7.97) |  |  |  |

## E. Bodies of each form over time (median over tanks: small-mouthed / large-mouthed)

| Arm | day 50 | day 100 | day 200 | day 300 | day 400 | day 800 | day 1200 | last day |
|---|---|---|---|---|---|---|---|---|
| `cling` | 301 / 41 | 329 / 24 | 338 / 4 | 345 / 0 | 337 / 5 | 495 / 0 | 502 / 0 | 485 / 0 |
| `shadow` | 280 / 40 | 243 / 42 | 214 / 48 | 231 / 40 | 217 / 48 | 218 / 37 | 207 / 29 | 224 / 25 |
| `nip` | 285 / 41 | 281 / 30 | 263 / 28 | 306 / 31 | 260 / 25 | 241 / 34 | 252 / 27 | 287 / 17 |
| `ride` | 267 / 49 | 216 / 50 | 195 / 49 | 201 / 49 | 216 / 40 | 202 / 39 | 213 / 25 | 232 / 28 |
| `scramble` | 270 / 43 | 263 / 30 | 359 / 2 | 382 / 6 | 466 / 0 |  |  |  |
| `any` | 344 / 0 | 317 / 39 | 180 / 95 | 181 / 111 | 192 / 114 |  |  |  |
| `weed` | 333 / 18 | 381 / 0 | 346 / 0 | 316 / 0 | 328 / 0 |  |  |  |

## F. `weed` over time (median over tanks)

| Day | Bodies | Holding on to something | Held by something | Grazers (half or more of what they kept was leaf) | Mean `hold` | Of the oil swallowed in the 50 days before: leaf | mouthfuls off bodies | bodies swallowed whole |
|---|---|---|---|---|---|---|---|---|
| 50 | 355 | 3 | 0 | 23 | 1.95 | 9% | 2% | 13% |
| 100 | 382 | 43 | 4 | 41 | 7.33 | 24% | 6% | 8% |
| 150 | 357 | 51 | 9 | 36 | 7.90 | 28% | 5% | 5% |
| 200 | 346 | 52 | 10 | 36 | 7.90 | 28% | 7% | 5% |
| 300 | 316 | 46 | 8 | 36 | 7.95 | 29% | 5% | 6% |
| 400 | 328 | 39 | 4 | 34 | 7.95 | 30% | 4% | 6% |

The bodies alive at day 400, pooled over the 12 tanks, by what they were holding.

| Holding | Bodies | Mean `hold` | Mean oil | Mean generation | Share large-mouthed | Of what they had kept: particles | bodies swallowed | mouthfuls off bodies | leaf |
|---|---|---|---|---|---|---|---|---|---|
| nothing | 3441 | 7.94 | 6.3 | 85 | 0% | 87% | 7% | 6% | 0% |
| a body | 88 | 7.98 | 3.8 | 172 | 0% | 64% | 1% | 35% | 0% |
| a leaf | 416 | 8.00 | 10.2 | 71 | 0% | 10% | 5% | 0% | 85% |

Holds on leaves still going when the tanks stopped at day 400: 416 over the 12 tanks (the tables count only holds that ended). Tanks with at least 10 bodies on a leaf at day 400: 12 of 12.

## G. `any` over time (median over tanks)

| Day | Bodies | Holding on to something | Held by something | Biters / non-biters / mixed / unclassed, all bodies | Mean `hold` | Of the oil swallowed in the 50 days before: leaf | mouthfuls off bodies | bodies swallowed whole |
|---|---|---|---|---|---|---|---|---|
| 50 | 348 | 58 | 53 | 58 / 17 / 77 / 205 | 7.71 | 0% | 45% | 8% |
| 100 | 362 | 33 | 31 | 47 / 30 / 84 / 187 | 7.70 | 0% | 43% | 9% |
| 150 | 269 | 21 | 20 | 45 / 29 / 78 / 110 | 7.67 | 0% | 38% | 9% |
| 200 | 278 | 21 | 20 | 40 / 37 / 81 / 112 | 7.50 | 0% | 36% | 9% |
| 300 | 293 | 23 | 22 | 44 / 32 / 81 / 136 | 7.49 | 0% | 35% | 10% |
| 400 | 298 | 20 | 20 | 36 / 42 / 89 / 139 | 7.18 | 0% | 35% | 11% |

The bodies alive at day 400, pooled over the 12 tanks, by what they were holding.

| Holding | Bodies | Mean `hold` | Mean oil | Mean generation | Share large-mouthed | Of what they had kept: particles | bodies swallowed | mouthfuls off bodies | leaf |
|---|---|---|---|---|---|---|---|---|---|
| nothing | 3470 | 6.48 | 9.3 | 720 | 36% | 55% | 14% | 30% | 0% |
| a body | 253 | 7.15 | 9.8 | 731 | 36% | 44% | 12% | 44% | 0% |
| a leaf | 0 | none | none | none | none | none | none | none | none |

## H. `hold` body by body on the last day

Every body alive on the last day, pooled over the 12 tanks of the arm: how many carried each value.

| Arm | `hold` 0 | `hold` 1 | `hold` 2 | `hold` 3 | `hold` 4 | `hold` 5 | `hold` 6 | `hold` 7 | `hold` 8 |
|---|---|---|---|---|---|---|---|---|---|
| `cling` | 1% | 1% | 2% | 4% | 7% | 16% | 23% | 23% | 22% |
| `shadow` | 17% | 19% | 15% | 16% | 14% | 7% | 7% | 4% | 1% |
| `nip` | 2% | 2% | 8% | 16% | 10% | 19% | 19% | 12% | 11% |
| `ride` | 26% | 27% | 22% | 12% | 5% | 4% | 3% | 1% | 0% |
| `scramble` | 4% | 5% | 11% | 17% | 17% | 20% | 11% | 8% | 7% |
| `any` | 2% | 3% | 5% | 4% | 2% | 4% | 10% | 21% | 49% |
| `weed` | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 5% | 95% |

`cling`, last day, pooled: bodies by `hold`, and the share of what they had kept in their lives that was mouthfuls off bodies.

| `hold` | Bodies | Biters | Mixed | Non-biters | Unclassed | Of everything those bodies kept: mouthfuls off bodies |
|---|---|---|---|---|---|---|
| 0 to 2 | 243 | 0 | 0 | 141 | 102 | 0% |
| 3 to 5 | 1542 | 2 | 13 | 954 | 573 | 0% |
| 6 to 8 | 3907 | 62 | 149 | 2150 | 1546 | 3% |

## I. Founders with living descendants (of 160; median over tanks, lowest to highest)

| Arm | Day 400 | Last day |
|---|---|---|
| `cling` | 1 (1 to 2) | 1 (1 to 1) |
| `shadow` | 1 (1 to 2) | 1 (1 to 2) |
| `nip` | 1 (1 to 1) | 1 (1 to 1) |
| `ride` | 1 (1 to 2) | 1 (1 to 2) |
| `scramble` | 1 (1 to 1) |  |
| `any` | 1 (1 to 2) |  |
| `weed` | 1 (1 to 1) |  |

## J. The small-mouthed form's other inherited numbers (mean over a tank's small-mouthed bodies; median over tanks)

| Arm | Day | Adult size | Mouth share | Pace | Weight on food | Weight on smaller | Weight on larger | Weight on up | Weight on roam |
|---|---|---|---|---|---|---|---|---|---|
| `cling` | 400 | 17.62 | 11.76 | 6.03 | 7.72 | -1.48 | -0.32 | -4.00 | 1.08 |
| `cling` | last tenth day | 12.56 | 11.70 | 6.92 | 7.75 | -1.24 | -1.28 | -3.99 | 1.04 |
| `shadow` | 400 | 19.25 | 11.44 | 5.99 | 7.72 | -0.97 | -1.74 | -4.02 | 1.21 |
| `shadow` | last tenth day | 20.28 | 10.56 | 6.00 | 7.65 | 0.22 | -4.27 | -4.04 | 0.81 |
| `nip` | 400 | 17.90 | 11.21 | 6.39 | 7.72 | -1.79 | -0.67 | -4.00 | 1.03 |
| `nip` | last tenth day | 17.63 | 10.46 | 6.03 | 7.67 | -1.57 | -2.19 | -4.20 | 1.22 |
| `ride` | 400 | 19.67 | 11.61 | 5.99 | 7.69 | -0.68 | -2.07 | -4.00 | 1.05 |
| `ride` | last tenth day | 20.15 | 11.26 | 6.01 | 7.80 | 0.46 | -5.21 | -4.03 | 0.76 |
| `scramble` | 400 | 12.54 | 11.57 | 6.90 | 7.67 | -1.89 | -0.86 | -3.99 | 0.97 |
| `any` | 400 | 10.36 | 11.67 | 7.03 | 3.42 | -5.42 | -7.63 | -4.03 | 3.97 |
| `weed` | 400 | 13.59 | 11.34 | 7.19 | 7.71 | -1.39 | -0.83 | -4.04 | 2.16 |

## K. The small-mouthed form's adult size, and its weight on larger bodies, over time (median over tanks)

Adult size (the oil at which a body divides; founders 16):

| Arm | day 50 | day 100 | day 200 | day 300 | day 400 | day 800 | day 1200 | last tenth day |
|---|---|---|---|---|---|---|---|---|
| `cling` | 17.47 | 17.52 | 16.45 | 15.97 | 17.62 | 12.56 | 12.28 | 12.56 |
| `shadow` | 16.91 | 17.86 | 18.76 | 19.30 | 19.25 | 19.61 | 20.15 | 20.28 |
| `nip` | 16.39 | 18.30 | 17.25 | 17.79 | 17.90 | 16.76 | 16.97 | 17.63 |
| `ride` | 16.46 | 18.30 | 19.34 | 19.56 | 19.67 | 19.82 | 20.05 | 20.15 |
| `scramble` | 17.20 | 17.56 | 15.10 | 13.11 | 12.54 |  |  |  |
| `any` | 10.87 | 10.89 | 11.73 | 10.56 | 10.36 |  |  |  |
| `weed` | 16.38 | 13.45 | 13.47 | 13.14 | 13.59 |  |  |  |

Weight on larger bodies (-8 flees, 8 follows; founders 0):

| Arm | day 50 | day 100 | day 200 | day 300 | day 400 | day 800 | day 1200 | last tenth day |
|---|---|---|---|---|---|---|---|---|
| `cling` | -0.43 | -0.40 | -0.48 | -0.68 | -0.32 | -1.00 | -0.86 | -1.28 |
| `shadow` | -0.66 | -0.63 | -1.17 | -1.28 | -1.74 | -2.90 | -4.90 | -4.27 |
| `nip` | -0.43 | -0.84 | -0.39 | -0.18 | -0.67 | -0.78 | -0.93 | -2.19 |
| `ride` | -0.81 | -1.11 | -1.77 | -1.71 | -2.07 | -2.77 | -4.87 | -5.21 |
| `scramble` | -0.79 | -0.66 | 0.02 | -0.53 | -0.86 |  |  |  |
| `any` | -5.24 | -6.89 | -7.32 | -7.48 | -7.63 |  |  |  |
| `weed` | -0.36 | -0.63 | -0.69 | -0.81 | -0.83 |  |  |  |

Large-mouthed form's adult size, in the tanks that have the form:

| Arm | day 50 | day 100 | day 200 | day 300 | day 400 | day 800 | day 1200 | last tenth day |
|---|---|---|---|---|---|---|---|---|
| `cling` | 24.00 | 24.70 | 29.37 | 24.33 | 22.78 | 23.14 | none | 22.00 |
| `shadow` | 25.77 | 30.04 | 31.20 | 31.34 | 32.38 | 38.46 | 41.10 | 48.05 |
| `nip` | 23.28 | 26.39 | 30.00 | 30.97 | 30.26 | 37.16 | 32.47 | 36.89 |
| `ride` | 26.87 | 30.06 | 31.63 | 31.88 | 36.17 | 40.30 | 45.46 | 44.73 |
| `scramble` | 25.91 | 29.39 | 31.90 | 25.06 | 22.13 |  |  |  |
| `any` | 24.71 | 23.87 | 24.19 | 24.95 | 24.76 |  |  |  |
| `weed` | 24.61 | 24.00 | none | none | none |  |  |  |

`cling`, tank by tank: the small-mouthed form's adult size at day 400, on the last tenth day the tank had 10 large-mouthed bodies, and at the end.

| Seed | Last day with 10 large-mouthed bodies | Small-mouthed adult size at day 400 | On that last day (nearest tenth day before) | At the end |
|---|---|---|---|---|
| 501 | 858 | 15.78 | 18.25 | 12.09 |
| 502 | 1363 | 17.99 | 12.96 | 12.67 |
| 503 | 1142 | 17.98 | 17.91 | 12.83 |
| 504 | 1115 | 17.28 | 12.54 | 12.88 |
| 505 | 430 | 11.56 | 12.02 | 18.25 |
| 506 | 910 | 12.35 | 18.23 | 12.14 |
| 507 | 1185 | 19.66 | 12.36 | 15.74 |
| 508 | 1330 | 13.52 | 18.18 | 12.35 |
| 509 | end | 17.95 | 12.31 | 12.31 |
| 510 | 809 | 17.95 | 18.17 | 12.45 |
| 511 | 419 | 12.70 | 12.43 | 13.27 |
| 512 | 413 | 18.74 | 18.75 | 12.24 |

## L. Tanks that lost the small-mouthed form, or stopped breeding

Every tank of the panel with no small-mouthed body on its last day, or with no birth in its last 400 days.

| Arm | Seed | Days run | Last day with a small-mouthed body | Bodies on the last day (small / large-mouthed) | Median generation at day 400 | On the last day | Births in the last 400 days | Deaths in the last 400 days |
|---|---|---|---|---|---|---|---|---|
| `nip` | 504 | 2400 | 155 | 0 / 78 | 92 | 92 | 0 | 1 |
| `nip` | 509 | 2400 | 944 | 0 / 51 | 129 | 281 | 0 | 3 |

## M. The large-mouthed form on the same calendar days

Tanks with at least 10 large-mouthed bodies (middle and large mouths together, as the tables count the form) on every day of a stretch, of the tanks that ran that far; and the same for the small-mouthed form.

| Arm | Days 1 to 100: large / small (of) | Days 101 to 200: large / small (of) | Days 201 to 300: large / small (of) | Days 301 to 400: large / small (of) | Days 701 to 800: large / small (of) | Days 1101 to 1200: large / small (of) |
|---|---|---|---|---|---|---|
| `cling` | 3 / 12 (12) | 4 / 12 (12) | 2 / 12 (12) | 1 / 12 (12) | 2 / 12 (12) | 0 / 12 (12) |
| `shadow` | 10 / 11 (12) | 10 / 12 (12) | 12 / 12 (12) | 12 / 12 (12) | 12 / 12 (12) | 12 / 12 (12) |
| `nip` | 4 / 12 (12) | 6 / 11 (12) | 5 / 11 (12) | 5 / 11 (12) | 7 / 11 (12) | 8 / 9 (11) |
| `ride` | 10 / 12 (12) | 12 / 12 (12) | 12 / 12 (12) | 12 / 12 (12) | 11 / 12 (12) | 12 / 12 (12) |
| `scramble` | 6 / 12 (12) | 4 / 12 (12) | 1 / 12 (12) | 0 / 12 (12) |  |  |
| `any` | 0 / 12 (12) | 7 / 12 (12) | 11 / 12 (12) | 11 / 12 (12) |  |  |
| `weed` | 0 / 12 (12) | 0 / 12 (12) | 0 / 12 (12) | 0 / 12 (12) |  |  |

The first stretch is read from day 20, since founders are all small-mouthed.

Long arms, each tank's own late window: why a tank did not have 10 of each form on every day of it.

| Arm | Lasting | Never reached generation 500 | Short of large-mouthed bodies only | Short of small-mouthed only | Short of both | Tanks with 10 large-mouthed on the last day |
|---|---|---|---|---|---|---|
| `cling` | 0 | 0 | 12 | 0 | 0 | 1 |
| `shadow` | 9 | 1 | 2 | 0 | 0 | 12 |
| `nip` | 5 | 2 | 5 | 0 | 0 | 9 |
| `ride` | 11 | 0 | 1 | 0 | 0 | 11 |

## N. The first 400 days of `cling` beside `shadow`, and the order of three days in each `cling` tank

Medians over the twelve tanks.

| Day | Large-mouthed bodies: `cling` | `shadow` | `nip` | `ride` | Mean `hold`: `cling` | `nip` | Small-mouthed adult size: `cling` | `shadow` | `nip` | `ride` | Bodies: `cling` | `shadow` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 50 | 41.0 | 40.0 | 40.5 | 48.5 | 0.5 | 0.6 | 17.5 | 16.9 | 16.4 | 16.5 | 321.0 | 314.5 |
| 100 | 24.0 | 41.5 | 30.0 | 50.0 | 1.1 | 1.1 | 17.5 | 17.9 | 18.3 | 18.3 | 338.5 | 283.5 |
| 150 | 5.5 | 48.0 | 28.0 | 50.0 | 1.4 | 1.3 | 16.2 | 18.5 | 17.8 | 18.8 | 374.0 | 274.5 |
| 200 | 4.0 | 47.5 | 27.5 | 48.5 | 1.5 | 1.7 | 16.5 | 18.8 | 17.3 | 19.3 | 346.0 | 263.0 |
| 250 | 0.5 | 42.5 | 30.0 | 48.0 | 2.7 | 1.9 | 15.9 | 19.0 | 15.8 | 19.6 | 351.5 | 261.5 |
| 300 | 0.0 | 39.5 | 30.5 | 48.5 | 3.0 | 1.8 | 16.0 | 19.3 | 17.8 | 19.6 | 352.0 | 265.0 |
| 350 | 0.0 | 38.5 | 24.0 | 46.0 | 2.6 | 2.0 | 13.3 | 19.1 | 16.3 | 19.5 | 447.5 | 263.0 |
| 400 | 5.0 | 47.5 | 25.0 | 40.0 | 3.1 | 2.0 | 17.6 | 19.3 | 17.9 | 19.7 | 341.5 | 262.0 |

Each `cling` tank: the day after the last day with 10 large-mouthed bodies; the first day the tank's mean `hold` was 4 or more; the first tenth day the small-mouthed form's adult size was 15 or under; and which came first.

| Seed | Large-mouthed form below ten for good | Mean `hold` first at 4 | Small-mouthed adult size first at 15 or under | Mean `hold` on the day the form went below ten | Small-mouthed adult size on the tenth day at or before | First of the three |
|---|---|---|---|---|---|---|
| 501 | 859 | 855 | 410 | 5.76 | 18.25 | size at 15 |
| 502 | 1364 | 540 | 270 | 5.34 | 12.96 | size at 15 |
| 503 | 1143 | 299 | 10 | 6.44 | 17.91 | size at 15 |
| 504 | 1116 | 479 | 170 | 4.57 | 12.54 | size at 15 |
| 505 | 431 | 317 | 70 | 6.15 | 12.02 | size at 15 |
| 506 | 911 | 230 | 280 | 5.13 | 18.23 | `hold` at 4 |
| 507 | 1186 | 656 | 160 | 5.86 | 12.36 | size at 15 |
| 508 | 1331 | 397 | 50 | 3.16 | 18.18 | size at 15 |
| 509 | never | 353 | 250 |  |  | size at 15 |
| 510 | 810 | 534 | 10 | 4.46 | 18.28 | size at 15 |
| 511 | 420 | 190 | 10 | 5.68 | 12.72 | size at 15 |
| 512 | 414 | 471 | 170 | 2.70 | 18.75 | size at 15 |

## O. Tanks with more than one founder's descendants

| Arm | At day 400 | On the last day |
|---|---|---|
| `cling` | 1 | 0 |
| `shadow` | 2 | 2 |
| `nip` | 0 | 0 |
| `ride` | 1 | 1 |
| `scramble` | 0 |  |
| `any` | 1 |  |
| `weed` | 0 |  |

The last list of a long tank is the one with the greatest day, whatever day that is.

## P. The first hold and the first mouthful in each `cling` tank (days from the start; a day is 960 ticks)

| Seed | First hold | First mouthful | First body drained to death |
|---|---|---|---|
| 501 | 3.51 | 3.51 | 189.84 |
| 502 | 2.92 | 2.92 | 72.48 |
| 503 | 3.59 | 3.59 | 147.00 |
| 504 | 2.41 | 2.41 | 40.32 |
| 505 | 2.75 | 2.75 | 51.01 |
| 506 | 2.24 | 2.24 | 57.66 |
| 507 | 2.28 | 2.28 | 91.89 |
| 508 | 2.42 | 2.42 | 8.56 |
| 509 | 1.14 | 1.14 | 128.08 |
| 510 | 2.55 | 2.81 | 259.35 |
| 511 | 2.34 | 2.34 | 9.52 |
| 512 | 3.40 | 3.40 | 52.52 |

## Q. Weights on smaller and on larger bodies at day 400 (-8 flees, 8 follows; founders 0; median over tanks)

| Arm | Small-mouthed: on smaller | On larger | On food | Large-mouthed: on smaller | On larger | On food |
|---|---|---|---|---|---|---|
| `cling` | -1.48 | -0.32 | 7.72 | -1.53 | -0.14 | 7.02 |
| `shadow` | -0.97 | -1.74 | 7.72 | -0.28 | -1.16 | 7.47 |
| `nip` | -1.79 | -0.67 | 7.72 | -0.52 | -0.56 | 7.58 |
| `ride` | -0.68 | -2.07 | 7.69 | 0.19 | -1.73 | 7.20 |
| `scramble` | -1.89 | -0.86 | 7.67 | -0.31 | -2.06 | 7.77 |
| `any` | -5.42 | -7.63 | 3.42 | -1.48 | -7.60 | 2.34 |
| `weed` | -1.39 | -0.83 | 7.71 | none | none | none |

A form is read only in tanks that had 10 of it at day 400.

## R. The large-mouthed form's births and deaths (pooled over an arm's tanks; rates per large-mouthed body-day)

| Arm | Days | Large-mouthed body-days | Large-mouthed children of large-mouthed parents | Small-mouthed children of large-mouthed parents | Large-mouthed children of small-mouthed parents (a day, all tanks) | Starved | Swallowed | Bitten to death | Births less deaths | Mouthfuls taken off them | Median adult size of the form at the end of the stretch |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `cling` | 21 to 100 | 33851 | 0.237 | 0.007 | 1.5 | 0.083 | 0.158 | 0.001 | -0.006 | 0.304 | 25.5 |
| `cling` | 101 to 200 | 23774 | 0.194 | 0.003 | 2.1 | 0.072 | 0.129 | 0.004 | -0.011 | 0.411 | 29.4 |
| `cling` | 201 to 400 | 38700 | 0.161 | 0.006 | 2.1 | 0.081 | 0.089 | 0.005 | -0.014 | 0.507 | 25.1 |
| `shadow` | 21 to 100 | 44251 | 0.233 | 0.006 | 1.4 | 0.078 | 0.156 | 0.000 | -0.001 | 0.000 | 30.0 |
| `shadow` | 101 to 200 | 54163 | 0.176 | 0.002 | 3.8 | 0.071 | 0.111 | 0.000 | -0.006 | 0.000 | 31.2 |
| `shadow` | 201 to 400 | 111203 | 0.156 | 0.002 | 5.9 | 0.076 | 0.091 | 0.000 | -0.011 | 0.000 | 32.4 |
| `nip` | 21 to 100 | 29872 | 0.246 | 0.007 | 2.2 | 0.092 | 0.158 | 0.000 | -0.003 | 0.213 | 26.7 |
| `nip` | 101 to 200 | 39175 | 0.158 | 0.002 | 4.2 | 0.082 | 0.085 | 0.000 | -0.009 | 0.588 | 30.9 |
| `nip` | 201 to 400 | 78834 | 0.123 | 0.002 | 2.4 | 0.070 | 0.056 | 0.002 | -0.006 | 0.554 | 31.9 |
| `ride` | 21 to 100 | 56912 | 0.223 | 0.005 | 2.2 | 0.074 | 0.151 | 0.000 | -0.002 | 0.000 | 30.1 |
| `ride` | 101 to 200 | 61891 | 0.167 | 0.002 | 5.0 | 0.077 | 0.098 | 0.000 | -0.009 | 0.000 | 31.6 |
| `ride` | 201 to 400 | 118763 | 0.141 | 0.001 | 8.5 | 0.075 | 0.081 | 0.000 | -0.015 | 0.000 | 36.2 |
| `scramble` | 21 to 100 | 38138 | 0.242 | 0.007 | 2.3 | 0.083 | 0.164 | 0.001 | -0.006 | 0.361 | 30.1 |
| `scramble` | 101 to 200 | 24209 | 0.202 | 0.002 | 2.4 | 0.091 | 0.120 | 0.010 | -0.020 | 1.389 | 33.7 |
| `scramble` | 201 to 400 | 35145 | 0.195 | 0.005 | 1.1 | 0.076 | 0.097 | 0.030 | -0.008 | 1.362 | 26.4 |
| `any` | 21 to 100 | 22131 | 1.057 | 0.044 | 3.7 | 0.038 | 0.191 | 0.820 | 0.009 | 2.997 | 24.1 |
| `any` | 101 to 200 | 98374 | 0.881 | 0.035 | 5.0 | 0.036 | 0.178 | 0.668 | -0.001 | 2.034 | 24.2 |
| `any` | 201 to 400 | 245825 | 0.784 | 0.029 | 4.3 | 0.037 | 0.155 | 0.595 | -0.002 | 1.786 | 24.8 |
| `weed` | 21 to 100 | 15139 | 0.273 | 0.009 | 1.1 | 0.105 | 0.177 | 0.015 | -0.023 | 1.107 | none |
| `weed` | 101 to 200 | 148 | 0.216 | 0.007 | 0.1 | 0.135 | 0.027 | 0.155 | -0.101 | 3.048 | none |
| `weed` | 201 to 400 | 2 | 0.000 | 0.000 | 0.0 | 0.000 | 0.000 | 1.151 | -1.151 | 9.209 | none |

A division is counted as one birth: the parent lives on as one of the two. The adult size is the median over the tanks that had 10 large-mouthed bodies on the stretch's last day.

## S. Ten of each form on the same calendar days, and R's books

Tanks with at least 10 small-mouthed AND at least 10 large-mouthed bodies on every day of a stretch, of the tanks that ran that far. M counted the large-mouthed form alone. The first stretch is read from day 20.

| Arm | Days 1 to 100 (of) | Days 101 to 200 (of) | Days 201 to 300 (of) | Days 301 to 400 (of) | Days 701 to 800 (of) | Days 1101 to 1200 (of) | Ten of each on the tank's last day (of 12) |
|---|---|---|---|---|---|---|---|
| `cling` | 3 (12) | 4 (12) | 2 (12) | 1 (12) | 2 (12) | 0 (12) | 1 |
| `shadow` | 9 (12) | 10 (12) | 12 (12) | 12 (12) | 12 (12) | 12 (12) | 12 |
| `nip` | 4 (12) | 5 (12) | 4 (12) | 4 (12) | 6 (12) | 6 (11) | 7 |
| `ride` | 10 (12) | 12 (12) | 12 (12) | 12 (12) | 11 (12) | 12 (12) | 11 |
| `scramble` | 6 (12) | 4 (12) | 1 (12) | 0 (12) |  |  | 3 |
| `any` | 0 (12) | 7 (12) | 11 (12) | 11 (12) |  |  | 12 |
| `weed` | 0 (12) | 0 (12) | 0 (12) | 0 (12) |  |  | 0 |

Tanks M counted as keeping ten large-mouthed bodies through a stretch though the small-mouthed form was short of ten on some day of it:

`shadow` 508 (days 1 to 100); `nip` 504 (days 101 to 200); `nip` 504 (days 201 to 300); `nip` 504 (days 301 to 400); `nip` 504 (days 701 to 800); `nip` 504 (days 1101 to 1200); `nip` 509 (days 1101 to 1200).

R's books, pooled over an arm's tanks. Arrivals are large-mouthed children of small-mouthed parents. A body's form is fixed at birth, so arrivals + own births - deaths must equal the change in the number of large-mouthed bodies over the stretch. At a steady number the shortfall of own births against deaths is therefore arrivals per body-day, whether or not the form would last without them.

| Arm | Days | Large-mouthed bodies at the start | At the end | Change | Arrivals + own births - deaths | Own births less deaths, per body-day | Arrivals per body-day | Sum (the change, per body-day) |
|---|---|---|---|---|---|---|---|---|
| `cling` | 21 to 100 | 326 | 253 | -73 | -73 | -0.0058 | 0.0036 | -0.0022 |
| `cling` | 101 to 200 | 253 | 207 | -46 | -46 | -0.0106 | 0.0087 | -0.0019 |
| `cling` | 201 to 400 | 207 | 99 | -108 | -108 | -0.0135 | 0.0107 | -0.0028 |
| `shadow` | 21 to 100 | 459 | 528 | 69 | 69 | -0.0009 | 0.0025 | 0.0016 |
| `shadow` | 101 to 200 | 528 | 579 | 51 | 51 | -0.0061 | 0.0071 | 0.0009 |
| `shadow` | 201 to 400 | 579 | 552 | -27 | -27 | -0.0108 | 0.0106 | -0.0002 |
| `nip` | 21 to 100 | 280 | 358 | 78 | 78 | -0.0034 | 0.0060 | 0.0026 |
| `nip` | 101 to 200 | 358 | 420 | 62 | 62 | -0.0091 | 0.0107 | 0.0016 |
| `nip` | 201 to 400 | 420 | 450 | 30 | 30 | -0.0057 | 0.0061 | 0.0004 |
| `ride` | 21 to 100 | 592 | 679 | 87 | 87 | -0.0016 | 0.0031 | 0.0015 |
| `ride` | 101 to 200 | 679 | 609 | -70 | -70 | -0.0093 | 0.0081 | -0.0011 |
| `ride` | 201 to 400 | 609 | 517 | -92 | -92 | -0.0151 | 0.0144 | -0.0008 |
| `scramble` | 21 to 100 | 430 | 377 | -53 | -53 | -0.0063 | 0.0049 | -0.0014 |
| `scramble` | 101 to 200 | 377 | 139 | -238 | -238 | -0.0199 | 0.0101 | -0.0098 |
| `scramble` | 201 to 400 | 139 | 73 | -66 | -66 | -0.0079 | 0.0060 | -0.0019 |
| `any` | 21 to 100 | 98 | 584 | 486 | 486 | 0.0085 | 0.0134 | 0.0220 |
| `any` | 101 to 200 | 584 | 971 | 387 | 387 | -0.0011 | 0.0050 | 0.0039 |
| `any` | 201 to 400 | 971 | 1328 | 357 | 357 | -0.0021 | 0.0035 | 0.0015 |
| `weed` | 21 to 100 | 265 | 5 | -260 | -260 | -0.0232 | 0.0060 | -0.0172 |
| `weed` | 101 to 200 | 5 | 0 | -5 | -5 | -0.1012 | 0.0674 | -0.0337 |
| `weed` | 201 to 400 | 0 | 0 | 0 | 0 | -1.1511 | 1.1511 | 0.0000 |

