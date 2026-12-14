# Round 6 · Bask: the panel's tables

Made by `analyze.ts` from `dev.jsonl`, **a development run on seeds 1 and 2, not the panel**, with the runner and tables as they stood at commit a7d6175e, before the code review. Later versions of `analyze.ts` store the film count differently and cannot read `dev.jsonl`. Source: 2c23d74d560211e8831bcc414f640343ba1cabe5. Tanks: bask 2, frozen 2, free 2, bask6 2.

Bands are by the grown gape a body inherited: under 16 it can swallow nothing, 16 to 32 it takes a unit particle, over 32 it takes only bodies. A body's way of living is read from what it has kept in its own life, once that is 8 units: an **eater** has at least a fifth of it from other bodies, a **light-catcher** more than four fifths from light. **Wide eaters** are eaters in the over-32 band. **Narrow light-catchers** are light-catchers in the other two bands. "Ten of each" means ten wide eaters and ten narrow light-catchers.

## `bask`

| Seed | Alive at the end | Day 300: wide eaters, narrow light-catchers (eaters and light-catchers of any band) | First and last day with ten wide eaters | Last hundred days: fewest wide eaters, fewest narrow light-catchers | Ten of each on every one of them | Over-32 band's oil from bodies, last hundred days | All oil: light, scraps, bodies | Bodies in each band at the end | Median adult size in each band |
|---|---|---|---|---|---|---|---|---|---|
| 1 | yes | 25, 62 (25, 76) | 23, 677 | 0, 49 | no | 1% | 92%, 8%, 0% | 0, 102, 0 | 0, 66, 0 |
| 2 | yes | 23, 102 (23, 111) | 18, 700 | 0, 151 | no | 18% | 96%, 4%, 0% | 182, 25, 0 | 36, 42, 0 |

| Seed | Mouths at the end, in sixteenths (1 to 12) | Days from 101 on with fewer than nine in ten bodies in the top tenth of the water | Lowest height that nine in ten bodies sit at or above, over the sampled days (share of the water) | Median of the number for up, last sample | Bodies at the end by the band of their ancestor on day 300: under 16, 16 to 32, over 32 |
|---|---|---|---|---|---|
| 1 | 0 0 0 0 2 33 60 7 0 0 0 0 | 0 of 700 | 0.98 | 0 | 0, 26, 76 |
| 2 | 110 70 2 0 0 0 0 4 21 0 0 0 | 198 of 700 | 0.02 | -4 | 182, 0, 25 |

## `frozen`

| Seed | Alive at the end | Day 301: wide eaters, narrow light-catchers (eaters and light-catchers of any band) | First and last day with ten wide eaters | Last hundred days: fewest wide eaters, fewest narrow light-catchers | Ten of each on every one of them | Over-32 band's oil from bodies, last hundred days | All oil: light, scraps, bodies | Bodies in each band at the end | Median adult size in each band |
|---|---|---|---|---|---|---|---|---|---|
| 1 | yes | 25, 59 (25, 72) | 301, 483 | 0, 120 | no | none | 92%, 8%, 0% | 0, 151, 0 | 0, 38, 0 |
| 2 | yes | 25, 94 (25, 105) | 301, 800 | 14, 94 | yes | 30% | 85%, 6%, 9% | 122, 0, 37 | 32, 0, 36 |

| Seed | Mouths at the end, in sixteenths (1 to 12) | Days from 101 on with fewer than nine in ten bodies in the top tenth of the water | Lowest height that nine in ten bodies sit at or above, over the sampled days (share of the water) | Median of the number for up, last sample | Bodies at the end by the band of their ancestor on day 300: under 16, 16 to 32, over 32 |
|---|---|---|---|---|---|
| 1 | 0 0 0 0 0 0 0 151 0 0 0 0 | 2 of 500 | 0.98 | 0 | 0, 151, 0 |
| 2 | 0 0 0 122 0 0 0 0 0 0 0 37 | 1 of 500 | 0.97 | -2 | 122, 0, 37 |

## `free`

| Seed | Alive at the end | Day 300: wide eaters, narrow light-catchers (eaters and light-catchers of any band) | First and last day with ten wide eaters | Last hundred days: fewest wide eaters, fewest narrow light-catchers | Ten of each on every one of them | Over-32 band's oil from bodies, last hundred days | All oil: light, scraps, bodies | Bodies in each band at the end | Median adult size in each band |
|---|---|---|---|---|---|---|---|---|---|
| 1 | yes | 30, 0 (30, 70) | 40, 800 | 6, 0 | no | 4% | 92%, 4%, 4% | 0, 1, 154 | 0, 46, 46 |
| 2 | yes | 31, 0 (31, 82) | 25, 800 | 15, 0 | no | 13% | 87%, 0%, 13% | 0, 0, 87 | 0, 0, 56 |

| Seed | Mouths at the end, in sixteenths (1 to 12) | Days from 101 on with fewer than nine in ten bodies in the top tenth of the water | Lowest height that nine in ten bodies sit at or above, over the sampled days (share of the water) | Median of the number for up, last sample |
|---|---|---|---|---|
| 1 | 0 0 0 0 0 0 0 0 1 28 57 69 | 295 of 700 | 0.02 | -3 |
| 2 | 0 0 0 0 0 0 0 0 0 3 7 77 | 0 of 700 | 0.98 | -6 |

## `bask6`

| Seed | Alive at the end | Day 300: wide eaters, narrow light-catchers (eaters and light-catchers of any band) | First and last day with ten wide eaters | Last hundred days: fewest wide eaters, fewest narrow light-catchers | Ten of each on every one of them | Over-32 band's oil from bodies, last hundred days | All oil: light, scraps, bodies | Bodies in each band at the end | Median adult size in each band |
|---|---|---|---|---|---|---|---|---|---|
| 1 | yes | 0, 288 (0, 288) | never | 0, 242 | no | none | 100%, 0%, 0% | 281, 0, 0 | 26, 0, 0 |
| 2 | yes | 0, 236 (0, 236) | never | 0, 220 | no | none | 93%, 7%, 0% | 215, 111, 0 | 22, 24, 0 |

| Seed | Mouths at the end, in sixteenths (1 to 12) | Days from 101 on with fewer than nine in ten bodies in the top tenth of the water | Lowest height that nine in ten bodies sit at or above, over the sampled days (share of the water) | Median of the number for up, last sample |
|---|---|---|---|---|
| 1 | 259 20 2 0 0 0 0 0 0 0 0 0 | 400 of 400 | 0.02 | -6 |
| 2 | 11 52 53 62 36 3 3 54 49 3 0 0 | 373 of 400 | 0.02 | -4 |

## The plan's counts

| Line of the plan | Count |
|---|---|
| 1. `bask` tanks with bodies alive at the end | 2 of 2 |
| 2. `bask` tanks with ten of each on day 300 | 2 of 2 |
| 2. `free` tanks with ten of each on day 300 | 0 of 2 |
| 3. `bask` tanks with ten of each on every one of the last hundred days | 0 of 2 |
| 3. `free` tanks with ten of each on every one of the last hundred days | 0 of 2 |
| 4. `frozen` tanks with ten of each on every one of the last hundred days | 1 of 2 |
| 5. `bask6` tanks that ever had ten wide eaters | 0 of 2 |
| Wide line by the last day of `bask`: turned | 1 of 2 |
| Wide line by the last day of `bask`: shrank | 1 of 2 |
| Wide line by the last day of `bask`: died out | 0 of 2 |
| Wide line by the last day of `bask`: empty | 0 of 2 |
| 6. `bask` tanks, not empty, where nine in ten bodies sat in the top tenth of the water on every day from 101 | 1 of 2 |
| 6. `frozen` tanks, not empty, where nine in ten bodies sat in the top tenth of the water on every day from 101 | 0 of 2 |
| 6. `free` tanks, not empty, where nine in ten bodies sat in the top tenth of the water on every day from 101 | 1 of 2 |
| 6. `bask6` tanks, not empty, where nine in ten bodies sat in the top tenth of the water on every day from 101 | 0 of 2 |

## Each seed, with mutation on and off from day 300

| Seed | `bask`: ten of each on day 300 | `bask`: on every one of the last hundred days | `frozen`: on every one of the last hundred days | `bask`: fewest wide eaters, last hundred days | `frozen`: the same | Wide line in `bask` |
|---|---|---|---|---|---|---|
| 1 | yes | no | no | 0 | 0 | turned |
| 2 | yes | no | yes | 0 | 14 | shrank |
