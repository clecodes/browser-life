# Round 5 · the fork made after the panel

Made by `checks/fork.ts` from `panel.jsonl` and `fork.jsonl`. [What was asked and how it would be read](../FORK.md), written first. The fork ran from `f2e9d03ccc4634e63d0d528ee2a77154457f55dd`; the panel's arms are as the panel ran them.

The rerun of `scramble` seed 501 from the fork's commit gives the panel's hash, births, deaths and every daily count: the change leaves the panel's arms as they were.

## The reading

Tanks of twelve with at least ten large-mouthed bodies on every day from 301 to 400: `spare` 11 (kept), `shield` 4 (between). Beside them, from the panel: `shadow` 12, `cling` 1.

By the table fixed beforehand: **no reading**.

## The counts

| Arm | Who can be held | Ten large-mouthed on every day, 101 to 200 | 201 to 300 | 301 to 400 | Median large-mouthed bodies at day 100 | 200 | 300 | 400 | Tanks with none at day 400 |
|---|---|---|---|---|---|---|---|---|---|
| `shadow` | nobody (the number does nothing) | 10 | 12 | 12 | 41.5 | 47.5 | 39.5 | 47.5 | 0 |
| `ride` | wide bodies; nothing is taken | 12 | 12 | 12 | 50.0 | 48.5 | 48.5 | 40.0 | 0 |
| `nip` | nobody; wide bodies are bitten once | 6 | 5 | 5 | 30.0 | 27.5 | 30.5 | 25.0 | 0 |
| `cling` | wide bodies of either form | 4 | 2 | 1 | 24.0 | 4.0 | 0.0 | 5.0 | 4 |
| `scramble` | as `cling`; `hold` not handed down | 4 | 1 | 0 | 30.0 | 1.5 | 6.0 | 0.0 | 7 |
| `spare` | small-mouthed bodies only | 11 | 11 | 11 | 47.0 | 50.5 | 58.0 | 66.0 | 0 |
| `shield` | large-mouthed bodies only | 7 | 6 | 4 | 41.5 | 34.5 | 29.0 | 22.5 | 1 |

Counted as ten of EACH form on every day (added afterwards; the reading above is the planned one):

| Arm | Days 101 to 200 | 201 to 300 | 301 to 400 | Fewest small-mouthed bodies in any tank on any day, 301 to 400 |
|---|---|---|---|---|
| `shadow` | 10 | 12 | 12 | 100 |
| `ride` | 12 | 12 | 12 | 144 |
| `nip` | 5 | 4 | 4 | 0 |
| `cling` | 4 | 2 | 1 | 126 |
| `scramble` | 4 | 1 | 0 | 230 |
| `spare` | 11 | 11 | 11 | 41 |
| `shield` | 7 | 6 | 4 | 135 |

Seed by seed, large-mouthed bodies at day 400 and the fewest on any day from 301 to 400 (`spare`, `shield`, and the panel's `cling` and `shadow`).

| Seed | `spare`: day 400 / fewest | `shield` | `cling` | `shadow` |
|---|---|---|---|---|
| 501 | 165 / 99 | 11 / 1 | 0 / 0 | 42 / 28 |
| 502 | 76 / 70 | 47 / 29 | 0 / 0 | 48 / 27 |
| 503 | 70 / 0 | 30 / 1 | 38 / 0 | 47 / 35 |
| 504 | 37 / 24 | 33 / 22 | 9 / 9 | 54 / 29 |
| 505 | 71 / 40 | 39 / 10 | 0 / 0 | 31 / 28 |
| 506 | 101 / 69 | 22 / 9 | 0 / 0 | 47 / 30 |
| 507 | 52 / 30 | 1 / 1 | 5 / 0 | 49 / 16 |
| 508 | 52 / 36 | 20 / 3 | 5 / 0 | 51 / 48 |
| 509 | 105 / 82 | 0 / 0 | 17 / 0 | 36 / 28 |
| 510 | 41 / 25 | 23 / 2 | 10 / 5 | 43 / 27 |
| 511 | 36 / 27 | 13 / 1 | 2 / 0 | 48 / 25 |
| 512 | 62 / 42 | 36 / 23 | 13 / 11 | 56 / 31 |

## What else differed (days 1 to 400; pooled over an arm's twelve tanks unless a median is named)

| Arm | Mean `hold` at day 400 (median tank) | Small-mouthed adult size at day 400 (median) | Bodies at day 400 (median) | Large-mouthed children of small-mouthed parents | Per 1,000 small-mouthed births | Mouthfuls off large-mouthed bodies, per large-mouthed body-day | Off small-mouthed, per small-mouthed body-day | Large-mouthed deaths: starved | Swallowed | Bitten to death |
|---|---|---|---|---|---|---|---|---|---|---|
| `shadow` | 1.50 | 19.3 | 262 | 1714 | 5.7 | 0.00 | 0.00 | 40% | 60% | 0% |
| `ride` | 1.55 | 19.7 | 257 | 2429 | 8.0 | 0.00 | 0.00 | 42% | 58% | 0% |
| `nip` | 1.99 | 17.9 | 294 | 1127 | 3.3 | 0.49 | 0.34 | 47% | 52% | 1% |
| `cling` | 3.07 | 17.6 | 342 | 780 | 1.8 | 0.41 | 0.28 | 38% | 60% | 2% |
| `scramble` | 4.06 | 12.5 | 473 | 714 | 1.7 | 0.95 | 0.32 | 36% | 58% | 6% |
| `spare` | 2.89 | 19.3 | 245 | 1365 | 4.6 | 0.00 | 0.39 | 38% | 62% | 0% |
| `shield` | 2.16 | 18.8 | 311 | 1614 | 5.4 | 0.38 | 0.00 | 37% | 61% | 2% |

