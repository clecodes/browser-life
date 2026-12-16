# Nacre · What survived replacement?

The key result was a change that travelled. **Moving one bridge on an already rebuilt structure changed the architecture of the next two assemblies.** The first charge pattern had already been erased at the time of the edit. At each transfer, all grains left the active world before any replacement grains entered.

The evidence is for a particular mechanism in a designed lattice. The experimenter supplied the changes of bath, the exposure and a large supply of fresh material. The unassisted water test below asks how much of the effect survives without deliberate exposure. See the [plan and amendments](PLAN.md), [rules and replay commands](README.md) and [research](RESEARCH.md).

## A test where counting pieces fails

The source came from Tidepool, seed 1 at tick 204. We kept its connectivity and placed the four rings in a vertical stack. The rival occupied **exactly the same sites**, with identical numbers of bonds, grains of each degree, vertical bridges, and saturated patches. On the two inner rings the distances along each rim between bridge sites were 2 and 2 for the source and 3 and 3 for the rival. A match requires the entire bonded graph to be isomorphic to the reference. A single unrelated bond is a miss.

The table gives whole-graph matches out of **64 paired seeds** per column, at the end of the second replacement. Both treatments for a given seed share stock placement, motion keys and pose schedule. The 128 observations comprise 64 pairs.

| Treatment | Source 22 | Rival 33 | Expected graph |
|---|---:|---:|---|
| Move the trace between chambers | 51 | 52 | Own |
| Same coordinates | 48 | 46 | Own |
| Shuffle charge by height and face type | 0 | 0 | Own |
| Erase all charge | 0 | 0 | Own |
| Let all charge expire | 0 | 0 | Own |
| Rotate just the band below the top ring once | 51 | 51 | Mixed 23 |

The planned score for transported traces was **(103 own − 0 rival) / 128 = 80.47 percentage points**. Both members recovered their distinct graphs in 51 of 64 pairs. One additional pair recovered only 33. The remaining 12 recovered neither. All 25 misses were unclassified. An independent NetworkX comparison agreed on all 3,328 graph scores across arms and passages.

The shuffle nearly eliminated assembly itself, with only 0.03 links on average after two replacements, as did erasure and expiry. Expiry is deterministically equivalent to erasure by the time fresh stock enters. The **one-band rotation** is more diagnostic. It kept the local structure of that band, changed its relation to the next band and yielded the predicted third arrangement. Both moved and twisted conditions averaged 26.8 links at that endpoint. Swapping just the field from 33 into the empty 22 arm reproduced the unswapped 33 arm's material arrays and trace at both endpoints on seeds 11–14. Two held-back three-ring arrangements also transmitted their single distinguishing gap, each in 53/64 cases after two replacements.

## Changing a replacement by hand

For 57 of 64 source runs, the first replacement produced the exact expected 27 edges in the transported pose. Seven were ineligible. We forked the eligible state **after** removing the charge and waiting 32 ticks. In one copy we moved just the top bridge one step, preserving occupancy, edge count and the distribution of degrees. In its twin we changed nothing. Then both wrote fresh traces. Both received identical new stock at each subsequent transfer.

| Endpoint | Edited 23 and untouched 22 in the same pair | Neither matched | Other pairs |
|---|---:|---:|---:|
| Second replacement | 50/57 | 7 | 0 |
| Third replacement | 45/57 | 12 | 0 |

The edit was deliberate. It shows how variation could be transmitted. No rule chooses the better of two assemblies here.

## How long does the memory last?

Exact full matches in each of the 64 runs per starting graph, without intervention or selection, sampled after each replacement.

| Source | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 22 | 57 | 51 | 46 | 41 | 36 | 29 | 28 | 24 | 20 | 18 | 13 | 12 |
| 33 | 58 | 52 | 45 | 40 | 35 | 30 | 26 | 22 | 16 | 16 | 11 | 9 |

Only **21/128** had the original graph at replacement 12. In one pair each tank had a shorter three-ring chain with its own gap. All other misses were unclassified. Every tank still had at least 18 links. A tank can look productive while its architectural information dwindles. Transport clipped some peripheral charge in five runs per donor by the end, none by the second replacement. All trials stayed in the denominator.

## What if no one prepares the original shape?

Start each world with loose grains. At tick 400 keep every link, including debris. Do two staged transfers in place from a clean substrate. The score changes here. Overlap counts an exact site pair. Precision divides it by the number of produced edges and recall by the number of source edges. Empty denominators score zero. Values below average the individual tank fractions over seeds 11–74.

| Receiver after two replacements | Mean recall | Mean precision | Entire link set recovered |
|---|---:|---:|---:|
| Standard | 69.2% | 99.7% | 0/64 |
| Standard, shuffled | 0% | 0% | 0/64 |
| Adjusted at glass | 89.1% | 98.8% | 7/64 |
| Adjusted at glass, shuffled | 0% | 0% | 0/64 |

With the standard threshold, 1,044 of 1,133 interior links returned and just **1 of 366** near the boundary. Wall sites lack neighbours. An exploratory rerun let the receivers require all *available* patches at the glass. This was a change after looking at the data, on the same seeds. The water preset deliberately shows a success, seed 59. Toggle wall adjustment to go from 36 links recovered to 29.

## What if no one primes the charge?

On 64 additional seeds (101–164), we removed the original tank contents immediately at tick 400, kept the clock and left the chamber empty for 16 ticks. Only the spontaneous patch field, or a control version, went on to influence fresh grains under ordinary open-water rules. No wall adjustment, saturation period or second wash. Marks can reflect contacts that were gone before tick 400. New links can themselves write marks.

| At the end of 160 fresh ticks | Links present | Old locations occupied again, of 1,327 | Old adjacent link pairs together, of 1,020 |
|---|---:|---:|---:|
| Intact marks | 1,735 | 859 | 618 |
| Shuffled marks | 450 | 13 | 2 |
| No marks | 449 | 13 | 2 |

An adjacent pair consists of two distinct edges meeting at a site. At least one such pair returned in 62 of 64 intact tanks and two shuffled tanks. These are pooled counts at one endpoint. Spatially coherent charge increases the amount of growth as well as the overlap. This comparison alone cannot separate those effects or prove serial inheritance. The three-bath experiment tests specificity and rewriting separately.

## Limits and the next test

The lattice supplies a fixed set of permissible contacts. The charge threshold strongly favours its own writers' neighbourhoods. A scalar on every face gives the environment substantial capacity to store geometry. The unsupported interval is a weak mechanical test because wear during those 32 ticks is only 2/65,536 per link per tick and binding is off. No freely growing shape has yet been shown to initiate its own serial transfers.

The next signal worth looking for is an **unprompted second rewrite**. In continuous water, record places where every original bond and its charge disappear. Ask whether the intervening structure predicts the connections of a third assembly. Compare matched patches with similar numbers of new contacts and different local geometry. This would put the burden of timing and maintenance on the assemblies themselves.
