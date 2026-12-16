# Round 13 Plan — `burrow` (Private-Goods Micro-Shelters & Reef Holdfasts)

## 1. Core Mechanisms (`apps/lab/src/burrow/`, `/burrow/`)

1. **Exact matter conservation across all pools:** `ΣN_cell + ΣbedSediment + Σburrows.mass + Σsites.mass + Σsnow + Σbodies + Σguts === TOTAL_MATTER` (`0` errors asserted every check).
2. **Localized calcified burrows on a 256u seabed grid (`26×12 = 312` discrete slots):**
   - Each burrow holds `{ x, z, mass, rPore, erodeAcc, occupants: number[] }`. **Zero builder IDs or lineage fields.**
   - Body physical radius `r_b = 44 + 6 * mass` (`62..188u`).
   - **Secretion (`secrete ∈ 0..5`, founder `1`):** Every 64 ticks, a bed-contacting body (`y <= FLOOR_Y + 24`, `mass > MIN_MASS + s`, `energy >= 24 + 4*s`) atomically transfers `s` integer mass units into its local burrow slot, dissipates `3 * s` energy, and updates `rPore ← mass === 0 ? r_b : floor((rPore * mass + r_b * s) / (mass + s))` (capped at `M <= 40`).
   - **Deterministic abiotic dissolution to `0`:** Every tick, each live burrow accumulates `erodeAcc += 1 + (mass >> 3) + (storm ? 8 : 0)`; whenever `erodeAcc >= 256`, `mass--`, `bedSediment[bedCol]++`, `erodeAcc -= 256` (removed when `mass === 0`). Guarantees bounded lifeless dissolution to exactly `0`!
3. **Anonymous size-gated shelter & storm holdfasts:**
   - **Tuck admission:** In physical-burrow modes (`evolve`, `static_reef`, `calm_world`), any body within `rPore + 28` of a burrow (`mass >= 8`, `y <= FLOOR_Y + 42`) with `r_b <= rPore` qualifies for one of `cap = floor(mass / 8)` finite rival slots (filled by nearest distance with seeded tie-breaking).
   - **Geometric predator occlusion:** When a predator attempts mouth-contact on a tucked prey, if `r_pred > burrow.rPore`, the mouth cannot enter the aperture (`blockedAttacks++`, bite fails geometrically!). Smaller/equal predators (`r_pred <= burrow.rPore`) still attack normally.
   - **Episodic storm shear & holdfast anchoring:** Every `2,400` ticks (`2.5` days), a `240`-tick storm adds strong horizontal bed shear `u_storm = 22` (`0` in `calm_world`). Any body in contact with a burrow (`mass >= 8`, horizontal dist `<= rPore + r_b`, `y <= FLOOR_Y + 42`) gains an anonymous holdfast counter-force bounded by `F_hold = 6 * bedContactArea + 1.4 * mass`, resisting storm drag unless hydrodynamic drag exceeds `F_hold` (where the holdfast snaps!).

## 2. Pre-Registered 4-Arm Confirmation (`8` Unseen Seeds `1301..1308`, `28,800` Ticks = 30 Days)

| Condition | Secretion & Erosion | Physical Shelter & Holdfast | Storm Shear | Purpose |
|---|---|---|---|---|
| `evolve` | On | On | On (10% of ticks) | Full club-good ecosystem engineering |
| `ghost_reef` | Identical debits/energy/erosion | Off (mechanically inert) | On | Cost- & transaction-rule-matched null |
| `static_reef` | Disabled (fixed pre-built mounds) | On (conserved mass from sediment) | On | Static habitat baseline (`secrete` neutral) |
| `calm_world` | On | On | Off (`u_storm = 0`) | Separates predation shelter from storm holdfasts |

- **Primary endpoints (95% paired bootstrap CIs across `8` unseen seeds):**
  1. `Δ meanSecrete` (`evolve − ghost_reef`) — adaptive engineering passes only if 95% CI > 0!
  2. `blockedAttacks`, `burrowOccupancyFrac`, `stormAnchorFrac`, and `evolve` vs `ghost_reef` survival/population/predation mortality.
  3. **Lifeless abiotic dissolution unit test:** Pre-loaded burrows with zero organisms dissolve deterministically to `0` while conserving exact total matter!
