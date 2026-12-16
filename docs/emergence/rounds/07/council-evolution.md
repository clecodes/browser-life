# council-evolution · Claude Opus 5.5

## Round 7 proposal: Budding, an inherited birth share (built on Bask)

**The rule.** A body divides at its inherited adult size, as now. What changes is the split. It is now set by a tenth inherited number, the **birth share** *s*, from 1/16 to 8/16 in steps of 1/16, mutating by one step like the other nine. The daughter gets ⌊*s*·oil⌋ units, plus stochastic rounding with the remainder going back to the parent. The starvation line becomes half of a body's own birth oil. At *s* = 8/16 this is exactly today's rule (half of a half is a quarter of adult size), so the control reproduces round 6 body for body.

**The physical trade-off.** This is the offspring size-against-number trade-off (Smith–Fretwell), imposed by matter conservation and by two rules that already exist:
- **Small buds grow fastest.** Light catch scales with surface (width²) and oil with width³, so a small bud gains the most per unit of oil.
- **Being small is also dangerous.** A body narrower than a mouth but at least half its width can be swallowed. A bud of 2 units (about 20 wide) falls into the empty 16 to 27 gap and becomes food for the middle band that is now idle.
- **The safe sizes cost something.** Bodies are safe when tiny (under half an eater's gape) or large (over its gape). Large buds are safe but few, and they grow slowly.

No single *s* is best against every gape. Each predator's window favours a different budding strategy, and each budding strategy feeds a different gape. That feedback can produce a chain of three: tiny-budding light-catchers, mid-gape bud-eaters, and wide eaters of mid-sized bodies. No rule names it. The counts of clusters and of links could have come out at one, two or four.

**What it removes and what it keeps.** It removes the authored "divides in two equal halves". It keeps light catch, the gape window, the mouth-versus-light cost and the spread of spent matter.

**What a viewer would see without overlays.** Large sailed bodies trailing clouds of small specks. Medium bodies with open mouths moving through those clouds. A few wide, sail-less bodies among the large ones. Today the tank shows two sizes; this would show a visible range of sizes.

**What the author still chooses (one new number, one changed line):**
- **The range of *s*.** Its lower end does decide one thing: if 1/16 of a typical adult were already narrower than half every gape, buds would be invisible to everyone and there would be no middle link. I'd state this before the freeze and not tune it.
- **The starvation line relative to birth oil.** This is forced by keeping the control identical to round 6. It adds no named food, part, type or channel.

**The experiment.** 8 unseen seeds, 800 days:
- **`bud`:** the main arm.
- **`half`:** the control, *s* fixed at 8/16. It removes only the new rule.
- **`bud-frozen`:** a copy of each `bud` tank at day 300 with mutation off.
- (Optionally, `bud6` from narrow-mouthed founders.)

**What would show I'm wrong.** The measure is the joint distribution of (*s*, gape), with gaps between clusters fixed before the freeze. The proposal fails if, on every one of the last 100 days, three or more clusters of at least 10 bodies each, each joined to another as eater and eaten, appear in fewer than 4 of 8 `bud` tanks, or in more than 1 of 8 `half` tanks. It also fails if `bud-frozen` loses them, or if *s* collapses to one value. A third falsifier: if the specks are eaten but the middle band never forms, the empty-gap reading of rounds 3 to 6 is wrong, and the critics' "one scarce matter" reading stands.
