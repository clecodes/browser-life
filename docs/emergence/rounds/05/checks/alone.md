# Round 5 · the second fork: mutation off from day 400

Made by `checks/alone.ts` from `panel.jsonl` and `alone.jsonl`. [What was asked and how it would be read](../FORK2.md), written first. `shadow`, seeds 501 to 512. The replay's census equals the panel's on every one of days 1 to 400 in all twelve tanks.

## The reading

Tanks of twelve with at least ten large-mouthed bodies on every day from 701 to 800: **11** with mutation off from day 400. With mutation on (the panel): 12.

By the table fixed beforehand: **the large-mouthed form replaces itself. Births below deaths was the arithmetic of arrivals, and "kept up by mutation" is withdrawn**.

## The counts

| | Day 400 | 500 | 600 | 700 | 800 | Tanks with none at day 800 | Ten on every day, 501 to 600 | 601 to 700 | 701 to 800 |
|---|---|---|---|---|---|---|---|---|---|
| Mutation off from day 400: median large-mouthed bodies | 47.5 | 37.5 | 35.5 | 37 | 33 | 0 | 11 | 11 | 11 |
| Mutation on (the panel): median large-mouthed bodies | 47.5 | 44 | 42.5 | 40.5 | 37 | 0 | 12 | 12 | 12 |

Seed by seed, mutation off: large-mouthed bodies at days 400, 500, 600, 700 and 800, the fewest on any day from 701 to 800, and the fewest small-mouthed bodies on any day from 401 to 800.

| Seed | 400 | 500 | 600 | 700 | 800 | Fewest, 701 to 800 | Fewest small-mouthed, 401 to 800 | With mutation on: day 800 |
|---|---|---|---|---|---|---|---|---|
| 501 | 42 | 25 | 12 | 15 | 19 | 9 | 216 | 39 |
| 502 | 48 | 91 | 93 | 87 | 78 | 72 | 99 | 54 |
| 503 | 47 | 40 | 45 | 48 | 59 | 35 | 88 | 25 |
| 504 | 54 | 47 | 49 | 41 | 44 | 34 | 148 | 32 |
| 505 | 31 | 33 | 37 | 31 | 31 | 16 | 189 | 37 |
| 506 | 47 | 46 | 34 | 45 | 35 | 28 | 143 | 34 |
| 507 | 49 | 35 | 25 | 33 | 25 | 21 | 175 | 39 |
| 508 | 51 | 121 | 96 | 84 | 73 | 63 | 40 | 32 |
| 509 | 36 | 28 | 22 | 23 | 28 | 18 | 152 | 45 |
| 510 | 43 | 27 | 23 | 27 | 27 | 12 | 180 | 51 |
| 511 | 48 | 28 | 34 | 29 | 30 | 20 | 207 | 32 |
| 512 | 56 | 41 | 37 | 49 | 51 | 43 | 161 | 37 |

The small-mouthed form kept at least ten on every day after the switch in all twelve tanks.

