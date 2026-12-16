# 12 · Rhythm

**Construction timing was inherited and shifted consistently. We could not show that it helped a released structure build again.** A one-tick retry became common even though a sixteen-tick retry produced more repeat releases on average when every port followed the same schedule.

[Open Rhythm](http://127.0.0.1:5339/rhythm/) · [Research and council](RESEARCH.md) · [Plan and pilot decisions](PLAN.md) · [Paired results](INFERENCE.md) · [Supplementary comparisons](COMPARISONS.md) · [Replay](../../REPLAY.md#12--rhythm)

## What changes hands

Each of 384 mobile grains carries a three-bit schedule on its east port. When a new horizontal bond forms opposite an older connected pair, the new western port can copy its facing template's timing rule. One in 32 such writes on average changes a single bit. The schedule survives the loss of a bond. Motion, contact and stored solar charge determine which rules get opportunities to travel. No strand, generation or measure of success enters those decisions.

| Action | Short | Long | Payment |
|---|---:|---:|---|
| Hold after a rail assists a join | 4 phases | 48 phases | 1 per movement phase held |
| Retry the same broken pair | 1 tick | 16 ticks | 32 up front, lost if the opportunity passes |
| Loosen a vertical contact | 24 ticks | 64 ticks | 8 for an eligible cut |

Other incident bonds can loosen the same contact, ordinary stress can break it, and a cut may leave other connections intact. Repair creates a new bond with a new birth time. The timers cannot choose an arbitrary schedule or sense the world clock.

A verified transfer requires a mixed three-grain sequence and an exact complement, two aligned bonds guided by the same continuously linked source, and an intact product completely disconnected from the source in the contact graph. Guidance describes geometry at formation. Some bonds could also have formed without that geometry. For a repeat, the released product itself must then template two new links on three more grains, all fresh within that line, and the new product must separate. The original source building twice is a different event.

## Did the changes help?

The [plan reviews](plan-sol.md) and [second opinion](plan-opus.md) led to an unconditional count per world, full follow-up for a separate chance estimate and an activity requirement. Early pilots were sparse. Development seeds 1–10 led us to extend all policies to 38,400 ticks and move the short release setting from 8 to 24 before testing. No held-out seeds informed these changes.

We ran 32 matched blocks of 17 policies each, 544 runs and 20,889,600 ticks. All material checks passed and every charge ledger balanced. The table counts repeat releases in the second half across seeds 32001–32032. Differences are per world, with simultaneous 95% bootstrap intervals for the three planned comparisons. All arms cleared the minimum activity requirement.

| Policy | Late repeats | Worlds with repeats | Evolving minus comparison per world |
|---|---:|---:|---:|
| Inherit from template with mutation | 56 | 24 | — |
| Inherit from a random port with mutation | 42 | 23 | +0.44 [−0.47, +1.38] |
| Shuffle the inherited schedules every 192 ticks | 66 | 27 | −0.31 [−1.28, +0.72] |
| Keep the original mixed schedules fixed | 53 | 25 | +0.09 [−0.81, +1.03] |

All intervals include zero. Improvements and losses remain plausible. The evolving worlds had 65 early repeats and 56 late, with no line exceeding two transfers. They produced 10,232 verified late releases. Among the 10,039 products released early enough for a full 384-tick follow-up, 49 built again within that period. The average within-world chance was **0.47%** against **0.50%** with frozen founders. This measure differs from the main count because it fixes the follow-up time, restricts cohort entry and credits each product once. Entry itself depends on the rules.

There was no clear gain per unit of absorbed sunlight against the three controls. Moving only the final distribution of schedules into fresh tanks and freezing it there produced 54 late repeats against 45 for random-donor distributions and 46 for the original mixture. The transfer test also failed. The earlier Relay rules under the same extended horizon delivered 99 repeats, more than any timed policy. That exploratory comparison changes multiple mechanisms at once.

## What spread?

- Fast repair rose from 50% to **85.1%** of ports, reaching a majority in all 32 worlds. Slow release rose to **71.3%**, a majority in 30. Both movements also passed the comparison with random donors and the accounting of changes before mutation. The long hold ended at 50.5%, with no clear direction.
- Copying without mutation pushed the same two settings further, to 95.8% fast repair and 81.0% slow release. The eight schedules were present at the start. The shift can occur entirely from existing variation.
- We replayed all evolving and random-donor worlds. An [additional observer](lines.ts) checked port values, bond births, grain identities and graph separation at release. Both timing codes matched across three generations for 46 of 56 late repeats with inheritance and 0 of 42 with random donors. Direct copying makes agreement likely. It establishes continuity in those histories without showing that the codes caused their success.

The most informative disagreement concerns repair. Evolving ports restored **329,944** bonds across the full runs. The strongest supplied schedule by late repeat count, **011**, restored **43,155**. It held for 4 phases, retried after 16 ticks and loosened contacts at 64. It produced **94** late repeats and 0.68 repeats per million late solar units against 0.39 for evolution. The simultaneous interval for evolving minus 011 on efficiency was [−0.57, −0.03] across the family of eight fixed comparisons.

Averaging over the four matched settings of the other two bits in uniform tanks, a slower retry added 0.48 late repeats per world [0.20, 0.79]. Longer holds reduced counts and longer waits before release increased them. These exploratory intervals are unadjusted. The retry comparison for the chance per released product still includes zero. The fixed comparisons do not isolate what would happen if just one port changed its schedule among competitors.

## Watch the handoffs

- **Worked example**, seed 8. ABB guides BAA. Compare the [first dock](../../evidence/r12-first.png) at 126 and [separation](../../evidence/r12-middle.png) at 145. BAA then guides fresh ABB at [303](../../evidence/r12.png), which [separates at 338](../../evidence/r12-late.png). The [end view](../../evidence/r12-end.png) shows the timing mix over the full run.
- **Two repairs**, seed 2. The two [paid retries](../../evidence/r12-repair.png) restored links at 8,376 and 8,380. Separation followed at 8,416.
- **Mutation**, seed 7. Select **Rung test**. At 8,952 the [mutated schedule](../../evidence/r12-mutation.png) has opened 116–367. [Suppress that one change](../../evidence/r12-suppress.png) and the rung is still there. The other two rungs persist in both runs. Both products separate at 8,978.
- **Four generations**, seed 32023, [fixed 011](../../evidence/r12-four.png). BBA → AAB → BBA → AAB spans twelve distinct grains. The releases occurred at 150, 344 and 548. This rare example was selected from the completed panel for inspection. All ports had the same supplied schedule throughout. It shows what the physics permits. The first three examples use development seeds.

## What to test next

The [implementation review](review-sol.md) prompted direct tests of source replacement, rebinding before separation and reused ancestral grains. The [visual review](reflect-sol.md) prompted synchronized views of the changed rung, timer and charge. The [scientific review](review-opus.md) and [reflection](reflect-opus.md) raised a possible mismatch between the point of transmission and the time when work becomes useful.

There were **362,990** port writes in the evolving worlds. A port can pass its rule on while the product is still docked, even when the product will never separate. A plausible explanation is that a fast retry gives a rule more opportunities to travel at the expense of release. The present experiment does not distinguish that explanation from differences in crowding, energy use or contact turnover.

Try making an inherited value provisional. Keep it only if the original facing contact opens while the newly made horizontal bond survives. Discard it if that bond breaks first. Both events are locally observable. Compare immediate writes, delayed writes, and a delay with the same frequency of acceptance independent of local separation. Measure retained writes and new disjoint releases separately. A shift in the rules without a gain in repeat releases would fail the stronger test again.
