# Loom · what did the network learn to keep?

[Play and inspect](README.md) · [Decision log](PLAN.md)

**Products built contacts which helped make more products, sometimes across the whole world.** The contacts also changed the range of future interactions. Two tests caution against calling that a new individual. Restoring the original partnerships after a cut was rare. In the long runs the typical contact remained short even when the historical chain behind it grew deep.

## The first comparison

The [five-arm survey](runs.jsonl) uses seeds 11, 23, 37, 41, 53 and 67. The table pools counts in the 1,024 ticks ending at 16,384. Marked is the mean number of marked tiles at the snapshot. A wired product used at least one wired input. A distant product used one at least eight steps away.

| Rule | Marked | Products | Reuses | Wired products | Distant products |
|---|---:|---:|---:|---:|---:|
| Direct wiring | 7,622 | 75,145 | 8,991 | 58,544 | 5,673 |
| Borrow and turn the direct graph | 5,728 | 71,621 | 11,904 | 55,442 | 4,972 |
| Local Cascade | 6,317 | 36,486 | 2,439 | 0 | 0 |
| No renewal | 7,513 | 98,430 | 13,376 | 75,756 | 9,651 |
| No mutations | 8,144 | 70,396 | 1,441 | 57,487 | 4,745 |

All six direct worlds made more products than their local twins. Without mutation, seed 11 reached zero wires and zero products despite 355,505 writes in the window. Five seeds still made products. Letting used wires earn more time reduced total products compared with letting connections expire on five seeds. There is no universal benefit to extending the life of an arrangement.

Both direct and turned selected a wired input at 49,100,327 site-ticks. They retained at least one after blank fallback on 43,661,213 and 37,403,145 respectively. They made 1.19 and 1.13 wired products per thousand scheduled opportunities. The turned world borrows the live schedule. Its own success cannot change its contacts. Independent trajectories change marking, donor load, and the availability of light. This test alone cannot isolate preferred partner identity.

In the direct runs, replacing both inputs by their default local choices at the same instant would have failed to give the same result for 54,128 of 58,544 wired products. A different local product could still have formed. For 38,783 products the wired input supplied the light required to admit the write. These subsets can overlap. All reported wire reads refer to the previous state.

## What came back after a cut?

At tick 8,192 a cut cleared the sockets owned by readers within 12 steps of the centre in Euclidean distance. We left the marks and age timers intact. Among 2,784 previously productive directed connections with an unoccupied rotated alternative, the following were present at each snapshot and had helped make a product since the cut. Each install resets the payment timestamp. The same owner and endpoint can recur in either socket.

| Tick | Restored partners | Rotated alternatives | Same partners without cutting |
|---|---:|---:|---:|
| 12,288 | 87 | 80 | 502 |
| 16,384 | 74 | 67 | 100 |

At 16,384 only 12 of the 100 uncut matches were still the original wire instances. The rest were replacements. At tick 16,384 one of the 49 cut connections spanning at least eight steps was present and had been used productively since the cut. An earlier snapshot caught a different such connection on another seed. These snapshots cannot count every intervening return. A rotated endpoint is a rough spatial comparison. Local abundance and contact opportunities can differ. There is little evidence that the arrangement reliably repairs its working relations.

## Why try growing sideways?

We applied the [partner test](partners.jsonl) before each of the 1,024 updates ending at tick 16,384 on all six direct-wiring seeds. Each counterfactual lasts one tick. The next test again starts from the unaltered direct trajectory. At each charged, lit, unmutated opportunity with wired input and two marks, turn the retained remote inputs 90° around the reader. Keep the local inputs, computational order and all earlier history unchanged. Only compare if the replacement inputs are marked and have the same active or quiet status as the originals. Nothing from this calculation feeds back.

Of 2,842,976 eligible opportunities, 670,355 matched. Both choices made a qualifying product on 3,551 occasions. The actual partners alone succeeded 12,931 times and the turned alternatives alone 28,323 times. All six seeds favoured the alternative on this conditional test. It selects states where both options were available. It cannot predict which option would keep a network running. Repetition itself may depress this particular measure, which rewards changed outputs.

## New rule, six further seeds

In the [sideways experiment](lateral.jsonl) each new wire turns a quarter turn clockwise or anticlockwise at construction. All maintenance, eligibility and subsequent use are autonomous. This tests whether the change can persist across generations of construction. All three arms saw identical starts and mutation settings. The first study motivated this exploratory follow-up.

The cells below show **direct / no renewal / sideways**. Reach is the maximum span used in a qualifying product during the last 1,024 ticks ending at 32,768. Reuses count products with a product as a current input. A new working bridge counts once on its first subsequent productive use. It may have been built before this window.

| Seed | Reach | Reuses | New working bridges |
|---:|---:|---:|---:|
| 73 | 22 / 29 / 47 | 1,696 / 1,717 / 3,843 | 348 / 568 / 599 |
| 79 | 27 / 32 / 47 | 1,795 / 2,993 / 6,317 | 342 / 466 / 518 |
| 83 | 32 / 35 / 42 | 1,748 / 2,433 / 2,837 | 416 / 663 / 391 |
| 89 | 34 / 34 / 44 | 2,400 / 2,622 / 685 | 388 / 543 / 77 |
| 97 | 27 / 45 / 48 | 1,694 / 1,954 / 3,378 | 366 / 678 / 380 |
| 101 | 27 / 30 / 48 | 2,081 / 3,082 / 4,026 | 357 / 553 / 427 |

The sideways arm reached farther than both alternatives on all six seeds. It made 21,086 reuses compared with 11,414 direct and 14,801 without renewal. However, it made 82,834 products overall, below 89,689 direct and 112,890 without renewal. Seed 89 had only 4,255 marked tiles and 685 reuses in the sideways arm. The fraction of surviving, previously productive wires spanning at least eight steps was 18.2% sideways, 10.7% direct and 12.5% without renewal. That broader distribution helps explain why the peak changed.

## What happens if we leave it running?

We took [direct](long.jsonl) and [sideways](long-lateral.jsonl) versions of development seed 1 to tick 600,000. Both had already reached the maximum possible span of 48 at least once. The final snapshot is a useful check on the limits of that statistic.

| Measure | Direct | Sideways |
|---|---:|---:|
| Marked tiles | 7,793 | 5,349 |
| Live wires | 14,991 | 14,740 |
| Working bridges | 1,766 | 1,795 |
| Median / 90th / 99th percentile working span | 3 / 8 / 15 | 3 / 10 / 19 |
| Median / 90th / 99th percentile working depth | 5 / 24 / 56 | 5 / 28 / 73 |
| Total products | 8,786,189 | 7,962,213 |
| Total reuses | 1,191,260 | 1,981,132 |

Working quantiles include only surviving wires which contributed to at least one product. A depth of 73 can be a chain of many small changes. An old ancestor may have disappeared. These runs are compatible with a stationary distribution, and there are still only 16 possible tile functions. The experiment demonstrates repeated construction of the interaction graph. It does not demonstrate sustained growth in organisational complexity.

## Reproduce

From the checkout root, with dependencies installed, these scripts stream one JSON record per line. The corresponding files are linked above. The browser uses the same CPU kernel with optional bounded history.

```sh
deno run --no-lock docs/loom-2026-12-12/survey.ts
deno run --no-lock docs/loom-2026-12-12/partners.ts
deno run --no-lock docs/loom-2026-12-12/lateral.ts
deno run --no-lock docs/loom-2026-12-12/long.ts
deno run --no-lock docs/loom-2026-12-12/long.ts --lateral
pnpm typecheck
pnpm vitest run apps/lab/test/loom.test.ts apps/lab/test/recursive*.test.ts apps/lab/test/resonance.test.ts apps/lab/test/countercurrent.test.ts
pnpm build
```

With the Vite server running, the [browser check](viewer.js) exercises forks, trace, pointer and keyboard controls, widths 320 through 1,440, restore and deterministic replay.

```sh
playwright-cli open http://localhost:5173/loom/
playwright-cli run-code --filename=docs/loom-2026-12-12/viewer.js
playwright-cli close
```
