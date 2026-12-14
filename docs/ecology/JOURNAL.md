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


---

## Round 4 — Morph (`apps/lab/src/morph/`, `/morph/`)
**Working direction:** Morphogenesis & articulated form–function coupling.  
**Central question:** When organisms grow 2–9 conserved-mass articulated capsules from local branching rules (`budN, angle, aspect, axialBias`) with separate axial (`ax`) and lateral (`lat`) tissue allocations, do distinct body architectures and regional divisions of labour evolve beyond decoupled, shuffled, and neutral shape controls?

- **Mechanism:** Every newborn starts as a small 2–3 segment bud and grows up to 9 articulated segments whose geometry-derived effective coefficients determine overhead photosynthetic interception minus self-shading, separate non-productive armor shading, axial-occluded frontal drag, parallel-axis rotational inertia, tail propulsion leverage, head-tip reach vs jaw crush, and substrate contact footprint.
- **Principal confirmation (`8` unseen seeds `101..108`, `28,800` ticks × `4` modes, `0` conservation errors):**
  - **Strong positive on regional compartmentalization (`ax` vs `lat`):** `evolve` reached `meanDivLabour = 14.017/16` vs `6.213/16` in `shape_neutral` (**`Δ = +7.882 [+6.459, +9.229]`**), separating armored/muscular axial spines from translucent photosynthetic/buoyant lateral appendages and enabling `4/8` final-census autotroph+heterotroph coexistence vs `0/8` in `shape_neutral`.
  - **Modest/weak effect of pure branching grammar:** `evolve` vs `shape_decoupled` showed a modest negative topology–TP correlation (`Δ corr(topoIdx, TP) = -0.115 [-0.245, -0.003]`), and `evolve` vs `shape_shuffled` (after fixing Sol 6.1's mass-rebuild catch) showed `Δ shapeSD = +0.100 [+0.002, +0.190]`, without discrete morphotype clustering or survival advantage over `shape_decoupled` (`7/8` vs `8/8`).
- **Next obstacle (Round 5 — Reproduction & Development):** Every organism still divides by a hardcoded 50/50 clonal split with identical juvenile and adult physiology. Next: **Round 5 (`ontogeny`)**, introducing conserved variable-clutch propagule investment (`prop, inv`) and paid mass-triggered metamorphosis (`jax, jlat, meta`).


---

## Round 5 — Ontogeny (`apps/lab/src/ontogeny/`, `/ontogeny/`)
**Working direction:** Evolving reproduction, propagule investment & developmental metamorphosis.  
**Central question:** When Round 4's hardcoded 50/50 clonal split and constant lifetime anatomy are replaced by conserved variable-clutch propagule investment (`prop, inv`) and paid mass-triggered metamorphosis (`jax, jlat, meta`), do `r+K` life-history strategies or juvenile→adult metamorphic niche shifts evolve beyond 2×2 controls?

- **Mechanism:** Exact integer birth ledger (`M = n·prop + remainder`, iteroparous & semelparous exhaustion, `4 + 6·n` packaging overhead) and paid metamorphosis gate (`2·u` remodeling cost on crossing `meta` upward, never refunded on catabolic shrinkage).
- **Principal confirmation (`8` unseen seeds `201..208`, `28,800` ticks × `4` modes, `32/32` surviving, `0` conservation errors):**
  - **Real life-history selection without `r+K` coexistence:** `inv` evolved up to `5.41/8` (vs `3.58/8` neutral `fixed_split`), `meanClutch` rose to `1.17` (`Δ = +0.171 [+0.124, +0.233]`, `104` semelparous events/tank), and tiny fragile `prop <= 4` genotypes were strongly purged (`1.1%` vs `12.5%` neutral), yielding `0/8` `r+K` coexistence.
  - **Clean informative negative on metamorphosis:** Expressed ontogeny was actively selected **against** relative to neutral drift (`activeMetaFrac = 0.133` vs `0.450` in `no_ontogeny`, **`Δ = -0.318 [-0.423, -0.182]`**; `Δ metaDist = -2.77 [-4.48, -0.82]`), with no stage depth or TP niche shift above `no_ontogeny`. Regional `ax`/`lat` compartmentalization already solves the armor–photo conflict without paying temporal remodeling costs.
- **Next obstacle (Round 6 — Sensory Evolution):** Every organism still relies on the omniscient 768u radius scan (`findNearestTarget`) and scripted light/depth biases. Next: **Round 6 (`sense`)**, deleting all target-seeking and depth scripts in favor of **paid local sensory organs** and a **zero-weight evolvable recurrent sensorimotor controller (`5 × 11` int8 `W`)**!


---

## Round 6 — Sense (`apps/lab/src/sense/`, `/sense/`)
**Working direction:** Zero-oracle local sensory evolution & recurrent sensorimotor control.  
**Central question:** When `findNearestTarget()`, scripted light-climbing, and mid-depth homing are completely deleted and replaced by pure mouth-contact feeding plus paid local sensory organs (`whiskerLen, eyeSize, wakeSense`) driving a zero-weight `5×11` recurrent controller, do directed chemotaxis, phototaxis, and wake responses evolve above blind, shuffled, memory-off, and neutral-weight baselines?

- **Mechanism:** Diffusing/decaying 3D chemical `plume` field, local light gradients, local wake magnitude, paid organ upkeep (`0.01/0.009/0.007` per unit), pure mouth-contact feeding, and zero-weight blind founder initialization.
- **Principal confirmation (`8` unseen seeds `301..308`, `28,800` ticks × `5` modes, `40/40` surviving, `0` conservation errors):**
  - **Architectural milestone:** All four zero-oracle arms survived **8/8** (`meanPop = 316.6` in `evolve` vs `331.5` in `omniscient_ref`, `Δ = -14.9 [-49.3, +19.5]`), proving the aquarium thrives visually and demographically with zero target-seeking scripts.
  - **Honest informative negative on adaptive sensing advantage:** `evolve` mirror reversal (`0.419`) matched the unexpressed-weight drift baseline in `omniscient_ref` (`0.408`, `Δ = +0.011 [-0.204, +0.228]`) and `shuffled_wiring` (`0.413`), and meals did not beat `blind_random` (`Δ = -11,499 [-30,382, +7,143]`), though `meanEye` was higher vs `shuffled_wiring` (`+0.701 [+0.117, +1.376]`). High baseline viability of blind phototrophic cruising + 512u plume saturation + 55-weight neutral drift drowned out weak foraging selection.
- **Next step (Round 7 — `web`):** Keep the zero-oracle architecture, shrink controller dimensionality (`14` compact local weights so selection beats drift!), add a **persistent 3D fluid momentum slipstream wake** `(wakeU, wakeV, wakeW)` coupled directly into drag, and test **conserved local nutrient–exudate cross-feeding** against `social_sensors_off`, `exchange_off`, and `predation_off`!


---

## Round 7 — Web (`apps/lab/src/web/`, `/web/`)
**Working direction:** Emergent ecological relationships (hydrodynamic wakes, shoaling falsification, local cross-feeding & zero-oracle predation).  
**Central question:** With a compact 14-weight local policy, persistent diffusing 3D fluid momentum wakes, and local N-remineralization + bounded donor-debited photosynthetic exudate release, do active shoaling, cross-trophic spatial coupling, and predation-maintained webs emerge above `social_sensors_off`, `exchange_off`, and `predation_off`?

- **Principal confirmation (`8` unseen seeds `401..408`, `28,800` ticks × `4` modes, `32/32` surviving, `0` conservation errors):**
  - **Active schooling cleanly falsified:** Flow-relative polarization excess (`+0.156`) persisted without social wake/body-plume cues (`+0.143` in `social_sensors_off`, `Δ = +0.013 [-0.053, +0.097]`), leaving active schooling unproven.
  - **Local cross-feeding spatial coupling confirmed:** Combined N + exudate release locality doubled cross-trophic spatial proximity excess (`+0.146` vs `+0.073` in `exchange_off`, **`Δ = +0.073 [+0.006, +0.136]`**) with no detected population boost (`Δpop = -10.5 [-41.6, +21.3]`).
  - **Zero-oracle predation-maintained web:** Living mouth-contact predation maintained the heterotroph guild (`16.6%` vs `0.0%` in `predation_off`) and drove 9× higher exudate recycling (`389k` vs `45k`).
- **Next step (Round 8 — `engineer`):** Replace static inert terrain & Shallows' fixed 30 plant sites with **conserved organism-deposited calcified `reefMass`** (modifying `field.drag`, `field.shade`, and size-dependent body drag) plus **dynamic seeding/colonizing flora**!


---

## Round 8 — Engineer (`apps/lab/src/engineer/`, `/engineer/`)
**Working direction:** Ecosystem engineering (living calcified reefs) & dynamic seeding flora.  
**Central question:** When bed-contacting organisms evolve calcified secretion (`secrete ∈ 0..7`) into conserved `reefMass` (altering `field.drag`, `field.shade`, and size-dependent body drag with abiotic erosion) alongside dynamic seeding flora (`ROOT_REFUGE = 0`), does adaptive habitat construction evolve above `ghost` and `shuffle` controls?

- **Principal confirmation (`8` unseen seeds `501..508`, `28,800` ticks × `4` modes, `32/32` surviving, `0` conservation errors):**
  - **Plant-free ecosystem persistence (`24/24` dynamic-flora runs):** Dynamic plants seeded `+5.0..+5.8` new gardens before grazers drove all rooted sites to `0.0` in every dynamic-flora run, yet the organism population persisted **larger** (`352.5` vs `312.0` in `static_flora`, **`Δ = +40.5 [+5.8, +77.5]`**), proving complete ecological independence from Shallows' fixed refuge-protected plants.
  - **Informative negative on adaptive reef secretion:** `evolve` did not select higher `secrete` (`0.752` vs `1.158` in `ghost`, `Δ = -0.406 [-0.948, +0.067]`; `1.457` in `shuffle`) and showed no detected body-size or drag shift (`Δdrag = -0.049 [-0.518, +0.436]`), reflecting a classic shared public-goods cost.
- **Next step (Round 9 — `colony`):** Test a **major evolutionary transition** — physical parent–daughter adhesion (`stickProb`), equal-and-opposite momentum-conserving tethers, snapshot inter-zooid energy/matter sharing, and topology-dependent somatic differentiation (`solo/tip/interior` + `germMask`) against `adhesion_off`, `sharing_off`, and `diff_off`!


---

## Round 9 — Colony (`apps/lab/src/colony/`, `/colony/`)
**Working direction:** Major evolutionary transitions (physical adhesion, stolon sharing & somatic differentiation).  
**Central question:** Can strictly solitary clonal founders (`stickProb = 0`) evolve physically tethered multi-zooid colonies with conserved energy/matter sharing and topology-dependent soma/germ division of labour beyond `adhesion_off`, `sharing_off`, and `diff_off`?

- **Principal confirmation (`8` unseen seeds `601..608`, `28,800` ticks × `4` modes, `32/32` surviving, `0` conservation or dangling-link errors after Sol 6.1 graph-timing fix):**
  - **Clean informative negative on major transition:** Solitary forms dominated (`meanStickProb = 1.83` vs `2.03` neutral drift in `adhesion_off`, `Δ = -0.203 [-0.765, +0.411]`; `col3Frac = 0.002`; `maxComp = 2.3`).
  - **Modest biomass effect of transient sharing pairs:** `8.1%` of zooids formed transient sharing pairs/triads (`22.5k` energy & `460` matter units shared across stolons), raising total standing biomass (`+41.8 [+12.0, +68.3]`) and zooid count (`+37.5 [+2.9, +69.0]`) above `adhesion_off`.
- **Next & Final Round (Round 10 — `pelagic`):** Integrate the empirically validated discoveries across Rounds 1–9 into ONE unified zero-oracle showcase aquarium and test **60-day Bedau–Packard shadow-normalized evolutionary activity (`A_ex = A_new − A_new^shadow`)** and **Day-60 vs Day-15 common-garden adaptation** across episodic conserved upwelling/turbidity storms!


---

## Round 10 — Pelagic (`apps/lab/src/pelagic/`, `/pelagic/`)
**Working direction:** Unified zero-oracle integrated ecology & open-ended evolutionary activity.  
**Central question:** When the evidence-backed mechanisms from Rounds 1–9 run together under one exact integer matter ledger over 60 tank days (`57,600` ticks), does sustained open-ended evolutionary activity emerge above a realized-pedigree neutral shadow (`A_ex = A_new − A_new^shadow`), and does the Day-60 cohort outperform the Day-15 cohort in standardized competition?

- **Principal confirmation (`6` unseen seeds `701..706`, `57,600` ticks × `3` modes, `18/18` surviving, `0` matter errors at periodic + endpoint checks; Sol 6.1 audit passed):**
  - **Unified ecosystem persistence & trophic divergence:** `evolve` sustained `297.7` living organisms, `27.0` dynamic plant sites (`+5.0` newly seeded), `97.0` calcified reef units, `7.8` live stolons, `68,032` predation bites, and `tpSpread = 1.38`. Freezing mutation at Day 15 (`stasis`) collapsed `tpSpread` to `0.028` and predation 11× (`6,342` bites), showing continued mutation maintained substantially higher trophic complexity.
  - **Day-60 vs Day-15 standardized common-garden competition:** Day-60 cohort captured **`98.6%`** (`[96.7%, 100.0%]`, **6/6 seeds**, `94.3%–100.0%`) against the Day-15 cohort under mutation-off fresh-tank competition.
  - **Honest open-endedness reading:** Neither `A_ex` (`+689 [-126, +1,443]`) nor post-Day-15 persistent novel coarse component types (`122.0` live vs `112.5` shadow, `Δ = +9.5 [-13.2, +31.3]`) distinguishably exceeded the realized-pedigree shadow, and `stasis` revealed a classic diagnostic artifact where raw `A_new` still climbed (`11,046`) despite `0` new types. Both `evolve` and `steady_forcing` retained multi-trophic activity (`tpSpread` `1.38` vs `1.57`).
- **Programme culmination:** All 10 autonomous rounds complete — consolidated in `docs/ecology/SYNTHESIS.md`, `docs/ecology/NEXT-PROGRAMME.md`, interactive gallery `/ecology/`, and offline bundle `docs/ecology/bundle.sh`.


---

## Round 11 — Plume (`apps/lab/src/plume/`, `/plume/`)
**Working direction:** Phase II kickoff — sub-cell continuous sensory fields & patchy-oasis chemotaxis/phototaxis.  
**Central question:** When coarse `512u` voxel chemical reads are replaced with continuous sub-cell additive biweight plumes (including misleading emitters and pre-differencing noise) alongside shifting sunlit oasis shafts, do zero-weight founders evolve signed chemotaxis and phototaxis above `blind_random` and `replay_shuffled`?

- **Separate-seed calibration gate (`seed 1099`, mutation off):** `blind_random` survived cleanly (`pop=15, meals=697`) while a zero-oracle gradient follower using identical noisy receptors achieved `2.63×` meals (`1,833`) and `3.80×` population (`57`).
- **Principal confirmation (`8` unseen seeds `1101..1108`, `28,800` ticks × `4` modes, `32/32` surviving, `0` matter errors; Sol 6.1 audit verified):**
  - **Strong positive on zero-oracle chemotaxis:** `evolve` evolved positive `wChemoLR` (`+1.52`) on **8/8** unseen seeds (`uniform_world` `+0.93` on 8/8; `blind_random` `-0.71`; `replay_shuffled` `-0.26`), beating `blind_random` on isolated chemotactic endpoint improvement (`+1.443` vs `+0.444`, **`Δ = +0.999 [+0.597, +1.421]`**, **8/8 seeds**; `7/8` dropped under crossed `L↔R` whiskers to mean `+0.205`), geometric target proximity (`43.1%` vs `24.4%`), and in-situ meals (`18,956` vs `12,883`, **`Δ = +6,074 [+1,886, +10,726]`**; predation `9,710` vs `4,786`). Contrasts vs `replay_shuffled` trended positive (`+0.541` approach, `+4,258` meals) with CIs crossing zero at `n = 8`.
  - **Informative negative on horizontal phototaxis:** No convincing selected horizontal phototaxis detected (`evolve` `wLightLR = -0.10`, `A_light = +0.076` vs crossed `+0.095`).
- **Next step (Round 12 — `drift`):** Apply sub-cell spatial-hash physics to **energy-closed, owner-excluded trailing hydrodynamic wake puffs** + bilateral lateral-line mechanoreceptors to test active wake drafting and collective motion against `social_sensors_off`, `drafting_off`, and a synthetic passing-wake assay!


---

## Round 12 — Drift (`apps/lab/src/drift/`, `/drift/`)
**Working direction:** Sub-cell hydrodynamic wake drafting, lateral-line sensing & collective motion.  
**Central question:** When swimming bodies shed drag-dissipation-bounded, owner-excluded sub-cell wake puffs that reduce follower drag and stimulate bilateral lateral-line probes, does active wake drafting or collective polarization emerge above `social_sensors_off`, `drafting_off`, and `no_wakes`?

- **Principal confirmation (`8` unseen seeds `1201..1208`, `28,800` ticks × `4` modes, `32/32` surviving, `0` matter errors; Sol 6.1 audit caught multi-drafter KE overspend & fallback work discount, both patched and locked with a 400-body KE regression test):**
  - **Clean informative negative on active drafting & schooling:** No detected increase in wake-above-threshold exposure (`14.1%` vs `14.7%`, `Δ = -0.54% [-2.19%, +1.11%]`), locomotor work/dist (`0.379` vs `0.386`, `Δ = -0.007 [-0.080, +0.076]`), or flow-relative polarization (`+0.118` vs `+0.105`, `Δ = +0.013 [-0.013, +0.040]`; `no_wakes` already `+0.086`).
  - **Synthetic passing-wake assay:** Mean steering in `evolve` was `-0.034 [-0.212, +0.173]` (`5/8` negative, `6/8` non-positive `wWakeLR`; small mean sham response `-0.002` to `+0.000`), lower than `social_sensors_off` (`Δ = -0.149 [-0.250, -0.022]`).
- **Next step (Round 13 — `burrow`):** Tackle Round 8's public-goods reef bottleneck with **anonymous, finite-capacity calcified micro-shelters** (`r_body ≤ r_pore` geometric predator occlusion) and **storm-shear substrate holdfasts**!

## Round 13 — `burrow`: Private-Goods Micro-Shelters & Storm Holdfasts
- **Artifacts:** [OBSERVE](rounds/13/OBSERVE.md) · [COUNCIL](rounds/13/COUNCIL.md) · [PLAN](rounds/13/PLAN.md) · [RESULTS](rounds/13/RESULTS.md) · [IMPL-REVIEW](rounds/13/IMPL-REVIEW.md) · [world](/burrow/) · [evidence](evidence/r13-burrow.png)
- **What changed:** Replaced Round 8's diffuse public-good reef drag/shade with localized 256u-grid calcified burrows (`{mass, rPore, erodeAcc, occupants}`, zero builder/lineage IDs), deterministic lifeless abiotic dissolution to exact `0` mass, anonymous geometric aperture occlusion (`r_pred > rPore` blocks bites), and episodic 240-tick storm shear with thresholded holdfast anchoring (`82%` horizontal damping within `F_hold`).
- **32-run confirmation (`1301..1308`, 30 days, 0 matter errors, 32/32 survived):** Clean informative negative on self-built shelters under this erosion/grid/cost regime. Pre-built non-eroding `static_reef` (`mass=204`) operated cleanly (`514.8` blocked attacks/run, `34.0%` storm anchoring), whereas self-built `evolve` deposited `1,693` scattered units into `40.6` endpoint mean mass (`2.88` blocked attacks, `0.72%` anchoring) and showed no adaptive secretion gain over cost-matched `ghost_reef` (`meanSecrete = 1.187` vs `1.200`, `Δ = −0.014 [−0.129, +0.114]`, `3/8` wins; both below neutral `static_reef` `1.683`).
- **Sol 6.1 audit:** Verified zero matter leaks, exact bootstrap statistics, and seed-1302 identical-endpoint mechanics; added automated storm-window test coverage (`burrow.test.ts` past tick `2,650`) and narrowed causal wording regarding erosion/grid/cost vs pure Allee effect.
- **Next step (Round 14 — `gape`):** Test whether **attack-direction projected-width gape-limited predation** selects for multicellular colonial size-refuge from strictly solitary founders (`stickProb = 0`).

## Round 14 — `gape`: Gape-Limited Predation & Colonial Size-Refuge
- **Artifacts:** [OBSERVE](rounds/14/OBSERVE.md) · [COUNCIL](rounds/14/COUNCIL.md) · [PLAN](rounds/14/PLAN.md) · [RESULTS](rounds/14/RESULTS.md) · [IMPL-REVIEW](rounds/14/IMPL-REVIEW.md) · [world](/gape/) · [evidence](evidence/r14-gape.png)
- **What changed:** Built attack-direction projected lateral colony width (`W_proj` over connected zooids within `260u`), continuous swallow ramp `s = clip((G_pred - W_proj + 40)/80, 0.08, 1.0)`, `maxChain` detached single-cell spore release, strictly solitary clonal founders (`stickProb = 0`), and fresh union-find verification in `check()`.
- **32-run confirmation (`1401..1408`, 30 days, 32/32 survived, 0 matter errors):** Clean informative negative on gape-driven multicellular transition. Projected-width resistance operated mechanically (`146.4` resisted bites/run in `evolve` vs `47.5` in `gape_off` and `39.9` in `adhesion_off`), and predation elevated population-mean gape (`287.5–315.1` vs `219.1` in `predation_off`), yet adhesion remained suppressed below neutral drift (`evolve − adhesion_off = −0.993 [−1.738, −0.302]`) and indistinguishable from `gape_off` (`Δstick = +0.021 [−0.414, +0.405]`, `col3Frac = 1.88%` vs `1.95%`).
- **Sol 6.1 audit:** Verified all 52 means and 5 CIs; patched mid-tick lethal-bite bridge severing (`rebuildLiveComponents()`), per-body `compSize` verification in `check()`, division/bite gut-overflow expulsion, and qualified `RESULTS.md` wording.

## Round 15 — `larva`: Patchy-Oasis Dispersal & Cue-Gated Paid Metamorphosis
- **Artifacts:** [OBSERVE](rounds/15/OBSERVE.md) · [COUNCIL](rounds/15/COUNCIL.md) · [PLAN](rounds/15/PLAN.md) · [RESULTS](rounds/15/RESULTS.md) · [IMPL-REVIEW](rounds/15/IMPL-REVIEW.md) · [world](/larva/) · [evidence](evidence/r15-larva.png)
- **What changed:** Built an explicit irreversible 3-stage biphasic life cycle (`larva -> remodeling -> adult`) with upfront non-refundable integer remodeling debit `R = metaDistance(g)`, finite vulnerable remodeling duration `D = 6 + R/2`, zero-oracle local irradiance/substrate settlement cues, exact per-tick integer incident photon parity (`Σ colPhotons(patchy) === Σ colPhotons(uniform)`), and episodic localized disturbance storms.
- **32-run confirmation (`1501..1508`, 30 days, 0 matter errors):** Informative negative on paid metamorphosis with positive cue-gated settlement. Survival was `5/8` in `evolve` vs `8/8` `uniform_world` and `7/8` `no_ontogeny`/`age_only`. Among the 5 mutually surviving pairs, cue-gated `evolve` settled at `+31.87 [+23.68, +42.62]` higher irradiance than `age_only` (all-8 CI crossed zero due to early extinction of seed `1505`). Critically, `no_ontogeny` prevented a false positive: adult benthic specialization plus unexpressed larval drift inflated `no_ontogeny`'s apparent `dispShift` (`+5.07` vs `+1.41` in surviving `evolve`), while paid remodeling suppressed `Δ_L1` (`13.39` vs `18.07`). In frozen-genome assays, native orientation beat swapped anatomy (`738.2` vs `575.8` births; all-8 `Δ = +101.5 [+18.1, +193.3]`), but showed no net advantage over `adult_only` (`764.4`; `Δ = −16.4 [−37.0, +6.8]`).
- **Sol 6.1 audit:** Verified exact matter conservation, photon parity, and all stored statistics; patched predation gut-overflow expulsion (`expelExcessGut` on bite) and qualified survivor-conditional and control interpretations in `RESULTS.md`.

## Round 16 — `venom`: Lock-and-Key Chemical Defense & Detoxification Arms Races
- **Artifacts:** [OBSERVE](rounds/16/OBSERVE.md) · [COUNCIL](rounds/16/COUNCIL.md) · [PLAN](rounds/16/PLAN.md) · [RESULTS](rounds/16/RESULTS.md) · [IMPL-REVIEW](rounds/16/IMPL-REVIEW.md) · [world](/venom/) · [evidence](evidence/r16-venom.png)
- **What changed:** Added contact-only zero-oracle 8-bit lock-and-key `toxinKey`/`detoxKey` and metabolic loads `toxinLoad`/`detoxLoad` (`0..7`) with continuous unconditional upkeep (`0.004 * (toxinLoad + detoxLoad)`), bounded toxic spit/recoil (`dose/64`), attenuated prey assimilation, and double-centered cross-epoch `3 × 3` interaction matrices (Days 10, 20, 30) against mean-Hamming-matched `neutral_tags` (`h = 4`), `static_chemistry` (shadow-key mutation only), and `predation_off`.
- **32-run confirmation (`1601..1608`, 30 days, 32/32 survived, 0 matter errors):** Informative negative on 30-day Red Queen diagonal tracking (`stdDiagExcess = −0.021` vs `−0.021` in `neutral_tags`, `Δ = −0.001 [−0.127, +0.094]`, `5/8` wins, below pre-registered `7/8`), alongside a significant treatment reduction in predator `detoxLoad` under `evolve` (`1.874` vs `2.562` in `neutral_tags`, `Δ = −0.689 [−0.948, −0.374]`, `7/8` lower; `2.658` in `static_chemistry`).
- **Sol 6.1 audit:** Verified all 44 means and 7 bootstrap CIs; patched prey-bite/catabolism gut-overflow expulsion + `check()` gut-cap assertion, clarified mean-Hamming vs nonlinear damage parity in `neutral_tags`, and flagged `alignDeltaH` as a non-contemporaneous diagnostic.

## Round 17 — `gait`: Multi-Actuator Embodied Locomotion
- **Artifacts:** [OBSERVE](rounds/17/OBSERVE.md) · [COUNCIL](rounds/17/COUNCIL.md) · [PLAN](rounds/17/PLAN.md) · [RESULTS](rounds/17/RESULTS.md) · [IMPL-REVIEW](rounds/17/IMPL-REVIEW.md) · [world](/gait/) · [evidence](evidence/r17-gait.png)
- **What changed:** Introduced a conserved 3-actuator simplex (`fin + jet + leg === 6`, clonal `[2,2,2]`, equal unit density/mass/upkeep) with true unilateral bed contact (`normalLoad === 0 => tractionForce === 0`), discrete midpoint mechanical work + actuator-specific fluid slip/swing dissipation, verified KE-contractive implicit drag, and deterministic seabed-vs-midwater mechanical crossover (`gait.test.ts`).
- **32-run confirmation (`1701..1708`, 30 days, 32/32 survived, 0 errors):** Informative negative on multi-gait pelagic-vs-benthic branching — simplex silhouette (`0.430` vs `0.422`), `ρ(leg, bed)` (`+0.066` vs `−0.045`), `meanLeg` vs `no_bed_traction` (`2.80` vs `2.92`), and `cotCrossover` (`+0.639` vs `+0.357`) all spanned zero. Exploratory post-hoc contrasts showed strong directional purging of costly pulse-jets (`meanJet = 0.592` vs `1.943` in fixed-`[2,2,2]` `single_actuator`, `Δ = −1.352 [−1.928, −0.764]`, `8/8` seeds) alongside `2.05×` higher foraging throughput (`+12,482 [+4,126, +20,662]` meals).
- **Sol 6.1 audit:** Verified all 52 summary fields and 6 bootstrap CIs; moved midpoint work before speed-clamping/wall reflection, added prey-bite/catabolism gut-overflow expulsion + `check()` gut-cap assertion, and separated exploratory vs pre-registered contrasts in `RESULTS.md`.

## Round 18 — `devnet`: Variable-Length Developmental Regulatory Grammar
- **Artifacts:** [OBSERVE](rounds/18/OBSERVE.md) · [COUNCIL](rounds/18/COUNCIL.md) · [PLAN](rounds/18/PLAN.md) · [RESULTS](rounds/18/RESULTS.md) · [IMPL-REVIEW](rounds/18/IMPL-REVIEW.md) · [world](/devnet/) · [evidence](evidence/r18-devnet.png)
- **What changed:** Replaced fixed 2-slot `ax/lat` genomes with a variable-length (`1..8`) acyclic modular developmental grammar (`attachParent, angle, aspect, mix, activateMass`), mass-normalized geometry, per-genome point mutation rate, `p = 0.1` duplication/deletion, and continuous `0.005 * len` regulatory upkeep.
- **32-run confirmation (`1801..1808`, 30 days, 32/32 survived, 0 errors):** Adaptive genome streamlining rather than modular complexification. `evolve` compressed below `len = 2` on `8/8` seeds (`1.572`, `uniform_world = 1.481` vs `2.000` `fixed_genome` and `2.872` `neutral_duplication`), with `exprDivL1 = 0.867` far below `fixed_genome` (`3.278`) and `neutral_duplication` (`5.312` all-module drift). In 50/50 frozen competition, Day-30 `evolve` cohorts beat `fixed_genome` on `7/8` seeds (`61.8%`, `Δ = +11.8% [+5.3%, +17.1%]`), while module tissue homogenization showed no detected penalty (`47.8%`, `Δ = −2.2% [−4.3%, +0.3%]`).
- **Sol 6.1 audit:** Verified all means, 7 CIs, and frozen assay scores; patched bite/catabolism/division gut-capacity handling + `check()` assertion, and disclosed rotational-inertia subdivision nuance, unswapped competition slot order, and `neutral_duplication` mutation dilution in `RESULTS.md`.

## Round 19 — `symbio`: Cross-Kingdom Metabolic Symbiosis & Consortia
- **Artifacts:** [OBSERVE](rounds/19/OBSERVE.md) · [COUNCIL](rounds/19/COUNCIL.md) · [PLAN](rounds/19/PLAN.md) · [RESULTS](rounds/19/RESULTS.md) · [IMPL-REVIEW](rounds/19/IMPL-REVIEW.md) · [world](/symbio/) · [evidence](evidence/r19-symbio.png)
- **What changed:** Built anonymous 1-to-1 physical partner tethers (`dockAff, exportE, exportN, sanction`, zero lineage/species IDs), snapshot conserved energy transfer (`E`), digestion-time conserved direct nutrient transfer (`N`), and periodic partner sanctioning against `partner_shuffle`, `exchange_off`, and `solitary_only`.
- **32-run confirmation (`1901..1908`, 30 days, 32/32 survived, 0 observed errors):** Informative negative on obligate cross-guild mutualism. Receiving conserved partner exchange maintained higher `dockAff` (`1.673` vs `1.182`, `Δ = +0.491 [+0.048, +0.906]`, `7/8`) and tethered fraction (`22.3%` vs `16.4%`, `+5.93% [+1.49%, +10.27%]`, `7/8`) than `exchange_off`, yet showed no detected gain above neutral `solitary_only` drift (`2.241`, `Δ = −0.568 [−1.325, +0.183]`) and no detected 4-day common-garden population advantage (`493.8` vs `492.1`, `Δ = +1.63 [−6.88, +10.00]`). Tethered pairs were more phenotypically similar than untethered `<= 110u` pairs on `8/8` seeds (`Δ|Δphoto| = −0.635 [−0.826, −0.431]`, `r = +0.475` vs `+0.168`), with rare bidirectional `E↔N` trade (`0.53%` vs `0.54%` in `partner_shuffle`).
- **Sol 6.1 audit:** Verified zero matter leaks, zero gut-capacity defects, anonymity, and exact reproduction of all means/CIs; post-audit patched 3×3×3 cross-cell docking, `partner_shuffle` history resets + `<= 260u` bound, added direct N-transfer unit test coverage, and tightened assay/control/hypothesis qualifications in `RESULTS.md`.

## Round 20 — `biosphere`: Unified 60-Day Open-Ended Biosphere
- **Artifacts:** [OBSERVE](rounds/20/OBSERVE.md) · [COUNCIL](rounds/20/COUNCIL.md) · [PLAN](rounds/20/PLAN.md) · [RESULTS](rounds/20/RESULTS.md) · [IMPL-REVIEW](rounds/20/IMPL-REVIEW.md) · [world](/biosphere/) · [evidence](evidence/r20-biosphere.png)
- **What changed:** Unified Phase I & II zero-oracle mechanics (`morph` 3D capsule geometry + `plume` sub-cell chemical plumes/shafts + `gait` conserved `fin+jet+leg===6` actuators + `venom` 8-bit lock-and-key chemistry + `symbio` anonymous `E↔N` partner tethers) with exact cumulative integer incident photon parity (`696,963,852` photons across 60 days), a physically isolated realized-pedigree `shadow` genome, zero-artifact post-Day-15 novelty tracking, and slot-balanced within-mode Day-60 vs Day-15 tournaments in both reconstructed Day-15 and Day-60 environments for `evolve` and `stasis`.
- **18 × 60-day confirmation + 24 tournament pairs (`2001..2006`, 18/18 survived, 0 observed errors, exact photon parity):** Validity passed cleanly (`stasis` post-Day-15 novel excess `= 0 [0,0]` and `A_ex = 0 [0,0]` on `6/6`, eliminating Round 10's `A_new` artifact). **E1 passed `6/6`:** `evolve` Day-60 cohorts defeated Day-15 cohorts `86.9%` in reconstructed Day-15 environments (`+8.90% [+6.75%, +11.64%]` above `stasis`'s `78.0%`, `6/6`) and `88.5%` in reconstructed Day-60 environments (`+9.28% [+4.91%, +12.85%]` above `stasis`'s `79.2%`, `6/6`). **E2 cleanly failed (`0/6` positive):** live persistent novel bins (`23.3`) remained below neutral shadow diffusion (`38.8`, `Δ = −15.5 [−23.2, −8.0]`; `A_ex = −7,644.5 [−12,948.7, −2,871.8]`). Under exact photon parity (`E3`), fluctuating forcing reached `2.3×` greater max pedigree depth (`43.8` vs `19.0`) and higher `leg` allocation (`3.46` vs `1.40`) than `steady_forcing`.
- **Sol 6.1 audit:** Reproduced all mode means, all 10 bootstrap CIs, and `696,963,852` photon parity with zero endogenous matter/tether/oracle/shadow defects; post-audit added snapshot matter insufficiency guard, expanded full-state shadow isolation & freeze tests, and qualified E1/E2/E3 interpretations in `RESULTS.md`.

## Round 21 — `holdfast`: Site-Fidelity Sessile Reef Builders & Local Accretion
- **Artifacts:** [OBSERVE](rounds/21/OBSERVE.md) · [COUNCIL](rounds/21/COUNCIL.md) · [PLAN](rounds/21/PLAN.md) · [RESULTS](rounds/21/RESULTS.md) · [IMPL-REVIEW](rounds/21/IMPL-REVIEW.md) · [world](/holdfast/) · [evidence](evidence/r21-holdfast.png)
- **What changed:** Built `128u` anonymous calcified micro-sites (`52 × 24 = 1,248` slots, zero body/lineage IDs), heritable sessile anchoring (`anchor ∈ 0..3`), truly bounded 3D holdfast contact impulse (`||J_anchor|| <= F_hold`), local mound self-shading, deterministic lifeless abiotic dissolution to exact `0`, and gut-cap expulsion on every mass shrink.
- **32-run confirmation (`2101..2108`, 30 days, 32/32 survived, 0 observed errors):** Clean informative negative on sessile reef nucleation and adaptive calcification — endpoint `moundsGe8 = 0` (`0/8`), anchored occupancy `0.51%`, `secrete` showed no detected selection above cost-matched `ghost_reef` (`2.058` vs `2.138`, `Δ = −0.080 [−0.698, +0.443]`), and `cov(anchor, secrete)` showed no coupling (`Δ = −0.209 [−0.492, +0.148]`).
- **Sol 6.1 audit:** Verified all 4 mode summaries, 7 CIs, exact matter/gut conservation, dissolution, and anonymity; post-audit aligned `stormBedTicks` height (`+48`), tightened tiny-strength impulse guard, added vector-lift tests, and separated pre-registered vs exploratory contrasts in `RESULTS.md`.

## Round 22 — `endo`: Asymmetric-Mass Endosymbiosis & Surface-Adsorbed Micro-Symbionts
- **Artifacts:** [OBSERVE](rounds/22/OBSERVE.md) · [COUNCIL](rounds/22/COUNCIL.md) · [PLAN](rounds/22/PLAN.md) · [RESULTS](rounds/22/RESULTS.md) · [IMPL-REVIEW](rounds/22/IMPL-REVIEW.md) · [world](/endo/) · [evidence](evidence/r22-endo.png)
- **What changed:** Lowered `MIN_MASS = 1` with uniform founder `divMass ∈ 2..24` and `prop ∈ 1..10`, scale-honest `mEff = max(1, ...)` and `energyCap = 12 + 12*m`, engulfable mass-1 prey, anonymous `host.mass >= 3 * sym.mass` adsorption (`K = min(4, floor(m/6))`), coupled host hydrodynamics (zero spring shear), `0.78×` internal shading, conserved `E↔N` exchange, and zero sanctions across all 4 arms.
- **32-run confirmation (`2201..2208`, 30 days, 32/32 survived, 0 observed errors):** Clean informative negative on docking selection (`dockAff = 1.995` vs `2.189` `solitary_only`, `Δ = −0.194 [−0.817, +0.288]`; vs `2.355` `exchange_off`, `Δ = −0.359 [−1.017, +0.153]`) and bidirectional reciprocity (`0.21%` vs `0.27%` `equal_mass_only`), with an `8/8` positive contrast on the body-array derangement `|Δphoto|` statistic (`+0.628 [+0.434, +0.858]` vs `equal_mass_only`) and lower carried occupancy in `evolve` (`3.53%` vs `5.55%`, `Δ = −2.02%`).
- **Sol 6.1 audit:** Reproduced all means/CIs and confirmed zero matter/gut/nesting/sanction defects; post-audit registered newborns in `bodyById` during division, reset reciprocity counters on host transfer, enforced `s.mass < divMass` on N transfer, hardened host-death fixture, and qualified `RESULTS.md`.

## Round 23 — `brood`: Vertical Symbiont Packaging & Natal Burrow Retention
- **Artifacts:** [OBSERVE](rounds/23/OBSERVE.md) · [COUNCIL](rounds/23/COUNCIL.md) · [PLAN](rounds/23/PLAN.md) · [RESULTS](rounds/23/RESULTS.md) · [IMPL-REVIEW](rounds/23/IMPL-REVIEW.md) · [world](/brood/) · [evidence](evidence/r23-brood.png)
- **What changed:** Added heritable vertical symbiont packaging (`packBias ∈ 0..4`, division-time packaging debit matched by sham debit in `horizontal_only`) and natal burrow nesting (`nestBias ∈ 0..4`) atop asymmetric-mass endosymbiosis and anonymous micro-mounds.
- **32-run confirmation (`2301..2308`, 30 days, 32/32 survived, 0 observed errors):** Clean informative negative — no detected difference across all pre-registered contrasts (`packBias = 1.821` vs `2.132` `solitary_only`, `Δ = −0.311 [−0.904, +0.254]`; vs `2.075` `exchange_off`, `Δ = −0.255 [−0.535, +0.147]`; `E/host = 15.46` vs `18.91` `horizontal_only`, `Δ = −3.45 [−9.33, +2.09]`; `occupiedMoundTicks = 71.9` vs `95.1`, `Δ = −23.25 [−74.38, +7.00]`; `moundsGe8 Δ = −0.125 [−0.375, 0]`). Combined vertical acquisitions averaged `68.0`/run, while `natalRetentions = 0` on `8/8` seeds because starter mounds (`mass = 10`, capacity `1`) never reached `mass >= 16`.
- **Sol 6.1 audit:** Verified exact 28,800-tick seed-2301 conservation/gut/carrying invariants and all means/CIs; post-audit registered newborns in `bodyById` during division + regression test, reported `F4 moundsGe8`, separated combined `verticalAcquisitions` attribution, fixed packaging-cost wording, and documented non-activation of natal retention.

## Round 24 — `biofilm`: Benthic ECM Nutrient-Trapping Mats & Bounded Shear Damping
- **Artifacts:** [OBSERVE](rounds/24/OBSERVE.md) · [COUNCIL](rounds/24/COUNCIL.md) · [PLAN](rounds/24/PLAN.md) · [RESULTS](rounds/24/RESULTS.md) · [IMPL-REVIEW](rounds/24/IMPL-REVIEW.md) · [world](/biofilm/) · [evidence](evidence/r24-biofilm.png)
- **What changed:** Built conserved bed-column `ecmMass[78]` (`ecmSecrete ∈ 0..4`, mass+energy debit on bed contact, abiotic dissolution + shear erosion to exact `0`), conservative ECM `N`-retention (reduced bottom-cell upward diffusion), and bounded shear-impulse braking against `matrix_ghost`, `well_mixed_N`, and sediment-debited `static_mat`.
- **32-run confirmation (`2401..2408`, 30 days, 32/32 survived, 0 observed errors):** Clean informative negative — organisms deposited `1,298` ECM quanta/run yet turnover kept standing `totalEcm = 4.1` (`medianEcm = 0`), yielding null contrasts against `matrix_ghost` (`benthicEcmSecrete Δ = +0.156 [−0.147, +0.479]`, `4/8`; `corr(ECM, bedN) Δ = +0.008 [−0.009, +0.026]`) and `well_mixed_N` (`+0.140 [−0.219, +0.446]`), with lower benthic `ecmSecrete` in `evolve` than `static_mat` (`0.988` vs `1.329`, `Δ = −0.341 [−0.492, −0.185]`, `0/8`; preregistered `benthicBiomass Δ = +99.88 [−81.25, +282.63]`).
- **Sol 6.1 audit:** Verified 3,000-tick every-tick conservation/gut invariants, lifeless max-mass ECM dissolution at tick `2,564`, and exact CI reproduction; post-audit added preregistered `F5` vs `static_mat`, flagged undefined-denominator fallbacks on `static_mat`, and tightened treatment-difference wording in `RESULTS.md`.

## Round 25 — `holobiont`: Arc A 2×2 Factorial Synthesis (Endosymbiosis × Benthic Engineering)
- **Artifacts:** [OBSERVE](rounds/25/OBSERVE.md) · [COUNCIL](rounds/25/COUNCIL.md) · [PLAN](rounds/25/PLAN.md) · [RESULTS](rounds/25/RESULTS.md) · [IMPL-REVIEW](rounds/25/IMPL-REVIEW.md) · [world](/holobiont/) · [evidence](evidence/r25-holobiont.png)
- **What changed:** Unified Arc A mechanisms — asymmetric-mass endosymbiosis + vertical packaging (R22–R23) crossed 2×2 with benthic ECM mats + anonymous mounds (R21, R24) under an exact 8-pool integer matter ledger (`evolve`, `no_symbiosis`, `no_engineering`, `solitary_only`).
- **32-run confirmation (`2501..2508`, 30 days, 32/32 survived, 0 observed errors):** Clean informative negative on super-additive Arc A synergy — all four arms saturated near `98.8%–99.2%` living matter share, giving a slightly negative 2×2 interaction (`−0.43% [−0.80%, −0.05%]`, `1/8`), null `E/host` contrast (`17.39` vs `20.68` `no_engineering`, `Δ = −3.29 [−10.92, +3.62]`), and null `packBias` / `ecmSecrete` vs `solitary_only`; coexistence (`ben≥200 & pel≥200`) occurred in `4/8` `evolve` vs `2/8` single-mechanism arms and `3/8` `solitary_only`.
- **Sol 6.1 audit:** Verified every-tick 8-pool conservation, gut bounds, carrying, `bodyById` newborn registration, lifeless ECM/mound dissolution by tick `2,176`, and exact CI reproduction; post-audit fixed `pel≥200` label, gave exact `0.092` vs `0.337` pp pool decomposition, and disclosed Eng+ burrow co-occupancy shading nuance in `RESULTS.md`.

### Round 26 (`reynolds`) — Stokes-to-Inertial Hydrodynamics Across 2 Orders of Magnitude
- **Question:** Does exact backward-Euler unified Stokes+inertial drag across `mass 1..128` (`Re*` spanning `0.05..30`) with Kleiber `3/4` allometry spontaneously bifurcate swimming modes (viscous micro-swimmers vs coasting inertial cruisers) above `pure_quadratic`, `pure_stokes`, and `mass_capped`?
- **Result (`32/32` survived, `0` observed errors, `seeds 2601..2608`):** Clean informative negative — trajectories cleanly straddled `Re* = 1` (`44.7%` viscous / `55.3%` inertial; `evolve` `speedClampFrac = 0.0008%`, `burnFloorFrac = 0%`; `pure_stokes` hit `0.218%` speed clamping), yet drag alone produced no elevated Sarle bimodality (`BC = 0.322 < 0.555`) or steeper coast-vs-mass slope (`-0.010` vs `+0.026` `pure_stokes`, `Δ = -0.037 [-0.063, -0.010]`, `2/8` wins; `logMassSD = 0.681` vs `0.807` `pure_quadratic`, `Δ = -0.125 [-0.251, -0.019]`).
- **Sol 6.1 audit:** Verified backward-Euler drag across 23,040 cases (max residual `3.82e-15`), 383 full-gut shrinkage/division cases, and bit-for-bit `seed 2601` replay; post-audit patched `coastMassSlope()` to accumulate contemporaneous late-window `(log2(mass), coasting)` pairs, added all 5 remaining pre-registered CIs, and fixed formula/wording qualifications in `RESULTS.md`.

### Round 27 (`cilia`) — Cooperative Colonial Filter-Pumping
- **Question:** Does adding a conserved viscous dead-zone (`T = 80`) to a frozen-step 3D ciliary suction field cause colonial stolons (`stickProb`) to cross the collective-pumping threshold and outperform `suction_off`, `solitary_only`, and `unaligned_cancel`?
- **Result (`32/32` survived, `0` observed errors, `seeds 2701..2708`):** Clean informative negative — aligned pumping drove `3.4×` more conserved nutrient draws (`389.1` vs `115.8`) and `3.3×` more displaced motes (`4,615` vs `1,399`) than `unaligned_cancel`, yet `cilia` showed only a borderline non-significant increase over `suction_off` (`+0.195 [-0.005, +0.395]`, `6/8`) and `stickProb` was selected *down* relative to neutral `solitary_only` drift (`1.867` vs `2.749`, `Δ = -0.882 [-1.193, -0.561]`, `0/8` wins) because high-`cilia` solitaries and dense unlinked aggregations already cleared the threshold without paying link costs.
- **Sol 6.1 audit:** Verified exact 6-pool matter conservation, single-withdrawal competition, and CI reproduction; post-audit disclosed pre-run parameter amendments (`512` denominator, `stickProb=0`, `maxChain 3..10`), added `ev vs solitary_only` `stickProb`/`col2Frac` CIs, qualified per-capita capture wording and `unaligned_cancel` interpretation, and added a colonial/equal-power test (`3/3` passing).

### Round 28 (`giant`) — Multi-Scale `1..128` Gape Refuge & Macro-Predation (MAJOR BREAKTHROUGH)
- **Question:** When body mass spans `1..128` (`d ∝ cbrt(m)`, `g ∝ cbrt(m)·f(j)`) with true whole-engulfment (`wProj <= gPred`) vs 1-unit nipping and exact 3D attack-plane projected colony width, do populations evolve somatic gigantism and colonial gape refuge above `gape_free`, `solitary_only`, and `mass_capped`?
- **Result (`32/32` survived, `0` observed errors, `seeds 2801..2808`):** **Major positive result** — lifting the mass ceiling drove `8/8` somatic gigantism (`divMass = 29.02` vs `22.38` `mass_capped`, `Δ = +6.64 [+4.16, +9.85]`; max observed mass `83` in `evolve`, `128` in `gape_free`/`solitary_only`), `7/8` gape-structured predation (`log2(m_pred/m_prey) = +1.165` vs `+0.966` `gape_free`, `Δ = +0.199 [+0.060, +0.344]`), and **doubled late colonial occupancy** (`col2Frac = 33.14%` vs `16.87%` `gape_free`, `Δ = +16.27% [+8.53%, +24.02%]`, `7/8` wins; `col3Frac = 15.09%` vs `5.59%`, `2.7×`; `stickProb = 3.984` vs `2.404`, `Δ = +1.579 [+0.404, +2.777]`, `6/8` wins; vs neutral `solitary_only` drift `3.315`, `Δ = +0.669 [-0.683, +1.913]`, `5/8`).
- **Sol 6.1 audit:** Verified all 32-run means and CIs; post-audit fixed two implementation defects (`rebuildLiveComponents(extraLive)` now preserves `newborns` on later deaths in the division loop; `computeProjectedWidth3D()` now uses exact analytical pairwise 2D disk diameter for exact `< 1e-10` rigid 3D rotation invariance, both covered by `3/3` passing tests), disclosed pre-patch provenance, attributed `gape_free` contrast to gape mechanics collectively, and documented pre-run `0.10` nip floor & `divMass 6..24` founders.

### Round 29 (`pelagobenthic`) — Disconnected Reef Mesas & Biphasic Metamorphosis
- **Question:** Do three elevated sunlit reef mesas separated by dark benthic trenches and single-mesa conserved storms select for paid irreversible larval-to-adult metamorphosis (`dispShift > 0`) above `no_metamorphosis`, `continuous_reef`, and `free_remodel` under exact incident photon parity?
- **Result (`32/32` survived, `0` observed errors, exact `349,257,636`-photon parity across all 4 arms, `seeds 2901..2908`):** Clean informative negative on positive larval dispersal-shift specialization — `evolve` sustained `metaDist = 15.98` (`790.3` crossings, `3,174.8` metamorphoses, `meanBiomass = 2,064.2` vs `1,911.0` `no_metamorphosis`, `Δ = +153.1 [-6.0, +302.5]`, `6/8` wins), yet `dispShift` (`vac+fin`, larval minus adult) did not exceed `continuous_reef` (`-0.959` vs `+0.367`, `Δ = -1.327 [-3.059, +0.259]`, `2/8`) or `free_remodel` (`+0.438`, `2/8`), and the archived `0.00`-tick recolonization metric was disqualified on audit due to surviving midwater adults.
- **Sol 6.1 audit:** Verified all 72 summary values, all 7 CIs, `3/3/1/3` mesa flood-fill, zero trench photons, exact `349,257,636` photon parity, and 28,800-tick seed-2901 replay with zero leaks; post-audit patched storm baseline & recovery in `pelagobenthic/model.ts` to match benthic adults (`y <= bedY + 64`), disqualified archived recolonization latency in `RESULTS.md`, corrected `dispShift` wording (`vac+fin`), disclosed pre-run mesa intervals & `divMass >= 8`, and re-verified `2/2` tests pass in 22s.

### Round 30 (`gaitscale`) — Reynolds-Coupled 4-Actuator Simplex Across `1..128`
- **Question:** Does coupling an equal-density, equal-upkeep 4-actuator simplex (`cilia + fin + jet + leg === 8`) to unified Reynolds efficiency across `mass 1..128` evolve viscous cilia specialization at small mass, inertial jet specialization at large mass, and benthic leg specialization above `scale_flat_actuators`, `mass_capped`, and `single_actuator`?
- **Result (`32/32` survived, `0` observed errors, `seeds 3001..3008`):** Clean informative negative — despite a genuine physical static COT crossover (pure cilia winning `mass 1..8`, pure jet winning `mass 16..128` via faster speed and lower basal-energy-per-distance + slip cost), neither `corr(cilia, log2 m)` nor `corr(jet, log2 m)` separated positively from `scale_flat_actuators` or `mass_capped` (`corr(jet, log2 m)` was negative vs `mass_capped`, `Δ = -0.138 [-0.254, -0.0008]`, `1/8` wins), and `corr(leg, bedFrac)` showed only a positive trend spanning zero (`Δ = +0.101 [-0.031, +0.261]`, `6/8`).
- **Sol 6.1 audit:** Exhaustively verified all 21,120 `(allocation, mass)` combinations have identical geometry and basal upkeep, verified pre-clamp midpoint work and exact JSON/COT reproduction; post-audit patched `lastRelSpeed` to be stored post-contact/post-traction, corrected COT explanation and `mass_capped` reproducible bootstrap CIs, and disclosed pre-run parameter differences (`max(0.2, L^2)` slip floor, leg force/swing constants) in `RESULTS.md`.
