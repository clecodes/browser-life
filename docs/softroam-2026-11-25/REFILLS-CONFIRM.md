# Returning food in 16 fresh worlds

24 December 2026. [Locked protocol](../../experiments/softroam/REFILLS-CONFIRM.md) · [Draw](../../experiments/softroam/steering-refills-confirm-draw.json) · [Results by world](../../experiments/softroam/steering-refills-confirm-results.json) · [Development evidence](REFILLS.md)

**Returning food helped newborns reproduce in all 16 worlds. No world retained two steering routes through the final three windows.** Keep local food available in the lab. Rung 4 remains open. Only an agent has watched these replays so far.

## Watch the first family

Choose **Returning food · fresh worlds** on the local steering page. In the first draw, swimmer 6479 eats and divides on the original footprint 118 steps after opening. Daughter 6995 does so at +196, then 7013 at +275, producing 7027. The family has one other birth in the same 320 steps. Moving the later food reduces the four births to one. No member of 7027's line survives at the final census. This is the first qualifying sequence in draw order. It does not pass the two-route requirement.

The next two scenes follow newborns 210 and 54, chosen as the first examples of opposite outcomes. Watch the second newborn leave its original patch. Moving later portions can change competition elsewhere. A birth can occur far from the original food, and the swimmers cannot tell whether the patch will replenish.

## What repeated

The requirement for each test was at least 12 of 16 independent worlds. All 48 histories ran for 96,000 steps. All 16 pairs of daughter cohorts and all 384 competition histories passed the conservation and integrity checks. The comparisons within a world share founders, a seed, and often close relatives. Counts of individual swimmers are descriptive.

| Test | Local 60 | All at once | New places every 60 |
|---|---:|---:|---:|
| Worlds with four generations in one opening | 16 | 16 | 0 |
| Compact sites with such a chain | 252 / 11,240 | 137 / 11,736 | 0 / 11,041 |
| Worlds retaining two steering routes | 0 | 0 | 0 |
| Worlds retaining the simpler memory response | 4 | 2 | 4 |
| Total units delivered across all histories | 21,960,800 | 23,472,000 | 21,429,400 |

Four generations also occurred in every original world using the same time boundaries. The local share of qualifying sites beat the original share in 11 worlds. Thus the sight of a family at one patch alone tells us little about invention. Recycled budgets and funding dates vary with the ecosystem. The moving control can overlap an earlier site. Each footprint is attributed to the most recent compact opening before the bite.

**Same daughter, different location.** Reconstruct each eligible bite and birth in order from a second run. Select the first eligible daughter on each site, then move only that site's later portions 32 tiles across the tank from birth onward. Food quantity, timing and the full physical state at birth match. The outcome is at least one direct birth anywhere within 320 steps.

| Daughters | Eligible | Reproduced with local food | Reproduced when redirected | Only local | Only redirected |
|---|---:|---:|---:|---:|---:|
| All | 10,895 | 2,429 | 1,710 | 893 | 174 |
| Passed the memory test | 342 | 77 | 49 | 31 | 3 |
| Others | 10,553 | 2,352 | 1,661 | 862 | 171 |

Both groups benefited in the pooled records. 691 of the 719 additional reproducing daughters came from the much larger group that failed the memory test. The memory-positive group is small and unevenly distributed. That split cannot establish or rule out a special benefit for memory. The local arm produced two-route swimmers in three worlds. Only four such swimmers in one world remained at the last census, and none met the continuity test. No qualifying four-generation chain had two routes through every birth.

## From rarity

The three starting places were drawn once per seed. Mutations were disabled. A win required more than 10% of the final population and more than the matched tags in an all-resident tank, with both tanks populated. No complete takeovers occurred. The last column counts worlds where the local gain in final share over its matched control beat the gain in both other arms.

| Change | Local | All at once | New places | Larger local gain |
|---|---:|---:|---:|---:|
| 7979 vs 7815 | 11 | 11 | 11 | 6 |
| Same at full thrust | 11 | 11 | 11 | 6 |
| 10794 vs 10740 | 14 | 13 | 12 | 9 |
| Same at full thrust | 14 | 13 | 14 | 3 |

The earlier 10794 change spread from rarity across environments at both thrust settings. The 7979 family in the development film did not meet the threshold in any environment. Neither met both requirements for a specific advantage from local refills. Inheritance and selection of supplied networks cannot establish independent discovery.

## Recount

Use the extracted evidence archive for this confirmation. It includes the exact source before any subsequent changes to the kernel. Run these commands at its root. The first checks the lock and records without simulating. The second recomputes all summaries from the individual histories. The last two rebuild the selected scenes and standalone player. The original draw is already present. The runner refuses changes to the locked files.

```sh
p=experiments/softroam/steering-refills-confirm
node "$p-audit.mjs"
deno run -A --no-lock "$p.ts" summary
deno run -A --no-lock "$p-film.ts"
node experiments/softroam/steering-window.mjs refills-confirm
```

The archive also contains both MP4s. To reproduce the recordings in a checkout with Playwright, Chrome and ffmpeg, append `record` to the last command. Set `BL_CHROME_PATH` to override the browser executable.
