# Soft Roam 2D · Out of sight

**If this works completely, you will see** a swimmer turn back to food after both feelers have lost it. Undo one inherited change and the same swimmer keeps going.

This is one exploratory follow-up on seeds 1 and 2. Give the original swimmers longer to evolve. Try one alternative at the same budget, with the two internal signals initially feeding themselves at 63/64. Both start at zero with no input and no motor connection. These two weights can mutate like all the rest. Neither tank gets a new sensor, action or reward. Check whether the eventual movement actually depends on a past cue. Compare with the original family and with the change undone. Keep the confirmation separate.

23 December 2026. **Development seeds.** The owner subsequently requested [a fresh confirmation](MEMORY.md). The [earlier steering test](STEERING.md#one-confirmation-on-fresh-worlds) missed its recurrence requirement. This result cannot repair it.

## Watch swimmer 2818

In the film the same white swimmer appears twice. Its left feeler reads the gold tile for seven steps. At 15,202 neither feeler sees food and the internal signal is still 127. On the right we clear that signal once. Both swims have the same position, speed, heading, store and neighbours at the cut. On the left the swimmer keeps turning, reaches that tile at 15,215 and releases a daughter at 15,223. On the right it swims past, gains no food and has no daughter in this window. The film ends at 15,248.

The daughter, 3433, inherited all 40 weights unchanged. Swimmer 2818 had no living descendants at 96,000. Other branches of the earlier family survived.

The menu can instead undo the left input connection at the start, leaving all other weights alone. This also misses the food. Restoring both interventions before they take effect matches every displayed frame and the final world digest. The original world also matches the archived digest at step 96,000. All checks of matter were exact.

This is a selected encounter on seed 1. We looked for a cue followed by silence, feeding and a birth, and picked a case where clearing the signal mattered. The replay command also checks another encounter. After a reset at 13,216, swimmer 2903 picked up the cue again at 13,217 and divided at 13,240 in both versions. The film illustrates a causal effect. It cannot estimate how often the effect occurs.

## What the swimmers evolved

* **Seed 1.** Swimmer 220 connected signal B to turning before B had any input. Swimmer 603 connected the right sample to B at step 2,561. Swimmer 1437 strengthened it. Swimmer 2412 added the opposite left input at 10,817. This is the connection undone in the film. Swimmer 2818 inherited it. There is no direct connection from either sample to the motor in this swimmer.
* **Seed 2.** Swimmer 337 connected the right sample to A. Swimmer 929 connected A to turning at 4,023. Swimmer 1295 strengthened that output. Swimmer 1619 added a turn from fullness. Swimmer 1820 added the opposite left input at 8,205. The two lines use different channels and opposite signs. We supplied persistence. Evolution wired it to sensation and movement.

For a check chosen during exploration, start a fresh cell with each recovered network. Give it four steps with a strip of food off one side, then remove the strip. Sum the signed changes in heading for 36 more steps without random turns. Require at least a quarter turn toward that side beyond **each** of straight ahead, a run without food, and the same swim with both signals cleared once at removal. Require both sides. This demanding check can miss shorter responses. It does not test success at getting food.

| Starting network | 24,000 | 48,000 | 72,000 | 96,000 |
|---|---:|---:|---:|---:|
| Feedback, seed 1 | 329/357 | 267/359 | 265/352 | 242/352 |
| Feedback, seed 2 | 266/344 | 202/351 | 125/333 | 0/334 |
| Original, seed 1 | 0/359 | 0/327 | 0/337 | 0/332 |
| Original, seed 2 | 0/352 | 0/338 | 0/358 | 0/344 |

All founders failed this check. By step 96,000 all survivors in each feedback tank descended from its respective two-sided ancestor. The prolonged response faded on seed 2 even within that family. The shorter [original swim test](STEERING.md) asks a different question.

## Does it help when rare?

For each comparison, start three among 27 residents, with all mutation off, for 4,000 steps. These are 20 placements on two development seeds. Each entry gives placements above 10% and median final share. The two original competitors are the selected early two-sided swimmers 2240 and 1509, respectively. They differ in multiple weights. Removing just the active self-connection still lets the previous step's signal reach the motor.

| Rare swimmer | Against direct parent | Against itself with active feedback weight zeroed | Against original competitor |
|---|---:|---:|---:|
| 2412 | 20/20 · 75.6% | 20/20 · 79.6% | 18/20 · 37.2% |
| 1820 | 20/20 · 96.6% | 15/20 · 38.6% | 13/20 · 14.3% |

These comparisons concern selected early controllers. See the [one-shot test](MEMORY.md) for the limits of generalization.

## Reproduce locally

With `pnpm dev` running, open `/softroam/steering.html?seed=1&trace=1` in the lab. Turn feedback off to run the original network. The commands below generate the data and the interactive replay.

```sh
deno run -A --no-lock experiments/softroam/steering-long.ts runs/softroam/return
deno run -A --no-lock experiments/softroam/steering-return-contest.ts runs/softroam/return
deno run -A --no-lock experiments/softroam/steering-return-check.ts runs/softroam/return
deno run -A --no-lock experiments/softroam/steering-return.ts runs/softroam/return
open runs/softroam/return/return.html
```
