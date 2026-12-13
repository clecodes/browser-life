# reflect-opus · Claude Opus 5.5

**Verdict: nothing is being repaired. The results show the bond mechanics working, not anything building.**

- **Rebinding is the same in every arm.** Broken targets rebound about 4.1 times in all three arms, with the same-grain count at about 3.47 (CI on the difference covers 0). Gaps (7.69) and sampled edges (5.66) are identical. Rebinding happens about as often as the key stream samples those edges, which is what chance would give.
- **The closure gain only reflects path survival.** Intact and outside score identically on closed (3.09), sustained (1.75) and restored (2.41). Distal is lower only because its path was softened. The plan already says path preservation is mechanically favoured.
- **Nothing lasts.** At +1920, `final` shows no difference (the CI includes 0), and extensions are flat at about 0.33.

**Next discriminating test:** compare rebinding with what sampling alone predicts, edge by edge. At 5760, break the targets and also break matched non-cycle edges. Then swap the target endpoint grains for fresh loose grains. The claim needs target rebinding per sampling to exceed the matched breaks and to survive the material replacement.
