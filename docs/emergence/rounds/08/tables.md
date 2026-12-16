# Round 8 · Stay: tables

Worked out by [analyze.ts](analyze.ts) from [panel.jsonl](panel.jsonl): 72 tanks, source 96604fe7de2e1ec18b9a314004804a7d82fb9cd3. Each tank is a copy of its seed's Bask tank from day 150, run to day 550. The window is the last 100 days. A grown body is one that has divided; classes are of grown bodies with 8 units kept, as in round 7.

## The fork day

| Seed | Bodies marked: eaters' line, the rest | Of each line, with an inherited mouth of 11 or 12 | Eaters' line by diet: none, light-catcher, middle eater, wide eater | The rest by diet | Yardstick mouth |
|---|---|---|---|---|---|
| 801 | 159, 19 | 159, 0 | 91, 53, 0, 15 | 9, 10, 0, 0 | 35 |
| 802 | 118, 72 | 118, 1 | 63, 19, 0, 36 | 39, 33, 0, 0 | 37 |
| 803 | 181, 11 | 181, 0 | 102, 33, 0, 46 | 5, 6, 0, 0 | 36 |
| 804 | 72, 159 | 72, 2 | 35, 2, 0, 35 | 85, 74, 0, 0 | 36 |
| 805 | 146, 26 | 146, 0 | 78, 36, 0, 32 | 15, 11, 0, 0 | 36 |
| 806 | 164, 14 | 164, 2 | 86, 38, 0, 40 | 8, 6, 0, 0 | 37 |
| 807 | 135, 46 | 135, 1 | 78, 26, 0, 31 | 25, 21, 0, 0 | 36 |
| 808 | 192, 12 | 192, 8 | 104, 38, 0, 50 | 8, 4, 0, 0 | 36 |

## Counts A and B, tank by tank

Each cell: the fewest wide eaters on any day of the window · the fewest middle and wide eaters together · the share of oil kept that came from other bodies (count B) · the part of that oil kept by eaters wide by inheritance. **Bold** where A holds (ten wide eaters every day).

| Seed | `live` | `stop` | `size` | `mouth` | `both` | `size-eaters` | `size-rest` | `mouth-eaters` | `mouth-rest` |
|---|---|---|---|---|---|---|---|---|---|
| 801 | 0 · 0 · 0% · – | 0 · 0 · 0% · 0% | 0 · 0 · 0% · – | 0 · 0 · 1% · 100% | 0 · 0 · 0% · – | 0 · 0 · 0% · – | 0 · 0 · 0% · – | 0 · 0 · 0% · 100% | 0 · 0 · 0% · – |
| 802 | 0 · 0 · 0% · 100% | 0 · 0 · 0% · – | 0 · 0 · 0% · – | 0 · 0 · 0% · 0% | 0 · 0 · 0% · – | 0 · 0 · 0% · – | 1 · 1 · 13% · 100% | 0 · 0 · 0% · – | 0 · 0 · 0% · – |
| 803 | 9 · 9 · 10% · 100% | **36 · 36 · 16% · 100%** | 0 · 0 · 0% · – | **22 · 22 · 14% · 100%** | **20 · 20 · 13% · 100%** | 0 · 0 · 0% · – | 0 · 0 · 0% · – | 5 · 5 · 9% · 100% | 6 · 6 · 12% · 100% |
| 804 | 0 · 0 · 0% · 100% | **19 · 19 · 14% · 100%** | **17 · 17 · 12% · 100%** | 0 · 0 · 0% · – | **16 · 16 · 8% · 100%** | **13 · 13 · 6% · 100%** | 0 · 0 · 0% · – | **11 · 11 · 6% · 100%** | 1 · 1 · 5% · 100% |
| 805 | 0 · 0 · 3% · 100% | **20 · 20 · 13% · 100%** | 0 · 0 · 0% · – | **15 · 15 · 12% · 100%** | **13 · 13 · 11% · 100%** | 0 · 0 · 0% · – | 0 · 0 · 0% · – | 2 · 2 · 7% · 100% | 0 · 0 · 0% · – |
| 806 | 0 · 0 · 0% · – | **25 · 25 · 15% · 100%** | 0 · 0 · 0% · – | 7 · 7 · 10% · 100% | **27 · 27 · 15% · 100%** | 0 · 0 · 0% · – | 0 · 0 · 0% · – | 1 · 1 · 8% · 100% | 0 · 0 · 8% · 100% |
| 807 | 0 · 0 · 0% · – | 4 · 4 · 10% · 93% | 0 · 0 · 0% · – | 9 · 9 · 14% · 100% | **11 · 11 · 10% · 95%** | 0 · 0 · 0% · – | 0 · 0 · 0% · – | **18 · 18 · 14% · 100%** | 0 · 0 · 0% · 100% |
| 808 | 0 · 0 · 0% · – | 9 · 9 · 9% · 100% | 0 · 0 · 0% · – | **15 · 15 · 13% · 100%** | **16 · 16 · 10% · 100%** | 0 · 0 · 0% · – | 0 · 0 · 0% · – | **11 · 11 · 13% · 100%** | 0 · 0 · 0% · – |

## Keeps and loses

Standing seeds, where A holds in `stop`: 803, 804, 805, 806 (4 of 8). An arm keeps eaters with A in at least 3 of them and loses them with A in at most 1.

| Arm | Stops | A in all seeds | A among the standing seeds | B at 5% or more | Called |
|---|---|---|---|---|---|
| `live` | nothing | 0 of 8 | 0 of 4 | 1 of 8 | not called |
| `stop` | every number, in everyone | 4 of 8 | 4 of 4 | 6 of 8 | not called |
| `size` | adult size, in everyone | 1 of 8 | 1 of 4 | 1 of 8 | not called |
| `mouth` | mouth, in everyone | 3 of 8 | 2 of 4 | 5 of 8 | not called |
| `both` | adult size and mouth, in everyone | 6 of 8 | 4 of 4 | 6 of 8 | not called |
| `size-eaters` | adult size, in the eaters' line | 1 of 8 | 1 of 4 | 1 of 8 | not called |
| `size-rest` | adult size, in the rest | 0 of 8 | 0 of 4 | 1 of 8 | not called |
| `mouth-eaters` | mouth, in the eaters' line | 3 of 8 | 1 of 4 | 6 of 8 | not called |
| `mouth-rest` | mouth, in the rest | 0 of 8 | 0 of 4 | 2 of 8 | not called |

## Count C: what became of the eaters' line

Each cell: bodies of the eaters' line and of the rest on the last day · the eaters' line as a share of all bodies · the share of that line still wide by inheritance · the share of the oil that line kept in the window that came from light (– if it kept none) · bodies of the rest that are wide by inheritance on the last day.

| Seed | `live` | `stop` | `size` | `mouth` | `both` | `size-eaters` | `size-rest` | `mouth-eaters` | `mouth-rest` |
|---|---|---|---|---|---|---|---|---|---|
| 801 | 0, 151 · 0% · 0% · – · 0 | 0, 162 · 0% · 0% · – · 0 | 0, 204 · 0% · 0% · – · 0 | 0, 183 · 0% · 0% · – · 124 | 0, 163 · 0% · 0% · – · 0 | 0, 160 · 0% · 0% · – · 0 | 0, 162 · 0% · 0% · – · 0 | 107, 93 · 54% · 100% · 96% · 0 | 219, 0 · 100% · 0% · 94% · 0 |
| 802 | 0, 168 · 0% · 0% · 71% · 0 | 0, 185 · 0% · 0% · – · 0 | 0, 186 · 0% · 0% · – · 0 | 0, 161 · 0% · 0% · – · 0 | 0, 174 · 0% · 0% · – · 0 | 0, 166 · 0% · 0% · – · 0 | 112, 0 · 100% · 89% · 81% · 0 | 0, 202 · 0% · 0% · – · 0 | 0, 160 · 0% · 0% · – · 0 |
| 803 | 141, 0 · 100% · 16% · 83% · 0 | 142, 28 · 84% · 100% · 76% · 0 | 192, 0 · 100% · 0% · 91% · 0 | 65, 62 · 51% · 100% · 73% · 57 | 184, 0 · 100% · 100% · 81% · 0 | 198, 0 · 100% · 0% · 92% · 0 | 185, 0 · 100% · 3% · 94% · 0 | 21, 121 · 15% · 100% · 51% · 0 | 151, 0 · 100% · 9% · 81% · 0 |
| 804 | 160, 20 · 89% · 6% · 92% · 0 | 55, 153 · 26% · 100% · 47% · 0 | 37, 187 · 17% · 100% · 39% · 0 | 0, 158 · 0% · 0% · – · 0 | 57, 218 · 21% · 100% · 49% · 0 | 37, 211 · 15% · 100% · 38% · 0 | 164, 0 · 100% · 0% · 91% · 0 | 42, 138 · 23% · 100% · 58% · 0 | 2, 150 · 1% · 100% · 48% · 0 |
| 805 | 211, 0 · 100% · 0% · 91% · 0 | 49, 106 · 32% · 100% · 62% · 0 | 0, 227 · 0% · 0% · – · 0 | 49, 79 · 38% · 100% · 80% · 79 | 48, 121 · 28% · 100% · 62% · 0 | 0, 150 · 0% · 0% · – · 0 | 0, 229 · 0% · 0% · 92% · 0 | 31, 107 · 22% · 100% · 73% · 0 | 175, 0 · 100% · 0% · 92% · 0 |
| 806 | 134, 0 · 100% · 0% · 100% · 0 | 167, 0 · 100% · 100% · 82% · 0 | 153, 0 · 100% · 0% · 98% · 0 | 124, 0 · 100% · 100% · 88% · 0 | 143, 0 · 100% · 100% · 82% · 0 | 153, 0 · 100% · 0% · 98% · 0 | 139, 0 · 100% · 0% · 97% · 0 | 127, 0 · 100% · 100% · 90% · 0 | 127, 0 · 100% · 0% · 90% · 0 |
| 807 | 0, 200 · 0% · 0% · – · 0 | 12, 183 · 6% · 100% · 51% · 0 | 0, 192 · 0% · 0% · – · 0 | 93, 0 · 100% · 100% · 86% · 0 | 45, 140 · 24% · 100% · 60% · 0 | 0, 190 · 0% · 0% · – · 0 | 148, 0 · 100% · 0% · 92% · 0 | 51, 150 · 25% · 100% · 53% · 0 | 151, 0 · 100% · 2% · 93% · 0 |
| 808 | 179, 0 · 100% · 0% · 91% · 0 | 200, 0 · 100% · 100% · 87% · 0 | 197, 0 · 100% · 0% · 91% · 0 | 136, 0 · 100% · 100% · 83% · 0 | 245, 0 · 100% · 100% · 85% · 0 | 197, 0 · 100% · 0% · 91% · 0 | 156, 0 · 100% · 0% · 91% · 0 | 95, 0 · 100% · 100% · 87% · 0 | 179, 0 · 100% · 0% · 91% · 0 |

## Mouths and adult sizes on the last day

Each cell: median inherited mouth of the eaters' line and of the rest · median adult size of each.

| Seed | Day 151 in `stop` | `live` | `stop` | `size` | `mouth` | `both` | `size-eaters` | `size-rest` | `mouth-eaters` | `mouth-rest` |
|---|---|---|---|---|---|---|---|---|---|---|
| 801 | 11, 10 · 34, 36 | –, 7 · –, 38 | –, 10 · –, 36 | –, 7 · –, 36 | –, 10 · –, 38 | –, 10 · –, 36 | –, 7 · –, 38 | –, 7 · –, 36 | 11, 7 · 36, 36 | 8, – · 34, – |
| 802 | 12, 10 · 32, 30 | –, 7 · –, 38 | –, 9 · –, 32 | –, 3 · –, 32 | –, 9 · –, 36 | –, 9 · –, 32 | –, 7 · –, 36 | 9, – · 52, – | –, 6 · –, 34 | –, 9 · –, 36 |
| 803 | 12, 9 · 30, 26 | 6, – · 42, – | 12, 10 · 32, 30 | 7, – · 30, – | 12, 10 · 48, 38 | 11, – · 30, – | 5, – · 30, – | 8, – · 42, – | 12, 7 · 50, 40 | 6, – · 38, – |
| 804 | 12, 8 · 28, 24 | 9, 4 · 40, 34 | 12, 8 · 30, 26 | 12, 1 · 28, 24 | –, 8 · –, 36 | 12, 5 · 30, 24 | 12, 1 · 30, 30 | 7, – · 38, – | 12, 7 · 46, 36 | 12, 7 · 42, 38 |
| 805 | 11, 10 · 32, 30 | 7, – · 34, – | 12, 10 · 38, 32 | –, 4 · –, 32 | 12, 10 · 52, 42 | 12, 10 · 38, 34 | –, 7 · –, 38 | –, 7 · –, 32 | 12, 7 · 52, 38 | 7, – · 42, – |
| 806 | 12, 10 · 32, 26 | 4, – · 36, – | 12, – · 34, – | 6, – · 34, – | 11, – · 44, – | 12, – · 36, – | 6, – · 34, – | 7, – · 40, – | 11, – · 44, – | 6, – · 38, – |
| 807 | 12, 10 · 30, 30 | –, 6 · –, 36 | 12, 10 · 32, 30 | –, 7 · –, 30 | 12, – · 54, – | 12, 10 · 32, 30 | –, 1 · –, 32 | 6, – · 40, – | 12, 7 · 52, 30 | 8, – · 40, – |
| 808 | 12, 11 · 28, 26 | 7, – · 32, – | 11, – · 30, – | 7, – · 30, – | 12, – · 40, – | 11, – · 30, – | 7, – · 30, – | 7, – · 38, – | 12, – · 50, – | 7, – · 32, – |

## Count D: living bodies against the yardstick mouth

Bodies not wide by inheritance, as they are on the day: too narrow for the yardstick mouth, fitting it, too wide for it. The median over the window.

| Seed | `live` | `stop` | `size` | `mouth` | `both` | `size-eaters` | `size-rest` | `mouth-eaters` | `mouth-rest` |
|---|---|---|---|---|---|---|---|---|---|
| 801 | 0, 10, 138 | 0, 18, 144.5 | 0, 16, 187 | 0, 5, 53 | 0, 17, 144.5 | 0, 15, 140 | 0, 17, 143 | 0, 11.5, 87 | 0, 25.5, 191 |
| 802 | 0, 28, 125 | 0, 55, 123 | 0, 57.5, 121 | 0, 35, 124 | 0, 58, 120 | 0, 49, 122.5 | 0, 1, 17 | 0, 46, 161 | 0, 39, 126 |
| 803 | 0, 3, 96.5 | 0, 3, 25 | 0, 61.5, 130.5 | 0, 0, 25.5 | 0, 0, 0 | 0, 62.5, 130 | 0, 12, 158 | 0, 7, 110 | 0, 4, 96 |
| 804 | 0, 17, 152.5 | 0, 49, 96.5 | 0, 70, 83 | 0, 24, 134 | 0, 93, 140 | 0, 57, 159 | 0, 23, 133 | 0, 12, 146 | 0, 15, 123 |
| 805 | 0, 27, 172 | 0, 10, 85.5 | 0, 47.5, 178 | 0, 0, 0 | 0, 11, 98.5 | 0, 20, 133 | 0, 46, 182 | 0, 5, 90.5 | 0, 14, 161 |
| 806 | 0, 31, 100 | 0, 0, 0 | 0, 43, 103 | 0, 0, 0 | 0, 0, 0 | 0, 43, 103 | 0, 25, 110.5 | 0, 0, 0 | 0, 7, 80 |
| 807 | 0, 25, 174 | 0, 35, 112.5 | 0, 63.5, 128 | 0, 0, 0 | 0, 30, 102 | 0, 45, 138.5 | 0, 14, 130 | 0, 17, 113 | 0, 13, 129 |
| 808 | 0, 39, 135 | 0, 0, 0 | 0, 66, 130 | 0, 0, 0 | 0, 0, 0 | 0, 66, 130 | 0, 20.5, 131.5 | 0, 0, 0 | 0, 39, 135 |

## What the plan calls it

| Name | Met | What it rests on |
|---|---|---|
| The contrast repeats | no | 4 standing seeds; `live` not called (A in 0 of them) |
| Size is what moves | not given | `size` not called, `mouth` not called |
| Mouth is what moves | not given | `size` not called, `mouth` not called |
| Either stop is enough | not given | `size` not called, `mouth` not called |
| Neither alone | not given | `size` not called, `mouth` not called |
| The two together | not given | `both` not called |
| Something else moves | not given | `both` not called |
| The rest outgrow the eaters | not given | `size` not called; `size-rest` not called, `size-eaters` not called |
| The eaters' own growth costs them | not given | `size` not called; `size-rest` not called, `size-eaters` not called |
| The eaters' line narrows its own mouths | not given | `mouth` not called; `mouth-eaters` not called, `mouth-rest` not called |
| The rest's mouths cost the eaters | not given | `mouth` not called; `mouth-eaters` not called, `mouth-rest` not called |
| The eaters' line turns to light | not given | in `live`: 4 of 8 tanks |
| The eaters' line dies out | not given | in `live`: 3 of 8 tanks |

## The forecasts

| | Forecast | Panel |
|---|---|---|
| 1 | `stop` has A in at least 5 of 8 and `live` in at most 2 | 4 and 0 |
| 2 | `mouth` keeps eaters | not called |
| 3 | `mouth` has A in at least as many tanks as `size` | 3 and 1 |
| 4 | `both` keeps eaters | not called |
| 5 | In `live` the eaters' line is a tenth or more of all bodies on the last day in at least 5 of 8 | 5 of 8 |
| 6 | `mouth-eaters` has A in more tanks than `mouth-rest` | 3 and 0 |
| 7 | `size-rest` has A in no more tanks than `size-eaters` | 0 and 1 |
