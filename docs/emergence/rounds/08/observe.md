# Round 8: what was looked at first

Round 7's panel was not built to say how Bask loses its eaters, but its hundred-day censuses were kept. [observe.mjs](observe.mjs) tables them for the eight `half` tanks (Bask as round 6 left it, seeds 701 to 708) and their copies with mutation off from day 150.

What the table shows, and no more:

- On day 100 every tank has 109 to 177 bodies with an inherited mouth of 11 or 12 sixteenths, and 38 to 52 grown wide eaters.
- With mutation on, the bodies with mouths of 11 or 12 are gone by day 300 in two tanks, by day 400 in four, and by day 800 in seven (four bodies are left in the eighth). The median adult size rises in every tank, from 24 to 32 on day 100 to 36 to 46 on day 800.
- Between days 100 and 200 the two move together in every tank: mouths of 11 or 12 fall, mouths of 9 or 10 rise, and the median adult size rises by 0 to 6 units.
- With mutation off from day 150, six copies of eight hold both kinds of mouth and their wide eaters to day 550 with adult sizes unchanged. Two copies (703 and 706) lose the wide mouths by day 300 with nothing able to change.

Earlier evidence on the same question:

- Round 6 traced ancestry from day 300. In six `bask` tanks of eight no body alive on day 800 descended from the wide band of day 300. In one (604) 170 of 191 bodies alive at the end descended from it and none had a wide mouth. In one (605) the wide line shrank and lasted. Day 300 was late: in four of the six the band was already empty.
- Round 6's `free` arm, where a mouth costs no light, kept ten wide eaters to the end in 6 of 8 while adult sizes rose to 42 to 56. Every body there is an eater.

What cannot be read from any of this: whether the wide-mouthed line dies out, or its descendants narrow their mouths and live on light; and whether the rest of the tank changes in a way that costs the eaters their food.


### `half`

Each cell: median adult size · bodies with an inherited mouth of 11 or 12 sixteenths · bodies with 9 or 10 · wide eaters (grown, by diet).

| Seed | Day 100 | Day 200 | Day 300 | Day 400 | Day 500 | Day 600 | Day 700 | Day 800 |
|---|---|---|---|---|---|---|---|---|
| 701 | 30 · 138 · 12 · 43 | 30 · 84 · 108 · 15 | 34 · 0 · 27 · 0 | 36 · 0 · 1 · 0 | 36 · 0 · 0 · 0 | 40 · 0 · 0 · 0 | 42 · 0 · 0 · 0 | 44 · 0 · 0 · 0 |
| 702 | 32 · 146 · 1 · 38 | 38 · 91 · 77 · 21 | 38 · 39 · 67 · 21 | 36 · 0 · 14 · 0 | 36 · 0 · 1 · 0 | 36 · 0 · 5 · 0 | 36 · 0 · 2 · 0 | 38 · 0 · 2 · 0 |
| 703 | 32 · 128 · 26 · 44 | 36 · 41 · 125 · 4 | 38 · 0 · 93 · 0 | 36 · 0 · 4 · 0 | 36 · 0 · 3 · 0 | 36 · 0 · 0 · 0 | 38 · 0 · 0 · 0 | 38 · 0 · 0 · 0 |
| 704 | 24 · 137 · 38 · 52 | 28 · 68 · 65 · 27 | 34 · 12 · 2 · 7 | 40 · 0 · 0 · 0 | 42 · 0 · 0 · 0 | 44 · 0 · 3 · 0 | 46 · 0 · 1 · 0 | 46 · 0 · 0 · 0 |
| 705 | 24 · 109 · 4 · 49 | 28 · 66 · 11 · 24 | 30 · 55 · 0 · 28 | 34 · 33 · 1 · 12 | 36 · 21 · 9 · 6 | 38 · 21 · 1 · 5 | 40 · 2 · 96 · 0 | 40 · 0 · 15 · 0 |
| 706 | 28 · 112 · 14 · 38 | 34 · 90 · 63 · 35 | 36 · 59 · 8 · 30 | 40 · 49 · 1 · 25 | 40 · 14 · 0 · 8 | 42 · 20 · 0 · 10 | 42 · 0 · 0 · 0 | 44 · 0 · 0 · 0 |
| 707 | 30 · 135 · 9 · 41 | 32 · 53 · 113 · 21 | 32 · 35 · 33 · 17 | 34 · 19 · 1 · 8 | 36 · 39 · 0 · 15 | 40 · 32 · 0 · 9 | 42 · 18 · 2 · 1 | 44 · 4 · 34 · 0 |
| 708 | 24 · 177 · 10 · 46 | 28 · 98 · 111 · 26 | 32 · 55 · 100 · 28 | 32 · 45 · 12 · 25 | 34 · 14 · 1 · 7 | 34 · 1 · 27 · 0 | 36 · 1 · 19 · 0 | 36 · 0 · 0 · 0 |

### `half-frozen`

Each cell: median adult size · bodies with an inherited mouth of 11 or 12 sixteenths · bodies with 9 or 10 · wide eaters (grown, by diet).

| Seed | Day 200 | Day 300 | Day 400 | Day 500 | Day 550 |
|---|---|---|---|---|---|
| 701 | 30 · 74 · 122 · 27 | 30 · 56 · 115 · 25 | 30 · 49 · 139 · 27 | 30 · 42 · 130 · 21 | 30 · 41 · 141 · 23 |
| 702 | 36 · 97 · 68 · 30 | 38 · 84 · 74 · 27 | 38 · 93 · 69 · 29 | 38 · 84 · 70 · 22 | 34 · 78 · 91 · 21 |
| 703 | 36 · 57 · 111 · 18 | 36 · 0 · 146 · 0 | 38 · 0 · 150 · 0 | 38 · 0 · 148 · 0 | 38 · 0 · 159 · 0 |
| 704 | 28 · 59 · 12 · 26 | 28 · 45 · 0 · 22 | 28 · 63 · 0 · 23 | 28 · 60 · 0 · 27 | 28 · 60 · 0 · 24 |
| 705 | 32 · 129 · 0 · 50 | 28 · 49 · 0 · 25 | 28 · 55 · 0 · 30 | 28 · 50 · 0 · 32 | 28 · 46 · 0 · 23 |
| 706 | 32 · 57 · 109 · 24 | 32 · 0 · 126 · 0 | 32 · 0 · 143 · 0 | 32 · 0 · 131 · 0 | 32 · 0 · 161 · 0 |
| 707 | 32 · 86 · 88 · 21 | 32 · 60 · 93 · 25 | 32 · 60 · 119 · 25 | 32 · 31 · 127 · 14 | 32 · 43 · 135 · 18 |
| 708 | 28 · 165 · 43 · 45 | 28 · 113 · 76 · 42 | 28 · 115 · 85 · 50 | 26 · 87 · 102 · 47 | 28 · 107 · 96 · 50 |
