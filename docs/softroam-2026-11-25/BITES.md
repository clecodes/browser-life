# Soft Roam 2D · Food that takes longer to eat

24 December 2026. **If this works completely, you will see** a swimmer double back for a second mouthful, then see its descendants keep returning to meals that their ancestors left behind.

The original U-turn happened to meet a later delivery. A simpler opportunity could be the food left after a first pass. Limit how much any swimmer can take per step using the existing bite rule. Try 1, 2 and 3 units alongside the usual 4. Hold the reordered two-tile world, founders, wear, signals, schedule, copy errors and 96,000 steps fixed on development seeds 1 and 2. Watch before sweeping. A slower swim or a lucky starting position could work just as well. Compare the same motion and genetic tests, matched full thrust, success against the actual parent from rarity and long-term descent. Eating, turning and family size never enter the rules as rewards.

## Decision

**Keep four units as the default.** Two-unit bites produced a particularly informative return to a meal. The inherited change helped that swimmer divide but failed to spread reliably. All eight histories had exact matter conservation. Only an agent has watched these new scenes. These two seeds have been explored repeatedly. No unseen worlds were used for this change.

[Run the two-unit setting](/softroam/steering.html?seed=1&trace=1&turn=48&mutation=0.3&ground=0&wear=2000&pattern=short&lapse=1&refill=60&scatter=3&distance=2&bite=2). Choose **A second mouthful** in a local checkout with the recordings. Turn off trails and labels to judge the motion. Scenes 1–7 follow the two-unit family. The rest show the earlier four-unit family. [Evidence by seed](../../experiments/softroam/steering-bites-results.json) · [Original traveling source](TRAVEL.md)

## All the food came from one tile

Seed 1. At birth 9106 the self-connection of signal A increased from 63 to 79. Its parent 8690 had both inputs and the steering connection. After a short cue in a controlled swim, the parent's heading changes by 22 units, the daughter's by 379, in either direction (1,024 units per circle). Resetting both signals as the cue vanishes gives zero in either network. The same substitution had appeared on this seed in a different four-unit lineage. Under the two-unit rule it passed unaltered through 9106 → 9218 → 9627 → 9746.

- At step 69,095 both of 9627's feelers go blank. The swimmer turns left. It eats 12 units from tile (13,14) over six steps, leaves at 69,117, comes back at 69,138 and takes the remaining 23 over 12 steps. The tile receives no new deposit. The swimmer divides at 69,173. No other tile contributes food in this entire 170-step comparison.
- Restoring the parent weight at the first blank leaves a substantial bend (134° maximum versus 232°). The swimmer eats 16 units in its first pass. It never gets the second helping and has no daughter in the window. Resetting both signals once also removes the birth. Editing only at the last bite of the first visit preserves that whole approach and still removes both the return and the birth. Equal full thrust preserves the contrast. Repair reproduces the frames and digest.
- Moving just the leftovers 32 tiles away at the last bite of the first visit removes the birth, but changes sensory input too. In a separate replay, wait until the swimmer has eaten all 23 units. At step 69,149 transfer exactly 23 units from its store back to the reservoir, taking its store from 127 to 104. The positions remain identical up to and including the division step. Only the swimmer that kept the meal divides. Returning the units immediately restores the entire clip. This establishes the contribution of those nutrients to this birth. It cannot establish that the creature remembers where the food is.
- At the original birth of 9106, undoing the weight change yields zero descendants instead of 12. The intact family dies out at 77,152. The reverted swimmer dies at 66,348. Putting the weight back at birth reproduces the original world to step 96,000.

**The strongest alternative is a persistent bend.** The new feedback can sustain a turn until it happens to cross the prior path. There is no evidence here of a stored target location or planning. A neighboring site, interruption or starting angle could change the result. Thrust can matter elsewhere. In mutation-free 4,000-step contests, 9106 against 8690 won 6 of 20 placements with ordinary thrust, 5 with full thrust and just 3 under both. The matched four-unit setting gave 7, 4 and 3 respectively. Each setting uses ten disjoint placements on each of two seeds. The rare family starts at three of thirty and must beat both 10% and the matched all-parent share. The placements share environments.

## What happened across settings

| Units | Seed | All returns | Returns by exact inherited carriers | Inherited U-turns | Living with continuous memory |
|---|---|---:|---:|---:|---:|
| 4 | 1 | 488 | 8 | 36 | 0 |
| 4 | 2 | 1,467 | 7 | 22 | 67 |
| 3 | 1 | 2,960 | 0 | 0 | 0 |
| 3 | 2 | 1,761 | 0 | 0 | 0 |
| 2 | 1 | 1,542 | 8 | 13 | 23 |
| 2 | 2 | 4,951 | 0 | 0 | 0 |
| 1 | 1 | 12,750 | 12 | 12 | 4 |
| 1 | 2 | 6,221 | 0 | 0 | 0 |

A return requires a bite, at least eight consecutive steps off that tile and a second bite within 170 steps of the previous one. Reject intervening delivery footprints and deaths on the tile, including on the first bite step. Bites precede deposits. Require full follow-up. The same swimmer can return repeatedly and visits can precede the same birth. The three one-unit returns with a later birth involved just two births. These are event counts. Smaller bites leave more opportunities. Recycling also changes how many deposits can be funded.

Exact inherited carriers have at least one unmutated transfer following a new two-sided memory gain and no intervening edits. U-turns use the [fresh-world motion definition](../../experiments/softroam/UTURN-CONFIRM.md). Continuous memory uses a passing chain through births in the final three 12,000-step windows, allowing other mutations. No world retained both steering routes.

Replay the first twelve eligible U-turns per tank and the earliest qualifying returns with later births, including each returning origin. The 48 turns and ten visits tested overlap. Among the visits, three four-unit cases lost their return on reversion, two also lost a later birth and neither lost that birth entirely when only the remaining food moved. The two-unit swimmer above was the only visit passing all three controls. The turn and return of 9627 count as one encounter. For this probe a lost birth requires the unedited birth on or after the event and no reversion birth or reversion death through the window, in both thrust conditions.

The most illuminating control was in the original family. Six successive swimmers from 14729 through 15611 each made a turn meeting the motion test in the tank. All six fell below 135° when the weight was restored at cue loss. Two still reached 134°. A cutoff can exaggerate a small change. Swimmers 14955 and 15278 both revisited a tile. Reversion delayed 14955's birth by 109 steps. For 15278 the birth disappeared on reversion but moving just the remaining food still allowed division four steps earlier. The swimmer could eat elsewhere.

## Reproduction

From the extracted development archive, run the results check and last two player commands to inspect the saved evidence. To regenerate everything locally use the following commands. Add `record` to the player command for the films with Chrome, Playwright and ffmpeg installed.

```sh
set -eo pipefail
p=experiments/softroam/steering-bites
mkdir -p runs/softroam/bites
seq 0 7 | xargs -P 2 -n 1 deno run -A --no-lock "$p.ts"
seq 0 7 | xargs -P 2 -n 1 deno run -A --no-lock "$p-checks.ts"
deno run -A --no-lock "$p-film.ts" 0 14729 14729 14955 15278 15312 15591 15611
deno run -A --no-lock "$p-film.ts" 2 9106 9106 9627 9746
deno run -A --no-lock "$p-value.ts"
deno run -A --no-lock "$p-origin.ts"
for bite in 2 4; do
  seq 0 19 | xargs -P 3 -n 1 deno run -A --no-lock "$p-contest.ts" 2 9106 "$bite"
  deno run -A --no-lock "$p-contest.ts" 2 9106 "$bite" summary
done
deno run -A --no-lock "$p-results.ts"
deno run -A --no-lock "$p-watch.ts"
node experiments/softroam/steering-window.mjs bites
```
