# review-opus · Claude Opus 5.5

**Verdict:** Round 03 passes its pre-registered screen, but only narrowly. The evidence supports "candidate" status and nothing more.

- **Criteria met:**
  - All three extension contrasts have positive lower bounds: vs soft 0.348, vs universal 0.225, vs shuffled 0.015.
  - Supported has the best extension rate, and its mean largest-cluster share is 0.21, under the 0.5 limit.
  - Universal, with a share of 0.81, is the percolating arm.
- **Weak specificity:** against shuffled, the lower bound is barely above zero. Cycles (CI −0.67 to 1.51) and mergers are no different. Shuffled also cures *more* bonds (2023 vs 1669). So it is not shown that *support* drives extension rather than how much hardening happens.
- **Low absolute rate:** about 0.39 extensions per interval, roughly 8 per world over the late half. Mergers (0.85) outnumber extensions.
- **Possible conflation:** an "extension" can be acyclic fragments merging into a cyclic component (`03.ts`, the `parents` filter keeps only cyclic contributors). The code never checks that the old cycle contains hardened bonds.
- **Missing from the evidence:** heredity tracking (`parent: 0` always), the time controls, and the early, mid and late views. Any inheritance claim is unsupported.
- **Minor:** `r % edges.length` and `r>>>29` come from the same draw, a small nucleation bias that applies to every arm equally.
