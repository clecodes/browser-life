# Round 34 (`reggraph`) — Pre-Registered Plan

## 1. Mechanism (`apps/lab/src/reggraph/model.ts`)
Built on Round 11 (`plume`) zero-oracle local sensory ecology with day/night irradiance, drifting light shafts, and strong vertical light-vs-benthic-nutrient stratification, adding an evolvable **zero-sum effort budget `(P, M, G)`** and a **variable-length cis-regulatory network (`0..6` edges)**:
1. **Conserved Zero-Sum Effort Budget `(P, M, G)` (`P, M, G ∈ 0..4`, `P + M + G === 8`):**
   - Every genome carries constitutive base shares `base = [bP, bM, bG]` (`sum === 8`, founder `[3, 3, 2]`) that mutate (`±1` zero-sum transfer, `p = 1/4`) identically in ALL 4 arms!
   - Effective expressed shares `[sP, sM, sG]` modulate only existing capacity (zero free mass, zero free energy, zero gut-cap changes!):
     - `P` (photosynthesis): exposed photosynthetic area `photoAreaTop * (sP / 4)`; unabsorbed light transmits down the column.
     - `M` (mouth foraging): mouth contact feeding executes when `(key(seed, t, b.id * 41) & 3) < sM`.
     - `G` (somatic growth): autotrophic & digestive tissue builds proceed when `(key(seed, t, b.id * 59) & 3) < sG` (otherwise nutrient stays dissolved / energy stays stored).
2. **Variable-Length Cis-Regulatory Edges (`0..6` edges, founder `2` seeded edges):**
   - Edge `{ cue: 0|1|2|3, thresh: 1..7, pair: 0|1|2, weight: -2|-1|1|2 }` (`pair 0=PM, 1=PG, 2=MG`).
   - Four strictly local cues scaled `0..7`: `c0 = min(7, floor(8 * lightSum))`, `c1 = min(7, nutrient[cell])`, `c2 = min(7, floor(8 * eNorm))`, `c3 = (y <= FLOOR_Y + 8 ? 7 : 0)`.
   - **Pre-evaluation sequential upkeep payment (`C_EDGE = 0.005` per edge):** Edge `j` is paid iff `energy >= 8 + C_EDGE` (debited immediately, `paidEdges++`); unpaid edges contribute strictly `0` and cost `0`!
   - Active edge execution: if `cues[edge.cue] >= edge.thresh`, transfer `|w|` units (signed by `w`) between `pair` endpoints while preserving `0 <= s_k <= 4` and `sP + sM + sG === 8`.
   - Mutation at birth (uses a dedicated domain-separated RNG stream `rReg` so `neutral_edges` is bit-for-bit physically isolated!): add edge (`p=1/10`, up to `6`), delete edge (`p=1/10`, down to `0`), perturb one random edge (`p=1/2`).
3. **Cue Scrambling (`cue_scrambled`):**
   - Records a 960-tick circular ring buffer of whole 4-cue vectors per tick (`cueHist`). Every 48 ticks each body draws a random lag `λ ∈ 1..959` and reads the whole cue vector from `cueHist[(t - λ) mod 960]` (preserving the exact empirical joint distribution across all 4 cues while breaking day/night & spatial-depth phase alignment!), while edge upkeep remains gated strictly on the recipient's own energy!
4. **Frozen Competition Assay (`assayPlasticityPays()`):**
   - Takes Day-30 `evolve` survivors (with `>= 1` edge), clones 32 edged bodies vs 32 edge-free constitutive clones whose base shares are fixed to each original's rounded time-average `(P̄, M̄, Ḡ)`, and competes them 50/50 for 5 days (`4,800` ticks, no mutation, matched slot-swapped paired RNG!) to test whether cue-coupled plasticity beats its own constitutive average!

## 2. Controls & Held-Out Protocol
- **4 arms (`seeds 3401..3408`, 8 seeds × 4 arms = 32 runs, 30 days = `28,800` ticks):**
  1. `evolve` (0..6 edges active on own local cues, continuous upkeep)
  2. `cue_scrambled` (0..6 edges active on 960-tick lagged whole-vector donor cues, identical upkeep)
  3. `constitutive_only` (0 edges fixed, identical base `[bP, bM, bG]` evolution)
  4. `neutral_edges` (0..6 edges mutate on dedicated RNG stream, zero upkeep, never expressed — bit-for-bit identical physics to `constitutive_only`!)

## 3. Pre-Registered Endpoints
- **P1 (Functional regulation & plasticity):** Paid active edges `A`, firing dynamic-range edges `F` (5%–95% firing rate over last 960 ticks), fixed-probe plasticity `Π = max(Δexpr_light, Δexpr_bed)`, and bright-light photosynthesis shift `ΔP_light` in `evolve` vs `cue_scrambled`.
- **P2 (Streamlining vs drift & fitness):** Mean genome edge count `L` in `evolve` vs `neutral_edges`, `finalPop`, and frozen 5-day mean-clamped competition share (`edgedWinShare` vs `0.50`).
- **P3 (Integrity):** `0` matter errors, `0` gut-capacity violations, exact bit-for-bit `neutral_edges === constitutive_only` physical isolation test, and zero-energy / partial-affordability upkeep tests across all 32 runs.
