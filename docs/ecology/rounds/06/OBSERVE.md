# Round 6 Observation — Watching Round 5 (`ontogeny`) Live

Observed `/ontogeny/?seed=201&skip=28800` live at Day 31 (`261 living`, `avg prop 9.0`, `docs/ecology/rounds/05/evidence/seed201-day31.png`, MP4 `seed201-day31.mp4`):

1. **What works well:** Clear multi-segment anatomy, regional axial/lateral color & organ specialization, varied body sizes from buoyant upper-water buds to large banded adults, and strictly conserved integer matter.
2. **The biggest remaining authored scaffold:** Watching creatures swim, every predator, grazer, and detritivore STILL snaps directly onto exact 3D food coordinates via `findNearestTarget()` (768u radius oracle), phototrophs still have a scripted upward-climb rule, and idle bodies still have a scripted return to mid-depth `H * 0.45`.
3. **Direction for Round 6 (`sense`):** Delete `findNearestTarget()`, delete scripted light-climbing and depth-homing, replace target-selected feeding with pure local mouth-contact collision, and evolve directed behavior from **zero-weight blind founders** using paid local sensory organs (chemical whiskers over a real diffusing/decaying `plume` field, eyespots over `field.light`, wake mechanoreceptors over local momentum density) driving a `5 × 11` recurrent integer controller!
