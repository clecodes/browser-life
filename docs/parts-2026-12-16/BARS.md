# Parts probe: bars, written before the fresh-seed run

16 December 2026. Settings were tuned on calibration seeds 11 to 13 and are frozen as `defaultPartsConfig` in
`apps/lab/src/parts/kernel.ts`. The run below is made once, on seeds 1 to 4, which no rule or setting has seen.

**The run.** Sixty identical founders with the program `M` (one plain cell and one motor). 50,000 steps. Copy errors
stop at step 30,000, so the last 20,000 steps show what lasts without new variation. Readout at step 50,000.
Four arms per seed: half the food as drift (`drift=128`), ground-heavy (`drift=32`), drift-heavy (`drift=224`), and
half-and-half with every daughter's program shuffled (`scramble`).

| # | Question | Passes when |
|---|---|---|
| 1 | Do lineages gain parts? | In the half-and-half arm, grown bodies average 3 cells or more (the founder has 2) in at least 3 of 4 seeds |
| 2 | Does a daughter grow like her mother? | Daughters with an exact copy grow their mother's outline in 85% or more of cases, in every seed of the half-and-half arm |
| 3 | Does the order of the parts matter, or only which parts? | Grown bodies in the shuffled arm average fewer cells than in the half-and-half arm in 4 of 4 seeds |
| 4 | Does the food decide the shape? | Grown bodies are wider across the current (mean extent in y) in the drift-heavy arm than in the ground-heavy arm in 4 of 4 seeds |
| 5 | Do two ways of living last side by side? | In the half-and-half arm, at least 10% of classified grown bodies live on ground and at least 10% on drift (a body is classified once it has taken 40 units, by the channel that gave 60% or more; "mixed" counts for neither) in at least 3 of 4 seeds |
| 6 | Does anything live by gripping? | Any seed, any arm, with 5 or more grown bodies classified as grip |

Forecast, also written first: 1, 2 and 4 pass; 3 is uncertain; 5 and 6 fail. On the calibration seeds every world held
one way of living, set by the food, and no pocket or grip was ever seen.

Not tested here: coming back from rarity, unseen-seed confirmation of anything that passes (this run is the first
look), and whether any of it was already in the founders beyond the plain fact that the founder has two cells.
