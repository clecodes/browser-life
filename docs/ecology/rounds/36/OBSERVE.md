# Round 36 (`nicheweb`) — Observation & Research Question

## 1. Ecological Motivation (Arc D, Step 1 — Pillar 3: Interaction-Graph Open-Endedness & Direct Cross-Arm Tournaments)
In Round 20 (`biosphere`), our unified 60-day benchmark passed **E1** (6/6 post-Day-15 mutational advantage over `stasis`) but **failed E2** (live trait-bin novelty `23.3` trailed the realized-pedigree neutral shadow `38.8` because selection filters static morphological bins) and drew an important Sol 6.1 audit qualification on **E1**:
- R20 compared `Day-60 evolve` vs `Day-15 evolve` and `Day-60 stasis` vs `Day-15 stasis` *separately* on each arm's own Day-60 environment, rather than competing **`Day-T evolve` directly head-to-head against `Day-T stasis`** on **identical matched environmental snapshots** with **paired RNG seeds across swapped initial slot placements**!
- Moreover, static morphological trait bins miss **ecological interaction novelty** — *who eats whom, who cross-feeds whom, and what trophic/chemical interaction motifs emerge* — which is the true open-endedness metric of an ecosystem (Bedau/Packard activity + ecological network complexity)!

## 2. Core Research Question
When we evaluate a rich multi-guild zero-oracle biosphere (conserved 4-species chemistry from R31 + Red Queen lock-and-key predation from R32 + multi-scale gape refuge from R28 + exact isolated shadow pedigree) using:
1. **Direct Head-to-Head Cross-Arm Tournaments (`E1-Direct`):** Competing `Day-30 evolve` cohorts directly against `Day-30 stasis` cohorts (from the same seed!) inside **matched neutral & evolved thermal+chemical snapshot arenas**, running **paired slot-swapped trials `(A in slots 0, B in slots 1)` + `(B in slots 0, A in slots 1)` under identical paired RNG seeds** to eliminate every placement and environmental-mismatch confound; and
2. **Ecological Interaction-Graph Novelty (`E2-Web`):** Tracking realized discrete ecological interaction motifs (`(actorRole, targetRole, interactionType ∈ {engulf, nip, chemReject, crossFeed, colonyLink})`) and comparing realized interaction-graph complexity/turnover & trophic-chemical modularity against both `stasis` (frozen post-burn-in evolution) and `null_interactions` (interaction-matrix null with matched marginal degree / shadow traits):
Does an evolving ecology demonstrate BOTH direct head-to-head competitive dominance over `stasis` on matched snapshots AND sustained ecological interaction-graph novelty?

## 3. Hard Physical & Experimental Requirements
- **Zero-oracle physics & exact 0-error integer matter conservation** across all pools (`C0..C3`, sediment, sites, snow, bodies, guts) + strict gut-capacity enforcement.
- **Bit-for-bit isolated shadow pedigree** (unit-tested with full-schema perturbation across `>= 4,800` ticks).
- **Exact slot-swapped paired-RNG head-to-head tournament harness** (verified symmetric: identical cohorts score `50.0%` identically under slot swap!).
- **Pre-registered 4 arms (`32` unseen runs, seeds `3601..3608`, 30 days = `28,800` ticks):**
  1. `evolve` (full coevolution + variable forcing + 4-species chemistry + lock-and-key predation + gape colonies)
  2. `stasis` (identical burn-in through Day 8 = `7,680` ticks, then mutation frozen `0` identically — direct cross-arm tournament opponent!)
  3. `constant_env` (full coevolution, matched exact integer photon budget without temporal forcing — tests whether forcing amplifies interaction-graph turnover)
  4. `chem_flat` (full coevolution with single nutrient pool & chemistry gate off — isolates whether multi-species chemistry + lock-and-key venom expands interaction-graph richness!)
