# Round 24 Observation — `biofilm` (Benthic Biofilm Mats, Extracellular Matrix & Diffusive Micro-Niches)

## Starting Point (From R8 `engineer`, R21 `holdfast`, and `NEXT-PROGRAMME.md` §1)

Previous ecosystem-engineering rounds focused on calcified structural mounds (`reefMass` in R8, `burrow` in R13, `holdfast` in R21). In real aquatic ecologies, however, the earliest and most pervasive niche construction is **benthic biofilm extracellular matrix (ECM)** — a secreted organic gel on the seabed that (1) **slows local dissolved-nutrient washout** (trapping remineralized `N` in the bottom boundary layer rather than letting currents flush it away), (2) **binds bed sediment**, and (3) **anchors benthic cells** against shear, while paying conserved structural matter + synthesis energy and decaying abiotically via shear erosion!

## Hypothesis for Round 24 (`biofilm`)

If benthic organisms carry an evolvable **matrix secretion gene (`ecmSecrete ∈ 0..4`)** that converts conserved body mass + synthesis energy into localized bottom-cell `ecmMass[col]` (included in exact `TOTAL_MATTER`, decaying abiotically back into `bedSediment` so lifeless tanks dissolve to `0`), and `ecmMass[col]` physically **reduces horizontal advection/diffusive washout of dissolved `N`** out of that bottom cell while providing bounded shear anchoring (zero builder IDs!), then local `N`-retention engineering will raise bottom-layer `N` residence time, support denser benthic phototrophic mats, and select for `ecmSecrete` above cost-matched `matrix_ghost` and `well_mixed_N` controls!

## Pre-Registered Controls (`8` Unseen Seeds `2401..2408`, 30 Days)
1. `evolve`: conserved `ecmMass[col]` traps local bottom `N` (reduces advective/diffusive outflow) + bounded shear damping + abiotic decay.
2. `matrix_ghost`: identical `ecmSecrete` mass/energy debits, abiotic decay, and self-shading, but `ecmMass` gives ZERO `N`-retention and ZERO shear damping.
3. `well_mixed_N`: identical `ecmMass` shear anchoring and debits, but bottom-cell `N` is globally redistributed across bed columns each step, isolating the **nutrient-trapping** benefit from anchoring!
4. `static_mat`: pre-built non-eroding benthic ECM benchmark (`ecmSecrete` unexpressed neutral drift).
