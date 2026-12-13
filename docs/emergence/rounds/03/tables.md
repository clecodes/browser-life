# Round 3 · Gape · tables

Written by `analyze.ts` from `panel.jsonl`. 12 seeds an arm, 200 tank days. A type is read from two inherited numbers: a sipper's widest feeding gape is at most the line (32; 48 in slip-3), a gulper's is over it, and a clear gulper's is a quarter beyond it.

## Every arm

| Arm | Two forms every day 150 to 200 | Two humps at day 200 | Both | Died out | Bodies | Sippers | Marginal | Clear | Adult size | Mouth share | Most gulpers on any day 150 to 200 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| gape | 12 | 12 | 12 | 0 | 109.5 | 51.0 | 2.0 | 58.0 | 38.6 | 11.1 | 92 |
| no-slip | 3 | 2 | 1 | 0 | 108.5 | 2.5 | 92.0 | 4.5 | 34.8 | 11.8 | 147 |
| no-prey | 0 | 0 | 0 | 0 | 261.5 | 261.0 | 0.0 | 0.0 | 16.6 | 11.2 | 6 |
| slip-3 | 0 | 0 | 0 | 0 | 108.5 | 108.5 | 0.0 | 0.0 | 34.8 | 11.8 | 0 |
| clone | 0 | 0 | 0 | 0 | 332.0 | 332.0 | 0.0 | 0.0 | 16.0 | 11.0 | 0 |

The first four columns count seeds out of 12. The next six are medians over living tanks at day 200. The last is the largest count in any tank of the arm. In no-slip the labels are only a way to compare shapes: nothing slips there.

## Every gape tank

| Seed | Fewest sippers, days 150 to 200 | Fewest gulpers | Day 200: sippers, marginal, clear | Gulper births from gulpers | Sipper births from sippers | First gulper, day | First clear gulper, day | Days with no gulper, after the first | Gulpers born into a tank with none, after the first | Sipper median adult size | Same seed, no-prey | Same seed, no-slip at day 200 | Same seed, slip-3 at day 200 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 301 | 19 | 49 | 55, 3, 69 | 1005 of 1039 (97%) | 3645 of 3647 (100%) | 23 | 159 | 2 | 1 | 20 | 14 | 1, 135, 0 | 136, 0, 0 |
| 302 | 27 | 49 | 53, 1, 57 | 893 of 905 (99%) | 2861 of 2861 (100%) | 6 | 89 | 0 | 0 | 28 | 18 | 0, 115, 0 | 115, 0, 0 |
| 303 | 23 | 40 | 44, 1, 55 | 866 of 871 (99%) | 2834 of 2834 (100%) | 11 | 106 | 0 | 0 | 22 | 16 | 0, 82, 17 | 99, 0, 0 |
| 304 | 23 | 43 | 51, 2, 62 | 805 of 858 (94%) | 2727 of 2728 (100%) | 5 | 79 | 1 | 1 | 26 | 16 | 17, 115, 0 | 132, 0, 0 |
| 305 | 37 | 36 | 47, 2, 59 | 788 of 804 (98%) | 2339 of 2339 (100%) | 4 | 91 | 0 | 0 | 24 | 18 | 74, 12, 20 | 106, 0, 0 |
| 306 | 41 | 47 | 67, 4, 58 | 849 of 849 (100%) | 2679 of 2679 (100%) | 6 | 69 | 0 | 0 | 24 | 18 | 6, 91, 11 | 108, 0, 0 |
| 307 | 21 | 45 | 51, 2, 52 | 818 of 819 (100%) | 2929 of 2929 (100%) | 6 | 91 | 0 | 0 | 24 | 16 | 55, 62, 0 | 117, 0, 0 |
| 308 | 19 | 46 | 49, 7, 61 | 809 of 844 (96%) | 3213 of 3213 (100%) | 11 | 138 | 2 | 1 | 20 | 16 | 4, 119, 0 | 123, 0, 0 |
| 309 | 30 | 49 | 56, 3, 58 | 885 of 950 (93%) | 2481 of 2482 (100%) | 11 | 98 | 1 | 1 | 24 | 18 | 23, 71, 8 | 102, 0, 0 |
| 310 | 24 | 36 | 60, 0, 36 | 810 of 814 (100%) | 2322 of 2322 (100%) | 4 | 72 | 0 | 0 | 28 | 16 | 1, 93, 15 | 109, 0, 0 |
| 311 | 23 | 51 | 27, 0, 59 | 824 of 830 (99%) | 2718 of 2718 (100%) | 7 | 76 | 0 | 0 | 22 | 16 | 0, 105, 1 | 106, 0, 0 |
| 312 | 18 | 47 | 49, 1, 51 | 779 of 832 (94%) | 2595 of 2595 (100%) | 5 | 49 | 0 | 0 | 26 | 16 | 0, 4, 91 | 95, 0, 0 |

## Who swallows whom, days 150 to 200

| Arm | Eater | Sippers swallowed | Marginal swallowed | Clear swallowed | Particles taken | Starved | Eaten |
|---|---|---|---|---|---|---|---|
| gape | sipper | 252 | 1 | 0 | 1421381 | 18 | 33470 |
| gape | marginal gulper | 2785 | 516 | 85 | 32881 | 71 | 1345 |
| gape | clear gulper | 30433 | 828 | 8324 | 46635 | 616 | 8409 |
| no-slip | sipper | 9 | 17 | 0 | 308027 | 147 | 4995 |
| no-slip | marginal gulper | 4076 | 11731 | 426 | 996324 | 1269 | 13757 |
| no-slip | clear gulper | 910 | 2009 | 1584 | 208367 | 250 | 2010 |
| no-prey | sipper | 0 | 0 | 0 | 1743034 | 59765 | 0 |
| no-prey | marginal gulper | 0 | 0 | 0 | 4598 | 78 | 0 |
| no-prey | clear gulper | 0 | 0 | 0 | 0 | 0 | 0 |
| slip-3 | sipper | 20762 | 0 | 0 | 1512718 | 1666 | 20762 |
| slip-3 | marginal gulper | 0 | 0 | 0 | 0 | 0 | 0 |
| slip-3 | clear gulper | 0 | 0 | 0 | 0 | 0 | 0 |
| clone | sipper | 16352 | 0 | 0 | 991445 | 49324 | 16352 |
| clone | marginal gulper | 0 | 0 | 0 | 0 | 0 | 0 |
| clone | clear gulper | 0 | 0 | 0 | 0 | 0 | 0 |

Summed over the 12 tanks of each arm. The last two columns are deaths of bodies of that type.

## Where they are, sand to surface

Bodies at day 200 in seven layers of the water, lowest first, summed over the 12 tanks of each arm; and where swallows happened over days 150 to 200. Recorded after the first look through the glass, before the panel.

| Arm | Sippers | Marginal gulpers | Clear gulpers | Swallows |
|---|---|---|---|---|
| gape | 3 20 75 104 84 79 244 | 0 0 0 2 3 2 19 | 0 0 0 1 4 7 665 | 124 87 146 291 701 1539 40336 |
| no-slip | 0 0 3 16 9 8 145 | 0 6 38 76 82 58 744 | 0 0 1 15 11 7 129 | 593 166 205 266 385 845 18302 |
| no-prey | 0 15 24 129 146 147 2701 | 0 0 0 0 1 1 3 | 0 0 0 0 0 0 0 | 0 0 0 0 0 0 0 |
| slip-3 | 0 6 42 107 102 73 1018 | 0 0 0 0 0 0 0 | 0 0 0 0 0 0 0 | 593 166 205 266 385 845 18302 |
| clone | 30 77 101 116 83 102 3459 | 0 0 0 0 0 0 0 | 0 0 0 0 0 0 0 | 5 0 1 6 16 36 16288 |

## The rarity test

Eligible: gape 12 of 12, slip-3 0 of 12. All but 8 of one type die where they are; the sham kills at random until at least as much oil is released. Each cell: the line at day 60 (from 8), its growth against the same type's growth in the sham, and the other type's count. **Bold** recovers.

| Arm | Seed | Sipper rare, three replicates | Gulper rare, three replicates | Passes |
|---|---|---|---|---|
| gape | 301 | **33 (×4.13 against ×1.49; other 65)** · **50 (×6.25 against ×1.13; other 60)** · **52 (×6.50 against ×0.98; other 69)** | **69 (×8.63 against ×1.94; other 46)** · **78 (×9.75 against ×2.29; other 50)** · 72 (×9.00 against ×2.34; other 6) | yes |
| gape | 302 | **74 (×9.25 against ×1.48; other 42)** · **53 (×6.63 against ×1.26; other 47)** · **59 (×7.38 against ×1.74; other 41)** | **37 (×4.63 against ×1.56; other 73; 2 more of that type alive outside the line)** · **48 (×6.00 against ×1.00; other 39)** · **57 (×7.13 against ×1.17; other 67)** | yes |
| gape | 303 | **48 (×6.00 against ×1.39; other 50)** · **47 (×5.88 against ×1.48; other 49)** · **42 (×5.25 against ×1.40; other 53)** | **48 (×6.00 against ×2.77; other 47; 2 more of that type alive outside the line)** · **61 (×7.63 against ×2.29; other 29)** · **55 (×6.88 against ×1.91; other 52)** | yes |
| gape | 304 | **39 (×4.88 against ×0.95; other 47)** · **53 (×6.63 against ×1.16; other 48)** · **45 (×5.63 against ×0.77; other 53)** | **42 (×5.25 against ×1.13; other 44; 4 more of that type alive outside the line)** · **49 (×6.13 against ×1.50; other 47; 2 more of that type alive outside the line)** · **50 (×6.25 against ×1.90; other 34)** | yes |
| gape | 305 | **42 (×5.25 against ×0.66; other 45)** · **41 (×5.13 against ×1.23; other 51)** · **40 (×5.00 against ×0.77; other 49)** | **39 (×4.88 against ×1.88; other 58; 1 more of that type alive outside the line)** · **47 (×5.88 against ×1.86; other 41; 2 more of that type alive outside the line)** · **39 (×4.88 against ×1.67; other 29)** | yes |
| gape | 306 | **57 (×7.13 against ×1.18; other 47)** · **53 (×6.63 against ×2.17; other 62)** · **48 (×6.00 against ×1.13; other 61)** | **64 (×8.00 against ×1.84; other 67)** · **47 (×5.88 against ×1.63; other 47)** · **47 (×5.88 against ×1.57; other 42; 1 more of that type alive outside the line)** | yes |
| gape | 307 | **54 (×6.75 against ×0.74; other 39)** · **42 (×5.25 against ×0.80; other 66)** · **34 (×4.25 against ×1.63; other 53)** | **48 (×6.00 against ×2.44; other 45; 1 more of that type alive outside the line)** · **47 (×5.88 against ×2.40; other 20)** · **46 (×5.75 against ×1.77; other 49)** | yes |
| gape | 308 | **67 (×8.38 against ×0.78; other 60)** · **23 (×2.88 against ×0.51; other 68)** · 0 (×0.00 against ×1.24; other 48; 45 more of that type alive outside the line) | **50 (×6.25 against ×1.55; other 54; 1 more of that type alive outside the line)** · **54 (×6.75 against ×1.96; other 46)** · **55 (×6.88 against ×2.08; other 52; 1 more of that type alive outside the line)** | yes |
| gape | 309 | **65 (×8.13 against ×1.03; other 49)** · **51 (×6.38 against ×0.46; other 62)** · **34 (×4.25 against ×0.92; other 55)** | **59 (×7.38 against ×1.67; other 40; 1 more of that type alive outside the line)** · **48 (×6.00 against ×1.33; other 42)** · **34 (×4.25 against ×1.69; other 54)** | yes |
| gape | 310 | **44 (×5.50 against ×1.77; other 45)** · **57 (×7.13 against ×1.34; other 43)** · **55 (×6.88 against ×1.06; other 40)** | **34 (×4.25 against ×2.95; other 52)** · **37 (×4.63 against ×1.43; other 59)** · **42 (×5.25 against ×1.48; other 63)** | yes |
| gape | 311 | **46 (×5.75 against ×1.76; other 49)** · **18 (×2.25 against ×0.09; other 52)** · **23 (×2.88 against ×2.08; other 58)** | **58 (×7.25 against ×0.00; other 20)** · **62 (×7.75 against ×3.50; other 10)** · **54 (×6.75 against ×4.29; other 20)** | yes |
| gape | 312 | **59 (×7.38 against ×1.36; other 34)** · **57 (×7.13 against ×0.76; other 52)** · **56 (×7.00 against ×0.19; other 44)** | **55 (×6.88 against ×2.09; other 41)** · **56 (×7.00 against ×2.57; other 22; 2 more of that type alive outside the line)** · **50 (×6.25 against ×1.92; other 46; 1 more of that type alive outside the line)** | yes |

By direction, gape: sipper recovers in 12 of 12 tanks, gulper in 12. slip-3: sipper 0 of 0, gulper 0; both directions in 0.

## The fair test on Lime

Frozen Lime, lime-1, seeds 321 to 332. Eligible (at least 40 of each type at day 200): 12 of 12.

| Seed | Boneless, bony at the fork day | Bony rare, bone left in place | Bony rare, bone moved to the sand | Boneless rare, in place |
|---|---|---|---|---|
| 321 | 64, 50 | **43 (×5.38 against ×1.33; other 73; 8 more of that type alive outside the line)** · **41 (×5.13 against ×1.57; other 72; 6 more of that type alive outside the line)** · **42 (×5.25 against ×1.65; other 62; 7 more of that type alive outside the line)** | **39 (×4.88 against ×1.33; other 76; 8 more of that type alive outside the line)** · **34 (×4.25 against ×1.57; other 175; 9 more of that type alive outside the line)** · **41 (×5.13 against ×1.65; other 73; 1 more of that type alive outside the line)** | **57 (×7.13 against ×2.31; other 43)** · **63 (×7.88 against ×1.60; other 46)** · **72 (×9.00 against ×2.16; other 45)** |
| 322 | 66, 54 | **52 (×6.50 against ×1.53; other 78; 1 more of that type alive outside the line)** · **48 (×6.00 against ×1.50; other 79; 2 more of that type alive outside the line)** · **48 (×6.00 against ×1.53; other 88; 2 more of that type alive outside the line)** | **51 (×6.38 against ×1.53; other 67; 13 more of that type alive outside the line)** · **42 (×5.25 against ×1.50; other 98; 10 more of that type alive outside the line)** · **43 (×5.38 against ×1.53; other 74; 11 more of that type alive outside the line)** | **78 (×9.75 against ×1.88; other 51)** · **58 (×7.25 against ×1.76; other 56)** · **53 (×6.63 against ×1.30; other 58)** |
| 323 | 97, 48 | **42 (×5.25 against ×1.65; other 101; 6 more of that type alive outside the line)** · **43 (×5.38 against ×1.42; other 94; 4 more of that type alive outside the line)** · **42 (×5.25 against ×1.31; other 80; 12 more of that type alive outside the line)** | 7 (×0.88 against ×1.65; other 10; 35 more of that type alive outside the line) · 5 (×0.63 against ×1.42; other 30; 51 more of that type alive outside the line) · **29 (×3.63 against ×1.31; other 85; 29 more of that type alive outside the line)** | **97 (×12.13 against ×2.00; other 45)** · **104 (×13.00 against ×2.37; other 47)** · **105 (×13.13 against ×1.83; other 46)** |
| 324 | 62, 58 | **51 (×6.38 against ×1.42; other 71; 2 more of that type alive outside the line)** · **44 (×5.50 against ×1.61; other 75; 4 more of that type alive outside the line)** · **42 (×5.25 against ×1.68; other 70; 4 more of that type alive outside the line)** | **42 (×5.25 against ×1.42; other 85; 10 more of that type alive outside the line)** · **36 (×4.50 against ×1.61; other 60; 10 more of that type alive outside the line)** · **42 (×5.25 against ×1.68; other 82; 19 more of that type alive outside the line)** | **75 (×9.38 against ×2.46; other 43)** · **63 (×7.88 against ×1.72; other 54)** · **70 (×8.75 against ×2.05; other 51)** |
| 325 | 69, 55 | **43 (×5.38 against ×1.55; other 81; 8 more of that type alive outside the line)** · **46 (×5.75 against ×1.73; other 59; 3 more of that type alive outside the line)** · **45 (×5.63 against ×1.50; other 75; 7 more of that type alive outside the line)** | **38 (×4.75 against ×1.55; other 76; 8 more of that type alive outside the line)** · **47 (×5.88 against ×1.73; other 68; 16 more of that type alive outside the line)** · **38 (×4.75 against ×1.50; other 71; 23 more of that type alive outside the line)** | **72 (×9.00 against ×2.73; other 49)** · **88 (×11.00 against ×1.59; other 51)** · **59 (×7.38 against ×1.92; other 59)** |
| 326 | 67, 69 | **51 (×6.38 against ×1.23; other 75; 5 more of that type alive outside the line)** · **54 (×6.75 against ×1.62; other 75; 1 more of that type alive outside the line)** · **49 (×6.13 against ×1.65; other 76; 3 more of that type alive outside the line)** | **59 (×7.38 against ×1.23; other 72; 4 more of that type alive outside the line)** · **45 (×5.63 against ×1.62; other 66; 31 more of that type alive outside the line)** · **50 (×6.25 against ×1.65; other 65; 7 more of that type alive outside the line)** | **70 (×8.75 against ×1.65; other 57)** · **79 (×9.88 against ×1.88; other 56)** · **93 (×11.63 against ×1.73; other 54)** |
| 327 | 76, 58 | **48 (×6.00 against ×1.55; other 78; 12 more of that type alive outside the line)** · **49 (×6.13 against ×1.61; other 79; 4 more of that type alive outside the line)** · **51 (×6.38 against ×1.52; other 106; 6 more of that type alive outside the line)** | **41 (×5.13 against ×1.55; other 75; 14 more of that type alive outside the line)** · **45 (×5.63 against ×1.61; other 86; 8 more of that type alive outside the line)** · **55 (×6.88 against ×1.52; other 66; 25 more of that type alive outside the line)** | **77 (×9.63 against ×1.69; other 57)** · **102 (×12.75 against ×1.86; other 52)** · **80 (×10.00 against ×2.47; other 58)** |
| 328 | 90, 50 | **44 (×5.50 against ×1.71; other 100; 4 more of that type alive outside the line)** · **49 (×6.13 against ×1.29; other 84; 7 more of that type alive outside the line)** · **45 (×5.63 against ×1.15; other 78; 17 more of that type alive outside the line)** | **42 (×5.25 against ×1.71; other 84; 20 more of that type alive outside the line)** · **42 (×5.25 against ×1.29; other 96; 4 more of that type alive outside the line)** · **18 (×2.25 against ×1.15; other 89; 41 more of that type alive outside the line)** | **96 (×12.00 against ×2.57; other 48)** · **89 (×11.13 against ×2.55; other 52)** · **86 (×10.75 against ×2.18; other 56)** |
| 329 | 67, 54 | **47 (×5.88 against ×1.82; other 60; 5 more of that type alive outside the line)** · **44 (×5.50 against ×1.69; other 84; 2 more of that type alive outside the line)** · **50 (×6.25 against ×1.59; other 68; 2 more of that type alive outside the line)** | **48 (×6.00 against ×1.82; other 66; 10 more of that type alive outside the line)** · **47 (×5.88 against ×1.69; other 73; 4 more of that type alive outside the line)** · **46 (×5.75 against ×1.59; other 67; 17 more of that type alive outside the line)** | **68 (×8.50 against ×2.02; other 63)** · **72 (×9.00 against ×1.81; other 53)** · **89 (×11.13 against ×2.36; other 54)** |
| 330 | 85, 51 | **40 (×5.00 against ×1.26; other 80; 4 more of that type alive outside the line)** · **49 (×6.13 against ×1.03; other 91; 3 more of that type alive outside the line)** · **49 (×6.13 against ×1.16; other 79; 4 more of that type alive outside the line)** | **40 (×5.00 against ×1.26; other 75; 1 more of that type alive outside the line)** · **39 (×4.88 against ×1.03; other 52)** · **39 (×4.88 against ×1.16; other 69; 25 more of that type alive outside the line)** | **82 (×10.25 against ×2.08; other 43)** · **65 (×8.13 against ×2.00; other 40)** · **85 (×10.63 against ×1.67; other 47)** |
| 331 | 86, 45 | **41 (×5.13 against ×1.70; other 77; 4 more of that type alive outside the line)** · **41 (×5.13 against ×1.42; other 63; 7 more of that type alive outside the line)** · **41 (×5.13 against ×1.36; other 69; 26 more of that type alive outside the line)** | **40 (×5.00 against ×1.70; other 71; 3 more of that type alive outside the line)** · **43 (×5.38 against ×1.42; other 70; 10 more of that type alive outside the line)** · **45 (×5.63 against ×1.36; other 70; 9 more of that type alive outside the line)** | **71 (×8.88 against ×1.95; other 44)** · **57 (×7.13 against ×1.12; other 46)** · **76 (×9.50 against ×1.59; other 42)** |
| 332 | 74, 50 | **53 (×6.63 against ×1.48; other 80; 4 more of that type alive outside the line)** · **42 (×5.25 against ×1.64; other 74; 4 more of that type alive outside the line)** · **44 (×5.50 against ×1.50; other 77; 15 more of that type alive outside the line)** | **52 (×6.50 against ×1.48; other 67; 4 more of that type alive outside the line)** · **42 (×5.25 against ×1.64; other 89; 5 more of that type alive outside the line)** · **45 (×5.63 against ×1.50; other 61; 18 more of that type alive outside the line)** | **81 (×10.13 against ×2.03; other 52)** · **89 (×11.13 against ×2.18; other 54)** · **78 (×9.75 against ×2.35; other 55)** |

Bony type recovers in 12 of 12 tanks with bone in place and 11 of 12 with bone on the sand. Boneless type recovers in 12 of 12. **Reading by the written rule:** Unclear: neither written reading applies.

## Traits by type

The median over tanks of each tank's median, at days 150 and 200, to show what each type is and whether it is still moving. Mouth share is in sixteenths of the body's width.

| Arm | Sippers: adult size, day 150 → 200 | Sippers: mouth share | Gulpers: adult size | Gulpers: mouth share |
|---|---|---|---|---|
| gape | 22.0 → 24.0 | 9.5 → 10.0 | 45.0 → 53.0 | 12.0 → 12.0 |
| no-slip | 28.0 → 28.0 | 10.0 → 10.0 | 35.0 → 36.0 | 12.0 → 12.0 |
| no-prey | 16.0 → 16.0 | 12.0 → 11.0 | 22.0 → 22.0 | 12.0 → 12.0 |
| slip-3 | 34.0 → 34.0 | 12.0 → 12.0 | none → none | none → none |
| clone | 16.0 → 16.0 | 11.0 → 11.0 | none → none | none → none |

In slip-3 no clear gulper can exist: the widest feeding gape any genome allows is 58, and clear there means over 60.

## Every seed across arms

Day 200 counts of sippers, marginal and clear gulpers. **Bold** meets both two forms and two humps.

| Seed | gape | no-slip | no-prey | slip-3 | clone | slip-3: widest feeding gape ever alive, and whether a particle could ever slip | slip-3 census, births, deaths and listed genomes equal to no-slip |
|---|---|---|---|---|---|---|---|
| 301 | **55, 3, 69** | 1, 135, 0 | 284, 0, 0 | 136, 0, 0 | 367, 0, 0 | 39, never | yes |
| 302 | **53, 1, 57** | 0, 115, 0 | 280, 1, 0 | 115, 0, 0 | 365, 0, 0 | 42, never | yes |
| 303 | **44, 1, 55** | 0, 82, 17 | 263, 0, 0 | 99, 0, 0 | 309, 0, 0 | 42, never | yes |
| 304 | **51, 2, 62** | 17, 115, 0 | 286, 0, 0 | 132, 0, 0 | 328, 0, 0 | 39, never | yes |
| 305 | **47, 2, 59** | **74, 12, 20** | 238, 0, 0 | 106, 0, 0 | 310, 0, 0 | 43, never | yes |
| 306 | **67, 4, 58** | 6, 91, 11 | 236, 0, 0 | 108, 0, 0 | 316, 0, 0 | 42, never | yes |
| 307 | **51, 2, 52** | 55, 62, 0 | 255, 0, 0 | 117, 0, 0 | 285, 0, 0 | 39, never | yes |
| 308 | **49, 7, 61** | 4, 119, 0 | 262, 0, 0 | 123, 0, 0 | 344, 0, 0 | 39, never | yes |
| 309 | **56, 3, 58** | 23, 71, 8 | 246, 0, 0 | 102, 0, 0 | 339, 0, 0 | 42, never | yes |
| 310 | **60, 0, 36** | 1, 93, 15 | 260, 1, 0 | 109, 0, 0 | 335, 0, 0 | 42, never | yes |
| 311 | **27, 0, 59** | 0, 105, 1 | 253, 3, 0 | 106, 0, 0 | 341, 0, 0 | 42, never | yes |
| 312 | **49, 1, 51** | 0, 4, 91 | 299, 0, 0 | 95, 0, 0 | 329, 0, 0 | 42, never | yes |

In 12 of 12 slip-3 tanks no body that ever lived had a feeding gape over 48, the width a particle slips from at ratio 3, so the lower bound never acted there. Each of those tanks has the same daily census, births, deaths and listed genomes as its no-slip twin, as it must. The widest feeding gape ever alive, by arm (median over tanks): gape 45.0, no-slip 42.0, no-prey 33.0, slip-3 42.0, clone 26.0.

## Criteria

| Criterion | Measured | Met |
|---|---|---|
| Two forms arise and persist | 12 of 12 gape seeds (at least 8) | yes |
| Not mutation alone | 12 of 12 gape seeds stay above 6, the most gulpers in any no-prey tank on those days (at least 8) | yes |
| Each breeds true | 12 of 12 gape seeds (at least 8) | yes |
| Two humps, not one cloud | 12 of 12 gape seeds have at least 10 clear gulpers and fewer marginal than clear at day 200 (at least 8). A count rule: a miss does not show one cloud | yes |
| The lower bound is why | two forms and two humps together: gape 12, no-slip 1 of 12 (at least four fewer) | yes |
| Each recovers when rare | 12 of 12 tested gape tanks pass both directions (at least two thirds) | yes |
| A response no rule states | sipper median adult size against the no-prey median of 16.0: larger in 12, smaller in 0 of 12 gape seeds (at least 10 on one side) | yes |
| A check on me | two forms in 0 of 12 clone seeds (none) | yes |

This criterion cannot tell being hunted from hunting: size helps any body that swallows bodies, and sippers swallow sippers. For the record, with no reading attached, sippers at day 200 (median over tanks of the tank median; adult size, mouth share, feeding gape): gape 24.0, 10.0, 28.0; no-slip 28.0, 10.0, 31.0; no-prey 16.0, 11.0, 28.0; slip-3 34.0, 12.0, 37.0; clone 16.0, 11.0, 26.0.

Failure conditions: At least 10 gulpers at day 200 in fewer than 4 gape seeds (12): no. Mutual recovery in fewer than a third of tested gape tanks, or none eligible (12 of 12): no. Every body dead in more than 3 gape seeds (0): no.

**Reading by the written rules:** Every criterion is met: from identical founders the tanks come to hold two inherited forms that persist, stand above what mutation alone keeps, breed true, pass the two-humps count, each recover when made rare, and do so in at least four more seeds than without the lower bound.

**The wildcard's premise, a separate written rule:** gape meets two forms, two humps and recovery and no-slip does not (3 and 2 of 12). By the plan's sentence the premise is wrong for a trait with a window.

For the record: slip-3 two forms 0, two humps 0 of 12; no-slip two forms 3, two humps 2; no-prey two forms 0. The three criteria of the prediction (two forms, not mutation alone, two humps) hold together in 12 of 12 gape seeds.
