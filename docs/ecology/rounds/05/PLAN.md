# Round 5 Plan — `ontogeny` (Reproduction & Developmental Metamorphosis)

## 1. Research Question

When Round 4's hardcoded 50/50 clonal split and constant juvenile=adult physiology are replaced by **heritable reproductive investment (`prop`, `inv`)** and **heritable mass-triggered developmental metamorphosis (`jax, jlat, meta`)** under exact integer matter conservation and paid remodeling costs:
1. Does evolution diverge from the clonal direct-developing founder into distinct **propagule / life-history strategies** (e.g., multi-propagule small-spore broadcasters vs large-propagule K-provisioners, or semelparous vs iteroparous investment) beyond neutral drift (`fixed_split`)?
2. Does evolution spontaneously discover **ontogenetic niche shifts** (`jax, jlat ≠ ax, lat` with `prop < meta <= divMass`) where juveniles occupy a measurably different depth or trophic position than adults of the same genotype, exceeding isometric mass scaling (`no_ontogeny`)?

## 2. Candidate Mechanisms Considered

1. **Fixed brood count only (`n ∈ 1..4`) without ontogeny:** Tests r-vs-K size–number trade-off, but leaves juveniles as miniature copies of adults.
2. **Smooth sigmoid tissue interpolation across mass without metamorphosis cost:** Smooth visually, but creates continuous free remodeling every tick (violating Sol 6.1's paid-remodeling principle).
3. **Selected — Conserved variable-clutch reproduction + paid mass-threshold metamorphosis (`prop, inv, jax, jlat, meta`):** Clean integer matter ledger, explicit per-propagule packaging overhead (`5 + 5*n`), paid remodeling gate (`2 * u`) on crossing `meta` upward (never refunded on shrinking), and clean 2×2 ablation structure (`evolve`, `fixed_split`, `no_ontogeny`, `both_off`).

## 3. Exact Specification

- **Genome extension (`OntogenyGenome`):** Extends `MorphGenome` with:
  - `prop ∈ 3..10` (integer propagule mass; founder `7`)
  - `inv ∈ 2..7` (eighths of structural mass invested per breeding event; founder `4`)
  - `meta ∈ 4..20` (integer metamorphosis mass threshold; founder `4`, i.e., direct development since `prop = 7 >= meta`)
  - `jax`, `jlat`: juvenile axial & lateral tissue mixes (each summing to `8`; founder copies `ax`, `lat`).
- **Expressed anatomy (`expressedGenome(g, mass, mode)`):**
  - When ontogeny is active (`evolve`, `fixed_split`) and `mass < g.meta`: expresses `{ ...g, ax: g.jax, lat: g.jlat }`.
  - Otherwise expresses adult `{ ...g, ax: g.ax, lat: g.lat }`.
  - **Every physical computation** (geometry cache `buildBodyGeometry`, `totalJaw`, `totalGut`, `gutCapacity`, photon capture, drag, buoyancy, bite force, toughness, rendering) reads strictly from the expressed anatomy!
- **Paid metamorphosis gate:** Whenever growth increments `b.mass` from `meta - 1` to `meta` under active ontogeny, compute remodeling distance `u = (divLabourL1(g.jax, g.ax) + divLabourL1(g.jlat, g.lat)) / 2`. Charge `remodelCost = 2 * u` energy (in addition to `TISSUE_BUILD_COST = 14`); refuse growth if unaffordable. Catabolic shrinkage below `meta` never refunds energy.
- **Conserved multi-propagule reproduction (`evolve`, `no_ontogeny`):**
  - Ready when `b.mass >= b.genome.divMass` and `b.energy >= 26 + 2 * b.genome.divMass`.
  - Compute `budget = floor((b.mass * b.genome.inv) / 8)`, `n = min(5, floor(budget / b.genome.prop))`.
  - Require `n >= 1`. Let `rem = b.mass - n * b.genome.prop`.
  - Event + per-propagule packaging cost: `cost = 4 + 6 * n`. Require `b.energy > cost + n * 12`.
  - If `rem < MIN_MASS`: **semelparous reproduction** — parent spends itself completely, releasing `rem` remaining structural units + its gut items into the local cell as conserved detritus/nutrients, and all `n` propagules share `floor((b.energy - cost) / n)` energy (remainder dissipated).
  - If `rem >= MIN_MASS`: **iteroparous reproduction** — parent retains `rem` mass, keeps its gut items, and gives each propagule `eEach = floor(((b.energy - cost) * (b.genome.prop / b.mass)))`, keeping exact remainder energy `(b.energy - cost) - n * eEach`.
  - Exact integer conservation: `parentRem + n * prop + releasedRem === oldMass` on every birth!

## 4. Pre-Registered 2×2 Controls & Endpoints (8 Unseen Seeds `201..208`, 30 Days = 28,800 Ticks)

| Condition | Reproduction | Ontogeny | Purpose |
|---|---|---|---|
| `evolve` | Variable (`prop, inv`) | Active (`jax, jlat, meta`) | Full Round 5 mechanism |
| `fixed_split` | Round 4 50/50 split (`prop, inv` drift) | Active | Isolates selection on propagule size & clutch strategy |
| `no_ontogeny` | Variable (`prop, inv`) | Disabled (always adult; `jax, jlat, meta` drift) | Isolates selection on metamorphosis & controls for passive size scaling |
| `both_off` | Round 4 50/50 split | Disabled | Exact Round 4 baseline on same seeds |

**Primary metrics (paired 95% bootstrap CIs over surviving pairs):**
1. `propMean`, `propSD` (`SD(prop)` and `SD(log prop)` across late-window births) vs `fixed_split`.
2. `clutchMean`, `smallPropFrac` (`prop <= 4` share) & `largePropFrac` (`prop >= 7` share) vs `fixed_split`.
3. `activeMetaFrac` (share of population with `prop < meta <= divMass`) and `meanMetaDist` (expressed juvenile–adult L1 tissue distance `L1(jax,ax) + L1(jlat,lat)`) vs `no_ontogeny`.
4. **Stage niche shift** (`stageDepthGap = |mean(y_adult) - mean(y_juv)|`, `stageTPGap = mean(TP_adult) - mean(TP_juv)` computed strictly across living bodies split by their own `g.meta`) vs `no_ontogeny`!
5. Guardrail: `matterErrors === 0` across all 32 runs.
