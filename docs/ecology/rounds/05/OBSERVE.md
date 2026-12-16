# Round 5 Observation — Watching Round 4 (`morph`) Live

Observed `/morph/?seed=101&skip=28800` live at Day 31 (`246 living`, `avg 4.8 segs`) in both full color (`docs/ecology/rounds/04/evidence/seed101-day31.png`, MP4 `seed101-day31.mp4`) and pure-black silhouette mode (`seed101-day31-silhouette.png`):

1. **What works well:** Regional tissue specialization is visually immediate without any overlay — warm amber/ochre armored spines carrying luminous emerald-teal lateral lobes and paired golden mandibles. Pure silhouettes distinguish compact juvenile buds from elongated multi-lobed adults.
2. **Remaining authorship / ecological bottleneck:**
   - Every single reproductive event is still a hardcoded 50/50 clonal split (`floor(mass / 2)`). There is zero evolutionary trade-off between releasing a cloud of tiny drifting spores (`r`-like dispersal) versus investing heavily in a single large well-provisioned juvenile (`K`-like resilience).
   - Juveniles express the exact same axial and lateral tissue ratios as adults from tick 1 of life. A benthic armored predator cannot evolve a buoyant, translucent pelagic larval stage that disperses in sunlit upper waters before undergoing paid metamorphosis into a heavy adult!
3. **Direction for Round 5 (`ontogeny`):** Replace hardcoded 50/50 splitting and constant lifetime expression with conserved variable-clutch reproduction (`prop, inv`) and paid mass-triggered metamorphosis (`jax, jlat, meta`), tested in a clean 2×2 design (`evolve`, `fixed_split`, `no_ontogeny`, `both_off`).
