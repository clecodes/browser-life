# Round 5 · a fork made after the panel

[Results](RESULTS.md) · [Plan](PLAN.md) · [Looks made afterwards](checks/after.md)

Written on 14 December 2026 after the panel's tables, the looks made afterwards and two reviews had been read, and before either arm below had been run on any seed.

## Why

In `cling` the large-mouthed form failed from about day 100 (over days 301 to 400, one tank of twelve had ten of them on every day, against twelve of twelve in `shadow`). Both reviewers asked the same question of it: is that something done to the hunters, or something done to the small-mouthed bodies they are born from and feed on? The panel cannot say. The looks afterwards lean toward the second (fewer wide-mouthed children were born to small-mouthed parents) and do not settle it.

## The two arms

Both are `cling` with one change, in the test a body must pass to be held.

- **`spare`**: a large-mouthed body cannot be held. Everything done to small-mouthed bodies is as in `cling`.
- **`shield`**: a small-mouthed body cannot be held. Everything done to large-mouthed bodies is as in `cling`.

"Large-mouthed" is the form the tables count: a body whose mouth, when it is grown, will be too wide to hold a particle. The rule that only the one nearest thing is tested is kept, so a body beside an exempt one takes hold of nothing that turn.

With `cling` (both can be held) and `shadow` (neither) this makes four corners. These arms name a form in a rule, which no world of this programme does. They are a probe of a cause and are not offered as worlds.

## The run

Seeds 501 to 512, to day 400, from one commit, with round 5's frozen runner unchanged (`run.ts solo spare <seed>`). The panel's own arms are not rerun: one `scramble` tank is rerun from the new commit and must give the panel's hash, to show the change leaves them as they were.

## The reading, fixed now

The measure is the one already counted for every arm: the number of tanks, of twelve, with at least ten large-mouthed bodies on every day from 301 to 400. `shadow` had 12 and `cling` had 1. An arm **kept** the form at 10 or more and **lost** it at 3 or fewer; anything from 4 to 9 is **between**.

| `spare` | `shield` | Reading |
|---|---|---|
| lost | kept | It runs through the small-mouthed form: the hunters go though no hunter is ever held |
| kept | lost | It is what is done to the hunters themselves |
| lost | lost | Either is enough |
| kept | kept | It takes both together |
| any other pair | | No reading; the counts are given |

Also reported, not read: the small-mouthed form's adult size at day 400, the number of large-mouthed children born to small-mouthed parents, mean `hold`, and mouthfuls taken off each form.

## What this cannot show

Twelve seeds and one stretch of days. A form named in the rule may change things the reading does not look at: in `shield` small-mouthed bodies have nothing to fear and little to hold, so `hold` may never rise, and then `shield` is close to `shadow` for a reason that is not about hunters. The mean `hold` and the mouthfuls taken are reported so that this can be seen.

## What it found

Added after the run. [All counts](checks/fork.md), made by [checks/fork.ts](checks/fork.ts), which was committed before either arm's output was looked at. The 25 lines are in `fork.jsonl.zst`. All 25 jobs ended without error, from commit `f2e9d03c`, and the rerun of `scramble` seed 501 gave the panel's hash and every daily count.

`spare` 11 of 12 (kept). `shield` 4 of 12 (between). By the table above: **no reading**.

The counts lean one way all the same, and [the results](RESULTS.md) say how far: where no hunter can be held the hunters stay, though the small-mouthed bodies are bitten more than in `cling`; where only hunters can be held they halve. The caution written above did not come about: mean `hold` rose in both arms (2.9 and 2.2 at day 400, against 1.5 where it does nothing).
