# Round 35 (`brain`) — Observation & Research Question

## 1. Ecological Motivation (Arc C, Step 5 — Pillar 2: Modular Sensory-Motor Microcircuits & Within-Lifetime Learning)
In Round 6 (`sense`), Round 11 (`plume`), and Round 34 (`reggraph`), bodies used either a flat reactive sensor-to-steering linear map or a small cis-regulatory expression graph. Neither could retain **within-lifetime memory** (short-term recurrent trace or associative reward-modulated Hebbian weight change linking novel local cues to positive energy intake or negative chemical/predator damage).

## 2. Core Research Question
When organisms equipped with strictly local zero-oracle receptors (bilateral plume/light sensors + local contact/energy-change reinforcement signal `r_t`) evolve a compact **modular sensory-motor microcircuit with optional local recurrent state and three-factor Hebbian plasticity** (`Δw_ij = η_j · r_t · pre_i · post_j`, bounded and decaying, with explicit metabolic upkeep per plastic synapse & recurrent unit):
1. Does within-lifetime associative plasticity (`evolve`) outperform non-plastic evolved microcircuits (`plasticity_off`, identical circuit topology & upkeep with `η = 0`), `reward_scrambled` (identical plasticity & upkeep driven by sign-permuted/uncorrelated reinforcement `r`), and `reactive_linear` (zero hidden/recurrent state, reactive weights only) in a world where chemical cue–payoff associations periodically invert across drifting patches?
2. Can organisms pass a frozen **within-lifetime reversal-learning assay** (measuring whether experienced individuals shift steering toward the newly rewarding cue faster than naive clones)?

## 3. Hard Physical & Experimental Requirements
- **Zero-oracle locality:** Inputs are exclusively body-frame bilateral receptor samples, local irradiance, and internal energy delta `ΔE` (computed from the organism's own energy ledger — never peeking at hidden patch labels!).
- **Exact matter conservation (`0` errors) & strict gut-capacity enforcement** after every shrinkage, bite, catabolism, and division.
- **Explicit neural upkeep:** Paid every tick for hidden/recurrent units and active plasticity rates `|η|`; unpaid plastic/recurrent modules go inactive for that tick.
- **Pre-registered 4 arms (`32` unseen runs, seeds `3501..3508`, 30 days = `28,800` ticks):**
  1. `evolve` (recurrent microcircuit + evolvable local three-factor Hebbian plasticity `η`, continuous upkeep)
  2. `plasticity_off` (identical circuit & matched upkeep, `η = 0` fixed — isolates within-lifetime learning from evolved reactive/recurrent wiring)
  3. `reward_scrambled` (identical circuit, evolvable `η` & upkeep, reinforcement signal drawn from a zero-mean shuffled/lagged reward buffer — isolates true associative learning from random weight exploration/drift!)
  4. `reactive_linear` (pure linear reactive map, no hidden/recurrent units or plasticity — baseline reactive complexity control)
