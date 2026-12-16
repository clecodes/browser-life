# Fledge · Can a released product build again?

**The planned test did not establish a benefit of local commitment.** At least one simultaneous lower limit was zero or negative.

128 matched seeds (33001–33128), five policies and 38,400 ticks per world. Local waits for both original facing contacts to be absent while the new bond survives. Immediate commits at formation. Timer uses age and bath phase. Mature waits for all connecting paths to the original pair to vanish. Silent uses the local cue and lets the old rule set construction deadlines.

## Products followed for 384 ticks

Each distinct verified product released in ticks 19,201–38,016 enters once. It succeeds once if its own two continuous bonds guide a new disjoint product that is released within 384 ticks. Both new bonds must form after the first release. The criterion is independent of commitment.

The first five numeric columns are totals. **Active** counts worlds with a success. **Empty** counts worlds without eligible products. **Chance** averages each world’s success fraction with zeros for empty cohorts. **Again** averages its success count over every world. The policies can change which products qualify, so this comparison cannot establish an effect on the same individual.

| Policy | Late releases | Cohort | Successes | Active | Empty | Chance | Again per world |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| local | 36334 | 35616 | 148 | 88 | 0 | 0.411% | 1.156 |
| immediate | 40485 | 39635 | 197 | 103 | 0 | 0.494% | 1.539 |
| timer | 40486 | 39650 | 191 | 99 | 0 | 0.480% | 1.492 |
| mature | 37667 | 36892 | 164 | 88 | 0 | 0.445% | 1.281 |
| silent | 38836 | 38078 | 190 | 95 | 0 | 0.497% | 1.484 |

## Four planned comparisons

Local minus each control. Chance uses differences of fractions. Again uses successes per world. We resampled the same whole matched seeds 10,000 times, retaining zeros. The simultaneous 95% intervals use Bonferroni nearest ranks 63 and 9,938. The ordinary 95% intervals are descriptive.

| Control | Measure | Difference | Paired 95% | Simultaneous 95% |
| --- | ---: | ---: | ---: | ---: |
| immediate | chance | -0.00083 | [-0.00178, 0.00012] | [-0.00202, 0.00041] |
| timer | chance | -0.00069 | [-0.00166, 0.00029] | [-0.00195, 0.00054] |
| immediate | again | -0.38281 | [-0.66406, -0.10156] | [-0.73438, -0.01563] |
| timer | again | -0.33594 | [-0.61719, -0.04688] | [-0.71094, 0.02344] |

A benefit requires all four simultaneous lower limits above zero, successful timer matching, no empty cohorts and at least 32 worlds with a success under each of local, immediate and timer. Against immediate the upper limit of -0.01563 excludes a gain of at least half a success per world. Against timer the upper limit of 0.02344 excludes a gain of at least half a success per world. Rhythm’s variance suggested that individual contrasts could resolve roughly 40–50% relative gains. Smaller effects can remain unresolved.

## Does the timer match?

The timer passed all nine limits. Acceptance pools commitments over proposals. Each age row pools commitments up to and including that age over all commitments. Differences are local minus timer. Limits apply to absolute differences, including equality. A dash marks an undefined ratio.

| Measure | Local | Timer | Difference | Limit | Match |
| --- | ---: | ---: | ---: | ---: | ---: |
| Committed / proposed | 0.81798 | 0.81701 | 0.00097 | 0.03 | Yes |
| By age 8 | 0.13011 | 0.13061 | -0.00051 | 0.05 | Yes |
| By age 16 | 0.26182 | 0.26091 | 0.00092 | 0.05 | Yes |
| By age 24 | 0.45470 | 0.45381 | 0.00089 | 0.05 | Yes |
| By age 32 | 0.53620 | 0.53491 | 0.00129 | 0.05 | Yes |
| By age 48 | 0.69738 | 0.69695 | 0.00042 | 0.05 | Yes |
| By age 64 | 0.81894 | 0.81916 | -0.00021 | 0.05 | Yes |
| By age 96 | 0.93476 | 0.93381 | 0.00095 | 0.05 | Yes |
| By age 192 | 1.00000 | 1.00000 | -8.617e-7 | 0.05 | Yes |

The timer was calibrated on separate development worlds. Matching marginal rates and delays leaves possible differences by proposed code, topology, donor, bath phase and survival.

### Development worlds

The following local runs supplied the age and phase hazards. Their spread shows the variation across the 12 training seeds. The paired intervals above hold this fitted timer fixed.

| Seed | Proposed | Committed | Committed share | Mean wait in ticks |
| --- | ---: | ---: | ---: | ---: |
| 1 | 10865 | 8916 | 82.062% | 37.90 |
| 2 | 11025 | 9068 | 82.249% | 37.34 |
| 3 | 11204 | 9072 | 80.971% | 39.90 |
| 4 | 11114 | 9076 | 81.663% | 40.08 |
| 5 | 11272 | 9235 | 81.929% | 39.95 |
| 6 | 11176 | 9106 | 81.478% | 40.28 |
| 7 | 10679 | 8871 | 83.070% | 37.30 |
| 8 | 10906 | 9043 | 82.918% | 37.13 |
| 9 | 11138 | 9049 | 81.244% | 38.56 |
| 10 | 10963 | 8941 | 81.556% | 37.68 |
| 11 | 11184 | 9111 | 81.465% | 39.75 |
| 12 | 11418 | 9276 | 81.240% | 39.30 |

## Which proposals survived?

Panel totals. A commitment is a write. Loss means that the new bond broke first. Open proposals remained undecided at the end. The lost share uses all proposals. Mean wait uses only commitments. All proposal and charge ledgers balanced.

| Policy | Proposed | Committed | Lost | Open | Committed share | Lost share | Mean wait |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| local | 1418699 | 1160468 | 258202 | 29 | 81.798% | 18.200% | 38.64 |
| immediate | 1453309 | 1453309 | 0 | 0 | 100.000% | 0.000% | 0.00 |
| timer | 1452603 | 1186793 | 265766 | 44 | 81.701% | 18.296% | 38.74 |
| mature | 1427935 | 1104897 | 322985 | 53 | 77.377% | 22.619% | 48.93 |
| silent | 1437299 | 1172045 | 265228 | 26 | 81.545% | 18.453% | 39.26 |

Each cell below gives commitments over proposals for the proposed code, then its retention rate. The code number is H + 2R + 4L. These bits stand for hold, retry and release. One selects the longer setting.

| Code | local | immediate | timer | mature | silent |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0 | 220291/261658 (84.190%) | 182500/182500 (100.000%) | 145801/178509 (81.677%) | 185919/235032 (79.104%) | 142690/170271 (83.802%) |
| 1 | 202967/241144 (84.168%) | 169516/169516 (100.000%) | 144992/177835 (81.532%) | 176660/223675 (78.981%) | 148075/176835 (83.736%) |
| 2 | 82360/97915 (84.114%) | 61141/61141 (100.000%) | 58081/71336 (81.419%) | 74588/94196 (79.184%) | 57153/68214 (83.785%) |
| 3 | 87185/103400 (84.318%) | 63980/63980 (100.000%) | 60281/73870 (81.604%) | 71771/90470 (79.331%) | 60013/71503 (83.931%) |
| 4 | 206147/259543 (79.427%) | 368049/368049 (100.000%) | 288317/352736 (81.737%) | 217810/287007 (75.890%) | 292193/363522 (80.378%) |
| 5 | 194469/244649 (79.489%) | 369706/369706 (100.000%) | 271878/332782 (81.699%) | 206109/271259 (75.982%) | 269967/336554 (80.215%) |
| 6 | 82099/103404 (79.396%) | 119944/119944 (100.000%) | 110617/135190 (81.823%) | 85301/112150 (76.060%) | 100211/124171 (80.704%) |
| 7 | 84950/106986 (79.403%) | 118473/118473 (100.000%) | 106826/130345 (81.956%) | 86739/114146 (75.990%) | 101743/126229 (80.602%) |

Commitments by phase of the 192-tick bath cycle. Each phase spans 24 ticks.

| Policy | Phase 0 | Phase 1 | Phase 2 | Phase 3 | Phase 4 | Phase 5 | Phase 6 | Phase 7 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| local | 5449 | 44897 | 86049 | 108930 | 119714 | 144354 | 617354 | 33721 |
| immediate | 159760 | 206014 | 225752 | 244302 | 262812 | 271285 | 50563 | 32821 |
| timer | 5647 | 47165 | 85769 | 110089 | 123315 | 147156 | 634268 | 33384 |
| mature | 2913 | 25418 | 48473 | 60284 | 64686 | 77816 | 773653 | 51654 |
| silent | 4331 | 44780 | 88504 | 105456 | 113230 | 143145 | 638914 | 33685 |

## Transmission and release

Pending donations count occasions when a provisional port supplied its resident rule. Back donations went to the original template grains. **Both committed** counts late verified releases with both proposals committed by release. **Both earlier** requires both commitments strictly before release. **Continued** counts late serial releases whose source donated both committed proposals, even if the receiving codes mutated. Matching values alone would not establish that history.

| Policy | Pending donations | Back donations | Late releases | Both committed | Both earlier | Late serial | Continued | Source reuse |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| local | 174002 | 173156 | 36334 | 36334 | 18327 | 159 | 159 | 133 |
| immediate | 0 | 0 | 40485 | 40485 | 40485 | 214 | 214 | 166 |
| timer | 168731 | 163902 | 40486 | 28581 | 26230 | 220 | 218 | 144 |
| mature | 206609 | 203794 | 37667 | 37667 | 56 | 178 | 178 | 156 |
| silent | 183495 | 182640 | 38836 | 38836 | 19030 | 206 | 206 | 160 |

## Exploratory outcomes

Means per world except maximum depth. Early and late cover equal 19,200-tick halves. Serial counts all verified repeat releases, including multiple products per source and lines started before the midpoint. Efficiency divides the late serial count by late absorbed sunlight in millions. Source reuse counts a source building a separate product again.

| Policy | Early releases | Late releases | Early serial | Late serial | Efficiency | Mean depth | Max depth |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| local | 317.867 | 283.859 | 1.969 | 1.242 | 0.272 | 1.969 | 3 |
| immediate | 333.555 | 316.289 | 2.156 | 1.672 | 0.369 | 2.000 | 3 |
| timer | 331.336 | 316.297 | 2.141 | 1.719 | 0.379 | 1.984 | 2 |
| mature | 323.688 | 294.273 | 2.148 | 1.391 | 0.306 | 1.992 | 3 |
| silent | 315.945 | 303.406 | 2.078 | 1.609 | 0.355 | 1.977 | 3 |

Mean terminal shares of long holds (H), late retries (R) and late loosening (L), alongside cumulative construction spending and late absorbed sunlight.

| Policy | Long H | Long R | Long L | Timing cost | Late dose |
| --- | ---: | ---: | ---: | ---: | ---: |
| local | 0.4843 | 0.1711 | 0.4700 | 2327447.0234 | 4561948.4922 |
| immediate | 0.4948 | 0.1375 | 0.7354 | 2261266.5000 | 4532271.6953 |
| timer | 0.5017 | 0.1682 | 0.7123 | 2265575.3594 | 4530790.6719 |
| mature | 0.4728 | 0.1756 | 0.5493 | 2309785.4219 | 4550268.3594 |
| silent | 0.4919 | 0.1532 | 0.7439 | 2276165.5078 | 4532385.1016 |

Local minus each policy, with ordinary paired 95% intervals. These additional comparisons are exploratory.

| Control | Measure | Difference | Paired 95% |
| --- | ---: | ---: | ---: |
| immediate | serial | -0.42969 | [-0.71875, -0.14063] |
| immediate | efficiency | -0.09660 | [-0.15953, -0.03350] |
| immediate | exact | -32.42969 | [-39.12500, -25.74219] |
| immediate | depth | -0.03125 | [-0.09375, 0.02344] |
| timer | serial | -0.47656 | [-0.78125, -0.17188] |
| timer | efficiency | -0.10703 | [-0.17392, -0.04070] |
| timer | exact | -32.43750 | [-38.50000, -26.42188] |
| timer | depth | -0.01563 | [-0.06250, 0.02344] |
| mature | chance | -0.00034 | [-0.00134, 0.00067] |
| mature | again | -0.12500 | [-0.41406, 0.15625] |
| mature | serial | -0.14844 | [-0.43750, 0.14844] |
| mature | efficiency | -0.03325 | [-0.09708, 0.03164] |
| mature | exact | -10.41406 | [-16.49219, -4.50781] |
| mature | depth | -0.02344 | [-0.07031, 0.02344] |
| silent | chance | -0.00085 | [-0.00191, 0.00019] |
| silent | again | -0.32813 | [-0.64844, -0.01563] |
| silent | serial | -0.36719 | [-0.68750, -0.04688] |
| silent | efficiency | -0.08312 | [-0.15425, -0.01320] |
| silent | exact | -19.54688 | [-25.72656, -13.39844] |
| silent | depth | -0.00781 | [-0.06250, 0.04688] |
