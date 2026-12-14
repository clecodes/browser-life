# Round 12 Plan — `drift` (Hydrodynamic Wake Drafting, Lateral-Line Sensing & Collective Motion)

## 1. Core Mechanisms (`apps/lab/src/drift/`, `/drift/`)

1. **Foundation:** Builds directly on Round 11's proven exact-integer-matter, zero-oracle sub-cell sensory world (`plume`), keeping continuous sub-cell chemical plumes + shifting sunlit shafts + exact integer conservation (`0` errors).
2. **Energy-closed, owner-excluded sub-cell wake puffs (`R_wake = 256u`):**
   - Each tick, every moving swimmer with positive drag dissipation `E_drag = ½ m_eff (|w_before|² − |w_after|²) > 0` sheds a persistent wake puff at its tail `x − 48·f̂` carrying immutable `ownerId = b.id`, mass `m_k = 0.5·m_eff`, and hull-entrainment velocity `v_k` aligned with its flow-relative motion `w_before`, strictly scaled so `½ m_k |v_k|² ≤ 0.65 * E_drag` (drag-dissipation energy bound — never created from propulsion!).
   - Newborn puffs enter AFTER all body reads/updates for that tick (act starting next tick).
   - Each tick, live puffs advect by background flow + own velocity (`x_k += u_bg + v_k * 0.4`), decay `v_k *= 0.94`, and are culled once `age >= 36` or `|v_k| < 0.08` (ring buffer capped at `2,400` live puffs for fast O(1) spatial hashing in `256u` or `512u` voxels).
   - **Convex wake sampling (`ownerId !== b.id`):** `u_wake(p) = Σ_{k: owner≠self} K_k m_k v_k / (M_0 + Σ K_k m_k)` (`K_k = (1 − d²/R_wake²)²`, `M_0 = 8`), strictly capped below `0.75 * max|v_k|`.
   - **Momentum closure & kinetic-energy dissipation test:** When `drafting` is enabled (`evolve`, `social_sensors_off`), `applyImplicitQuadDrag` runs on `v − (u_bg + u_wake)`. Any positive momentum kick imparted by `u_wake` is debited proportionally from contributing puffs (`v_k -= Δp_k / m_k`, clamped so puff velocity never reverses sign). Unit tests explicitly verify:
     1. Isolated self-wake test (`u_wake(self) === 0` identically across all ticks),
     2. Two-swimmer propulsion-off still-water kinetic energy (`Σ ½ m_i |v_i|² + Σ ½ m_k |v_k|²`) NEVER increases!
3. **Bilateral lateral-line mechanoreceptors (`lineLen ∈ 0..4`):**
   - Two side probes at `p_{L,R} = x ± s·l̂` (`s = 50 + 38·lineLen`, `50..202u`) plus center probe read ONLY non-self `u_wake` with pre-differencing PRNG noise `σ = 0.025 / (1 + 0.35·lineLen)`:
     - `wakeLR = |u_wake(p_L)|/U_0 − |u_wake(p_R)|/U_0` (`U_0 = 8`)
     - `wakeAlign = (u_wake(center) · f̂) / U_0`
     - `wakeSpeed = clip(|u_wake(center)| / U_0, 0, 1)`
   - Costs: upkeep `0.004 * lineLen`, lateral drag multiplier `1 + 0.04 * lineLen`.
   - Adds 3 weights (`w[14]: wakeLR -> yaw`, `w[15]: wakeAlign -> throttle`, `w[16]: wakeSpeed -> yaw/throttle` — 17-weight policy, ALL wake weights initialized strictly to `0`!).

## 2. Pre-Registered Controls & Causal Assays (`8` Unseen Seeds `1201..1208`, 30 Days = `28,800` Ticks)

| Condition | Wake Puffs in Drag | Lateral-Line Inputs | Organ Costs | Isolates |
|---|---|---|---|---|
| `evolve` | On | On | Paid | Full hydrodynamic drafting + active lateral-line evolution |
| `social_sensors_off` | On | Zeroed (`0`) | Identical | Passive hydrodynamic drafting without active social steering |
| `drafting_off` | Off (`u_wake` omitted from drag) | On | Identical | Pure informational wake sensing without drafting energy savings |
| `no_wakes` | No puffs shed | Zeroed (`0`) | Identical | Baseline without hydrodynamic wakes |

- **Primary endpoints (95% paired bootstrap CIs across `8` seeds):**
  1. **Trailing-cone occupancy** (`draftFrac`: fraction of body-ticks experiencing non-self `|u_wake| ≥ 0.6` behind a moving neighbor) and **flow-relative polarization excess** (`polExcess`).
  2. **Locomotor work per unit flow-relative distance** (`workPerDist` in `evolve` vs `social_sensors_off` vs `drafting_off`).
  3. **Isolated synthetic moving-wake assay (Sol 6.1 + Opus 5.5):** Frozen Day-30 genomes tested alone against a passing ghost shedding real wake puffs at `±160u` lateral offset (zero food, zero body, zero background flow), first with **mechanical coupling OFF** (pure signed lateral-line turning `turnIdx` normal vs crossed `L↔R` vs `v_k=0` sham!) and second with **mechanical coupling ON** (trailing-wake capture & work savings!).
