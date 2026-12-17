# Round 36 (`nicheweb`) — 2-Seat Independent Council Synthesis

## Seat 1: Ecosystem Ecology & Open-Endedness Metrics (`claude-opus-5-5`, High Effort)
- **Unified Conserved Physics (Zero Residual):**
  - Combines conserved 4-species `C0..C3` stoichiometry (`G = [0, 2, 4, 7]`, `TISSUE_BUILD_COST = 16`, `CATABOLISM_RETURN = 7`, R31) + multi-scale `1..128` gape whole-engulfment vs nipping (R28) + 8-bit lock-and-key venom/detox with pre-contact paid upkeep & rejection (R32) + bit-for-bit isolated realized-pedigree shadow genome (mutated on dedicated `rShadow` stream, never read by physics).
- **E2-Web (Discrete Ecological Interaction-Graph Motifs):**
  - **112 Guilds:** `(sizeBin ∈ 0..3, chemRole ∈ 0..6, keyClass = toxinKey >> 6 ∈ 0..3)` — frozen before unseen runs, encoding zero arm/time/lineage labels.
  - **Motif:** `(actorGuild, targetGuild, edgeType ∈ {engulf, nip, chemReject, crossFeed})`.
  - Per 960-tick window, count real motifs `c_m(w)` and shadow-relabeled motifs `c'_m(w)` on the exact same realized events.
  - Report novel motif count `N` (first window after Day 8 with `c >= 8` persisting in `>= 3` of next 5 windows), Bedau–Packard activity `A`, persistent richness `R` (Days 20–30), Newman modularity `Q` vs degree-preserving null `Q_null`, and `stasis` post-freeze novelty.
- **E1-Direct (Direct Head-to-Head Cross-Arm Tournaments):**
  - At Day 30 (`28,800` ticks) of seed `s`, snapshot `E` (`evolve`) and `S` (`stasis`, identical burn-in through Day 8 = `7,680` ticks).
  - Sample 32 bodies per arm ranked by `hash(s, id)` trimmed to matched initial matter; compete in **three arenas** (`Neutral`, `Env-E`, `Env-S`) with checkerboard slot sets `P0`/`P1`, slot-assigned body IDs, mutation off, `4,800` ticks, running both `(E->P0, S->P1)` and `(S->P0, E->P1)` under identical paired RNG seeds!

## Seat 2: Physics, Skepticism & Tournament Fairness (`gpt-6.1-sol`, High Effort)
- **Hard Physics & Shadow Isolation Gates:** Exact `0` integer matter residual across `C0..C3`, sediment, sites, snow, bodies, guts; immediate post-shrink gut expulsion; unit test perturbing EVERY shadow field over `>= 4,800` ticks verifying bit-for-bit physical state equality.
- **E1-Direct Symmetry & Arena Reporting:** Identical-cohort self-play (`E` vs `E`) MUST yield **exact `50.0%` (`0.5`)** with zero discrepancy across slot swap! Report `Neutral`, `Env-E`, and `Env-S` separately — general dominance requires winning on BOTH home snapshots and the neutral snapshot, never pooled home-court bias!
- **E2-Web Anti-Circularity & Rarefaction:** Never hard-code `stasis` novelty to `0` — run the exact same detector and report honestly if ecological sorting produces post-freeze interaction motifs! Control for interaction event volume via **matched-count rarefaction (`R_rare`)** alongside raw richness and degree-preserving modularity null `Q_null`.

## Chair's Reconciliation
Adopt the complete unified R31+R28+R32+shadow physics, the exact 3-arena (`Neutral`, `Env-E`, `Env-S`) slot-swapped paired-RNG `E1-Direct` tournament harness with verified `50.0%` self-play symmetry, and the frozen 112-guild `E2-Web` interaction-graph detector with real-vs-shadow novelty, matched-event rarefied richness `R_rare`, and degree-preserving modularity null `Q_null`.
