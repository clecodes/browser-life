# Round 25 Plan — `holobiont` (Arc A Synthesis: Benthic Biofilm–Reef–Endosymbiont Community)

## 1. Core Unified Architecture (`apps/lab/src/holobiont/`, `/holobiont/`)

1. **Exact 8-pool integer matter ledger (`0` errors):**
   - `ΣN + ΣbedSediment + ΣecmMass[78] + Σmounds.mass + Σsites.mass + snow.length + Σbodies.mass + Σbodies.gut === TOTAL_MATTER`.
   - Lifeless test verifies BOTH `ecmMass` and `mounds` dissolve deterministically to exact `0` within bounded ticks (`<= 256 * maxMass`), returning every unit to `bedSediment`.
2. **Unified Arc A mechanisms (zero lineage/species IDs, zero sanctions):**
   - **Asymmetric endosymbiosis + vertical packaging (R22/R23):** `MIN_MASS = 1`, `divMass ∈ 2..24`, `prop ∈ 1..10`, `dockAff`, `exportE`, `exportN`, `packBias`, coupled host hydrodynamics (`M_eff`, drag, buoyancy), `0.78×` internal shading, conserved `E↔N` exchange, exact resident partitioning on division (`+2` packaging debit).
   - **Benthic ECM + calcified micro-shelters (R21/R23/R24):** `ecmSecrete ∈ 0..4` (`ecmMass[78]`, conservative low-N retention `w' = max(1, floor(w * 32 / (32 + r)))`, bounded shear braking `fEcm <= 20`), `secrete ∈ 0..5` & `nestBias ∈ 0..4` on `128u` anonymous mounds (`12` conserved nuclei debited from sediment at init, dynamic deposition + abiotic erosion).
3. **2×2 Factorial Pre-Registered Confirmation (`8` Unseen Seeds `2501..2508`, 30 Days = `28,800` Ticks):**
   - `evolve` (Sym+ Eng+), `no_symbiosis` (Sym− Eng+), `no_engineering` (Sym+ Eng−, identical secretion debits/decay/shading, zero ECM retention/braking & zero mound occlusion/natal retention), `solitary_only` (Sym− Eng−).
   - **Pre-registered endpoints (95% paired bootstrap CIs):**
     - **P1 (Synergy):** `((evolve − no_symbiosis) − (no_engineering − solitary_only))` on `livingMatterShare`.
     - **P2 (Coexistence):** `benthicBiomass >= 200 && pelagicBiomass >= 200` seed count across all 4 arms.
     - **P3 (Coupling):** `energyPerHostLate` (`evolve − no_engineering`).
     - **P4 (Selection):** `meanPackBias` & `meanEcmSecrete` (`evolve − solitary_only`).
