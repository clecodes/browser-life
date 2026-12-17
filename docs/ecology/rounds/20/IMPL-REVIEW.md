# Round 20 Implementation & Scientific Audit (`biosphere`)

**Auditor:** Codex Sol 6.1 (`gpt-6.1-sol`, `high` reasoning effort, independent read-only review)

## Audit Verdict

- **Accounting, forcing parity, and statistics passed:** All stored mode means and all 10 paired bootstrap means, CIs, and win counts reproduced exactly from `evidence/results.json`. Independent summation of forcing gave exactly `696,963,852` incident photons across all 18 runs. Source inspection confirmed zero endogenous matter-transfer defects, zero gut-capacity breaches, zero tether-invariant violations, zero shared RNG consumption by shadow genomes, zero shadow influence on physics, independent snapshot copies, disabled tournament mutation, and zero target-direction steering oracles.
- **Code & test hardenings applied post-audit:**
  1. **Tournament snapshot matter insufficiency guard (`apps/lab/src/biosphere/model.ts`):** Added an explicit `if (needMass > 0) throw new Error(...)` guard after withdrawing founder mass from `nutrient`/`bedSediment` so underfunded snapshots can never create matter (confirmed unaffected in recorded runs where resident recycling supplied ample matter).
  2. **Expanded shadow-isolation & stasis-freeze tests (`apps/lab/test/biosphere.test.ts`):** Perturbed every nested field of `ax`, `lat`, `act`, and `w`, compared full physical state (`vx/vy/vz`, `yaw/pitch`, `vyaw/vpitch`, `gut`, `sites`, `snow`, `partners`, `births`, `deaths`, plus positions, masses, energies, genomes, nutrients, sediment), added a unit test verifying the snapshot insufficiency guard throws, and verified `mutationEnabled: false` freezes both expressed and shadow genomes across births.
- **Scientific & methodological qualifications applied in `RESULTS.md`:**
  1. Clarified that E1 tournaments compare Day-60 against Day-15 *within each mode* (not head-to-head Day-60 `evolve` vs Day-60 `stasis`) and Day-60 reconstructed environments differ across modes, so E1 supports an advantage associated with continued mutation without fully excluding environmental mediation or frequency-dependent effects.
  2. Disclosed tournament design details: swapped slot halves used distinct seeds (`+71000` vs `+72000`), strided array sampling (`floor(i*N/32)`), and reconstructed environments (fresh water/heat buffers on restore).
  3. Qualified E2's purifying-selection explanation as a consistent hypothesis rather than demonstrated proof, noting pre-Day-15 shadow divergence, separate exclusion sets, and finite coarse-bin bounds.
  4. Relabeled `43.8/19.0 = 2.3×` as **maximum pedigree depth** (not generational turnover), noted seasonal current/temperature co-variation alongside illumination in `evolve` vs `steady_forcing`, and described integrated subsystems as co-present traits/structures rather than claiming functional flux activity without event tallies.
