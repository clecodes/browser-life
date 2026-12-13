# Round 2 · Lime · tables

Written by `analyze.ts` from `panel.jsonl`. Twelve seeds an arm, 200 tank days. A type is what a body's recipe calls for: light needs no bone, heavy needs some.

## Every arm at day 200

| Arm | Both types on days 150, 175, 200 | Died out | Bodies | Light | Heavy | Adult size | Bone gene | Height, light | Height, heavy | Lime in bone | Full and waiting | Diet by type, above shuffled |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `lime-1` | 12 of 12 | 0 | 138 | 72.8 | 61.8 | 19.4 | 1.2 | 0.81 | 0.89 | 1.00 | 0.15 | 0.20 (0.17 to 0.22) |
| `lime-3` | 5 of 12 | 0 | 72 | 18.8 | 73.8 | 20.5 | 4.4 | 0.69 | 0.68 | 1.00 | 0.33 | 0.09 (0.03 to 0.16) |
| `lime-9` | 0 of 12 | 0 | 119 | 0.0 | 118.9 | 27.6 | 6.2 | none | 0.36 | 0.98 | 0.12 | 0.00 (0.00 to 0.00) |
| `lime-27` | 0 of 12 | 0 | 135 | 0.0 | 135.6 | 28.1 | 5.2 | none | 0.32 | 0.37 | 0.01 | 0.00 (0.00 to 0.00) |
| `idle` | 0 of 12 | 0 | 343 | 326.3 | 20.3 | 12.9 | 0.5 | 0.87 | 0.90 | 0.06 | 0.00 | 0.00 (0.00 to 0.00) |
| `clone` | 0 of 12 | 0 | 331 | 322.7 | 0.0 | 16.0 | 0.0 | 0.90 | none | 0.00 | 0.00 | 0.00 (0.00 to 0.00) |
| `clone-k` | 0 of 12 | 0 | 87 | 0.0 | 86.6 | 16.0 | 5.0 | none | 0.81 | 1.00 | 0.39 | 0.00 (0.00 to 0.00) |
| `shuffle` | 0 of 12 | 0 | 79 | 0.0 | 74.1 | 21.9 | 4.6 | none | 0.71 | 1.00 | 0.26 | 0.00 (0.00 to 0.00) |

## Bone gene at day 200, bodies summed over the twelve seeds

| Arm | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10+ |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `lime-1` | 873 | 125 | 94 | 447 | 74 | 3 | 0 | 0 | 0 | 0 | 0 |
| `lime-3` | 223 | 17 | 0 | 14 | 316 | 306 | 196 | 38 | 1 | 0 | 0 |
| `lime-9` | 0 | 0 | 0 | 0 | 19 | 433 | 467 | 382 | 108 | 18 | 0 |
| `lime-27` | 0 | 0 | 0 | 3 | 132 | 1047 | 418 | 27 | 0 | 0 | 0 |
| `idle` | 2171 | 1838 | 148 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `clone` | 3872 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `clone-k` | 0 | 0 | 0 | 0 | 0 | 1039 | 0 | 0 | 0 | 0 | 0 |
| `shuffle` | 0 | 1 | 0 | 11 | 496 | 236 | 137 | 8 | 0 | 0 | 0 |

Share of bodies that are heavy at day 200, mean over tanks: lime-1 0.46, lime-3 0.86, lime-9 1.00, lime-27 1.00. Reported only: conservation alone makes this rise with lime.

## What each type ate, last 28 days (share of units: bloom, scrap, leaf, flesh)

| Arm | Seeds scored | Light | Heavy | Tanks where each has a food of its own |
|---|---|---|---|---|
| `lime-1` | 12 | 69% / 31% / 0% / 0% | 34% / 27% / 6% / 33% | 0 |
| `lime-3` | 5 | 69% / 31% / 0% / 0% | 30% / 24% / 12% / 34% | 0 |
| `lime-9` | 0 | none | none | 0 |
| `lime-27` | 0 | none | none | 0 |
| `idle` | 12 | 33% / 34% / 33% / 0% | 32% / 40% / 28% / 0% | 0 |
| `clone` | 0 | none | none | 0 |
| `clone-k` | 0 | none | none | 0 |
| `shuffle` | 0 | none | none | 0 |

Inside the heavy type, by state (short of half its recipe, or not):

| Arm | Seeds scored | Short | Whole | Diet by state, above shuffled |
|---|---|---|---|---|
| `lime-1` | 12 | 51% / 34% / 0% / 15% | 28% / 25% / 8% / 39% | 0.05 (0.04 to 0.06) |
| `lime-3` | 11 | 45% / 24% / 10% / 21% | 47% / 18% / 19% / 15% | 0.00 (0.00 to 0.00) |
| `lime-9` | 12 | 48% / 20% / 32% / 0% | 33% / 30% / 33% / 4% | 0.01 (0.00 to 0.01) |
| `lime-27` | 12 | 48% / 20% / 31% / 1% | 31% / 33% / 32% / 5% | 0.01 (0.00 to 0.01) |
| `idle` | 12 | 33% / 34% / 33% / 0% | 30% / 45% / 25% / 0% | 0.01 (0.01 to 0.01) |
| `clone` | 0 | none | none | 0.00 (0.00 to 0.00) |
| `clone-k` | 12 | 82% / 11% / 8% / 0% | 79% / 10% / 11% / 1% | 0.00 (0.00 to 0.00) |
| `shuffle` | 12 | 67% / 17% / 16% / 0% | 60% / 16% / 21% / 3% | 0.00 (0.00 to 0.01) |

## Mutual recovery

Each tested tank was forked twelve times at day 200 with mutation off. Growth is per head over 60 days. A replicate recovers when the eight survivors' line grows, outgrows the marked line of the other type in the same fork, outgrows its own type in the matched sham, and reaches two generations.

| Arm | Seed | Light, heavy at day 200 | Light made rare: survivors' line / marked / sham | Recovers | Heavy made rare: survivors' line / marked / sham | Recovers | Passes |
|---|---|---|---|---|---|---|---|
| `lime-1` | 202 | 82, 52 | 12.3 / 1.1 / 2.5; 11.2 / 0.9 / 2.0; 10.2 / 2.1 / 2.8 | 3 of 3 | 1.0 / 0.1 / 1.2; 5.1 / 0.1 / 1.1; 5.4 / 0.1 / 1.4 | 2 of 3 | yes |
| `lime-1` | 203 | 80, 64 | 11.9 / 0.8 / 2.4; 8.9 / 0.4 / 3.3; 10.6 / 0.6 / 1.8 | 3 of 3 | 0.8 / 4.9 / 1.4; 1.0 / 0.1 / 1.8; 0.8 / 7.6 / 0.8 | 0 of 3 | no |
| `lime-1` | 204 | 66, 54 | 10.3 / 0.6 / 3.7; 9.4 / 0.9 / 1.8; 8.6 / 1.0 / 1.9 | 3 of 3 | 1.0 / 0.1 / 1.6; 6.1 / 8.6 / 1.3; 1.0 / 0.1 / 1.3 | 0 of 3 | no |
| `lime-1` | 205 | 91, 55 | 10.6 / 1.0 / 4.7; 11.6 / 0.9 / 3.6; 9.8 / 1.1 / 3.0 | 3 of 3 | 1.0 / 0.1 / 1.0; 1.0 / 0.1 / 1.0; 0.9 / 0.1 / 1.0 | 0 of 3 | no |
| `lime-1` | 206 | 73, 52 | 10.3 / 1.1 / 2.7; 11.2 / 1.9 / 1.3; 8.2 / 1.8 / 2.2 | 3 of 3 | 5.4 / 0.1 / 1.3; 14.2 / 0.1 / 1.3; 1.0 / 0.1 / 1.3 | 2 of 3 | yes |
| `lime-1` | 207 | 74, 57 | 9.0 / 1.1 / 2.1; 9.1 / 0.6 / 1.6; 9.7 / 1.1 / 2.1 | 3 of 3 | 6.3 / 7.7 / 1.6; 13.8 / 0.1 / 1.5; 16.8 / 0.1 / 1.5 | 2 of 3 | yes |
| `lime-1` | 208 | 55, 46 | 5.0 / 1.1 / 1.4; 4.1 / 0.4 / 1.7; 6.6 / 0.8 / 1.4 | 3 of 3 | 5.1 / 0.1 / 1.5; 4.6 / 0.1 / 1.5; 5.5 / 1.9 / 1.2 | 3 of 3 | yes |
| `lime-1` | 209 | 83, 59 | 7.7 / 1.0 / 1.3; 8.1 / 1.1 / 2.7; 10.6 / 0.8 / 0.0 | 3 of 3 | 1.1 / 0.1 / 1.1; 6.1 / 0.1 / 1.3; 0.9 / 0.1 / 0.9 | 1 of 3 | no |
| `lime-1` | 210 | 82, 66 | 9.7 / 0.6 / 0.0; 9.1 / 0.8 / 0.0; 10.5 / 1.2 / 3.9 | 3 of 3 | 0.8 / 0.1 / 1.3; 16.3 / 0.1 / 3.0; 0.9 / 0.1 / 1.6 | 1 of 3 | no |
| `lime-1` | 211 | 87, 54 | 9.7 / 1.0 / 3.4; 10.6 / 1.0 / 2.1; 10.2 / 0.5 / 2.1 | 3 of 3 | 1.0 / 5.2 / 1.4; 0.8 / 22.5 / 1.1; 1.0 / 0.1 / 1.2 | 0 of 3 | no |
| `lime-1` | 212 | 63, 68 | 9.7 / 0.9 / 2.3; 9.6 / 0.6 / 1.6; 9.4 / 0.5 / 2.1 | 3 of 3 | 0.9 / 0.1 / 1.5; 15.2 / 0.1 / 1.5; 17.8 / 0.1 / 3.6 | 2 of 3 | yes |
| `lime-3` | 201 | 56, 109 | 6.8 / 1.6 / 1.6; 7.7 / 1.0 / 1.7; 5.7 / 0.8 / 1.9 | 3 of 3 | 18.2 / 0.1 / 2.0; 0.8 / 0.1 / 2.2; 0.9 / 0.1 / 2.2 | 1 of 3 | no |
| `lime-3` | 207 | 41, 84 | 2.2 / 0.4 / 1.5; 5.1 / 1.1 / 0.8; 2.9 / 0.8 / 0.6 | 3 of 3 | 10.3 / 0.1 / 2.9; 1.0 / 0.1 / 2.5; 1.0 / 0.1 / 2.6 | 1 of 3 | no |
| `lime-3` | 210 | 45, 81 | 4.6 / 1.1 / 1.3; 4.1 / 1.4 / 1.2; 3.5 / 1.5 / 1.0 | 3 of 3 | 9.9 / 0.1 / 2.7; 1.6 / 0.1 / 2.0; 8.8 / 0.1 / 2.1 | 2 of 3 | yes |
| `lime-3` | 211 | 45, 86 | 5.7 / 1.4 / 0.9; 4.8 / 1.0 / 0.8; 4.4 / 0.9 / 1.1 | 3 of 3 | 11.5 / 0.1 / 2.2; 8.2 / 0.1 / 2.7; 2.1 / 0.1 / 2.7 | 2 of 3 | yes |

Tanks tested: 15. Light recovers in 15, heavy in 7, both in 7.

The +0.5 in per-head growth pulls a small group toward 1 more than a large one, so it counts slightly against the eight survivors when they are compared with the sham.

What each removal freed, mean of three forks (oil to the sediment, bone to the sand as grit):

| Arm | Seed | Light made rare: bodies removed, oil, bone | Its sham: oil, bone | Heavy made rare: bodies removed, oil, bone | Its sham: oil, bone |
|---|---|---|---|---|---|
| `lime-1` | 202 | 74, 983, 0 | 1008, 52 | 44, 614, 81 | 600, 34 |
| `lime-1` | 203 | 72, 854, 0 | 994, 49 | 56, 907, 84 | 753, 37 |
| `lime-1` | 204 | 58, 748, 0 | 843, 47 | 46, 740, 81 | 651, 34 |
| `lime-1` | 205 | 83, 1004, 0 | 1095, 55 | 47, 716, 82 | 634, 27 |
| `lime-1` | 206 | 65, 830, 0 | 900, 51 | 44, 665, 83 | 600, 31 |
| `lime-1` | 207 | 66, 765, 0 | 903, 50 | 49, 782, 83 | 670, 40 |
| `lime-1` | 208 | 47, 668, 0 | 776, 41 | 38, 698, 74 | 638, 33 |
| `lime-1` | 209 | 75, 930, 0 | 974, 52 | 51, 737, 82 | 660, 34 |
| `lime-1` | 210 | 74, 874, 0 | 981, 51 | 58, 834, 85 | 753, 37 |
| `lime-1` | 211 | 79, 1017, 0 | 1105, 56 | 46, 728, 82 | 654, 29 |
| `lime-1` | 212 | 55, 706, 0 | 810, 42 | 60, 982, 85 | 884, 43 |
| `lime-3` | 201 | 48, 658, 0 | 683, 81 | 101, 1473, 270 | 1452, 176 |
| `lime-3` | 207 | 33, 287, 0 | 518, 74 | 76, 1453, 261 | 1194, 178 |
| `lime-3` | 210 | 37, 465, 0 | 579, 86 | 73, 1256, 260 | 1130, 163 |
| `lime-3` | 211 | 37, 463, 0 | 614, 84 | 78, 1431, 260 | 1292, 176 |

## Criteria

| Criterion | Measured | Met |
|---|---|---|
| Two types persist | lime-1 12, lime-3 5 of 12 (at least 8 in one) | yes |
| Not by mutation alone | idle 0 of 12 (at most 2) | yes |
| Only in between | lime-27 0 of 12, against 12 (at least four fewer) | yes |
| Mutual recovery | 7 of 15 tanks (at least two thirds) | no |
| Types differ in what they do | lime-3 diet by type 0.09 (0.03 to 0.16) (at least 0.25, interval above zero) | no |
| Not one kind in two states | lime-3 diet by type minus clone-k diet by state 0.09 (0.03 to 0.16) (interval above zero); state scored in 12 of 12 clone-k tanks | yes |

Failure conditions: Both types persistent in fewer than 4 seeds of every lime arm: no. Mutual recovery in fewer than a third of tested tanks: no. Extinction in more than 3 seeds of a lime arm: no.

**Reading by the written rules:** Slow replacement again: two inherited types are present, but they do not both recover when made rare. This is a failure of coexistence.

Other arms, for the record: lime-9 0 of 12, clone 0, clone-k 0, shuffle 0. Tested tanks by arm: lime-1 11, lime-3 4, lime-9 0.
