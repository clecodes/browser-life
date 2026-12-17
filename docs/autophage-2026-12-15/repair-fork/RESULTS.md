# Do the nine controller edits improve repair after identical injuries?

15 December 2026 · Cadence Garden · [Protocol](PROTOCOL.md) · [Earlier whole-life test](../regeneration/RESULTS.md)

**No path consistently improved regeneration.** Seven double edits had a median time gain of zero over the parent. Two were slower. Path 1 rescued one fresh case in which all three controls failed, but the result was close to the cutoff and sensitive to how the remnant was identified.

Identical starting injuries made the comparison informative. On 32 fresh seeds, 25 of 32 founder-4 injuries and 21 of 32 founder-10 injuries qualified. That gave **201 eligible comparisons across 288 path–seed combinations**, compared with 12 of 144 in the previous design on different seeds. The shared parent recovered in 45 of those 46 distinct eligible worlds. There was only one opportunity to turn failure into success. The other trials could still show faster recovery.

## Fresh results

Each case started from the same injured checkpoint within a founder and seed. P is the parent with a sham rewrite. A and B are the first and second controller edits alone. AB applies both together. Each A matched P physically at every step across all four branches on every fresh seed. A is omitted from the counts below because it always tied P. Slot indexes start at zero.

| Path | Founder | A then B | Clean P / B / AB | AB faster / tied / slower vs P | Median steps saved vs P | Median vs B |
|---|---:|---|---|---|---:|---:|
| 1 | 4 | 93 −12, 101 +12 | 24 / 24 / 25 | 3 / 17 / 5 | 0 | 0 |
| 2 | 4 | 93 −12, 109 +12 | 24 / 24 / 24 | 5 / 18 / 2 | 0 | 0 |
| 3 | 4 | 109 −12, 101 +12 | 24 / 24 / 24 | 2 / 19 / 4 | 0 | 0 |
| 4 | 10 | 145 +12, 97 −12 | 21 / 6 / 6 | 4 / 1 / 16 | −1,700 | 0 |
| 5 | 10 | 93 −12, 101 +12 | 21 / 21 / 21 | 3 / 16 / 2 | 0 | 0 |
| 6 | 10 | 93 −12, 109 +12 | 21 / 21 / 21 | 3 / 15 / 3 | 0 | 0 |
| 7 | 10 | 109 −12, 101 +12 | 21 / 21 / 20 | 3 / 16 / 2 | 0 | 0 |
| 8 | 10 | 149 −12, 109 +12 | 21 / 21 / 21 | 2 / 17 / 2 | 0 | 0 |
| 9 | 10 | 145 +12, 89 +12 | 21 / 21 / 21 | 0 / 1 / 20 | −50 | 0 |

![Per-seed comparisons of each double edit to the fastest control](comparison.svg)

Five comparisons met the 100-step gain against every control on an individual seed. Two shared the same injury on seed 74305. The nine paths reuse two founder backgrounds and several single edits. The 201 comparisons are not independent trials.

We timed the first 50-step census from which the tracked remnant stayed at or above 90% of pre-injury mass through step 2,000. Clean recovery also required continuous identity without fusion at 25- and 50-step tracking cadences. Failures scored 2,050. The main analysis used eligibility from the common starting injury alone. Counting ineligible seeds as ties also gave no positive median gains over P. All 736 fresh controller runs passed the intact light-dependence check.

No path met the preselected 100-step median gain against P. None met it against B either. The smallest one-sided exact sign-test probability was 0.0547 for path 2 against B. All 27 Holm-adjusted probabilities were 1.0. A lack of evidence for improvement does not establish equal performance.

## What changed in individual worlds?

**Path 1 rescued seed 74332 late.** All four copies began with a target of 4,214 and an immediate remnant of 3,027. They needed 3,793 mass units to qualify. P and A ended at 3,460, and B at 3,579. AB reached 3,795 at step 1,950 and ended at 3,815. Its 100-step score advantage comes from the failure penalty. The alternate component threshold of 32 also recorded recovery, while 64 did not. The primary threshold was 48. The effect is sensitive to that choice.

**Path 1 also sped up a successful repair on seed 74321.** AB recovered in 250 steps, P and A in 350, and B in 400. This is a timing gain without any failure penalty. Across all eligible injuries this double edit was slower than the parent more often than it was faster.

**Growth and repair diverged on path 4.** Across eligible seeds, the median percentage change in final whole-tile bound mass versus P was +50.9% in intact light controls and +48.0% in the injured worlds. Yet only 6 of 21 tracked remnants recovered, exactly the same count as B alone. Of the other 15, the observer lost continuity in 13 and recorded insufficient regrowth in two. Both tracking cadences lost those 13 remnants by step 500. Loss of identity does not establish physical extinction. Counting whole-tile mass as recovery would conceal this distinction.

**Decision.** Keep the mutation rule unchanged. The next informative test would use fresh parental backgrounds with lower baseline recovery, selected on a separate calibration panel. Path 1 is a candidate for that test because it produced one rescue. Freeze the selection procedure and evaluate on held-out injuries. This screen found no general route out of a plateau.

## What became of the earlier wins?

These previously seen examples are outside the 32-seed analysis. In the earlier run each genotype grew its own body before injury. Here each genotype inherits the same injured parent. The comparison changes both the developmental history of the edited arms and the resulting injury. It cannot assign a difference to development or injury geometry alone.

| Path and seed | Earlier whole-life P / A / B / AB | Same injury P / A / B / AB | Interpretation |
|---|---|---|---|
| 2 · 74111 | fail / fail / fail / 600 | fail / fail / 350 / 350 | B alone rescues the remnant as quickly as AB. |
| 3 · 74105 | 400 / 400 / 500 / 200 | 400 / 400 / 350 / 400 | The double loses its advantage. B finishes first. |
| 5 · 74104 | 1,700 / 1,700 / 350 / 350 | 1,700 / 1,700 / 300 / 300 | The second edit accounts for the gain on this seed. |
| 7 · 74105 | fail / fail / 350 / 250 | fail / fail / fail / 1,900 | Only AB clears the threshold, near the end of observation. |

The last example is worth preserving as a case study. On a target of 4,168, the parent’s tracked remnant ended at 3,686, B at 3,656 and AB at 3,789. The cutoff was 3,752. A small difference in final mass changed the binary result. The earlier timing advantage did not persist.

## How the forks were checked

1. Each seed produced two unedited parents, one per founder. At step 3,000 the CPU applied the selected injury once per parent. Each controller inherited the same pre-edit checkpoint for that founder, including the physical arrays, clock, lineage, accounting and randomness. The rewrite applied throughout the living lineage. It can affect neighbors as well as the tracked remnant.
2. The sham rewrote the original weights. A and B each changed one weight and AB changed both at that same instant. The two single edits were separate controls. No spontaneous mutation occurred. Intact light and dark branches and a separate center injury used the same controller switch at the same step.
3. All six prior parent records matched the previous assay. Independent CPU runs from the saved injuries for paths 2 and 4 on 74301 and the two highlighted path 1 cases on 74321 and 74332 matched the switched and terminal hashes and both tracking histories. The first and last fresh batches replayed byte for byte, including both source checkpoints. The reader validated each switch, injury measurement, accounting record and overlap history. The new and existing test suites run for this study passed 30 checks.
4. The experiment used the local Apple M1 Max and independent WebGPU lanes. The simulator packages, earlier experiments and frozen preregistration are unchanged. The design tests imposed edits after damage. It does not measure the chance of reaching those edits by evolution.

[Protocol](PROTOCOL.md) · [All cases](cases.csv) · [Paired times and controls](quartets.csv) · [Statistics](summary.json) · [Manifest](manifest.json) · [Reproduction instructions](../../../experiments/repair-fork/README.md) · Checkpoints and traces are kept locally (`runs/repair-fork/v1`), not in Git
