# Haven · What did the builder leave behind?

**In these tanks a local change to the water preferentially helped the builder's descendants.** The cleanest example is seed 903. A 13-link structure arose from loose grains. It broke apart at tick 4,162. Two replays then built the same 13 links from fresh material. When the second replay lost the shelter left by the original, one vertical contact broke at tick 4,261. Only the sheltered line passed on its complete architecture. Removing just the wear protection was sufficient to lose that handoff.

The most important negative result was that **small loops still won per grain**. We found a reason for particular arrangements to persist under stress. We did not observe a sustained trend towards more elaborate arrangements.

## 1 · Did the builder's own line benefit?

Two stacks shared 2,400 grains in one tank. Their labels 22 and 33 describe the spacing between bridges on the middle rings. Each started with four six-grain rings and three vertical links. There was no triggered release in this test. Three-contact sites continuously altered the water in all active arms. Light, heat and current kept changing.

After the exact original stack discharged, a fork lost only the water deposits sent by its six junctions, including those still travelling. Its outgoing electrical signal, released grains, all competing structures and their deposits remained in place. Only the observer used source information to remove a treatment. Every other release followed the same physical rules. [Plan and amendments](PLAN.md) · [Independent reruns](race.jsonl) · [Shared-state forks](forks.jsonl)

| 96 paired seeds · 460 ticks | Intact initial releases / 192 | Exact direct successors | Per starting stack | Founders with a second handoff |
|---|---:|---:|---:|---:|
| Wake, ordinary wear | 179 | 167 | 0.870 | 111 |
| Added shear, bare | 85 | 49 | 0.255 | 24 |
| Added shear, shelter | 95 | 72 | 0.375 | 44 |
| Added shear, all four effects | 96 | 53 | 0.276 | 28 |

A release can have more than one exact successor. Count failed founders as zero. A successor must discharge completely with a single source for every link, a disjoint set of grain IDs and the original graph translated four steps along one of six headings. More than 44 ticks must pass. A second handoff must also exclude grains from the first builder. No sorting by survival or by a favourable tide.

**The causal comparison.** Of the 72 direct successors under shelter, 61 remained on balance when each line separately lost its own deposits. At the level of time and location, 15 baseline discharges disappeared and four appeared. A shift in timing counts once each way. Neither rival's direct discharges changed in the corresponding opposite-arm comparisons. The net effect was seven for 22 and four for 33. Eleven seed pairs favoured the intact treatment and none favoured erasure by net count. Net own minus rival benefit was 0.057 direct successors per starting founder, with a paired 95% bootstrap interval of 0.026–0.094. At the next handoff, own loss was nine and rival loss one, a net 0.042 per founder (0.010–0.078).

There were only 95 opportunities to erase a fully intact founder. No competitor had already produced a direct successor at erasure. In 51 of these forks the rival never discharged intact in the baseline. Six of the eleven net losses came from this group. In the 22 tanks where **both** founders discharged intact, the 44 erasures cost five successors on balance (seven lost, two gained) out of 37 direct successes, with zero rival changes. These are descriptive subgroups. The whole-seed analysis includes all starting failures. The rival is a specific other line. Effects on other occupants or fragment releases are possible.

- Moving the same 307,920 field units seven sites instead of deleting them cost ten net direct successors versus zero for the rivals.
- Clearing all 24 founder sites also removed five units from temporary junctions. The net result stayed at eleven. Separating the cooling random keys from binding and giving individual grains separate cooling draws also retained the result.
- Relative to stressed bare water, shelter added 0.120 direct successors per founder (0.073–0.167). This comparison includes improved founder survival. Erasure isolates the part of the effect that survives the builder.
- All four effects together reduced total complete releases from 2,081 under shelter to 1,628. Better access to material can also interfere with turnover.

## 2 · Is proximity enough?

The [prepared-water comparison](garden.jsonl) isolates geometry. Each of 144 seeds supplied both incoming shapes. Both occupied exactly the same sites. Only two of six junctions coincided. The same signal for a given recipient was tested in each water treatment. Both writers supplied 960 units. The trigger, rotating orientation, exposure, transport and follow-up were fixed before comparison. The broad plume covered distances two through six. The original signal travelled four.

| Water at the destination | 22 successes / 144 | 33 successes / 144 | Total / 288 | Ever assembled intact | Complete new releases anywhere |
|---|---:|---:|---:|---:|---:|
| Matching shelter | 132 | 135 | 267 | 281 | 763 |
| Rival shelter | 93 | 110 | 203 | 281 | 837 |
| Same shelter rotated 60° | 107 | 98 | 205 | 282 | 847 |
| Matching shelter displaced | 67 | 82 | 149 | 281 | 921 |
| Bare | 67 | 82 | 149 | 281 | 919 |
| Matching without added shear | 131 | 134 | 265 | 280 | 740 |
| Rival without added shear | 132 | 133 | 265 | 280 | 740 |
| Bare without added shear | 131 | 133 | 264 | 280 | 739 |
| Matching with outgoing signal muted | 0 | 0 | 0 | 0 | 247 |

**Construction was seldom the bottleneck.** In all three primary arms, the target formed intact 281 times. The remaining challenge was staying intact long enough to send a complete signal. Of 288 paired opportunities, 65 succeeded only in matching shelter and one only in rival shelter. The mean of the reciprocal contrasts was +22.2 percentage points (17.4–27.1). The two directions were +27.1 and +17.4 points. Against bare water the mean gain was +41.0 points (34.7–47.6). All intervals here and above resample whole seed rows 10,000 times with seed 1771. They measure variation within these rules, excluding uncertainty about the model itself.

Both writers had the same mean raw peak of 37.33 units. After local saturation, matching shelter covered 100% of the six target junctions' capacity and rival shelter 52.7%. Rotating the field preserved its histogram but covered 44.1%. The effect is spatial fit. An unrelated structure at the same sites with the same timing gets exactly the same treatment. The tank never consults kinship.

Narrow plumes sent to distances three, four and five gave respectively 149, 267 and 150 matching successes, versus 156, 178 and 154 for the rival. The broad plume is less selective than a perfectly aimed one. A plume that misses can favour the rival. The additional vertical hazard of 144 per 65,536 per tick is a deliberate model assumption. Removing it erased the average fit advantage.

| Effect alone or combined | Matching successes | Rival successes | Matching free grains per junction | Fraction of junction observations empty |
|---|---:|---:|---:|---:|
| Bare | 149 | — | 1.49 | 2.01% |
| Shelter | 267 | 203 | 1.49 | 1.98% |
| Redirect a moving grain | 150 | 151 | 4.06 | 0.69% |
| Retain a moving grain | 148 | 148 | 3.59 | 1.36% |
| Suppress uncharged growth | 149 | 150 | 1.49 | 2.01% |
| All four | 270 | 203 | 5.84 | 0.59% |

Stock was sampled at six junctions on ticks 5–44. Empty means neither bound nor free material there. Extra stock alone hardly helped in this water. Of all complete new releases, 282 under matching shelter, 289 under rival shelter and 290 under bare water lacked a verified path to the donor. This category includes mixed and unknown origins. It cannot be counted as stranger reproduction.

## 3 · Can this happen without planting a structure?

For 7,200 ticks the [first 12 seeds](long.jsonl) and [12 more seeds](replication.jsonl) began with loose grains only. A chain is three complete events of at least three links each, with exact translations, 45–210 ticks between discharges, exclusive attribution and pairwise disjoint grain IDs. A sequence of four can contribute two overlapping triples. Windows are by last event. A single large release is a much weaker test.

| Water | Triples in successive 2,400-tick windows | Largest release / largest inherited shape | Repeat windows | Repeat maxima |
|---|---:|---:|---:|---:|
| Wake | 8 / 6 / 3 | 182 / 11 | 12 / 4 / 7 | 197 / 10 |
| Bare added shear | 4 / 3 / 1 | 141 / 9 | 4 / 2 / 0 | 123 / 6 |
| Shelter | 4 / 0 / 3 | 194 / 9 | 2 / 3 / 1 | 152 / 10 |
| All four | 7 / 8 / 5 | 275 / 16 | 8 / 7 / 3 | 459 / 7 |

Shelter alone did poorly here. Combined effects yielded 38 triples in 24 tanks, compared with 14 under bare shear and 40 in ordinary Wake. The largest inherited shape fell from 16 to seven on the repeat. Large connected structures appeared, yet their entire architecture seldom carried on. Under all effects total qualifying discharges in the first set fell from 1,866 to 688 per window. In the repeat they fell from 1,899 to 732. More activity in the water would be a poor proxy for cumulative evolution.

**Follow-up on actual natural handoffs.** For every unique adjacent pair in the combined-treatment triples we replayed the successful run and removed only the deposits emitted after the source's last link formed. We left earlier deposits untouched. [Fork outcomes](wild.jsonl) · [All 16 combinations of effects for selected events](channels.jsonl)

- There were 35 distinct handoffs in the first set and 33 in the repeat. Only 12 and six respectively had deposits from a junction during the intact interval. Fifty had none. Among the 18 with deposits, three lost the handoff, two changed its timing, and 13 kept the same tick.
- In seed 902 at 3,261, removing just protection against spontaneous contacts broke a seven-link handoff. In seed 903 at 4,162 it was removing shelter that broke the 13-link handoff.
- In seed 904 at 6,143 the 16-link shape discharged again at 6,274. Removing both flow effects delayed that release to 6,279. Removing either alone left its timing intact. In the repeat, seed 922 at 1,048 needed both retention and diversion for a seven-link handoff. Removing either alone lost it.

These were selected successes. These forks show examples of causal necessity within one local history. They cannot estimate the average benefit in unplanted water, identify any intention, or establish that the same shape is favoured across climates.

## 4 · Does complexity pay?

A six-grain ring writes no field while alone. In competition with that ring the 24-grain stack produced 23 exact successors under bare shear, 30 with shelter, 24 with all effects and 90 in ordinary Wake. The ring produced 61, 58, 58 and 55. With shelter that is 0.313 versus 0.604 per founder and 0.013 versus 0.101 per starting grain. Sixteen stacks and 30 rings made a second handoff. The stack improved in absolute terms while the smaller structure retained a large efficiency advantage.

The field is a prescribed response to occupancy with a finite lifetime. Its units measure exposure and do not debit an energy account. The electrical rule that carries geometry already existed in Wake. A strict attribution test also becomes harder with more contacts. This experiment establishes conditional ecological inheritance. It leaves the origin of that signalling mechanism, the energetic cost of construction and sustained selection for complexity open.

**Next experiment.** Let each physically sheltered junction spend part of its existing charge on extending the local field. Make that expenditure compete with firing. Run at mixed shear strengths and measure whether any configurations retain more *second* handoffs per grain and per charge than simpler rivals. Track the arrangements that arise without planting. The decisive observation would be an expensive construction that changes where the next one can survive, repeatedly, under conditions in which a cheap loop cannot do the same.
