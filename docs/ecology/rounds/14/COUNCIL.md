# Round 14 Council — `gape` (Gape-Limited Predation & Colonial Size-Refuge Transition)

## Seat 1: Major Evolutionary Transitions & Multicellularity (Claude Opus 5.5)
- **Continuous gape-limited predation:** Predator gape `G = 72 + 24·j·√jawCrushFactor` vs connected component span, with smooth ramp `s = clamp((G − span + 40)/80, ...)` and handling cooldown scaling so giant jaw specialists can still eat colonies (enabling an arms race rather than boolean invincibility).
- **Strict graph-timing order:** Overstretch severing → dead-link prune → component rebuild → snapshot sharing → behavior → atomic division + spore release at `maxChain` → final prune; verify union-find recount in `check()`.
- **Pre-registered 4 arms (`1401..1408`, 30 days):** `evolve`, `gape_off` (`span := d_zooid`), `adhesion_off` (solitary neutral drift), `predation_off` (no living bites). Gate calibration on seen seed to confirm real predation pressure in `adhesion_off`.

## Seat 2: Colonial Physics & Skepticism (Codex Sol 6.1, High Effort)
- **Reject whole-component magic immunity:** Compute **attack-direction projected lateral width** from actual live zooid positions & radii of locally connected neighbors (within `260u` of the bitten zooid) so lengthwise chains are narrower than broadside clusters, distant linked zooids never shield faraway members automatically, and exposed tips remain biteable (`s ≥ 0.08`). Large-jaw predators demonstrably consume/fragment colonies.
- **Exact accounting & clean claim hierarchy:** Assert exact matter, unique IDs, distinct live endpoints, no duplicate edges, degree ≤ 3, and fresh union-find component counts in `check()` without repairing during checks. Track attached zooid births separately from detached `maxChain` colony spores, and apply strict quantitative distinctions between *colonial size-refuge evolution* (`col3Frac ≥ 20%`, `stickProb > adhesion_off` CI > 0) and *higher-order multicellular individuality*.
- **Honest rendering:** Render stolons at actual endpoints, pulse strictly on nonzero recorded energy flux, and distinguish frustrated small-gape contacts from successful bites.
