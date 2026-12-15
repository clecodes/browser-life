# council-ecology · Claude Opus 5.5

## Ecology seat: a wide mouth costs drag

**The gap it fills.** In the current model a wide mouth costs nothing. Swimming cost is `thrust³ · area16(mass) / 4096` (`model.ts:881`), and the mouth is not in it. The first look shows the result: every living tank ends with a median mouth of 12, the top of the range, in hunters and sippers alike. So "made" can never mean more than "one dial ran to its ceiling", because nothing pushes back. In real fish, gape trades against streamlining: a large jaw means more frontal area and more drag. Pickers and ram-feeders differ in head shape for this reason.

**The rule (one line, and it is a new rule).** Multiply the drag term by the mouth's share of the head:

`drag = floor(thrust³ · area16(mass) · (mouth + 4) / (4096 · 15))`

That leaves a mouth of 11 at its present cost. A mouth of 12 pays about 1.07 times, a mouth of 9 about 0.87, and a mouth of 4 about 0.53. Basal burn is unchanged. The rule is integer, and its bounds need checking against `mulShr`.

**The trade-off that stops a generalist.** A sipper gains nothing from a wide mouth: at oil 8 to 20, a mouth of 8 or 9 still takes a 16-wide particle. A hunter needs a wide gape to fit prey. A body that keeps both pays drag on every stroke for a jaw it seldom uses, so selection should split the population rather than push it all one way. Sit-and-wait hunting also becomes cheaper than chasing, which is a second split the tank could find on its own.

**What a viewer would see.** Mouths are already drawn at their true gape, but today every jaw looks the same. With this rule there should be two head shapes: large, wide-jawed red fish that hang and drift, and small, narrow-mouthed pale fish working the plants. Jaws differ, not only body length.

**What it removes and keeps.** It removes the free ceiling on the mouth, and it pairs with founders of mouth 9, which cannot swallow their own kind. That way the hunters are not handed over at the first tick. It keeps the uniform lift of 16, the fixed plants, the steering senses, the mouth's swallow-whole window and the absence of ageing.

**Experiment and control.** Founders with a mouth of 9 and mutation on, about 8 fresh seeds, two arms:
- **Base:** Veer's world.
- **Gape-drag:** the same world with the rule above.

Each tank is copied with mutation off. Counts are taken over days 451 to 550 on grown bodies:
- H, the hunter count, as in round 9.
- The difference between the hunters' and the sippers' median mouths.
- Thrust averaged over half a day (`work`), for hunters against sippers.

**Prediction:** under gape-drag, hunters' median mouth is at least 11 and sippers' at most 9, a gap of at least two steps, on 6 or more of 8 seeds. The sippers' mouths fall below the founders' 9, so evolution moves away from the author's start in two directions. Under the base, the gap stays at most one step, as the first look showed.

**I am wrong if:**
- the gap is under two steps on 3 or more seeds (the cost is too weak or the split isn't real);
- H in gape-drag falls 3 or more tanks below the base (the cost kills hunting rather than shaping it); or
- both ways of living narrow together (that is just a cheaper world, not a split).

**Timing: hold it unless the panel has a spare arm.** It adds a rule, and the brief asks for few arms and one review. If made-or-given takes the whole panel, mark this for the next programme. Its argument for a place now: it is the only thing that lets "made" mean divergence rather than a dial returning to the author's 11. Without it, the page should say plainly that mouths run to the top of their range in every living tank.
