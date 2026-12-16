# Round 7 Observation — Watching Round 6 (`sense`) Live

Observed `/sense/?seed=301&skip=28800` live at Day 31 (`325 living`, `avg whiskers 1.9`, `docs/ecology/rounds/06/evidence/seed301-day31.png`, MP4 `seed301-day31.mp4`):

1. **What works well:** Zero-oracle local mouth-contact feeding produces a lively, well-distributed 3D aquarium across the full water column with crisp translucent barbels and eyespot halos.
2. **What Round 6 taught us:** Organisms swim independently without hydrodynamic wake coupling, and a 55-weight controller drifted faster than weak foraging selection could shape it (`mirrorReversal = 0.419` matched unexpressed-weight drift `0.408`).
3. **Direction for Round 7 (`web` — Ecological Relationships):** Keep the zero-oracle architecture, shrink the local controller to **14 compact weights** (zero-weight blind founders), upgrade scalar wake into a **persistent, diffusing, self-excluded 3D fluid momentum slipstream** `(wakeU, wakeV, wakeW)` coupled directly into drag and directional lateral-line sensors (`wakeLR, wakeAlign, wakeMag`), and add **conserved local nutrient–exudate cross-feeding**, tested against `social_sensors_off`, `exchange_off`, and `predation_off`!
