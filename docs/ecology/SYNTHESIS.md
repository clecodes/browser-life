# Synthesis — From Shallows to Emergent Ecology (Rounds 0–10)

This report synthesizes a 10-round autonomous artificial-life research programme conducted in `apps/lab/src/{strata,propel,troph,morph,ontogeny,sense,web,engineer,colony,pelagic}/` (`docs/ecology/rounds/01..10/`), starting from the authored aquarium reference **Shallows** (`/shallows/`).

Every round followed the same empirical discipline: live visual observation of the prior world, independent multi-model council critique (Claude Opus 5.5 + Codex Sol 6.1), pre-registered causal controls on unseen seeds, live browser inspection with PNG/MP4 evidence, and an independent read-only Codex Sol 6.1 implementation and statistical audit before committing.

---

## 1. Master Empirical Summary Across All 10 Rounds

Across **~340 held-out confirmation runs** spanning 10 worlds, **exact integer matter conservation held with `0` conservation errors** at every sampled checkpoint and endpoint check.

| Round | World | Unseen Seeds × Modes | Survival | Primary Positive Finding | Primary Negative / Unresolved Finding |
|---:|---|---|---:|---|---|
| 1 | `strata` (`/strata/`) | 16 × 1 (+ 8-seed controls) | 16/16 | Spontaneous 2-guild depth & diet branching (`sil2=0.877`, `depthGap=1,138u`, `dietJSD=0.450` bits); 8/8 common-garden persistence | Benthic floor guild absent; bottom grazing crowded (~280 grazers); original detritus reciprocal assay failed 6/8 |
| 2 | `propel` (`/propel/`) | 12 × 5 (60 runs) | 10/12 (`evolve`) | Stabilizing selection on embodied propulsion muscle (`fin≈2.0`); clean visual density & honest 3D pitch/drag physics | **Multi-gait branching did not emerge** (`kSil=0.263`; 2/12 early crashes); single bottom energy source constrained upper-column niches |
| 3 | `troph` (`/troph/`) | 12 × 3 (36 runs) | 11/12 (`evolve`), 0/12 (`dark`) | **Multi-trophic food web emerged** from finite photons + conserved 3D `N` + predation (`ΔtpGap=+0.61 [+0.31,+0.91]`, `ΔtpSpread=+0.89 [+0.64,+1.08]` vs `no_predation` 88% autotroph monoculture) | `no_predation` collapsed trophic breadth, confirming living predation was required to open the heterotroph niche |
| 4 | `morph` (`/morph/`) | 8 × 4 (32 runs) | 7/8 (`evolve`) | **Strong regional organ compartmentalization** (`ax` vs `lat` L1 = `14.02/16` vs `6.21/16` in `shape_neutral`, `Δ=+7.88 [+6.46,+9.23]`) + modest pure branching-grammar topology–TP coupling (`Δ=-0.115 [-0.245,-0.003]`) | Branching-tree geometry coefficients are effective physical proxies, not continuum fluid-structure integrals |
| 5 | `ontogeny` (`/ontogeny/`) | 8 × 4 (32 runs) | 32/32 | Evolution raised reproductive investment (`inv=5.41/8`, `104` semelparous events/tank) and purged tiny `prop<=4` spores (`1.1%` vs `12.5%` drift) | **0/8 `r+K` coexistence**; **paid metamorphosis actively purged** (`activeMetaFrac=0.133` vs `0.450` in `no_ontogeny`, `Δ=-0.318 [-0.423,-0.182]`) |
| 6 | `sense` (`/sense/`) | 8 × 5 (40 runs) | 40/40 | **8/8 zero-oracle mouth-contact viability** (`pop=316.6` vs `331.5` `omniscient_ref`) after deleting `findNearestTarget()`, light-climb & mid-depth homing | **No demonstrated chemotaxis advantage over blind cruising** (`mirrorReversal=0.419` vs `0.408` unexpressed-weight drift; `Δmeals=-11,499` vs `blind_random`) |
| 7 | `web` (`/web/`) | 8 × 4 (32 runs) | 32/32 | **Local N+exudate release doubled cross-trophic spatial proximity excess** (`+0.146` vs `+0.073` in `exchange_off`, `Δ=+0.073 [+0.006,+0.136]`); zero-oracle predation maintained heterotrophs (`16.6%` vs `0.0%`) | **Active schooling falsified** (`polExcess=+0.156` vs `+0.143` in `social_sensors_off`, `Δ=+0.013 [-0.053,+0.097]`); no population boost from local exchange |
| 8 | `engineer` (`/engineer/`) | 8 × 4 (32 runs) | 32/32 | **24/24 dynamic-flora runs persisted completely plant-free** at `+40.5 [+5.8,+77.5]` higher population (`352.5` vs `312.0` `static_flora`); conserved calcified reef mounds with verified abiotic dissolution | **No adaptive reef secretion above matched `ghost` control** (`0.752` vs `1.158`, `Δ=-0.406 [-0.948,+0.067]`); public-goods free-riding |
| 9 | `colony` (`/colony/`) | 8 × 4 (32 runs) | 32/32 | Transient sharing pairs (`8.1%` of zooids, `22.5k` E & `460` M shared) modestly raised standing biomass (`+41.8 [+12.0,+68.3]`) and population (`+37.5 [+2.9,+69.0]`) | **No major evolutionary transition observed** — solitary forms dominated (`stickProb=1.83` vs `2.03` in `adhesion_off`, `col3Frac=0.002`) |
| 10 | `pelagic` (`/pelagic/`) | 6 × 3 (18 × 60-day runs + 6 common gardens) | 18/18 | **Unified 60-day zero-oracle multi-trophic persistence** (`tpSpread=1.38` vs `0.028` in Day-15 `stasis`, predation `68k` vs `6.3k`); **Day-60 cohort beat Day-15 `98.6% [96.7%,100.0%]` (6/6)** in standardized competition | **Open-endedness above realized-pedigree shadow unresolved** (`A_ex=+689 [-126,+1,443]`; persistent novel excess `+9.5 [-13.2,+31.3]`); raw `A_new` in `stasis` exposed cumulative-window artifact |

---

## 2. What Genuinely Emerged (Reproducible, Control-Backed Findings)

1. **Physical resource gradients + convex trade-offs reliably generate ecological guilds and food webs.** Whenever a single physical budget created opposing gradients (light from above vs dissolved `N` from below in R3/R10) coupled with a convex mechanical payoff (`jaw²` vs toughness, `ax` vs `lat` tissue compartmentalization), clonal undifferentiated founders repeatedly split into stable coexisting niches: sunlit pelagic phototrophs, armored mixotrophs/predators, and benthic scavengers/grazers — even with **100% zero-oracle local mouth-contact feeding** (R7, R10).
2. **Regional morphological division of labour is strongly selected once geometry is coupled to physics.** In R4 (`morph`), separating axial (`ax`) and lateral (`lat`) compartments drove near-maximal functional specialization (`14.02/16` L1 divergence vs `6.21/16` neutral drift): armored structural axes paired with buoyant photosynthetic lateral lobes.
3. **Evolutionary dynamics are self-sustaining without Shallows' authored flora crutch.** In R8 (`engineer`), deleting the `ROOT_REFUGE` floor caused grazers to extirpate all rooted flora in `24/24` tanks, yet the evolved pelagic–benthic community not only survived but increased standing population (`+40.5`). In R10 (`pelagic`), restoring a gentle basal refuge (`10`) allowed dynamic colonizing gardens, living reef mounds, stolon pairs, and multi-trophic mobile creatures to coexist cleanly for 60 full tank days.
4. **Spatial locality alone drives measurable cross-trophic association.** In R7 (`web`), releasing remineralized `N` and donor-debited photosynthetic exudate locally rather than scattering them globally doubled cross-trophic spatial proximity excess (`+0.146` vs `+0.073`), without any partner-recognition or mutualism code.
5. **Post-Day-15 evolution produces strong cumulative competitive gains.** In R10 (`pelagic`), freezing mutation at Day 15 (`stasis`) collapsed trophic spread 50× (`1.38 → 0.028`) and predation 11×, while Day-60 cohorts defeated Day-15 cohorts **98.6% to 1.4%** in 6/6 standardized head-to-head competitions.

---

## 3. What Failed Informatively — And the Common Structural Reason Why

The six informative negatives across the programme are arguably its sharpest scientific contribution because they converge on **four recurring physical principles**:

1. **Costly machinery loses whenever baseline ecology is already easy without it.**
   - **R5 (Metamorphosis):** In a spatially continuous tank where juveniles and adults share the same feeding physics, paying remodeling energy to switch body plans was strictly purged (`0.133` vs `0.450`).
   - **R6 (55-weight chemotaxis):** When autotrophic/mixotrophic foraging and high local food density already sustain `317` organisms via blind cruising across coarse `512u` cells, paying organ upkeep and drag for chemical whiskers yielded no net intake gain (`Δmeals = -11,499`).
2. **Coarse-grid public goods suffer immediate free-rider invasion.**
   - **R8 (Calcified reefs):** A builder paid structural mass and energy to calm flow and add shade inside a `512u³` cell that every nearby non-builder could share freely; natural selection promptly drove `secrete` *below* the matched `ghost` control (`0.752` vs `1.158`).
3. **Uncompensated individual costs block major transitions.**
   - **R9 (Multicellular colonies):** Physical tethers added drag, link energy overhead (`6E`), and shared drag penalties without conferring a super-linear physical advantage (such as size-refuge predation immunity or cooperative filtration), so solitary reproduction (`stickProb=1.83`) remained indistinguishable from neutral drift (`2.03`), even though transient sharing pairs boosted population biomass (`+41.8`).
4. **Naive diversity and activity metrics easily mistake neutral drift or frozen accumulation for open-endedness.**
   - **R7 (Schooling):** Apparent flow-relative alignment (`+0.156`) persisted almost identically when social sensors were disabled (`+0.143`), proving shared environmental/patch cues masqueraded as active schooling.
   - **R10 (Bedau–Packard `A_new`):** Raw `A_new` climbed to `11,046` even in `stasis` (`0` new types after Day 15), and live persistent novel turnover (`122.0`) barely exceeded the realized-pedigree neutral shadow (`112.5`). Without the shadow pedigree and `stasis` instrument check, a standard cumulative activity plot would have produced a false positive for open-endedness.

---

## 4. Methodological Lessons That Paid Dividends Every Round

- **Exact integer matter conservation as a continuous tripwire:** Enforcing zero residual across every pool caught subtle accounting leaks immediately (catabolism energy creation in R1, `shape_shuffled` stale mass geometry in R4, delayed dead-link pruning & pre-severing context updates in R9).
- **Matched non-collapsed controls:** Round 1 taught us that comparing an evolving population against a collapsing control conflates diversification with survival. From Round 3 onward, every ablation was designed so both arms remained viable (`no_predation`, `shape_decoupled`, `blind_random`, `social_sensors_off`, `exchange_off`, `ghost`, `adhesion_off`, `stasis`, realized-pedigree `shadow`).
- **Independent adversarial reviews before every commit:** Running Codex Sol 6.1 read-only audits at every round caught genuine code defects (R4, R9) and repeatedly tightened overclaimed causal wording (R1, R2, R3, R5, R6, R7, R8, R9, R10).
