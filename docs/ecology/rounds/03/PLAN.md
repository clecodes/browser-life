# Round 3 Plan — Troph (Emergent Metabolism & Trophic Webs)

**Slug:** `troph`  
**Central Question:** Under strictly conserved integer matter (including a 3D advected dissolved-nutrient field `N_cell[546]`), finite shared local photon budgets with self-shading, and Round 2's embodied propulsion & bed contact, can clonal undifferentiated founders spontaneously evolve **distinct metabolic guilds**—sunlit pelagic photo-autotrophs/mixotrophs (`TP ≈ 1`), mobile heterotrophic grazers/predators (`TP ≈ 2+`), and benthic detrital recyclers—with zero species tags and zero fake lift?

---

## 1. Three Materially Different Candidate Approaches

| Dimension | Candidate A: Fixed Phototroph + Heterotroph Cast | Candidate B: Opposing Photon/Nutrient Gradients + Toughness-Based Biting (Selected) | Candidate C: Full Multi-Molecule Reaction Network |
|---|---|---|---|
| **Metabolism** | Binary autotroph/heterotroph boolean gene | Continuous 5-tissue simplex (`photo, jaw, gut, fin, vac = 16`) with exact finite photon partitioning, conserved dissolved `N_cell[546]`, and physical `jaw²` vs toughness living-tissue biting | 8-chemical reaction network per cell with evolving enzyme matrices |
| **Thermodynamic rigor** | Moderate | **Exact** (zero photon multiplication, exact integer nutrient advection, atomic prey energy debit, `dark` extinction gate) | Hard to balance without energy leaks |
| **Trophic openness** | Low (hardcoded split) | **High** (autotrophy, mixotrophy, herbivory, predation on living phototrophs, cannibalism, scavenging all open!) | High, but opaque visually & slow |
| **Visual clarity** | Moderate | **Very High** (chlorophyll lobes glowing with real absorbed photons, buoyant ice vacuoles, armored snouts, live gut hues) | Abstract blobs |

**Selection:** **Candidate B (`troph`)**. Combines Opus's opposing-gradient food-web engine with Sol's exact finite-photon & integer-nutrient ledgers on top of Round 2's embodied stroke & bed-contact physics.

---

## 2. Exact Frozen Specification

### 2.1 Conserved Integer Matter Ledger (6 Exact Compartments)
`TOTAL_MATTER = sum(N_cell) + sediment + sum(sites.mass) + snow.length + sum(bodies.mass + bodies.gut.length)`
- **Dissolved Nutrient `N_cell[546]`:** Initialized at ~`850` units concentrated near the lower layers (`y = 0..2`) + `sediment = 900` + `30` rooted sites (`capacity = 95`, `ROOT_REFUGE = 30`) + `80` initial motes + `48` clonal founders (`mass = 9, energy = 95`).
- **Remineralization:** Each tick, bottom sediment cells transfer units stochastically into `N_cell[y=0]` (capped by local bed saturation), and mineralized `0`-energy motes on the bed return to `sediment`.
- **Exact Conservative Transport:** Donor-cell advection along Tidepool `(u, v, w)` + isotropic diffusion between adjacent cells using integer weights summing to `Q = 256` with floor + largest-remainder distribution (zero flux at tank walls, **zero matter rounding error ever**).
- **Shared Nutrient Uptake:** Both rooted plants (drawing from their local cell `N_cell[cell(s)]`) and photosynthetic organisms (`photo >= 1`) draw integer nutrient units from `N_cell[i]` when building `+1 mass` from stored solar energy (`TISSUE_BUILD_COST = 14`).

### 2.2 Exact Finite Photon Ledger & Self-Shading
- Downward column ray-cast `y = Y-1 .. 0` each tick:
  - Surface incident photon flux `I = dark ? 0 : Math.floor(field.light[topCell] * 3)`.
  - Optical weights in cell `i`: water `a_w = 14`, each rooted site in cell `s.mass * 0.4`, each organism `b.genome.photo * Math.cbrt(b.mass / 9) * 3.0`.
  - `absorbed = Math.floor((I * A_total) / (Q_L + A_total))` (`Q_L = 120`), `I_below = I - absorbed`.
  - Largest-remainder integer partition of `absorbed` across all holders (water + sites + organisms) → `sum(all_shares) === absorbed`, `absorbed + I_below === I`!
  - Organism converts its photon share `φ_k` into chemical energy `gained = Math.min(φ_k, maxSolarCap)` (stored in `body.energy`, recorded in `body.lastPhotons` for honest chlorophyll luminance!). Zero photons in `dark` mode or at night!

### 2.3 Genome, Density, Toughness & Atomic Living-Tissue Biting
- **Simplex (`sum = 16`):** `photo + jaw + gut + fin + vac === 16`, plus `duty ∈ 1..8`, `divMass ∈ 8..22` (even).
- **Clonal Founder:** `[photo=3, jaw=3, gut=3, fin=4, vac=3, duty=5, divMass=12]`, `tp = 1.5`.
- **Fixed Densities (`vac` is the ONLY tissue lighter than water!):**
  `bodyDensity = 168 + 2 * photo + 5 * jaw + 6 * gut + 4 * fin - 14 * vac + 3 * gut.length`
- **Physical Toughness:**
  `toughness(b) = (10 + 9 * b.jaw + 3 * b.fin + 2 * b.gut + 1 * b.photo) * (0.7 + 0.035 * b.mass)`
  - Pure sunlit phototroph (`photo=10, vac=6`, `mass=10`): `toughness ≈ 21` (soft & vulnerable!).
  - Armored heterotroph (`jaw=10, fin=4, vac=2`, `mass=12`): `toughness ≈ 125` (hard to bite!).
  - Rooted ribbon leaf: `toughness = 58`.
- **Unified Physical Biting (Zero Species Gates):**
  - Any organism with `jaw >= 2`, `cooldown === 0`, `gut.length < gutCap` within contact reach (`135 + 3*mass`) of a rooted leaf OR another living body (even kin!):
  - `jawForce = 1.65 * jaw * jaw` (`jaw=3 → 15`, `jaw=6 → 59`, `jaw=9 → 134`, `jaw=12 → 238`).
  - Bite probability `p_bite = clip(jawForce / (jawForce + targetToughness), 0.02, 0.94)` when `jawForce >= 0.45 * targetToughness` (else `0`, cannot pierce much harder armor!).
  - **On living-prey bite:** Atomically debit `1` structural mass unit from prey + exact proportional energy `e_share = Math.min(18, Math.floor(prey.energy / prey.mass))` + embodied structural energy `CARCASS_ENERGY = 9` → push `{ energy: e_share + CARCASS_ENERGY, refractory: 2, origin: "prey", tp: prey.tp }` into attacker's gut! Debit `prey.mass--`, `prey.energy -= e_share`. Pay `2.5` bite work from attacker. If `prey.mass < MIN_MASS`, prey dies and releases all remaining structural units (`energy = CARCASS_ENERGY = 9`) and exact gut items as sinking carcasses!
  - **On rooted-leaf bite:** `s.mass--`, push `{ energy: 26, refractory: 6, origin: "leaf", tp: 1.0 }` into gut.
  - **On mote pickup (`energy > 0`):** Settled motes (`settled >= 0`) caught via `convexResp(gut, 0.08, 0.86)`; drifting motes caught via `convexResp(gut + photo*0.3, 0.08, 0.72)` — wait: keep mote capture clean and pure via `gut` (`convexResp(gut, 0.08, 0.86)` for settled detritus & `0.25 + 0.65*(gut/12)^2` for drifting carcasses/waste!) so `gut` is the dedicated detritivore/scavenger axis!

### 2.4 Pre-Registered Controls & Endpoints (12 Unseen Seeds `101..112`, `36,000` Ticks)
1. **`evolve`**: Full opposing-gradient metabolism + embodied propulsion.
2. **`dark`**: Surface incident photons `= 0` — **hard thermodynamic sanity gate**: MUST go 100% extinct (`pop = 0` in 12/12 seeds), proving zero hidden energy leaks!
3. **`no_predation`**: Living-body biting disabled (only rooted leaves & detritus edible) — tests whether top-down predation on soft phototrophs drives trophic diversity and retains `fin` muscle!
4. **`well_mixed_N`**: `N_cell` redistributed uniformly across all 546 cells each tick (conserving exact total integer `N`!) — tests whether opposing vertical gradients drive vertical metabolic stratification!
5. **`neutral_metab`**: `photo, jaw, gut, fin, vac` mutate identically, while physics uses fixed founder `[3,3,3,4,3]` — establishes drift clustering & TP baseline!

**Primary Endpoints:**
- Zero matter conservation errors across all 60 runs + `12/12` extinction in `dark` control.
- Emergent trophic-guild stratification: `tSil` (5-tissue silhouette), **Trophic Position spread (`IQR` & inter-cluster `ΔTP`)**, **Depth Gap**, and **Autotroph vs Heterotroph vs Detritivore coexistence** vs `neutral_metab`, `no_predation`, and `well_mixed_N` (paired 95% bootstrap CIs!).
- Unaided visual check (`seed=101`): Can a viewer immediately distinguish luminous emerald sunlit pelagic phototrophs from sleek armored golden-coral predators/grazers and amber benthic scavengers across the full depth of the aquarium?
