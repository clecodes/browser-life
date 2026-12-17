# The mirror arm: read after the panel

Worked out by [after.ts](after.ts) from [the panel file](../panel.jsonl). None of this was fixed before the panel, and none of it is a count the plan names.

## The `mirror` tanks every 25 days

Hunters, then the tank's median mouth, at the end of days 25, 50, … 550.

| Seed | | |
|---|---|---|
| 1101 | hunters | 1, 2, 0, 6, 13, 2, 4, 80, 2, 64, 90, 86, 59, 29, 5, 36, 13, 81, 83, 49, 5, 5 |
| 1101 | median mouth | 10, 9, 9, 9, 10, 10, 10, 12, 9, 12, 12, 12, 11, 10, 10, 11, 10, 12, 12, 11, 9, 10 |
| 1102 | hunters | 0, 0, 0, 1, 0, 0, 24, 4, 0, 0, 0, 0, 2, 41, 57, 93, 73, 66, 91, 52, 5, 0 |
| 1102 | median mouth | 9, 9, 8, 9, 9, 9, 11, 8, 9, 9, 9, 9, 10, 10, 12, 12, 12, 12, 12, 11, 9, 9 |
| 1103 | hunters | 5, 60, 25, 6, 51, 3, 2, 0, 0, 8, 69, 79, 67, 89, 21, 3, 0, 0, 0, 0, 0, 0 |
| 1103 | median mouth | 10, 11, 11, 10, 11, 9, 9, 9, 9, 10, 12, 12, 12, 12, 10, 9, 9, 8, 8, 10, 9, 9 |
| 1104 | hunters | 1, 0, 1, 0, 2, 0, 78, 56, 87, 84, 32, 19, 16, 37, 68, 63, 1, 51, 46, 68, 30, 43 |
| 1104 | median mouth | 9, 9, 9, 8, 10, 9, 12, 12, 12, 12, 11, 10, 10, 11, 12, 12, 9, 11, 11, 12, 11, 11 |
| 1105 | hunters | 6, 58, 77, 26, 2, 51, 31, 51, 80, 8, 60, 80, 61, 86, 4, 0, 82, 82, 2, 33, 22, 57 |
| 1105 | median mouth | 10, 12, 12, 11, 9, 12, 12, 11, 12, 10, 12, 12, 12, 12, 10, 9, 12, 12, 10, 11, 11, 12 |
| 1106 | hunters | 86, 7, 0, 0, 1, 5, 1, 61, 52, 78, 74, 73, 69, 38, 77, 44, 38, 87, 35, 53, 10, 0 |
| 1106 | median mouth | 12, 10, 9, 8, 9, 10, 10, 12, 12, 12, 11, 12, 12, 11, 12, 11, 11, 12, 11, 11, 8, 9 |
| 1107 | hunters | 0, 0, 5, 64, 55, 0, 10, 25, 66, 74, 76, 76, 80, 41, 71, 61, 50, 10, 0, 0, 0, 34 |
| 1107 | median mouth | 9, 9, 9, 12, 11, 9, 10, 11, 12, 12, 12, 12, 12, 11, 12, 12, 11, 10, 10, 8, 8, 10 |
| 1108 | hunters | 0, 70, 87, 3, 14, 6, 0, 6, 3, 11, 6, 0, 1, 6, 62, 89, 89, 47, 56, 7, 72, 39 |
| 1108 | median mouth | 9, 12, 12, 9, 10, 10, 9, 10, 10, 10, 10, 9, 10, 9, 12, 12, 12, 11, 11, 10, 12, 11 |

## Bodies after day 100

The fewest and the most bodies on any day from 101 to 550, in the living tank.

| Seed | `mirror` | `narrow` | `locked` |
|---|---|---|---|
| 1101 | 179 to 367 | 242 to 307 | 306 to 376 |
| 1102 | 172 to 364 | 196 to 352 | 298 to 362 |
| 1103 | 159 to 359 | 205 to 322 | 309 to 398 |
| 1104 | 126 to 359 | 201 to 352 | 307 to 371 |
| 1105 | 112 to 357 | 191 to 301 | 317 to 381 |
| 1106 | 178 to 362 | 186 to 288 | 298 to 378 |
| 1107 | 156 to 369 | 214 to 313 | 302 to 362 |
| 1108 | 93 to 375 | 232 to 308 | 307 to 383 |

## The `mirror` copies, and the day they were taken

A copy is taken at the end of day 300, and nothing mutates in it after that. Columns: the tank's hunters and median mouth on that day · the mouths left in the copy on day 550 · the fewest and the most hunters in the copy over days 451 to 550 · days of 301 to 550 with ten hunters or more, and with two or fewer · whether a day with two or fewer lies between two days with ten or more.

| Seed | Tank on day 300 | Mouths in the copy on day 550 | Hunters in the copy's window | Days with many, with few | Came, went and came again |
|---|---|---|---|---|---|
| 1101 | 86 hunters, mouth 12 | 315 of 12 | 59 to 95 | 250, 0 | no |
| 1102 | 0 hunters, mouth 9 | 304 of 9 | 0 to 0 | 0, 250 | no |
| 1103 | 79 hunters, mouth 12 | 338 of 12 | 47 to 100 | 250, 0 | no |
| 1104 | 19 hunters, mouth 10 | 317 of 10 | 0 to 0 | 3, 239 | no |
| 1105 | 80 hunters, mouth 12 | 332 of 11 | 13 to 41 | 248, 0 | no |
| 1106 | 73 hunters, mouth 12 | 338 of 12 | 61 to 102 | 250, 0 | no |
| 1107 | 76 hunters, mouth 12 | 384 of 11 | 7 to 40 | 248, 0 | no |
| 1108 | 0 hunters, mouth 9 | 350 of 9 | 0 to 0 | 0, 250 | no |

## Which moves first, the mouth or the hunters

In the `mirror` tanks, after day 100. An arrival is the first day of a spell of ten hunters or more that lasts at least ten days. A departure is the first day with two hunters or fewer after such a spell. For each, the tank's median mouth twenty days before, ten days before, on the day, and ten days after. Each cell is the middle value over the events of that tank, and the last row over all events.

| Seed | Arrivals | Mouth at −20, −10, 0, +10 | Departures | Mouth at −20, −10, 0, +10 |
|---|---|---|---|---|
| 1101 | 5 | 10, 10, 10, 12 | 4 | 10, 10, 9, 9 |
| 1102 | 2 | 9, 10, 10.5, 11 | 2 | 11, 10.5, 9, 8.5 |
| 1103 | 2 | 10.5, 10, 10, 12 | 2 | 11, 10, 9, 9 |
| 1104 | 3 | 10, 9, 10, 12 | 2 | 11.5, 10.5, 10, 9.5 |
| 1105 | 4 | 10, 9.5, 10, 12 | 2 | 12, 11, 10, 10 |
| 1106 | 2 | 11, 11, 10, 12 | 2 | 10.5, 11, 9.5, 12 |
| 1107 | 1 | 9, 10, 10, 11 | 1 | 11, 11, 10, 9 |
| 1108 | 4 | 9, 10, 10, 11 | 3 | 10, 10, 10, 10 |
| all | 23 | 10, 10, 10, 12 | 18 | 11, 10, 10, 9 |

## Children that differ from their parent

Births over the whole run at which the child differs from its parent in any inherited number, in the living tank. In `mirror` these are changes of the mouth and nothing else.

| Seed | `mirror` | `narrow` | `locked` |
|---|---|---|---|
| 1101 | 2572 | 15586 | 12895 |
| 1102 | 2721 | 15992 | 12425 |
| 1103 | 2721 | 14774 | 14892 |
| 1104 | 2642 | 16341 | 12131 |
| 1105 | 2500 | 16314 | 12880 |
| 1106 | 2584 | 14615 | 13360 |
| 1107 | 2623 | 14871 | 11832 |
| 1108 | 2697 | 14879 | 13766 |
