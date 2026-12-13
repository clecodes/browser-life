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
