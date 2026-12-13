# Cumulative Research Journal — From Shallows to Emergent Ecology

**Worktree:** `/Users/nicholas/develop/browser-life-neon-ecology` (`neon/emergent-ecology`, branched from `codex/shallows` at `9459bbae`)

---

## Round 0 — Shallows (Experiential Reference)
- **What it is:** Authored 5-species 3D front-glass aquarium (`apps/lab/src/shallows/`) on Tidepool's deterministic integer water field (`4,310` strictly conserved matter units, 30 rooted ribbon gardens, 46 immortal residents).
- **Key strengths:** Jewel-like layered visual richness, instantly readable trophic roles, fluid varied motion (schooling, grazing, pulsing, crawling, chasing), day/night bioluminescence, strict conservation.
- **Key gaps:** Zero reproduction, mortality, heredity, or evolution; hardcoded `Kind`, depth lanes, diet gates, and static species illustrations.

---

## Round 1 — Strata (`apps/lab/src/strata/`, `/strata/`)
**Working direction:** Ecological specialization & minimal viable heredity.  
**Central question:** Can clonal, undifferentiated consumers—with zero species labels, zero depth genes, zero diet genes, and apparatus-blind nearest-food steering—discover distinct feeding depths, diets, and relationships with plants?

- **Mechanism:** Single consumer class carrying strictly conserved integer structural mass + gut queue, thermodynamically lossy open chemical energy (`TISSUE_BUILD_COST = 14 > CATABOLISM_RETURN = CARCASS_ENERGY = 9`), and a 4-tissue allocation simplex (`filter + jaw + gut + float = 16`, exact detailed-balance mutation) + `divMass`, coupled to Archimedes thermal-stratification buoyancy and convex mechanical handling/digestion trade-offs with handling cooldowns. One continuous 6-section curved-spine procedural renderer honestly expresses tissue shares and live gut contents.
- **Principal confirmation (`16` unseen seeds `101..116`, `48,000` ticks × `6` modes, `0` conservation violations):**
  - `evolve`: **16/16 seeds** survived (`pop = 385.6`, `medGen = 69.4`) and split into **2 sharply separated guilds** (`sil2 = 0.877`, `bestK = 2.00` in 16/16, `depthGap = 1,138u`, `dietJSD = 0.450` bits): canopy-grazing `jaw ≈ 12.6` specialists (~75%) vs mid-to-upper pelagic `filter ≈ 14.0` specialists (~25%).
  - `evolve` vs viable `linear` (`pop = 415.6`): `Δ sil2 = +0.227 [+0.194, +0.266]`, `Δ dietJSD = +0.133 [+0.095, +0.178]` bits.
  - `clonal` / `neutral` (12/16 extinct) and `shuffled` (16/16 extinct) demonstrated evolutionary rescue relative to generalist controls.
  - Common-garden (`8/8` seeds) reproduced `1,187u` depth gap & `0.440` bits diet JSD; post-hoc `leaf_only` vs `bloom_only` monoculture assays showed `8/8` complete reciprocal performance advantage.
- **Critical defects caught & fixed in review (Sol 6.1 & Opus 5.5):**
  - Fixed permanent sediment-locking bug in `unstratified` (re-check on 4 seeds confirmed `pop = 860–892`, invalidating initial extinction interpretation); fixed `±2` cell sensing grid, undigested bloom provenance on death, empty-gut coloration, and `neutral` visual genome hiding.
- **Failures & Bottleneck advancing to Round 2:**
  1. Spontaneous benthic `gut`-specialist guild never emerged (0/16 seeds) because nearly free 3D thrust overpowered buoyancy and gave dense bodies no energetic advantage on the sand bed.
  2. Visual bottom crowding (~280–300 grazers carpeting the floor) and uniform heading-locked glide posture across both guilds.
  - **Next obstacle (Round 2):** Replace abstract target-directed steering with **embodied locomotion** (body-coupled propulsion, cubic drag power, depth-holding cost vs substrate resting/crawling) and right-size carrying capacity for Shallows-grade visual clarity.

---

## Round 2 — Propel (`apps/lab/src/propel/`, `/propel/`)
**Working direction:** Embodied locomotion & substrate contact.  
**Central question:** Can distinct swimming, pulsing, hovering, and substrate-crawling gaits emerge from one unified body-axis stroke actuator, implicit anisotropic quadratic drag, and unilateral bed contact—without gait enums or `filter`'s authored lift?

- **Mechanism:** 5-tissue simplex (`filter+jaw+gut+float+fin=16`, zero lift on `filter`) + stroke timing `duty ∈ 1..8`, integrated `(yaw, pitch)` angular inertia, unconditionally stable implicit anisotropic quadratic drag (`2.2×` Lighthill–Weihs active-vs-coasting multiplier), unilateral floor contact (`N ≥ 0, gap·N = 0`) with horizontal bed traction and sand dust puffs, right-sized productivity (~130–165 living residents).
- **Principal confirmation (`12` unseen seeds `101..112`, `35,520` ticks × `5` modes, `0` conservation violations):**
  - **Informative negative result on branching:** `evolve` (10/12 surviving, `pop = 127.1`) showed no convincing gain in trajectory-only kinematic clustering (`kSil = 0.263`) over `free_thrust` (`0.278`, 12/12), `no_support` (`0.232`, 10/12), `constant_stroke` (`0.314`, 12/12), or `neutral_loco` (`0.291`, 11/12). Diet divergence collapsed (`dietJSD = 0.016` bits) and benthic `gut ≥ 7` share stayed at `0.2%`.
  - **What succeeded:** Clean visual composition (~130–165 living, exposed sand & lush plants, varied 3D pitches in `r02-propel.png`), exact conservation, and stabilizing selection on functional propulsion (`fin ≈ 1.7–2.0` vs `0.22` in `neutral_loco`).
- **Key Scientific Lesson Advancing to Round 3:** Removing `filter`'s authored lift exposed that the sunlit upper water column lacks direct primary energy capture (only fixed bottom plants could harvest sunlight), while stationary leaves alone reward slow low-fin grazing rather than diverse gaits or trophic niches. Next: **Round 3 — Emergent Metabolism (`troph`)**, introducing finite shared local photon & conserved dissolved-nutrient budgets so organisms themselves can evolve autotrophy, mixotrophy, heterotrophy, and detritivory.

---

## Round 3 — Troph (`apps/lab/src/troph/`, `/troph/`)
**Working direction:** Emergent metabolism & trophic webs.  
**Central question:** Under strictly conserved integer dissolved nutrients (`N_cell[546]`), finite shared column photons with self-shading, and Round 2's embodied propulsion, can clonal founders evolve coexisting autotrophs, predators/grazers, and benthic detritivores with zero species tags and zero fake lift?

- **Mechanism:** 5-tissue simplex (`photo, jaw, gut, fin, vac = 16`, where `vac` is the sole tissue lighter than water), downward finite photon partitioning, conservative dissolved-nutrient advection/remineralization, optical jaw-chloroplast incompatibility, and atomic toughness-based living-tissue predation (`TP` bookkeeping).
- **Principal confirmation (`12` unseen seeds `101..112`, `32,640` ticks × `5` modes, `0` conservation errors):**
  - `dark`: **0/12** survivors (hard thermodynamic gate).
  - `evolve` (`11/12`, `pop = 259.3`) vs viable `no_predation` (`12/12`, `pop = 437.7`, `88%` autotroph monoculture, `0/12` coexistence): enabling living-tissue predation causally generated multi-trophic webs (**`Δ tSil = +0.175 [+0.049, +0.286]`**, **`Δ tpGap = +0.61 [+0.31, +0.91]`**, **`Δ tpSpread = +0.89 [+0.64, +1.08]`**, `7/12` strict auto+hetero coexistence; `23%` auto / `14%` hetero / `8%` detritivore).
  - `well_mixed_N` (`12/12`, `9/12` coexistence, `43%` auto / `21%` hetero / `12%` detritivore) revealed persistence without the vertical nutrient gradient and exposed (via Sol 6.1 audit) low-concentration rounding immobility in deterministic largest-remainder transport — fixed with conservative stochastic low-N transfers.
- **Next obstacle (Round 4 — Morphogenesis):** Every organism still shares ONE fixed 6-station fusiform fish outline scaled by scalars. Next: grow actual **multi-part articulated capsule trees** from inherited developmental rules where shape itself determines drag, light capture, propulsion leverage, and mouth-tip reach!
