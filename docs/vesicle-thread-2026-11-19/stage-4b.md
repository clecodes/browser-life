# Vesicle world, stage 4 rung 2: does cluster size matter? (2026-11-20)

## In short

- Rung 1 showed clumps but no selection on glue and no cluster life cycle. This rung tried the direct fix: grazing heavy enough to
  be a main cause of death, a refuge that grows with cluster size, and ties that can snap so clusters split into multi-cell pieces.
- **A refuge for tied cells decides the competition, and that is the advantage built in by hand.** With founders alternating glue 0
  and glue 255 and mutation off, the glue-255 families take the whole dish in 8 of 8 seeds under the flat refuge and under the
  size-scaled refuge. Glue 0 is never tied, so never spared. The speed of takeover is about what the wound sparing would give.
- **Scaling the refuge with cluster size changed nothing** against the flat refuge: same cluster sizes, same share of two-piece
  splits, same rate of offspring clusters (about 23%).
- **Snapping ties made things worse**: smaller clusters, fewer offspring clusters (18%), two dishes extinct and one won by glue 0.
- **Ties alone do not help under heavy grazing** (1 of 8 seeds won by glue 255; 4 dishes extinct).
- **Both cluster-level bars fail.** By the letter the stop condition does not fire, because the size-refuge arm wins the
  competition; in substance it does. Bodies by sister ties are not supported, and this line is paused.
- Frame: `ties-graze-16x-s1-t050000.png` (16x dish, size refuge plus snap, 50k steps: thickets on the light patches, coloured
  clusters of 2 to 5 cells, grey singles). That dish falls from 169 live cells at 50k to 3 at 250k.

## Rules as built (all off by default; every earlier pin unchanged)

- **Grazing rate** (`--graze N`, runner only): sets the wild weather to one burst per N ring-steps (default 100000).
- **Size-scaled refuge** (`--refuge-size K`, runner side, in `Weather`, on its own generator): when the weather picks a ring in a
  tie cluster of n rings (n > 1), it is spared with probability 1 - n^(-K); a spared pick is wasted. With K = 1: pair 0.5, three
  0.67, four 0.75, eight 0.875. An untied ring is never spared. Exclusive with the flat `--refuge P`. n counts rings, live or not.
- **Tie snap** (kernel option `tieSnap`, `--tie-snap H`, own random stream seeded from the run seed): each step each tie ends with
  probability H times the number of other ties held by its two rings. A lone pair never snaps; the middle of a chain snaps
  fastest. Fixed rule, no gene.
- **Measures** (`experiments/vesicle/clusters.ts --rung2`, streaming): share of live cells in glue-255 families; share of splits
  leaving two pieces of 2+ (in rings, as `ties.tsv` logs them); cluster sizes in live cells; and the offspring measure (a cluster
  of 5+ live cells that 20,000 steps later has two or more clusters of 3+ in which a strict majority of live cells descend from
  it). `experiments/vesicle/smoke.ts` prints live cells, wound share and split shares per run.

Sol 6.1 High reviewed the diff before the runs: one P1 (the snap shortcut capped the hazard for two ties joining the same two
rings; unreachable by sister-only ties but fixed), four P2 (snap stream not seeded from the run seed; `rung2` read columns by
fixed index; undocumented exclusions in the offspring measure; memory growth) and one P3, all fixed with tests.

## Tuning, and what was changed after the screen

A 100k-step screen of the inert twin in the 9x dish looked for grazing that is at least 30% of ring deaths while the population
keeps at least 40% of its ungrazed size. No rate met both:

| one burst per N ring-steps | population vs ungrazed | wound share of ring deaths |
|---|---|---|
| 40000 | 83% | 10% |
| 20000 | 60% | 18% |
| 14000 | 53% | 24-25% |
| 10000 | 37-40% | 28-30% |
| 5000 | 10-13% (under 13 cells) | 43-50% |

N = 10000 was chosen, missing both bars by a little. Snap H = 1e-4 was chosen by the stated rule on a one-seed screen. That screen
also showed about 30% two-piece splits without snap in this dish, so the cluster bars were reset before the runs to compare
against the flat-refuge arm in the same dish instead of rung 1's numbers. That reset was made after seeing the screen.

## Runs

Competition: wild 9x dish, founders alternating glue 0 and 255, mutation 0, 400,000 steps, seeds 1 to 8, `--graze 10000`.
Live means solute of 5 or more.

| arm | live cells at end, seeds 1-8 | dishes with no live cell left | mean live from 20k | seeds won by glue 255 | wound share of ring deaths |
|---|---|---|---|---|---|
| C-inert (glue carried, no ties) | 67, 2, 0, 0, 46, 22, 0, 26 | 3 | 24 | 4 of 8 (1 lost, 3 dead) | 27% |
| C-ties (ties, no refuge) | 0, 80, 6, 67, 0, 0, 36, 0 | 4 | 27 | 1 of 8 (3 lost, 4 dead) | 27-28% |
| C-flat (flat refuge 0.8) | 85, 132, 19, 110, 96, 75, 23, 135 | 0 | 63 | 8 of 8 | 13% |
| C-size (size refuge) | 137, 28, 49, 94, 106, 108, 25, 97 | 0 | 53-56 | 8 of 8 | 15% |
| C-full (size refuge + snap) | 74, 0, 130, 18, 22, 0, 92, 101 | 2 | 46 | 6 of 8 (1 lost, 1 dead) | 19-20% |

"Won" means the glue-255 share of live cells over the last 100k steps is above 0.5; it is 1.00 or 0.00 in most seeds, because one
founder family takes each dish (exceptions: 0.16 in C-full seed 1, 0.05 in C-ties seed 2).

Cluster level, pooled over seeds and censuses from 20k:

| arm | share of live cells in a cluster | of clustered cells, share in clusters of 4+ | splits leaving two pieces of 2+ (rings) | offspring measure at 20k |
|---|---|---|---|---|
| C-ties | 0.25 | 0.40 | 23-24% | 12.6% (21 of 167) |
| C-flat | 0.71 | 0.47-0.48 | 27.5% | 22.8% (294 of 1290) |
| C-size | 0.69 | 0.49 | 28.5% | 23.3% (266 of 1144) |
| C-full | 0.55 | 0.27-0.29 | 26.3% | 17.8% (62 of 348) |

Evolving pair (wild 4x, founder glue 128, mutation 0.01, 1M steps, seeds 1 to 4): E-full ends with 0, 12, 26, 0 live cells and
the inert twin with 27, 0, 0, 0. No seed has both alive in the last 200k, so this pair says nothing about selection on glue. The
twin also gets no refuge (it has no ties), so the pair differs in survival as well as in glue.

## Answers to the bars

- **(a) Holds (13 live cells at the end in 7 of 8 seeds, every arm): fails.** C-inert 4, C-ties 3, C-flat 8, C-size 8, C-full 6.
  Grazing this heavy kills dishes; either refuge rescues them.
- **(b) Competition (7 or 8 of 8, and the inert arm must not): passes for C-size and C-flat, fails for C-full.** This is the
  hand-built advantage. The skeptic measured it: a tied ring is wounded at 1/n the rate of an untied one, as built; untied glue-0
  rings are wounded at the inert twin's rate; and the takeover slope in C-size (0.040 per 1000 steps on the logit share, steps 10k to 50k) is close to
  what the wound gap predicts (0.043, measured over 20k to 150k). That is compatible with sparing being the cause; it does not
  rule out other differences. With ties and no sparing the slope is 0.008, the same as the inert arm (0.009).
- **(c) Cluster level: fails.** Size scaling against flat: no difference in cluster size. Two-piece splits: C-full is 1 to 2
  points below the others, not 10 above. Offspring clusters: C-size 23.3%, 0.5 points above C-flat and under 25%; C-full lower.
  Repeated grow-then-split rounds exist but are rare (by the skeptic's count, two rounds in about 4% of large clusters in
  C-size and C-flat, 1% in C-full, none in C-ties). In C-size and C-flat about 96% of splits are a member dying; in C-full half
  are snaps. In 62 to 77% of the cases that count as a cluster leaving offspring (181 of 294, 186 of 266, 48 of 62), all the
  offspring clusters descend mostly from one member cell. Whether a cluster passes on anything of its own was not tested.
- **(d) Evolving pair: untestable** (see above).
- **(e) Stop (neither refuge arm wins the competition and both cluster bars fail): does not fire by the letter, fires in
  substance.** The only bar that passes is the one that was built in.

## Limits

- 8 seeds per competition arm, 4 per evolving arm, and a 16x showcase of one seed.
- The grazing target was missed: wounds are 27% of ring deaths in the inert arm and 13 to 20% in the refuge arms, because spared
  picks are wasted. The refuge arms therefore run a milder dish (40 to 61 wounds per million ring-steps against 100), and their
  better survival is a refuge effect on the whole dish.
- Same-seed runs across arms share founders and diverge only at the first tie or refuge draw, so arms are not independent.
- The split measure counts rings, dead ones included; the offspring measure counts a lineage at every census, so the spread
  across seeds (C-size 0.18 to 0.30) is the honest uncertainty, not the pooled count.
- The cluster bars were reset after a one-seed screen. Under the original bars (25% two-piece splits against rung 1's 9 to 14%)
  every arm with a refuge would have passed (ii) trivially and failed (iii).
- Not tried: a benefit of size other than sparing (shared food, shelter from dissolving), ties between non-sisters, a cost of
  being single other than grazing, or a heritable snap rate.

Data: `runs/vesicle/s4b/<arm>/s<seed>/`, the analyst's note `runs/vesicle/s4b/RESULT.md`, the skeptic's scripts in
`runs/vesicle/s4b/skeptic/`, the job list in `runs/vesicle/s4b/jobs.txt`.
