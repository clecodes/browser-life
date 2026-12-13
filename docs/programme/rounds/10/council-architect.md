# council-architect · Claude Opus 5.5

## Round 10: two final experiments

**1. Zipper ligation (local assembly, the wildcard).** A lateral bond can form only at a site next to a lateral bond that already exists on the same paired template, or at a rare nucleation site. Assembly then happens one site at a time instead of needing all sites aligned at once.
- **Conservation check:** the run keeps 384 grains throughout, and bonds formed minus bonds broken equals the change in the bond count every tick.
- **Null:** the same boost goes to random pairs that aren't neighbours, at the same total ligation rate.
- **Prediction:** at least one serial 6-letter release in at least 18 of 36 worlds; Braid had none. Under the null, serial counts stay at Weave levels (about 8 per world).

**2. Reversal mid-run (heredity).** At tick 7680, switch each unlike world to like water, with periodic agitation to raise counts. That fixes the missing like support (4.8 alternating parents, 0 children), because the starting population comes from unlike water. Use 72 seeds.
- **Null:** switch to flat water at the same time.
- **Prediction:** the alternating share of serial children falls below the flat null within 1536 ticks. Grandchildren should show the same direction.
