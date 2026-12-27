# Soft Roam 2D · Two turns from one

23 December 2026. The original exploration used seeds 1 and 2. The owner then requested confirmation. No change to the ladder.

**If this works completely, you will see** descendants of plain swimmers turn through food their ancestors would have passed, then have daughters that do it too.

## Watch one encounter

In the replay, follow the white swimmer on the left. A patch lands at step 7,801. The swimmer bends back through it and releases daughters at 7,819, 7,847 and 7,867. Undo one inherited weight on the right and it leaves the patch after one daughter. Restoring the weight reproduces every recorded frame and the final digest. The founder’s network also yields one daughter here.

This is a selected moment on seed 2, steps 7,770–7,900. Swimmer 1528 is a daughter of 1509 with an unchanged network. Each replay runs from step zero. At 7,770 only her weights change, preserving her signals, position, store and neighbours. All swimmers continue to interact and mutate. The intervention changes the histories of others too. The unedited replay matches the original run through step 24,000.

## What we supplied

Thirty identical single cells on a 64 × 64 torus. They already swim forward, turn at random, eat, divide and release daughters. The growth plan and movement genes are fixed, with scent disabled. In a lone cell the pulse network had no bond to flex. We gave it two separate samples of nearby food in place of the absent mother’s signals and let its flex output add a signed turn. The samples are two tiles away, 45° either side of forward. No subtraction, preferred side or response to food is wired in. Founders start at full thrust with zero weights elsewhere. Only the 40 weights mutate.

We kept the inputs and the ability to reduce thrust in both arms. The extra turn was either disconnected or allowed up to 48/1024 of a circle per step. We tried the same three chances of a weight changing by 16 per birth in each arm, one 24,000-step history per seed and setting. The first watched baseline was a tank without the new inputs or turn. The comparison below isolates the turn with inputs present.

## What evolved

After watching, we put each surviving controller in a fresh cell facing east with 60 matter and no signal history. We let it swim for 12 steps with food one tile left, one tile right or absent, without random turns or wear. We counted it if each strip pulled its endpoint to that side of both its starting line and its no-food endpoint. This checks inherited steering even when a swimmer also tends to curl. It has no minimum effect size. The disconnected arm cannot turn in this assay by construction.

| Copy errors | Turn on, seed 1 | Turn on, seed 2 | Turn off, seed 1 | Turn off, seed 2 |
|---|---:|---:|---:|---:|
| 10% | 80/326 | 0/351 | 0/319 | 0/339 |
| 30% | 290/359 | 341/352 | 0/306 | 0/335 |
| 60% | 147/345 | 254/346 | 0/317 | 0/323 |

We kept **30% with the turn connected** for viewing. Both seeds were used to choose it. In the family trees of the survivors at this setting, seed 1 gained a fullness response at step 1,814, a right response at 2,398, then a left response at 10,002. Seed 2 gained the left response at 4,010, then the right at 6,809. The two samples acquired opposite signs. Of the 352 survivors on seed 2, 351 descended from swimmer 1509 and 190 from the filmed daughter 1528. Of those 190, 181 passed the swim check.

## Did it pay?

We put three copies of the rare controller among 27 residents, disabled all mutation, then counted living members of the line at step 4,000. The ten placements per seed rotate through disjoint sets of founder slots. They reuse the same two environments. Each entry gives placements above the original 10% and the median final share.

| Rare versus resident | Seed 1 | Seed 2 |
|---|---:|---:|
| Seed 1 fullness response versus founder | 5/10 · 8.4% | 4/10 · 7.4% |
| Seed 1 right added versus parent | 7/10 · 36.6% | 8/10 · 53.9% |
| Seed 1 left added versus parent | 7/10 · 20.3% | 7/10 · 22.6% |
| Seed 2 left alone versus founder | 8/10 · 50.3% | 8/10 · 37.3% |
| Seed 2 both versus one-sided parent | 9/10 · 32.0% | 9/10 · 40.5% |
| Seed 2 both versus founder | 9/10 · 79.9% | 10/10 · 78.4% |
| Seed 2 both versus swapped sensor weights | 10/10 · 97.8% | 10/10 · 97.1% |
| Seed 2 both versus founder, turn disconnected | 4/10 · 9.2% | 4/10 · 6.3% |
| Identical founders, tagged by descent | 4/10 · 9.2% | 4/10 · 6.3% |

With steering disconnected the rare counts and totals exactly matched the tagged control in all 20 placements. The seed 2 parent and daughter differ by one sensor weight, with the same body size and full thrust. The swapped comparison reverses both sensor weights. The plan still releases daughters in a handed order, so this comparison can include interactions with placement. A curve can also affect collisions, division space and travel speed.

This is a small, inherited solution to a problem made accessible by our sensors. The evidence supports an incremental improvement on a one-sided response. It does not show that the first response was necessary or that invention continues.

## One confirmation on fresh worlds

**Failed overall.** The [test written before the runs](../../experiments/softroam/STEERING-CONFIRM.md) required 12 of 16 worlds on each of three outcomes. We kept all [16 results](../../experiments/softroam/steering-confirm-results.json). All checks of matter, ancestry and disconnected controls passed.

* In **7 of 16** worlds a majority could turn both ways after 24,000 steps and beat the disconnected control. The median shares passing were 34.8% and 0%. Both groups had steering during the swim check, including swimmers that evolved without it. All 16 connected groups had a higher fraction, but nine missed the required majority.
* In **16 of 16** worlds the preselected swimmer 1509 gained against founders, reaching a median 82.5% from 10%. It also gained against its one-sided parent in **16 of 16**, reaching a median 45.7%. Both outcomes required beating the paired disconnected share as well as the starting share.

The recovered swimmer has a repeatable advantage. A majority evolving the two-sided response by this deadline was unreliable. Any controller passing the swim check counted, regardless of its ancestry or weights. We did not extend the deadline or rerun the panel. The [next exploration](RETURN.md) uses only the original two development seeds.

## Reproduce

Run `pnpm dev` and open `/softroam/steering.html?seed=2&turn=48&mutation=0.3` in development. The live view starts at step zero. The commands below write the pedigrees, contests and an interactive film. The observer checks matter and links at least every 128 steps and at each endpoint. Every checked residual was zero.

```sh
deno run -A --no-lock experiments/softroam/steering.ts runs/softroam/turn
deno run -A --no-lock experiments/softroam/steering-contest.ts runs/softroam/turn
deno run -A --no-lock experiments/softroam/steering-check.ts runs/softroam/turn
deno run -A --no-lock experiments/softroam/steering-replay.ts runs/softroam/turn
open runs/softroam/turn/replay.html
```
