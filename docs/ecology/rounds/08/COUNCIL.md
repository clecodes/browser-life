# Round 8 Council Memos — `engineer` (Ecosystem Engineering & Habitat Construction)

*(Note: `apps/lab/src/reef/` already exists in the base repository, so Round 8 uses slug `engineer` at `apps/lab/src/engineer/`, `/engineer/`.)*

## Seat 1: Ecosystem Engineering & Eco-Evolutionary Feedback (Claude Opus 5.5)

- **Conserved `reefMass: Int32Array(X*Z)` + dynamic seeding flora:**
  - Heritable gene `secrete ∈ 0..7`: bed-contacting bodies with `mass > MIN_MASS + secrete` periodically deposit conserved structural units into `reefMass[col]` at paid energy cost.
  - Shear + density-dependent erosion returns units back to `bedSediment[col]` (`reefMass` persists only where construction balances erosion; lifeless calcified tanks recover all matter!).
  - **Dynamic seeding flora:** plants ≥ 75% capacity shed conserved `"seed"` motes (`6` mass units) that drift with currents and root on lit `bedSediment >= 2` or `reefMass >= 8` in empty columns (or decay back to `bedSediment` after 400 ticks); `ROOT_REFUGE` removed so grazed-out plants vanish and new gardens colonize changing terrain.
- **Physical feedback (no artificial shelter multipliers):** `reefMass` adds directly to Tidepool `field.drag` (slowing flow inside and downstream) and `field.shade`, plus **size-dependent reef body drag** (`reefFill × frontalDrag`) so large fast predators slow down more inside dense reef pockets than compact small prey.
- **Controls:** `evolve` (`on` + `dynamic`), `ghost` (identical secretion, energy cost, matter debit, and erosion clock into a conserved `ghostReef` ledger with ZERO physical drag/shade/rooting), `static_flora` (Round 7's 30 fixed sites with refuge), and `shuffle` (deposits land in random columns, testing local builder–structure feedback).

## Seat 2: Physics, Conservation & Visual Legibility (Codex Sol 6.1)

- **Exact matter invariant:** `ΣreefMass + ΣseedMass` included in `matter()`; zero builder multipliers; abiotic turnover guaranteed even after total extinction (test a fully calcified lifeless tank for complete nutrient recovery!).
- **Ghost-reef control (`ghost` / `engineering_off`):** Essential so nutrient sequestration is matched identically across arms — immediate refund would confound engineering with nutrient availability!
- **Visual legibility:** Render pale calcified mineral cores beneath living reef surfaces directly from actual `reefMass[col]`, visibly shrinking with erosion, casting real shade, and anchoring newly colonized ribbon gardens!
