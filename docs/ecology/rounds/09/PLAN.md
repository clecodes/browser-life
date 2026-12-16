# Round 9 Plan — `colony` (Major Evolutionary Transitions: Colonial Multicellularity)

## 1. Research Question

Can solitary clonal founders (`stickProb = 0`, identical tissue slots, universal reproduction) spontaneously evolve **higher-order colonial individuality** — physically tethered multi-zooid trees sharing conserved energy and matter across junctions and expressing position-dependent somatic division of labour (`solo / tip / interior`, plus non-dividing soma via `germMask`) — beyond `adhesion_off`, `sharing_off`, and `diff_off`?

## 2. Exact Conserved Mechanics & Differentiation Specification

- **Colonial genes (added to compact Round 7 genome; founders start strictly solitary):**
  - `stickProb ∈ 0..15` (founder `0`! Probability `stickProb / 16` that parent & daughter stay linked at birth when colony size `< maxChain` and parent degree `< 3`).
  - `maxChain ∈ 2..10` (founder `4`).
  - `iax, ilat`: interior-zooid axial & lateral tissue mixes (each summing to `8`; founder copies `ax, lat` so specialization starts at `0`!).
  - `germMask ∈ 1..7` (3-bit mask: bit 0 = solo may divide, bit 1 = tip may divide, bit 2 = interior may divide; founder `7` = all divide!). Zooids whose context bit is `0` are true **non-dividing soma** that grow to `divMass` and export surplus energy/matter to reproductive germ zooids!
- **Link physics & atomic severing:**
  - Creating a link costs the parent `6` energy (dissipated); links carry `0` mass.
  - Each tick, solve equal-and-opposite spring-tether impulses between linked zooids (rest length `115u`), strictly conserving linear momentum!
  - If distance `> 250u` for `8` consecutive ticks OR either endpoint dies, delete reciprocal links atomically (zero refund) BEFORE transfer eligibility!
- **Snapshot conserved sharing (`evolve`, `diff_off`):**
  - Every `4` ticks from frozen state, each live link computes `flux = floor(|E_a - E_b| / 8)` from richer to poorer zooid, capped by aggregate donor excess above `20` and receiver headroom below `eCap` — zero energy minted or destroyed! Record `lastFlux` per link for honest stolon pulse rendering.
  - Every `8` ticks, a zooid at `mass >= divMass` may pass `1` conserved integer matter unit across a link to a connected zooid with `mass < divMass` (atomic `-1 / +1`, rebuilding both geometries).
- **Context expression & paid remodeling:**
  - Compute each zooid's live link degree (`0 = solo`, `1 = tip`, `>= 2 = interior`).
  - In `evolve`, `adhesion_off`, `sharing_off`: `interior` expresses `iax, ilat`; `solo/tip` express `ax, lat` (charging `remodelCost = u` energy on switching into interior; in `diff_off`, all zooids express `ax, lat` and `germMask = 7`).

## 3. Pre-Registered Controls & Verdict Rubric (8 Unseen Seeds `601..608`, 30 Days = 28,800 Ticks)

| Condition | Links | Sharing | Differentiation & Soma |
|---|---|---|---|
| `evolve` | Active | Active | Active (`iax/ilat` + `germMask`) |
| `adhesion_off` | Disabled (`stickProb` drifts) | N/A | Active (drift baseline) |
| `sharing_off` | Active | Zeroed | Active |
| `diff_off` | Active | Active | Disabled (`ax/lat` only, all divide) |

**Four quantitative criteria (Opus/Sol rubric):**
1. **Adhesion invades:** `meanStickProb` in `evolve` beats neutral drift in `adhesion_off`.
2. **Colonial share:** fraction of zooids in colonies `>= 3` (`col3Frac`) exceeds `sharing_off`.
3. **Within-colony specialization & soma:** mean within-colony L1 expressed tissue distance beats `diff_off` AND synthetic 3-zooid drift null from `adhesion_off`, plus `somaFrac` (non-dividing zooids).
4. **Colony-level fitness:** propagule production per matter unit (colonial vs solitary zooids in same tank) and total living biomass vs `adhesion_off`.
- Passing 1 & 2 alone = **"clumping"**; passing all 4 = **"major evolutionary transition"**.
