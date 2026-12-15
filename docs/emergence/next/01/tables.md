# The mirror arm: tables

Worked out by [analyze.ts](analyze.ts) from [panel.jsonl](panel.jsonl): 48 lines, source c857e82a8faeed2e06e816401c37e59ee50ab44d. Every tank is Kin's world, starts from 160 founders with a mouth of 9, and runs to day 550. Every arm is copied on day 300 with mutation off. The window is the last 100 days. A grown body is one that has divided; its way of living is read from what it has kept in its own life, with 8 units or more kept: a hunter has a fifth or more from bodies other than its own young, a sipper more than four fifths from particles and scraps. With no light in this world every such body is one or the other.

## Ways of living, tank by tank

Each cell: the fewest hunters · sippers on any day of the window, in the tank, then the same in its copy with mutation off. **Bold** where count Q holds: ten hunters and ten sippers on every day, in the tank and in the copy. *Italic* where only H holds: ten hunters on every day in both.

| Seed | `mirror` | `narrow` | `locked` |
|---|---|---|---|
| 1101 | 0 · 42 ; 59 · 26 | **16 · 86 ; 19 · 86** | 0 · 146 ; 0 · 154 |
| 1102 | 0 · 33 ; 0 · 99 | **14 · 77 ; 27 · 43** | 0 · 144 ; 0 · 147 |
| 1103 | 0 · 82 ; 47 · 21 | **14 · 78 ; 14 · 87** | 0 · 152 ; 0 · 153 |
| 1104 | 23 · 46 ; 0 · 94 | 7 · 87 ; 9 · 90 | 0 · 152 ; 0 · 150 |
| 1105 | 0 · 32 ; 13 · 68 | 10 · 63 ; 8 · 84 | 0 · 158 ; 0 · 149 |
| 1106 | 0 · 42 ; 61 · 27 | **17 · 74 ; 13 · 90** | 0 · 142 ; 0 · 139 |
| 1107 | 0 · 65 ; 7 · 40 | **12 · 80 ; 16 · 89** | 0 · 150 ; 0 · 151 |
| 1108 | 1 · 10 ; 0 · 64 | 9 · 92 ; 13 · 100 | 0 · 155 ; 0 · 154 |

## The counts by arm

Every count but the first and the last two needs the tank and its copy. The last column counts, over every day's end in tank and copy, bodies carrying a number the arm holds still that is not the founders': it must be 0.

| Arm | What may change | Ten hunters all window in the living tank alone | H: hunters kept | Q: hunters and sippers kept | Tanks in which any body was ever swallowed | Empty by the end, tank or copy | Held numbers found moved |
|---|---|---|---|---|---|---|---|
| `mirror` | the mouth and nothing else | 1 of 8 | 0 of 8 | 0 of 8 | 8 of 8 | 0 of 8 | 0 |
| `narrow` | everything a body inherits | 6 of 8 | 5 of 8 | 5 of 8 | 8 of 8 | 0 of 8 | 0 |
| `locked` | everything but the mouth | 0 of 8 | 0 of 8 | 0 of 8 | 8 of 8 | 0 of 8 | 0 |

Seeds where one arm has Q and the other does not:

- `mirror` and not `narrow`: none. `narrow` and not `mirror`: 1101, 1102, 1103, 1106, 1107.
- `mirror` and not `locked`: none. `locked` and not `mirror`: none.
- `narrow` and not `locked`: 1101, 1102, 1103, 1106, 1107. `locked` and not `narrow`: none.

## How the hunters came

Tanks only. Each cell: the first day on which a body that was not the eater's young was swallowed · the first day with ten hunters (noisy early: a young body that swallows one starving neighbour counts) · the most hunters on any one day of the run · bodies swallowed over the whole run that were not the eater's young · every body swallowed over the whole run, a parent's own young included.

| Seed | `mirror` | `narrow` | `locked` |
|---|---|---|---|
| 1101 | day 6 · day 32 · 99 · 20052 · 20101 | day 4 · day 30 · 71 · 27533 · 27590 | day 6 · never · 1 · 35 · 35 |
| 1102 | day 16 · day 172 · 98 · 14682 · 14715 | day 5 · day 38 · 77 · 28045 · 28092 | day 55 · never · 0 · 32 · 32 |
| 1103 | day 23 · day 27 · 99 · 17502 · 17538 | day 4 · day 25 · 76 · 25524 · 25559 | day 10 · never · 1 · 69 · 69 |
| 1104 | day 10 · day 160 · 95 · 22739 · 22787 | day 4 · day 30 · 72 · 28292 · 28325 | day 6 · never · 1 · 24 · 24 |
| 1105 | day 8 · day 26 · 97 · 27315 · 27364 | day 2 · day 5 · 54 · 31201 · 31229 | day 5 · never · 1 · 32 · 32 |
| 1106 | day 8 · day 11 · 98 · 27688 · 27747 | day 3 · day 5 · 78 · 25168 · 25215 | day 7 · never · 1 · 51 · 51 |
| 1107 | day 7 · day 81 · 102 · 22747 · 22800 | day 4 · day 19 · 92 · 26014 · 26050 | day 3 · never · 1 · 35 · 35 |
| 1108 | day 33 · day 36 · 98 · 17451 · 17482 | day 4 · day 9 · 95 · 25962 · 26005 | day 11 · never · 1 · 39 · 39 |

## Who is in the tanks on the last day

Tanks only. Each cell: bodies · median mouth · bodies with a mouth of 7 or less, 8, 9, 10, 11, 12 · the hunters' median mouth and dividing size · the sippers' median mouth and dividing size · the founders with a living descendant, and with a living hunter descendant.

| Seed | `mirror` | `narrow` | `locked` |
|---|---|---|---|
| 1101 | 303 · 10 · 0, 22, 55, 185, 41, 0 · 11 and 16 · 10 and 16 · 1 and 1 | 256 · 12 · 0, 0, 1, 26, 67, 162 · 12 and 34 · 12 and 20 · 1 and 1 | 328 · 9 · 0, 0, 328, 0, 0, 0 · – and – · 9 and 18 · 1 and 0 |
| 1102 | 279 · 9 · 1, 126, 108, 43, 1, 0 · – and – · 9 and 16 · 1 and 0 | 229 · 12 · 0, 0, 2, 22, 87, 118 · 12 and 32 · 11 and 20 · 1 and 1 | 337 · 9 · 0, 0, 337, 0, 0, 0 · – and – · 9 and 18 · 1 and 0 |
| 1103 | 346 · 9 · 0, 6, 269, 70, 1, 0 · – and – · 9 and 16 · 1 and 0 | 249 · 11 · 0, 0, 14, 77, 80, 78 · 12 and 36 · 11 and 20 · 1 and 1 | 332 · 9 · 0, 0, 332, 0, 0, 0 · – and – · 9 and 16 · 1 and 0 |
| 1104 | 345 · 11 · 0, 0, 0, 52, 204, 89 · 12 and 16 · 11 and 16 · 1 and 1 | 258 · 12 · 0, 0, 0, 9, 70, 179 · 12 and 48 · 12 and 20 · 1 and 1 | 339 · 9 · 0, 0, 339, 0, 0, 0 · – and – · 9 and 18 · 1 and 0 |
| 1105 | 283 · 12 · 0, 0, 0, 3, 102, 178 · 12 and 16 · 11 and 16 · 1 and 1 | 255 · 12 · 0, 0, 11, 51, 53, 140 · 12 and 50 · 11 and 18 · 2 and 1 | 343 · 9 · 0, 0, 343, 0, 0, 0 · – and – · 9 and 18 · 1 and 0 |
| 1106 | 318 · 9 · 0, 9, 254, 52, 3, 0 · – and – · 9 and 16 · 1 and 0 | 246 · 11 · 0, 2, 26, 91, 39, 88 · 12 and 34 · 10 and 20 · 1 and 1 | 321 · 9 · 0, 0, 321, 0, 0, 0 · – and – · 9 and 18 · 1 and 0 |
| 1107 | 326 · 10 · 0, 0, 25, 192, 21, 88 · 12 and 16 · 10 and 16 · 1 and 1 | 245 · 12 · 0, 1, 23, 48, 48, 125 · 12 and 42 · 11 and 20 · 1 and 1 | 336 · 9 · 0, 0, 336, 0, 0, 0 · – and – · 9 and 18 · 1 and 0 |
| 1108 | 352 · 11 · 0, 0, 0, 24, 253, 75 · 12 and 16 · 11 and 16 · 1 and 1 | 254 · 11 · 0, 6, 17, 26, 94, 111 · 12 and 38 · 11 and 20 · 1 and 1 | 349 · 9 · 0, 0, 349, 0, 0, 0 · – and – · 9 and 18 · 1 and 0 |

## The copies on the last day

Copies only, where nothing has mutated since day 300. Each cell: bodies · bodies with a mouth of 7 or less, 8, 9, 10, 11, 12 · the hunters' median mouth and dividing size · the sippers' median mouth and dividing size.

| Seed | `mirror` | `narrow` | `locked` |
|---|---|---|---|
| 1101 | 315 · 0, 0, 0, 0, 0, 315 · 12 and 16 · 12 and 16 | 254 · 0, 0, 0, 0, 0, 254 · 12 and 36 · 12 and 18 | 331 · 0, 0, 331, 0, 0, 0 · – and – · 9 and 18 |
| 1102 | 304 · 0, 0, 304, 0, 0, 0 · – and – · 9 and 16 | 201 · 0, 0, 0, 0, 115, 86 · 12 and 34 · 11 and 20 | 337 · 0, 0, 337, 0, 0, 0 · – and – · 9 and 18 |
| 1103 | 338 · 0, 0, 0, 0, 0, 338 · 12 and 16 · 12 and 16 | 252 · 0, 0, 0, 183, 33, 36 · 12 and 34 · 10 and 20 | 345 · 0, 0, 345, 0, 0, 0 · – and – · 9 and 16 |
| 1104 | 317 · 0, 0, 0, 317, 0, 0 · – and – · 10 and 16 | 240 · 0, 0, 0, 0, 0, 240 · 12 and 42 · 12 and 20 | 335 · 0, 0, 335, 0, 0, 0 · – and – · 9 and 18 |
| 1105 | 332 · 0, 0, 0, 0, 332, 0 · 11 and 16 · 11 and 16 | 254 · 0, 0, 71, 132, 0, 51 · 12 and 42 · 10 and 20 | 340 · 0, 0, 340, 0, 0, 0 · – and – · 9 and 18 |
| 1106 | 338 · 0, 0, 0, 0, 0, 338 · 12 and 16 · 12 and 16 | 267 · 0, 0, 0, 0, 0, 267 · 12 and 30 · 12 and 20 | 313 · 0, 0, 313, 0, 0, 0 · – and – · 9 and 18 |
| 1107 | 384 · 0, 0, 0, 0, 384, 0 · 11 and 16 · 11 and 16 | 253 · 0, 0, 0, 0, 0, 253 · 12 and 34 · 12 and 20 | 345 · 0, 0, 345, 0, 0, 0 · – and – · 9 and 18 |
| 1108 | 350 · 0, 0, 350, 0, 0, 0 · – and – · 9 and 16 | 278 · 0, 0, 0, 0, 0, 278 · 12 and 32 · 12 and 20 | 334 · 0, 0, 334, 0, 0, 0 · – and – · 9 and 18 |

## Kind or stage: who a hunter's parent was

On the last day, of the hunters whose parent was a hunter or a sipper when it bore them, the share whose parent was a hunter (and how many hunters that is of) · the same share of sippers. First in the tank, then in its copy with mutation off, where every child born after day 300 is an exact copy of its parent (a body born before then and still alive is counted with the parent it had).

| Seed | `mirror` | `narrow` | `locked` |
|---|---|---|---|
| 1101 | 0.0% of 5 · 0.0% of 139 ; 35.7% of 84 · 4.5% of 67 | 79.2% of 24 · 6.2% of 113 ; 91.2% of 34 · 7.1% of 98 | – of 0 · 0.0% of 157 ; – of 0 · 0.0% of 169 |
| 1102 | – of 0 · 0.0% of 141 ; – of 0 · 0.0% of 144 | 95.5% of 22 · 3.5% of 86 ; 97.5% of 40 · 4.8% of 62 | – of 0 · 0.0% of 160 ; – of 0 · 0.0% of 165 |
| 1103 | – of 0 · 0.0% of 169 ; 43.2% of 74 · 8.1% of 86 | 100.0% of 18 · 4.8% of 104 ; 100.0% of 18 · 0.0% of 117 | – of 0 · 0.0% of 161 ; – of 0 · 0.0% of 165 |
| 1104 | 48.8% of 43 · 4.5% of 132 ; – of 0 · 0.0% of 161 | 100.0% of 8 · 3.4% of 116 ; 100.0% of 17 · 5.4% of 111 | – of 0 · 0.0% of 164 ; – of 0 · 0.0% of 175 |
| 1105 | 47.3% of 55 · 2.7% of 74 ; 5.6% of 18 · 1.4% of 148 | 100.0% of 21 · 1.0% of 101 ; 100.0% of 15 · 0.0% of 116 | – of 0 · 0.0% of 168 ; – of 0 · 0.0% of 162 |
| 1106 | – of 0 · 0.0% of 157 ; 27.9% of 86 · 8.9% of 79 | 92.9% of 28 · 1.1% of 91 ; 100.0% of 18 · 3.8% of 105 | – of 0 · 0.0% of 148 ; – of 0 · 0.0% of 159 |
| 1107 | 67.6% of 34 · 5.4% of 130 ; 0.0% of 26 · 1.3% of 159 | 88.2% of 17 · 2.0% of 99 ; 93.3% of 30 · 14.8% of 108 | – of 0 · 0.0% of 167 ; – of 0 · 0.0% of 172 |
| 1108 | 45.9% of 37 · 2.1% of 144 ; – of 0 · 0.0% of 175 | 100.0% of 16 · 3.0% of 101 ; 94.7% of 19 · 2.6% of 116 | – of 0 · 0.0% of 172 ; – of 0 · 0.0% of 166 |

## Wide by inheritance, and what a viewer could sort by size

Tanks only, over the body-days of the window. Not counts and not named. Each cell: the share of hunters whose inherited mouth and dividing size leave them a gape too wide for a particle when grown · the same share of sippers · the share of hunters holding 20 units of oil or more · the share of sippers holding less · the share of kept oil that came from bodies not the eater's young, with what parents kept from their own young left out of both the part and the whole · such bodies swallowed per hundred body-days.

| Seed | `mirror` | `narrow` | `locked` |
|---|---|---|---|
| 1101 | 0.0% · 0.0% · 0.0% · 100.0% · 14% · 15.58 | 88.6% · 3.4% · 19.6% · 99.6% · 17% · 20.82 | – · 0.0% · – · 99.8% · 0% · 0.01 |
| 1102 | 0.0% · 0.0% · 0.0% · 100.0% · 16% · 17.45 | 97.2% · 5.2% · 31.5% · 97.3% · 11% · 16.04 | – · 0.0% · – · 100.0% · 0% · 0.01 |
| 1103 | 0.0% · 0.0% · 0.0% · 100.0% · 0% · 0.17 | 96.4% · 1.6% · 36.3% · 99.1% · 14% · 17.58 | – · 0.0% · – · 100.0% · 0% · 0.04 |
| 1104 | 0.0% · 0.0% · 0.0% · 100.0% · 17% · 20.04 | 93.6% · 2.6% · 62.6% · 99.7% · 16% · 18.13 | – · 0.0% · – · 100.0% · 0% · 0.00 |
| 1105 | 0.0% · 0.0% · 0.0% · 100.0% · 10% · 10.31 | 95.2% · 1.8% · 59.4% · 99.4% · 21% · 26.17 | – · 0.0% · – · 100.0% · 0% · 0.01 |
| 1106 | 0.0% · 0.0% · 0.0% · 100.0% · 10% · 10.67 | 99.0% · 1.9% · 34.7% · 98.9% · 12% · 13.85 | – · 0.0% · – · 100.0% · 0% · 0.03 |
| 1107 | 0.0% · 0.0% · 0.0% · 100.0% · 1% · 1.41 | 91.0% · 2.2% · 33.8% · 99.7% · 16% · 19.45 | – · 0.0% · – · 100.0% · 0% · 0.02 |
| 1108 | 0.0% · 0.0% · 0.0% · 100.0% · 14% · 15.24 | 89.8% · 3.4% · 31.1% · 99.3% · 13% · 15.24 | – · 0.0% · – · 100.0% · 0% · 0.01 |

## Coming and going

Tanks only, over days 101 to 550. Days on which a tank has no body in it are left out. Each cell: days with 10 hunters or more · days with 2 or fewer · separate spells of 10 or more · whether a day of the second kind lies between two days of the first (came, went and came again) · the lowest and the highest daily median mouth · the middle daily median mouth over the days of the first kind, and over the days of the second. A tank **makes** hunters if it has 30 days or more of the first kind. It has them **in waves** if it also has 30 or more of the second and they came, went and came again.

| Seed | `mirror` | `narrow` | `locked` |
|---|---|---|---|
| 1101 | 305 · 55 · 7 · yes · 8 to 12 · 12 and 9 | 447 · 0 · 3 · no · 12 to 12 · 12 and – | 0 · 450 · 0 · no · 9 to 9 · – and 9 |
| 1102 | 198 · 223 · 3 · yes · 8 to 12 · 12 and 9 | 450 · 0 · 1 · no · 11 to 12 · 12 and – | 0 · 450 · 0 · no · 9 to 9 · – and 9 |
| 1103 | 176 · 219 · 5 · yes · 8 to 12 · 12 and 9 | 450 · 0 · 1 · no · 11 to 12 · 12 and – | 0 · 450 · 0 · no · 9 to 9 · – and 9 |
| 1104 | 335 · 67 · 5 · yes · 8 to 12 · 12 and 10 | 437 · 0 · 4 · no · 11 to 12 · 12 and – | 0 · 450 · 0 · no · 9 to 9 · – and 9 |
| 1105 | 355 · 62 · 6 · yes · 8 to 12 · 12 and 9 | 448 · 0 · 3 · no · 10 to 12 · 11 and – | 0 · 450 · 0 · no · 9 to 9 · – and 9 |
| 1106 | 345 · 59 · 7 · yes · 8 to 12 · 12 and 9 | 445 · 0 · 2 · no · 10 to 12 · 11 and – | 0 · 450 · 0 · no · 9 to 9 · – and 9 |
| 1107 | 312 · 105 · 5 · yes · 8 to 12 · 12 and 9 | 450 · 0 · 1 · no · 11 to 12 · 12 and – | 0 · 450 · 0 · no · 9 to 9 · – and 9 |
| 1108 | 203 · 114 · 14 · yes · 8 to 12 · 12 and 9 | 447 · 0 · 2 · no · 11 to 12 · 12 and – | 0 · 450 · 0 · no · 9 to 9 · – and 9 |

| Arm | Tanks that make hunters | Tanks that have them in waves |
|---|---|---|
| `mirror` | 8 of 8 | 8 of 8 |
| `narrow` | 8 of 8 | 0 of 8 |
| `locked` | 0 of 8 | 0 of 8 |

## What the plan calls it

| Name | Met | What it rests on |
|---|---|---|
| The stops held | **yes** | 0 bodies found with a held number moved, over every day's end and every birth of every tank and copy; 0 children born in a copy that differ from their parent; on some day a mouth that is not the founders' in 8 of 8 `mirror` tanks |
| The reference holds | **yes** | Q in 5 of 8 `narrow` |
| The mouth alone makes hunters | **yes** | 8 of 8 `mirror` tanks with 30 days or more of 10 hunters after day 100 (`locked`: 0, `narrow`: 8) |
| The mouth alone keeps both ways of living | no | Q in 0 of 8 `mirror`, 5 of 8 `narrow` |
| The mouth alone does not keep them | **yes** | Q in 0 of 8 `mirror` (H in 0) |
| With only the mouth free, hunters come in waves | **yes** | waves in 8 of 8 `mirror` tanks and 0 of 8 `narrow` |
| Round 10's "the mouth is needed" repeats | **yes** | Q in 0 of 8 `locked` and H in 0; swallowing in `locked` under half of `narrow`'s on 8 of 8 seeds |
| Counts against round 10's reading | no | H in 0 of 8 `locked` (Q in 0); the most hunters on any one day, tank by tank: 1, 0, 1, 1, 1, 1, 1, 1 |
| In `mirror`, a hunter is a kind | not called: 0 `mirror` seeds with H and with hunters and sippers of known parentage in the copy, 6 needed | in 0 of 0 such copies, four fifths of hunters and at most a fifth of sippers had a hunter for a parent |
| In `mirror`, a hunter is a stage of life | not called: 0 `mirror` seeds with H and with hunters of known parentage in the copy, 6 needed | in 0 of 0 such copies, fewer than half of hunters had a hunter for a parent |
| In `narrow`, a hunter is a kind | not called: 5 `narrow` seeds with H and with hunters and sippers of known parentage in the copy, 6 needed | in 5 of 5 such copies, four fifths of hunters and at most a fifth of sippers had a hunter for a parent |
| In `narrow`, a hunter is a stage of life | not called: 5 `narrow` seeds with H and with hunters of known parentage in the copy, 6 needed | in 0 of 5 such copies, fewer than half of hunters had a hunter for a parent |

The seeds behind those rows, worked out on the unrounded numbers:

- `mirror` seeds with H: none. Of those, copies that meet the lines for a kind: none. For a stage: none.
- `narrow` seeds with H: 1101, 1102, 1103, 1106, 1107. Of those, copies that meet the lines for a kind: 1101, 1102, 1103, 1106, 1107. For a stage: none.
- Seeds on which swallowing in `locked` is under half of `narrow`'s: 1101, 1102, 1103, 1104, 1105, 1106, 1107, 1108.
- `mirror` tanks in which, on some day, a body's mouth is not the founders': 1101, 1102, 1103, 1104, 1105, 1106, 1107, 1108.
- `mirror` tanks that make hunters: 1101, 1102, 1103, 1104, 1105, 1106, 1107, 1108. In waves: 1101, 1102, 1103, 1104, 1105, 1106, 1107, 1108. `narrow` tanks with hunters in waves: none.

## What the page says, by the plan's rule

**The mouth alone makes hunters, in waves. It does not keep them.** The mirror tank the page links to is seed 1101, the lowest-numbered seed: no `mirror` tank has Q. The page still opens on Kin's own tank.

## The forecasts

| | Forecast | Panel | |
|---|---|---|---|
| 1 | Q in at least 5 of 8 `narrow` tanks | 5 of 8 | held |
| 2 | At least 6 of 8 `mirror` tanks make hunters | 8 of 8 | held |
| 3 | Q in at most 2 of 8 `mirror` tanks | 0 of 8 | held |
| 4 | Hunters come in waves in at least 5 of 8 `mirror` tanks and at most 2 of 8 `narrow` tanks | 8 of 8 `mirror`, 0 of 8 `narrow` | held |
| 5 | Q in at most 2 of 8 `locked` tanks, swallowing there under half of `narrow`'s on at least 6 of 8 seeds, and no `locked` tank makes hunters | 0 of 8; 8 of 8 seeds; 0 make hunters | held |
| 6 | In at least 5 of 8 `mirror` tanks the daily median mouth is 9 or less on some day after day 100 and 11 or more on another | 8 of 8 | held |
| 7 | In at least 5 of 8 `mirror` copies, where nothing mutates, there are ten hunters on every day of the window | 4 of 8 | **failed** |
| 8 | No tank and no copy is empty at day 550 | 0 `mirror`, 0 `narrow`, 0 `locked` | held |
