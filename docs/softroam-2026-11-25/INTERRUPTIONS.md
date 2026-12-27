# Soft Roam 2D · When a signal falls silent

23 December 2026. **If this works completely, you will see** an ancestor lose the turn toward a vanished meal when one of its two internal signals falls silent, then a descendant complete the turn with either signal working alone.

The seasonal family could lose a connection, yet the two routes met at the same internal signal. Test whether ordinary interruptions during life allow independent ways of remembering to evolve. Keep the same founders, 2,000-step food seasons, death risk, sensors, mutation choices and motors. For each swimmer and each 64-step interval, sometimes hold one randomly chosen internal signal at zero. The tank never reads which connections or behaviors are useful. Compare against uninterrupted seasons on seeds 1 and 2. Check for the simpler alternative of turning only while food is visible, and for other movements. No outcomes of the concurrent confirmation inform this exploration.

## Decision

Keep interruptions in the lab as an experiment. Leave the default intact. Four of 16 development tanks produced swimmers whose response to vanished food worked with either internal signal alone. Two were uninterrupted controls (24 births at 30% copying errors and one at 60%). The others had 25% interruptions (three births at 60% copying errors) and 100% interruptions (112 births at 30%). All four were on seed 2. Only the last tank had any qualifying survivors at step 96,000, with 26 of 319. The trait appeared too late to have passed the three-window retention test. Its pivotal mutation lost most competitions from rarity. This experiment cannot establish that interruptions reliably favor the ability. Only an agent has watched this new replay.

## The turn that starts later

On seed 2 at 30% copying errors with one signal interrupted every interval, swimmer **15082** was born at step 81,278. Both its parent 14817 and the daughter had chains from each feeler through either signal to steering. The daughter lost one more connection, the direct input from the left feeler to steering. Its weight went from −16 to zero.

Replay both swimmers on a left-hand strip of food with B silenced. The parent turns immediately. Its feeler leaves the food after just one reading. Its daughter initially goes straight, gets all four readings, then turns much farther. After removing the strip the parent turns 22 units out of 1,024, the daughter 276. Restore the direct connection and the complete parental path returns. Remove the strip after just one reading and the daughter also turns only 22 units after step four. Clear its signal at step four and it turns zero. Silencing A instead gives the same contrast. Silencing both leaves the daughter unable to turn toward the strip.

This relies on the geometry of sampling a tile. We shifted both starting coordinates through the centers of a 16 by 16 grid within one tile. Of 144 starts that initially saw the left strip, with either signal silenced the daughter obtained more readings and turned further in 80, and tied in 64. With both signals on, it improved in 96 and tied in 48. These are nearby variants of one approach. They give no estimate of its prevalence in a crowded tank.

The second path depended on earlier history. At step 66,808 swimmer 12293 gained a link from B to steering, weight 32 from zero to −16. With A silenced the parent 11121 gave no right turn after the strip vanished. The daughter turned 276 units. Remove that earlier change from 15082 and it loses the ability to turn on B alone. Nine transfers after 15082, swimmer 17926 still had the two working paths. From a matched start below a compact meal with B silenced, 14817 and its family consumed 76 units, 15082 consumed 124 with its family and 17926 consumed 120 with its family over 120 steps.

### Descendants and alternative explanations

Replay the entire evolving tank from the actual birth. Restoring the deletion exactly reproduces the original 104 subsequent family births, 28 living descendants at step 96,000 and 26 that retained both paths through every birth. Put the ancestral input back at birth and the family produces 36 more births and dies out at step 92,772. The restored replay checks every birth, parent, controller and endpoint digest. This selected history is sensitive to subsequent encounters.

The same mutation did poorly among 27 unedited parents when introduced in three places. Each test uses 4,000 steps without mutation. Wins require both a final share above 10% and a share above the matching resident-only tags. Ten disjoint placements in each of two development seeds give 20 comparisons.

| Rare vs resident | Interruptions | Wins on seeds 1 / 2 | Median share |
|---|---:|---:|---:|
| 15082 vs parent | Every interval | 1 / 1 | 5.9% |
| Same at full thrust | Every interval | 3 / 1 | 6.0% |
| Same at full thrust | Off | 3 / 5 | 10.7% |
| 17926 vs ancestral direct input restored, full thrust | Every interval | 3 / 1 | 6.0% |
| 12293 vs parent, inherited thrust | Every interval | 7 / 7 | 31.3% |
| 12293 vs parent, full thrust | Every interval | 9 / 6 | 24.5% |
| 15082 vs earlier B output removed, inherited thrust | Every interval | 9 / 10 | 44.4% |
| 15082 vs earlier B output removed, full thrust | Every interval | 9 / 8 | 46.1% |

The 17926 contest repeats the full-thrust comparison for 15082 in the same placements. The only weight that differs between those pairs reads input 9, which is always zero in these tanks. Count that result once.

The two supplemental comparisons using inherited thrust support a benefit of the earlier B output in both genetic backgrounds. The benefit could be steering while food is visible. The later deletion could have spread through chance encounters, competition against different neighbors or other family changes. The edit also changes initial turning. These results leave its adaptive value unresolved. All 20 placements reuse two environments. They cannot stand in for independent worlds.

### Two other outcomes

In the uninterrupted seasonal control, a descendant of 9937 also gained a second way to steer. At step 80,959 swimmer 16377 acquired an A-to-steering weight of −16. With B silenced the parent 16256 went straight and its daughter turned 276 units on either side. Seven transfers later the response remained. Removing the older innovation from 9937 in that background breaks the ability to use B alone. This branch disappeared by 90,047. Replaying the birth without the mutation gave two subsequent births instead of 24. Both branches died out. At full thrust the change won 5/20 placements in its original environment, 15/20 with interruptions every interval and 20/20 with B continuously disabled. The last two are transplants into different conditions.

The simpler alternative was common. On seed 2 at 30% copying errors and 25% interruptions, 190 of 295 final swimmers could steer toward both sides in the 12-step food-present test with **both** signals silenced. Only one final swimmer passed the two-sided vanished-cue test. A direct right steering link appeared in 2603 and survived 71 transfers to 19005. It won only 6/20 placements against its parent. A response in the short assay may be small.

## Method and replay

Only the probability of interrupted signal writes changed. The hash of the seed, permanent cell ID and integer 64-step block chooses whether a write is suppressed and which one. The motor still reads the previous signal on the first step. The replacement zero becomes readable on the next. There is no pressure on a named controller or sensing direction in the rules. The laboratory challenge starts each network at zero and silences one whole signal by zeroing its incoming row for all 40 steps. This is a controlled within-interval test. A real cell may start with previous state, switch mid-encounter, or be born partway through a block.

We ran 96,000 steps for every combination of seeds 1 and 2, mutation rates 30% and 60%, and interruption chances 0, 25%, 50% and 100%. All four uninterrupted tanks matched the earlier digests. We checked 301,661 births and exact matter conservation. [The data](../../experiments/softroam/steering-interruptions-results.json) contain all settings, competition outcomes, interventions and the lineage. Watch **When a signal goes quiet** on the [lab page](/softroam/steering.html?seed=2&trace=1&mutation=0.3&ground=0&pattern=short&lapse=1). The feeler marker shows the sample location and can be hidden. The separate [confirmation](BACKUP.md) used its own fixed worlds.

To rebuild the viewer from the evidence archive, run these commands from the extracted root. The film uses an installed Chrome, Playwright and ffmpeg.

```sh
out=runs/softroam/interruptions
deno run -A --no-lock experiments/softroam/steering-backup-watch.ts runs/softroam/backup-confirm "$out"
node experiments/softroam/steering-backup-record.mjs "$out"
```

For a new local reproduction of just the exploration use an empty directory with the following commands.

```sh
out=runs/softroam/reproduce-interruptions
base=experiments/softroam/steering-interruptions
for i in {0..15} summary; do deno run -A --no-lock "$base.ts" "$out" "$i"; done
for set in race native; do
  for i in {0..19}; do deno run -A --no-lock "$base-contest.ts" "$out" "$i" "$set"; done
done
deno run -A --no-lock "$base-contest.ts" "$out" summary
for i in 15082 16377; do deno run -A --no-lock "$base-fork.ts" "$out" "$i"; done
deno run -A --no-lock "$base-geometry.ts" "$out"
```
