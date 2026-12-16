# Round 7 · Bud: tables

Worked out by [analyze.ts](analyze.ts) from [panel.jsonl](panel.jsonl): 64 tanks, source 098b2496ada83832c16ea6b4af876ddae011a58d. A window is 100 days. A grown body is one that has divided. Classes are of grown bodies with 8 units kept: light-catcher (over four fifths from light), middle eater and wide eater (a fifth or more from bodies; grown gape 32 or less, or more).

## `bud`: the split is inherited, round 6's founders (window: days 701 to 800)

| Seed | Bodies at the end (grown) | Median share at the end, and of the number that does nothing | Bodies holding each share, 1 to 8 | Fewest grown bodies with share 4 or less in the window | Fewest light-catchers, middle eaters, wide eaters in the window | Days with ten wide eaters | Median body swallowed by grown mouths of 32 or less, and wider (meals) | Median mouth: light-catchers, middle eaters, wide eaters | Three ways with both checks |
|---|---|---|---|---|---|---|---|---|---|
| 701 | 109 (50) | 8, 7 | 0 0 0 0 24 2 5 78 | 0 | 37, 0, 4 | 39 to 764 | –, 16 (0, 1352) | 6, 0, 12 | no |
| 702 | 155 (80) | 7, 7 | 0 0 1 2 2 27 71 52 | 0 | 56, 0, 0 | 18 to 614 | –, – (0, 0) | 1, 0, 0 | no |
| 703 | 151 (78) | 7, 8 | 0 0 0 0 11 16 57 67 | 0 | 46, 0, 0 | 34 to 264 | –, – (0, 0) | 3, 0, 0 | no |
| 704 | 234 (116) | 8, 8 | 0 0 0 0 0 8 64 162 | 0 | 100, 0, 0 | 30 to 482 | 7, – (1, 0) | 8, 0, 0 | no |
| 705 | 104 (50) | 8, 6 | 0 0 0 0 0 8 23 73 | 0 | 48, 0, 0 | 38 to 633 | –, – (0, 0) | 3, 0, 0 | no |
| 706 | 116 (52) | 8, 6 | 0 0 0 0 0 4 42 70 | 0 | 52, 0, 0 | 40 to 370 | –, – (0, 0) | 4, 0, 0 | no |
| 707 | 170 (90) | 8, 6 | 0 0 0 0 0 6 32 132 | 0 | 66, 0, 0 | 72 to 457 | –, – (0, 0) | 7, 0, 0 | no |
| 708 | 200 (93) | 7, 6 | 0 0 0 0 0 17 94 89 | 0 | 55, 0, 0 | 32 to 253 | –, – (0, 0) | 6, 0, 0 | no |

| Seed | Born in the window, by size (1, 2–3, 4–7, 8–15, 16+ units) | Swallowed by mouths of 32 or less, by size | Swallowed by wider mouths, by size | Starved, by size | Oil kept: light, scraps, bodies not the eater's own newborns, own newborns | Days with under half the bodies in the top tenth of the water | Matter in bodies at the end | Median adult size: light-catchers, middle eaters, wide eaters |
|---|---|---|---|---|---|---|---|---|
| 701 | 0, 0, 0, 55, 1816 | 0, 0, 0, 0, 0 | 0, 0, 3, 862, 910 | 0, 0, 31, 82, 0 | 73%, 7%, 17%, 4% | 0 of 100 | 67% | 46, 0, 54 |
| 702 | 0, 0, 0, 506, 520 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 9, 580, 439, 0 | 93%, 7%, 0%, 0% | 0 of 100 | 68% | 38, 0, 0 |
| 703 | 0, 0, 0, 328, 720 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 0, 437, 624, 0 | 92%, 8%, 0%, 0% | 0 of 100 | 68% | 38, 0, 0 |
| 704 | 0, 0, 0, 886, 410 | 0, 0, 3, 0, 0 | 0, 0, 1, 2, 0 | 0, 0, 1129, 150, 0 | 94%, 6%, 0%, 0% | 98 of 100 | 93% | 30, 0, 0 |
| 705 | 0, 0, 0, 0, 622 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 0, 1, 635, 0 | 99%, 1%, 0%, 0% | 0 of 100 | 56% | 46, 0, 0 |
| 706 | 0, 0, 0, 19, 736 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 0, 173, 585, 0 | 100%, 0%, 0%, 0% | 0 of 100 | 54% | 41, 0, 0 |
| 707 | 0, 0, 0, 4, 685 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 0, 9, 673, 0 | 95%, 5%, 0%, 0% | 100 of 100 | 94% | 44, 0, 0 |
| 708 | 0, 0, 0, 287, 768 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 1, 486, 521, 0 | 92%, 8%, 0%, 0% | 0 of 100 | 91% | 38, 0, 0 |

What became of bodies that had never divided, counted on the day it happened, in the window, all tanks of the arm together. Ages are means.

| Size at birth | Swallowed by its parent | Swallowed by another | Starved | Divided | Mean age in days: swallowed by its parent, swallowed by another, starved, divided | Still waiting at the end |
|---|---|---|---|---|---|---|
| 1 unit | 0 | 0 | 0 | 0 | –, –, –, – | 0 |
| 2 to 3 | 0 | 0 | 0 | 0 | –, –, –, – | 0 |
| 4 to 7 | 0 | 0 | 0 | 0 | –, –, –, – | 0 |
| 8 to 15 | 1 | 57 | 1348 | 685 | 0.93, 2.15, 8.11, 7.59 | 149 |
| 16 or more | 312 | 1047 | 2665 | 2247 | 0.98, 2.97, 9.67, 8.44 | 481 |

Every body born at 1 to 3 units in these tanks, over all their days: 0 born; 0 swallowed by its parent, 0 swallowed by another, 0 starved, 0 divided; 0 had done none of these on the last day. Of those born, – divided.

## `half`: the control for `bud`, the split stays even (round 6's `bask`) (window: days 701 to 800)

| Seed | Bodies at the end (grown) | Median share at the end, and of the number that does nothing | Bodies holding each share, 1 to 8 | Fewest grown bodies with share 4 or less in the window | Fewest light-catchers, middle eaters, wide eaters in the window | Days with ten wide eaters | Median body swallowed by grown mouths of 32 or less, and wider (meals) | Median mouth: light-catchers, middle eaters, wide eaters | Three ways with both checks |
|---|---|---|---|---|---|---|---|---|---|
| 701 | 162 (75) | 8, 8 | 0 0 0 0 0 0 0 162 | 0 | 59, 0, 0 | 47 to 241 | –, – (0, 0) | 7, 0, 0 | no |
| 702 | 194 (103) | 8, 8 | 0 0 0 0 0 0 0 194 | 0 | 83, 0, 0 | 19 to 315 | –, – (0, 0) | 6, 0, 0 | no |
| 703 | 152 (76) | 8, 8 | 0 0 0 0 0 0 0 152 | 0 | 49, 0, 0 | 42 to 190 | –, – (0, 0) | 2, 0, 0 | no |
| 704 | 165 (85) | 8, 8 | 0 0 0 0 0 0 0 165 | 0 | 72, 0, 0 | 59 to 336 | –, – (0, 0) | 7, 0, 0 | no |
| 705 | 190 (92) | 8, 8 | 0 0 0 0 0 0 0 190 | 0 | 79, 0, 0 | 48 to 516 | –, 9 (0, 1) | 8, 0, 0 | no |
| 706 | 125 (64) | 8, 8 | 0 0 0 0 0 0 0 125 | 0 | 53, 0, 0 | 18 to 600 | –, – (0, 0) | 6, 0, 0 | no |
| 707 | 171 (87) | 8, 8 | 0 0 0 0 0 0 0 171 | 0 | 69, 0, 0 | 25 to 608 | –, 11 (0, 19) | 3, 0, 0 | no |
| 708 | 153 (80) | 8, 8 | 0 0 0 0 0 0 0 153 | 0 | 49, 0, 0 | 29 to 484 | –, 8.5 (0, 6) | 3, 0, 0 | no |

| Seed | Born in the window, by size (1, 2–3, 4–7, 8–15, 16+ units) | Swallowed by mouths of 32 or less, by size | Swallowed by wider mouths, by size | Starved, by size | Oil kept: light, scraps, bodies not the eater's own newborns, own newborns | Days with under half the bodies in the top tenth of the water | Matter in bodies at the end | Median adult size: light-catchers, middle eaters, wide eaters |
|---|---|---|---|---|---|---|---|---|
| 701 | 0, 0, 0, 0, 807 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 0, 1, 785, 0 | 92%, 8%, 0%, 0% | 1 of 100 | 94% | 44, 0, 0 |
| 702 | 0, 0, 0, 0, 1041 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 0, 145, 899, 0 | 94%, 6%, 0%, 0% | 97 of 100 | 95% | 38, 0, 0 |
| 703 | 0, 0, 0, 0, 922 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 0, 56, 876, 0 | 92%, 8%, 0%, 0% | 0 of 100 | 69% | 38, 0, 0 |
| 704 | 0, 0, 0, 0, 723 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 0, 0, 718, 0 | 94%, 6%, 0%, 0% | 100 of 100 | 95% | 46, 0, 0 |
| 705 | 0, 0, 0, 0, 1090 | 0, 0, 0, 0, 0 | 0, 0, 0, 4, 0 | 0, 0, 14, 1072, 0 | 93%, 7%, 0%, 0% | 20 of 100 | 94% | 40, 0, 0 |
| 706 | 0, 0, 0, 0, 765 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 0, 0, 784, 0 | 91%, 9%, 0%, 0% | 0 of 100 | 69% | 44, 0, 0 |
| 707 | 0, 0, 0, 0, 904 | 0, 0, 0, 0, 0 | 0, 0, 0, 43, 0 | 0, 0, 0, 870, 0 | 96%, 4%, 0%, 0% | 63 of 100 | 93% | 42, 0, 0 |
| 708 | 0, 0, 0, 1, 1041 | 0, 0, 0, 0, 0 | 0, 0, 0, 9, 0 | 0, 0, 431, 617, 0 | 92%, 8%, 0%, 0% | 0 of 100 | 67% | 36, 0, 0 |

What became of bodies that had never divided, counted on the day it happened, in the window, all tanks of the arm together. Ages are means.

| Size at birth | Swallowed by its parent | Swallowed by another | Starved | Divided | Mean age in days: swallowed by its parent, swallowed by another, starved, divided | Still waiting at the end |
|---|---|---|---|---|---|---|
| 1 unit | 0 | 0 | 0 | 0 | –, –, –, – | 0 |
| 2 to 3 | 0 | 0 | 0 | 0 | –, –, –, – | 0 |
| 4 to 7 | 0 | 0 | 0 | 0 | –, –, –, – | 0 |
| 8 to 15 | 0 | 0 | 1 | 1 | –, –, 5.21, 6.94 | 0 |
| 16 or more | 0 | 32 | 3804 | 3453 | –, 8.95, 9.81, 8.11 | 650 |

Every body born at 1 to 3 units in these tanks, over all their days: 0 born; 0 swallowed by its parent, 0 swallowed by another, 0 starved, 0 divided; 0 had done none of these on the last day. Of those born, – divided.

## `low`: the split is inherited, founders with a mouth of 6 and a share of 2 (window: days 701 to 800)

| Seed | Bodies at the end (grown) | Median share at the end, and of the number that does nothing | Bodies holding each share, 1 to 8 | Fewest grown bodies with share 4 or less in the window | Fewest light-catchers, middle eaters, wide eaters in the window | Days with ten wide eaters | Median body swallowed by grown mouths of 32 or less, and wider (meals) | Median mouth: light-catchers, middle eaters, wide eaters | Three ways with both checks |
|---|---|---|---|---|---|---|---|---|---|
| 701 | 217 (102) | 8, 2 | 0 0 0 0 0 36 63 118 | 0 | 70, 0, 7 | 159 to 792 | –, 12 (0, 932) | 1, 0, 12 | no |
| 702 | 189 (100) | 7, 2 | 0 0 0 1 20 60 89 19 | 0 | 43, 0, 19 | 200 to 800 | –, 12 (0, 1210) | 2, 0, 12 | no |
| 703 | 206 (104) | 6, 1 | 0 0 0 19 81 60 35 11 | 0 | 72, 0, 5 | 310 to 799 | 7, 10 (5, 1869) | 9, 0, 12 | no |
| 704 | 169 (68) | 5, 5 | 2 0 8 13 126 18 2 0 | 6 | 59, 1, 0 | never | 2, – (3, 0) | 1, 8, 0 | no |
| 705 | 123 (60) | 8, 3 | 0 0 0 8 17 2 33 63 | 2 | 36, 0, 8 | 200 to 798 | –, 14 (0, 2538) | 7, 0, 12 | no |
| 706 | 140 (71) | 7, 6 | 0 0 0 0 1 64 65 10 | 0 | 47, 0, 6 | 177 to 783 | –, 11 (0, 778) | 1, 0, 12 | no |
| 707 | 153 (71) | 7, 3 | 0 0 0 0 0 28 54 71 | 0 | 61, 0, 0 | 199 to 465 | –, – (0, 0) | 7, 0, 0 | no |
| 708 | 204 (96) | 8, 5 | 0 0 0 0 0 4 90 110 | 0 | 72, 0, 0 | 125 to 687 | –, 9 (0, 20) | 2, 0, 0 | no |

| Seed | Born in the window, by size (1, 2–3, 4–7, 8–15, 16+ units) | Swallowed by mouths of 32 or less, by size | Swallowed by wider mouths, by size | Starved, by size | Oil kept: light, scraps, bodies not the eater's own newborns, own newborns | Days with under half the bodies in the top tenth of the water | Matter in bodies at the end | Median adult size: light-catchers, middle eaters, wide eaters |
|---|---|---|---|---|---|---|---|---|
| 701 | 0, 0, 0, 401, 1588 | 0, 0, 0, 0, 0 | 0, 0, 47, 1225, 54 | 0, 0, 532, 119, 0 | 91%, 2%, 7%, 0% | 77 of 100 | 94% | 32, 0, 42 |
| 702 | 0, 0, 98, 1199, 1029 | 0, 0, 0, 0, 0 | 0, 5, 307, 1440, 288 | 0, 15, 98, 178, 0 | 83%, 5%, 12%, 0% | 80 of 100 | 92% | 30, 0, 50 |
| 703 | 0, 0, 0, 2781, 217 | 0, 0, 9, 1, 0 | 0, 0, 230, 2157, 0 | 0, 15, 411, 146, 0 | 80%, 7%, 12%, 1% | 0 of 100 | 93% | 38, 0, 34 |
| 704 | 2390, 0, 308, 1463, 0 | 2030, 22, 0, 0, 0 | 0, 0, 0, 0, 0 | 394, 1213, 542, 0, 0 | 97%, 1%, 0%, 2% | 0 of 100 | 51% | 30, 22, 0 |
| 705 | 0, 0, 0, 1816, 1310 | 0, 0, 0, 0, 0 | 0, 0, 33, 2544, 481 | 0, 0, 23, 39, 0 | 64%, 8%, 24%, 4% | 0 of 100 | 67% | 44, 0, 46 |
| 706 | 0, 0, 0, 1004, 502 | 0, 0, 0, 0, 0 | 0, 0, 83, 1010, 17 | 0, 0, 265, 150, 0 | 85%, 5%, 10%, 0% | 0 of 100 | 64% | 32, 0, 42 |
| 707 | 0, 0, 0, 146, 798 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 0, 324, 620, 0 | 92%, 8%, 0%, 0% | 0 of 100 | 70% | 40, 0, 0 |
| 708 | 0, 0, 0, 272, 711 | 0, 0, 0, 0, 0 | 0, 0, 3, 25, 0 | 0, 0, 271, 670, 0 | 96%, 3%, 0%, 0% | 100 of 100 | 95% | 38, 0, 0 |

What became of bodies that had never divided, counted on the day it happened, in the window, all tanks of the arm together. Ages are means.

| Size at birth | Swallowed by its parent | Swallowed by another | Starved | Divided | Mean age in days: swallowed by its parent, swallowed by another, starved, divided | Still waiting at the end |
|---|---|---|---|---|---|---|
| 1 unit | 2049 | 0 | 345 | 0 | 0.13, –, 1.66, – | 1 |
| 2 to 3 | 0 | 0 | 0 | 0 | –, –, –, – | 0 |
| 4 to 7 | 0 | 94 | 321 | 29 | –, 1.88, 6.33, 7.51 | 12 |
| 8 to 15 | 581 | 5032 | 2000 | 1409 | 0.46, 1.92, 7.05, 6.39 | 352 |
| 16 or more | 84 | 2245 | 1547 | 2277 | 1.94, 4.38, 7.87, 6.93 | 364 |

Every body born at 1 to 3 units in these tanks, over all their days: 345995 born; 75589 swallowed by its parent, 233596 swallowed by another, 31555 starved, 5254 divided; 1 had done none of these on the last day. Of those born, 2% divided.

## `narrow`: the control for `low`, founders with a mouth of 6, the split stays even (window: days 701 to 800)

| Seed | Bodies at the end (grown) | Median share at the end, and of the number that does nothing | Bodies holding each share, 1 to 8 | Fewest grown bodies with share 4 or less in the window | Fewest light-catchers, middle eaters, wide eaters in the window | Days with ten wide eaters | Median body swallowed by grown mouths of 32 or less, and wider (meals) | Median mouth: light-catchers, middle eaters, wide eaters | Three ways with both checks |
|---|---|---|---|---|---|---|---|---|---|
| 701 | 214 (109) | 8, 8 | 0 0 0 0 0 0 0 214 | 0 | 66, 0, 3 | 194 to 777 | –, 11 (0, 309) | 7, 0, 11 | no |
| 702 | 217 (114) | 8, 8 | 0 0 0 0 0 0 0 217 | 0 | 82, 0, 0 | 85 to 635 | –, 10 (0, 91) | 5.5, 0, 0 | no |
| 703 | 279 (143) | 8, 8 | 0 0 0 0 0 0 0 279 | 0 | 115, 0, 0 | never | –, – (0, 0) | 1, 0, 0 | no |
| 704 | 254 (127) | 8, 8 | 0 0 0 0 0 0 0 254 | 0 | 125, 0, 0 | never | –, – (0, 0) | 1, 0, 0 | no |
| 705 | 305 (150) | 8, 8 | 0 0 0 0 0 0 0 305 | 0 | 123, 0, 0 | never | 5, – (3, 0) | 1, 0, 0 | no |
| 706 | 262 (127) | 8, 8 | 0 0 0 0 0 0 0 262 | 0 | 122, 0, 0 | never | –, – (0, 0) | 1, 0, 0 | no |
| 707 | 290 (144) | 8, 8 | 0 0 0 0 0 0 0 290 | 0 | 138, 0, 0 | never | –, – (0, 0) | 1, 0, 0 | no |
| 708 | 199 (100) | 8, 8 | 0 0 0 0 0 0 0 199 | 0 | 71, 0, 5 | 236 to 795 | 5, 12 (1, 475) | 7, 0, 12 | no |

| Seed | Born in the window, by size (1, 2–3, 4–7, 8–15, 16+ units) | Swallowed by mouths of 32 or less, by size | Swallowed by wider mouths, by size | Starved, by size | Oil kept: light, scraps, bodies not the eater's own newborns, own newborns | Days with under half the bodies in the top tenth of the water | Matter in bodies at the end | Median adult size: light-catchers, middle eaters, wide eaters |
|---|---|---|---|---|---|---|---|---|
| 701 | 0, 0, 0, 198, 1278 | 0, 0, 0, 0, 0 | 0, 0, 24, 588, 34 | 0, 0, 541, 273, 0 | 91%, 6%, 4%, 0% | 100 of 100 | 94% | 34, 0, 48 |
| 702 | 0, 0, 0, 162, 1188 | 0, 0, 0, 0, 0 | 0, 0, 7, 165, 2 | 0, 0, 702, 473, 0 | 93%, 6%, 1%, 0% | 98 of 100 | 96% | 34, 0, 0 |
| 703 | 0, 0, 0, 1739, 0 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 0, 1740, 0, 0 | 94%, 6%, 0%, 0% | 100 of 100 | 94% | 26, 0, 0 |
| 704 | 0, 0, 0, 1466, 543 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 0, 2037, 11, 0 | 100%, 0%, 0%, 0% | 100 of 100 | 92% | 30, 0, 0 |
| 705 | 0, 0, 0, 2144, 1 | 0, 0, 5, 0, 0 | 0, 0, 0, 0, 0 | 0, 44, 2095, 0, 0 | 94%, 6%, 0%, 0% | 100 of 100 | 95% | 22, 0, 0 |
| 706 | 0, 0, 0, 1763, 36 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 0, 1813, 0, 0 | 100%, 0%, 0%, 0% | 100 of 100 | 93% | 28, 0, 0 |
| 707 | 0, 0, 0, 2161, 0 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 10, 2157, 0, 0 | 100%, 0%, 0%, 0% | 100 of 100 | 93% | 26, 0, 0 |
| 708 | 0, 0, 0, 313, 1186 | 0, 0, 1, 0, 0 | 0, 0, 84, 799, 108 | 0, 0, 319, 196, 0 | 89%, 5%, 6%, 0% | 100 of 100 | 94% | 34, 0, 52 |

What became of bodies that had never divided, counted on the day it happened, in the window, all tanks of the arm together. Ages are means.

| Size at birth | Swallowed by its parent | Swallowed by another | Starved | Divided | Mean age in days: swallowed by its parent, swallowed by another, starved, divided | Still waiting at the end |
|---|---|---|---|---|---|---|
| 1 unit | 0 | 0 | 0 | 0 | –, –, –, – | 0 |
| 2 to 3 | 0 | 0 | 0 | 0 | –, –, –, – | 0 |
| 4 to 7 | 0 | 0 | 0 | 0 | –, –, –, – | 0 |
| 8 to 15 | 0 | 237 | 4983 | 4818 | –, 5.54, 8.08, 6.35 | 671 |
| 16 or more | 5 | 678 | 1420 | 2063 | 2.13, 6.63, 8.37, 6.81 | 335 |

Every body born at 1 to 3 units in these tanks, over all their days: 0 born; 0 swallowed by its parent, 0 swallowed by another, 0 starved, 0 divided; 0 had done none of these on the last day. Of those born, – divided.

## `bud-frozen`: copies of `bud` from the fork day, mutation off (window: days 451 to 550)

| Seed | Bodies at the end (grown) | Median share at the end, and of the number that does nothing | Bodies holding each share, 1 to 8 | Fewest grown bodies with share 4 or less in the window | Fewest light-catchers, middle eaters, wide eaters in the window | Days with ten wide eaters | Median body swallowed by grown mouths of 32 or less, and wider (meals) | Median mouth: light-catchers, middle eaters, wide eaters | Three ways with both checks |
|---|---|---|---|---|---|---|---|---|---|
| 701 | 144 (75) | 8, 7 | 0 0 0 0 0 0 0 144 | 0 | 11, 0, 32 | 151 to 550 | –, 12 (0, 819) | 12, 0, 12 | no |
| 702 | 169 (85) | 7, 7 | 0 0 0 0 0 0 169 0 | 0 | 69, 0, 0 | 151 to 293 | –, – (0, 0) | 8, 0, 0 | no |
| 703 | 166 (88) | 8, 8 | 0 0 0 0 0 0 0 166 | 0 | 51, 0, 9 | 151 to 550 | –, 10 (0, 405) | 10, 0, 12 | no |
| 704 | 169 (83) | 8, 8 | 0 0 0 0 0 0 0 169 | 0 | 19, 0, 36 | 151 to 550 | –, 11 (0, 1027) | 9, 0, 12 | no |
| 705 | 195 (92) | 7, 8 | 0 0 0 0 0 61 134 0 | 0 | 57, 0, 14 | 151 to 550 | –, 9 (0, 2356) | 8, 0, 12 | no |
| 706 | 187 (81) | 7, 6 | 0 0 0 0 0 0 112 75 | 0 | 23, 0, 35 | 151 to 550 | –, 10 (0, 1897) | 9, 0, 12 | no |
| 707 | 172 (84) | 8, 6 | 0 0 0 0 0 54 0 118 | 0 | 40, 0, 8 | 151 to 550 | –, 10 (0, 1995) | 8, 0, 12 | no |
| 708 | 183 (82) | 8, 6 | 0 0 0 0 0 0 83 100 | 0 | 29, 0, 22 | 151 to 550 | 7, 10 (2, 1240) | 11, 0, 12 | no |

| Seed | Born in the window, by size (1, 2–3, 4–7, 8–15, 16+ units) | Swallowed by mouths of 32 or less, by size | Swallowed by wider mouths, by size | Starved, by size | Oil kept: light, scraps, bodies not the eater's own newborns, own newborns | Days with under half the bodies in the top tenth of the water | Matter in bodies at the end | Median adult size: light-catchers, middle eaters, wide eaters |
|---|---|---|---|---|---|---|---|---|
| 701 | 0, 0, 0, 383, 1433 | 0, 0, 0, 0, 0 | 0, 0, 3, 1737, 0 | 0, 0, 0, 77, 0 | 78%, 5%, 17%, 0% | 0 of 100 | 64% | 36, 0, 36 |
| 702 | 0, 0, 0, 1061, 0 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 0, 1069, 0, 0 | 95%, 5%, 0%, 0% | 0 of 100 | 67% | 32, 0, 0 |
| 703 | 0, 0, 0, 0, 1347 | 0, 0, 0, 0, 0 | 0, 0, 0, 821, 0 | 0, 0, 527, 0, 0 | 87%, 6%, 7%, 0% | 0 of 100 | 71% | 34, 0, 34 |
| 704 | 0, 0, 0, 588, 1564 | 0, 0, 0, 0, 0 | 0, 0, 13, 2050, 0 | 0, 0, 87, 0, 0 | 78%, 5%, 17%, 0% | 0 of 100 | 70% | 28, 0, 34 |
| 705 | 0, 0, 0, 3043, 3 | 0, 0, 0, 0, 0 | 0, 0, 413, 2509, 0 | 0, 0, 126, 0, 0 | 74%, 7%, 18%, 0% | 0 of 100 | 71% | 28, 0, 32 |
| 706 | 0, 0, 0, 2248, 617 | 0, 0, 0, 0, 0 | 0, 0, 227, 2506, 0 | 0, 0, 129, 0, 0 | 74%, 7%, 20%, 0% | 0 of 100 | 71% | 26, 0, 32 |
| 707 | 0, 0, 0, 2532, 73 | 0, 0, 0, 0, 0 | 0, 0, 212, 2282, 0 | 0, 0, 113, 0, 0 | 76%, 5%, 18%, 1% | 0 of 100 | 69% | 30, 0, 34 |
| 708 | 0, 0, 0, 1301, 729 | 0, 0, 7, 0, 0 | 0, 0, 119, 1773, 0 | 0, 0, 133, 0, 0 | 80%, 6%, 15%, 0% | 0 of 100 | 72% | 32, 0, 32 |

What became of bodies that had never divided, counted on the day it happened, in the window, all tanks of the arm together. Ages are means.

| Size at birth | Swallowed by its parent | Swallowed by another | Starved | Divided | Mean age in days: swallowed by its parent, swallowed by another, starved, divided | Still waiting at the end |
|---|---|---|---|---|---|---|
| 1 unit | 0 | 0 | 0 | 0 | –, –, –, – | 0 |
| 2 to 3 | 0 | 0 | 0 | 0 | –, –, –, – | 0 |
| 4 to 7 | 0 | 0 | 0 | 0 | –, –, –, – | 0 |
| 8 to 15 | 203 | 6462 | 776 | 3710 | 1.47, 3.09, 8.01, 4.72 | 451 |
| 16 or more | 25 | 2566 | 381 | 2804 | 3.66, 5.41, 7.37, 4.07 | 264 |

Every body born at 1 to 3 units in these tanks, over all their days: 0 born; 0 swallowed by its parent, 0 swallowed by another, 0 starved, 0 divided; 0 had done none of these on the last day. Of those born, – divided.

## `half-frozen`: copies of `half` from the fork day, mutation off (window: days 451 to 550)

| Seed | Bodies at the end (grown) | Median share at the end, and of the number that does nothing | Bodies holding each share, 1 to 8 | Fewest grown bodies with share 4 or less in the window | Fewest light-catchers, middle eaters, wide eaters in the window | Days with ten wide eaters | Median body swallowed by grown mouths of 32 or less, and wider (meals) | Median mouth: light-catchers, middle eaters, wide eaters | Three ways with both checks |
|---|---|---|---|---|---|---|---|---|---|
| 701 | 182 (95) | 8, 8 | 0 0 0 0 0 0 0 182 | 0 | 53, 0, 14 | 151 to 550 | 7, 9 (29, 668) | 10, 0, 12 | no |
| 702 | 169 (94) | 8, 8 | 0 0 0 0 0 0 0 169 | 0 | 45, 0, 16 | 151 to 550 | –, 11 (0, 568) | 10, 0, 12 | no |
| 703 | 159 (82) | 8, 8 | 0 0 0 0 0 0 0 159 | 0 | 58, 0, 0 | 151 to 267 | –, 9 (0, 29) | 10, 0, 0 | no |
| 704 | 163 (86) | 8, 8 | 0 0 0 0 0 0 0 163 | 0 | 40, 0, 16 | 151 to 550 | –, 10 (0, 605) | 7, 0, 12 | no |
| 705 | 175 (94) | 8, 8 | 0 0 0 0 0 0 0 175 | 0 | 46, 0, 18 | 151 to 550 | –, 9 (0, 793) | 7, 0, 12 | no |
| 706 | 178 (92) | 8, 8 | 0 0 0 0 0 0 0 178 | 0 | 70, 0, 0 | 151 to 230 | –, – (0, 0) | 9, 0, 0 | no |
| 707 | 178 (92) | 8, 8 | 0 0 0 0 0 0 0 178 | 0 | 47, 0, 13 | 151 to 550 | 7, 9 (10, 608) | 9, 0, 12 | no |
| 708 | 203 (97) | 8, 8 | 0 0 0 0 0 0 0 203 | 0 | 37, 0, 33 | 151 to 550 | –, 8 (0, 1209) | 10, 0, 12 | no |

| Seed | Born in the window, by size (1, 2–3, 4–7, 8–15, 16+ units) | Swallowed by mouths of 32 or less, by size | Swallowed by wider mouths, by size | Starved, by size | Oil kept: light, scraps, bodies not the eater's own newborns, own newborns | Days with under half the bodies in the top tenth of the water | Matter in bodies at the end | Median adult size: light-catchers, middle eaters, wide eaters |
|---|---|---|---|---|---|---|---|---|
| 701 | 0, 0, 0, 1093, 708 | 0, 0, 57, 0, 0 | 0, 0, 200, 1116, 0 | 0, 0, 431, 0, 0 | 84%, 5%, 10%, 0% | 0 of 100 | 70% | 30, 0, 32 |
| 702 | 0, 0, 0, 0, 1494 | 0, 0, 0, 0, 0 | 0, 0, 0, 1200, 0 | 0, 0, 58, 232, 0 | 84%, 6%, 11%, 0% | 0 of 100 | 73% | 34, 0, 38 |
| 703 | 0, 0, 0, 0, 882 | 0, 0, 0, 0, 0 | 0, 0, 0, 63, 0 | 0, 0, 0, 817, 0 | 94%, 6%, 1%, 0% | 0 of 100 | 71% | 38, 0, 0 |
| 704 | 0, 0, 0, 1251, 783 | 0, 0, 0, 0, 0 | 0, 0, 126, 1148, 0 | 0, 0, 767, 0, 0 | 83%, 5%, 11%, 0% | 0 of 100 | 63% | 28, 0, 34 |
| 705 | 0, 0, 0, 1278, 777 | 0, 0, 0, 0, 0 | 0, 0, 218, 1523, 0 | 0, 0, 306, 0, 0 | 81%, 5%, 14%, 0% | 0 of 100 | 66% | 28, 0, 34 |
| 706 | 0, 0, 0, 176, 1012 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 0, 1186, 0, 0 | 93%, 7%, 0%, 0% | 0 of 100 | 68% | 32, 0, 0 |
| 707 | 0, 0, 0, 544, 1212 | 0, 0, 25, 0, 0 | 0, 0, 85, 1153, 0 | 0, 0, 482, 0, 0 | 85%, 4%, 11%, 0% | 0 of 100 | 69% | 30, 0, 34 |
| 708 | 0, 0, 0, 2083, 516 | 0, 0, 0, 0, 0 | 0, 0, 759, 1631, 0 | 0, 0, 212, 0, 0 | 79%, 5%, 16%, 0% | 0 of 100 | 69% | 26, 0, 28 |

What became of bodies that had never divided, counted on the day it happened, in the window, all tanks of the arm together. Ages are means.

| Size at birth | Swallowed by its parent | Swallowed by another | Starved | Divided | Mean age in days: swallowed by its parent, swallowed by another, starved, divided | Still waiting at the end |
|---|---|---|---|---|---|---|
| 1 unit | 0 | 0 | 0 | 0 | –, –, –, – | 0 |
| 2 to 3 | 0 | 0 | 0 | 0 | –, –, –, – | 0 |
| 4 to 7 | 0 | 0 | 0 | 0 | –, –, –, – | 0 |
| 8 to 15 | 4 | 2862 | 401 | 3162 | 3.00, 4.65, 5.62, 4.77 | 305 |
| 16 or more | 12 | 1746 | 1826 | 3811 | 2.57, 5.28, 7.32, 4.24 | 370 |

Every body born at 1 to 3 units in these tanks, over all their days: 0 born; 0 swallowed by its parent, 0 swallowed by another, 0 starved, 0 divided; 0 had done none of these on the last day. Of those born, – divided.

## `low-frozen`: copies of `low` from the fork day, mutation off (window: days 451 to 550)

| Seed | Bodies at the end (grown) | Median share at the end, and of the number that does nothing | Bodies holding each share, 1 to 8 | Fewest grown bodies with share 4 or less in the window | Fewest light-catchers, middle eaters, wide eaters in the window | Days with ten wide eaters | Median body swallowed by grown mouths of 32 or less, and wider (meals) | Median mouth: light-catchers, middle eaters, wide eaters | Three ways with both checks |
|---|---|---|---|---|---|---|---|---|---|
| 701 | 205 (118) | 6, 1 | 0 0 0 0 68 137 0 0 | 0 | 49, 0, 30 | 157 to 550 | 3, 7 (8, 7655) | 9, 0, 12 | no |
| 702 | 311 (160) | 5, 4 | 0 71 0 0 240 0 0 0 | 46 | 47, 87, 0 | never | 3, – (9118, 0) | 4, 10, 0 | no |
| 703 | 274 (148) | 5, 1 | 0 0 46 0 228 0 0 0 | 33 | 45, 30, 0 | never | 4, – (21508, 0) | 5, 11, 0 | no |
| 704 | 281 (102) | 4, 2 | 0 66 70 145 0 0 0 0 | 90 | 65, 23, 0 | never | 2, – (13062, 0) | 4, 9, 0 | no |
| 705 | 239 (104) | 4, 1 | 0 0 0 193 0 46 0 0 | 61 | 63, 13, 0 | never | 5, – (1485, 0) | 7, 11, 0 | no |
| 706 | 244 (120) | 7, 2 | 0 0 0 76 0 0 168 0 | 28 | 29, 29, 0 | never | 5, – (7819, 0) | 10, 12, 0 | no |
| 707 | 236 (123) | 4, 2 | 0 0 65 126 0 0 45 0 | 84 | 37, 13, 0 | never | 4, – (8097, 0) | 9, 10, 0 | no |
| 708 | 151 (82) | 6, 5 | 0 0 0 0 0 151 0 0 | 0 | 2, 0, 47 | 151 to 550 | –, 9 (0, 3583) | 12, 0, 12 | no |

| Seed | Born in the window, by size (1, 2–3, 4–7, 8–15, 16+ units) | Swallowed by mouths of 32 or less, by size | Swallowed by wider mouths, by size | Starved, by size | Oil kept: light, scraps, bodies not the eater's own newborns, own newborns | Days with under half the bodies in the top tenth of the water | Matter in bodies at the end | Median adult size: light-catchers, middle eaters, wide eaters |
|---|---|---|---|---|---|---|---|---|
| 701 | 0, 0, 5504, 3774, 0 | 0, 9, 4, 0, 0 | 0, 1, 7266, 1936, 0 | 0, 11, 44, 0, 0 | 56%, 11%, 30%, 4% | 0 of 100 | 63% | 24, 0, 22 |
| 702 | 0, 8346, 4810, 0, 0 | 484, 8106, 3735, 0, 0 | 0, 0, 0, 0, 0 | 23, 76, 771, 0, 0 | 76%, 6%, 18%, 0% | 0 of 100 | 72% | 20, 20, 0 |
| 703 | 0, 0, 24250, 0, 0 | 1, 1350, 22678, 0, 0 | 0, 0, 0, 0, 0 | 14, 46, 119, 0, 0 | 49%, 13%, 34%, 3% | 0 of 100 | 73% | 20, 22, 0 |
| 704 | 0, 17428, 2228, 0, 0 | 1021, 17640, 0, 0, 0 | 0, 0, 0, 0, 0 | 484, 398, 59, 0, 0 | 67%, 3%, 22%, 8% | 0 of 100 | 49% | 18, 20, 0 |
| 705 | 0, 0, 2226, 929, 0 | 0, 314, 1650, 0, 0 | 0, 0, 0, 0, 0 | 0, 709, 459, 0, 0 | 90%, 2%, 8%, 0% | 0 of 100 | 62% | 24, 22, 0 |
| 706 | 0, 0, 7581, 2933, 0 | 0, 907, 9346, 0, 0 | 0, 0, 0, 0, 0 | 53, 35, 160, 0, 0 | 60%, 10%, 25%, 5% | 0 of 100 | 63% | 20, 20, 0 |
| 707 | 0, 0, 10865, 0, 0 | 1, 1179, 9277, 0, 0 | 0, 0, 0, 0, 0 | 4, 57, 332, 0, 0 | 65%, 9%, 21%, 5% | 0 of 100 | 66% | 24, 24, 0 |
| 708 | 0, 0, 0, 4559, 0 | 0, 0, 0, 0, 0 | 0, 0, 961, 3595, 0 | 0, 0, 6, 0, 0 | 67%, 8%, 25%, 0% | 0 of 100 | 52% | 26, 0, 26 |

What became of bodies that had never divided, counted on the day it happened, in the window, all tanks of the arm together. Ages are means.

| Size at birth | Swallowed by its parent | Swallowed by another | Starved | Divided | Mean age in days: swallowed by its parent, swallowed by another, starved, divided | Still waiting at the end |
|---|---|---|---|---|---|---|
| 1 unit | 0 | 0 | 0 | 0 | –, –, –, – | 0 |
| 2 to 3 | 5343 | 19665 | 474 | 289 | 0.04, 0.28, 2.24, 4.59 | 105 |
| 4 to 7 | 7113 | 47039 | 641 | 2512 | 0.08, 0.74, 4.54, 4.94 | 623 |
| 8 to 15 | 247 | 8904 | 441 | 2590 | 0.58, 1.48, 4.37, 3.52 | 256 |
| 16 or more | 0 | 0 | 0 | 0 | –, –, –, – | 0 |

Every body born at 1 to 3 units in these tanks, over all their days: 132804 born; 24345 swallowed by its parent, 104657 swallowed by another, 2333 starved, 1609 divided; 105 had done none of these on the last day. Of those born, 1% divided.

## `narrow-frozen`: copies of `narrow` from the fork day, mutation off (window: days 451 to 550)

| Seed | Bodies at the end (grown) | Median share at the end, and of the number that does nothing | Bodies holding each share, 1 to 8 | Fewest grown bodies with share 4 or less in the window | Fewest light-catchers, middle eaters, wide eaters in the window | Days with ten wide eaters | Median body swallowed by grown mouths of 32 or less, and wider (meals) | Median mouth: light-catchers, middle eaters, wide eaters | Three ways with both checks |
|---|---|---|---|---|---|---|---|---|---|
| 701 | 268 (137) | 8, 8 | 0 0 0 0 0 0 0 268 | 0 | 80, 0, 0 | never | –, – (0, 0) | 2, 0, 0 | no |
| 702 | 162 (84) | 8, 8 | 0 0 0 0 0 0 0 162 | 0 | 18, 0, 24 | 151 to 550 | –, 9 (0, 1102) | 12, 0, 12 | no |
| 703 | 394 (195) | 8, 8 | 0 0 0 0 0 0 0 394 | 0 | 140, 0, 0 | never | –, – (0, 0) | 1, 0, 0 | no |
| 704 | 411 (196) | 8, 8 | 0 0 0 0 0 0 0 411 | 0 | 180, 0, 0 | never | –, – (0, 0) | 1, 0, 0 | no |
| 705 | 320 (156) | 8, 8 | 0 0 0 0 0 0 0 320 | 0 | 136, 0, 0 | never | –, – (0, 0) | 3, 0, 0 | no |
| 706 | 382 (191) | 8, 8 | 0 0 0 0 0 0 0 382 | 0 | 167, 0, 0 | never | –, – (0, 0) | 1, 0, 0 | no |
| 707 | 353 (170) | 8, 8 | 0 0 0 0 0 0 0 353 | 0 | 162, 0, 0 | never | –, – (0, 0) | 1, 0, 0 | no |
| 708 | 389 (198) | 8, 8 | 0 0 0 0 0 0 0 389 | 0 | 125, 0, 0 | never | –, – (0, 0) | 3, 0, 0 | no |

| Seed | Born in the window, by size (1, 2–3, 4–7, 8–15, 16+ units) | Swallowed by mouths of 32 or less, by size | Swallowed by wider mouths, by size | Starved, by size | Oil kept: light, scraps, bodies not the eater's own newborns, own newborns | Days with under half the bodies in the top tenth of the water | Matter in bodies at the end | Median adult size: light-catchers, middle eaters, wide eaters |
|---|---|---|---|---|---|---|---|---|
| 701 | 0, 0, 0, 2385, 0 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 0, 2387, 0, 0 | 90%, 10%, 0%, 0% | 0 of 100 | 68% | 20, 0, 0 |
| 702 | 0, 0, 0, 1870, 927 | 0, 0, 0, 0, 0 | 0, 0, 544, 1843, 0 | 0, 0, 435, 0, 0 | 76%, 8%, 16%, 0% | 0 of 100 | 58% | 30, 0, 30 |
| 703 | 0, 0, 0, 3266, 0 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 1560, 1690, 0, 0 | 93%, 7%, 0%, 0% | 100 of 100 | 94% | 18, 0, 0 |
| 704 | 0, 0, 0, 4140, 0 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 2410, 1733, 0, 0 | 100%, 0%, 0%, 0% | 100 of 100 | 88% | 18, 0, 0 |
| 705 | 0, 0, 0, 2227, 0 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 0, 2236, 0, 0 | 94%, 6%, 0%, 0% | 100 of 100 | 94% | 22, 0, 0 |
| 706 | 0, 0, 0, 4333, 0 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 0, 4330, 0, 0 | 100%, 0%, 0%, 0% | 100 of 100 | 90% | 20, 0, 0 |
| 707 | 0, 0, 0, 3158, 0 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 135, 3022, 0, 0 | 100%, 0%, 0%, 0% | 100 of 100 | 91% | 22, 0, 0 |
| 708 | 0, 0, 0, 4358, 0 | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 0, 3149, 1197, 0, 0 | 93%, 7%, 0%, 0% | 0 of 100 | 84% | 18, 0, 0 |

What became of bodies that had never divided, counted on the day it happened, in the window, all tanks of the arm together. Ages are means.

| Size at birth | Swallowed by its parent | Swallowed by another | Starved | Divided | Mean age in days: swallowed by its parent, swallowed by another, starved, divided | Still waiting at the end |
|---|---|---|---|---|---|---|
| 1 unit | 0 | 0 | 0 | 0 | –, –, –, – | 0 |
| 2 to 3 | 0 | 0 | 0 | 0 | –, –, –, – | 0 |
| 4 to 7 | 0 | 0 | 0 | 0 | –, –, –, – | 0 |
| 8 to 15 | 0 | 865 | 11995 | 12864 | –, 2.66, 6.00, 4.30 | 1337 |
| 16 or more | 2 | 276 | 97 | 577 | 3.10, 5.63, 6.32, 2.50 | 15 |

Every body born at 1 to 3 units in these tanks, over all their days: 0 born; 0 swallowed by its parent, 0 swallowed by another, 0 starved, 0 divided; 0 had done none of these on the last day. Of those born, – divided.

## The plan's counts

| Count | `bud` | `half` | `low` | `narrow` | `bud-frozen` | `half-frozen` | `low-frozen` | `narrow-frozen` |
|---|---|---|---|---|---|---|---|---|
| 1. Alive at the end | 8 of 8 | 8 of 8 | 8 of 8 | 8 of 8 | 8 of 8 | 8 of 8 | 8 of 8 | 8 of 8 |
| 2. Median share at the end at or above that of the number that does nothing (an empty tank counts for nothing in these four rows) | 7 of 8 | 8 of 8 | 8 of 8 | 8 of 8 | 7 of 8 | 8 of 8 | 8 of 8 | 8 of 8 |
| 2. Median share 2 or more above it | 3 of 8 | 0 of 8 | 6 of 8 | 0 of 8 | 2 of 8 | 0 of 8 | 6 of 8 | 0 of 8 |
| 2. Median share 2 or more below it | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 |
| 2. Median share within 1 of it or below | 5 of 8 | 8 of 8 | 2 of 8 | 8 of 8 | 6 of 8 | 8 of 8 | 2 of 8 | 8 of 8 |
| 3. Ten grown bodies with a share of 4 or less on every day of the window | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 6 of 8 | 0 of 8 |
| 4. Ten wide eaters on every day of the window | 0 of 8 | 0 of 8 | 1 of 8 | 0 of 8 | 5 of 8 | 6 of 8 | 2 of 8 | 1 of 8 |
| All three classes present on every day of the window (before the checks) | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 |
| 5. Three ways, both checks passed | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 |

Each copy beside its own tank, days 451 to 550. Fewest light-catchers, middle eaters, wide eaters; in brackets, wide eaters on the fork day (day 150).

| Seed | `bud` | `bud-frozen` | `half` | `half-frozen` | `low` | `low-frozen` | `narrow` | `narrow-frozen` |
|---|---|---|---|---|---|---|---|---|
| 701 | 38, 0, 4 [44] | 11, 0, 32 | 60, 0, 0 [37] | 53, 0, 14 | 47, 0, 8 [2] | 49, 0, 30 | 63, 0, 16 [0] | 80, 0, 0 |
| 702 | 35, 0, 5 [25] | 69, 0, 0 | 91, 0, 0 [38] | 45, 0, 16 | 37, 0, 34 [0] | 47, 87, 0 | 79, 0, 3 [51] | 18, 0, 24 |
| 703 | 57, 0, 0 [35] | 51, 0, 9 | 67, 0, 0 [29] | 58, 0, 0 | 59, 0, 10 [0] | 45, 30, 0 | 127, 0, 0 [0] | 140, 0, 0 |
| 704 | 51, 0, 2 [50] | 19, 0, 36 | 56, 0, 0 [29] | 40, 0, 16 | 63, 12, 0 [0] | 65, 23, 0 | 146, 0, 0 [0] | 180, 0, 0 |
| 705 | 32, 0, 4 [54] | 57, 0, 14 | 49, 0, 3 [54] | 46, 0, 18 | 9, 0, 20 [0] | 63, 13, 0 | 128, 0, 0 [0] | 136, 0, 0 |
| 706 | 52, 0, 0 [46] | 23, 0, 35 | 51, 0, 3 [54] | 70, 0, 0 | 41, 0, 13 [0] | 29, 29, 0 | 144, 0, 0 [0] | 167, 0, 0 |
| 707 | 50, 0, 1 [38] | 40, 0, 8 | 34, 0, 7 [35] | 47, 0, 13 | 61, 0, 0 [0] | 37, 13, 0 | 133, 0, 0 [0] | 162, 0, 0 |
| 708 | 64, 0, 0 [36] | 29, 0, 22 | 39, 0, 0 [41] | 37, 0, 33 | 51, 0, 3 [88] | 2, 0, 47 | 64, 0, 13 [0] | 125, 0, 0 |

| Days 451 to 550 | `bud` | `bud-frozen` | `half` | `half-frozen` | `low` | `low-frozen` | `narrow` | `narrow-frozen` |
|---|---|---|---|---|---|---|---|---|
| Ten wide eaters every day | 0 of 8 | 5 of 8 | 0 of 8 | 6 of 8 | 4 of 8 | 2 of 8 | 2 of 8 | 1 of 8 |
| Three ways, both checks passed | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 | 0 of 8 |

## What the plan calls it

| Name | Met | The counts it rests on (tanks of 8) |
|---|---|---|
| Three ways of living, in `bud` | no | count 5 in the tank and in its copy: 0 seeds; in `half`: 0 |
| Three ways of living, in `low` | no | count 5 in the tank and in its copy: 0 seeds; in `narrow`: 0 |
| Eaters kept | no | count 4: `bud` 0, `half` 0 |
| The tank keeps the even split | **yes** | median share at or above the number that does nothing in `bud`: 7; 2 or more above it in `low`: 6 |
| Small young take over | no | median share 2 or more below the number that does nothing in `bud`: 0 |
| Small young last where a parent cannot swallow them | no | in `low`: median share within 1 of the number that does nothing or below, 2; count 3, 0 |
| Bask loses its eaters by evolving | **yes** | wide eaters through the window: `half-frozen` 6, `half` on the same days 0 |
| Bask loses its eaters without evolving | no | wide eaters through the window: `half-frozen` 6 |

Forecast 8, bodies born at 1 to 3 units in `low` over all 800 days: 345995 born, 5254 divided (2%), 75589 swallowed by their parent, 233596 swallowed by another, 31555 starved, 1 had done none of these on the last day.
