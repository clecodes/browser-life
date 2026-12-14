# Round 39 (`archipelago`) — Pre-Registered Plan

## 1. Mechanism (`apps/lab/src/archipelago/model.ts`)
Implements a strictly conserved 3-basin metacommunity (`b ∈ {0, 1, 2}` arranged in a physical ring `0 <-> 1 <-> 2 <-> 0`) built on our high-throughput SoA/conserved pelagic kernel:
1. **Basin Physics & Exact Summed Photon Parity:**
   - Heterogeneous arms (`evolve_connected`, `isolated_basins`, `well_mixed_panmictic`):
     - `Basin 0` (bright cool oligotrophic reef): light share `46%`, temp offset `-35`, low turbidity.
     - `Basin 1` (warm moderate detrital lagoon): light share `34%`, temp offset `+40`, medium turbidity.
     - `Basin 2` (dim deep nutrient basin): light share `20%`, temp offset `-10`, higher turbidity + stronger vertical nutrient upwelling.
   - `uniform_archipelago`: all 3 basins share the exact mean light (`1/3` each), mean temp (`-1.7`), and mean turbidity — with **exact identical per-tick and cumulative integer total incident photons `Σ_b P_b(t)`** across ALL 4 arms via largest-remainder apportionment!
2. **Strictly Physical, Identity-Free Conserved Migration:**
   - Solid end walls at `x = 0` and `x = W` EXCEPT inside the open aperture window (`y ∈ [yMin, yMax], z ∈ [zMin, zMax]`):
     - `isolated_basins`: aperture closed (`0` crossings, `0` nutrient exchange).
     - `evolve_connected` & `uniform_archipelago`: narrow aperture (`y ∈ [400, 900], z ∈ [800, 1600]`, low drift `u_mig = +2.5`, nutrient transfer rate `m_q = 1024/65536`).
     - `well_mixed_panmictic`: full face aperture (`y ∈ [60, H-160], z ∈ [140, L-140]`, strong drift `u_mig = +12.0`, nutrient transfer `m_q = 16384/65536`).
   - Bodies crossing `x >= W` inside the aperture are queued during the step and transferred **atomically at end-of-tick** (mass + full gut + energy + genome + globally unique ID) to basin `(b + 1) % 3` at `x = margin + 4` (and `x < 0` to `(b + 2) % 3` at `x = W - margin - 4`). Each body moves at most once per tick; global `nextBodyId` guarantees zero duplicate IDs across basins!
   - Dissolved aperture nutrients transfer from start-of-tick snapshots (`k = (N * m_q + r) >> 16 <= N`), subtracting at source and adding atomically at destination.
3. **Biogeographic Metrics & Day-30 Reciprocal Transplant (`assayReciprocalTransplant()`):**
   - `P_ST`: multivariate mean `V_between / (V_between + V_within)` across `(photoFrac, jawFrac, divMass, toxinLoad)` over Days 20–30.
   - `α`, `γ`, `β = γ / α`: occupied 4-trait quantile phenotype bins (`>= 2` bodies) per basin (`α`) vs regionally (`γ`).
   - `migrantArrivals`, `migrantEstablished` (immigrants producing `>= 1` offspring in destination basin).
   - **Reciprocal Transplant (`LA`):** Clone 24 Day-30 genomes per source basin `s ∈ {0,1,2}` at standardized mass `6` and energy `75` into fresh test basins for each destination `d ∈ {0,1,2}` (2 days, no mutation), computing `W(s, d)` (descendant biomass) and origin × environment home advantage `LA = mean_d[ W(d, d) - mean_{s != d} W(s, d) ]`!

## 2. Controls & Held-Out Protocol (`seeds 3901..3908`, 8 seeds × 4 arms = 32 runs, 30 days = `28,800` ticks)
- **4 arms:** `evolve_connected`, `isolated_basins`, `well_mixed_panmictic`, `uniform_archipelago`.
- **Pre-registered endpoints:**
  - **E1 (Spatial divergence vs gene-flow homogenization):** `P_ST`, `β`, and `LA` in `evolve_connected` vs `well_mixed_panmictic`.
  - **E2 (Heterogeneity-driven local adaptation):** `LA` and `P_ST` in `evolve_connected` vs `uniform_archipelago` (identical migration rate & drift!).
  - **E3 (Dispersal & establishment):** `migrantArrivals > 0`, `migrantEstablished > 0` in `evolve_connected` (strictly `0` in `isolated_basins`; much higher exchange in `well_mixed_panmictic`).
  - **Integrity:** `0` global matter errors (`Σ_b matter(b) === TOTAL_MATTER` every tick), `0` duplicate IDs, exact cumulative photon parity across all 4 arms, and label-permutation migration invariance test!
