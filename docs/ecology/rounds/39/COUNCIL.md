# Round 39 (`archipelago`) — 2-Seat Independent Council Synthesis

## Seat 1: Metacommunity & Biogeography (`claude-opus-5-5`, High Effort)
- **Strictly Physical Conserved Ring Topology (`b ∈ {0, 1, 2}`):**
  - Three identical-geometry tanks arranged in a ring (`0 -> 1 -> 2 -> 0`), differing only in fixed abiotic light, temperature, and turbidity (`Basin 0`: cool bright oligotrophic reef; `Basin 1`: warm moderate detrital lagoon; `Basin 2`: dim high-nutrient deep basin), with **exact per-tick summed incident photon parity `Σ_b P_b(t)`** across ALL 4 arms!
  - **Aperture migration:** Solid end walls (`±x`) except for an open aperture band `A_arm` (`0` in `isolated_basins`, narrow 1-voxel window in `evolve_connected` & `uniform_archipelago`, full face + strong drift in `well_mixed_panmictic`). Bodies crossing `x >= W` inside the aperture move atomically (mass + full gut + energy + genome + globally unique ID!) at end-of-tick to `(b+1)%3` at `x - W` (and `x < 0` to `(b+2)%3`). Each body moves at most once per tick.
  - **Conserved nutrient parcel transfer:** Snapshot start-of-tick aperture voxel nutrients `N` and move `k = (N * m_q + r) >> 16` (`k <= N`) atomically to the matching inflow voxel.
- **Observables & Reciprocal Transplant Local-Adaptation Assay (`LA`):**
  - Inter-basin phenotypic divergence `P_ST = V_between / (V_between + V_within)` (Days 20–30 mean), regional richness (`α`, `γ`, `β = γ/α`), migrant arrival & establishment count (`>= 1` birth in destination basin).
  - **Day-30 Reciprocal Transplant (`LA`):** Clone 24 genomes per source basin into fresh standardized test arenas for each destination basin's physics; `LA = mean_d [ W(d, d) - mean_{s != d} W(s, d) ]` (measuring true origin × assay-environment home advantage!).

## Seat 2: Physics, Skepticism & Biogeography Controls (`gpt-6.1-sol`, High Effort)
- **Zero-Residual Global Conservation & Identity-Free Crossing:** Assert `Σ_{b=0..2} matter(b) === TOTAL_MATTER` every tick, globally unique body IDs across all 3 basins, atomic transfer (no double-update on arrival), and label-permutation invariance test proving migration decisions depend strictly on physical position/velocity!
- **Matched Photon Parity & Realized Exchange Verification:** Verify identical per-tick & cumulative integer photon budgets across all 4 arms; verify `isolated_basins` has strictly `0` crossings and `well_mixed_panmictic` has substantially higher realized exchange than `evolve_connected`.
- **Structure ≠ Adaptation:** Require reciprocal transplant `LA` (`evolve_connected > uniform_archipelago` for heterogeneity-driven adaptation; `evolve_connected > well_mixed_panmictic` for gene-flow homogenization); do NOT claim `evolve_connected > isolated_basins` on `LA` (theory puts `isolated_basins` at the ceiling for local adaptation!), and report basin nutrient divergence alongside `P_ST`!

## Chair's Reconciliation
Adopt the exact 3-basin conserved aperture-ring architecture with global `Σ_b matter(b) === TOTAL_MATTER`, exact per-tick summed incident photon parity across all 4 arms, globally unique body IDs, label-permutation-invariant physical migration, and Day-30 reciprocal transplant home-vs-away assay (`LA`) across `evolve_connected`, `isolated_basins`, `well_mixed_panmictic`, and `uniform_archipelago` (`seeds 3901..3908`, 32 runs)!
