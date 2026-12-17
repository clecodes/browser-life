# Round 25 Council — `holobiont` (Arc A Synthesis: Benthic Biofilm–Reef–Endosymbiont Community)

## Seat 1: Evolutionary Ecology (Claude Opus 5.5)
- **Evidence-gated Arc A synthesis:** Unify asymmetric endosymbiosis + vertical packaging (R22/R23), benthic ECM `N`-trapping + shear braking (R24), and anonymous calcified micro-shelters (seeded nuclei + dynamic secretion/erosion, disclosed transparently) under one exact integer matter ledger.
- **2×2 factorial ablation (`2501..2508`, 30 days):**
  - `evolve` (Symbiosis ON, Engineering ON)
  - `no_symbiosis` (Symbiosis OFF, Engineering ON; `packBias`/`dockAff` drift neutrally)
  - `no_engineering` (Symbiosis ON, Engineering OFF; secretion debits & shading retained)
  - `solitary_only` (Symbiosis OFF, Engineering OFF)
- **Pre-registered endpoints:**
  - **P1 (Synergy):** 2×2 interaction `((evolve − no_symbiosis) − (no_engineering − solitary_only))` on **living share of total matter (`livingNFrac`)** (avoiding raw-biomass confounding because ECM/mounds lock matter abiotically). CI > 0 on ≥6/8 required for positive Arc A synergy.
  - **P2 (Coexistence):** Both benthic and pelagic living biomass above floor (`>= 200`) on ≥7/8 `evolve` seeds.
  - **P3 (Coupling):** Resident-to-host `E` flux per host (`evolve − no_engineering`).
  - **P4 (Selection):** `packBias` and `ecmSecrete` (`evolve − solitary_only`).

## Seat 2: Physics, Conservation & Skepticism (Codex Sol 6.1)
- **Exact 8-pool ledger:** `ΣN + ΣbedSediment + ΣecmMass + Σmounds.mass + Σsites.mass + snow.length + Σbodies.mass + Σbodies.gut === TOTAL_MATTER` every tick (`0` errors across all 32 runs). Carried residents counted once via `bodies[]`.
- **Full structural & abiotic closure:** Enforce `gut.length <= gutCapOf`, reciprocal unique `hostId ↔ residents`, no nesting, `host.mass >= 3 * sym.mass`, `K <= min(4, floor(host.mass / 6))`, immediate revalidation on shrink/death/division, and deterministic lifeless abiotic dissolution of BOTH `ecmMass` and `mounds` to exact `0`.
- **Zero hidden subsidies:** Identical founders, initial ledger, forcing, mutation, shading, and secretion debits across all 4 arms; zero sanctions in all arms.
