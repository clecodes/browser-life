# Round 24 Council — `biofilm` (Benthic Biofilm Mats & Diffusive Micro-Niches)

## Seat 1: Microbial Ecology & Niche Construction (Claude Opus 5.5)
- **Conserved `ecmMass = Int32Array(78)` (`ECM_MAX = 48`):** Every 16 ticks, benthic bodies (`y <= FLOOR_Y + 32`) with `ecmSecrete = k ∈ 0..4` pass a roll `k / 16` (if `mass > MIN_MASS + 4`, `energy >= 12`, and `ecmMass[col] < 48`), moving `1` unit of body mass into `ecmMass[col]` and paying `ECM_SYNTH = 8` energy.
- **Deterministic abiotic decay:** `ecmAcc[col] += 1 + (ecm >> 3) + (storm ? 8 : 0) + ((|u| + |w|) >> 3)`; when `>= 256`, `ecmMass[col]--`, `bedSediment[col]++`. Lifeless tanks reach `ecm = 0` deterministically.
- **Nutrient trapping in `stepNutrients()` (`y === 0`):** `r = min(ecm, 32)` scales outgoing outflow weights by `max(1, floor(w * 32 / (32 + r)))` (preserving positive escape probability for low-N cells!), while self-retention weight absorbs the difference so exact `ΣN` conservation holds.
- **Bounded shear damping & self-shading:** `fEcm = min(20, ecm >> 1)` via `applyBoundedHoldfast` (`detached` ignored for unanchored drag braking); `ecm >> 2` added to bottom background light shading.
- **Pre-registered falsification gates (`2401..2408`):** F1 (`ecmSecrete`: `evolve − matrix_ghost >= 0.5` on ≥6/8), F2 (`evolve > static_mat` drift), F3 (`evolve > well_mixed_N + 0.25` isolating nutrient trapping from anchoring), F4 (`corr(ecm, bottom N) > 0.2` and `> matrix_ghost`), F5 (median `ecm >= 2`).

## Seat 2: Physics, Conservation & Skepticism (Codex Sol 6.1)
- **Exact integer conservation & gut-cap invariance:** `ΣN + ΣbedSediment + ΣecmMass + Σsites + snow.length + Σbodies.mass + Σbodies.gut === TOTAL_MATTER` every tick; `expelExcessGut` on secretion, bites, catabolism, and division; lifeless dynamic ECM dissolves to exact `0` within bounded ticks including 1-unit deposits.
- **Conservative low-N transport & bounded impulse:** Outgoing weights keep positive lower bound (`>= 1`) so low-N cells never freeze permanently; verify transport-only `ΣN` invariance and `well_mixed_N` exact `ΣN_bed` redistribution (`apportionIntegers` with equal weights + rotating tie offset `t`).
- **Control fairness:** `matrix_ghost` matches secretion eligibility (`y <= FLOOR_Y + 32`), mass/energy debits, decay, and self-shading identically, disabling ONLY `r` and `fEcm`. `well_mixed_N` retains `fEcm`, debits, and decay while pooling bottom-layer `N` globally. `static_mat` debits initial ECM from `bedSediment`, disables erosion, and leaves `ecmSecrete` neutral (structural benchmark).
