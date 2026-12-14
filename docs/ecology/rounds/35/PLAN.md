# Round 35 (`brain`) — Pre-Registered Plan

## 1. Mechanism (`apps/lab/src/brain/model.ts`)
Built on Round 11 (`plume`) conserved local sensory ecology with two conserved feed-mote flavours (`A`, `B`) emitting on separate local chemical plume channels (`q = 1.0`, `R_CHEM = 512u`, zero oracle labels):
1. **Jittered Patch-Epoch Payoff Switching:**
   - Spatial patches are `2048u` cells (`patchParity = ((x >> 11) ^ (z >> 11)) & 1`).
   - Epoch parity flips on seeded jittered intervals (`1800..3000` ticks).
   - Hidden physical digestion payoff: `nutritious = (flavour === "A" ? 0 : 1) ^ epochParity ^ patchParity === 0`.
   - Eating a nutritious mote digests normally (`gain > 0`); eating an aversive mote dissipates `min(energy, 8)` energy as chemical damage and releases its conserved matter as waste.
2. **Modular Recurrent + Eligibility-Trace Microcircuit:**
   - **7 strictly local inputs:** `x = [cALR, cBLR, cASum, cBSum, lightLR, lightSum, 1.0]`.
   - **Genome:** `W` (`7×2`, int `-15..15`), `V` (`2×2`, int `-15..15`), recurrent `ρ` (`2`, int `-8..8`), learning rate `η` (`2`, int `0..15`), plus direct reactive weights `wDirect` (`14`, int `-15..15`, shared identically with `reactive_linear`).
   - **Pre-perception neural upkeep (`resolveNeuralUpkeep()`):**
     - For `evolve`, `plasticity_off`, `reward_scrambled`: `cost = 0.012 + 0.002 * ((ρ0!=0?1:0)+(ρ1!=0?1:0)) + 0.004 * (η0+η1)/15`.
     - If `energy >= cost`, debit `cost` and set `neuralActive = true`; else `neuralActive = false`, `h[0]=h[1]=0`, no recurrence/learning/hidden motor contribution that tick!
     - For `reactive_linear`: `neuralActive = false`, `cost = 0` (cost advantage explicitly reported!).
   - **Forward pass (when `neuralActive`):**
     - `h_j = tanh((Σ_i (W_ij + F_ij) * x_i + (ρ_j / 8) * hPrev_j) / 8)`, clamped `F_ij ∈ [-8, +8]`.
     - `turn = tanh(directTurn + (V[0][0]*h0 + V[1][0]*h1) / 10)`
     - `throttle = clip(0.56 + 0.44 * tanh(directThrot + (V[0][1]*h0 + V[1][1]*h1) / 10), 0.12, 1.0)`.
   - **Three-factor eligibility-trace plasticity (strictly from organism's own energy ledger):**
     - `g_t = digestionGainThisTick - aversiveDamageThisTick`
     - `r_t = clip(g_t - ḡ_t, -16, 16)`, `ḡ ← ḡ + (g_t - ḡ_t) / 64`.
     - Ring buffer (`1024` ticks) stores `r_t` per body; `reward_scrambled` reads `r_{t - L} * s` (`L ∈ 256..1024`, `s ∈ {-1, +1}` redrawn every 64 ticks).
     - `e_ij ← 0.875 * e_ij + x_i * h_j`, `F_ij ← clip(F_ij * (127/128) + (effEta_j / 15) * rEff * e_ij * 0.08, -8, 8)`.
3. **Frozen Counterbalanced Within-Lifetime Reversal Assay (`assayReversalLearning()`):**
   - Evaluates up to 16 evolved adults at tick `19,200` (age `>= 600`, meals `>= 8`) in deterministic counterbalanced dishes (`A` vs `B` sources `900u` apart, mirrored 50/50, no reproduction/mutation, `energy = 200`):
     - Phase 1 (`0..600`): `A` nutritious; Phase 2 (`600..1800`): `B` nutritious (reversed!).
     - Compares **experienced** (keeping `F, e, h`), **naive** (`F = e = h = 0`), **synapse-reset** (`F = e = 0`, keeping `h` — separates Hebbian weights from recurrence!), **lesion** (`η = 0` at flip), and **no-flip drift control** (`A` stays nutritious).
     - Measures post-flip Approach Index `AI_post` (`mean(cos θ_B - cos θ_A)/2` over ticks `1000..1800`) and reversal latency `L` (first 100-tick bin with two consecutive `AI > 0`, capped `1200`).

## 2. Controls & Held-Out Protocol
- **4 arms (`seeds 3501..3508`, 8 seeds × 4 arms = 32 runs, 30 days = `28,800` ticks):**
  1. `evolve`
  2. `plasticity_off` (identical topology & upkeep, `effEta = 0`)
  3. `reward_scrambled` (identical topology, evolvable `η` & upkeep, lagged sign-flipped reward buffer)
  4. `reactive_linear` (zero hidden/recurrent/plastic units, zero neural upkeep)

## 3. Pre-Registered Endpoints
- **P1 (Reversal learning):** Seed-level median reversal latency `L` and post-flip `AI_post` in `evolve` vs `plasticity_off`, `reward_scrambled`, and `reactive_linear`, plus within-`evolve` paired contrasts (experienced vs naive, experienced vs synapse-reset, experienced vs lesion, flip vs no-flip).
- **P2 (Evolved plasticity & foraging):** Evolved `meanEta`, realized `meanAbsF` (verifying matched drift in `reward_scrambled`), nutritious-bite share `nutritiousFrac`, and `finalPop`.
- **P3 (Integrity):** `0` matter errors, `0` gut-capacity violations, verified unpaid neural shutoff before perception/steering, and zero oracle label access across all 32 runs.
