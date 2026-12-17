# Phase IV Proposal — WebGPU Kiloday Ecology & Obligate Co-Dependence (Rounds 41+)

Phases I–III (Rounds 0–40) built **41 conserved interactive worlds** with `0` observed conservation errors across ~1,230 held-out runs, achieving breakthroughs in sub-cell chemotaxis (R11), regional morphogenesis (R4), genome streamlining (R18), `1..128` somatic gigantism & **2× colonial gape refuge** (R28), conserved 4-species catalytic stoichiometry (R31), high-turnover reciprocal chemical load escalation (R32), `24/24` cross-arena head-to-head E1-Direct progress (R36), `9×` dispersal-limited spatial differentiation (R39), and 300-day multi-basin biosphere simulation (R38, R40).

Four sharp frontiers now define **Phase IV**:

## 1. WebGPU Compute Kernel (`packages/sim-gpu`) for 1,000–5,000-Day (`50×`) Ensembles
- **Why:** Round 37 proved that JS/V8 flat-SoA hits a `1.234×` ceiling (`313k` body-ticks/s) because the emitter hash, 4-species transport grid, and `exp` irradiance sampling dominate CPU time. Porting Gaia's verified SoA layout to WGSL compute shaders with CPU-GPU bit-parity tests (`packages/sim-gpu/src/golden.ts`) unlocks **1,000–5,000-day (`1M–5M` tick, `1,000+`-generation)** ensembles with `5,000+` simultaneous bodies — where genuine macro-evolutionary radiations, multi-cycle Red Queen sweeps, and slow local adaptation across archipelagos can unfold cleanly.

## 2. True Obligate Auxotrophy to Unlock Holobionts, Cross-Feeding & Ecosystem Engineering
- **Why:** Arc A (R21–R25) and Arc C (R33–R35) proved that as long as a single cell can synthesize all tissue directly from `C0` + sunlight, costly endosymbiosis, biofilm ECM, and signaling cannot outcompete streamlined solo generalists.
- **Next mechanism:** Split conserved biomass synthesis into **two mutually exclusive, thermodynamically conserved stoichiometric pathways** (e.g., light-driven carbon fixation `C0 → C1` vs dark/anoxic nitrogen/mineral reduction `M0 → M1`, where a single cell's internal redox/pH budget cannot run both at full efficiency without oxygen-poisoning its own nitrogenase). That single physical conflict creates an unavoidable metabolic complementarity for endosymbiosis (R22/R23), anoxic benthic biofilms (R24), and molecule-tracked cross-feeding (R31/R36).

## 3. Clean R40 Re-Certification Run (Post-Audit Patched `gaia`) With Matched Volume & Severe-Extinction R38 Calibration
- **Why:** All P1 code defects caught by Sol 6.1 in R40 (`gaia`) — full water/field/motif fork checkpointing, aligned 7-field shadow init, per-graph modularity null `g2M`, strict `0.00` extinction-as-loss tournament scoring, and exact `6^6` empirical bootstrap — are now patched and verified by `gaia.test.ts`. Running a fresh post-patch 12-seed 300-day confirmation with matched 3× volume in `constant_single_basin` (eliminating density confounding) and calibrated `30–45`-day near-darkness impact winters in `paleo` (driving a true `≥60%` mortality bottleneck) will turn our post-audit fixes into clean re-certified benchmarks.

## 4. Open-Ended Functional Program Spaces & Unbounded Novelty Beyond Shadow Drift
- **Why:** Across R10, R20, R36, and R40, live populations repeatedly passed E1 progressive adaptation while scoring below neutral shadows on raw novel-type count because purifying selection narrows occupation in bounded genotype spaces.
- **Next mechanism:** Test **compositional metabolic-behavioral programs** (stack/DAG catalysts + sensorimotor subroutines) scored by *functional interaction niches* that require multi-step ecological construction (where neutral random walks almost never hit viable novel functional phenotypes, inverting the shadow-novelty ceiling cleanly).
