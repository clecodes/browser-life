# Round 10 · Kin: tables

Worked out by [analyze.ts](analyze.ts) from [panel.jsonl](panel.jsonl): 56 lines, source 345ecd56e3181fa865276f4487ce23420a1c6b0d. Every tank is Veer's world and runs to day 550. Three arms are copied on day 300 with mutation off; `still` has mutation off from the first tick. The window is the last 100 days. A grown body is one that has divided; its way of living is read from what it has kept in its own life, with 8 units or more kept: a hunter has a fifth or more from bodies other than its own young, a sipper more than four fifths from particles and scraps. With no light in this world every such body is one or the other.

## Ways of living, tank by tank

Each cell: the fewest hunters · sippers on any day of the window, in the tank, then the same in its copy with mutation off. **Bold** where count Q holds: ten hunters and ten sippers on every day, in the tank and in the copy. *Italic* where only H holds: ten hunters on every day in both. `still` has no copy.

| Seed | `usual` | `narrow` | `locked` | `still` |
|---|---|---|---|---|
| 1001 | 9 · 86 ; 16 · 85 | **15 · 75 ; 27 · 60** | 0 · 151 ; 0 · 149 | 0 · 97 |
| 1002 | 6 · 100 ; 9 · 87 | 7 · 77 ; 13 · 88 | 0 · 159 ; 0 · 158 | 0 · 82 |
| 1003 | **10 · 71 ; 15 · 67** | **10 · 88 ; 14 · 83** | 0 · 148 ; 0 · 154 | 0 · 116 |
| 1004 | 7 · 83 ; 8 · 90 | **18 · 69 ; 26 · 72** | 0 · 147 ; 0 · 152 | 0 · 83 |
| 1005 | **10 · 77 ; 10 · 80** | **15 · 86 ; 16 · 93** | 0 · 155 ; 0 · 148 | 0 · 93 |
| 1006 | 9 · 87 ; 16 · 61 | **11 · 89 ; 12 · 93** | 0 · 158 ; 0 · 151 | 0 · 105 |
| 1007 | **19 · 75 ; 15 · 78** | **12 · 92 ; 13 · 101** | 0 · 153 ; 0 · 137 | 0 · 97 |
| 1008 | **14 · 68 ; 11 · 89** | **11 · 64 ; 12 · 91** | 0 · 142 ; 0 · 148 | 0 · 97 |

## The counts by arm

Every count but the first needs the tank and, where the arm has one, its copy.

| Arm | Founders' mouth | Mutation | Ten hunters all window in the living tank alone | H: hunters kept | Q: hunters and sippers kept | Tanks in which any body was ever swallowed | Empty by the end, tank or copy |
|---|---|---|---|---|---|---|---|
| `usual` | 11 | on | 4 of 8 | 4 of 8 | 4 of 8 | 8 of 8 | 0 of 8 |
| `narrow` | 9 | on | 7 of 8 | 7 of 8 | 7 of 8 | 8 of 8 | 0 of 8 |
| `locked` | 9 | on, the mouth held still | 0 of 8 | 0 of 8 | 0 of 8 | 8 of 8 | 0 of 8 |
| `still` | 9 | off from the first tick | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 |

Seeds where one arm has Q and the other does not:

- `usual` and not `narrow`: none. `narrow` and not `usual`: 1001, 1004, 1006.
- `usual` and not `locked`: 1003, 1005, 1007, 1008. `locked` and not `usual`: none.
- `usual` and not `still`: 1003, 1005, 1007, 1008. `still` and not `usual`: none.
- `narrow` and not `locked`: 1001, 1003, 1004, 1005, 1006, 1007, 1008. `locked` and not `narrow`: none.
- `narrow` and not `still`: 1001, 1003, 1004, 1005, 1006, 1007, 1008. `still` and not `narrow`: none.
- `locked` and not `still`: none. `still` and not `locked`: none.

## How the hunters came

Tanks only. Each cell: the first day on which a body that was not the eater's young was swallowed · the first day with ten hunters (noisy early: a young body that swallows one starving neighbour counts) · bodies swallowed over the whole run that were not the eater's young · every body swallowed over the whole run, a parent's own young included.

| Seed | `usual` | `narrow` | `locked` | `still` |
|---|---|---|---|---|
| 1001 | day 1 · day 3 · 34062 · 34103 | day 5 · day 40 · 25615 · 25656 | day 16 · never · 54 · 54 | never · never · 0 · 0 |
| 1002 | day 1 · day 3 · 33083 · 33132 | day 4 · day 78 · 27266 · 27289 | day 9 · never · 45 · 45 | never · never · 0 · 0 |
| 1003 | day 1 · day 4 · 37090 · 37168 | day 3 · day 4 · 21384 · 21421 | day 10 · never · 27 · 27 | never · never · 0 · 0 |
| 1004 | day 1 · day 2 · 33498 · 33546 | day 4 · day 50 · 23338 · 23358 | day 7 · never · 64 · 64 | never · never · 0 · 0 |
| 1005 | day 1 · day 2 · 32225 · 32281 | day 3 · day 40 · 26987 · 27036 | day 6 · never · 43 · 43 | never · never · 0 · 0 |
| 1006 | day 1 · day 3 · 32507 · 32562 | day 3 · day 50 · 24528 · 24586 | day 4 · never · 56 · 56 | never · never · 0 · 0 |
| 1007 | day 1 · day 3 · 29492 · 29552 | day 5 · day 11 · 19792 · 19846 | day 7 · never · 68 · 68 | never · never · 0 · 0 |
| 1008 | day 1 · day 3 · 28340 · 28386 | day 4 · day 30 · 30653 · 30719 | day 13 · never · 21 · 21 | never · never · 0 · 0 |

## Who is in the tanks on the last day

Tanks only. Each cell: bodies · median mouth · bodies with a mouth of 7 or less, 8, 9, 10, 11, 12 · the hunters' median mouth and dividing size · the sippers' median mouth and dividing size · the founders with a living descendant, and with a living hunter descendant.

| Seed | `usual` | `narrow` | `locked` | `still` |
|---|---|---|---|---|
| 1001 | 246 · 11.5 · 0, 3, 13, 41, 66, 123 · 12 and 40 · 11 and 20 · 1 and 1 | 247 · 11 · 0, 0, 0, 29, 106, 112 · 12 and 34 · 11 and 20 · 1 and 1 | 346 · 9 · 0, 0, 346, 0, 0, 0 · – and – · 9 and 18 · 1 and 0 | 322 · 9 · 0, 0, 322, 0, 0, 0 · – and – · 9 and 16 · 1 and 0 |
| 1002 | 227 · 11 · 0, 2, 35, 62, 41, 87 · 12 and 50 · 10.5 and 20 · 1 and 1 | 250 · 11 · 0, 0, 6, 54, 96, 94 · 12 and 60 · 11 and 20 · 1 and 1 | 350 · 9 · 0, 0, 350, 0, 0, 0 · – and – · 9 and 18 · 1 and 0 | 333 · 9 · 0, 0, 333, 0, 0, 0 · – and – · 9 and 16 · 1 and 0 |
| 1003 | 236 · 12 · 0, 0, 1, 12, 49, 174 · 12 and 54 · 12 and 18 · 1 and 1 | 260 · 11 · 0, 1, 14, 78, 114, 53 · 12 and 41 · 11 and 20 · 1 and 1 | 338 · 9 · 0, 0, 338, 0, 0, 0 · – and – · 9 and 18 · 1 and 0 | 342 · 9 · 0, 0, 342, 0, 0, 0 · – and – · 9 and 16 · 1 and 0 |
| 1004 | 269 · 11 · 0, 0, 13, 59, 104, 93 · 12 and 52 · 11 and 20 · 1 and 1 | 255 · 11 · 0, 0, 0, 59, 97, 99 · 12 and 34 · 11 and 20 · 1 and 1 | 347 · 9 · 0, 0, 347, 0, 0, 0 · – and – · 9 and 18 · 1 and 0 | 326 · 9 · 0, 0, 326, 0, 0, 0 · – and – · 9 and 16 · 1 and 0 |
| 1005 | 211 · 12 · 0, 2, 5, 1, 28, 175 · 12 and 50 · 12 and 18 · 1 and 1 | 230 · 12 · 0, 0, 0, 0, 30, 200 · 12 and 42 · 12 and 20 · 1 and 1 | 338 · 9 · 0, 0, 338, 0, 0, 0 · – and – · 9 and 18 · 1 and 0 | 315 · 9 · 0, 0, 315, 0, 0, 0 · – and – · 9 and 16 · 1 and 0 |
| 1006 | 235 · 12 · 0, 0, 0, 0, 53, 182 · 12 and 44 · 12 and 20 · 1 and 1 | 241 · 11 · 0, 3, 17, 35, 73, 113 · 12 and 40 · 11 and 20 · 1 and 1 | 345 · 9 · 0, 0, 345, 0, 0, 0 · – and – · 9 and 18 · 1 and 0 | 329 · 9 · 0, 0, 329, 0, 0, 0 · – and – · 9 and 16 · 1 and 0 |
| 1007 | 232 · 12 · 0, 0, 1, 32, 76, 123 · 12 and 42 · 11 and 20 · 1 and 1 | 256 · 12 · 0, 1, 6, 40, 59, 150 · 12 and 32 · 11 and 18 · 1 and 1 | 341 · 9 · 0, 0, 341, 0, 0, 0 · – and – · 9 and 18 · 1 and 0 | 317 · 9 · 0, 0, 317, 0, 0, 0 · – and – · 9 and 16 · 1 and 0 |
| 1008 | 237 · 12 · 0, 0, 2, 34, 62, 139 · 12 and 50 · 12 and 20 · 1 and 1 | 240 · 12 · 0, 0, 1, 24, 74, 141 · 12 and 40 · 12 and 20 · 1 and 1 | 331 · 9 · 0, 0, 331, 0, 0, 0 · – and – · 9 and 18 · 1 and 0 | 336 · 9 · 0, 0, 336, 0, 0, 0 · – and – · 9 and 16 · 1 and 0 |

## Kind or stage: who a hunter's parent was

On the last day, of the hunters whose parent was a hunter or a sipper when it bore them, the share whose parent was a hunter (and how many hunters that is of) · the same share of sippers. First in the tank, then in its copy with mutation off, where every child born after day 300 is an exact copy of its parent (a body born before then and still alive is counted with the parent it had). `still` has no copy.

| Seed | `usual` | `narrow` | `locked` | `still` |
|---|---|---|---|---|
| 1001 | 94.1% of 17 · 2.0% of 98 ; 89.7% of 29 · 6.3% of 96 | 100.0% of 16 · 2.9% of 102 ; 95.3% of 43 · 1.5% of 68 | – of 0 · 0.0% of 169 ; – of 0 · 0.0% of 155 | – of 0 · 0.0% of 157 |
| 1002 | 100.0% of 14 · 1.0% of 105 ; 100.0% of 28 · 6.0% of 100 | 100.0% of 10 · 0.0% of 115 ; 95.2% of 21 · 3.3% of 90 | – of 0 · 0.0% of 191 ; – of 0 · 0.0% of 168 | – of 0 · 0.0% of 163 |
| 1003 | 83.3% of 12 · 6.7% of 104 ; 90.0% of 20 · 2.2% of 91 | 100.0% of 18 · 1.0% of 105 ; 95.8% of 24 · 1.0% of 102 | – of 0 · 0.0% of 168 ; – of 0 · 0.0% of 177 | – of 0 · 0.0% of 171 |
| 1004 | 83.3% of 12 · 1.5% of 130 ; 100.0% of 17 · 0.0% of 100 | 95.0% of 20 · 2.8% of 108 ; 100.0% of 27 · 0.0% of 101 | – of 0 · 0.0% of 176 ; – of 0 · 0.0% of 173 | – of 0 · 0.0% of 161 |
| 1005 | 85.7% of 14 · 3.2% of 95 ; 84.2% of 19 · 7.5% of 107 | 88.5% of 26 · 4.3% of 94 ; 100.0% of 27 · 0.0% of 125 | – of 0 · 0.0% of 163 ; – of 0 · 0.0% of 157 | – of 0 · 0.0% of 152 |
| 1006 | 93.8% of 16 · 0.0% of 97 ; 81.8% of 22 · 1.1% of 88 | 95.0% of 20 · 1.0% of 98 ; 100.0% of 17 · 6.2% of 97 | – of 0 · 0.0% of 166 ; – of 0 · 0.0% of 169 | – of 0 · 0.0% of 163 |
| 1007 | 95.2% of 21 · 3.0% of 99 ; 95.8% of 24 · 3.4% of 89 | 92.9% of 28 · 2.0% of 98 ; 69.6% of 23 · 7.1% of 127 | – of 0 · 0.0% of 164 ; – of 0 · 0.0% of 179 | – of 0 · 0.0% of 155 |
| 1008 | 94.7% of 19 · 1.0% of 100 ; 95.5% of 22 · 1.0% of 97 | 86.4% of 22 · 2.0% of 99 ; 100.0% of 19 · 4.5% of 112 | – of 0 · 0.0% of 165 ; – of 0 · 0.0% of 162 | – of 0 · 0.0% of 156 |

## Wide by inheritance, and what a viewer could sort by size

Tanks only, over the body-days of the window. Not counts and not named. Each cell: the share of hunters whose inherited mouth and dividing size leave them a gape too wide for a particle when grown · the same share of sippers · the share of hunters holding 20 units of oil or more · the share of sippers holding less · the share of kept oil that came from bodies not the eater's young, with what parents kept from their own young left out of both the part and the whole · such bodies swallowed per hundred body-days.

| Seed | `usual` | `narrow` | `locked` | `still` |
|---|---|---|---|---|
| 1001 | 91.9% · 5.6% · 35.5% · 98.8% · 14% · 17.36 | 98.4% · 2.3% · 32.4% · 98.6% · 14% · 16.31 | 0.0% · 0.0% · 0.0% · 100.0% · 0% · 0.03 | – · 0.0% · – · 100.0% · 0% · 0.00 |
| 1002 | 94.8% · 1.1% · 68.7% · 98.8% · 16% · 18.60 | 94.6% · 1.4% · 72.3% · 98.9% · 18% · 20.79 | 0.0% · 0.0% · 0.0% · 100.0% · 0% · 0.02 | – · 0.0% · – · 100.0% · 0% · 0.00 |
| 1003 | 91.7% · 1.7% · 67.4% · 99.6% · 19% · 27.82 | 96.8% · 1.4% · 50.2% · 99.6% · 14% · 16.37 | – · 0.0% · – · 100.0% · 0% · 0.02 | – · 0.0% · – · 100.0% · 0% · 0.00 |
| 1004 | 95.0% · 1.7% · 65.4% · 99.6% · 18% · 22.09 | 96.0% · 3.7% · 36.4% · 99.1% · 15% · 18.48 | 0.0% · 0.0% · 0.0% · 100.0% · 0% · 0.02 | – · 0.0% · – · 100.0% · 0% · 0.00 |
| 1005 | 90.2% · 1.2% · 51.1% · 99.9% · 18% · 27.44 | 89.8% · 6.4% · 35.8% · 99.4% · 17% · 19.62 | – · 0.0% · – · 100.0% · 0% · 0.03 | – · 0.0% · – · 100.0% · 0% · 0.00 |
| 1006 | 91.5% · 1.0% · 52.5% · 99.9% · 15% · 21.35 | 93.3% · 1.8% · 35.3% · 99.7% · 15% · 18.43 | 0.0% · 0.0% · 0.0% · 100.0% · 0% · 0.02 | – · 0.0% · – · 100.0% · 0% · 0.00 |
| 1007 | 96.6% · 3.4% · 42.6% · 98.5% · 17% · 21.29 | 90.5% · 2.1% · 14.9% · 99.7% · 11% · 16.35 | – · 0.0% · – · 100.0% · 0% · 0.03 | – · 0.0% · – · 100.0% · 0% · 0.00 |
| 1008 | 97.9% · 1.6% · 57.2% · 98.6% · 19% · 24.22 | 95.6% · 2.3% · 43.3% · 99.4% · 18% · 22.21 | – · 0.0% · – · 100.0% · 0% · 0.02 | – · 0.0% · – · 100.0% · 0% · 0.00 |

## What the plan calls it

| Name | Met | What it rests on |
|---|---|---|
| The instrument holds | **yes** | `still`: 8 of 8 tanks in which no body was ever swallowed; 8 of 8 with ten sippers on every day of the window |
| Made | **yes** | Q in 7 of 8 `narrow`, 4 of 8 `usual` |
| Made without the mouth | no | Q in 0 of 8 `locked` |
| The mouth is needed | **yes** | Q in 7 of 8 `narrow`, 0 of 8 `locked`; swallowing in `locked` under half of `narrow`'s on 8 of 8 seeds |
| Given, not made | no | Q in 7 of 8 `narrow`, 0 of 8 `locked`, 4 of 8 `usual` |
| The founders cost the tank its hunters | no | Q in 7 of 8 `narrow`, 4 of 8 `usual` |
| A hunter is a kind | **yes** | in 6 of 7 such copies, four fifths of hunters and at most a fifth of sippers had a hunter for a parent |
| A hunter is a stage of life | no | in 0 of 7 such copies, fewer than half of hunters had a hunter for a parent |

The seeds behind those rows, worked out on the unrounded numbers:

- `narrow` seeds with H: 1001, 1003, 1004, 1005, 1006, 1007, 1008.
- Of those, copies that meet the lines for a kind: 1001, 1003, 1004, 1005, 1006, 1008. For a stage: none.
- Seeds on which swallowing in `locked` is under half of `narrow`'s: 1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008.
- `narrow` seeds with H in which size alone sorts four fifths of hunters and four fifths of sippers: none.

The reference did not hold on these seeds: Q in 4 of 8 `usual` tanks. "Given" cannot be named.

## What the page says and where it opens, by the plan's rule

**Made, and the mouth is needed.** The page opens on `narrow`, seed 1001, the lowest-numbered seed of that arm with Q.

## The forecasts

| | Forecast | Panel | |
|---|---|---|---|
| 1 | Q in at least 5 of 8 `usual` tanks | 4 of 8 | **failed** |
| 2 | Q in at least 5 of 8 `narrow` tanks, and no more than 2 below `usual` | 7 of 8, `usual` 4 | held |
| 3 | Q in at most 2 of 8 `locked` tanks, and swallowing there under half of `narrow`'s on at least 6 of 8 seeds | 0 of 8 (H in 0); 8 of 8 seeds | held |
| 4 | "A hunter is a kind" is met | 6 of 7 copies | held |
| 5 | Size alone sorts four fifths of hunters and four fifths of sippers in at least 6 of 8 `narrow` tanks with H | 0 of 7 | **failed** |

Expected from the development seeds, so checks and not forecasts:

| | Check | Panel | |
|---|---|---|---|
| a | `still`: at least 100 sippers on every day of the window in every tank | 2 of 8 | **failed** |
| b | In `narrow`, the median mouth on the last day is 11 or more in at least 6 of 8 tanks | 8 of 8 | held |
| c | No tank and no copy is empty at day 550 | 0 `usual`, 0 `narrow`, 0 `locked`, 0 `still` | held |
