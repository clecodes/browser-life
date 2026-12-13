# Round 6 Plan — `sense` (Sensory Evolution & Local Sensorimotor Control)

## 1. Research Question

Through Rounds 1–5, every organism still relies on an omniscient radius scan (`findNearestTarget` over 768u) plus two scripted steering biases (light-climbing for phototrophs and mid-depth homing). In **Round 6 (`sense`)**, we delete ALL three completely and replace them with **paid local sensory organs** and a **compact evolvable recurrent sensorimotor controller (`5 × 11` integer weight matrix `W`)**, initialized as **zero-weight blind cruisers**:
1. Can clonal zero-weight founders survive and evolve directed chemotaxis, phototaxis, and wake-evasion/pursuit purely from local body-coordinate sensors?
2. Does `evolve` outperform `blind_random` (external sensors zeroed, upkeep still paid), `shuffled_wiring` (external sensory columns permuted), and `memory_off` (`h1 = h2 = 0`) on whole-tank intake/survival AND on **controlled mirror-flip stimulus probe assays** (swapping left/right chemical whisker inputs must reverse turning direction!)?

## 2. Deleted Authored Scaffolds (Enforced by Audit Test)

- `findNearestTarget()` and `SENSE_RADIUS` — **DELETED.**
- Scripted `photoAreaTop > 4` upward steering and `H * 0.45` depth homing — **DELETED.**
- Target-selected `tryFeed(b, target)` — **REPLACED** with pure **local mouth-contact feeding**: the mouth point (`b.pos + reach·heading`) attempts to bite the first accessible mote, leaf tip, or body within `mouthReach` in its local cell!

## 3. Exact Local Sensory & Recurrent Controller Specification

- **Physical chemical plume field (`plume[N]`):** A decaying, diffusing, advected scalar field updated each tick from actual material processes — emitted by motes (`+2/mote`), carcasses (`+5/carcass`), living sites (`+mass/16`), and living bodies (`+mass/6`), decaying (`×0.84`) and diffusing to 6 face neighbors each tick. It carries NO edibility/species labels!
- **Heritable sensory organs (with real metabolic upkeep & drag):**
  - `whiskerLen ∈ 1..6` (maps to `128..768u` sampling span along body left/right/up/down axes): samples `plume` at 4 tip coordinates `(L, R, U, D)` from the frozen previous-tick field. Outputs `chemoLR = (L - R)`, `chemoUD = (U - D)`, `chemoSum = L + R + U + D`. Upkeep: `0.004 * whiskerLen`; drag penalty: `+0.04 * whiskerLen`.
  - `eyeSize ∈ 0..4`: samples local `field.light` at head cell and tail/ventral cell (scaled by `eyeSize / 4`). Outputs `lightLevel` and `lightGrad`. Upkeep: `0.004 * eyeSize`.
  - `wakeSense ∈ 0..4`: samples summed local neighbor momentum `Σ mass·|v|` in head cell & forward cell (no species/predator ID!). Upkeep: `0.003 * wakeSense`.
- **Internal proprioception & 2 leaky memory registers (`h1, h2 ∈ [-127, 127]`):**
  - `energyFrac` (centered around 0) and `gutFrac` (centered around 0).
- **Compact evolvable recurrent controller (`W`: 5 rows × 11 int8 weights in `[-15, 15]`):**
  - Inputs `x[0..10]` (normalized to `[-1, +1]`): `[chemoLR, chemoUD, chemoSum, lightLevel, lightGrad, wakeMag, energyFrac, gutFrac, h1/127, h2/127, 1.0]`.
  - Outputs: `yawCmd`, `pitchCmd`, `throttleCmd`, `h1Raw`, `h2Raw` via `tanh(Σ W[r][c] * x[c] / 12)`.
  - `yawTorque = yawCmd * maxTorque`, `pitchTorque = pitchCmd * maxTorque * 0.85`, `throttle = 0.5 + 0.5 * throttleCmd`.
  - Leaky memory update: `h1 = round(0.85 * h1 + 0.15 * h1Raw * 127)` (same for `h2`).
  - **Founder initialization:** ALL weights `W[r][c] = 0` except `W[2][10] = +2` (mild forward cruise bias, zero directional biases!). Any directed turning toward plumes, light, or away from wakes must evolve from scratch!

## 4. Pre-Registered Controls & Causal Probe Assays (8 Unseen Seeds `301..308`, 30 Days = 28,800 Ticks)

| Condition | Description |
|---|---|
| `evolve` | Full local sensory organs + evolvable `5×11` recurrent `W` |
| `blind_random` | External sensory inputs `[0..5]` clamped to `0` (upkeep & drag still paid; internal senses & memory remain) |
| `memory_off` | `h1 = h2 = 0` at every tick |
| `shuffled_wiring` | External sensory inputs `[0..5]` permuted by deterministic seed permutation |
| `omniscient_ref` | Legacy `findNearestTarget` oracle (descriptive upper-bound ceiling only) |

**Primary endpoints (paired 95% bootstrap CIs):**
1. **Whole-tank performance:** living population, mean meals/body/1000 ticks, and survival in `evolve` vs `blind_random` and `shuffled_wiring`.
2. **E1 — Mirror-flip causal probe (on frozen Day-30 populations):** Present synthetic bilateral plume `(chemoLR = +0.8)` vs mirrored `(chemoLR = -0.8)` to every evolved genotype: measure **mirror reversal rate** (fraction of bodies whose `yawCmd` flips sign and magnitude `|ΔyawCmd| > 0.15`) vs `blind_random` (0%) and `shuffled_wiring`.
3. **E2 — Light-gradient flip probe:** Present `(lightGrad = +0.8)` vs `(-0.8)`: measure pitch-response reversal and correlation with `photoAreaTop`.
4. **E3 — Wake-pulse probe:** Present `(wakeMag = +0.9)` vs `(0.0)`: measure `|Δthrottle|` and `|ΔyawCmd|` recoil/burst response.
5. **Sensory organ investment:** evolved `whiskerLen`, `eyeSize`, `wakeSense` in `evolve` vs `blind_random` (if sensing pays its metabolic cost, `blind_random` should atrophy paid organs downward while `evolve` maintains/enlarges them!).
