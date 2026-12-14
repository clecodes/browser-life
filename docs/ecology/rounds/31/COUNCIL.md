# Round 31 (`chemnet`) — Council Synthesis

## Seat 1: Compositional Chemistry Ecology (Opus 5.5)
- **4-species conserved integer pool `chem: Int32Array(4 * N)` (`C0..C3`):** `C0` = basal mineral (sediment release + phototroph/flora uptake), `C3` = dissolved organic waste (digestion leftovers + catabolism). Abiotic downhill decay `Ck -> C_{k-1}` (`p = 1/256` per unit/tick, zero energy yield) prevents dead-end `C3` lockup when catalysis is off.
- **Heritable downhill catalytic enzyme (`rxIn ∈ 1..3`, `rxOut ∈ 0..rxIn-1`, `rxRate ∈ 0..3`):** Converts up to `rxRate` quanta/tick of `C_{rxIn} -> C_{rxOut}` in the body's cell with concave yield `Y = G[in] - G[out] - (span - 1)` so a multi-guild chain extracts more total energy than a single 3→0 jump, while every arm pays continuous upkeep `0.004 * rxRate * span`.
- **Syntrophic loop & cross-feeding metrics:** Track dissolved `C1..C3` Shannon entropy, catalytic guild count (distinct `(rxIn, rxOut)` pairs >= 5% pop), cross-lineage catalysis (`lastProducer[k][cell] !== consumer.founderId`), and reciprocal syntrophic pairs (including phototroph `C0` uptake closing the `C0 -> C3 -> ... -> C0` cycle).

## Seat 2: Stoichiometry & Skepticism (Sol 6.1)
1. **Exact stoichiometry:** `Σ_cells Σ_k C_k + Σsed + Σsite.mass + snow.length + Σ(body.mass + gut.length) === TOTAL_MATTER` exact every tick; every pool nonnegative safe integer; zero balancing corrections.
2. **Strict thermodynamic cycle closure (zero profitable loops):** Anchor chemical potentials `G = [0, 2, 4, 7]` strictly below tissue build cost (`TISSUE_BUILD_COST = 16`, `CATABOLISM_RETURN = 7`, so `catabolism(7) + max_chain(7) = 14 < 16`!). Every downhill step satisfies `ΔE + (G[out] - G[in]) <= 0`; darkness tests strictly exhaust chemical fuel.
3. **Paid enzymes:** Upkeep `0.004 * rxRate * span` charged every tick in every arm (including `catalysis_off` and empty cells); unpaid enzyme sets `activeRate = 0` for that tick.
4. **Authoritative single withdrawal:** Reactions and phototroph uptake withdraw directly from `chem[k * N + ci]` in deterministic rotating order; one contested unit succeeds at most once; failed attempts credit zero.
5. **Gut capacity:** Enforce `gut.length <= gutCapOf(mass, genome)` after feeding, predation, catabolism, and division.
6. **Fair controls:** `catalysis_off` (upkeep paid, reactions skipped), `single_pool` (dissolved species collapsed to `C0` with removed potential dissipated, zero free energy credit), `well_mixed_chem` (exact deterministic `apportionIntegers` redistribution of `C1..C3` totals across all water cells each tick, preserving species totals identically).

## Council Resolution
Implement `chem[4*N]` with thermodynamically closed potentials `G = [0, 2, 4, 7]` (`TISSUE_BUILD_COST = 16`, `CATABOLISM_RETURN = 7`), pre-reaction paid enzyme upkeep, authoritative single-withdrawal catalysis, abiotic `1/256` decay, darkness-exhaustion & cycle-closure unit tests, and all 4 paired arms (`evolve`, `catalysis_off`, `single_pool`, `well_mixed_chem`).
