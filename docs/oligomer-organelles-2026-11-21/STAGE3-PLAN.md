# Stage 3 Plan: Uncapped Modular Cassette Genome, Matter-Paying Gene Pool & Phage Transduction

**Date:** 2026-11-21  
**Branch / Base:** `organelle-coacervates` (dedicated bit-exact integer WebGPU module `apps/lab/src/oligomer/cassette-kernel.ts`, `cassette-shaders.ts`, `cassette-gpu.ts`)  
**Scope:** Replaces the static 6-motif trait table of Phase B2 / Stage 2 with a **pointer-free, matter-paying 8-cassette modular genome** (`G[6N]`, 0–3 copies per cassette, variable length $L \in [1, 24]$, $4^8 \times 6 = 393{,}216$ distinct phenotypes) plus **phage-mediated horizontal cassette transduction** (`PT[6N]`), **inducible phage sensing** (`SWITCH` cassette), and **Stage 2's persistent reef solid phase** (`R[N]`). Leaves all Phase B2, Stage 1, and Stage 2 kernels and golden pins 100% untouched.

---

## 1. Scientific Question & Open-Ended Complexity Hypothesis

Phase B2 and Stage 2 have only 6 static motif slots with fixed trait assignments; evolution cannot invent new trait combinations, expand/contract genome length, or horizontally recombine functional modules across lineages.

**Stage 3 hypothesis:** Replacing static motif traits with a variable-length, matter-paying modular cassette genome (`G`) riding on conserved wall mass (`W_0..W_5`) plus phage transduction cargo (`PT_0..PT_5`) and reef solid phase (`R`) produces:
1. **Rung 0 (Parity, Conservation & Anti-Bloat):** Exact integer matter conservation (`res === 0n` at every step), bit-for-bit CPU↔WebGPU parity across all golden cases, faithful vertical inheritance across Zwicker fission, and **anti-bloat discipline** (under zero phage and zero reef pressure, matter-paying gene overhead keeps mean genome length $L$ strictly lean near $L \approx 1–2$).
2. **Rung 1 (Adaptive Genome Expansion, Modular Innovation & Transduction, `128×128`, 20,000 steps, 4 seeds/arm):**
   - Under specialist phage + reef ecology (`FULL_ECOLOGY`), mean genome length $L$, distinct cassette genotype richness (`genotypeCount`), and multi-cassette complexity (`meanDistinctCassettes`) expand strictly above the `NO_PHAGE_NO_REEF` anti-bloat control in 4/4 seeds (non-overlapping ranges).
   - `FULL_ECOLOGY` achieves strictly higher living biomass or survival than `FIXED_GENOME` (`mutGene = 0, pTransduce = 0`, locked to minimal starter genome) in 4/4 seeds.
   - **Inducible Sensing (#8 test):** In `FULL_ECOLOGY` vs. `NO_SWITCH_CASSETTE`, the `SWITCH` cassette is actively maintained under phage (`switchCassetteMean > 0.15` vs. `NO_PHAGE_NO_REEF`) and triggers measurable phage-induced antigenic switching.
   - **Horizontal Gene Transfer (#2 test):** Comparing `FULL_ECOLOGY` vs. `NO_TRANSDUCTION` (`pTransduce = 0`) quantifies whether phage-mediated cassette transduction accelerates cumulative novel genotype discovery or multi-cassette recombination.

---

## 2. Exact Integer / Fixed-Point Physics Specification

### 2.1 State Layout (Zero Pointers, 4 Storage Buffers)

Packed `u32` state per step (`27 * N` words in `state` and `state2`; `18 * N` `i32` words in `scratch`):
- `A[N]`: raw monomer (`offA = 0`)
- `F[N]`: light-activated fuel (`offF = N`)
- `W[6N]`: conserved wall biomass across 6 phase-separating surface-antigen slots (`offW = 2N`)
- `P[6N]`: conserved specialist phage across 6 antigen slots (`offP = 8N`)
- `R[N]`: immobile conserved reef solid phase (`offR = 14N`)
- `G[6N]`: packed 8-cassette genome (`offG = 15N`), 4 bits per cassette `c ∈ {0..7}`, copy count `n_c ∈ {0..3}`; strictly `0` whenever `W[i, s] === 0`
- `PT[6N]`: phage transduction cargo (`offPT = 21N`), `0` = empty, `1..8` = carried cassette `c + 1`; strictly `0` whenever `P[i, s] === 0`

Total storage buffers: **4** (`stepBuf`, `state`, `state2`, `scratch`), well below WebGPU's limit of 8.

### 2.2 The 8 Modular Cassettes & Matter-Paying Overhead

For any non-empty genome `g = G[i, s]`, let `n_c = (g >> (c * 4)) & 3` (`0..3`) and genome length `L = sum_{c=0..7} n_c` (`1..24`):

| Cassette `c` | Name | Biophysical Effect | Trade-Off / Cost |
|---|---|---|---|
| `0` | `SYN` | `+n_0 * kSynBonus` to autocatalytic synthesis `kSyn` | Pays `n_0 * kGeneCost` hydrolysis tax |
| `1` | `CALC` | Calcifies `W_s -> R` at `n_1 * kCalcifyUnit` (up to `rCap`) | Biomass diverted to `R` + `kGeneCost` |
| `2` | `BORE` | Mines `R -> F` at `n_2 * kBoreUnit` | Pays `n_2 * kGeneCost` (useless without `R`) |
| `3` | `SHIELD` | Attenuates local phage infection by `shieldK / (shieldK + n_3 * 256)` | Synthesis tax `-n_3 * kShieldSynTax` + `kGeneCost` |
| `4` | `SWITCH` | When `P[i, s] >= senseThresh`, triggers coherent conserved antigen switch `W_s -> W_s'` (`n_4 * pInduceSwitch`) | Constitutive upkeep `n_4 * kSenseCost` + `kGeneCost` |
| `5` | `REPAIR` | Lowers hydrolysis by `n_5 * kRepairBonus` (floored at `kDegMin`) | Synthesis tax `-n_5 * kRepairSynTax` + `kGeneCost` |
| `6` | `HARVEST` | When `f0 < 256`, boosts `kSyn` by `+n_6 * kHarvestBonus` | Pays `n_6 * kGeneCost` (inactive in rich `F`) |
| `7` | `COMPETENCE` | Boosts phage transduction uptake `(1 + n_7 * compMult) * pTransduce` | Pays `n_7 * kGeneCost` |

**Exact integer formulas in Pass 1 (tile `i`, slot `s`):**
- `kDeg_eff = clamp(kDegBaseQ16 + L * kGeneCostQ16 + n_4 * kSenseCostQ16 - n_5 * kRepairBonusQ16, kDegMinQ16, 65536)`
- `kSyn_eff = clamp(kSynBaseQ16 + n_0 * kSynBonusQ16 + (f0 < 256 ? n_6 * kHarvestBonusQ16 : 0) - n_3 * kShieldSynTaxQ16 - n_5 * kRepairSynTaxQ16, 0, 655360)`
- Reef calcification (`W_s -> R`), reef boring (`R -> F`), reef weathering (`R -> A`), and reef infection/diffusion gating (`reefInfectGateK`, `reefPhageGateK`) follow Stage 2's exact integer equations.
- **Phage infection + cassette packaging (Pass 1c):**
  - After applying `reefInfectGateK`, if `n_3 > 0 && shieldGateK > 0`:
    `rateQ16 = floor((rateQ16 * shieldGateK) / (shieldGateK + n_3 * 256))`
  - Whenever lysis produces `dP > 0` and `g != 0` and `hash32(seed, step, i, 540 + s) < pPackageU32`:
    pick the `k`-th present cassette in `g` (`k = hash32(seed, step, i, 550 + s) % presentCount`) and write `PT[base + s] = c + 1`.

### 2.3 Pass 2–4: Conservative Fluxes & Deterministic Majority-Donor Inheritance

- **Pass 2 & Pass 3:** Identical Phase B2 Cahn–Hilliard chemical potential and overflow-safe hi/lo split edge fluxes (`jE`, `jS`).
- **Pass 4:**
  - Exact `W`, `F`, `A`, `P` conservative updates (`R2[i] = R[i]`).
  - **Genome inheritance (`G2[i, s]`):** From the exact nonnegative flux decomposition `wSelf + inW + inE + inN + inS === wNew`, inherit `G2[i, s]` from the donor (`self`, `iW`, `iE`, `iN`, `iS`) contributing the largest positive mass (deterministic tie-break: `self > W > E > N > S`; `0` if `wNew === 0`).
  - **Phage cargo inheritance (`PT2[i, s]`):** Same majority-donor rule over `(pSelf, inW, inE, inN, inS)` (`0` if `pNew === 0`).

### 2.4 Pass 5: Order-Invariant Patch Evolution (Antigen Switch, Inducible `SWITCH`, Vertical Mutation & Phage Transduction)

All three evolutionary operators execute via deterministic priority-resolved neighbor scans (zero order dependence, zero atomics, exact conservation):
1. **Antigen Switching (`r = 3` patch):** Triggered either randomly (`hash < mutMotifU32`) OR inducibly by `SWITCH` (`n_4 > 0 && P[cIdx, domM] >= senseThresh && hash < n_4 * pInduceSwitchU32`). Moves `W[j, domM] -> W[j, newM]` (1-for-1 conserved!) and copies `G[j, domM]` to `G[j, newM]` if `W[j, domM] > W[j, newM]` (or `G[j, newM] === 0`).
2. **Vertical Cassette Mutation (`r = 3` patch, `mutGeneU32`):** On tiles carrying `domM` (`W[j, domM] > 0`), applies the winning center's mutation uniformly to `G[j, domM]`:
   - `op === 0` (**Duplication**): increment random locus `c ∈ 0..7` if `n_c < 3` and `L < maxGenomeLen`.
   - `op === 1` (**Deletion**): decrement a random present locus `c` if `L > 1`.
   - `op === 2` (**Substitution**): decrement a random present locus `c1` and increment a random `c2 != c1` with `n_{c2} < 3`.
3. **Horizontal Phage Transduction (`r = 2` patch, `pTransduceU32`):** When a center tile `cIdx` has `W[cIdx, domM] >= coreMinInt`, `P[cIdx, domM] > 0`, and non-empty `cargo = PT[cIdx, domM] (1..8)`, with probability `min(0xffffffff, pTransduceU32 * (1 + n_7 * compMult))` it inserts `+1` copy of cassette `cargo - 1` into `G[j, domM]` across the `r = 2` patch (if `< 3` and `L < maxGenomeLen`).

---

## 3. Overflow Bounds & Exact Conservation Proof

- Every `u32` multiplication in Pass 1 (`kSyn_eff * c2Q10 <= 655360 * 2304 = 1.51e9 < 2^{31}`, `rateQ16 * shieldGateK <= 62259 * 32768 < 2^{31}`, `eff * reefPhageGateK <= 2^{31} < 2^{32}`) stays strictly inside `u32` bounds; Pass 3 uses the exact hi/lo signed `dW` split proven `i32`-safe across `0..0x3fffffff`.
- **Matter conservation (`res === 0n`):** `G` and `PT` are purely informational arrays; every reaction on `(A, F, W, P, R)` is a 1-for-1 integer transfer or antisymmetric conservative flux, guaranteeing `sum(A + F + R + sum_s W_s + sum_s P_s) === initTotalMatter` at every step.

---

## 4. Pure Observers (`observeCassettes`)

Read-only observer over `(A, F, W, P, R, G, PT, width, height)`:
- `totalLivingW`, `reefMassFraction`
- Biomass-weighted `meanGenomeLength` ($\bar{L}$), `maxGenomeLength`, `meanDistinctCassettes` (mean number of active cassette types per unit biomass)
- `meanCassetteCopies[8]` (biomass-weighted mean copies of each cassette `SYN`, `CALC`, `BORE`, `SHIELD`, `SWITCH`, `REPAIR`, `HARVEST`, `COMPETENCE`)
- `activeGenotypeCount` (distinct non-zero `G` words with mass $\ge 256$), `genotypeHillD1` (Hill $D_1$ over biomass shares of distinct `G` words), `activePhenotypeCount` (distinct `(antigen, G)` pairs)
- `transductionCargoFraction` (fraction of phage `P` mass carrying non-empty `PT > 0`)
- Plus cumulative `seenGenotypes` novelty tracker across censuses in the runner!

---

## 5. Experimental Design: Matched Arms & Stop Gates

### Rung 0 — Parity, Conservation & Anti-Bloat Gate (`48×48`, 4,000 steps, 4 seeds)
- **G3-0a (Parity & Conservation):** 4/4 Stage 3 golden cases (`cassette-inherit-fission`, `cassette-phage-transduce`, `cassette-inducible-switch`, `cassette-bounds-extreme`) pass every-step CPU matter conservation and final-state CPU↔WebGPU bit-for-bit parity with pinned digests (`res === 0n`); `pnpm typecheck`, `deno check`, and vitest green.
- **G3-0b (Anti-Bloat Discipline):** Starting from a viable bloated multi-cassette seed (`L = 5`, `[2,0,0,1,1,0,1,0]`) in `NO_PHAGE_NO_REEF`, matter-paying gene overhead trims mean genome length strictly downward (`finalMeanLength < 3.5` and thriving `lateLivingWMean > 10,000` in 4/4 seeds, `res === 0n`).

### Rung 1 — 5 Matched Arms (`128×128`, WebGPU, 20,000 steps, 4 seeds/arm, starting from minimal `L = 1` `SYN` monoculture!)

| Arm | Phage | Reef (`CALC`/`BORE`) | `mutGene` | `pTransduce` | `SWITCH` Allowed | What It Isolates |
|---|---|---|---|---|---|---|
| **`FULL_ECOLOGY`** | On (`0.42`) | On | On | On | Yes | Full open-ended modular evolution |
| **`NO_TRANSDUCTION`** | On (`0.42`) | On | On | **Off (`0`)** | Yes | Isolates horizontal phage transduction (#2) |
| **`FIXED_GENOME`** | On (`0.42`) | On | **Off (`0`)** | **Off (`0`)** | No | Static minimal-genome baseline |
| **`NO_PHAGE_NO_REEF`** | **Off (`0`)** | **Off** | On | Off | Yes | Anti-bloat control (proves complexity is selected, not mutational drift) |
| **`NO_SWITCH_CASSETTE`** | On (`0.42`) | On | On | On | **Off** | Isolates inducible phage sensing (#8) |

### Pass / Fail Stop Gates (Fixed Before Rung 1)
- **G3-1a (Selected Genome Complexity Above Anti-Bloat & Fixed Baseline):** In 4/4 seeds (non-overlapping ranges), `FULL_ECOLOGY` sustains strictly higher late `meanGenomeLength` and `genotypeHillD1` than `NO_PHAGE_NO_REEF`, with `activeGenotypeCount > 6` (breaking the static 6-motif ceiling!) and `res === 0n`.
- **G3-1b (Functional Advantage of Uncapped Evolution & Sensing/HGT Readout):** In 4/4 seeds, `FULL_ECOLOGY` sustains strictly higher late living biomass `W` (or lower phage extinction risk) than `FIXED_GENOME`, and maintains strictly higher `SWITCH` cassette copy number under phage than `NO_PHAGE_NO_REEF` (plus transparent quantitative comparison of `FULL_ECOLOGY` vs `NO_TRANSDUCTION` and `NO_SWITCH_CASSETTE`).
