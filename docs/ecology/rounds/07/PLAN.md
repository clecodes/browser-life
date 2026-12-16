# Round 7 Plan — `web` (Emergent Ecological Relationships)

## 1. Research Question

Building directly on Round 6's zero-oracle local sensorimotor architecture (zero `findNearestTarget`, pure mouth-contact feeding, zero-weight evolvable recurrent controller), when we add **physical hydrodynamic slipstream wakes** (directional lateral-line sensing `(wakeLR, wakeAlign)` + real drag reduction in neighbor slipstreams) and **local conserved nutrient–exudate coupling** (local digestion N release + energy-debited photosynthetic exudate shedding):
1. Do coordinated **aggregation / velocity-aligned shoaling** (relative to local water flow) emerge above `social_sensors_off` and depth-matched spatial nulls?
2. Does **active wake response** (pre-contact turning/acceleration in synthetic wake-pulse probes) evolve above `social_sensors_off`?
3. Does **spatial cross-feeding / co-occurrence** between low-TP phototrophs and high-TP heterotrophs emerge above `exchange_off` (where identical nutrient/exudate releases are scattered to random cells)?

## 2. Exact Physical Specification (Zero Hardcoded Relationship Rules)

- **Hydrodynamic slipstream field (`wakeU, wakeV, wakeW` on `N=546` grid):**
  - Each tick, every moving body deposits `mass * (vx, vy, vz)` into its cell; field decays (`×0.55`) and diffuses gently (`0.06` to 6 neighbors).
  - Self-contribution is subtracted when sampling so a body never drafts on its own wake.
  - Drag acts on `(v − (uEff + slipstream))` where `slipstream = clip(localWakeVel / 260, -8, 8)`. Swimming behind/alongside a moving neighbor genuinely reduces hydrodynamic drag!
  - Directional lateral-line inputs replace Round 6's scalar `wakeMag`:
    - `wakeLR`: bilateral wake intensity difference `(W_left − W_right)` sampled at body lateral span.
    - `wakeAlign`: dot product of neighbor local wake flow direction with body's right/forward vector (`heading · wakeDir`), giving local relative flow alignment without revealing neighbor IDs or coordinates!
- **Conserved local exudate–nutrient coupling (`evolve` vs `exchange_off`):**
  - When a heterotroph's digestion yields zero-energy mineralized matter (`wasteEnergy === 0`), in `evolve` / `social_sensors_off` / `predation_off` it returns `+1 N` to `nutrient[cell(b)]`; in **`exchange_off`**, that exact `+1 N` is deposited in a deterministic random cell `(key % N)` (preserving total global N supply identically while breaking local spatial coupling!).
  - Similarly, when a phototroph with `energy > eCap - 8` absorbs photons, up to `1` excess energy unit per 4 ticks is debited from the donor and added to a local `exudate[cell(b)]` dissolved-carbon pool (decays `×0.88`, capped, strictly zero matter created — transfers purely chemical energy when a nearby heterotroph absorbs it during contact/respiration; in `exchange_off`, scattered to random cells!).
- **Controller:** `5 × 12` int8 recurrent matrix (`W`, 60 weights in `[-15, +15]`), initialized as zero-weight blind cruisers (`W[throttle, bias] = +3`).

## 3. Pre-Registered Controls & Endpoints (8 Unseen Seeds `401..408`, 30 Days = 28,800 Ticks)

| Condition | Description |
|---|---|
| `evolve` | Full hydrodynamic slipstream, directional lateral-line sensors, local N/exudate coupling, living predation |
| `social_sensors_off` | Neighbor contributions zeroed in `wakeLR`, `wakeAlign`, and body-emitted `plume` (physical slipstream, food plumes, collisions, and sensory upkeep unchanged) |
| `exchange_off` | Identical total N remineralization & photosynthetic exudate energy scattered to random cells instead of donor's cell |
| `predation_off` | Living-tissue predation bites disabled (encounters, attempted-bite cooldown, grazing & detritivory unchanged) |

**Primary endpoints (paired 95% bootstrap CIs):**
1. **Flow-relative shoaling polarization (`polExcess`):** mean nearest-neighbor cosine velocity alignment (using `v − uEff`, pairs within 384u) MINUS depth-matched spatially shuffled pair null, compared against `social_sensors_off`.
2. **Spatial aggregation (`nnDist`):** median nearest-neighbor distance within depth band vs `social_sensors_off` and `predation_off`.
3. **Causal wake-probe response (`wakeTurnMag`, `wakeThrottleDelta`):** frozen Day-30 bodies tested with synthetic lateral moving wake (`wakeLR = ±0.8`, `wakeAlign = ±0.8`) vs `social_sensors_off`.
4. **Cross-trophic spatial coupling (`autoHeteroProx`):** fraction of phototrophs (`TP < 1.35`) sharing a cell or adjacent cell with a heterotroph (`TP >= 1.65`) minus depth-matched null, compared against `exchange_off`, plus population/reproduction comparison vs `exchange_off`.
