# plan-opus · Claude Opus 5.5

# Round 8 plan review: experimental scientist's seat

**1. Fix the two arms by line first. They are run but name nothing.** "In whom" is half the question, yet `eaters` and `rest` appear only in forecasts 6 and 7. Add two names:
- **The prey move**: `rest` keeps eaters and `eaters` loses them.
- **The eaters move**: the reverse.

Count A for these two arms on line 1 only (`ways[0][2]`). In `rest`, the line that mutates can become wide by inheritance just by its adults growing (see 3). Its eaters would then count toward A and pass for a rescue.

**2. Add one cheap control arm, `still-random`.** Mark a random set of the rest that matches the eaters' line in number, and freeze it. If that set also falls under a tenth by day 550, "a line that cannot change loses" is shown. The `eaters` and `rest` arms then read only through A, not through C. That is eight more tanks, and every arm earns its place.

**3. The marking rule mixes mouth with adult size.** `feeding = gape(adult-1, mouth)`, so whether a body is "wide" moves with its adult size:
- mouth 11 at adult 24 gives a gape of about 31, so it is marked as the rest;
- mouth 9 at adult 46 gives about 32, and mouth 10 at 46 gives about 35, which counts as wide.

On the small-adult seeds (704, 705 and 708 had a median adult size of 24 on day 100), mouth-11 bodies fall into the rest. In `live`, as adults grow, rest bodies cross into "wide" without any change of mouth. Report both rules: mark on the inherited mouth (11 or more) as well. Also note that `mouth` does not fix the gape, since a free adult size still moves it. Only `both` fixes it.

**4. Judge each seed against its own `stop`.** Two `stop` copies of eight lost their eaters with nothing able to change. Seeds where `stop` loses say nothing about `size` or `mouth`. Give the rule as "A holds in the arm in at least k−1 of the k seeds where `stop` holds" (and "loses" at a third or fewer), not 5 of 8. Under the absolute rule, a `stop` that lands on 4 by chance cancels every name, and on 8 seeds that is a real risk.

**5. Round 9's commitments go further than the names support.**
- "Size is what moves" does not say whose size. `fits` takes a thing only if `w·SLIP ≥ g`, so an eater whose gape grows lets small prey slip out. In that case, raising the mouth's ceiling would make things worse. Tie the raise to "size moves" **and** "the prey move".
- "Contrast does not repeat, so leave Bask" should first pool with round 7 (6 of 8 against 0 of 8). Leave only if the pooled contrast fails.

**6. Code.** The stops do what the plan says. Every draw is still made, the stop is per number or per line, the mark is inherited (`tag: parent?.tag`), and `forkHash` is taken after marking, so it matches across all seven arms. Two gaps:
- `wide` and count D read `feeding()` and `fits()` from the genome as the plan states, but `ate[][]` counts bites by **line**, not by whether the eater is wide. Add the eater's wideness to B.
- No newborn-size cap applies to class 3, which is fine.

**Other points.** This round adds no rule, so nothing is supplied and nothing new is there to see. The risk to watch is reading A falling as progress. B and C must be reported beside every A.
