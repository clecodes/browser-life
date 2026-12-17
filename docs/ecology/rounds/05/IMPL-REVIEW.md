# Round 5 Implementation & Scientific Review — `ontogeny` (Codex Sol 6.1)

## Independent Audit Findings

1. **Matter & energy accounting — PASS:** Multi-propagule birth ledger satisfies `M = n·prop + remainder` across iteroparous and semelparous events; packaging overhead is deducted before offspring energy allocation; rounding & caps dissipate energy strictly downward; paid metamorphosis (`tryGrowMass`) requires & debits construction + `2·u` remodeling energy; shrinkage refunds zero remodeling energy; `0` matter errors across all 32 runs.
2. **Reproductive interpretation qualifications (incorporated into `RESULTS.md`):**
   - `inv = 5.41/8`, depletion of `prop <= 4` genotypes (`1.1%` vs `12.5%` neutral drift in `fixed_split`), and `0/8` endpoint `r+K` coexistence are solidly supported.
   - `meanProp` barely differs from neutral `fixed_split` (`7.29` vs `7.27`), and `sdLogProp` compares actual birth masses across different reproductive rules — do NOT claim strategy diversification or broad "directional K-selection" beyond small-propagule depletion & higher investment.
3. **Metamorphosis suppression qualifications:**
   - Independent check reproduced `Δ activeMetaFrac = -0.3179 [-0.4235, -0.1824]` (`0.133` vs `0.450` in `no_ontogeny`) and `Δ metaDist = -2.77 [-4.48, -0.82]`, supporting purifying selection against expressed ontogeny under these rules.
   - Note that `no_ontogeny` disables both juvenile anatomy AND remodeling costs, and `activeMetaFrac` measures the genotype window (`prop < meta <= divMass`).
4. **Baseline trophic drift note:** `both_off` had `0/8` strict autotroph+heterotroph trophic coexistence (because `ontogeny/model.ts` had rewritten uptake/digestion/growth with `divMass + 4` cap vs Round 4's `+2`), so trophic coexistence is NOT attributed to Round 5's mechanisms.
