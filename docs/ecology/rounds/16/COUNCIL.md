# Round 16 Council Synthesis — `venom` (Co-Evolving Lock-and-Key Chemical Arms Races)

## Seat 1 — Co-Evolution & Chemical Ecology (Opus 5.5)
- **Compact lock-and-key genome:** 4 heritable fields — 8-bit `toxinKey`, 8-bit `detoxKey`, `toxinLoad ∈ 0..7`, `detoxLoad ∈ 0..7` (initialized with founder `toxinLoad = 2, detoxLoad = 2` and deterministic seeded keys `key(seed, 0, id) & 255` or uniform clonal start — we initialize diverse founder keys in `static_chemistry` vs clonal start? Wait: starting ALL arms with the same seeded initial key diversity allows `static_chemistry` to test frequency-dependent sorting vs de-novo key mutation!).
- **Continuous upkeep:** Every tick adds `burn += 0.004 * (toxinLoad + detoxLoad)` paid unconditionally (including starvation and bite-free intervals; unpaid/starving bodies catabolize mass → `nutrient[ci]++` cleanly, zero matter leak).
- **Zero-oracle contact bite toxicity:** On physical mouth-contact living bite:
  - `h = popcount(prey.toxinKey ^ pred.detoxKey)` (`0..8`)
  - `dose = max(0, 8 * prey.toxinLoad - pred.detoxLoad * (8 - h))` (`0..56`)
  - With probability `dose / 64`, predator spits/recoils: no matter transfers, predator dissipates `min(b.energy, dose / 4)` energy as heat, cooldown increases by `2 + (dose >> 3)`.
  - On swallow: prey loses 1 mass unit into predator gut with reduced `energy = (15 * (64 - dose)) >> 6` and higher `refractory = 3 + (dose >> 3)` (all matter conserved identically through `digest()`).

## Seat 2 — Physics, Accounting & Red Queen Skepticism (Sol 6.1)
- **Close every ledger & forbid oracles:** Cap spit energy loss at `min(b.energy, dose / 4)` (no energy underflow or negative assimilation). Never let predators read `toxinKey` before physical mouth contact. Charge toxin/detox upkeep every tick unconditionally.
- **Double-centered cross-epoch interaction matrix `W_tilde_ij`:** Raw Hamming divergence or turnover grows under pure neutral drift! Archive Day 10, Day 20, and Day 30 predator (`jawForce >= 12`) and prey cohorts and evaluate the complete `3 × 3` matrix `W_ij = mean_{pred in i, prey in j} [15 * (1 - dose / 64)^2]` (both native-load and standardized-load `load = 3`). Remove predator-row and prey-column main effects (`W_tilde_ij = W_ij - rowMean_i - colMean_j + grandMean`) so monotone load escalation cancels out and pure lock-and-key co-evolutionary tracking appears as a positive diagonal/lag residual (`diagExcess = mean(W_tilde_ii) - mean_{i != j}(W_tilde_ij)`)!
- **Exchangeable controls:**
  - `neutral_tags` MUST keep identical key widths, mutation rates, load dynamics, upkeep, AND **key-independent chemical damage** (`h_eff = 4`, the exact expected Hamming distance of random 8-bit keys!), so removing key matching does NOT make `neutral_tags` artificially harmless!
  - `static_chemistry` freezes functional `toxinKey`/`detoxKey` at founder values while retaining identical mutation at inert shadow keys and full load evolution (separates clonal sorting of standing keys from de-novo Red Queen innovation!).
  - `predation_off` disables living bites while retaining identical genes and upkeep (measures pure cost-driven purging of `toxinLoad` & `detoxLoad`).

## Consensus Design Adopted for Round 16
All four arms (`evolve`, `neutral_tags`, `static_chemistry`, `predation_off`) share identical physics, initial key/load distributions, continuous upkeep (`0.004 * (toxinLoad + detoxLoad)`), and exact matter conservation (`0` errors). Primary test: double-centered cross-epoch diagonal tracking residual `diagExcess(evolve) − diagExcess(neutral_tags)` (both native-load and standardized-load!) + evolved loads (`toxinLoad`, `detoxLoad`) and non-kin contact alignment `ΔH = H_shuffled − H_contact`.
