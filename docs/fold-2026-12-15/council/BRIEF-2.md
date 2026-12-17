# Fold council, round 2: two mechanisms

Read first, in this checkout: `docs/fold-2026-12-15/NOTE.md` (what the world showed), `SPEC.md` (rules),
`DECISIONS.md` D24 to D26, and skim `apps/lab/src/fold/model.ts` (tick phases, growth, light, pinch).

Where it stands: wall loops grow, fold, pinch into daughter bodies that inherit eight bytes. In a population under
drifting light the only thing selected is the wall-growth byte (lines that grow wall faster out-breed others).
Each founder's descendants stay where the founder was placed, as a packed clump; body shape has no consequence.

Answer two questions, each with ONE minimal mechanism (rules local to beads, grains and the grid; no declared
bodies, no fitness function):

**Q1. Separation or mixing.** What is the smallest rule that makes sister bodies move apart, or lines mix across
the dish, so that bodies of different lines meet and compete for the same food?

**Q2. Shape matters.** What is the smallest rule by which a body's *shape* (folded vs round, hairs, size) changes
how much food it gets or how long it lives, in a way that is not simply "more wall growth wins"?

Hard constraints: deterministic (only + − × ÷ sqrt in the step; seeded integer event stream); exact matter ledger
(matter = particles + food + waste); off by default and leaving existing behaviour bit-identical when off; O(n) per
tick; at most three new dials each. Existing pieces you may lean on: hairs (outward fibers), struts, the food and
waste grid with diffusion, light patches that turn waste to food, ambient pressure, wall stiffness byte.

For each answer give: the rule in five lines or fewer; the dials; **which byte you predict selection will move and
in which direction**; the control that would falsify it; and the most likely way it fails or is gamed (for example
by reselecting wall growth). Then say which single one of your two you would build first and why.
Under 600 words. Do not edit any file other than the answer file you are told to write.
