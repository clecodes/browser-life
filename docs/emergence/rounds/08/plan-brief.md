# Round 8 · Stay: plan review

Review the attached plan (PLAN.md) before anything is run on fresh seeds. Also attached: the selection (SELECT.md), the observation note it rests on (observe.md), and round 7's results (RESULTS-r07.md). The world's code is `apps/lab/src/emergence/r08/model.ts` and the runner is `docs/emergence/rounds/08/run.ts`; you may read both. Do not read other files under `docs/emergence/rounds/08`.

The owner's pace: about 8 seeds, a panel that runs once, one code review, no forks after the panel unless the result is positive. So what is not measured in this panel will not be measured.

Say, concretely:

1. Whether the seven arms can answer the question asked, and which of the plan's names could be given for a reason other than the one the name states. The plan admits two confounds (a stop on a number stops it in eater and eaten alike; a line that cannot mutate may lose for reasons unrelated to eating). Are there others? Is there one cheap arm or one cheap count that would remove a confound, and is any arm not worth its place?
2. Whether the counts and thresholds can come out either way, and whether "keeps" at 5 of 8 and "loses" at 2 of 8 are fit for 8 seeds.
3. Whether the marking rule (a grown gape over 32 by inheritance, on day 150) splits the tank where the question needs it split.
4. Whether what round 9 is committed to follows from each named outcome, or commits too much on 8 seeds.
5. Anything in model.ts or run.ts that does not do what the plan says.

Be specific. Give the change you would make, not a general caution.
