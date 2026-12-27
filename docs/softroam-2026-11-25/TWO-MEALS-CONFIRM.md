# Soft Roam 2D · Two meals on unseen seeds

24 December 2026. **One world produced the complete sequence.** Twelve of 16 passed the original feeding test. In 11 of those 12, at least one swimmer also passed a later check for a sensory source of both signals and an unambiguous start to each approach. The known steering change missed one of its four selection tests. Keep rung 4 open and the world defaults unchanged.

The owner requested a fresh confirmation of [Two meals in one life](TWO-MEALS.md). We made one draw after [writing down the criteria](../../experiments/softroam/TWO-MEALS-CONFIRM.md). Each outcome needed 12 of 16 worlds. The unit is a world, even when hundreds of swimmers there behave alike. We read the results together after all 16 jobs finished. No seeds were replaced. Only an agent has watched the new replay.

## Watch the sisters

Follow **15402** on seed **1690558940**. The first two scenes show the animal on the left and a copy on the right that loses the relevant steering connection when its feelers lose food. Scenes 7 and 8 compare the two daughters' networks in their parent's body. Try hiding labels and neighbors. The controls change only the view. Each comparison starts from the real tank for that encounter, with all other swimmers still active.

| What happened | First tile | Second tile |
|---|---:|---:|
| Step both feelers went quiet | 83,270 | 84,873 |
| Remaining signal | A, +127 | B, −127 |
| Steps from loss to first bite | 11 | 11 |
| Steps from loss to division | 30 | 20 |
| Food from the target in 36 steps | 72 | 48 |
| Store at loss | 92 | 84 |
| Target food through division | 48 | 40 |
| Other food through division | 5 | 0 |
| Daughter born then | 15595 | 15900 |

Both times the right feeler sampled the target. The first swim received no more readings during the window. The second received its next reading after 25 steps, five steps after the division. Without those target bites the swimmer could have had at most 97 and 84 units respectively before costs, below the 120 needed to divide. In each case three separate changes at loss of contact prevented both the bite and division. The changes were clearing the signal once, removing its steering link or cutting its self-feedback while keeping the stored value for one command. Removing the other link preserved both outcomes. Repairing the active link before movement reproduced every displayed frame and the original endpoint digest.

Founder 24 started with silent feedback. The development lineage connected A to steering first. This family did it in the opposite order. Swimmer 184 gained B output at step 1,650. At step 58,884 swimmer 10794 added the A steering output, a change from 0 to +16 at index 31 relative to its parent 10740. The two signals encode the right reading with opposite signs and their steering weights also have opposite signs. Both can therefore steer the same way. The world interrupts a signal for each 64-step block. The swimmer does not choose which one stays active.

Swimmer 15402 was 20 parent-to-daughter transfers beyond 10794. At the start of the first recorded approach, transplanting 10740's network missed the tile while 10794's reached it and divided. Their approach histories diverged from the original, so this is an illustration of the mutation's effect from a common starting state. The simpler founder network missed both tiles and also changed the contact histories. The strict comparison at the moment both feelers go quiet is the steering removal and repair in 15402 itself.

**The sisters differed by one weight.** Daughter 15595 copied all 40 weights and reproduced both routes in the matched replays. Daughter 15900 gained a bias of +16 at weight 10. She could still use A. Her B approach diverged and she missed the second tile. The footage shows the two networks in the same starting body. It does not show the daughters finding those meals on their own. A third daughter, 15789, was born between the two episodes.

**15402 had no grandchildren.** Its broader ancestral branch did prosper. At the final census 307 of 324 swimmers descended from 10794. That is ancestry alone. Later mutations, other abilities, or chance could explain the spread. We did not enter this newly identified mutation into the contests for the earlier family.

## How far did it travel?

| Required event in one swimmer | From simple founders | With 14879 supplied |
|---|---:|---:|
| Separate first opportunities for both signals | 16/16 | 16/16 |
| Two target bites before new sensory guidance | 15/16 | 16/16 |
| Both lost in all three edits per encounter | **12/16** | **16/16** |
| Also divides after each bite and never in those edits | **1/16** | **5/16** |
| Also one daughter reproduces both routes in matched tests | 1/16 | 5/16 |

The 96,000-step evolving populations started from 30 simple identical swimmers. Of 10,560 swimmers with two eligible opportunities, 996 met the bite timing, 239 passed the three edits on both meals and one passed both division and inheritance. The 12,000-step supplied controls started with 30 copies of development swimmer 14879 and no mutation. Eight swimmers in five tanks met the full test there. Supplying the circuit checks portability. This shorter arm has a different starting population and duration. Its counts do not estimate the effect of evolution.

### A false lead in the feeding test

After scoring, we reviewed the preceding frame and masked the feelers' inputs to the signals for all 478 approaches in the 239 evolving pairs. Seven approaches already had continuous contact on the previous frame. Eight still had a nonzero active signal with those food inputs blocked. The checks overlap. **227 pairs in 11 worlds** passed both additional checks on both approaches.

Seed 696334586 explains the difference. Its only passing swimmer, 9567, has a bias of −16 in A and no connection from either feeler to A. Masking the food inputs left A at −127, exactly its original value. Editing A disrupted feeding, yet A could have generated the turn without storing any food reading. The frozen feeding count measures dependence on the internal signals. Calling all 12 examples food memory would overstate the evidence. The later check is a sensitivity analysis, not a replacement outcome. All 16 worlds are now seen.

## Competition from rarity

Three copies of the previously identified 12293 began among 27 residents, with mutation off. After 4,000 steps the family needed to exceed 10% and beat the same three tagged places in an all-resident tank. Use one placement per seed across all comparisons.

| Thrust | 12293 vs parent 11121 | 12293 vs one-step B | One-step B vs parent, descriptive |
|---|---:|---:|---:|
| Inherited | **11/16** | 12/16 | 6/16 |
| Fixed full | 13/16 | 12/16 | 7/16 |

Both tests against one-step B reached the threshold. Against the actual parent, inherited thrust missed by one world. The four required comparisons form a joint criterion. No averaging across them. A stronger turn during contact can contribute to the advantage because removing feedback also changes how the signal builds while sensing. These contests cannot attribute selection to two separate meals or explain why 10794's descendants spread. The threshold is a decision rule for this panel, not an estimate of the probability that the claim is true.

## Checks and limits

The [independent recount](../../experiments/softroam/steering-meals-confirm-audit.mjs) agrees with the saved histories and contests. No original tank went extinct. All 32 histories and 160 competitive or control tanks ended with zero matter residual. The short counterfactuals and transplants checked conservation at their endpoints. No engine rules, controller primitives or founders changed. Replays use the existing integer physics.

The detector starts its window when both internal signals are empty and a single feeler is reading one tile. This can be later than the beginning of uninterrupted contact. Both featured encounters passed the preceding-frame check. The mask removes both feelers' input to both signals from this recorded start and checks the value at the original loss step. It allows the path itself to change. For 15402 and daughter 15595 it zeroed the active reading both times. This is evidence of sensory dependence. It does not isolate an internal change along an otherwise identical approach.

## Reproduction

The [protocol](../../experiments/softroam/TWO-MEALS-CONFIRM.md) and [draw](../../experiments/softroam/steering-meals-confirm-draw.json) precede the simulations. The [summary](../../experiments/softroam/steering-meals-confirm-results.json) lists every seed, offset, controller, contest numerator, denominator and matched control, with checksums for the histories and interventions. The archive includes the source history from development seed 2, the frozen files, all 32 histories, intervention records, competition rows, selected pedigrees and a standalone player. Open `runs/softroam/meals-confirm/watch.html` directly or choose **Two meals · fresh worlds** on the local steering page with the archive in this checkout.

From the archive root, check the exact saved panel without simulating. Only the film extractor needs to replay selected tanks to regenerate visual data. The optional recording commands require workspace dependencies, Chrome and ffmpeg.

```sh
set -e
p=experiments/softroam/steering-meals-confirm
d=runs/softroam/meals-confirm
deno run -A --no-lock "$p.ts" summary
node "$p-audit.mjs" --onset
deno run -A --no-lock "$p-film.ts" list
deno run -A --no-lock "$p-film.ts" build
node experiments/softroam/steering-two-meals-record.mjs "$d"
node experiments/softroam/steering-two-meals-record.mjs "$d" --quiet
```

For a fresh **reproduction of the same draw** in a separate clean directory, keep the source history under `runs/softroam/interruptions` and begin without a meals-confirm output directory. If the source history is absent, the seed-2 trial is job 7 of [the interruptions experiment](../../experiments/softroam/steering-interruptions.ts). Preserve the exact source history in the archive to verify its file hash. Run the following before the block above. The lock rejects a changed draw, protocol or covered source on resume.

The base commit was `4ab5dfa9a6abdac3cc60b7b5fc93250e29b66f3f`. Use the archived [Soft Roam kernel](../../apps/lab/src/softroam/kernel.ts) identified by the [frozen hashes](../../experiments/softroam/steering-meals-confirm-freeze.json). It includes earlier working-tree changes for signal interruptions and food sampling. The separate shared dependencies in `apps/lab/src/roam/` match the base commit and are also included.

```sh
set -e
p=experiments/softroam/steering-meals-confirm
deno run -A --no-lock "$p.ts" freeze
seq 0 15 | xargs -P 6 -n 1 deno run -A --no-lock "$p.ts"
deno run -A --no-lock "$p.ts" summary
seq 0 3 | xargs -P 3 -n 1 deno run -A --no-lock "$p-film.ts"
seq 0 15 | xargs -P 6 -n 1 deno run -A --no-lock "$p-onset.mts"
```

A technical replay of this panel is a reproducibility check. All 16 seeds are now seen.
