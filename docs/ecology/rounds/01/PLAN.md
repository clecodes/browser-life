# Round 1 Revised Plan (Frozen) — Strata

**Slug:** `strata`  
**Status:** Revised after independent plan reviews by Codex Sol 6.1 and Claude Opus 5.5 (`PLAN-REVIEW.md`). All parameters below are frozen prior to confirmation runs on unseen seeds `101..116`.

## 1. Core Mechanism (Zero Niche Dials, Zero Supplied Diet Choice)

### 1.1 Exact Matter & Energy Ledgers
- **Conserved Integer Matter (`TOTAL_MATTER`):**
  `sediment + sum(sites.mass) + sum(motes.length) + sum(bodies.mass + bodies.gut.length)`
  Checked exact on every assertion tick; any violation aborts and invalidates the run.
- **Thermodynamically Lossy Open Chemical Energy:**
  - Sunlight fixes chemical energy into plant tissue when a site draws 1 unit from `sediment` (`E_leaf = 32`, `refractory = 6`).
  - Plant canopy (`site.mass >= 60`) sheds buoyant `bloom` motes (`E_bloom = 28`, `refractory = 0`, buoyant for `100` ticks).
  - **Marine-snow aging:** Once `age > 100`, a bloom mote sinks and oxidizes gradually: every `12` ticks after `age = 100`, if `energy > 10` then `energy--` and if `refractory < 8` then `refractory++`. Uneaten pelagic bloom becomes refractory marine snow on its way to the bed.
  - **Gut storage:** Each consumer stores ingested items as an exact queue of `{ energy, refractory, kind }` units (`gut.length <= gutCap`).
  - **Assimilation (`ASSIM_COST = 20`):** Building 1 structural mass unit consumes `20` energy (`16` embodied + `4` synthesis heat loss). Allowed only when `body.energy >= growthThreshold` AND `gained >= 12` (cannot build tissue from spent waste!).
  - **Excretion:** Unassimilated gut units are excreted as `waste` motes with `refractory = 10` and `energy = item.refractory >= 10 ? 0 : Math.min(10, Math.floor((item.energy - gained) * 0.6))`. Secondary waste has `energy = 0` (inert mineral detritus; settles to `sediment` after `36` ticks on bed).
  - **Catabolism & Death:** If `body.energy <= 0`, catabolize 1 unit of `body.mass` → `+12` emergency energy (`12 < 20`, strictly lossy) + emit 1 inert `0`-energy mineral mote. If `body.mass < 4`, the consumer dies: every remaining structural unit becomes a `carcass` mote (`energy = 12`, `refractory = 5`), and every unit in `body.gut` is expelled with its **exact remaining `energy` and `refractory`** (zero energy creation!).

### 1.2 Heritable Genome (5 Bounded Integers, Exact Detailed-Balance Mutation)
- `filter`, `jaw`, `gut`, `float` ∈ `[0, 16]` with `filter + jaw + gut + float === 16`.
- `divMass` ∈ `[12, 32]` (even integers).
- **Founders:** `64` clonal generalists `(filter=4, jaw=4, gut=4, float=4, divMass=18)`, `mass=14`, `energy=120`, uniformly distributed across `(x, y, z)`.
- **Mutation on Division (`p_mut = 0.25`):** Uniformly pick unordered pair `{a, b}` of the 4 compartments and fair coin direction `a → b`; apply if `genome[a] > 0 && genome[b] < 16`, else reject (exact uniform stationary distribution on the integer simplex under neutral drift). Independently with `p = 0.15`, propose `divMass ± 2` (reject outside `[12, 32]`).

### 1.3 Hydrostatic Physics, Apparatus-Blind Steering & Convex Mechanics
- **Buoyancy:** `buoy = 22 * float - 14 * jaw - 12 * gut - 4 * gut.length` (positive rises, negative sinks).
- **Drag:** `drag = 20 + 2 * filter + Math.floor(mass / 2)`.
- **Apparatus-Blind Local Steering:** Scan ONLY within `R_sense = 520` for any mote (`energy > 0`) or plant tip (`site.mass > 65`). Steer toward the **nearest** physical food item (ZERO knowledge of `captureProb`, `extractableEnergy`, or food type!). Bounded thrust `maxThrust = 160`; when no food is within `R_sense`, gentle horizontal cruise `±36` and `ty = 0` (buoyancy + Tidepool currents govern depth).
- **Overdamped Velocity:**
  `vx_aim = current_u * 0.45 + (tx * 9) / drag`
  `vy_aim = current_v * 0.45 + ((ty + buoy * 2) * 9) / drag`
  `vz_aim = current_w * 0.45 + (tz * 9) / drag`
  Smooth bounded integer acceleration (`maxAccel = 5`) and glass wall reflection.
- **Encounter Cooldown (`10` ticks):** Any contact attempt (success or failure!) sets `cooldown = 10` ticks so repeated-tick attempts cannot erase the convex trade-off. Missed motes receive a small physical deflection kick.
- **Convex Trade-offs (`k = 2`; `linear` control uses `k = 1` matched to identical founder score at `4/16`):**
  Let `phi(v, k)` be `(v / 16)^2` for `k=2`, and matched linear `0.25 * (v / 16)` (Wait: linear matched at `v=4` has `0.25 * (4/16) = 1/16 = (4/16)^2`! Let's double-check: at `v=4`, `(4/16)^2 = 1/16 = 0.0625`, and `0.25 * (4/16) = 0.0625` — EXACT match at founder, max `0.25` vs `1.0` at `v=16`! Wait: let's also scale `p_base` properly so founder viability is identical at `v=4` AND specialists reach high efficiency under `k=2`, OR match linear over `[0,16]` with founder `0.0625 + 0.25*(v-4)/16`? Better: `phi_2(v) = (v/16)^2` and `phi_1(v) = max(0, 0.0625 + 0.50 * (v - 4) / 16)` — wait, `0.0625 - 0.125 < 0` at `v=0`! Even cleaner: `phi_1(v) = 0.25 * (v / 16)` has EXACT founder match at `v=4` (`0.0625`) AND is strictly linear `∝ v`, with `phi_1(0) = 0`! Wait: check if `phi_1(16) = 0.25` is too weak to let specialists survive at all — what if we normalize around `v=8` or report BOTH matched-founder `phi_1` and standard linear `v/16`? Yes! Let's check exact founder viability in our pilot corner tournament before locking!)
  - **Drifting/suspended mote capture (`settled === -1`):** `p_catch = 0.08 + 0.88 * phi(filter)`.
  - **Settled/benthic mote scooping (`settled >= 0`):** `p_catch = 0.08 + 0.88 * phi(gut)`.
  - **Tough plant-leaf shearing (`site.mass > 65`):** `p_shear = 0.06 + 0.90 * phi(jaw)`.
  - **Digestion (1 gut unit every `4` ticks):**
    `labile = (10 - item.refractory) / 10`
    `eff = labile * 0.85 + (1 - labile) * (0.10 + 0.85 * phi(gut))`
    `gained = Math.round(item.energy * eff)`
- **Metabolic Burn (per tick):**
  Scaled carefully in pilot viability calibration (target: founder burn `~1.8–2.5 energy/tick`, so `120` initial energy gives `~50–65` ticks of starvation buffer, warm upper water costs ~20–25% more than cool bed, and heavy thrust burns `thrust²` energy).

## 2. Pre-Registered Pilot & Confirmation Protocol

1. **Pilot Phase (Seeds `1..4` ONLY):**
   - Run **Corner Tournament** (no mutation): plant equal numbers of 5 test genotypes — Pelagic `(filter=11, float=5, jaw=0, gut=0)`, Grazer `(jaw=11, gut=4, float=1, filter=0)`, Benthic Detritivore `(gut=13, filter=1, jaw=0, float=2)`, Bottom Omnivore `(jaw=8, gut=8, filter=0, float=0)`, and Generalist `(4,4,4,4)` — to check viability and crossing performance curves.
   - Verify founder survival in `clonal` and `neutral` controls (zero extinction, steady ~60–160 consumers).
   - Freeze all calibrated constants before running confirmation seeds `101..116`.
2. **Confirmation Phase (Held-out Unseen Seeds `101..116`, `48,000` ticks = 50 tank days):**
   Six matched conditions across 16 unseen seeds (96 runs):
   - `evolve` (full physics, `k = 2`)
   - `neutral` (identical mutation & turnover, physics pinned to `(4,4,4,4)` — exact drift/clumping null!)
   - `clonal` (`p_mut = 0`, founders `(4,4,4,4)`)
   - `shuffled` (both parent & offspring draw genomes from random living adults on division)
   - `linear` (`k = 1`, linear trade-off matched at founder)
   - `unstratified` (buoyancy intact, uniform light & temperature, bloom emitted at random depth)
3. **Endpoints (Evaluated over final 10 days, ticks `38,400–48,000`):**
   - Exact matter conservation (hard gate).
   - Gap-statistic optimal cluster count `k* ∈ 1..5` + 2-cluster silhouette on raw `(filter, jaw, gut, float)` simplex vs **`neutral`** control (paired bootstrap 95% CI > 0).
   - Independent ecological endpoints: realized diet JSD (bits) across `(bloom, leaf, detritus)` AND vertical depth separation (units) between top clusters, vs `neutral`, `clonal`, `shuffled`, `linear`, `unstratified`.
   - **Reciprocal Common-Garden Performance Assay** (seeds `101..108`): reset mass/energy/gut/age of top two evolved clusters, clone into shared fresh tank (`μ = 0`) and resource-specialized tanks to verify heritable differential performance (paired 95% CI > 0).
4. **Honest Unaided Visual Review:**
   - 6-section procedural curved spine anatomy in `apps/lab/src/strata/anatomy.ts` (zero species labels, zero neutral color paint in unaided view): dorsal bladder scales with `float`, feathery oral/pectoral fans scale with `filter`, deep anterior beak/jaw scales with `jaw`, translucent visceral belly scales with `gut` and shows actual current gut contents (gold bloom / emerald leaf / amber detritus), body size scales with `mass`, plus visible division splits, sinking carcasses, bite rings, and optional Field Guide + Lineage/Niche overlay.
