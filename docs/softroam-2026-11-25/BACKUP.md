# Soft Roam 2D · A spare route after a break

23 December 2026. **If this works completely, you will see** a family grow another route to the same turn, lose the original route in a copying error, and keep using the turn through the next generation.

**The existing route helped after a break. Repeated evolution failed the confirmation.** The owner requested this one prospective test after [the seasonal replay](PATCHES.md). We used all 16 seeds in the [fixed plan](../../experiments/softroam/BACKUP-CONFIRM.md), one offset per seed, and inspected results after all rows finished. These seeds are spent. All matter residuals were exactly zero across 32 histories and the 128 competition and control tanks.

| Fixed test | Wins out of 16 | Median final share | Required 12 |
|---|---:|---:|---|
| 11653 after the older input broke, versus its remaining input removed | 16 | 51.9% | Pass |
| Same comparison at full thrust | 16 | 50.9% | Pass |
| 9937 at acquisition, versus its intact parent 9723 | 10 | 13.4% | Miss |
| Same comparison at full thrust | 10 | 14.7% | Miss |
| Complete sequence in a fresh seasonal world | 0 | — | Miss |
| Complete sequence plus improved memory retention over the original world | 0 | — | Miss |

Three rare swimmers competed with 27 residents for 4,000 steps, mutation off. A win required both a share above 10% and a higher share than the same places tagged among identical residents. Comparing the two early controllers at full thrust after cutting the older right input gives the exact same pair as the second row. It contributes no independent evidence. The stakes differ between rows. Reusing a particular controller in fresh worlds tests what it does. Starting all 30 swimmers with silent feedback tests what evolution can build.

## Where the chain broke

- In 301,577 births under 2,000-step seasons, eight worlds produced 37 cases of an already responsive parent acquiring a second functional route in a daughter. No such continuously qualifying line experienced the required natural loss with the new route still sufficient. This explains the zero for recurrence. It does not mean no backup-like circuits evolved. In 11 worlds a newborn passed at least once with either single input removed on one side, regardless of the order of acquisition. In three worlds a newborn tolerated all four individual cuts.
- In 361,990 births under the original steady schedule, six worlds produced 162 qualifying acquisitions. Three qualifying losses occurred, two followed by a daughter that kept the turn. Both sequences were in **one** world, row 7, seed 3370386201, on separate branches from founder 25. Both concerned the left cue. Swimmer 6631 gained the input to A. Swimmer 8131 lost the input to B and daughter 8294 retained the response. On the other branch 19464 gained the input to B. Swimmer 19594 lost the input to A and daughter 20003 retained it. The post-cue turn in each of the four swimmers after loss was 276 units of 1,024. Remove the new input and it falls to zero. Restore it and the entire path returns.
- The uninterrupted memory measure was positive in nine seasonal and five steady tanks. This descriptive comparison cannot rescue the preselected test. The world decision required a complete sequence and a higher fraction carrying memory through all three census windows on that seed. Retain the original default.

The developmental sequence is stringent. It misses a circuit assembled in a different order, such as an existing weak input becoming useful after an unrelated change. It also depends on whether a specific copy error ever occurs. The strongest alternative explanation remains that ordinary selection for steering built an extra route incidentally. Removing it changes steering while food is present too. This panel supports the advantage of the remaining connection after loss, while selection for acquiring the intact backup remains open.

## Inspect and reproduce

The lab links to **When a signal goes quiet** on the [steering page](/softroam/steering.html?seed=2&pattern=short&trace=1&mutation=0.3). The original family and both complete steady-world examples are available. These controlled replays start at zero signal state, with no wear or random turns. Each left or right cue lasts four steps followed by 36 without food. The test requires at least 90 degrees of extra turn on each side relative to zero turn, empty water and clearing the signals at removal. Only an agent has watched this new film.

[All fixed results](../../experiments/softroam/steering-backup-results.json) include each controller comparison and individual seed. The evidence archive contains all histories and a source snapshot taken before the intervention experiment. Rebuild the summary from those rows with `deno run -A --no-lock experiments/softroam/steering-backup-confirm.ts runs/softroam/backup-confirm summary`. The concurrent [next climb](INTERRUPTIONS.md) used development seeds 1 and 2 only.
