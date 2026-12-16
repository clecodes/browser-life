# Round 6 Council Memos — `sense` (Sensory Evolution & Local Sensorimotor Control)

## Seat 1: Sensory Evolution & Recurrent Control (Claude Opus 5.5)

- **Delete ALL three scripted steering & feeding oracles:**
  1. `findNearestTarget` and `SENSE_RADIUS`
  2. The `photoAreaTop > 4` scripted climb toward light and the `H * 0.45` scripted drift back to mid-water
  3. Target-selected `tryFeed(b, target, ...)`: replace with **pure local mouth-contact feeding** (eat first edible item within mouth reach in the mouth's own cell).
- **Paid local sensory organs** (read from frozen previous-tick state; pay metabolic upkeep & drag):
  - **Chemical whiskers** (`L-R`, `U-D`, `total` sampled at bilateral/vertical whisker tips at heritable length `ℓ ∈ 128..768u` over a local advected/diffusing chemical plume field).
  - **Photoreceptor eye** (head brightness + head-minus-tail vertical light gradient).
  - **Mechanoreceptor wake/pressure** (local momentum density `Σ mass·|v|` in head & forward cell — reports movement only, never species/predator ID).
  - **Internal proprioception** (energy reserve fraction, gut fill) + **2 leaky memory registers** `(h1, h2)`.
- **Compact evolvable recurrent controller:** `5 × 11` bounded integer weight matrix `W` (`[-15, +15]`) mapping `[chemoLR, chemoUD, chemoSum, light, lightGrad, wake, energy, gut, h1, h2, bias]` → `[yawTorque, pitchTorque, throttle, h1', h2']`. **Founders start as zero-weight blind cruisers** (only throttle bias nonzero).
- **Controls:** `evolve`, `blind_random` (external sensors zeroed, upkeep still paid), `memory_off` (`h1 = h2 = 0`), `shuffled_wiring` (external sensor input columns permuted), and `omniscient_ref` (descriptive ceiling only).
- **Causal probe tests on frozen evolved genotypes:** Mirror-flip bilateral chemical test (reversing `L-R` reverses turning!), light-gradient flip test, and synthetic wake-pulse test.

## Seat 2: Sensory Physics, Skepticism & Visual Legibility (Codex Sol 6.1)

- **Enforceable locality interface:** Controllers receive ONLY body-coordinate organ samples; zero target IDs, zero edibility/toughness pre-filters, zero exact bearings. Include real decaying/diffusing chemical plume field emitted by real material processes (plants, detritus, living bodies).
- **Viability from blind founders:** Zero-weight founders MUST survive and reproduce through passive photosynthesis and incidental mouth-contact feeding across seeds without smuggling pretrained chase weights.
- **Visual legibility:** Map paid sensory investment directly to visible eyespot size and physical whisker/barbel span; render sparse chemical plume wisps so viewers watching without labels see encounter → klinotaxis/turn → approach or recoil.
