# plan-opus · Claude Opus 5.5

**Verdict:** the 4-letter count is confounded with chain length. The plan can be falsified, but it doesn't yet test a protected unit.

- **Length confound:** less loss when a bond has neighbours makes chains last longer. Longer chains contain more 4-runs, so "serial 4-letter releases" can rise even if every handoff is just adjacent triplets that happen to finish together.
- **Embedded double-counting:** one 6-run contains three 4-runs, and "long runs may be embedded". The primary mean can be inflated by a few lucky long releases.
- **Weak permutation control:** it matches how many sites have low loss, but not where they are. Low loss given to isolated bonds barely matters, so beating this control is nearly automatic. Universal loss 1 is the honest control.
- **Unset thresholds:** "repeated" and "multiple worlds" have no numbers. If late 4-runs are near zero in every arm, nothing can be concluded.

**Smallest decisive revision:** make the primary endpoint serial maximal 4+ releases ÷ serial triple releases, per world, counting each child line once. The excess must have a positive lower bound against universal loss 1 and against a permutation that only reassigns low loss among bonds that do have lateral neighbours. Set the 6-letter breakthrough threshold before running.
