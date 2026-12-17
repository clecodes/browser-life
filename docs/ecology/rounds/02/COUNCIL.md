# Round 2 — Independent Council Deliberations (`propel`)

Three independent council workflows across all 8 perspectives proposed embodied locomotion mechanisms before seeing one another's designs.

## 1. Physics, Fluid Biomechanics, Skepticism & Wildcard (Codex GPT-6.1 Sol)
- **Unified Equation (Zero Gait Enums):** Body carries `(yaw, pitch, angularVel)` defining its sole thrust axis `a = (cos p cos y, sin p, cos p sin y)`. One periodic stroke waveform produces force `T ≥ 0` partitioned by grounded fraction `χ` between water thrust `(1-χ)Ta` and horizontal bed traction `|F_traction| ≤ min(χT, μN)`:
  `m dv/dt = (1-χ)Ta + F_traction + (ρ_w V - m)g ŷ - ½ ρ_w C_d A |w| w + N ŷ`.
- **Unilateral Bed Contact:** `gap ≥ 0, N ≥ 0, gap·N = 0`. Passive bed support performs zero work; dense resting bodies pay maintenance but near-zero depth-holding cost.
- **Actuator-Disk Energy Ledger:** Charge body work + induced-slip loss + turning work without double-counting drag dissipation. Remove `filter`'s authored buoyancy discount (`-2/unit`).
- **Matched Falsification Controls:** `free_thrust` (Round-1 steering with matched founder energy burn), `no_support` (charges hover power instead of passive normal support and disables traction), and `constant_stroke` (cycle-mean force at equal energy).

## 2. Evolutionary Theory, Ecology & Biomechanics (Claude Opus 5.5)
- **5-Tissue Simplex + Timing Gene:** `filter + jaw + gut + float + fin = 16` (founder `[3,3,3,3,4]`) plus `duty ∈ 1..8` (ticks active per 8-tick stroke cycle, concentrating fixed cycle impulse into higher peak force at low `duty`). Density `166 + 3·jaw + 7·gut + 5·fin − 9·float` (muscle `fin` is dense; `filter` gives drag, never lift).
- **Anisotropic Quadratic Drag & Turning:** Lateral drag = `4×` axial drag; yaw torque ∝ `fin`, inertia ∝ `mass·(1 + filter/4)` so turning radius emerges from morphology.
- **Trajectory-Only Gait Metrics:** Measure speed (`|v_rel|` median & p95/p50), burstiness `B = (σ-μ)/(σ+μ)`, contact fraction (`N > 0`), turning curvature `|dθ/ds|`, hover index (off-bed `|v_rel| < 2`), and cost of transport (COT) strictly from trajectories, never from genes.
- **Third-Guild Diagnostic Ladder:** If benthic `gut` crawlers still do not arise, cleanly distinguish *resource-blocked* (starves alone) vs *competition-blocked* (invades alone, excluded by grazers) vs *valley-blocked* (invades when rare, unreachable by single-step mutations).

## 3. Visual Design & Computational Architecture (Codex GPT-6.3 Astra)
- **Direct Visualization of Mechanical Work:** Retain the 6-section curved spine, driven strictly by simulated stroke phase, thrust effort, pectoral lift, and substrate leg stance (with sand dust puffs proportional to real traction impulse) + open translucent sieve gape during filter throughput.
- **True Orientation Projection:** Project simulated `(yaw, pitch)` into front-glass view instead of deriving facing from velocity (a swimmer carried backward by current still faces forward).
- **Composition & Speed:** Scale global productivity to ~0.35× of Round 1 to target **80–160 living residents** (exposing sand & foliage, <10% benthic overlap) and achieve <60s multi-seed confirmation runs using spatial grids and parallel Deno workers.
