# Haven · Who gets to use the shelter?

[Wake](../wake-2026-12-12/RESULTS.md) verified 32 three-assembly sequences in 11 unplanted tanks. Most were four-link loops. In eight longer runs the final observation window contained two such sequences, both four links long. Does the water left by a larger assembly help its successors keep building?

## Evidence behind the hypotheses

| Primary source | Finding in that model | Implication for the tank |
|---|---|---|
| [Lehmann, 2008, equation 10 and Fig. 1](https://onlinelibrary.wiley.com/doi/full/10.1111/j.1558-5646.2007.00291.x) | A delayed environmental effect can favour a constructor when its future beneficiaries are especially likely to carry the constructor's lineage. Spatial dispersal changes that overlap. | Measure where the benefit travels and how long it lasts relative to the arrival and assembly of new grains. |
| [Krakauer, Page and Erwin, 2009](https://www.journals.uchicago.edu/doi/10.1086/593707) | Access by proximity and a particular ability to exploit a niche are separate routes to retaining the benefit of construction. | Test proximity and geometric fit separately. A sheltered site could favour the first arrival, whoever sent it. |
| [Wetherington and Keymer, 2020, Fig. 6](https://pmc.ncbi.nlm.nih.gov/articles/PMC7308365/) | Constructors had an advantage over exploiters when their construction and colonization neighbourhoods overlapped closely. Broadening the construction neighbourhood eroded that advantage. | Compare a narrow downstream patch with a displaced or diffuse one at the same total budget. Look for unrelated arrivals taking advantage of the patch. |
| [Chiba, Suzuki and Arita, 2020, §4](https://pmc.ncbi.nlm.nih.gov/articles/PMC7805702/) | In a physical simulation with virtual builders, inheriting the birthplace increased mean fitness. Retaining objects decreased it. | Material that helps a structure persist can obstruct its replacement. Count complete handoffs as well as surviving bonds. |
| [Taylor, 2004, sets I and V and discussion](https://www.tim-taylor.com/papers/taylor2004niche.pdf) | In one artificial-life model, environmental changes induced by inhabitants drove longer genomes. The trajectory depended on the mortality rule and on how copying errors scaled with length. | Large structures have more ways to fail an exact match. Report both link-level outcomes and complete connected descendants by starting size. |

These models motivate tests. They use different notions of inheritance, competition and complexity. Their numerical results do not transfer to this lattice.

## Council proposals for distinguishing the mechanisms

1. **A public benefit.** Fork a discharge with and without its environmental effect. Hold the original geometry-carrying signal, material inventory, forcing and random keys fixed. Compare total construction and the fraction of all starts that complete another discharge. A larger bond count alone could reflect slower turnover.
2. **A spatial head start.** Shift the environmental effect sideways while leaving the original signal in place. Keep the same intensity, shape and duration. Compare the changes in complete descendants and unrelated groups per starting opportunity. Large effects in this test can arise purely because descendants reach the patch first.
3. **A fit to the builder's architecture.** At the same destination, cross two recipient shapes with two builders' environments. Wake's 22 and 33 stacks occupy the same sites, with different bridge spacing. For each recipient, compare the matching legacy with the other legacy and with an empty baseline. Check both directions. An unrelated copy with identical geometry and exposure must get the same physical treatment. This test probes fit. Actual preferential access by descendants still needs a shared-world measurement.
4. **An advantage for complexity.** The matched stacks are equally large. Also compare simpler assemblies and structures with more junctions. Track the gain from environmental modification within each starting class, count resource or energy costs, and look for an advantage after several turnovers. A few selected successes can establish feasibility. Shorter structures may still win over time.

The central constraint is that local rules can read occupancy, charge, flow or shelter. Only the observer should know who built a site or who might inherit it. These are proposed controls. See the experiment's plan and results for which comparisons were run.
