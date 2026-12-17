# Round 3 — Independent Implementation Review & Reflection (`troph`)

Reviewed by **Codex GPT-6.1 Sol (High)** after the 60-tank confirmation panel.

## Key Audit Findings & Fixes Applied
1. **Low-concentration nutrient immobility (`model.ts:543`):** Deterministic largest-remainder apportioning kept lone `1..4` nutrient units stuck in the dominant `stay` weight, explaining why `well_mixed_N` delivered more nutrients to the surface! **Fixed** in `troph/model.ts` using conservative stochastic transfers for `amt <= 6` (preserving exact integer conservation).
2. **Stale exported `nutrient` buffer reference (`model.ts:596`):** Replaced direct field export with `get nutrient()` getter so callers always read the active buffer after buffer swaps.
3. **Claim tightening:** Narrowed `RESULTS.md` claims cleanly: `evolve` vs `no_predation` establishes the causal effect of enabling living-tissue predation in this model; `well_mixed_N` shows persistence without the original gradient (differences include zero); `dark` shows failure to sustain populations without light under tested conditions; `neutral_metab` froze locomotion/division alongside metabolism via `effectiveGenome`.
4. **Armor optical absorption note:** `clarity = max(0, 1 - jaw/6)` modeled an armor–chloroplast incompatibility rather than separate non-productive armor shadow interception; carried forward to Round 4 where actual 3D grown geometry casts real physical occlusion!

## Transition to Round 4 — Morphogenesis (`morph`)
All organisms in Rounds 1–3 still shared ONE fixed fusiform spine template. Following Sol 6.1's architecture guidance, **Round 4 (`morph`)** replaces the fixed fish silhouette with a **bounded developmental tree of articulated physical capsules/segments** grown from inherited local developmental rules (elongate, branch, thicken, specialize segment tissue). Mass, buoyancy, rotational inertia, hydrodynamic drag, thrust leverage, sunlit photosynthetic area, and mouth-tip reach are ALL derived directly from the grown tree geometry — and rendered directly from those exact same physical segments!
