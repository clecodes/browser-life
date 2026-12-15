# plan-opus · Claude Opus 5.5

**Verdict:** as written, the plan's two decisive counts are already settled by the development seeds, and the base-choice rule rewards the rule for working as built. Changes in priority order:

1. **D and T are already decided, so rule 1 can never let light in.** On every development row, even plain `veer`, each third of the water holds at least 18% of bodies. So D passes everywhere, and "D in 3 more than `veer`" cannot happen. T needs 10 sippers, but `sun` rows have 1 to 8 "mostly particles" bodies, so T fails everywhere (your forecast 7). Replace both with counts that could go either way:
   - D′: hunters' median height minus the largest other way's, at least 25% of the water's height.
   - In the sun arms, T′ counts ten bodies that are four fifths light alongside ten hunters.

2. **A has an escape hatch through "mixed".** In `sun`, most bodies are mixed, so if mixed counts as "one other single way", A passes on hunters alone. Write down now that mixed does not count, which is also what the librarian's reading implies.

3. **Z measures the rule doing its job, not something that emerged.** A rule that sinks large bodies will sort a tank by current oil, partly just by life stage.
   - Score Z on **inherited adult size** (bottom third against top third), not on current oil.
   - Add one cheap count: median inherited `up` (in the genome, `model.ts:775`) in each deep arm against its plain arm, on day 300 and day 550. Swimming upward more is an evolved answer; a size split with no shift in `up` is sorting.
   - Rule 2 should use these counts, not Z.
   - The threshold of 1.5 also sits where the development rows already are: deep looks give 1.1 to 1.6 (a coin flip in `veer-deep`), and the 2-width `sun-deep` rows give 1.45 to 1.64.

4. **The deep rule lowers everyone's lift, not just large bodies'.** `lift(1,2)` is 8 and `lift(8,2)` is 0, so no body ever gets the plain arms' 16. A deep arm differs from its plain arm in both the slope and the average lift. The cheapest fix is a **flat-lift arm**: `veer` with every body given the lift a deep `veer` tank averages, about −2. Fund it by dropping `veer-deep`; `sun-deep` is the arm the question is about.

5. **The still point was tuned.** Moving it from 3 widths to 2 raised Z on the very data the panel scores. The premise is a fair reason, but the plan should:
   - say the move followed a look at size by depth;
   - fix Z (or its replacement) as a check that the rule acts, never as a finding;
   - add "a different still point might differ" to Limits.

6. **Rule 3's tie-break leans to fewer rules, and rule 2 needs both "no harm" and Z.** Require D′ or the `up` shift as the "can be seen" test, so a tank is not chosen only because its counts can't tell the arms apart.

7. **`model.ts`:** `lift` matches the plan's numbers (3, 0, −4, −8, −16), and `>>1` rounds toward the sand, as its comment says. Two gaps between the code and the plan:
   - The plan says "every grown body sinks", but the drift is added after thrust is paid for (`:795`), so nothing charges directly for holding depth: a body pays only for the upward thrust it chooses, through its inherited `up`. State that.
   - A founder at adult size 16 already sinks at 4 a tick from birth, so sinking is in force from day 0, not only for bodies that grew.
