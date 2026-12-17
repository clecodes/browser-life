# Round 19 Implementation & Scientific Audit (`symbio`)

**Auditor:** Codex Sol 6.1 (`gpt-6.1-sol`, `high` reasoning effort, independent read-only review)

## Audit Verdict

- **Accounting & anonymity passed cleanly:** No matter leak, no gut-capacity accounting defect, no transfer energy creation, and no founder/lineage/species identity checks in docking, exchange, or sanctioning. Four-mode 600-tick invariant checks passed, and all reported mode means, all seven bootstrap CIs, and seed `1901`'s full run reproduced within floating-point rounding.
- **Concrete code & control findings addressed:**
  1. **`partner_shuffle` history carryover & distance bound (`apps/lab/src/symbio/model.ts`):** Swapping `bId` previously preserved prior pair `sentE/sentN` counters and allowed swaps up to `280u` (above the `260u` overstretch limit). **Fixed post-audit:** swaps now require `<= 260u` and reset `since = t` and all four `sentE/sentN` counters on both swapped links.
  2. **Same-cell docking boundary miss (`apps/lab/src/symbio/model.ts`):** Docking previously searched only `bodyHead[cell(a)]`, missing eligible pairs within `110u` across a `512u` cell boundary. **Fixed post-audit:** docking now scans the `3×3×3` cell neighborhood.
  3. **Test coverage (`apps/lab/test/symbio.test.ts`):** The original 600-tick test never exercised direct nutrient transfer (`N = 0`). **Fixed post-audit:** added explicit unit tests exercising `nutrientExchanged > 0` with exact matter conservation, cross-cell docking, and `partner_shuffle` history resets.
  4. **Scientific & methodological qualifications applied in `RESULTS.md`:**
     - Recorded provenance explicitly: `evidence/results.json` came from the pre-patch build (before the cross-cell docking and shuffle-counter fixes).
     - Corrected `totalMatter` (`3,920–3,973`, seed-dependent) and reported `0` *observed* errors at 2,400-tick checkpoints and endpoints.
     - Clarified the frozen assay as a 4-day fresh-tank common-garden assay seeding 64 Day-30 genomes (`native` vs `solitary_only`), not in-place tether dissociation.
     - Noted that `exchange_off` disabled sanctions (`0` vs `8,031`), added the omitted `evolve − partner_shuffle` reciprocity contrast (`-0.012 pp [-0.198, +0.225]`), marked `50.0%` control flow defaults as no-data (`—`), qualified untethered `<= 110u` matching caveats, replaced overstated null claims with "no detected difference", and labeled mechanistic explanations (buoyancy-mismatch retention, neutral `exportN`/`sanction`) explicitly as hypotheses.
