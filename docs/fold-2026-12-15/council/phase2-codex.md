The write approval failed in the read-only checkout, so [phase2-codex.md](docs/fold-2026-12-15/council/phase2-codex.md) is still empty. The council answer follows.

## Q1. Thrust from outward hairs

**Rule**
- During force accumulation, each wall bead with a live outward fiber root gets a force directed from the root toward the wall bead. Skip zero-length links and use the existing move limits.
- Uneven hair placement gives a loop net thrust. Hair birth and decay change its heading.

**Dial** `thrust`, default 0. The ambient medium supplies the reaction.

**Prediction** `G_HAIR` (byte 3) rises from sparse starting coverage. Daughters with hairs should escape clumps more often and reach food beyond their founder’s patch.

**Falsifier** Compare thrust on and off with ordinary hairs growing and costing food in both arms. Hold both growth-byte reads fixed across founders and swap founder positions in paired runs. Measure sister separation after pinch and how often different lines draw from the same food cells during local shortages. A rise in the hair byte alone fails the mixing claim.

**Likely failure** Dense fringes cancel their own thrust, and contact limits can pin daughters before sparse hairs can pull them free.

## Q2. Wear at sharp bends

**Rule**
- At wall decay, compute each bead’s bend as `1 − dot(u, v)`, where `u` and `v` are the unit tangents along its incoming and outgoing bonds. Skip degenerate bonds.
- Add `wear × max(0, bend − threshold)` to its decay probability, capped at one. Use the existing seeded draw and guarded wall removal. Each removed bead becomes one waste unit.

**Dials** `wear`, default 0, and `threshold`, set above the bend of a typical round wall bead.

**Prediction** `G_KB` (byte 5) rises. Stiffer walls made wider folds in S2. If their tips cross the bend threshold less often, they should survive longer at matched growth settings.

**Falsifier** Hold both growth-byte reads fixed across founders. Compare local wear with a control that shuffles the same per-tick wear increments among wall beads. Start with size- and fill-matched round and folded loops. The mechanism predicts a larger survival penalty for folded loops and a stronger upward stiffness shift under local wear.

**Likely failure** Grains in tight corners can veto wall removal precisely where wear is strongest. With growth bytes free, faster wall replacement may then dominate.

Both rules add linear work over particle slots and preserve the matter ledger. Zero strength bypasses all new arithmetic and draws so existing runs replay bit for bit.

**Build Q1 first.** Sister separation is measurable within one generation. Shared feeding under local shortages then tests whether that separation changes who competes with whom before adding shape-dependent survival.