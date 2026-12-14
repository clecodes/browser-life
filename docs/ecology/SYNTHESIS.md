# Master Synthesis — From Shallows to Emergent Ecology (Rounds 0–20)

This report synthesizes the complete **20-round autonomous artificial-life research programme** conducted across **Phase I** (Rounds 1–10: `strata`, `propel`, `troph`, `morph`, `ontogeny`, `sense`, `web`, `engineer`, `colony`, `pelagic`) and **Phase II** (Rounds 11–20: `plume`, `drift`, `burrow`, `gape`, `larva`, `venom`, `gait`, `devnet`, `symbio`, `biosphere`), starting from the authored aquarium reference **Shallows** (`/shallows/`).

Every single round followed the same empirical pipeline: live visual observation of the prior world, independent multi-model council critique (Claude Opus 5.5 + Codex Sol 6.1), pre-registered causal ablations on unseen seeds, live browser rendering and screenshot archiving, and an independent read-only Codex Sol 6.1 code and statistical audit prior to committing.

---

## 1. Master Empirical Ledger Across All 20 Worlds

Across **~650 held-out confirmation runs** spanning 20 emergent worlds, **exact integer matter conservation held with `0` observed conservation errors** at every audited checkpoint and endpoint.

### Phase I (Rounds 1–10): Zero-Oracle Foundations

| Rd | World | Unseen Runs | Survival | Primary Positive Finding | Primary Negative / Unresolved Finding |
|---:|---|---:|---:|---|---|
| 1 | `strata` | 16 (+ controls) | 16/16 | Spontaneous 2-guild depth & diet branching (`sil2=0.877`, `depthGap=1,138u`, `dietJSD=0.450` bits), 8/8 common-garden persistence | No benthic floor guild; original detritus assay failed 6/8 |
| 2 | `propel` | 60 (12×5) | 10/12 (`evolve`) | Stabilizing selection on embodied propulsion (`fin≈2.0`), honest 3D pitch/drag physics | **Multi-gait branching absent** (`kSil=0.263`); 2/12 early crashes |
| 3 | `troph` | 36 (12×3) | 11/12 (`evolve`), 0/12 (`dark`) | **Multi-trophic food web emerged** (`ΔtpGap=+0.61 [+0.31,+0.91]`, `ΔtpSpread=+0.89 [+0.64,+1.08]` vs `no_predation`) | `no_predation` collapsed to 88% autotroph monoculture |
| 4 | `morph` | 32 (8×4) | 7/8 (`evolve`) | **Strong regional organ compartmentalization** (`ax/lat` L1 `14.02/16` vs `6.21`, `Δ=+7.88 [+6.46,+9.23]`) + modest grammar–TP coupling | Effective geometry coefficients rather than continuum fluid-structure integrals |
| 5 | `ontogeny` | 32 (8×4) | 32/32 | Raised `inv=5.41/8`, purged tiny `prop<=4` spores (`1.1%` vs `12.5%`) | **0/8 `r+K` coexistence**; **paid metamorphosis purged** (`0.133` vs `0.450`, `Δ=-0.318`) |
| 6 | `sense` | 40 (8×5) | 40/40 | **8/8 zero-oracle mouth-contact viability** (`316.6` vs `331.5` omniscient) | **No chemotaxis advantage over blind cruising** (`mirrorReversal=0.419` vs `0.408`) |
| 7 | `web` | 32 (8×4) | 32/32 | Local N+exudate doubled cross-trophic proximity (`+0.146` vs `+0.073`, `Δ=+0.073 [+0.006,+0.136]`); zero-oracle heterotrophs (`16.6%`) | **Active schooling falsified** (`Δpol=+0.013 [-0.053,+0.097]` vs `social_sensors_off`) |
| 8 | `engineer` | 32 (8×4) | 32/32 | **24/24 dynamic-flora runs persisted plant-free** at `+40.5 [+5.8,+77.5]` higher pop | **No adaptive reef secretion above `ghost`** (`0.752` vs `1.158`, public-good free-riding) |
| 9 | `colony` | 32 (8×4) | 32/32 | Transient sharing pairs modestly raised standing biomass (`+41.8 [+12.0,+68.3]`) | **No major transition** (`stickProb=1.83` vs `2.03` neutral, `col3Frac=0.002`) |
| 10 | `pelagic` | 18 (6×3, 60d) | 18/18 | 60-day multi-trophic persistence (`tpSpread=1.38` vs `0.028` `stasis`); Day-60 beat Day-15 `98.6%` (6/6) | `A_ex` (`+689 [-126,+1443]`) unresolved; raw `A_new` in `stasis` (`11,046`) exposed window artifact |

### Phase II (Rounds 11–20): Targeting Every Phase I Bottleneck

| Rd | World | Unseen Runs | Survival | Primary Positive Finding | Primary Negative / Unresolved Finding |
|---:|---|---:|---:|---|---|
| 11 | `plume` | 32 (8×4) | 32/32 | **Breakthrough 8/8 evolved zero-oracle chemotaxis** (`wChemoLR=+1.52`, `Δ=+0.999 [+0.597,+1.421]`, crossed-whisker drop `7/8`, `+6,074` meals, `2.03×` predation) | Confirmed R6's failure was strictly grid scale (`512u` voxels), not zero-oracle locality |
| 12 | `drift` | 32 (8×4) | 32/32 | Verified 400-body KE closure & owner-excluded sub-cell wake physics | **Clean negative on active wake drafting & schooling** (`14.1%` vs `14.7%`, `Δpol=+0.013`, synthetic wake `-0.034 [-0.212,+0.173]`) |
| 13 | `burrow` | 32 (8×4) | 32/32 | Pre-built `static_reef` verified occlusion (`514.8` blocked bites) & storm anchoring (`34.0%`); lifeless dissolution to exact `0` | **Self-built shelter nucleation failed** under erosion/grid/cost (`40.6` endpoint mass, `secrete=1.187` vs `1.200` `ghost_reef`) |
| 14 | `gape` | 32 (8×4) | 32/32 | Projected-width colony resistance worked mechanically (`146.4` resisted bites vs `47.5` `gape_off`, `3.1×`) | **Gape predation did not drive coloniality** (`stickProb=1.946` vs `2.939` `adhesion_off`, `Δ=-0.993`, `col3Frac=1.88%`) |
| 15 | `larva` | 32 (8×4) | 5/8 (`evolve`), 8/8 (`uniform`) | **Cue-gated settlement improved irradiance `+31.87 [+23.68,+42.62]`** (5 surviving pairs); exact per-tick integer photon parity | **Paid metamorphosis still purged** (`Δ_L1=13.39` vs `18.07` `no_ontogeny`; frozen assay `-16.4 [-37.0,+6.8]` vs `adult_only`) |
| 16 | `venom` | 32 (8×4) | 32/32 | Contact-only 8-bit chemistry drove `2,138` spits/run and **suppressed predator `detoxLoad`** (`1.874` vs `2.562`, `Δ=-0.689`, `7/8`) | **No 30-day Red Queen diagonal tracking** (`stdDiagExcess=-0.021` vs `-0.021`, `Δ=-0.001 [-0.127,+0.094]`) |
| 17 | `gait` | 32 (8×4) | 32/32 | Verified seabed-vs-midwater mechanical crossover; **exploratory 8/8 pulse-jet purging** (`0.592` vs `1.943`, meals `2.05×`) | **No multi-gait pelagic/benthic branching** (`sil=0.430` vs `0.422`, `ρ(leg,bed)=+0.066` vs `-0.045`, `meanLeg=2.80` vs `2.92`) |
| 18 | `devnet` | 32 (8×4) | 32/32 | **8/8 adaptive genome streamlining** (`len=1.572` vs `2.000` `fixed_genome` & `2.872` neutral); beat `fixed_genome` `61.8%` (`7/8`, `Δ=+11.8%`) | **No modular neofunctionalized complexification** (`exprDivL1=0.867` vs `3.278`; homogenization `-2.2% [-4.3%,+0.3%]`) |
| 19 | `symbio` | 32 (8×4) | 32/32 | Conserved `E↔N` transfer **rescued `dockAff` above `exchange_off`** (`+0.491 [+0.048,+0.906]`, `7/8`, `22.3%` vs `16.4%` tethered) | **No cross-guild holobiont mutualism** (`dockAff` below `solitary_only` `2.241`, assortative `r=+0.475`, `recip=0.53%`, common-garden `+1.63`) |
| 20 | `biosphere` | 18 (6×3, 60d) + 24 pairs | 18/18 | **E1 passed 6/6:** `evolve` Day-60 beat Day-15 `86.9%` (`+8.90%` > `stasis`) in Day-15 env & `88.5%` (`+9.28%` > `stasis`) in Day-60 env; exact `696,963,852`-photon parity; `stasis` novelty `= 0 [0,0]` | **E2 cleanly failed (`0/6` positive):** live novel bins (`23.3`) stayed below neutral shadow (`38.8`, `Δ=-15.5 [-23.2,-8.0]`, `A_ex=-7,644.5`) |

---

## 2. Five Enduring Discoveries From 20 Rounds of Controlled ALife

1. **Resolution, not locality, was the barrier to evolved sensory behavior (R6 → R11).**
   Deleting every steering oracle in Round 6 proved zero-oracle viability (`40/40`), but `512u` voxel fields erased bilateral gradients across a `100u` animal. Replacing voxel chemistry with sub-cell additive continuous plumes and patchy sunlit shafts in Round 11 (`plume`) produced the programme's cleanest behavioral breakthrough: zero-weight clonal founders reliably evolved signed positive chemotaxis on **8/8 unseen seeds**, dropped sharply under crossed-whisker ablation (`7/8`), and doubled predation (`2.03×`).
2. **Physical resource gradients + convex trade-offs reliably produce trophic webs, morphological compartmentalization, and progressive adaptation (R1, R3, R4, R10, R20).**
   Across Phases I and II, opposing physical gradients (top-down finite photons vs bottom-up conserved dissolved `N`) plus nonlinear mechanical payoffs repeatedly generated multi-trophic webs (`TP 1.0–2.4+`), near-maximal axial/lateral organ specialization (`14.02/16` in R4), and repeatable cumulative adaptation: in Round 20 (`biosphere`), within-mode Day-60 vs Day-15 tournaments showed `stasis` ecological sorting reached `78.0%–79.2%`, while continued post-Day-15 mutation lifted `evolve` a further `+8.90%` to `+9.28%` on **6/6 unseen seeds** in both reconstructed ancestral and modern environments.
3. **Every "hard transition" failed for a concrete, quantifiable economic reason — not lack of genetic variation.**
   Phase II systematically tested five canonical biological transitions by building the exact physics proposed to unlock them, and *every single one* revealed a sharper threshold barrier than textbook intuition predicts:
   - **Collective drafting (R12):** Even with KE-closed owner-excluded sub-cell wake puffs, hydrodynamic drafting savings in 3D open water were smaller than the foraging opportunity cost of chasing neighbors rather than food plumes.
   - **Habitat engineering (R13):** Pre-built micro-shelters blocked `514.8` bites and anchored `34.0%` of bodies during storms, proving the ecological payoff exists — yet individual scattered secretion (`1–5` units per 64 ticks) dissolved or spread before crossing the nucleation threshold (`40.6` endpoint mass).
   - **Gape-limited multicellularity (R14):** Projected colony width tripled bite resistance (`3.1×`), yet tethered movement/drag/energy penalties still outweighed gape refuge against co-evolving predators (`gape 288–315u`).
   - **Paid metamorphosis (R15) & modular complexification (R18):** Under continuous upkeep (`0.005 * len` in R18) or upfront remodeling debits (`R` in R15), natural selection ruthlessly streamlined genomes (`len = 1.572` on `8/8` seeds, beating `fixed_genome` `61.8%`) and selected cue-gated settlement (`+31.87` irradiance) without paying for anatomical remodeling.
   - **Cross-kingdom symbiosis (R19):** Anonymous spring tethers mechanically filtered for *similar* (buoyancy-matched, often kin) partners (`r = +0.475`) rather than dissimilar autotroph–heterotroph partners, so metabolic transfer cushioned tethering cost above `exchange_off` (`+0.491`, `7/8`) without producing obligate holobionts (`recip = 0.53%`).
4. **Selection acts as a funnel in bounded trait spaces — making realized-pedigree neutral shadows indispensable (R10, R20).**
   In Round 20, fixing Round 10's `A_new` instrument artifact drove `stasis` novelty to exact `0 [0, 0]`, while `evolve` produced `23.3` persistent novel bins versus `38.8` for its physically isolated neutral shadow (`Δ = -15.5 [-23.2, -8.0]`, `0/6` positive). Without the shadow control, `23.3` novel bins + `88.5%` Day-60 tournament dominance would look like open-ended evolution; *with* the shadow control, we see clearly that **progressive directional adaptation (`E1`) and shadow-exceeding open-ended novelty (`E2`) are distinct phenomena**, and bounded fixed-dimensional trait spaces deliver the first without the second.
5. **Adversarial controls and read-only audits prevented at least a dozen false positives and subtle accounting bugs.**
   Across 20 rounds, independent Codex Sol 6.1 audits caught catabolism energy creation (R1), stale `shape_shuffled` geometry (R4), delayed dead-stolon pruning (R9), multi-drafter wake KE overspend (R12), prey-bite/catabolism gut-capacity overflow (R14–R18), `partner_shuffle` history carryover & cross-cell docking misses (R19), and underfunded snapshot withdrawal guards (R20) — while matched non-collapsed controls (`no_ontogeny` in R15, `social_sensors_off` in R7/R12, `ghost_reef` in R8/R13, `solitary_only` in R19, `stasis` + `shadow` in R10/R20) repeatedly exposed false-positive traps that naive metrics would have celebrated.
