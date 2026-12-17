# Can a silent edit improve regeneration after search stalls?

15 December 2026 · Cadence Garden · [Protocol](PROTOCOL.md) · [Earlier identical-injury experiment](../repair-fork/RESULTS.md) · [Reproduction instructions](../../../experiments/stalled-repair/README.md)

**No verified escape in three sampled stalls.** We screened 32 evolved controllers, ran four local searches, and tested 58 distinct two-edit recipes on each stalled controller. In 128 of 174 tests the first edit left every physical step unchanged on all three training injuries. Only Path 1 beat its incumbent’s mean score. It saved 83⅓ steps on one background, short of the required 100. Two ordinary edits independently produced the same three times. The first fresh panel reversed the gain. On the second, B alone outperformed the double. **A different single edit, slot 97 −12, improved recovery in both fresh panels on 4200062.**

## Where the search stopped

Each background comes from a separate million-step history. We grew the original controller on fresh seeds, injured it once per seed, then forked that exact checkpoint for all controller comparisons. Only surviving cells’ controller weights changed. The incumbent includes any accepted edits. All proposals, including the accumulated edits, were applied after injury. This isolates repair from effects on initial development.

Of 32 controllers, 19 had three eligible training injuries and enough room to improve. We took four by the [preselected ranking](PROTOCOL.md). Each ordinary round evaluated 192 different single edits in three blocks. To advance, the winner had to save at least 100 steps on average without losing clean recoveries. A stall required a full unsuccessful round, intact viability under light with depletion in darkness, and at least 200 steps of headroom above the 50-step floor.

| History | Mean before → after | Clean before → after | Rounds | Silent pairs / 58 | Best silent gain over strongest control |
|---|---:|---:|---:|---:|---:|
| 4200033 | 1,933 → 1,633 | 2 → 2 | 2 | 56 | 0 |
| 4200031 | 2,050 → 2,050 | 0 → 0 | 1 | 14 | 0 |
| 4200062 | 317 → 317 | 3 → 3 | 1 | 58 | +83⅓ |
| 4200082 | 1,967 → 217 | 2 → 3 | 4 | — | Below required headroom |

The fourth search kept improving through all four rounds. It had only 167 steps of headroom left. We excluded it from the stall count. Across eight rounds, ordinary search tried 1,536 proposals and accepted five. Another 64 single edits per stall yielded zero further qualifying improvements. The 192 attempts define a sampled stall at a specified effect size. Smaller gains were possible.

We scored the first 50-step census from which the original remnant sustained at least 90% of pre-injury mass to step 2,000. Clean recovery required continuous identity and no fusion at both 25- and 50-step tracking intervals. Failures scored 2,050, a penalty. Mean changes can therefore combine timing and recovery probability.

## Path 1 on the stalled backgrounds

P is the stalled incumbent. A changes slot 93 by −12, B changes slot 101 by +12, and AB applies both. We required A and P to match on every cell channel and the ledger at every injury-recovery step. AB had to beat P, A and B by at least 100 mean steps each with no loss in clean counts. Neither single could qualify alone. A successful route needed to repeat on eight fresh injuries and maintain intact viability. We froze the candidates before generating those injuries.

| History | A silent | Clean P / A / B / AB | AB faster / tied / slower vs P | Mean saved vs P | Mean saved vs B |
|---|---:|---:|---:|---:|---:|
| 4200033 | 8/8 | 3 / 3 / 5 / 3 | 0 / 8 / 0 | 0 | +18.75 |
| 4200031 | 0/8 | 0 / 0 / 0 / 0 | 0 / 8 / 0 | 0 | 0 |
| 4200062 | 8/8 | 4 / 4 / 5 / 3 | 1 / 4 / 3 | −375 | −256.25 |

![Path 1 and the ordinary continuation in each eligible fresh world](path-1.svg)

**4200062 supplied the only training gain.** On seed 74501, P and A took 750 steps, B took 1,000, and AB took 500. The other two injuries tied P at 100 each. Both slot 33 +3 in the stall round and slot 10 +23 in the continuation produced the same 500, 100, 100 scores as AB. On the eight fresh injuries, AB lost a recovery and averaged 375 steps slower than P. The ordinary continuation saved just 12.5 steps on average.

**4200033 had a real opportunity to improve.** P failed five of eight fresh injuries. AB tied P on all eight. B alone recovered twice where P and AB failed. The earlier ordinary move at slot 98 +21 had improved the training mean by 300 steps. On this first fresh panel it still saved 112.5 steps versus the unedited source and raised clean recoveries from two to three. That gain took place before the stall.

**4200031 illustrates an uninformative score.** The incumbent failed the fusion check in all three training injuries. In validation, seven failures involved fusion and one fell short. The incumbent failed the minimum of one clean recovery, so only two stalls supported the full fresh comparison. Path 1 changed the physical state on all eight injuries despite tying on every score.

## Other leads

The original nine paths contain six distinct slot recipes when transplanted to one background. Paths 1/5, 2/6 and 3/7 coincide. Adding all 56 ordered opposite-sign signal-output pairs gave 58 unique feasible recipes per stall. The first fresh panel included every original recipe and each background’s best training-silent pair. No training pair qualified, so these fresh observations are exploratory.

- **Path 3 on 4200062** had a silent first edit and saved 193.75 steps versus P and 312.5 versus B in validation. AB recovered five times, P four. This was three wins, four ties and one loss versus P (one-sided sign test p = 0.3125). It had been 50 steps slower than P in training. Seed 74608 accounted for 1,350 of the 1,550 total steps saved. Its target weighed 3,882. P ended at 3,491 and AB at 3,494, the smallest passing integer mass. Removing just that seed leaves a 28.6-step mean gain. Rescoring the same tracks at 89% and 91% instead of 90% gives mean changes of −6.25 and −162.5 steps saved. That sensitivity check was exploratory.
- **Path 4 on 4200033** saved 200 mean steps versus P and 150 versus B. Clean recoveries rose from three to five. A diverged on the very first step in every fresh injury. It also diverged during training, where the double tied P in the mean. On 4200062 the apparent 225-step gain from Path 4 was matched by B alone.
- **Path 4 on 4200031** rescued one injury. It failed the silence check and one intact viability check. The other tested pairs on that history had zero clean recoveries.

## A second panel points to a single edit

After seeing the first results we [specified a separate follow-up](FOLLOWUP.md) for the two backgrounds that supported clean recovery. We kept all their frozen diagnostic recipes and single controls and took eight more eligible injuries each. Positive numbers below mean faster recovery. Each panel stands on its own.

| History and path | Training gain vs P | First fresh gain vs P | Second fresh gain vs P | Second fresh gain vs B | Second clean P / B / AB |
|---|---:|---:|---:|---:|---:|
| 4200033 · 1 | 0 | 0 | 0 | +6.25 | 2 / 1 / 2 |
| 4200033 · 4 | 0 | +200 | +31.25 | −125 | 2 / 2 / 1 |
| 4200062 · 1 | +83.33 | −375 | +156.25 | −118.75 | 6 / 7 / 6 |
| 4200062 · 3 | −50 | +193.75 | +87.5 | −187.5 | 6 / 7 / 6 |
| 4200062 · 4 | −50 | +225 | +606.25 | 0 | 6 / 8 / 8 |

**Slot 97 −12 on 4200062 is worth retesting by itself.** It is Path 4’s B edit. Across the two fresh panels it improved clean recoveries from 10/16 to 13/16 with nine faster scores, six ties and one loss. It passed all 16 intact viability checks. Adding A (slot 145 +12) left all 16 scores unchanged. B alone saved 225 and 606.25 mean steps in the two panels, although it cost 50 steps on the three training injuries. The first fresh panel gave just 25 steps of gain at the exploratory 89% cutoff. The second gave 443.75. These data support a background-specific single-edit lead. They do not meet the advance rule on training.

Path 1 did rescue an individual injury in the second panel. On 74711, P and A failed, B recovered at 750 and AB at 200. On 74719, AB failed while P and B both recovered. Across the 16 fresh injuries on this background, AB had nine clean recoveries against P’s ten and B’s twelve. Path 3 also fell behind B in the second panel.

**Decision.** Keep the mutation rule unchanged. The strongest next test is to fix slot 97 −12 on 4200062 in advance, match it against the incumbent and the double, and evaluate on a larger separate panel. The three training injuries missed this potential gain. Include both timing and recovery counts and check the mass threshold. A controller search imposed after injury cannot demonstrate that a population would find, inherit and retain these changes autonomously.

## Evidence and checks

- [Starting controllers](backgrounds.json), [calibration](calibration.csv), [ordinary proposals](singles.csv), [pair screen](training.csv) and [search history](summary.json)
- [Candidate lock](lock.json), [first panel comparisons](validation.csv), [outcomes](outcomes.csv) and [arm mapping](pairings.csv)
- [Second panel comparisons](followup/validation.csv), [outcomes](followup/outcomes.csv), [arm mapping](followup/pairings.csv) and [summary](followup/summary.json)

The first panel screened 9, 10 and 27 worlds for histories 4200033, 4200031 and 4200062 respectively to get eight eligible injuries each. The second screened 9 and 27 on the two retained backgrounds. Pair eligibility depended on the starting world and the original intact controls. In both panels all diagnostic recipes on a background share injuries. The 174 training pairs share first edits and are also correlated. Sign tests in the tables exclude ties, are one-sided and unadjusted, and are descriptive only.

The [CPU replays](cpu-replay.txt) of Path 1 on training seed 74501 for 4200033 and 4200062 independently applied the edits and matched all eight GPU hashes, recovery scores and first-edit silence checks. The analysis reconstructed fresh scores from both tracking cadences, checked the frozen input digests and rechecked the proposed moves. Simulation rules, golden pins and frozen preregistration are unchanged.
