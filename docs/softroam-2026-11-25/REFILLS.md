# Soft Roam 2D · Food that returns

24 December 2026. **If this works completely, you will see** a swimmer find a patch, divide, then its daughters feed on later portions at the same site and leave daughters of their own. The family will keep its ability after this patch runs out.

Try one change on development seeds 1 and 2. Spend the usual 1,000 units when a patch is funded, then deliver five portions to the same place. Vary only the wait between portions. Compare the current one-drop world and a timing control that moves later portions to new sites. Keep the same 30 founders, two feelers, turn 48, copying error rate 30%, 2,000-step seasons, signal interruptions, wear and 96,000 steps. Look for direct evidence that inherited feeding abilities survive across births and spread. Check for simpler explanations such as a fortunate birthplace or sitting on food. No new confirmation seeds.

## Decision

**Keep the 60-step spacing available for exploration. Leave the default unchanged.** Returning food to one place helped daughters reproduce on both development seeds. Most of the gain went to swimmers that failed the memory assay. One family retained a new sensory connection for 39 transfers. The other seed did not repeat that result. Neither of the two inherited changes tested in competition won more often under local refills than under the original delivery schedule.

Open [the live setting](/softroam/steering.html?seed=1&trace=1&turn=48&mutation=0.3&ground=0&wear=2000&pattern=short&lapse=1&refill=60&scatter=0). Choose **Four generations at one patch** in a local checkout with the replay installed. The standalone player has ten scenes. Only an agent has watched so far. The scenes are selected examples from seed 1. No unseen seeds were used.

## What the film shows

**At step 84,441, a compact patch appears.** Swimmer 14598 arrives and divides 51 steps later. Its daughter 14688 divides at +137. Granddaughter 14710 divides at +227, producing 14736. The four share the same network. The daughter also divides twice more, once off the site. All five births are counted. The four later refills arrive at +60, +120, +180 and +240.

Starting from that same world at first delivery, move only this site's remaining portions 32 tiles across the tank, immediately after delivery and before the next movement. The first daughter is born as before. No further daughter is born to this branch within 320 steps. With food left local, cutting just the inherited left input to signal B in 14598 also leaves one birth. Stopping both feedback loops yields zero. The restored replay matches all frames and the final tank digest. No other drops or deaths deposited food on the five tiles during the window. These are family outcomes in a live tank. Changes to birth time, neighbors and the subsequent random histories can magnify a small difference.

This close-up is dramatic but none of the descendants born during it left a living line by the final census. At a later site, two daughters of 16255 each divided. Their daughters 16339 and 16358 were alive at the end. Moving later food cut this window from six births to two. Removing the same connection preserved all six. The film shows both kinds of encounter.

## Where the ability came from

Founder 8 could not steer. Along this line, parent 7815 could steer from a vanished food cue but lost its left turn when signal A was disabled. During copying at step 46,776, swimmer **7979** acquired a single weight from the left feeler to B, index 13 from 0 to −16. Its right input and B steering output already existed. With A silenced in a matched swim, the parent turned zero after a four-step left cue vanished. The daughter turned 276 units out of 1,024. Undoing the change reproduces the parent's entire controlled path. No gene specifies a return to food. A world intervention interrupts one signal every 64 steps, independently by swimmer.

We used the [earlier memory assay](RETENTION.md) on every recovered controller. Show food on one side for four steps, remove it and measure the turn toward the missing cue over the next 36 steps. The turn must exceed each of three baselines by at least a quarter turn. The baselines are no turn, a blank swim and the same swim with both signals cleared once when food vanishes. Repeat on the other side. For two working routes require this with both signals available and with each signal disabled separately. Single-cell bodies, thrust limits and the founders were unchanged. This diagnostic measures a potential response in a standardized swim. It cannot establish that a swimmer used both routes during its own life.

- Restoring the parent network at 7979's actual birth left that swimmer with no offspring. Repair before moving reproduced the original history through step 96,000, including 16,671 births after founding, 16,408 deaths and 6,960 portions.
- The intact line produced 4,104 descendants over time. At the end, **223 of 293** swimmers belonged to that family. **108** of those 223 connected back to 7979 through an unbroken chain of two-route controllers. Swimmer 16589 was 39 transfers away. The larger ancestry number includes later losses and modifications.
- Across the tank, 164 survivors had the two-route response with at least one qualifying birth on an uninterrupted line in each of the last three 12,000-step windows. These include the 108 above. Later recoveries can start a new chain. The other 60-step seed had zero such survivors.

## Did the food help daughters reproduce?

After seeing the first results, take the first daughter born when a parent ate and divided on each compact footprint within 240 steps of funding. Require a full observation window, allocate overlapping footprints to the latest compact opening and include daughters regardless of later outcomes. After the birth, redirect only the still-due portions of that patch to the opposite side of the same tank. Include any delivery on the birth step because the kernel delivers food after division. Count whether the same daughter reproduces anywhere in the next 320 steps. The intervention holds the daughter, neighbors, heading, inherited weights and stores constant at the split. It also changes subsequent competition.

| Newborns tested | With local food | Later food redirected | Only local | Only redirected |
|---|---:|---:|---:|---:|
| Seed 1 · 691 | 176 | 112 | 73 | 9 |
| Seed 2 · 679 | 161 | 105 | 67 | 11 |
| Both · 1,370 | **337** | **217** | **140** | **20** |
| Passed memory assay · 324 | 61 | 50 | 19 | 8 |
| Other daughters · 1,046 | 276 | 167 | 121 | 12 |

These are related observations from two worlds. The last two rows partition the combined row. The 120 additional reproducing daughters consist of 11 passing the memory assay and 109 others. Different families lived at different times and places. A profitable birthplace could help even a swimmer without a remembered turn.

Of 102 sampled daughters descended from 7979 with both working routes and the original −16 weight, 27 reproduced. Removing that weight alone at birth left 21. With later food redirected the counts were 17 and 12. This small contrast offers little evidence that refills specifically amplify the advantage of the new connection.

## Equal starts, different food timing

Spend 1,000 integer units from the reservoir at the same funding opportunities every 40 steps, when available. Set aside the unpaid portions in a separate balance. The first 200 units land now. The other four keep the original radius even across a season boundary. Compact patches deliver 40 per tile per portion. Wide patches deliver one per tile plus three more at the center. Startup food stays unchanged. At other radii successive units rotate among portions so each tile gets exactly its original total. No changes to sensing, division, contact or selection.

| Delivery | Compact sites with a parent and daughter both dividing, seeds 1 / 2 | Retained memory, seeds 1 / 2 | Retained two routes, seeds 1 / 2 |
|---|---|---|---|
| Original | 226/732 · 181/732 | 0 · 0 | 0 · 0 |
| Local every 20 | 177/727 · 165/732 | 13 · 0 | 0 · 0 |
| Local every 60 | 279/714 · 293/704 | 178 · 0 | 164 · 0 |
| Local every 160 | 155/610 · 204/615 | 0 · 0 | 0 · 0 |
| Moving every 20 | 8/743 · 13/732 | 0 · 0 | 0 · 0 |
| Moving every 60 | 9/696 · 7/689 | 34 · 0 | 0 · 0 |
| Moving every 160 | 9/605 · 6/605 | 0 · 0 | 0 · 0 |

For this table only, both parent and daughter must eat on the initial five-tile footprint on their respective division steps within a common 640-step window. It measures reuse of the starting place. The moving arm puts its four later portions at independently drawn locations, which sometimes overlap. It has only one fifth of the original allocation guaranteed at the starting site. The table cannot establish the source of a bite or an advantage for any particular strategy.

The live reservoir can skip funding. Across 96,000 steps the two original worlds delivered 1,459,000 and 1,472,000 units, compared with 1,392,000 and 1,368,400 at local spacing 60. The moving counterparts delivered 1,350,800 and 1,330,400. Totals count repeated recycling of the same matter. The [saved results](../../experiments/softroam/steering-refills-results.json) separate funding and actual delivery during compact and wide seasons. The daughter replays address this limitation by moving exactly the same scheduled portions at a single site.

## From rarity

With mutation off, start three copies among 27 actual parents. Require more than 10% after 4,000 steps and a greater share than identical tags in the corresponding resident-only tank. Use all ten disjoint placements on each of seeds 1 and 2. Each entry is wins in 20 placements. The 20 placements share two environments.

| Rare network | Original | Local 60 | Moving 60 |
|---|---:|---:|---:|
| 7979 vs 7815 | 13 | 12 | 15 |
| Same, full thrust | 13 | 12 | 15 |
| Previous 10794 vs 10740 | 17 | 16 | 16 |
| Same, full thrust | 15 | 13 | 16 |

7979 and its parent already use full thrust in these single-cell swims. The full-thrust row is a consistency check. The second pair comes from the [previous panel](TWO-MEALS-CONFIRM.md), with both controllers transplanted into the same two development worlds. A benefit in one family history does not prove that the new world generally favors innovations. The 60-step setting was selected after comparing three spacings. Treat the result as exploratory.

## Reproduction

The evidence archive includes the live-world source, recordings, individual histories, competitions, paired daughter records and film data. Open `runs/softroam/refills/watch.html` directly. With the data present, run the final two commands to recount the results and rebuild the player. To regenerate everything in a clean checkout with the same source, use the full block. The Deno runs use CPU only.

```sh
set -eo pipefail
p=experiments/softroam/steering-refills
mkdir -p runs/softroam/refills
seq 0 13 | xargs -P 6 -n 1 deno run -A --no-lock "$p.ts"
deno run -A --no-lock "$p.ts" summary
for pair in s1-local60_7979 previous; do
  seq 0 59 | xargs -P 4 -n 1 deno run -A --no-lock "$p-contest.ts" "$pair" 60
  deno run -A --no-lock "$p-contest.ts" "$pair" 60 summary
done
deno run -A --no-lock "$p-replay.ts" replay
seq 0 3 | xargs -P 4 -n 1 deno run -A --no-lock "$p-daughters.ts"
deno run -A --no-lock "$p-daughters.ts" summary
deno run -A --no-lock "$p-results.ts"
node "$p-watch.mjs"
```

To record both films from the player, use `node experiments/softroam/steering-refills-watch.mjs record` with workspace dependencies, Chrome and ffmpeg available. An optional `BL_CHROME_PATH` selects a local Chrome executable. Earlier frozen confirmations remain reproducible from their own archived sources.
