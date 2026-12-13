# plan-opus · Claude Opus 5.5

# Round 2 · Lime · experimental review

**Verdict:** the design is sound: separate conservation is the right test. As written, though, its most likely outcome, one genotype with two states, would pass the gene-type criterion. Five revisions, in priority order:

1. **Add a fixed-gene state control.** `clone` starts boneless with gene 0, so it never builds bone and says nothing about haves and have-nots. Add `clone-k`: lime 288, mutation off, every founder carrying the same nonzero bone gene (say the dev-seed mean from `lime-3`). If `clone-k` shows the same depth/diet split and passes the recovery test, the lime result is environmental sorting of matter, not evolution. Giving founders a gene is only banned under G3; this is a control arm.

2. **Pre-state the conditional-strategy null and score it.** Rule 3 makes a high bone gene almost free when lime is short. Carrying it unexpressed costs nothing, and the body floats like a boneless one. The expected equilibrium is everyone carrying a high gene, with bone set by luck: a uniform genotype. Make the haves-and-have-nots share a criterion, not a report. For example, if more than 30% of bodies hold under half their allowed bone inside one gene peak, the verdict is "state, not type". Also say whether the G3 steering fix, which does give the gene a cost, is in or out before freezing.

3. **Give the bimodality test a neutral yardstick.** Mutation clamped at 0 piles bodies at the floor, and a gene that has gone neutral (have-nots never express it) drifts. Together they can produce "two peaks" with no selection. Require the bone gene's bimodality to exceed the unread mark's in the same tank, and to be absent from `idle` at the same threshold.

4. **Run the coexistence test on `shuffle` too.** At present `shuffle` is read only on diet. If two types persist and recover there, inherited matter, not genes, carries them. Re-pick the donor's genes but keep rule 5's shedding, so the newborn's bone matches its new gene.

5. **Fix the recovery window in generations, not days.** Thirty days may be under two generations for large adults (round 1's adult size was over 40 and rising). State a minimum: survivors' lines must have divided at least twice. Also record how much lime each cull frees. Culling the heavy type releases lime and culling the light one does not. That asymmetry is the mechanism, not a flaw, but it should be reported, not read as symmetric.

Smaller points:
- Whole-seed bootstrap doesn't fit seed-count criteria. Either bootstrap the counts or drop the claim.
- Add `idle` and `shuffle` to the paired frames, so a viewer's "two kinds" can be checked against neutral and gene-swapped tanks, as with seed 101.
- Give G2's handling time its own dev check. It changes what a mouthful is worth, and it is close to candidate B, the jaw, arriving early.
