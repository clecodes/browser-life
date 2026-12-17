# Round 22 Implementation & Scientific Audit (`endo`)

**Auditor:** Codex Sol 6.1 (`gpt-6.1-sol`, `high` reasoning effort, independent read-only review)

## Audit Verdict

- **Accounting & statistics passed:** Both tests passed; all mode means reproduced within `8.9e-16` and all 7 bootstrap CI endpoints and win counts reproduced exactly. No matter-loss path, gut overflow, nesting, ownership asymmetry, ratio/K violation, photon duplication, or sanction asymmetry was found at step boundaries (`0` violations observed at sampled checks).
- **Post-audit patches & qualifications applied:**
  1. **Newborn residents registered in `bodyById` (`apps/lab/src/endo/model.ts`):** Added `bodyById.set(child.id, child)` during the division loop so a host dividing after its resident in the same tick never drops the resident's newborn daughter.
  2. **Reciprocity window reset on vertical transfer (`apps/lab/src/endo/model.ts`):** Reset `res.sentEWin = 0; res.recvNWin = 0` whenever a resident transfers to a daughter host so pair-window reciprocity never blends two distinct host relationships.
  3. **N-transfer cap alignment (`apps/lab/src/endo/model.ts`):** Changed `s.mass < MAX_MASS` to `s.mass < s.genome.divMass` to match `PLAN.md`.
  4. **Genuine host-death fixture (`apps/lab/test/endo.test.ts`):** Fixed the death test so the host validly carries its resident (`9 >= 3*3`) before starving to death (`deaths` increments, host removed, resident survives free with exact matter conserved).
  5. **Wording qualifications (`docs/ecology/rounds/22/RESULTS.md`):** Recorded pre-patch provenance of `results.json`, disclosed `P2a` raw vs size-adjusted distinction and `P2b`'s order-dependent derangement null, framed lower carried occupancy in `evolve` as a hypothesis, and replaced equivalence claims on `massStd` with "no detected difference".
