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

## Result, 25 December 2026

**Level 5 of 6 on all four seeds, at the first baseline.** From identical single cells, by step 240,000 most outer cells live in joined bodies, and in every
dish some of those bodies are built of cells that carry both green (light) and rose (recovery) cells inside. Matter residual 0 in all 28 runs.
The `tear` runs are a second set: review found that the first tore a daughter off without letting her mother grow another. The verdict was the same.
Scorer sha1 `30cb7270`, settings from `43766b97`. Share of outer cells in the world, and in the level's arm where it is not 0.0%:

| seed | inherited | divided | two kinds | joined | bodies of 4 or more | work divided in a body (arm) |
|---|---|---|---|---|---|---|
| 1 | 13.5% | 13.1% | 7.7% | 9.9% | 17.2% | 1.4% (1.1%) |
| 2 | 9.3% | 8.7% | 7.3% | 8.0% | 7.4% | 0.7% |
| 3 | 13.7% | 11.9% | 8.9% | 9.2% | 9.9% | 1.3% (1.2%) |
| 4 | 9.1% | 8.8% | 5.5% | 5.5% | 5.8% | 0.3% (1.1%) |

What the arms say:

- **The bodies rest on a rule we wrote.** With joined cells swallowed like any other (`tear`), hardly any compound cells are left at all (inherited 0 to 1.2%), though
  32 to 80% of the outer cells still left are joined. So this arm shows that compound cells need the shelter in this danger. It does not show by itself that they prefer it.
- **`calm` fills that in.** With climb 1's hunting, compound cells do better (inherited 17 to 23%) and stay single: 2 to 16% of outer cells are in bodies.
  Danger is what moves them into bodies.
- **The bodies are mostly shelters so far.** With no flow along bonds (`flow0`) as many cells are in bodies (77 to 81%) and joined compound cells are about as common.
  On three seeds fewer cells were in the bodies level 5 counts (four or more cells, with compound cells among them): from 17.2, 7.4, 9.9 and 5.8% to 9.6, 0.8, 14.5 and 4.7%. That is one run a seed.
  Work divided between the cells of a body is at 0.3 to 1.4% with the flow and 0.0 to 1.2% without, far under the bar either way.
- Joining does not need lasting inner lines: in `swap`, `mix0` and `room1` 82 to 94% of outer cells are in bodies. Compound cells moved into bodies; they are not why bodies exist.

Limits: seeds 1 to 4 only, the seeds the settings were chosen on; watched only by an agent. Seeds 13 and on have not been run.

To watch: the lab's `/softroam/#start=inner&from=bodies` opens on seed 1's dish at step 240,000. Next rung, if the owner wants it: level 6, a body whose cells do different work.
The `flow0` arm says why it is missing. The cells of a body gain little from each other yet.
