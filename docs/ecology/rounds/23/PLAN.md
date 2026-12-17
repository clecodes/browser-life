# Round 23 Plan — `brood` (Natal Nesting, Vertical Symbiont Transmission & Kin Viscosity)

## 1. Core Mechanisms (`apps/lab/src/brood/`, `/brood/`)

1. **Exact matter, gut-cap & carrying invariants (`0` errors):**
   - `ΣN_cell + ΣbedSediment + Σmounds.mass + Σsites.mass + snow.length + Σbodies.mass + Σbodies.gut === TOTAL_MATTER`.
   - `check()` asserts exact matter parity, `gut.length <= gutCapOf`, no nested carrying, unique symmetric `hostId ↔ residents`, `residents.length <= hostCap`, `pairEligible`, and `mound.mass >= 0`.
2. **Orthogonal evolvable traits (founder uniform draws, ±1 mutation `p = 1/4`):**
   - `packBias ∈ 0..4`: fraction of a dividing host's carried residents packaged into the newborn daughter (`target = floor((n * packBias + rem) / 4)`), paying `PACK_COST = 2` energy per packaged resident (`horizontal_only` deducts the matched sham packaging debit without transferring residents!).
   - `nestBias ∈ 0..4`: probability `nestBias / 4` that a newborn spawned inside a functional calcified burrow (`mass >= 8`, `bodyRadius(child) <= rPore`, remaining capacity `floor(mass / 8)`) attempts immediate natal tucking at its birth position (strictly geometric, zero parent/founder/lineage IDs; sheltered light divided among burrow occupants).
3. **Strict `horizontal_only` isolation:** Disables host resident packaging, resident-daughter staying inside the host, AND natal burrow retention (while retaining horizontal docking and burrow sheltering after birth, plus sham packaging cost parity).
4. **4-Arm Pre-Registered Confirmation (`8` Unseen Seeds `2301..2308`, 30 Days = `28,800` Ticks):**
   - `evolve`, `horizontal_only`, `exchange_off`, `solitary_only` (zero sanctions in all 4 arms).
   - **Pre-registered falsification contrasts (95% paired bootstrap CIs):**
     - **F1:** `packBias` & `nestBias` (`evolve − solitary_only`).
     - **F2:** `packBias` (`evolve − exchange_off`).
     - **F3:** `meanExportE` & `energyPerHost` (`evolve − horizontal_only`).
     - **F4:** `occupiedMoundTicks` & `moundsGe8` (`evolve − horizontal_only`).
     - **Exploratory / offline:** `recipFracLate` (`evolve − horizontal_only`) and offline kin-clustering score (`sameFounderTuckFrac`, scored post-hoc only, never read by simulation).
