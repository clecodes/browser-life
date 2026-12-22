# Crust jar, one-day look: settings written before any run

Written 22 December 2026, before the exact kernel ran once. Anything changed after this is listed at the end as **tuned**.

## Taken from the throwaway check (commands.sh, copy-error row)
- floor 60 x 60, wrapped; rich centre column, poor edges; 30,000 steps; seeds 1, 2, 3
- work rate 3.6 at the centre falling evenly to 1.4 at the edges, units a step at full effort
- poison strength 8; average life 400 steps; leak an eighth of the difference to one neighbour a step
- upkeep 0.25 carbon and 0.1 mineral a step; a cell dies under 8 of either
- a cell divides at 200 of both; holds at most 400 of each; founders hold 150 of each on half the tiles
- 1,500 mineral a tile and 1,500 carbon a tile in the air
- copy errors: at 1 in 50 divisions the daughter's kind is drawn afresh from the three (so a third of those stay the same)

## Changed on purpose, because the kernel must be exact
- every draw is Roam's hash of (seed, step, tile, channel); the check used one running random stream
- every stage reads one snapshot (all work, all pay, all die, all leak, all divide); the check updated cells one after another
- two cells wanting one free tile: a hash picks; the loser waits
- shares are of the tiles really in a band. The check divided by a flat sixth, which overstated the outer band by 10% on a 60-wide floor

## Runs (each on seeds 1, 2, 3)
1. plain: plain founders, no copy errors (left jar)
2. errors: plain founders, copy errors (right jar)
3. poison-off: run 2 with poison 0
4. leak-off: run 2 with no leaking
5. leak-far: run 2, but each leak goes to a random cell in the same column (same ground, not touching)
6. green, 7. digger: founders all one kind, no copy errors
8. even: run 2 with the work rate 2.5 everywhere
9. together: all three kinds planted in equal parts, no copy errors; also with leak-off and leak-far
10. life 300 and life 600, each as runs 1 and 2

## Bars, from the plan
- Pass: on all 3 seeds one-job cells in run 2 cover more than half of the poorest sixth, plain cells in run 1 cover under a tenth, and one-job cells in run 3 cover half or less.
- Fail: in run 2 the poorest sixth stays mostly bare or goes to plain cells, or run 3 looks the same.
- Unclear: seeds disagree, or partners hold it only in run 9.
- If the exact kernel loses the effect, that is the result. It is not tuned back.
