# Cells inside cells: level 5 on seeds 1 to 4 (2026-12-25)

**Free cells swallowed other cells, stopped digesting them, passed them on when dividing, and ended up holding two kinds at once: one that lives on
light and one that recovers waste, while the host feeds and swims.** This held on all four seeds, and every control failed as it should. These are organelle-like
partnerships in a toy world, not eukaryotes. Only an agent has looked at the picture; whether it is interesting is the owner's call.

![Seed 1 at steps 1,000, 40,000 and 120,000](img/strip-seed-1.png)

Seed 1 at steps 1,000, 40,000 and 120,000: each square is the 24 x 24 tiles richest in two-kind hosts at that step, not a typical one. Orange feeds, green lives on light, magenta recovers waste, blue
swims, grey does a bit of everything. Small discs are cells living inside another.

## Scores

Full runs of 120,000 steps, 661 to 753 turnovers, matter exact (residual 0). Shares are of free-living cells; 5% is needed, and 5% or more would fail a control.

| | seed 1 | seed 2 | seed 3 | seed 4 | control, worst seed |
|---|---|---|---|---|---|
| 1 guests survive | 45.6% | 45.3% | 45.8% | 41.4% | 1.8% (digestion held high) |
| 2 guests are inherited | 42.2% | 41.1% | 41.9% | 38.4% | 0.0% (guests swapped at division) |
| 3 work is divided | 41.8% | 39.6% | 40.0% | 38.2% | 0.6% (no interference between jobs) |
| 4 descendants per copy: whole / host alone / guests alone | 10.4 / 0.0 / 2.1 | 14.2 / 0.7 / 5.1 | 14.1 / 0.1 / 2.3 | 13.4 / 0.0 / 1.5 | see below |
| 4 the same, copies from before the split | 3.3 / 2.2 / 3.5 | 4.4 / 4.8 / 1.6 | 11.5 / 6.2 / 3.4 | 11.3 / 6.5 / 3.1 | best part at least half of whole: 0.54 on seed 3 |
| 5 two kinds of organelle | 14.2% | 11.0% | 12.0% | 15.0% | 0.0% (room for one guest) |
| score | 5.83 | 5.93 | 5.94 | 5.91 | |

Level 6 was not run. It asks for 10% of matter in each way of life to step 240,000; free cells hold 8 to 9% here, so it would probably fail.

## What mattered most

Each was switched off alone and run in full on seeds 1 and 2.

| change | why | level 5 without it |
|---|---|---|
| Digesting a guest returns 30% of its matter (`digestYield`) | Otherwise eating guests pays, and emptied hosts live well alone (13.2 of 22.1 and 11.2 of 18.8) | 0.0%, 0.6% |
| Recovery pays a little less: `jobRecover` 0.6, not 0.75 | Otherwise recovery hosts with light guests push out feeding hosts with both | 5.0%, 3.3% |
| Two jobs can trade places in one daughter, 1% of births (`jobSwitch`) | Otherwise a specialist can change trade only through poor halfway forms | 0.0%, 15.7%: seed 2 did not need it |

A fourth came last. Jobs now change five times as often as the swallowing numbers (`jobMut` 0.3, `swallowMut` 0.06), so cells specialise before they pair up.
With both at 0.1, the "before the split" copies left almost no descendants and level 4's control meant nothing.

Checks on the jump: six two-kind cells on seeds 1 and 2 were traced to founders, each with all its guest lines, by a second method; every line agreed. On seed 1,
one host and its two guest lines had shared 152 divisions. In the control arms, digestion stayed at 15 and swapped guests were never inherited.

## What evolved, and what we wrote

**We wrote** the four jobs, their yields and interference, swallowing, digestion, leaking and sharing, the cost of carrying, the bar on swallowing close kin (`kinApart`; without it level 5 is 7.9% and
1.5%), and the three changes above. The dials were tuned until this happened.

**It evolved** that digestion of guests fell from its high start to near 0 in hosts, which cells live in which, which job each side keeps, that both kinds stay together through divisions,
and that hosts came to need their guests. No rule pays or protects a cell for being a host or a guest.

## Limits

- **Tuned on these seeds.** About twenty settings ran in full or nearly so, plus many shorter probes, all judged on seeds 1 and 2. Seeds 3 and 4 were seen with two settings: an earlier one, which failed level 4 on seed 4, and
  this one. No unseen seed has been run.
- **Level 4 is the thinnest.** Its "before" control needs a ratio of 0.5 and got 0.54 and 0.58 on seeds 3 and 4. It also depends on where the copies land: replayed over six layouts each on seeds 1 and 2, the evolved cells
  passed 12 of 12, and the "before" control failed as it should in 9 of 12.
- **The need runs mostly one way.** Hosts die without guests; guests without hosts still leave 1.5 to 5.1 descendants per copy.
- **Guests are still being taken in.** About a quarter were swallowed in the last 1,000 steps; the rest were born inside.
- **The rules changed after the scorer was frozen.** The scorer was never edited, but `jobSwitch` at first also ran in its test dish, where nothing should mutate. The kernel now stops it when `jobMut` is 0.
- No nucleus was attempted. Codex is not installed here, so the review `AGENTS.md` asks for has not been done.

## Recommendation

Watch it on the page first (start "cells inside cells", which now uses these settings; the change comes between steps 20,000 and 60,000). If it is worth keeping, run it once, unchanged, on
seeds nobody has seen.
