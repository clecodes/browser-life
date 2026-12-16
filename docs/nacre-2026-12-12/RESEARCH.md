# Nacre · Can a shape outlive its builders?

**If two arrangements use the same pieces, could we tell which one had been there by looking only at the next assembly?** A second question follows. Could that new assembly pass the distinction on after the first trace is gone?

In [Tidepool](../tidepool-2026-12-12/RESULTS.md), leaving a bridge alone yielded 186 new grains from the original members across 48 comparisons. Cutting it yielded 187. Those counts tell us little about *how* the new grains were connected. In [Loom](../loom-2026-12-12/RESULTS.md), 74 of 2,784 old productive connections had returned and worked again by the last cut snapshot, alongside 67 rotated alternatives. In [Imprint](../recursive-2026-12-12/imprint/RESULTS.md), two distant, independent pairs could pass a detector for a longer span. These failures suggest scoring a connected arrangement against a plausible rival.

## Four clues from primary work

| Observation | Design implication for an artificial world |
| --- | --- |
| [Khuong and colleagues, 2016](https://doi.org/10.1073/pnas.1509829113) modelled how earlier deposits affect later placement. The lifetime of the local cue influenced the architecture in their simulation. | Give marks a finite lifetime. Vary it relative to the time between encounters. A lasting cue can explain repeated construction on the same site. |
| [Alseth, Hendricks, Patitz and Rogers, §§3–4](https://arxiv.org/pdf/1503.01244) designed signal-passing tiles that build a frame around a hole-free planar shape, detach it and fill the frame. | A local interface can hold a distributed record. The observer can recognise a shape while the simulated pieces see only nearby contacts. |
| [Alseth, Hader and Patitz, 2022](https://arxiv.org/abs/2206.03908) proved that some 3D shapes in their tile model require deconstruction to recover their geometry. | Decide what an exposed surface can record. Two groups with identical exteriors can hide different internal links. Test only distinctions the proposed channel can carry. |
| [Zeravcic and Brenner, 2014, Fig. 1](https://pmc.ncbi.nlm.nih.gov/articles/PMC3918771/) simulated clusters with designed interactions. Release from the template and folding into a stable shape were separate steps, and folding could fail. | Measure an unsupported assembly after release. Report failed and partial forms. A successful design demonstrates what its rules allow. |

## Tests worth separating

These are design suggestions. The [plan](PLAN.md) specifies which tests this experiment runs.

1. **Shape specificity.** For example, a junction with arms of lengths 1, 1 and 3 and one with arms of lengths 1, 2 and 2 both use six pieces and five links. Even the degree counts agree. Distances along *connected* arms distinguish them. For bent chains, compare the ordered turns. Decide ahead of time which rotations or reflections count as equivalent.
2. **Memory after removal.** Let each donor write its own traces. Clear all original pieces and contacts before scoring new construction. Account for their matter. Give paired recipients the same starting material, forcing and random draws. Keep donor identities and the reference shapes private to the observer.
3. **Where the information lives.** Exchange traces between otherwise identical recipients. Move an intact trace to a new location. In a separate comparison, scramble the relationships while preserving trace quantity, ages and costs. Include an empty control to measure spontaneous recurrence. Count how often the outcome fits each donor, including ties and empty starts.
4. **Another transfer.** Once the original marks and pieces are gone, let only the newly built material leave traces in a clean recipient. Remove those writers too. Check for the original distinction again. A single persistent mould can support many rebuilds. A second independently written mould is stronger evidence for inheritance. Neither outcome alone establishes ongoing evolutionary change.
