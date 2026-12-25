# Climb 2: from compound cells to bodies made of them

The owner asked for this on 25 December 2026: "interesting enough to continue ... put it on the lab, and continue the hill climbing
ambitiously further". Climb 1 is [NOTE.md](NOTE.md); its fresh-seed run is [CONFIRM.md](CONFIRM.md).

**If this works completely, you will see** a dish that starts as identical single cells and ends with joined bodies drifting about, each
built of large cells that carry green and rose cells inside them.

## Why this step

In the grown dishes some inner lines had already passed over 100 host divisions unbroken, and compound cells held about two thirds of the matter.
What was missing was anything above the single cell. The kernel has inherited growth plans, which can keep a daughter joined; climb 1 had them
switched off.

## Is there a hill?

With plan mutation on and climb 1's physics, joined bodies stayed as rare as copy errors made them. Placed by hand in half of a grown dish, they lost ground.
In climb 1 a full-grown cell has nothing to fear: prey must hold half the eater's store or less. With prey up to 95%, hunting four
times as frequent, and joined cells able to swallow too, hand-placed bodies went from half the cells to 94 to 99% on both seeds
tried, and without bodies compound cells nearly vanished.

**We wrote that refuge.** "A joined cell is not swallowed" was in climb 1's kernel, as a simplification. It pays a body, not a compound cell, but it is a
rule and not a discovery. The arm `tear` takes it away.

## The settings

Three were screened for 240,000 steps on seeds 1 to 4 from identical founders (the world alone, no arms). Lowest seed of each:

| tries a step, largest prey | two kinds | joined | bodies of 4 or more |
|---|---|---|---|
| 0.2, 95% (**taken**) | 5.5% | 5.5% | 5.8% |
| 0.05, 95% | 8.8% | 7.8% | 5.1% |
| 0.1, 80% | 5.3% | 4.5% | 2.4% |

Taken by the best lowest value, before any arm was run. It is `BODIES_WORLD` in `apps/lab/src/softroam/inner.ts`.

## The score

`experiments/softroam/eukaryote-bodies-score.ts`, its levels in its header: inherited, divided, two kinds, joined, bodies of four or more, and work divided
between the cells of a body. 5% of outer cells on the lowest of seeds 1 to 4, over the last 10,000 of 240,000 steps, with the level's arm below 5% on the
same seed. It is frozen when the first baseline is logged. (240,000 and not climb 1's 120,000: in the screens the change to compound cells living in bodies came
anywhere from step 40,000 to 170,000. It lasted to the end in all twelve long runs.) Climb 1's level 4 (parts taken apart) is not in it: its side dish cannot copy bodies.

Everything climb 1 forbade still holds: no rule reads whether a cell holds or is held to pay it, founders are identical, matter is exact, seeds 5 to 12
are only for looking, and **seeds from 13 on are kept for a confirmation.** Stop after three mechanisms rejected in a row, or a day.
