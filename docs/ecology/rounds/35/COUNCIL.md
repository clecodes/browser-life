# Round 35 (`brain`) — 2-Seat Independent Council Synthesis

## Seat 1: Neuroethology & Behavioral Evolution (`claude-opus-5-5`, High Effort)
- **Flavour-Switching World:** Feed motes carry flavour `A` or `B`, each emitting on its own local plume channel (`q = 1.0`, zero oracle labels). Payoff follows `nutritious = flavour XOR epochParity XOR patchParity` (`2048u` patches; jittered epoch lengths `1800..3000` ticks). Eating a nutritious mote digests normally; eating an aversive mote dissipates `8` energy (`toxinDamage`) and its matter becomes conserved waste.
- **2-Unit Recurrent + Eligibility-Trace Plastic Circuit:**
  - **7 local inputs:** `[cALR, cBLR, cASum, cBSum, lightLR, lightSum, 1.0]`.
  - **2 hidden recurrent units:** `h_j = tanh((Σ (W_ij + F_ij/256) * x_i + (ρ_j / 8) * h_j(t-1)) / 8)`.
  - **Fast weights & eligibility traces:** `F_ij` (clamped `±8.0`, decays by `F *= 127/128`), eligibility trace `e_ij ← 0.875 * e_ij + x_i * h_j`, three-factor update `ΔF_ij = (η_j / 15) * r_t * e_ij * 0.08`.
  - **Zero-oracle reinforcement `r_t`:** Strictly from organism's own energy ledger (`g_t = digestionGain - toxinDamage`, `r_t = clip(g_t - ḡ_t, ±16)`, moving baseline `ḡ ← ḡ + (g - ḡ)/64`).
  - **Continuous neural upkeep (pre-perception):** Paid every tick (`0.006 * 2 + 0.002 * (# ρ!=0) + 0.004 * (η_1+η_2)/15`); unpaid module skips the tick (`h = 0`, zero learning).
- **Frozen Within-Lifetime Reversal Assay:** At tick `19,200`, clone up to 16 adults (experienced with `F, e, h` vs naive with `F = e = h = 0` + lesion `η = 0` at flip + no-flip drift control) into a deterministic counterbalanced dish (`A` nutritious ticks `0..600`, flipped to `B` ticks `600..1800`), measuring approach index `AI` and reversal latency `L`.

## Seat 2: Physics, Skepticism & Learning-Assay Controls (`gpt-6.1-sol`, High Effort)
- **Strict Execution Order & Physics:** Exact integer matter residual `0` every tick; strict post-shrink gut-capacity enforcement; debit neural/plastic upkeep **before perception or steering** so unpaid modules cannot update weights, recurrence, or motor outputs.
- **Matched Treatment Fairness:**
  - `plasticity_off`: retains full `η` genome & identical upkeep charge while setting effective `η = 0`.
  - `reward_scrambled`: retains evolvable `η` & identical upkeep, driving updates with a lagged, sign-flipped ring buffer (`L ∈ 256..1024`, `s ∈ ±1`) preserving empirical reward distribution & temporal structure while destroying cue–payoff contingency; log realized `|ΔF|` magnitude to verify matched weight-drift scale!
  - `reactive_linear`: zero hidden/recurrent/plastic units and zero neural upkeep (explicitly report its cost advantage!).
- **Falsification Gates for Reversal Assay:** Compare experienced vs naive clones of the **same genotype** under counterbalanced cues, independently resetting `F` vs `h` (to separate synaptic learning from recurrence alone), plus no-flip drift control; analyze independent seeds (`n = 8`) as replicates!

## Chair's Reconciliation
Adopt Opus 5.5's exact two-flavour (`A`/`B`) switching world + 2-hidden-unit recurrent eligibility-trace microcircuit + `g_t - ḡ_t` energy-ledger reward, and enforce ALL of Sol 6.1's gates: pre-perception upkeep payment & unpaid module shutoff, matched upkeep in `plasticity_off`, ring-buffered lagged sign-flipped reward in `reward_scrambled` (with logged `|F|` drift diagnostic), explicit counterbalanced frozen reversal assay comparing experienced vs naive (`F=0, h=0`) vs `F-only reset` (`F=0`, keeping `h`) vs no-flip control across `seeds 3501..3508`.
