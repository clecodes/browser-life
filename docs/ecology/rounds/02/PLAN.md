# Round 2 Plan — Propel (Embodied Locomotion & Substrate Contact)

**Slug:** `propel`  
**Central Question:** Can distinct, functional movement modes—swimming/cruising, pulse-and-glide drifting, hovering/turning, and benthic substrate crawling—emerge spontaneously from one unified local propulsion, drag, buoyancy, and bed-contact equation (with zero gait enums and zero species labels), and does energetically pricing depth-holding unlock a spontaneous third benthic detritivore guild?

---

## 1. Three Materially Different Candidate Approaches

| Dimension | Candidate A: Authored 3-Gait Switcher | Candidate B: Unified Body-Axis Stroke & Unilateral Bed Contact (Selected) | Candidate C: Articulated Multi-Link Hydrodynamic Swimmer |
|---|---|---|---|
| **Mechanism** | Controller chooses among 3 explicit modes (`cruise`, `hover`, `crawl`) priced by tissue density | Single body-axis stroke actuator (`fin`, `duty`), anisotropic quadratic drag, integrated `(yaw, pitch)` inertia, and unilateral floor normal force `N` + traction `χT` | 4-segment spring-damper spine generating thrust via resistive-force theory (RFT) on each segment |
| **Gait emergence** | Authored (violates anti-enum principle) | **Genuinely emergent** from continuous physics (`duty`, `fin`, `float`, `filter`, `N`) | Very high physical realism |
| **Simplicity & Speed** | High | **High** (O(N) spatial grid; 64+ runs in ~1–2 min) | Low (stiff sub-stepping required; 10× slower) |
| **Bridge to Round 4** | Dead end | Clean bridge: `fin`/`duty`/orientation extend directly to multi-segment bodies in Round 4 | Prematurely conflates Round 2 (locomotion) with Round 4 (morphogenesis) |
| **Falsifiability** | Weak (gaits supplied) | **Very High** (clean `free_thrust`, `no_support`, `constant_stroke`, `neutral_loco` ablations) | Hard to ablate cleanly |

**Selection:** **Candidate B (`propel`)**. Zero gait enums; every force obeys one equation of motion and one thermodynamically lossy energy ledger.

---

## 2. Frozen Physical Specification

### 2.1 Conserved Matter, Right-Sized Carrying Capacity & Energy
- **Strict Integer Matter Ledger** (`TOTAL_MATTER = sediment + sites + snow + bodies.(mass + gut)`), verified exact on every check.
- **Right-Sized Productivity (~0.35× Round 1 flux for ~80–160 readable residents):**
  - 30 rooted ribbon-garden sites (`capacity = 140`, `ROOT_REFUGE = 45`, `BLOOM_THRESHOLD = 42`, initial `mass ≈ 95–115`).
  - Initial `sediment = 1,600`, initial `bloom = 90`, initial `waste = 60`, `48` clonal founders (`mass = 9`, `energy = 95`).
  - Plant solar growth rate scaled to `~0.35×` Round 1 (`1` growth roll per tick `(r & 4095) < lit`); bloom shed `((r >>> 16) & 2047) < max(12, s.mass - 30)` so plants stay lush and visible while supporting `~80–160` consumers!
  - Settled-mote nutrition (incorporating Opus's resource check): settled detritus loses energy slowly (`-1` every `18` ticks, `settleLife = 160` ticks) and carcasses carry `CARCASS_ENERGY = 9`, while initial `TISSUE_BUILD_COST = 14 > CATABOLISM_RETURN = CARCASS_ENERGY = 9` keeps thermodynamics 100% lossy!

### 2.2 Genome (5-Tissue Simplex + Stroke Duty + Division Mass)
- Structural simplex: `filter + jaw + gut + float + fin === 16` (`0..16` each; **zero authored lift on `filter`**).
- Stroke duty: `duty ∈ [1, 8]` (integer; active stroke ticks per 8-tick cycle).
- Life history: `divMass ∈ [8, 22]` (even integers).
- **Clonal Founder:** `[filter=3, jaw=3, gut=3, float=3, fin=4, duty=4, divMass=12]`.
- Exact detailed-balance mutation on division (`p_simplex = 0.50`, `p_duty = 0.25`, `p_divMass = 0.20`).

### 2.3 Unified Body-Axis Stroke, Anisotropic Drag & Unilateral Bed Contact
- **State:** Position `(x, y, z)`, velocity `(vx, vy, vz)`, orientation `(yaw, pitch)`, angular velocities `(vyaw, vpitch)`, stroke phase `cycleTick ∈ 0..7`, grounded normal load `normalLoad ≥ 0`, and instantaneous stroke effort `strokeForce`.
- **Density (No Fake Filter Lift!):**
  - `waterDensity = 222 - round((y / H) * 78) - round((heat - 180) * 0.14)`
  - `bodyDensity = 162 + 3 * jaw + 7 * gut + 4 * fin - 10 * float + 3 * gut.length`
  - Notice `filter` contributes `0` to density (pure drag/interception surface!) while `fin` muscle adds `+4` density!
  - Buoyant vertical force `F_buoy = (waterDensity - bodyDensity) * 1.4` (clipped to `[-95, 95]`).
- **Orientation & Turning Inertia (Apparatus-Blind Nearest-Food Aim):**
  - Nearest edible item within `SENSE_RADIUS = 768` (`±2` cells) supplies ONLY a desired direction `(dx, dy, dz)` — never a direct velocity! When no food is nearby, desired heading is gentle forward cruise along current yaw with `desiredPitch = 0` (let buoyancy govern depth!).
  - Angular acceleration bounded by `maxTorque = 0.04 + 0.022 * fin` divided by rotational inertia `I_rot = (mass / 10) * (1 + filter / 5)`. Turning burns `turnWork = 0.025 * |torque| * I_rot`.
  - Thrust axis: `a = (cos(pitch)*cos(yaw), sin(pitch), cos(pitch)*sin(yaw))`.
- **Periodic Stroke Actuator (`duty ∈ 1..8`):**
  - Impulse per 8-tick cycle scales with muscle `fin`: `T_cycle = 14 + 26 * fin`.
  - Active during `cycleTick < duty`: instantaneous thrust `T = throttle * (T_cycle / duty)` (so low `duty` fires strong pulse-and-glide bursts; high `duty` fires steady continuous cruise; `constant_stroke` control uses `T = throttle * (T_cycle / 8)` every tick at matched energy!).
- **Unilateral Bed Contact (`FLOOR_Y = 58`):**
  - When `y <= FLOOR_Y + 4` and `F_buoy < 0`: bed exerts passive upward normal force `N = -F_buoy` (`gap·N = 0`, **ZERO energy cost to rest!**), and grounded fraction `χ = clip(N / 55, 0, 1)`.
  - Horizontal bed traction uses the SAME actuator: `F_traction = min(χ * T, μ * N)` along horizontal projection of `a` (`μ = 1.6`, high traction efficiency `η_bed = 1.0`, zero vertical slip!), while water thrust gets `(1 - χ) * T * a`.
  - Near-bed boundary layer (`y < 140`) attenuates ambient water velocity `u_water` by `0.25×`, and bed footprint spacing (`r = 160` on floor) prevents bottom carpeting!
- **Anisotropic Quadratic Hydrodynamic Drag:**
  - Relative velocity `w = v - u_eff`. Decompose into axial `w_a = (w · a) a` and lateral `w_l = w - w_a`.
  - Axial drag coeff `C_a = 0.0022 * (1 + 0.24 * filter + 0.04 * mass)`. Lateral drag coeff `C_l = 4.0 * C_a`.
  - `F_drag = -C_a * |w| * w_a - C_l * |w| * w_l`.
- **Actuator Power Ledger (No Double-Counting Drag!):**
  - `waterThrust = (1 - χ) * T`; `slipPower = (waterThrust * waterThrust) / (900 * (fin + 1.5))`; `mechWork = Math.max(0, waterThrust * (w · a)) / 1200`; `bedWork = (F_traction * horizSpeed) / 2600`.
  - Total locomotor energy burn = `(slipPower + mechWork + bedWork + turnWork)`.
  - Notice: hovering against buoyancy mismatch requires continuous `waterThrust` → continuous `slipPower`! Resting dense on the bed (`N = -F_buoy`, `waterThrust ≈ 0`) pays **ZERO** depth-holding cost!

---

## 3. Pre-Registered Pilot, Controls & Success Criteria

### 3.1 Pilot Verification (Development Seeds `1..4` ONLY)
1. Verify founder viability & turnover in `evolve`, `free_thrust`, `no_support`, `constant_stroke`, and `neutral_loco` (all controls must stay viable, avoiding Round 1's extinction confound!).
2. Verify population sits in target visual band (~80–180 living) and test whether planted benthic crawlers (`[0,1,10,0,5]`) survive alone and invade when rare (Opus's 3-way diagnostic ladder: resource-blocked vs competition-blocked vs valley-blocked).

### 3.2 Confirmation Panel (16 Unseen Seeds `101..116`, `40,000` Ticks = 41.7 Tank Days)
Five matched conditions (`80` runs, parallelized on 5 cores):
1. **`evolve`**: Full embodied locomotion (`propel`).
2. **`free_thrust`**: Round-1 omnidirectional thrust vector with matched founder energy burn.
3. **`no_support`**: Disables passive normal support & bed traction (charges full hover slip power `N² / (900*(fin+1.5))` even on the floor).
4. **`constant_stroke`**: Replaces periodic `duty` pulse with constant cycle-mean force at matched energy.
5. **`neutral_loco`**: `fin` and `duty` mutate neutrally while locomotion physics stays pinned at `(fin=4, duty=4)`.

### 3.3 Trajectory-Only Quantitative Endpoints (Final 1,000 Ticks Window)
Computed strictly from simulated motion trajectories (never from genes):
- **Kinematic vector per individual:** `[median |v_rel|, burstiness B of |v_rel|, contact fraction (N>0), turning curvature |dYaw/ds|, hover fraction (off-bed & |v_rel|<4), cost of transport COT]`.
- **Primary Gates:**
  1. Exact matter conservation (`0` errors across all 80 runs).
  2. Re-replicate Round 1's multi-guild trophic specialization (`dietJSD ≥ 0.25` bits, `sil2 ≥ 0.50` in ≥12/16 `evolve` seeds).
  3. **Emergent gait differentiation:** Kinematic cluster silhouette & cross-guild kinematic separation (`Δ |v_rel|`, `Δ burstiness`, `Δ contactFrac`) significantly greater in `evolve` than `free_thrust` and `neutral_loco` (paired 95% bootstrap CI > 0).
  4. **Benthic substrate guild test:** Measure spontaneous emergence rate of a persistent benthic `gut`/crawler guild (`contactFrac ≥ 0.50`, `gut ≥ 7`, `≥10%` share) in `evolve` vs `no_support` and `free_thrust`. (If it fails to emerge spontaneously, run Opus's 3-way diagnostic honestly!)
  5. **Common-Garden Kinematic Persistence (Seeds `101..108`):** Clone evolved guild representatives into a fresh shared tank (`noMutation: true`) and confirm their trajectory kinematics (speed, burstiness, contact fraction) persist heritably!
  6. **Unaided Visual Check:** Observe live aquarium (`seed=101`) — zero bottom carpeting (<180 living, exposed sand & lush plants) and visibly distinct movement rhythms (gliding/pulsing pelagic swimmers, maneuvering canopy grazers, crawling bottom dwellers if evolved).
