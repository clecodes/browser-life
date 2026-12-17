# Round 31 (`chemnet`) — Observe

## Opening Arc C (Compositional Chemistry, Red Queen & Plasticity — Fixes R16 & R18)
Arc B (R26–R30) widened physical mass to `1..128` (`mass 128` giants, `8/8` gigantism, `7/8` colonial gape refuge in R28!), built exact backward-Euler Stokes+inertial drag (R26), cooperative ciliary filter-pumping (R27), disconnected 3-mesa pelagobenthic life histories (R29), and Reynolds-coupled 4-actuator locomotion (R30). Now **Arc C** attacks Pillar 3 of `docs/ecology/NEXT-PROGRAMME.md`: replacing fixed single-pool nutrient chemistry and 20-gene tables with **conserved-stoichiometry compositional chemistry, high-turnover Red Queen dynamics, honest/deceptive signaling, and evolvable regulatory/neural graphs**.

## Physical gap in `apps/lab/src/plume/model.ts` & `apps/lab/src/venom/model.ts`
In Rounds 1–30, all environmental matter was a single generic integer nutrient `N`, limiting metabolic cross-feeding to one scalar pool. Real ecosystems build **metabolic food webs and syntrophic chains** out of conserved multi-species chemistry where organism A's waste byproduct (`M1` or `M2`) is organism B's high-yield substrate!

## Research question for Round 31 (`chemnet`)
When dissolved environmental matter is partitioned into **4 strictly conserved integer chemical species (`C0` basal mineral + `C1`, `C2`, `C3` organic/secondary metabolites, with `Σ_k C_k + sed + sites + snow + bodies + guts === TOTAL_MATTER` exact every tick)** and each organism evolves a **heritable catalytic reaction pathway `(inSpecies -> outSpecies, rate)`** paying continuous enzyme upkeep, does **emergent multi-species syntrophic cross-feeding** (elevated chemical diversity, cross-lineage reciprocal metabolite exchange, and coexistence of distinct catalytic guilds) evolve above `single_pool` (all dissolved species collapsed to `C0`), `catalysis_off` (enzymes pay upkeep, reactions disabled), and `well_mixed_chem` (spatial metabolite plumes homogenized globally each tick) controls?
