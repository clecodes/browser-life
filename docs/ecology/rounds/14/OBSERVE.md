# Round 14 Observation — Starting from Round 9 (`colony`)

## Exact Bottleneck Blocking a Major Multicellular Transition (Diagnosed in Round 9)
- In Round 9 (`colony`), strictly solitary clonal founders (`stickProb = 0`) formed transient sharing pairs (`8.1%` of zooids, raising total standing biomass `+41.8`), but **solitary forms dominated** (`meanStickProb = 1.83` vs `2.03` neutral drift in `adhesion_off`, `col3Frac = 0.002`).
- **Why:** Connected zooids paid tether link energy (`6E`) and drag penalties WITHOUT gaining any nonlinear individual/colony survival or foraging advantage over detached solitary daughters!

## Round 14 Target (`gape`)
Introduce two genuine physical advantages of multicellular cohesion grounded in experimental evolution (*Chlorella*/*Chlamydomonas* under phagotrophic predation):
1. **Gape-limited predation on connected colony span:** A predator's mouth gape must exceed the target connected component's **effective physical span** (`r_colony`) to swallow/bite it cleanly (or suffers steep geometric resistance when `jawGape < colonySpan`), giving multi-zooid colonies a genuine physical size refuge from small/medium predators!
2. **Germ-line single-spore propagule dispersal** (`sporeMode`): Interior/germ zooids can release single-cell dispersing propagules while somatic chains keep their size-refuge shield, plus aligned-tether form-drag reduction!
Test whether `evolve` crosses the major transition (`col3Frac`, evolved `stickProb > adhesion_off`, colony-level fecundity) against `predation_off`, `adhesion_off`, and `gape_off`!
