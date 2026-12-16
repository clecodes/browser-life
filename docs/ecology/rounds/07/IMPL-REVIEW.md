# Round 7 Implementation & Scientific Review — `web` (Codex Sol 6.1)

## Independent Audit Findings

1. **Mechanism & accounting qualifications (incorporated into `RESULTS.md`):**
   - **Matter & energy accounting:** All 32 runs report `0` matter errors; exudate debits photosynthetic overflow and uptake debits the pool strictly downward (decay, caps, and `0.75` assimilation efficiency dissipate energy, so we describe it as **bounded, donor-debited exudate** rather than "conserved exudate").
   - **Approximate self-wake subtraction:** `model.ts:1110` subtracts the current tick's approximate `0.46` deposit, leaving residual historical/diffused self-wake; described honestly as approximate current-tick self-wake subtraction.
2. **Scientific claims verified & calibrated:**
   - **(a) Polarization (`+0.156` vs `+0.143`, `Δ = +0.013 [-0.053, +0.097]`):** Alignment persists without social cues, leaving active schooling unproven (without claiming equivalence or isolating passive wake vs shared environmental cues).
   - **(b) Spatial cross-feeding proximity (`+0.146` vs `+0.073`, `Δ = +0.073 [+0.006, +0.136]`):** Combined N+exudate release locality approximately doubled cross-trophic spatial proximity excess with no detected population boost (`Δpop = -10.5 [-41.6, +21.3]`).
   - **(c) Zero-oracle predation-maintained trophic diversity (`16.6%` heterotrophs vs `0.0%` in `predation_off`):** Independently replicated across 8/8 unseen seeds with pure mouth-contact feeding and zero target-location oracle.
