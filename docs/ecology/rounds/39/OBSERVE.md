# Round 39 (`archipelago`) — Observation & Research Question

## 1. Ecological Motivation (Arc D, Step 4 — Pillar 3: Connected 3-Basin Reef Archipelago Metacommunity)
Every prior round inhabited a single well-connected tank (`13×4×6` voxels). Even when Round 29 created three elevated mesas, pelagic larvae crossed freely every few ticks, homogenizing the gene pool. In real marine macro-ecology, **allopatric divergence, source–sink rescue, and invasion-driven arms races** emerge across a **metacommunity of physically distinct basins** (e.g., Basin 0: cool sunlit oligotrophic reef; Basin 1: warm turbid detrital lagoon; Basin 2: deep high-shear predator trench) linked by **strictly conserved, low-rate physical current channels** that advect individual swimmers and dissolved nutrients between basins!

## 2. Core Research Question
When three physically distinct basins (`Basin 0`: sunlit reef, `Basin 1`: warm detrital lagoon, `Basin 2`: dim high-nutrient deep basin) with conserved total matter (`Σ_b M_b === TOTAL_MATTER`) are coupled by strictly conserved physical current migration (`evolve_connected` at low migration rate `m_mig`, vs `isolated_basins` with `m_mig = 0`, `well_mixed_panmictic` with rapid exchange, and `uniform_archipelago` with identical basin physics & `m_mig`):
1. Does intermediate connectivity across heterogeneous basins (`evolve_connected`) sustain **higher regional beta-diversity (`F_ST` / inter-basin phenotypic divergence + total metacommunity richness)** than `well_mixed_panmictic` AND **higher local adaptation / rescue resilience** than `isolated_basins`?
2. Do migrating lineages carry locally evolved traits across basins (quantified via conserved migrant tracking & cross-basin invasion fitness)?

## 3. Hard Physical & Experimental Requirements
- **Exact global integer matter conservation (`0` errors):** Every migrant body (with its full gut!) and every advected nutrient quantum leaves its origin basin and arrives atomically in the destination basin with zero duplication or deletion (`Σ_{b=0..2} matter(b) === TOTAL_MATTER`).
- **Strictly physical, identity-free advection:** Migration occurs only when a body or nutrient parcel enters a basin's boundary outflow zone under the basin's current vector — no species labels, no fitness-biased teleportation!
- **Pre-registered 4 arms (`32` unseen runs, seeds `3901..3908`, 30 days = `28,800` ticks):**
  1. `evolve_connected` (3 distinct heterogeneous basins, low physical current migration)
  2. `isolated_basins` (3 distinct heterogeneous basins, zero inter-basin migration — allopatric isolation ceiling)
  3. `well_mixed_panmictic` (3 distinct heterogeneous basins, high migration — gene-flow homogenization null)
  4. `uniform_archipelago` (3 identical moderate basins, identical low migration — isolates environmental heterogeneity from spatial drift!)
