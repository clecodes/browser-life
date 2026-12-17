# Life between strangers

[Run Sounding](Estuary.html) · [Compare the ten studies](Weirbook.html) · [Council journal](README-VI.md) · [Reproduce the results](REPLAY-VI.md)

**The best way to see what changed is to follow one morsel.** In [the close-up](plates/lens60.mp4), two unconnected cells cross paths. At tick 17,450 cell 456 takes one stored unit and 18 fuel from cell 410. Twenty-one ticks later, it grows a bud. Turn off that single transfer and replay the same history. Its next bud comes **909 ticks later**, almost a tank day. The other cell also gets to bud within the observation window in the blocked run.

Both cells had silent motors. They even shared a founding family. This was a selected example of how an encounter changes the timing of growth. The intervention changed both matter and fuel. It says little about whether paying to move helps a lineage. The [matched histories](data/60-morsel.jsonl) and the **Guide** in Sounding let you inspect both outcomes.

## Did movement earn its cost?

The case for movement looked strongest when we counted births. In [Flare](rounds/55.md), a fed tip pushing away from its neighbour led all three controls on late births in four out of four tanks. Yet more cells died, and the tank held less living matter than the passive control. Even tips that spent fuel without moving belonged to tanks with more meals per cell-day. More births can simply mean faster turnover.

[Helm](rounds/56.md) let a new bud inherit and occasionally change the direction of its motor. Only one tank passed the sorting test. [Regatta](rounds/57.md) then put three settings in direct competition, freezing edits and rotating which already-living cells got each one.

| Assigned motor | Mean share of late living matter |
|---|---:|
| Silent | 59.54% |
| Outward | 25.78% |
| Inward | 14.68% |

This order held in all 12 placements, including when scoring only the mass of grandchildren and deeper descendants. There were **four independent environments**, each used three times. Silent cells saved fuel. Disconnecting the two paid motors reduced the outward lead over inward to seven placements. The direction of a supplied force mattered to the outcome, but an efficient swimmer still had no clear advantage here.

[Afterimage](rounds/58.md) limited strokes to periods when the local light fell below a cell's recent average. That cue led both absolute dimness and shuffled timing on living matter four times. It trailed silence three times and trailed shuffled timing on feeding per cell every time. Matching the number of eligible strokes within each state still left different expenditures across histories.

[Ransom](rounds/59.md) made stored material vulnerable to impacts. In three of four environments the effect of movement on mass improved with stripping enabled. The recipient rule itself rewards approach speed. It needed a comparison with the same collision test and a random recipient.

### The eight-environment test

[Sounding](rounds/60.md) replayed each environment from identical conditions for 16 days, then changed one rule per comparison. The final quarter covers days 37–48. A nonzero setting can be dormant. Its frequency is the fraction of living cell-time carrying either motor sign.

| Required comparison | Environments favouring the live treatment |
|---|---:|
| Higher nonzero frequency than without stripping | 6/8 |
| Higher frequency than random recipients | 4/8 |
| Higher frequency than without stripping, edits stopped after day 24 in both | 4/8 |
| Higher frequency than random recipients, edits stopped in both | 3/8 |
| More living matter than the silent arm | 3/8 |
| All five in the same environment | **0/8** |

The target was six environments. Late living matter averaged 351.61 units with active rules and 354.02 with the motor silenced. The live-minus-silent difference ranged from −11.07 to +7.57. In a separate [competition](data/60-contest.jsonl) we assigned outward and silent settings to matched residents and reversed their positions. Outward beat silent on second-generation and deeper living matter per assigned cell in just 3 of 16 placements with stripping, and never in both placements of the same environment. These short contests test an assigned setting in a particular neighbourhood. They cannot answer whether a rare lineage can invade a settled population.

## What a connection buys

* In [Lace](rounds/51.md), a mutual contact could form an extra spring. Cells in mixed-family groups accounted for 51–62% of late samples. Of 785 cross-family joins with full follow-up, 377 lasted half a day. Just 19 had open pores at both ends at contact. The tank lost living mass against free chains in all four comparisons. Each join used a socket that could have supported growth.
* [Second bite](rounds/52.md) gave a neighbour a chance to recover some wasted fuel. Mass rose and births fell against discarding the residue in all four environments. Actual yield lagged the expectation from randomly reassigning chemistry within the same link count. There was no persuasive sign of complementary partners.
* [Spill](rounds/53.md) let a crowded cell replace its longest link with a bud. Eighteen of 27 breaks opened a loop. Nine released a separate piece and four of those pieces contained a cell that budded within two days. The pieces could reattach. In [Sutures](rounds/54.md), only two cross-family joins maintained by traffic lasted half a day. We retired contact joining from the subsequent tests. Ordinary growth links and costly transfer remained.

## What persisted overnight?

The [96-day watch](plates/sixth-watch.mp4) is a short window into one additional simulation. It ended with 98 cells from six of the original 24 family labels. Across the run, 72 + 2,132 births − 2,106 deaths = 98. The deepest recorded descent line reached generation 35. The final 24 days had 537 births, 527 deaths and two previously unseen spring trees in the daily samples. A fragment can give a new tree immediately. A new tree need never be rebuilt.

The eight main tanks retained 7–11 labels each. They averaged 6.35 distinct tree shapes in a daily snapshot in the first quarter and 6.16 in the last. Inherited motor signs could also pass unchanged over two births when silenced. We observed persistence and physical interaction. These records leave stable niches, adaptive propulsion, autonomous reproduction and expanding anatomical diversity unresolved.

## Looking back at Shallows

| Question | [Shallows](../shallows/day.png) | [Daybreak](plates/fifth-watch.jpg) | [Sounding](plates/sixth-watch.jpg) |
|---|---|---|---|
| Can I recognize an inhabitant at a glance? | Strongly contrasting scales and silhouettes | Repeated cellular beads | A continuous outline follows real links. Forks and crescents read better close up, but most still share an oval and two fans |
| What can I see happen? | Schools, pursuit and grazing | Capture, branching and regrowth | A tip can pull its neighbours and a collision can change which tip buds. The ledger resolves direction when bodies overlap |
| Does the water feel inhabited? | Plant beds and several depth bands | Midwater repopulated | Upper-half samples span 50.9–53.1% across the eight live tanks. The outer 512 units still account for 45.8–51.5% |

The water and coral are visually rewarding. The plants, size hierarchy and recognizable inhabitants of Shallows remain the biggest experiential gap. Colour shows chemistry. Fins, highlights and wakes interpret state. The coral is scenery. A viewer cannot identify ancestry or infer a selective advantage from the rendering.

## What we still supply

The simulation starts with 24 linked triplets of the same kind. No routine scores, steers or reproduces a whole connected group. The update does supply bounded cells, three sockets, springs, a cell growth rule, mutation steps, an uptake radius, charge conversion, maintenance, death, a meal-triggered burst, light history and an impact rule. Each bud costs three matter units and 30 fuel before sharing the remaining fuel. Fields drive the water externally. Matter and stored energy are checked every step, while the mechanics omit a complete fluid recoil and kinetic-energy account.

**Correction.** An independent review found that estimating a previous position by subtracting velocity could misclassify impacts at clipped walls. Both impact studies now use actual previous coordinates. We repeated all affected runs, replaced the films and withdrew the earlier timing example. A preliminary paired competition win disappeared. The finite step, edge concentration and serial handling of simultaneous contacts remain limitations.

## Next experiment

First separate effects of the glass from the value of moving. Pair the current wall treatment with a short-range repulsion, add passive tracers, and report interior and boundary impacts separately. Then concentrate the same circulating matter into rooted, grazeable patches. Compare against identical production dispersed into the current, retaining a silent control and measuring actual uptake. Let growth and depletion determine the patch shapes. Avoid assigning a grazer or a swimming goal.

The next anatomical test should ask whether a difference between the ends of a chain changes capture, survives complete material turnover, and remains recognizable in an uncoloured view. A convincing advantage would survive reversed starting placements, fresh environments and a period without new edits. If the advantage vanishes when the wall or placement changes, follow that failure first.
