# Round 28 (`giant`) — Pre-Registered Plan

## 1. Mechanism (`apps/lab/src/giant/model.ts`)
1. **Multi-scale physical geometry (`MIN_MASS = 1`, `MAX_MASS = 128`, or `24` in `mass_capped`):**
   - `bodyRadius(m) = 44 * Math.cbrt(m)`, `bodyDiameter(m) = 2 * bodyRadius(m)`.
   - `predatorGape(mass, g) = bodyRadius(mass) * (1.25 + 0.25 * (g.ax.jaw + g.lat.jaw))` — strictly nondecreasing in `mass` and `jaw`, spanning `~55u` (mass 1, jaw 0) to `~1,170u` (mass 128, jaw 16).
   - `gutCapOf(mass, g) = mass < MIN_MASS ? 0 : 2 + Math.floor((mass * (g.ax.gut + g.lat.gut)) / 8)` (scales cleanly with giant stomachs while strictly enforced on every mass decrease).
   - `divMass ∈ 4..128` (even; capped at `24` in `mass_capped`), mutating by `±max(2, (divMass >> 3) & ~1)` so lineages can traverse the full `1..128` continuum. Founders start identical across all 4 arms (`mass = 8`, `divMass = 14`, `stickProb = 0`, uniform within `1..24`).
2. **Full 3D attack-plane projected colonial width (`projectedColonyWidth3D`):**
   - Given prey zooid `p` and unit 3D attack vector `â = (ax, ay, az)`, build an orthonormal basis `(u1, u2)` spanning the plane perpendicular to `â`.
   - Traverse live stolon links up to **2 hops** from `p` (scale-free locality, bounded to ≤ 10 live connected zooids since degree ≤ 3).
   - For each reached live member `m`, project `Δ = m - p` onto `u1` and `u2` and expand `[min1, max1]` and `[min2, max2]` by `±bodyRadius(m.mass)`.
   - Return `Math.max(max1 - min1, max2 - min2)` — invariant under rigid 3D rotations, exact `2 * bodyRadius(p.mass)` for a singleton, narrow end-on, wide broadside or vertical!
3. **True whole engulfment vs 1-unit nip:**
   - **Whole engulfment** eligible when `(mode === "gape_free" || wProj <= gPred)` AND `(gutCapOf(b) - b.gut.length) >= prey.mass` AND `prey.mass >= MIN_MASS`:
     - Roll `pEngulf = pBase` (force vs toughness).
     - On success: push `prey.mass` structural items `{ energy: 17, refractory: 3, origin: "prey", tp: prey.tp }` into `b.gut`; transfer `prey.gut` items into `b.gut` while room remains, expelling any overflow 1-for-1 as conserved waste motes at `prey`'s position; set `prey.mass = 0`, `prey.gut.length = 0`; increment `predationDeaths`, `engulfments`, and log `log2(b.mass / preyMassOrig)`; set `b.cooldown = HANDLING_COOLDOWN + (preyMassOrig >> 1)`; immediately call `rebuildLiveComponents()` and update live division bookkeeping!
   - **1-unit nip** otherwise (oversized prey or insufficient gut room for whole engulfment):
     - `swallow = mode === "gape_free" ? 1.0 : clip(gPred / max(1, wProj), 0.08, 1.0)`.
     - On success (`roll < pBase * swallow`): decrement `prey.mass--`, push 1 structural item into `b.gut`, increment `nips`; if `prey.mass >= MIN_MASS`, rebuild `prey.geom` and immediately call `expelExcessGut(prey)`; else transfer all remaining `prey.gut` items to carcass motes (`prey.mass = 0`, `prey.gut.length = 0`), increment `predationDeaths`, and immediately call `rebuildLiveComponents()`.
4. **Deliberate simplification:** Drag retains implicit quadratic drag (without R26 Stokes scaling) and linear basal maintenance; R30 synthesizes Reynolds drag with multi-scale actuators.

## 2. Controls & Held-Out Protocol
- **4 arms:** `evolve`, `gape_free` (`G = ∞`, retains gut capacity, handling, toughness, drag), `solitary_only` (disables stolon attachment only), `mass_capped` (`MAX_MASS = 24`, `divMass <= 24`).
- **Unseen confirmation seeds:** `2801..2808` (8 seeds × 4 arms = 32 runs), `28,800` ticks (30 days).

## 3. Pre-Registered Endpoints
- **P1 (Size-structured predation):** Mean `log2(m_pred / m_prey)` across engulfments and engulfment-to-nip ratio in `evolve` vs `gape_free`.
- **P2 (Gigantism & colonial refuge):** Final mean `divMass`, realized body mass (`p90Mass`), `stickProb`, and late `col2Frac` / `col3Frac` in `evolve` vs `gape_free`, `solitary_only`, and `mass_capped`.
- **Safety gate:** `0` matter errors, `0` gut-cap violations, `0` dangling links or stale `context` flags across all 32 runs.
