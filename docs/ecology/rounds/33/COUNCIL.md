# Round 33 (`signaling`) — 2-Seat Independent Council Synthesis

## Seat 1: Evolutionary Biology & Signaling Ecology (`claude-opus-5-5`, High Effort)
- **Genes & Handicap Upkeep:** Add `sigAmp ∈ 0..5`, `sigHue ∈ 0..7` (wraps mod 8), `rHue ∈ 0..7` (wraps mod 8). Each tick pays `C_SIG * sigAmp` (`C_SIG = 0.003`) via an all-or-nothing payment check before field construction and contact; unaffordable signal load sets `activeSig = 0` (starving bodies go dark).
- **Zero-Oracle Local Signal Plume (`R_SIG = 384u`):** Separate emitter field `(x, y, z, q = 0.12 * activeSig, hue)` with biweight kernel `q * (1 - d^2 / R_SIG^2)^2` for `d < 384u`. Carcass/feed motes emit at fixed `hue = 0, q = 0.3` (physical food scent that lures can mimic).
- **Receiver Tuning & Evolved Bite Gate:** Circular hue tuning `tune(Δh) = {1, 0.5, 0}` for `Δh ∈ {0, 1, >=2}` sampled at left/right whiskers (`sigLR`, `sigSum`) and mouth (`sigMouth`) with identical sensor noise. Policy expands from 14 to 18 weights (`w14 * sigLR` yaw, `w15 * sigSum` throttle, and evolved bite gate `w16 * sigMouth + 0.22 * w17 >= 0`, founders `w16 = 0, w17 = +5`).
- **Operational Definitions (Offline Census):**
  - *Honest aposematism:* `Spearman ρ(sigAmp, toxinLoad) > 0` above `signal_off` + predator bite-gate closure increases with `sigMouth`.
  - *Batesian mimicry:* `toxinLoad <= 1`, `sigAmp >= 3`, `sigHue` within `±1` of modal defended (`toxinLoad >= 4`) hue, showing receiver-mediated lower bite rate per contact than undefended non-signalers, vanishing under `predator_blind`.
  - *Müllerian convergence:* Lower hue entropy among defended signalers (`toxinLoad >= 4`) than `signal_off`.
  - *Lures:* `jawForce >= 7`, `sigHue ∈ {7, 0, 1}`, `sigAmp >= 2` capturing more per tick than silent predators.

## Seat 2: Physics, Skepticism & Zero-Oracle Controls (`gpt-6.1-sol`, High Effort)
- **Zero-Tolerance Physics & Explicit Payment Priority:** Exact integer matter residual `0` every tick; immediate `gut.length <= gutCapOf(mass, genome)` enforcement after every mass reduction; resolve payment strictly BEFORE field construction, perception, and contact with explicit deterministic priority (`toxin -> detox -> signal`); track explicit energy ledger (`photonEnergyIn`, `venomDissipated`, `sigDissipated`, `metabolicBurn`, `deathEnergyLost`).
- **Strict Zero-Oracle Locality Gate:** Receptors sum ALL emitters within `384u` with zero neighbor toxin/genome inspection or target IDs. Unit-test identical receptor fields with different hidden `toxinLoad` values to prove identical pre-contact commands under matched noise!
- **Control Fairness & Anti-Circularity:**
  - `signal_off` MUST retain **matched attempted upkeep** while suppressing emission (isolating signaling's causal effect from an energy windfall!).
  - `predator_blind` zeroes receiver signal channels strictly for functional predators (`jawForce >= 7`, mapped explicitly to `OBSERVE.md`'s receiver-blind control) with identical emission and upkeep.
  - `deception_blocked` applies explicit honest-only emission lock `emittedAmp = min(activeSig, activeToxin)` with matched attempted upkeep `C_SIG * sigAmp`.
  - Include a **matched-state frozen-policy cue-swap assay** verifying receiver-mediated pre-contact approach/bite changes that vanish under receiver ablation; correlations alone never suffice to claim aposematism or mimicry.

## Chair's Reconciliation
Adopt Opus 5.5's exact `sigAmp`/`sigHue`/`rHue` + `R_SIG = 384u` + 18-weight policy + `w16·sigMouth + 0.22·w17 >= 0` bite gate, and enforce ALL of Sol 6.1's hard gates: matched attempted upkeep in `signal_off`, explicit sequential upkeep priority (`toxin -> detox -> signal`) before field rebuild, zero-oracle hidden-toxin invariance unit test, and frozen-policy matched-state cue-swap assay (`assaySignalCueSwap()`).
