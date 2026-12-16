# Round 34 (`reggraph`) — Observation & Research Question

## 1. Ecological Motivation (Arc C, Step 4 — Pillar 2: Expressive Regulatory Networks & Environmental Plasticity)
In Round 18 (`devnet`), a variable-length developmental grammar (`1..8` modules) underwent `8/8` adaptive genome streamlining (`1.57` modules vs `2.00` fixed and `2.87` neutral duplication) because a spatially uniform pelagic tank rewarded minimal upkeep over multi-module specialization. Yet real organisms maintain compact **cis-regulatory gene networks (GRNs)** that conditionally switch tissue expression or behavior across *heterogeneous* local micro-environments (e.g., sunlit upper layer vs dark nutrient-rich benthic floor, or day vs night, or low-energy starvation vs nutrient-rich bloom).

## 2. Core Research Question
When organisms inhabit a spatially & temporally structured tank (strong vertical light–nutrient gradient + day/night cycle + periodic local patch shifts) and possess a **variable-length cis-regulatory network (`1..6` regulatory edges mapping local physical cues `[light, nutrient, energy, bedContact]` to conditional physiological modulation)** with explicit per-edge transcriptional upkeep and zero oracle inputs:
1. Does environmental heterogeneity select for **functional regulatory edges** (non-zero cue-coupled expression plasticity that improves fitness) above `constitutive_only` (zero edges, matched base tissue genome), `cue_scrambled` (identical edges & upkeep, driven by temporally/spatially scrambled non-informative cues), and `neutral_edges` (edges mutate & pay zero upkeep, never expressed)?
2. Or does regulatory upkeep still favor constitutive streamlining even in a structured light-vs-nutrient-vs-day/night environment?

## 3. Hard Physical & Experimental Requirements
- **Zero-oracle local cues only:** Each regulatory node reads strictly local physical quantities already sensed at the body's position (`localIrradiance`, `localNutrient`, `internalEnergyFrac`, `bedContact`).
- **Exact matter conservation (`0` errors) & strict gut-capacity enforcement** after every shrinkage, bite, catabolism, and division.
- **Explicit continuous transcriptional upkeep** per active regulatory edge (paid every tick; unpaid edges go inactive) plus **bounded expression modulation** so regulation reallocates existing physiological effort (e.g., metabolic/throttling/trophic activity or plastic tissue allocation within exact conserved mass) without creating free energy or free tissue!
- **Pre-registered 4 arms (`32` unseen runs, seeds `3401..3408`, 30 days = `28,800` ticks):**
  1. `evolve` (variable-length `1..6` regulatory edges active, continuous upkeep)
  2. `cue_scrambled` (identical edges & upkeep, cues drawn from an uncorrelated lagged/shuffled body's state — isolates true cue-information value from mean bias or edge upkeep!)
  3. `constitutive_only` (0 edges fixed, identical base physiology & tissue evolution)
  4. `neutral_edges` (edges mutate freely with identical mutation kernel and zero upkeep, unexpressed — neutral graph-size drift control)
