# Round 33 (`signaling`) — Pre-Registered Plan

## 1. Mechanism (`apps/lab/src/signaling/model.ts`)
Built directly on Round 32 (`armsrace`) multi-scale `1..128` gape + 8-bit lock-and-key venom/detox kernel (keeping exact integer matter conservation, strict post-shrink gut-capacity expulsion, and isolated realized-pedigree shadow keys), adding zero-oracle local chemical/optical signaling:
1. **Signal Genome (`sigAmp`, `sigHue`, `rHue`, plus 4 policy weights `w14..w17`):**
   - `sigAmp ∈ 0..5` (founder uniform `0..2`), `sigHue ∈ 0..7` (wraps mod 8, founder uniform `0..7`), `rHue ∈ 0..7` (wraps mod 8, founder uniform `0..7`).
   - Policy expands from 14 to 18 integer weights (`w14`: `sigLR` yaw, `w15`: `sigSum` throttle, `w16`: `sigMouth` bite-gate weight, `w17`: bite-gate bias; founders `w14 = 0, w15 = 0, w16 = 0, w17 = +5`).
2. **Pre-Field, Pre-Contact Upkeep Payment (Explicit Priority):**
   - In `resolveChemicalAndSignalUpkeep()` (runs BEFORE signal-field rebuild, sensing, steering, and mouth contact):
     - Priority 1 (toxin): `costT = 0.004 * toxinLoad`; if `energy >= costT`, debit & set `activeToxin = toxinLoad`, else `activeToxin = 0`.
     - Priority 2 (detox): `costD = 0.004 * detoxLoad`; if `energy >= costD`, debit & set `activeDetox = detoxLoad`, else `activeDetox = 0`.
     - Priority 3 (signal): `costS = 0.003 * sigAmp`; if `energy >= costS`, debit (recorded in `sigDissipated`) & set `paidSig = sigAmp`, else `paidSig = 0`.
   - **Mode emission rules (identical upkeep across ALL 4 arms!):**
     - `evolve` & `predator_blind`: `activeSig = paidSig`.
     - `signal_off`: `activeSig = 0` (attempted upkeep still charged identically!).
     - `deception_blocked`: `activeSig = Math.min(paidSig, activeToxin)` (honest-only lock; attempted upkeep still charged on `sigAmp`!).
3. **Zero-Oracle Local Signal Kernel (`R_SIG = 384u`):**
   - Frozen-step emitter hash rebuilt once per tick from living bodies with `activeSig > 0` (`q = 0.12 * activeSig, hue = sigHue`) AND carcass/feed snow motes (`q = 0.30, hue = 0`).
   - Biweight kernel `K(d) = (1 - d^2 / 384^2)^2` for `d < 384u`, `0` outside; self excluded by body ID; circular hue tuning `tune(Δh) = (Δh === 0 ? 1 : Δh === 1 ? 0.5 : 0)` where `Δh = min(|h - rHue|, 8 - |h - rHue|)`.
   - Sampled at left/right whisker tips (`sigLR`, `sigSum`) and mouth (`sigMouth`) with seeded Gaussian-like sensor noise.
   - In `predator_blind`, bodies with functional biting capability (`jawForce >= 7`) receive `sigLR = 0, sigSum = 0, sigMouth = 0`.
   - Pre-contact mouth bite gate: before attacking a living prey, check `w16 * sigMouth + 0.22 * w17 >= 0`. If `< 0`, the predator abstains (`biteGateAbstentions++`) without reading prey `toxinLoad` or `toxinKey`.
4. **Frozen-Policy Matched-State Cue-Swap Assay (`assaySignalCueSwap()`):**
   - Takes evolved Day-30 predators (`jawForce >= 7`), freezes their policies, and tests identical prey encounters under `sigMouth = 0` vs `sigMouth = 0.6` (with and without receiver ablation) to measure causal receiver-mediated bite suppression `ΔbiteRate = P(bite | sig=0.6) - P(bite | sig=0)`.

## 2. Controls & Held-Out Protocol
- **4 arms (`seeds 3301..3308`, 8 seeds × 4 arms = 32 runs, 30 days = `28,800` ticks):**
  1. `evolve`
  2. `signal_off` (emission suppressed, matched attempted upkeep)
  3. `deception_blocked` (`activeSig = min(paidSig, activeToxin)`, matched attempted upkeep)
  4. `predator_blind` (identical emission/upkeep, zeroed receiver signal channels for `jawForce >= 7`)

## 3. Pre-Registered Endpoints
- **P1 (Honest aposematism):** Spearman `ρ(sigAmp, toxinLoad)` in `evolve` vs `signal_off` and `predator_blind`, plus frozen-policy cue-swap bite suppression `ΔbiteRate` (`evolve` vs `signal_off` & `predator_blind`).
- **P2 (Batesian mimicry & Müllerian convergence):** Defended (`toxinLoad >= 4`) hue entropy `H(sigHue)` (`evolve` vs `signal_off`), Batesian mimic count & per-contact bite avoidance (`evolve` vs `deception_blocked` & `predator_blind`), and lure predator count (`jawForce >= 7, sigAmp >= 2, sigHue ∈ {7,0,1}`).
- **P3 (Integrity):** `0` matter errors, `0` gut-capacity violations, verified zero-oracle hidden-toxin invariance, and exact unpaid-upkeep deactivation across all 32 runs.
