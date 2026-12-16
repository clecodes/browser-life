# Round 9 Council Memos — `colony` (Major Evolutionary Transitions: Colonial Multicellularity)

## Seat 1: Major Evolutionary Transitions & Coloniality (Claude Opus 5.5)

- **Solitary founders with zero hardcoded castes:**
  - `stickProb ∈ 0..15` (founder `0` — solitary!): on division below `maxChain ∈ 2..12`, daughter stays physically tethered with probability `stickProb / 16` at paid energy cost (`6` energy dissipated; max tree degree `3`).
  - **Equal-and-opposite tether constraints:** conserve momentum; break on death or sustained overstretching (`> 2×` rest length for `8` ticks) with zero refund.
  - **Exact snapshot-based sharing:** Every 4 ticks from frozen state, each link transfers `floor(|ΔE| / 8)` from richer to poorer zooid (bounded by receiver headroom below `eCap`, so sharing never destroys or mints energy!). Every 8 ticks, a zooid at `divMass` may transfer `1` conserved integer matter unit across a link to a connected zooid below `divMass`.
  - **Topology-dependent differentiation (`solo / tip / interior`):** Tips & solos express `ax/lat`; interior zooids (degree ≥ 2) express `iax/ilat` (initialized identical to `ax/lat`), paying Round 5 remodeling cost on context transitions; `germMask` (3 bits) controls which contexts divide (barring a context creates true non-dividing **soma**!).
- **Controls (`601..608`):** `evolve`, `adhesion_off` (links disabled, `stickProb` drifts), `sharing_off` (links & mechanics kept, transfers zeroed), `diff_off` (single tissue slot, all zooids divide).
- **Sharp verdict rubric:** Adhesion + colonial share alone = `"clumping"`; passing adhesion (`stickProb` > drift), colonial share (> `sharing_off`), within-colony specialization (> `diff_off` & drift null), AND colonial propagule fitness per matter unit > solitary = `"major transition"`.

## Seat 2: Multilevel Accounting, Skepticism & Visual Legibility (Codex Sol 6.1)

- **Strict local inventories & atomic severing:** Compute junction transfers from frozen state; bound aggregate exports/imports; resolve death/severing BEFORE transfer eligibility; delete reciprocal links atomically; return dead zooid biomass & gut items to detritus with zero cached "colony balance".
- **Visual legibility:** Draw stolons ONLY for live junctions; pulse brightness & direction strictly from **settled energy transfer** (`0` pulse at zero flux!). Render tension, trailing follower displacement, and differentiated tip vs interior anatomy honestly from expressed tissues.
