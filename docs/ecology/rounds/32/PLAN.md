# Round 32 (`armsrace`) — Pre-Registered Plan

## 1. Mechanism (`apps/lab/src/armsrace/model.ts`)
Built on Round 28 (`giant`) solitary multi-scale predation (`MIN_MASS = 1`, `MAX_MASS = 32`, `divMass ∈ 4..16` even for fast generational turnover):
1. **Chemistry loci:** `toxinKey ∈ 0..255`, `detoxKey ∈ 0..255`, `toxinLoad ∈ 0..7`, `detoxLoad ∈ 0..7`, plus physically isolated `shadowToxinKey ∈ 0..255`, `shadowDetoxKey ∈ 0..255`.
   - Founders get deterministic 8-bit keys via `key(seed, 3201, id)` with `shadowToxinKey = toxinKey`, `shadowDetoxKey = detoxKey`, and `toxinLoad = detoxLoad = 2` identically across all 4 arms.
   - Functional mutations draw from `r4` (`p = 1/8` single bit flip per key, `p = 1/8` `±1` per load; `p = 1/2` key flip in `fast_mut`). Shadow mutations draw EXCLUSIVELY from a completely separate hash `rShadow = key(seed ^ 0x51a077, t, b.id * 4099 + births)` so shadow perturbations can NEVER alter any physical RNG draw or state!
2. **Pre-contact upkeep resolution (first step of every tick, before mouth feeding):**
   - For every living body, `cost = C_VENOM * (toxinLoad + detoxLoad)` (`C_VENOM = 0.004`).
   - If `b.energy >= cost`: `b.energy -= cost; b.activeToxin = b.genome.toxinLoad; b.activeDetox = b.genome.detoxLoad;`.
   - Otherwise: nothing charged, `b.activeToxin = 0; b.activeDetox = 0;` (unpaid loads strictly inactive for that tick, including prey defense!).
3. **Closed chemical reject/accept gate on living bites & engulfments:**
   - Compute `h = popcount8(prey.genome.toxinKey ^ pred.genome.detoxKey)` (`0..8`), `dose = max(0, 8 * prey.activeToxin - pred.activeDetox * (8 - h))` (`0..56`).
   - In `venom_off`: skip rejection, damage, and attenuation (upkeep & mutation stay 100% identical).
   - In `evolve`, `keys_frozen`, `fast_mut`:
     - Roll `u = key(seed, t, pred.id * 193 + prey.id * 7) & 63`.
     - If `u < dose`: **REJECT!** Zero matter moves; prey survives intact; `loss = min(pred.energy, dose >> 2)`; `pred.energy -= loss`; `venomDissipated += loss`; `pred.cooldown += 4`; `venomRejects++`.
     - Else: **ACCEPT!** Exact conserved structural transfer (engulf or 1-unit nip), with item energy `floor((17 * (64 - dose)) / 64)` and `refractory += (dose >> 3)`.
4. **Standardized 5×5 cross-epoch time-shift assay (days 6, 12, 18, 24, 30):**
   - Snapshot predator cohorts (bodies with living bites in epoch, weighted by bites; fallback to high-jaw bodies if sparse) and prey cohorts (all living bodies).
   - Compute both **load-preserving** and **common-load (`aT = aD = 4`)** 5×5 matrices of mean accept probability `1 - dose/64` and expected net predator encounter energy (`accept * itemE - reject * (dose >> 2)`) for functional keys (`M`) and shadow keys (`M_shadow`), yielding `S_shift` (future minus past predators against fixed prey epoch `tv`), `S_diag` (diagonal minus off-diagonal), and epoch-to-epoch bit-frequency L1 turnover.

## 2. Controls & Held-Out Protocol
- **4 arms:** `evolve`, `keys_frozen` (functional key mutations drawn but not applied; loads evolve & pay normally), `venom_off` (zero chemical effects, identical upkeep/mutation), `fast_mut` (4× key bit-flip rate `p = 1/2` to test mutation-supply limitation).
- **Unseen confirmation seeds:** `3201..3208` (8 seeds × 4 arms = 32 runs), `28,800` ticks (30 days).

## 3. Pre-Registered Endpoints
- **P1 (Red Queen time-shift excess):** `S_shift - S_shift_shadow` and `S_diag - S_diag_shadow` (both load-preserving and common-load) in `evolve` vs `keys_frozen` and `venom_off`.
- **P2 (Allele turnover & load evolution):** Functional vs shadow 8-bit frequency turnover (`ΔL1_func - ΔL1_shadow`), mean `toxinLoad`, and mean `detoxLoad` across arms.
- **P3 (Demographic preconditions & safety):** Report median lineage generation depth, predation death share, `0` matter / gut-cap errors, and bit-for-bit shadow isolation.
