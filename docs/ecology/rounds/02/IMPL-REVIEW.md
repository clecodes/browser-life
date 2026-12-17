# Round 2 — Independent Implementation Review & Reflection (`propel`)

Reviewed by **Codex GPT-6.1 Sol (High)** after the 60-tank confirmation panel.

## Key Audit Corrections Adopted
1. **Corrected survival count:** `neutral_loco` survived **11/12** seeds (not 10/12).
2. **Separated extinction from surviving-seed metrics:** Zero-scoring the 2 extinct `evolve` seeds (`107` at tick 12,009; `111` at tick 10,136) shifted aggregate `Δ kSil` vs `free_thrust` from `+0.025` (10 mutually surviving pairs) to `-0.016`; `speedGap` remained `-1.34` on those 10 pairs, mechanically expected because `free_thrust` pays zero turning work and zero alignment-throttle penalty.
3. **Narrowed mechanistic claims:** Retained `fin ≈ 2.0` vs `0.22` in `neutral_loco` reflects selection under these rules (`fin=0` still yielded base thrust `64`), not necessity of musculature; `constant_stroke` also used `2.1` vs `2.2` active drag. Verdict narrowed honestly to *no convincing evidence of persistent multi-gait diversification or embodied-propulsion advantage under this implementation*.

## Transition to Round 3 — Emergent Metabolism (`troph`)
- **Why advance to Round 3 now:** Round 2 proved that removing `filter`'s authored lift leaves the sunlit upper water sparsely occupied when ONLY fixed bottom plants can fix solar energy, and stationary plants alone do not drive broad locomotor or metabolic diversity.
- **Day-1 Scientific Guardrails for Round 3 (per Sol 6.1):**
  - **Finite, shared local photon budget** (per water cell, depleted/shaded by organisms & plants — NEVER letting arbitrarily many bodies multiply incident light!).
  - **Conserved dissolved nutrient pool** (explicit integer nutrient units mineralized from sediment/detritus and advected by Tidepool currents, competing between rooted plants and pelagic autotrophs — zero free matter creation!).
  - **Explicit metabolic competition:** Photosynthetic/light-harvesting tissue competes directly in the structural budget against heterotrophic predation/grazing & detrital digestion, AND pelagic autotroph biomass is edible by heterotrophs (creating an emergent sunlit producer → consumer → detritivore food web!).
  - **Controls:** Dark control, nutrient-depletion control, and reciprocal resource-gradient assays.
