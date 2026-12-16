# Round 11 Plan — `plume` (Sub-Cell Continuous Sensory Fields & Patchy Oases)

## 1. Core Mechanisms (`apps/lab/src/plume/`, `/plume/`)

1. **Exact integer matter conservation:** Inherits Round 10's unified ledger (`N_cell[546] + bedSediment[78] + sites + snow + bodies + guts === TOTAL_MATTER`, zero errors asserted at every check).
2. **Sub-cell continuous additive chemical field (100% zero-oracle):**
   - All emitters within `R_chem = 512u` are gathered via exact `3×3×3` `512u`-cell spatial hashing (guaranteed 100% inclusion within `R_chem`, zero top-k truncation, zero target IDs or edibility filters).
   - Emitters include **both nutritious and misleading material sources**: carcasses & feed motes (`q = 1.0`), fresh waste (`q = 0.35`), **spent zero-energy waste (`q = 0.25`, misleading)**, live flora (`q = 0.50 * mass/capacity`), and **other living bodies (`q = 0.18 * mass/10`, including armored/inedible neighbors)**, advected downstream by local cell flow `(u*5, v*3, w*5)`.
   - Smooth biweight kernel `K(d) = (1 − d²/R_chem²)²` for `d < R_chem` (`0` outside).
   - Each organism evaluates 5 physical body-frame receptor tips (`nose, L, R, U, D`) at reach `wl = 48 + whiskerLen * 34` (`48..218u`), applies post-superposition Michaelis saturation `C/(C + K_c)` (`K_c = 0.35`), adds independent deterministic PRNG receptor noise (`σ = 0.015`) **before** differencing, and computes `chemoLR = cL − cR`, `chemoUD = cU − cD`, `chemoSum = cN`.
3. **Continuous shifting sunlit oasis shafts (energy-matched to `uniform_world`):**
   - In patchy modes (`evolve`, `blind_random`, `replay_shuffled`), 3 slowly drifting sunlit shafts (`ρ = 660u`) carry 72% of total horizontal surface irradiance plus 28% dim diffuse ambient light; exact horizontal normalization matches total light input to `uniform_world`.
   - The **exact same continuous irradiance function** (attenuated by depth & local cell `field.shade`) drives BOTH bounded column-conserved photosynthesis AND bilateral eye-spot sampling (`lightLR, lightUD, lightSum`, with receptor noise before differencing and paid eye upkeep/drag).
4. **Compact 14-weight zero-oracle policy (`w[0..13]`):**
   - Founders start with **zero** external sensory weights (`w[0..11] = 0`, `w[13] = 0`, forward cruise bias `w[12] = 4`).
   - `yawCmd = w[0]*chemoLR + w[1]*lightLR + w[2]*chemoSum + w[3]*bias`
   - `pitchCmd = w[4]*chemoUD + w[5]*lightUD + w[6]*energy + w[7]*bias`
   - `throttle = w[8]*chemoSum + w[9]*lightSum + w[10]*energy + w[11]*gut + w[12]*bias + w[13]*|chemoLR|`
   - Feeding remains strict mouth-contact collision (never guided by sensors).

## 2. Calibration Gate & Pre-Registered Held-Out Experiment

- **Calibration gate (separate seed `1099` before confirmation):**
  1. `blind_random` survives cleanly (`>= 60` living at Day 15) — zero extinction confound.
  2. A zero-oracle hand-coded gradient-follower using the **exact same noisy receptors** beats `blind_random` by `>= 1.25×` on total population/meals — proving real physical headroom.
- **Held-out confirmation (`8` unseen seeds `1101..1108`, `28,800` ticks = 30 tank days × `4` modes = 32 runs):**
  - `evolve`: Patchy sunlit oases + full continuous sub-cell sensing.
  - `blind_random`: Patchy sunlit oases; external chemo & light channels zeroed, retaining **identical** organ upkeep, drag, and internal sensing.
  - `replay_shuffled`: Patchy sunlit oases; each body receives an intact multichannel sensor stream from a fixed-stride donor body (`(i + 13) % n`), preserving bilateral covariance, marginals, and autocorrelation while breaking spatial coupling.
  - `uniform_world`: Uniform diffuse surface light (matched total energy) + full continuous sub-cell sensing.
- **Primary endpoints (all runs included, paired bootstrap 95% CIs):**
  1. **Signed chemotactic approach `A_chemo`** (frozen Day-30 genomes in isolated single-carcass 8-heading trials, real minus `q=0` sham) AND **crossed-wire `L↔R` reversal** (`A_chemo_crossed < 0`).
  2. **Signed phototactic approach `A_light`** (single drifting-shaft 8-heading trials, real minus uniform sham) AND crossed-wire reversal.
  3. **In-situ ecological advantage:** `evolve` vs `blind_random` and `replay_shuffled` on total meals/biomass, population, and evolved whisker/eye investment, plus patchy vs `uniform_world` contrast.
