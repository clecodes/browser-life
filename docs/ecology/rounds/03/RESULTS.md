# Round 3 Results — Troph (Emergent Metabolism & Trophic Webs)

**Date:** 2026-12-13  
**World:** `apps/lab/src/troph/` (`/troph/`) · **Experiment:** `docs/ecology/rounds/03/experiment.ts` · **Raw data:** `evidence/results.json`

## 1. Summary Verdict

**STRONG POSITIVE RESULT (Emergent Multi-Trophic Food Web Driven by Top-Down Living Predation + Finite Photon/Nutrient Accounting) with one major ecological surprise.**

Starting from **56 clonal generalists** `[photo=3, jaw=3, gut=3, fin=4, vac=3]` with **zero species tags, zero authored buoyancy lift (`vac` is the sole light tissue), exact integer dissolved-nutrient transport across 546 water cells, and finite column-conserved photons with optical armor self-shading**:
- **`dark` sanity gate passed `12/12` (`0` survivors):** Zero hidden energy leaks.
- **Exact matter conservation (`0` errors across all 60 runs):** `ΣN_cell + ΣbedSediment + Σsites + snow + Σ(mass + gut) === TOTAL_MATTER` every check.
- **Top-down living predation causally generated multi-trophic diversification (`evolve` vs viable `no_predation`):**
  - Without living-tissue predation (`no_predation`, `12/12` surviving, `pop = 437.7`), pure autotrophs monopolized the tank (`88%` auto, `tpGap = 0.00`, `tpSpread = 0.01`, `coex = 0/12`).
  - With living-tissue predation (`evolve`, `11/12` surviving, `pop = 259.3`), trophic diversity surged: **`Δ tSil = +0.175 [+0.049, +0.286]`**, **`Δ tpGap = +0.61 [+0.31, +0.91]`**, **`Δ tpSpread = +0.89 [+0.64, +1.08]`**, yielding simultaneous **sunlit pelagic autotrophs (`23%`, `TP ≈ 1.0`) + mobile predators/grazers (`14%`, `TP ≈ 2.1–2.4`) + benthic detritivores (`8%`, `gut ≥ 6`) + mixotrophs** (`7/12` strict auto+hetero coexistence vs `0/12` in `no_predation`)!

---

## 2. Held-Out Confirmation Panel (12 Unseen Seeds `101..112`, `32,640` Ticks Each)

| Condition | Surviving | Mean Pop | Median Gen | `tSil` | `tpGap` | `tpSpread` (`p90−p10`) | Depth Gap | Auto+Het Coex | Auto / Het / Det Share |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **`evolve`** | 11/12 | 259.3 | 37.3 | **0.455** | **0.62** | **0.90** | 860 | **7/12** | **23% / 14% / 8%** |
| `no_predation` | 12/12 | 437.7 | 32.2 | 0.280 | 0.00 | 0.01 | 892 | 0/12 | 88% / 8% / 10% |
| `well_mixed_N` | 12/12 | 307.1 | 43.6 | **0.579** | **0.80** | **0.90** | 815 | **9/12** | **43% / 21% / 12%** |
| `neutral_metab` | 0/12 | 0.0 | 0.0 | 0.000 | 0.00 | 0.00 | 0 | 0/12 | 0% / 0% / 0% |
| `dark` | 0/12 | 0.0 | 0.0 | 0.000 | 0.00 | 0.00 | 0 | 0/12 | 0% / 0% / 0% |

### Paired Bootstrap Differences (`evolve` minus viable controls, 12 unseen seeds, 95% CI)

| Comparison | `Δ tSil` [95% CI] | `Δ tpGap` [95% CI] | `Δ tpSpread` [95% CI] | `Δ Depth Gap` [95% CI] |
|---|---|---|---|---|
| **`evolve − no_predation`** | **+0.175** `[+0.049, +0.286]` | **+0.61** `[+0.31, +0.91]` | **+0.89** `[+0.64, +1.08]` | -32 `[-313, +281]` |
| `evolve − well_mixed_N` | -0.124 `[-0.258, +0.003]` | -0.18 `[-0.58, +0.22]` | +0.01 `[-0.31, +0.30]` | +46 `[-258, +376]` |

*(Note: `neutral_metab` collapsed in `12/12` seeds — evolutionary rescue confound — so causal claims rely strictly on the viable `no_predation` and `well_mixed_N` controls. Common-garden 2-guild assays on seeds `101..106`: `3/5` surviving pairs persisted with strong heritable separation: seed `101` `CG_tpGap = 1.06`, seed `104` `CG_depthGap = 1,933`, seed `106` `CG_tpGap = 1.22`; on seeds `103` and `105` the predator clone starved in the small 24-prey arena.)*

---

## 3. Major Ecological Surprise & Honest Assessment

- **Surprise — `well_mixed_N` strengthened multi-trophic coexistence (`9/12`, `43%` auto / `21%` hetero / `12%` detritivore, `tSil = 0.579`):** Contrary to our prediction that removing the vertical nutrient gradient would erase depth niches, the **top-down photon gradient + optical armor self-shading + `vac` buoyancy** maintained `815u` depth stratification on its own, while richer surface dissolved nutrients lifted pelagic autotroph productivity from `23% → 43%`, supporting BOTH more predators (`21%`) AND more benthic detritivores (`12%`)!
- **Unaided Visual Review (`evidence/seed101-day35.png`, `seed101-day35.mp4`):** Without overlays, three distinct visual guilds are immediately legible across the entire water column: luminous emerald-veined sunlit pelagic phototrophs drifting under sunbeams, barred armored hunters chasing them (coral-rose predation rings at contact), and warm amber benthic detritivores/grazers patrolling the sandy bed.
- **What Remains Supplied (Advancing to Round 4 — Morphogenesis):** All bodies still share ONE fixed 6-station fusiform spine template (`anatomy.ts`) whose proportions are merely scaled by 5 scalar tissue counts. They cannot grow distinct **multi-part body plans, branching appendages, segmented articulated chains, or radial vs bilateral anatomies** whose physical shape *itself* determines hydrodynamics, light capture, and feeding!
