# Round 34 (`reggraph`) — 2-Seat Independent Council Synthesis

## Seat 1: Evo-Devo & Gene Regulatory Networks (`claude-opus-5-5`, High Effort)
- **Zero-Sum Effort Budget `(P, M, G)` (`0..4` each, `P + M + G === 8`):**
  - `P` (photosynthesis): exposed photo area `photoAreaTop * (P / 4)`; unabsorbed light passes cleanly down the column.
  - `M` (mouth): mouth attempts feeding when `(key & 3) < M`.
  - `G` (growth): tissue build proceeds when `(key & 3) < G`.
  - Never creates free mass, tissue, energy, or gut capacity! Inherited constitutive base shares `b = (bP, bM, bG)` (sum `8`, founder `(3, 3, 2)`) evolve identically across ALL 4 arms so `evolve` cannot win merely by shifting fixed allocation!
- **Variable-Length Cis-Regulatory Edges (`0..6` edges; floor `0` so streamlining can reach zero!):**
  - Each edge `{ cue ∈ 0..3, thresh θ ∈ 1..7, pair ∈ {PM, PG, MG}, weight w ∈ {-2,-1,+1,+2} }`.
  - Four strictly local physical cues scaled `0..7`: `⌊8·lightSum⌋`, `min(7, nutrient[cell])`, `⌊8·eNorm⌋`, `bedContact ∈ {0, 7}`.
  - Sequential zero-sum execution: each paid edge whose cue `>= θ` transfers `|w|` units between its share pair while clamping each share to `0..4`.
  - Continuous upkeep `0.005` per edge per tick; edge `j` is paid only if `energy >= 8 + 0.005 * (j + 1)` (unpaid edges do nothing and cost nothing!).
  - Mutation: add edge (`p=1/10`), delete edge (`p=1/10`), mutate one random edge (`p=1/2`). Founder starts with `2` seeded edges (`|w| = 1`).
- **Frozen Competition Assay ("Does Plasticity Pay?"):** Day-30 `evolve` genomes compete 50/50 for 5 days against edge-free constitutive copies whose base shares equal each original's rounded time-average `(P̄, M̄, Ḡ)`!

## Seat 2: Physics, Skepticism & Experimental Controls (`gpt-6.1-sol`, High Effort)
- **Zero-Tolerance Conservation & Payment Order:** Exact integer matter residual `0` every tick; immediate post-shrink gut-capacity expulsion; charge edge upkeep BEFORE evaluating any edge so unpaid edges contribute strictly `0`; exercise zero-energy, partial-affordability, opposing-edge, and max-graph-size boundaries in unit tests.
- **Distribution-Matched Cue Scrambling (`cue_scrambled`):** Must preserve the empirical joint cue distribution (whole-vector donor sampling across lagged history `λ ∈ [1, 959]` breaking day/night phase alignment so daylight does not leak!), while keeping upkeep gated on the recipient's own energy.
- **Bit-for-Bit Isolated `neutral_edges`:** Dedicated separate mutation RNG stream; zero effect on physics, upkeep, or base-genome mutations; unit-tested bit-for-bit identical when neutral edges are perturbed!
- **Causal Attribution:** Edge count `L` alone proves nothing; require active paid edges `A`, firing dynamic range `F` (5–95% duty), fixed-probe plasticity `Π = max(Δexpr_light, Δexpr_bed)`, and frozen mean-share-clamped competition assay!

## Chair's Reconciliation
Adopt Opus 5.5's exact zero-sum `(P, M, G)` effort budget (`sum === 8`) + `0..6` cis-regulatory edges + 960-tick whole-vector lagged donor `cue_scrambled` + 5-day frozen mean-clamped competition assay, and enforce ALL of Sol 6.1's hard gates: dedicated neutral-edge RNG stream with bit-for-bit isolation unit test, pre-evaluation sequential edge payment, zero-energy / partial-affordability unit tests, and full reporting across `seeds 3401..3408`.
