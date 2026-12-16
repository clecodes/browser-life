# Round 27 (`cilia`) — Pre-Registered Plan

## 1. Mechanism (`apps/lab/src/cilia/model.ts`)
Built cleanly on Round 14 (`gape`) colonial stolon physics with **all R14 & R27 Sol 6.1 gates enforced**:
1. **Genome addition:** Add `cilia ∈ 0..7` (founder uniform `0..3`, mutates ±1 with probability `1/4`) alongside `stickProb ∈ 0..15` (founder uniform `0..3` so founders start solitary at tick 0 with zero initial links, able to evolve adhesion freely) and `maxChain ∈ 2..12`.
2. **Atomic paid beats (`C_PUMP = 0.018` per unit `cilia` per tick, `organDrag += cilia * 0.02`):**
   - Every tick in all 4 arms, before building the intake field, each body with `cilia > 0` attempts to pay `cost = cilia * C_PUMP`.
   - If `body.energy >= cost`, debit `body.energy -= cost` (and record `pumpedThisTick = true`); otherwise `pumpedThisTick = false` and the body contributes **zero** to the intake field (no free pumping on debt).
   - Paid beats run identically across `evolve`, `suction_off`, `solitary_only`, and `unaligned_cancel`.
3. **Frozen-step isotropic signed intake field (`sU, sV, sW` on the `13×7×6 = 546` voxel grid):**
   - Built once per tick from frozen positions & headings (`body.x, body.y, body.z, body.yaw, body.pitch`) after live colony graph refresh.
   - Each pumping body (`pumpedThisTick && cilia > 0`) computes its unit intake axis `a`:
     - Normal arms (`evolve`, `suction_off`, `solitary_only`): `a = (-cos(pitch)*cos(yaw), -sin(pitch), -cos(pitch)*sin(yaw))` (draws water toward the mouth).
     - `unaligned_cancel`: `a` is a deterministic uniform unit vector derived from `key(seed, t, b.id * 9973 + 31)` (identical magnitude, energy, drag, and topology; zero directional alignment).
   - Adds `cilia * 16 * a` into `(sU[idx], sV[idx], sW[idx])` at the body's cell.
   - **Isotropic low-Reynolds dead-zone (`T = 80`):** For each voxel `idx`, compute `mag = hypot(sU[idx], sV[idx], sW[idx])`. If `mag <= T`, excess flow `ex = (0, 0, 0)`. Otherwise `scale = (mag - T) / mag` and `ex = (sU[idx]*scale, sV[idx]*scale, sW[idx]*scale)`. Zero reference to `compId` or `compSize`.
4. **Conserved advection & single-withdrawal nutrient transport (active in `evolve`, `solitary_only`, `unaligned_cancel`; skipped in `suction_off`):**
   - **Nutrient draw (right after `stepNutrients()`):**
     - Snapshot `srcN = new Int32Array(nutrient)`.
     - For each voxel `dst` with `|ex| > 0`, pick the dominant signed axis of `ex` to identify upstream neighbor `src` (in-bounds). Requested pull `req(src -> dst) = floor(|ex_dom| * srcN[src] / 1024) + bernoulli(rem / 1024)`.
     - Group all requests by `src`. If `sumReq(src) > srcN[src]`, proportionally scale down requests and allocate remainders deterministically by `key(seed, t, src)` so `Σ actual(src -> dst) <= srcN[src]`.
     - Apply paired `nutrient[src] -= actual`, `nutrient[dst] += actual`. Assert `Σ nutrient` unchanged.
   - **Suspended mote advection (inside `stepSnow()`):**
     - Every suspended mote (`m.y > 0`) in cell `idx` gets displaced by `(exU/8, exV/8, exW/8)` (clamped to tank bounds, keeping `y >= 1`). No motes created or destroyed. Spatial hash rebuilds immediately after advection.
5. **Strict live graph & gut-cap invariants:**
   - Call `expelExcessGut(b)` immediately on every mass loss (prey bites, catabolism, division including mutated daughter gut cap) and assert `b.gut.length <= gutCapOf(...)` in `check()`.
   - Recompute live components, `compSize`, `compWidth`, and `context` (`solo`/`tip`/`interior`) atomically after deaths/severing AND after births before `step()` returns.

## 2. Controls & Held-Out Protocol
- **4 arms:** `evolve`, `suction_off`, `solitary_only`, `unaligned_cancel`.
- **Unseen confirmation seeds:** `2701..2708` (8 seeds × 4 arms = 32 runs), `28,800` ticks (30 days), identical founders & initial `TOTAL_MATTER` across arms per seed.

## 3. Pre-Registered Endpoints
- **P1 (`cilia` selection):** Final mean `cilia` in `evolve` vs `suction_off` and `unaligned_cancel` (seed-paired bootstrap 95% CI).
- **P2 (Colonial emergence):** Final mean `stickProb` and late-window fraction of bodies in colonies (`compSize >= 2`) in `evolve` vs `suction_off`, `solitary_only`, and `unaligned_cancel`.
- **P3 (Conserved flux & colony-vs-solitary diagnostic):** Total nutrient quanta drawn, motes displaced, and suction-assisted capture share split by `compSize === 1` vs `compSize >= 2` (and equal-power solitary vs colonial fixture in unit tests).
- **Safety gate:** `0` matter errors, `0` gut-cap violations, `0` dangling links or stale `context` flags across all 32 runs.
