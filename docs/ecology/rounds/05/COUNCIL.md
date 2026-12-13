# Round 5 Council Memos — `ontogeny` (Reproduction & Developmental Metamorphosis)

## Seat 1: Life-History Theory & Ontogeny (Claude Opus 5.5)

- **New genes** (mutated from an independent counter-based draw `r4` so Rounds 1–4 PRNG streams stay undisturbed):
  - `prop ∈ 3..12`: propagule structural mass (founder `7`).
  - `inv ∈ 1..8`: eighths of body mass invested per reproductive event (founder `4`).
  - `jax`, `jlat`: juvenile axial & lateral tissue mixes (each summing to `8`; founder copies `ax`/`lat`).
  - `meta ∈ 3..22`: metamorphosis mass threshold where expressed anatomy switches from juvenile (`jax, jlat`) to adult (`ax, lat`). Founder `3` (direct development).
- **Conserved reproduction:** `R = floor(M * inv / 8)`, `n = floor(R / prop)`, `rem = M - n * prop`. Charge fixed event + per-propagule packaging energy (`DIV_ENERGY_COST` per propagule) to create a genuine size–number trade-off. If `rem < MIN_MASS`, semelparous exhaustion returns `rem` units to `N_cell[ci]` and parent dies; otherwise parent retains `rem` + gut items + remainder energy.
- **Metamorphosis:** Single `expr(g, mass)` expression function routed through every physics & geometry call (`buildBodyGeometry`, `totalJaw`, `totalGut`, `gutCapacity`). Crossing `meta` upward pays `2 * u` remodeling energy where `u = (L1(jax,ax) + L1(jlat,lat)) / 2` (growth step refused if unaffordable; shrinking back never refunds remodeling cost).
- **2×2 falsification controls:** `evolve`, `fixed_split` (Round 4 50/50 split while `prop`/`inv` drift), `no_ontogeny` (expression locked to adult while `jax`/`jlat`/`meta` drift), and `both_off` (exact Round 4 baseline).

## Seat 2: Conservation Accounting, Skepticism & Visual Legibility (Codex Sol 6.1)

- **Strict accounting:** Reject unaffordable births atomically; require viable parent or explicit semelparous accounting; charge event overhead + per-propagule packaging; never let remodeling or shrink-regrow cycles mint chemical energy; keep newborns subject to full metabolic/age rules rather than free metabolic grace subsidies.
- **Falsification rigor:** Birth counts alone cannot prove an r-strategy advantage — measure **recruitment/survival**, **propagule-size disparity (`SD(log prop)`)** over drift (`fixed_split`), **within-lineage juvenile-vs-adult depth (`Δy`) and trophic (`ΔTP`) niche shifts** over `no_ontogeny` (controlling for passive mass/segment scaling!).
- **Aquarium legibility:** A viewer watching the glass without labels should immediately see:
  1. Contrasting reproductive events — parents visibly shrinking as they shed either a burst of tiny drifting spores (`prop=3..4`, `n=2..4`) or a single large well-provisioned juvenile (`prop=7..11`, `n=1`).
  2. Visible metamorphosis during growth — translucent pelagic/budding juveniles visibly developing distinct paddles, jaws, or fronds as they cross `meta`.
