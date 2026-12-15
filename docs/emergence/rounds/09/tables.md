# Round 9 · Deep: tables

Worked out by [analyze.ts](analyze.ts) from [panel.jsonl](panel.jsonl): 64 lines, source ca1de2c0d28acb5b4121faeed1aef4100127859c. Each tank runs to day 550 and is copied on day 300 with mutation off. The window is the last 100 days. A grown body is one that has divided; its way of living is read from what it has kept in its own life, with 8 units or more kept: a hunter has a fifth or more from bodies other than its own young, a light-catcher more than four fifths from light, a sipper more than four fifths from particles and scraps, and any other is mixed.

## Ways of living, tank by tank

Each cell: the fewest hunters · light-catchers · sippers · mixed on any day of the window, in the tank, then the same in its copy with mutation off. **Bold** where count Q holds: ten hunters, and ten of the same one specialist way, on every day in the tank and in the copy. *Italic* where only H holds: ten hunters on every day in both.

| Seed | `veer` | `veer-deep` | `sun` | `sun-deep` |
|---|---|---|---|---|
| 901 | **11 · 0 · 72 · 0 ; 12 · 0 · 91 · 0** | **18 · 0 · 88 · 0 ; 17 · 0 · 89 · 0** | 8 · 0 · 0 · 98 ; 11 · 0 · 0 · 96 | 4 · 3 · 0 · 84 ; 10 · 0 · 0 · 94 |
| 902 | **12 · 0 · 69 · 0 ; 10 · 0 · 100 · 0** | **13 · 0 · 91 · 0 ; 14 · 0 · 94 · 0** | 8 · 0 · 1 · 83 ; 12 · 0 · 2 · 75 | 0 · 4 · 0 · 109 ; 9 · 0 · 0 · 98 |
| 903 | **11 · 0 · 76 · 0 ; 17 · 0 · 84 · 0** | **12 · 0 · 85 · 0 ; 13 · 0 · 99 · 0** | 4 · 0 · 0 · 76 ; 8 · 0 · 2 · 76 | 10 · 25 · 1 · 52 ; 9 · 26 · 0 · 74 |
| 904 | 8 · 0 · 79 · 0 ; 8 · 0 · 84 · 0 | **18 · 0 · 87 · 0 ; 15 · 0 · 95 · 0** | 7 · 5 · 0 · 93 ; 9 · 8 · 0 · 104 | *10 · 5 · 0 · 88 ; 11 · 8 · 0 · 76* |
| 905 | **14 · 0 · 77 · 0 ; 18 · 0 · 82 · 0** | **15 · 0 · 87 · 0 ; 18 · 0 · 96 · 0** | 9 · 0 · 1 · 74 ; 11 · 0 · 1 · 94 | 9 · 10 · 2 · 70 ; 4 · 4 · 2 · 85 |
| 906 | **12 · 0 · 79 · 0 ; 14 · 0 · 86 · 0** | **12 · 0 · 85 · 0 ; 22 · 0 · 93 · 0** | 3 · 2 · 0 · 77 ; 6 · 1 · 0 · 80 | 7 · 5 · 0 · 87 ; 12 · 0 · 0 · 93 |
| 907 | 9 · 0 · 74 · 0 ; 12 · 0 · 76 · 0 | **10 · 0 · 102 · 0 ; 21 · 0 · 85 · 0** | 9 · 0 · 2 · 99 ; 7 · 0 · 1 · 101 | 4 · 22 · 2 · 76 ; 10 · 10 · 0 · 79 |
| 908 | **13 · 0 · 75 · 0 ; 14 · 0 · 85 · 0** | **11 · 0 · 104 · 0 ; 13 · 0 · 97 · 0** | 4 · 0 · 0 · 92 ; 13 · 0 · 1 · 86 | 1 · 14 · 0 · 83 ; 0 · 13 · 6 · 94 |

## The counts by arm

Every count needs the tank and its copy.

| Arm | Light | Lift | H: hunters kept | Q: two ways kept | L: hunters beside light-catchers | T: three ways | Empty by the end |
|---|---|---|---|---|---|---|---|
| `veer` | no | 16 for all | 6 of 8 | 6 of 8 | 0 of 8 | 0 of 8 | 0 of 8 |
| `veer-deep` | no | falls with size | 8 of 8 | 8 of 8 | 0 of 8 | 0 of 8 | 0 of 8 |
| `sun` | yes | 16 for all | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 |
| `sun-deep` | yes | falls with size | 1 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 |

Seeds where one arm of a pair has H and the other does not:

- `veer` and not `veer-deep`: none. `veer-deep` and not `veer`: 904, 907.
- `veer` and not `sun`: 901, 902, 903, 905, 906, 908. `sun` and not `veer`: none.
- `veer` and not `sun-deep`: 901, 902, 903, 905, 906, 908. `sun-deep` and not `veer`: 904.
- `veer-deep` and not `sun`: 901, 902, 903, 904, 905, 906, 907, 908. `sun` and not `veer-deep`: none.
- `veer-deep` and not `sun-deep`: 901, 902, 903, 905, 906, 907, 908. `sun-deep` and not `veer-deep`: none.
- `sun` and not `sun-deep`: none. `sun-deep` and not `sun`: 904.

## Where the hunters are

Tanks only. Each cell: the median over the window of the median height of hunters, light-catchers and sippers, as a share of the water's height, 0% the sand and 100% the surface (– where there were none) · the share of bodies in the top, middle and bottom third of the water. The last columns say whether the hunters moved down by a quarter of the height or more.

| Seed | `veer` | `veer-deep` | `sun` | `sun-deep` | Moved down, Veer's world | Moved down, plants and light |
|---|---|---|---|---|---|---|
| 901 | 98%, –, 31% · 26%, 26%, 49% | 82%, –, 39% · 34%, 26%, 39% | 98%, 6%, 54% · 21%, 20%, 60% | 97%, 2%, 52% · 21%, 20%, 59% | no | no |
| 902 | 98%, –, 31% · 26%, 27%, 47% | 77%, –, 37% · 31%, 27%, 43% | 98%, 4%, 42% · 19%, 18%, 63% | 33%, 7%, 50% · 22%, 19%, 58% | no | yes |
| 903 | 98%, –, 34% · 28%, 28%, 44% | 78%, –, 37% · 31%, 27%, 42% | 98%, 9%, 57% · 31%, 25%, 44% | 57%, 2%, 54% · 19%, 16%, 65% | no | yes |
| 904 | 95%, –, 30% · 25%, 25%, 50% | 73%, –, 36% · 32%, 25%, 43% | 98%, 3%, 60% · 25%, 20%, 55% | 84%, 2%, 58% · 23%, 18%, 58% | no | no |
| 905 | 96%, –, 33% · 25%, 29%, 46% | 73%, –, 39% · 32%, 27%, 40% | 98%, 4%, 48% · 24%, 20%, 56% | 86%, 2%, 59% · 24%, 20%, 56% | no | no |
| 906 | 98%, –, 29% · 24%, 26%, 50% | 66%, –, 35% · 29%, 27%, 44% | 98%, 3%, 67% · 28%, 21%, 50% | 96%, 2%, 53% · 23%, 19%, 58% | yes | no |
| 907 | 98%, –, 30% · 23%, 26%, 51% | 81%, –, 37% · 29%, 26%, 43% | 98%, 9%, 48% · 21%, 21%, 59% | 24%, 2%, 64% · 23%, 17%, 59% | no | yes |
| 908 | 97%, –, 31% · 25%, 26%, 49% | 85%, –, 37% · 32%, 25%, 41% | 98%, 8%, 45% · 20%, 19%, 60% | 93%, 2%, 53% · 22%, 17%, 61% | no | no |

## Checks that the rule acts

Tanks only. Not counts and not named. Each cell: the bottom third's median oil over the top third's (median over the days of the window on which neither third was empty) · the same for inherited adult size · the median inherited weight on up on the last day, of hunters and of everyone else (– where there were none). A tank with any day on which the top or the bottom third was empty fails the size check, and its cell says how many such days.

| Seed | `veer` | `veer-deep` | `sun` | `sun-deep` |
|---|---|---|---|---|
| 901 | 0.93 · 0.91 · -1, -4 | 1.40 · 1.00 · 4, 1 | 1.00 · 0.73 · -1, -3 | 1.23 · 1.00 · 4, 1 |
| 902 | 0.92 · 0.79 · -3, -4 | 1.45 · 1.00 · 2, 1 | 0.86 · 0.50 · -1, -4 | 1.61 · 1.00 · –, 1 |
| 903 | 1.18 · 1.00 · -1, -3 | 1.40 · 1.00 · 3, 1 | 1.27 · 1.00 · -2, -4 | 1.45 · 1.08 · 2, 1 |
| 904 | 1.04 · 0.95 · -3, -4 | 1.40 · 0.91 · 2, 1 | 1.27 · 1.00 · 0, -3 | 1.33 · 1.00 · 3, 1 |
| 905 | 1.04 · 0.91 · -4, -4 | 1.40 · 1.00 · 3, 1 | 0.98 · 1.00 · -0.5, -4 | 1.45 · 1.00 · 2, 1 |
| 906 | 0.92 · 0.56 · -2, -5 | 1.44 · 1.00 · 2, 1 | 1.40 · 1.00 · 0, -3 | 1.36 · 1.00 · 3, 1 |
| 907 | 0.93 · 1.00 · -1, -4 | 1.40 · 1.00 · 3, 1 | 1.00 · 0.82 · 0, -4 | 1.67 · 1.09 · 2, 1 |
| 908 | 1.00 · 1.00 · -1, -4 | 1.44 · 1.00 · 3, 1 | 1.00 · 0.85 · 0, -4 | 1.50 · 1.09 · 2, 1 |

## What the tanks live on, and who is in them on the last day

Tanks only. Each cell: the oil kept over the window from particles, scraps, light and bodies not a body's own young · bodies swallowed that were not the eater's own young, per hundred body-days · bodies on the last day · median mouth · median adult size · the share of the last day's hunters whose gape is too wide for a particle.

| Seed | `veer` | `veer-deep` | `sun` | `sun-deep` |
|---|---|---|---|---|
| 901 | 55%, 27%, 0%, 18% · 22.7 · 252 · 12 · 20 · 95% | 58%, 28%, 0%, 14% · 12.7 · 266 · 12 · 20 · 100% | 29%, 15%, 47%, 9% · 9.7 · 250 · 9 · 23 · 100% | 27%, 16%, 48%, 9% · 6.8 · 247 · 8 · 26 · 100% |
| 902 | 55%, 27%, 0%, 19% · 23.6 · 234 · 12 · 20 · 92% | 60%, 28%, 0%, 12% · 11.5 · 274 · 12 · 20 · 93% | 30%, 16%, 44%, 10% · 9.7 · 243 · 9 · 22 · 100% | 31%, 16%, 53%, 0% · 0.1 · 262 · 8 · 26 · – |
| 903 | 58%, 26%, 0%, 16% · 23.1 · 220 · 12 · 20 · 100% | 58%, 28%, 0%, 14% · 12.9 · 261 · 11 · 22 · 100% | 30%, 16%, 46%, 9% · 7.9 · 186 · 8 · 32 · 100% | 26%, 14%, 54%, 6% · 4.7 · 257 · 9 · 26 · 100% |
| 904 | 55%, 27%, 0%, 18% · 23.9 · 250 · 12 · 20 · 100% | 61%, 28%, 0%, 11% · 10.4 · 252 · 11 · 22 · 100% | 30%, 15%, 49%, 6% · 7.6 · 272 · 9 · 22 · 100% | 29%, 16%, 48%, 7% · 5.6 · 269 · 9 · 24 · 100% |
| 905 | 55%, 27%, 0%, 18% · 22.5 · 220 · 11 · 20 · 100% | 57%, 28%, 0%, 15% · 13.3 · 260 · 11 · 20 · 100% | 28%, 16%, 45%, 11% · 10.8 · 237 · 9 · 26 · 100% | 30%, 16%, 49%, 6% · 4.4 · 260 · 9 · 26 · 100% |
| 906 | 57%, 26%, 0%, 17% · 21.3 · 231 · 12 · 20 · 100% | 61%, 28%, 0%, 12% · 11.0 · 245 · 11 · 22 · 96% | 29%, 15%, 52%, 4% · 4.6 · 209 · 8 · 30 · 100% | 29%, 16%, 50%, 6% · 4.4 · 269 · 9 · 26 · 100% |
| 907 | 53%, 27%, 0%, 20% · 25.3 · 223 · 12 · 20 · 93% | 60%, 28%, 0%, 12% · 11.0 · 264 · 11 · 20 · 93% | 31%, 16%, 44%, 9% · 10.0 · 251 · 9 · 22 · 100% | 27%, 16%, 53%, 3% · 2.4 · 278 · 9 · 24 · 100% |
| 908 | 56%, 27%, 0%, 17% · 21.3 · 241 · 11 · 20 · 100% | 61%, 28%, 0%, 10% · 8.9 · 282 · 11 · 20 · 100% | 30%, 16%, 45%, 9% · 9.5 · 235 · 9 · 26 · 100% | 29%, 15%, 53%, 3% · 2.3 · 272 · 9 · 24 · 100% |

## What the plan calls it

| Name | Met | What it rests on |
|---|---|---|
| Veer holds | **yes** | Q in 6 of 8 `veer` |
| Light erodes the hunters | **yes** | H in 0 of 8 `sun`, 6 of 8 `veer` |
| Light joins without loss | no | H in 0 of 8 `sun`, 6 of 8 `veer` |
| The falling lift raises the tanks that keep hunters, in the light | no | H in 1 of 8 `sun-deep`, 0 of 8 `sun` |
| The falling lift costs hunters, in Veer's world | no | H in 8 of 8 `veer-deep`, 6 of 8 `veer` |
| The falling lift costs hunters, in plants and light | no | H in 1 of 8 `sun-deep`, 0 of 8 `sun` |
| The falling lift moves the hunters down, in Veer's world | no | moved down on 1 of 8 seeds |
| The falling lift moves the hunters down, in plants and light | no | moved down on 3 of 8 seeds |
| Hunters beside light-catchers | no | L in 0 of 8 `sun`, 0 of 8 `sun-deep` |
| Three ways of living | no | T in 0 `veer`, 0 `veer-deep`, 0 `sun`, 0 `sun-deep` |
| Sinking kills, in Veer's world | no | 0 of 8 `veer-deep` tanks empty |
| Sinking kills, in plants and light | no | 0 of 8 `sun-deep` tanks empty |

## The base for round 10, by the plan's rule

**`veer`.**

- Rule 1: `sun` does not earn light its place (H 0, L 0); `sun-deep` does not earn it (H 1, L 0). `veer` has H 6. A sun arm needs H of at least 5, no more than 2 below `veer`, and L of at least 3.
- Rule 2: the falling lift does not join Veer's world. H in `veer-deep` 8 against `veer` 6; the hunters moved down on 1 of 8 seeds (6 needed).

## The forecasts

| | Forecast | Panel | |
|---|---|---|---|
| 1 | Q in at least 6 of 8 `veer` tanks | 6 of 8 | held |
| 2 | H in at most 2 of 8 `sun` tanks | 0 of 8 | held |
| 3 | H in `sun-deep` no more than 2 above `sun` | 1 and 0 | held |
| 4 | H in `veer-deep` within 2 of `veer` | 8 and 6 | held |
| 5 | The hunters moved down on at least 6 of 8 seeds in Veer's world | 1 of 8 | **failed** |
| 6 | No tank empty at the end | 0 empty | held |
| 7 | T in no tank, and L in at most 2 tanks of either sun arm | T: 0 `veer`, 0 `veer-deep`, 0 `sun`, 0 `sun-deep`; L: 0 `sun`, 0 `sun-deep` | held |
