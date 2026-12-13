# Round 4 — Independent Council Deliberations (`morph`)

Two independent council workflows (Claude Opus 5.5 + Codex Astra 6.3, building on Codex Sol 6.1's Round 3 reflection) independently proposed Round 4 (**Morphogenesis**).

## 1. Morphogenesis, Evolutionary Theory & Wildcard (Claude Opus 5.5)
- **6-Gene Positional Developmental Grammar (Zero Preset Body Plans):** Bounded articulated tree of `2..9` conserved-mass capsules, always starting at birth as a 2-segment bud (`head + trunk`) so every generation must grow and pay for its adult morphology:
  - `budN` (`0..4`): lateral buds per axial node (`0` = chain, `2` = bilateral pair, `3..4` = radial whorl).
  - `angle` (`1..7`): lateral attachment angle in `22.5°` steps.
  - `aspect` (`1..8`): lateral width-to-length ratio (slender spine/leg → wide flat frond/paddle).
  - `axialBias` (`0..7`): heterochronic growth order (`axialDepth * 8 < axialBias * (lateralCount + 1)` extends tail, else buds lateral).
  - `tissueAx` & `tissueLat`: separate tissue allocations for axial vs lateral segments, explicitly testing anatomical **division of labour** (`|tissueAx − tissueLat|`).
- **Sharp Controls:** `shape_decoupled` (development & tissue physics active, geometric multipliers fixed to founder/mean shape), `shape_shuffled` (geometric multipliers permuted across living bodies), and `shape_neutral` (shape genes mutate neutrally — drift disparity baseline).
- **Wildcard Checks:** Measure axis-vs-lateral tissue differentiation (is segmentation functional or cosmetic?), test whether unexpected body plans emerge, and monitor juvenile 2–4 segment bottleneck survival.

## 2. Visual Design, Biomechanics & Architecture (Codex GPT-6.3 Astra)
- **Single-Source-of-Truth Capsule Tree:** Replace the fixed fish contour with continuous living skin grown around the articulated skeleton (tapered Bézier envelopes, curved fork membrane gussets, translucent emerald `photo` leaf-fronds, opalescent `vac` bladders, hinged anterior `jaw` mandibles, coral rayed `fin` paddles propagating traveling tail waves, visceral `gut` chambers).
- **Black-Silhouette Acceptance Test:** Evolved morphologies must be visually distinguishable at normal aquarium scale even rendered pure black.
- **Cached O(1) Per-Tick Geometry:** Rebuild each organism's 2–9 node geometry and physical integrals (`A_top` minus self-occlusion, `A_front` directional drag, parallel-axis `I_rot`, moment-arm thrust, mouth-tip reach, bed contact footprint) ONLY when `mass` changes.
