# Round 1 — Reconvened Council Reflection & Transition to Round 2

## What Round 1 Established
Round 1 (`strata`) crossed the foundational threshold from **Shallows' designed diorama** to a **conserved-matter evolving aquarium**:
- Zero species classes, zero depth dials, zero diet preferences, and apparatus-blind nearest-food steering produced repeatable, visually unmistakable two-guild branching across **16/16 unseen confirmation seeds** (`sil2 = 0.877`, `depthGap = 1,138`, `dietJSD = 0.450` bits), with genetic persistence in common-garden assays and 8/8 differential single-resource performance (`leaf_only` vs `bloom_only`).

## Most Important Remaining Obstacle (Joint Verdict of Sol 6.1 & Opus 5.5)
Both reviewers converged independently on the **exact same bottleneck** separating `strata` from a genuinely emergent Shallows-grade ecology:

> **Locomotion is still an invisible, nearly free target-directed vector (`tx, ty, tz`), decoupled from body physics.**

Because every organism can apply up to `145` units of arbitrary 3D thrust at tiny flat cost regardless of body shape or density:
1. All organisms swim with the **exact same heading-locked glide** — missing Shallows' visual magic of pulsing drifters, fast streamlined cruisers, hovering grazers, and crawling bottom scavengers.
2. **Depth-holding costs almost nothing**, so dense `gut`-heavy bodies gain no energetic advantage from resting/crawling on the sand bed — flattening the adaptive landscape and blocking spontaneous emergence of a third benthic detritivore guild!
3. Free steering drives ~280 grazers into a single dense bottom carpet around plant tips.

## Direction for Round 2 — Embodied Locomotion (`propel`)
Advance cleanly to **Round 2: Embodied Locomotion**:
- **Remove the free target-directed 3D velocity vector.** Replace it with **embodied propulsion & substrate mechanics**:
  - Hydrodynamic thrust and drag derived directly from body geometry/propulsion musculature (`fin`/caudal area, streamlining/aspect ratio, density).
  - Real cubic drag power cost (`power ∝ drag · v_rel³`) for active swimming and real energetic cost for fighting buoyancy (`|waterDensity − bodyDensity|`).
  - Physical **substrate contact / benthic crawling & resting** on the sandy bed (near-zero depth-holding cost for dense bodies, shifting locomotion from water drag to bed traction!).
  - **Fix `filter` density bias** from Round 1: remove the authored `-2` lift on `filter` so buoyancy truly comes from buoyant tissue (`float`) or active lift, and keep equilibrium population visually balanced (`~80–180` organisms, never a 600-fish carpet!).
- **Falsifiable Round 2 Targets:**
  1. Do distinct **locomotion gaits & body plans** (fast streamlined pelagic cruisers / pulsing drifters, hovering canopy grazers, and low-cost benthic substrate crawlers) emerge spontaneously from uniform clonal founders?
  2. Does pricing depth-holding + enabling substrate resting **unlock spontaneous emergence of a third benthic detritivore guild** on unseen seeds (paired against a Round-1 free-thrust control)?
  3. Can a viewer watching the unaided aquarium immediately distinguish **how** each lineage moves (cruising, hovering, pulsing, crawling) — not just its color?
