# Round 8 Plan — `engineer` (Ecosystem Engineering & Habitat Construction)

*(Directory `apps/lab/src/engineer/`, route `/engineer/`, since `apps/lab/src/reef/` is occupied in the base repository.)*

## 1. Research Question

Replacing Shallows' inert background rocks and fixed 30-site plant monopoly with **conserved organism-deposited calcified reef structure (`reefMass[col]`)** that physically modifies Tidepool `field.drag`, `field.shade`, and size-dependent hydrodynamic body drag, plus **dynamic seeding/colonizing flora**:
1. Does heritable reef secretion (`secrete ∈ 0..7`) evolve and persist above `ghost` (Sol/Opus's matched-cost ghost-reef control where deposits debit identical matter/energy and erode at identical rates into a ghost ledger with ZERO physical drag, shade, or rooting!) and `shuffle` (deposits land in random columns)?
2. Does physical reef construction causally reshape organism morphology/size/diversity and dynamic flora colonization compared to `ghost` and `static_flora`?

## 2. Exact Conserved Matter & Physics Specification

- **Exact matter invariant (asserted every tick):**
  `ΣN_cell + ΣbedSediment + ΣreefMass + ΣseedMotes + Σsites.mass + Σsnow.mass + Σ(body.mass + gut.length) === TOTAL_MATTER` (with `ghostReef` included in `ghost` mode!).
- **Calcified reef secretion (`secrete ∈ 0..7`, founder `1`):**
  - Every `64` ticks, a body near the bed (`y <= FLOOR_Y + 24`) with `secrete > 0`, `mass > MIN_MASS + secrete`, and `energy >= 24 + secrete * 4` deposits `secrete` conserved integer mass units from `b.mass` into `reefMass[col]` (or `ghostReef[col]` in `ghost`, or `reefMass[randomCol]` in `shuffle`), paying `secrete * 3` energy (dissipated).
  - **Abiotic erosion (guarantees zero permanent nutrient lock-up even after total extinction!):** Every tick, for each column `c` with `reefMass[c] > 0`, density + shear-driven erosion rolls `(key(seed, t, 8191 + c) & 255) < 1 + (reefMass[c] >> 3)` (plus background minimum `1/256` so even 1-unit deposits dissolve eventually!), transferring `1` unit atomically to `bedSediment[c]`.
- **Physical feedback (ZERO artificial builder bonuses):**
  - Each column's `reefMass[c]` builds `layers = min(3, ceil(reefMass[c] / 14))` solid reef layers from `y = 0` upward.
  - `refreshWater()` adds `reefMass` directly to `field.drag` (slowing currents inside and downstream) and `field.shade` (shading deeper cells).
  - **Size-dependent reef body drag:** Any body inside a reef-occupied cell (`reefFill > 0`) experiences extra quadratic drag proportional to `reefFill * geom.frontalDrag`, naturally slowing bulky fast pursuers more than small compact prey!
- **Dynamic seeding flora (`evolve`, `ghost`, `shuffle` vs `static_flora`):**
  - Any plant site with `mass >= 68` and `energy >= 24` periodically buds a conserved `"seed"` mote (`mass = 6`, debited from `site.mass`, `energy = 16`) that drifts on currents.
  - When a seed settles on the bed (`y === 0`) in a lit cell (`field.light[ci] > 20`) with no existing plant in that column and either `bedSediment[col] >= 2` OR (when physical reef is active) `reefMass[col] >= 6`, it roots as a new `Site` (`mass = 6`)! Otherwise after `360` ticks its `6` units return atomically to `bedSediment[col]`.
  - `ROOT_REFUGE` is removed in dynamic flora (`0`): plants grazed to `0` vanish completely!

## 3. Pre-Registered Controls & Endpoints (8 Unseen Seeds `501..508`, 30 Days = 28,800 Ticks)

| Condition | Reef Physics | Flora |
|---|---|---|
| `evolve` | Physical `reefMass` (drag, shade, body drag, rooting) | Dynamic seeding (`ROOT_REFUGE = 0`) |
| `ghost` | Identical secretion/erosion into conserved `ghostReef` (ZERO physical effect) | Dynamic seeding |
| `shuffle` | Physical reef, but deposits land in random column | Dynamic seeding |
| `static_flora` | Physical `reefMass` | Fixed 30 sites with `ROOT_REFUGE = 28` |

**Primary endpoints (paired 95% CIs):**
1. Mean evolved `secrete` and `totalReefMass` in `evolve` vs `ghost` and `shuffle`.
2. Mean living body `mass` and `frontalDrag` in `evolve` vs `ghost` (testing size/drag shift under physical reef drag).
3. Dynamic flora turnover: `sitesBorn`, `sitesExtinct`, final `siteCount`, and fraction of rooted sites on reef columns in `evolve` vs `ghost` and `static_flora`.
4. Exact abiotic recovery test (unit test): fully calcified lifeless tank recovers 100% of `reefMass` back to `bedSediment`/`N_cell` with zero conservation residual!
