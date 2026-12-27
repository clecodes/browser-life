# Soft Roam 2D · Food underfoot

**If this works completely, you will see** a swimmer pause over food, finish eating, then set off again while its ancestor swims past.

23 December 2026. Exploration on seeds 1 and 2. Keep the [feedback founders](RETURN.md). Their two feelers point ahead, even when the swimmer is eating. Give a lone cell one more raw reading at its own position. Leave the founder weights, mutation, motors, food and division rules alone. Compare with the same tank without the reading. Look for a visible change in how descendants feed, recover its origin, then test whether it helps the family spread from rarity. Slowing down everywhere could look equally good, so check that separately.

**If this works completely, you will see** an ancestor swim in circles and its daughter weave from side to side all by herself, even with no food or neighbours. This came up while watching the two development seeds. Check whether the rhythm itself gives her descendants an advantage. The new sense may be incidental.

## What actually appeared

**One family evolved a rhythm that changes with its food reserve.** In a quiet, empty tank, founder 6 goes straight. Ancestor 3745 has a cycling pair of internal signals but still goes straight. At step 16,852 its daughter 3755 connects signal A to turning. It weaves with a low reserve of 35 but circles at 60. Its network gets no food readings in this test.

At step 28,568, swimmer **6443** inherits one change from parent 6373. The weight from signal A into B doubles from 16 to 32. At 60 units in reserve, 6373 circles in one direction. Its daughter changes direction repeatedly, turning 124 units left and 79 right per 26-step cycle, with 1,024 units in a full turn. At 105 in reserve both still circle. The mutation shifted the range of reserves at which weaving occurs. It did not create the first alternating turn in this family.

The effect keeps changing. Swimmer 12062 strengthens the connection from A to the motor. Swimmer 14297 loses the connection from fullness to B. By 16553, a later descendant, the steering cycle lasts 27 steps at all three tested reserves. Undo the change from 6443 alone and this descendant returns to a tight circle at 60. Reintroducing it reproduces the entire isolated path and final digest.

**Exploration decision.** Keep the original feedback tank as the incumbent. Keep the third reading available as an optional replay setting. One striking family is worth watching. The paired runs do not yet establish that adding the reading makes inventions more likely. The original slowdown idea was less convincing.

**Update.** After the owner found the family promising, [one confirmation on 16 fresh seeds](GAIT.md) found an advantage over the parent in all 16 worlds. The steady-turn and repeated-evolution requirements failed. The decision stands.

## Watch the actual births

With the lab running, open [the selected tank](/softroam/steering.html?seed=2&trace=1&turn=48&mutation=0.6&ground=1) or [its two-sample comparison](/softroam/steering.html?seed=2&trace=1&turn=48&mutation=0.6&ground=0). Both start from the same 30 swimmers. The replay link appears in development after generating the viewer. The standalone viewer also works offline. Use **Hide labels** for the paths alone.

The first two views use isolated cells with the recovered networks, facing right with zero signal history. The next two start in the evolving tank at the actual birth. Each comparison copies the full world. In one copy only the newborn's A-to-B weight goes back to 16. In another it goes back to 16 and then to 32 before any movement. Inherited signals, store, headings, neighbours, food and the mutation process are unchanged at the cut. The paths can affect everything that happens later.

| Newborn | Window | Food taken | Food with change undone | Daughter in original | Daughter with change undone |
|---|---|---:|---:|---|---|
| 6443 | 28,568–28,748 | 104 | 20 | 6473 at 28,713 | None |
| 16553 | 71,637–71,917 | 72 | 34 | 16610 at 71,900 | None |

Both are selected examples from the same family. We knew they had daughters before cutting the movies. Each restoration exactly matched every captured frame, birth and final digest. The unedited forks matched the uninterrupted tank, which reproduced the original digest at step 96,000. The still-swimming copy on the right could reproduce later.

## How much spread?

We tried mutation probabilities of 10%, 30% and 60% for both versions on both development seeds, 96,000 steps each. The original 30% runs reproduced the [feedback histories](RETURN.md). With the new reading a single cell uses the otherwise empty sixth input for food on its current tile before movement. All three readings use the same scale. There is no programmed response, clock or bonus. The two self-connections at 63/64 are still supplied. Evolution built the cross-connections and the output to the motor.

After watching, we looked for a repeating pair of internal signals within 256 steps in empty water at reserve 60, without random turns, wear or costs. We checked the next two cycles of turns exactly. To count, a cycle must accumulate at least 64 heading units (22.5°) in each direction. This is an exploratory way to find conspicuous reversals. It can miss slower or weaker ones. Three checks with no repeat in time counted as misses. At step 96,000 all checks resolved.

| Step | All living | Family of 6443 | In family with gait | All with gait |
|---:|---:|---:|---:|---:|
| 36,000 | 338 | 10 | 3 | 23 |
| 48,000 | 324 | 40 | 30 | 66 |
| 60,000 | 340 | 148 | 118 | 166 |
| 72,000 | 350 | 194 | 136 | 199 |
| 84,000 | 335 | 287 | 211 | 222 |
| 96,000 | 357 | 344 | 244 | 253 |

Only this run (seed 2, three samples, 60%) had any passing swimmers at the final snapshot. At intermediate snapshots four other runs had between one and eight, including two without the third reading. The [recorded results](../../experiments/softroam/steering-ground-results.json) include all twelve histories at 12,000-step intervals, the changes along the filmed line and every competition share.

## Does the change pay?

For each comparison, put three rare swimmers among 27 residents with mutation off. Rotate through all ten disjoint triples of positions on each development seed. Count living descendants after 4,000 steps. These are 20 placements in **two** environments. The columns count placements above the starting share of 10%. Medians pool both seeds.

| Rare and resident | Seed 1 | Seed 2 | Median final share |
|---|---:|---:|---:|
| 6443 against 6373 | 8 | 7 | 30.7% |
| Same pair at identical full thrust | 8 | 8 | 33.1% |
| Same pair without the third reading | 7 | 7 | 16.2% |
| 6443 against itself with A disconnected from turning | 6 | 6 | 22.8% |
| 6443 against itself with a steady turn of −1 replacing A | 6 | 7 | 17.4% |
| 6443 against itself with a steady turn of −2 replacing A | 5 | 8 | 14.3% |
| Parent against identical parent | 3 | 5 | 4.8% |
| Both A outputs to turning disconnected | 3 | 4 | 6.4% |
| Identical disconnected parents | 3 | 4 | 6.4% |
| 3755 against its parent | 4 | 3 | 4.2% |
| 12062 against its parent | 2 | 2 | 6.2% |
| 14297 against its parent | 5 | 6 | 11.6% |

With the A output to turning disconnected in both competitors, rare counts and totals exactly matched the disconnected neutral comparison in all 20 placements. With normal connections, 6443 exceeded both 10% and the corresponding neutral share in 15 placements. The single changed weight affects the motor through the two signals. There is no direct body-size difference. The result survives forcing both throttle outputs to maximum.

The first steady-turn control used weight −3. Two integer truncations gave −1 heading unit per step in empty water. We kept it and ran weight −4 for the intended −2 units, the nearest integer to the evolved mean of −45/26 at reserve 60. Both settings were checked against the actual heading at every step.

**Strongest alternative explanation.** Escaping the parent’s tight circles may be enough. Neither fixed bias matches the average turn across a lifetime of changing reserves and food cues. These tests support a causal contribution from the inherited steering circuit. They do not isolate the timing of the rhythm as the source of the advantage. Later, more conspicuous changes often did poorly. The first link also lacks evidence of a selective benefit.

## What became of the slowdown?

On seed 2 at 30%, the direct weight from food underfoot to thrust reached −16 in 12410, −32 in 15991 and −48 in 18156. The last swimmer slowed without stopping. In a 36-step approach to one tile with 48 food, it took all 48, versus 32 with that weight zeroed and 40 with a fixed throttle matching its mean to the nearest setting. This isolated comparison has no upkeep or random turns. In competition it gained in 10/20 placements against the deletion, 8/20 against its immediate parent and 12/20 against the fixed throttle. No clear advantage. These controls appear in the viewer too.

## Reproduce locally

All checked matter residuals were zero. The evolutionary runs and contests call the world invariant check at least every 128 steps and at the endpoints. The isolated films and paired tank windows check every step.

```sh
out=runs/softroam/underfoot
deno run -A --no-lock experiments/softroam/steering-ground.ts "$out"
deno run -A --no-lock experiments/softroam/steering-ground-contest.ts "$out"
deno run -A --no-lock experiments/softroam/steering-ground-check.ts "$out"
deno run -A --no-lock experiments/softroam/steering-ground-tank.ts "$out"
deno run -A --no-lock experiments/softroam/steering-ground-watch.ts "$out"
open "$out/watch.html"
```
