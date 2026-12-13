# Relay · Paired site outcomes

48 matched seeds (31001–31048), 9 policies per seed. Every policy matched the intact fork hash and target count at tick 5,760 and every early measure through tick 4,800. All ledger residuals were zero.

There were 1297 eligible sites in 48 worlds. Every world contributes once per policy, including those without a target. Counts in the table are panel totals. Each value in parentheses is the number of worlds with at least one such outcome.

| Policy | Spans | Departures | Assisted departures | Copies | Reuse |
|---|---:|---:|---:|---:|---:|
| intact | 620 (48) | 240 (47) | 117 (45) | 2 (2) | 31 (22) |
| moveLeft | 358 (48) | 150 (47) | 0 (0) | 1 (1) | 10 (8) |
| moveRight | 412 (48) | 169 (46) | 0 (0) | 1 (1) | 19 (16) |
| moveBoth | 257 (48) | 96 (45) | 0 (0) | 1 (1) | 4 (4) |
| muteLeft | 289 (48) | 121 (44) | 0 (0) | 1 (1) | 6 (6) |
| muteRight | 241 (48) | 95 (43) | 0 (0) | 0 (0) | 6 (6) |
| muteBoth | 116 (42) | 54 (32) | 0 (0) | 0 (0) | 2 (2) |
| noHold | 153 (46) | 93 (44) | 46 (30) | 0 (0) | 6 (6) |
| invert | 600 (48) | 244 (47) | 103 (38) | 1 (1) | 38 (26) |

## Sequential tests

The departure screen passed. The copy screen did not pass. Intact deposits yielded a qualifying copy in 2 worlds.

Each effect is the intact count minus the comparison count, in successful sites per world. The same 10,000 paired bootstrap samples resample whole worlds with all policies together. Each screen requires all six lower simultaneous limits above zero. The second also requires copies in at least two intact worlds. Bonferroni limits use the 0.4167th and 99.5833rd percentiles within each screen (sorted ranks 42 and 9,959).

### Departures through tick 7,680

| Comparison | Mean difference | Paired 95% | Simultaneous 95% |
|---|---:|---:|---:|
| moveLeft | 1.8750 | [1.2083, 2.5208] | [0.9792, 2.7292] |
| moveRight | 1.4792 | [0.7083, 2.2292] | [0.4792, 2.4583] |
| moveBoth | 3.0000 | [2.2917, 3.6875] | [2.0625, 3.8958] |
| muteLeft | 2.4792 | [1.8750, 3.1042] | [1.6667, 3.3542] |
| muteRight | 3.0208 | [2.4375, 3.6042] | [2.2500, 3.8125] |
| muteBoth | 3.8750 | [3.2917, 4.4792] | [3.0833, 4.6875] |

### Released copies through tick 9,600

| Comparison | Mean difference | Paired 95% | Simultaneous 95% |
|---|---:|---:|---:|
| moveLeft | 0.0208 | [-0.0417, 0.0833] | [-0.0833, 0.1250] |
| moveRight | 0.0208 | [-0.0417, 0.0833] | [-0.0625, 0.1250] |
| moveBoth | 0.0208 | [-0.0417, 0.1042] | [-0.0625, 0.1250] |
| muteLeft | 0.0208 | [-0.0417, 0.0833] | [-0.0625, 0.1250] |
| muteRight | 0.0417 | [0.0000, 0.1042] | [0.0000, 0.1250] |
| muteBoth | 0.0417 | [0.0000, 0.1042] | [0.0000, 0.1250] |

## Secondary comparisons

Interactions measure intact − left − right + both within a world. A positive lower bound supports superadditivity for the policy contrast. These unadjusted 95% intervals do not establish necessity at an individual site.

| Contrast | Departures per world [95%] | Copies per world [95%] |
|---|---:|---:|
| Move interaction | 0.3542 [-0.4792, 1.1875] | 0.0208 [-0.0625, 0.1042] |
| Mute interaction | 1.6250 [0.8750, 2.3750] | 0.0208 [-0.0417, 0.0833] |
| noHold − intact | -3.0625 [-3.7292, -2.4167] | -0.0417 [-0.1042, 0.0000] |
| invert − intact | 0.0833 [-0.7292, 0.9167] | -0.0208 [-0.1042, 0.0417] |

## Physical census

Means per world. Rails and hard rails are terminal counts. Serial is measured in the second half. Paid, spent and dose are cumulative. Spending includes catalytic draws dissipated at muted contacts. Dose is total solar input.

| Policy | Rails | Hard rails | Paid | Spent | Dose | Serial |
|---|---:|---:|---:|---:|---:|---:|
| intact | 408.500 | 406.667 | 536047.042 | 244467.667 | 1937988.896 | 1.021 |
| moveLeft | 408.333 | 406.208 | 535376.792 | 244402.667 | 1936476.188 | 0.792 |
| moveRight | 409.646 | 407.750 | 536779.438 | 244772.667 | 1938092.438 | 0.729 |
| moveBoth | 413.000 | 411.167 | 537217.208 | 245371.333 | 1939327.271 | 0.833 |
| muteLeft | 409.667 | 407.979 | 534942.938 | 248097.333 | 1936130.396 | 0.896 |
| muteRight | 409.042 | 406.979 | 534359.063 | 248041.333 | 1936891.917 | 1.125 |
| muteBoth | 405.354 | 403.521 | 535596.375 | 250548.000 | 1934072.604 | 0.813 |
| noHold | 433.521 | 431.646 | 547326.271 | 251616.333 | 1985905.438 | 0.896 |
| invert | 400.771 | 399.063 | 537434.188 | 241576.667 | 1928945.875 | 0.896 |
