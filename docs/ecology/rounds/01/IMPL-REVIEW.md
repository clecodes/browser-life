# Round 1 — Independent Implementation, Scientific & Visual Review

Two independent reviewers audited `strata` after the 96-tank confirmation run:
- **Codex GPT-6.1 Sol (High):** Scientific validity, physics/code audit, and experimental methodology.
- **Claude Opus 5.5 (High):** Unaided aquarium visual experience (`day1-clonal.png`, `seed101-day51.png`, `day51-evolve-overlay.png` vs `shallows/day.png`) and council reflection.

## 1. Scientific & Technical Audit Findings (Sol 6.1) + Actions Taken

| Finding | Severity | Action Taken |
|---|---|---|
| **`unstratified` permanently locked all sediment in suspended motes:** bloom decay stopped at `energy=10` while unstratified mineralization required `energy<=4` with settling off → `sediment = 0` and 7,522 unrecyclable motes. | **Critical bug** | **Fixed** in `apps/lab/src/strata/model.ts`: unstratified bloom decays down to `0` and suspended motes mineralize back to sediment at `age >= 220`. Added regression test in `apps/lab/test/strata.test.ts` and re-ran repaired `unstratified` check (recorded in `RESULTS.md`). |
| **Control extinction confounds silhouette comparisons:** `clonal`/`neutral`/`shuffled` collapsed on most seeds, assigning `0` below 10 survivors; pairwise CIs against collapsing controls mix survival/evolutionary rescue with branching. | **Major claim tightening** | Narrowed claims in `RESULTS.md`: primary causal claim against `clonal`/`neutral`/`shuffled` is **evolutionary rescue + adaptive diversification**, while branching sharpness (`+0.227` sil2, `+0.133` bits diet JSD) is cleanly contrasted against the **viable** `linear` response-function control (`pop = 415.6`). |
| **Reciprocal `leaf_only vs bloom_only` assay was post-hoc** after the original router sent pelagic filterers to `detritus_only` on 6/8 seeds; separate monocultures show differential resource performance, not competitive exclusion. | **Major methodological qualification** | Preserved the original router's 6/8 failure in `RESULTS.md`, labeled the `leaf_only vs bloom_only` 8/8 result explicitly as **post-hoc differential resource-regime performance** rather than competitive exclusion. |
| **Buoyancy of `filter` (`-2/unit`) was authored in `bodyDensity`** rather than physically derived; `gut` (+7 density) non-emergence is an accessibility failure under free thrust (`48–145` overpowering `±110` buoyancy). | **Major physics insight** | Re-framed honestly in `RESULTS.md` and promoted to the **core design target of Round 2** (remove free thrust vector; couple locomotion power, drag, and substrate resting directly to embodied body geometry & density!). |
| **Spatial grid scan `±1` cell missed targets within `768u` radius; death relabeled undigested bloom as waste; `neutral` drew mutated anatomy.** | **Code/visual defects** | **All three fixed** in `model.ts` (`±2` cells for `768u`, preserve `bloom` provenance on death expulsion) and `anatomy.ts` / `scene.ts` (gut coloration strictly from currently held gut items; `neutral` mode renders effective `FOUNDER_GENOME`). |

## 2. Unaided Visual Review Findings (Opus 5.5)

- **Strengths:** Within two seconds of looking at `seed101-day51.png` vs `day1-clonal.png` with zero overlays, a viewer clearly sees two distinct morphotypes (pale translucent fin-heavy swimmers in mid-water vs dense gold-barred grazers in the weed beds) and where they live.
- **Defects relative to Shallows:**
  1. **Bottom crowding:** ~280–300 grazers carpet the floor in `seed101-day51.png`, obscuring plants and coral (peak count reached 649 on seed 1 Day 52).
  2. **Identical locomotion posture:** Both guilds move with the exact same heading-locked glide; anatomy changes silhouette/paint but NOT how they move (no hovering, pulsing, or bottom crawling).
  3. **Missing third benthic guild:** Bottom 10% lacks a distinct crawling/scavenging niche like Shallows' sand shrimp.
