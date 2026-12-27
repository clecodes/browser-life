# Soft Roam 2D · Does the inherited U-turn recur?

24 December 2026. **If this works completely, you will see** a swimmer turn back after a glimpse of food, repeat the turn in its daughters and grow into a family where its straight-swimming ancestor goes hungry.

**The U-turn missed confirmation.** Seven of 16 independent worlds passed the primary genetic test. The [locked protocol](../../experiments/softroam/UTURN-CONFIRM.md) required 12. Keep the four-unit [traveling source](TRAVEL.md) as the comparison setting. No new behavior has earned promotion. Only an agent has watched the new films.

[Recorded results by world](../../experiments/softroam/steering-uturn-results.json) · [Draw](../../experiments/softroam/steering-uturn-draw.json) · [Manifest](../../experiments/softroam/steering-uturn-freeze.json) · [Pedigrees](../../experiments/softroam/steering-uturn-family.json)

## What repeated

Each world ran for 96,000 steps with the same 30 founders. Every tank survived and conserved matter exactly. Deaths, births, inherited edits, deliveries, and replay digests were checked. Reconstructing pedigrees backward from survivors independently verified gains and retention.

- Twelve worlds evolved a two-sided response to a short cue that continued after food disappeared in a controlled swim. Seven acquired that response by increasing a self-connection from 63 to 79. Five kept a passing line through births in all three final 12,000-step windows. None kept two independently sufficient routes.
- Nine worlds had eligible swimmers turn at least 90° while blind to food and reach 135° toward the cue within 60 steps. These 267 swimmers had inherited an unchanged network through at least one birth after a gain. Zero worlds repeated the original turn between divisions on successive verified fresh portions.
- Among the first 12 qualifying swimmers per world, or all if fewer, 27 of 92 fell below 135° when one weight was reverted at cue loss. They came from seven worlds. Seven of the 27 reverted swims still reached 380 of 1,024 heading units (133.6°). Near the cutoff a small difference can change the score.
- For 26 of those 27, clearing both signals just once also blocked the first 90° before the next cue. Scored separately, the same reset kept 17 of the 27 below 135° over 60 steps. Each result appeared in seven worlds, with 16 swimmers meeting both reset criteria. Restoring the weight before the next step reproduced the intact replay.
- Four cases in two worlds also lost a direct birth on reversion under both normal and matched full thrust. The locked count covers 170 steps and includes one division **before** completion of the turn. Three remained after excluding it. None of these four children's lines survived to the end. A shared dependence on one weight cannot show that the completed turn paid for a birth.

## Watch the timing

Choose **After a glimpse** on the local steering page, or open `runs/softroam/uturn/watch.html` in the extracted archive. The opening case follows the selection rule. Later scenes show the other three encounters and a family selected after inspection.

1. In world 1 (seed 4035758882), 9642 acquired stronger feedback in signal B than its parent 9201 and passed it to 10619 and then 10827. At step 64,387 the feelers went blank. Swimmer 10827 divided 22 steps later, crossed 90° after 35 and 135° after 48. A one-time reset still allowed the birth. After a cue on the opposite side, another member of this family, 10899, turned the other way and divided 59 steps after crossing 135°.
2. In world 14 (seed 3662142989), 7300 → 7473 → 7679 → 7743 carried stronger feedback in A from 7473 onward. Watch 7679 turn right and divide, then its daughter 7743 turn left and divide. Both lost a birth when the changed weight was restored to its parental value. The reverted parent still turned 133.6°. A chance intersection with food could explain the difference.

## A family can take over and lose the response

Three rare copies of the original 14729 beat both their initial 10% share and identically placed controls against 14561 under both thrust conditions in just 3 of 16 worlds. Mutation was off. Only one of seven newly evolved candidates won under both conditions in the next world's placement. The other nine worlds lacked a candidate. These cyclic comparisons reuse worlds and are descriptive.

That single winner was **3566**, an earlier ancestor of 7473. Against 3410 it ended with 86 of 270 swimmers versus 15 of 273 in the control. Its mutation added a right-feeler input. In its original world all 278 final swimmers descended from 3566. Of them, 273 had continuously kept the changed weight, 106 passed the two-sided test at the end, and **zero** had passed without a gap all the way from 3566.

The last three scenes replay one branch with the same right-hand cue. A rightward response after cue loss rose from 0° to 97° in 3566, fell to 8° when 4520 gained a direct input to the turning motor, then rose to 133° in 7473 through stronger feedback. That last branch left 437 descendants and died out. These are post-hoc observations. Later edits, drift and starting position could account for the family's success. Neither continuous inheritance of the response nor selection for the turn follows from the takeover.

## Recheck the saved run

Use the extracted fresh-world archive. It preserves the exact source used before the later bite-size experiment changed shared files. The audit intentionally rejects changed sealed sources. These checks reuse the recorded draw and histories. No redraw is needed.

```sh
p=experiments/softroam/steering-uturn
node "$p-audit.mjs"
deno run -A --no-lock "$p.ts" summary
deno run -A --no-lock "$p-ancestry.ts"
deno run -A --no-lock "$p-family.ts"
deno run -A --no-lock "$p-film.ts"
node experiments/softroam/steering-window.mjs uturn
```

The last two commands rebuild the player from the saved worlds. Append `record` to the last command for the films with Chrome, Playwright and ffmpeg installed.
