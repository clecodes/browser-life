# Round 14 Plan — `gape` (Gape-Limited Predation & Colonial Size-Refuge)

## 1. Core Mechanisms (`apps/lab/src/gape/`, `/gape/`)

1. **Exact matter & graph invariants:** `ΣN_cell + ΣbedSediment + Σsites + Σsnow + Σbodies + Σguts === TOTAL_MATTER` (`0` errors). Every tick enforces strict order: (1) overstretch severing → (2) live-endpoint prune → (3) union-find component rebuild → (4) snapshot energy/matter sharing → (5) local sensing, propulsion & gape-limited mouth-contact predation → (6) atomic division / `maxChain` detached spore release → (7) final live-endpoint prune. `check()` independently verifies live endpoints, no duplicate edges, degree `≤ 3`, and fresh union-find component match.
2. **Physical attack-direction projected-width gape mechanics:**
   - Predator mouth gape `G_pred = 72 + 24 * jTot * sqrt(jawCrushFactor)` (`jTot = ax.jaw + lat.jaw`; founder `j=3 -> ~144u`, jaw specialist `j=12 -> ~360u`).
   - When predator `b` contacts prey zooid `prey` along horizontal attack vector `â`, collect live zooids in `prey`'s connected component within `260u` of `prey` and project their centers ± physical radii (`44 + 6*mass`) onto the axis perpendicular to `â` to obtain actual projected lateral width `W_proj` (a singleton has `W_proj = 2 * r_prey`; a lengthwise chain is narrower than a broadside 3–5 zooid cluster!).
   - Continuous gape swallow factor `s = clip((G_pred - W_proj + 40) / 80, 0.08, 1.0)` multiplies toughness bite probability `pBite`, and handling cooldown adds `floor(2 * W_proj / G_pred)`. Large jaws (`G ≥ 300`) still bite/fragment colonies cleanly!
   - Founders start strictly solitary (`stickProb = 0`, `maxChain = 5`), with `secrete` absent so we isolate multicellularity cleanly.
3. **Spore release & colonial life-cycle telemetry:**
   - When a connected component reaches `compSize >= parent.genome.maxChain`, division skips adhesion and releases a **detached single-cell colony spore** (`colonySpores++`), tracked separately from attached zooid births (`attachedBirths++`).

## 2. Calibration Gate & Pre-Registered 4-Arm Confirmation (`8` Unseen Seeds `1401..1408`, 30 Days = `28,800` Ticks)

- **Calibration gate (separate seed `1399`):** Confirm substantial predation pressure in `adhesion_off` (nonzero predation bites & mortality) before running held-out seeds `1401..1408`.
- **4 Arms:**
  - `evolve`: Full physical projected-width gape predation + adhesion + sharing + spore release.
  - `gape_off`: Identical adhesion, sharing, and spore rules, except `W_proj := 2 * r_prey` (single-zooid width only — isolates the gape size-refuge mechanism!).
  - `adhesion_off`: Solitary neutral drift (`stickProb` mutates freely, zero links created).
  - `predation_off`: Living bites disabled (tests whether predation is required to select adhesion!).
- **Primary endpoints (95% paired bootstrap CIs across `8` unseen seeds):**
  1. `Δ meanStickProb` (`evolve − adhesion_off` AND `evolve − gape_off`).
  2. `col3Frac` (fraction of zooids in `≥ 3`-zooid connected components during Days 20–30) and `maxCompSize`.
  3. Mean predator gape `G_pred` trajectory (tests predator arms-race escalation!) and detached `colonySpores` vs `attachedBirths`.
