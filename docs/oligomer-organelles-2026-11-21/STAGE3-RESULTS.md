# Stage 3 Results: Uncapped Modular Cassette Genomes, Phage Transduction & Inducible Phage Sensing

**Date:** 2026-11-21  
**Branch:** `organelle-coacervates`  
**Plan & Pre-Registered Gates:** [`STAGE3-PLAN.md`](./STAGE3-PLAN.md)  
**Implementation:** `apps/lab/src/oligomer/cassette-kernel.ts`, `apps/lab/src/oligomer/cassette-shaders.ts`, `apps/lab/src/oligomer/cassette-gpu.ts`  
**Verification:** `apps/lab/test/cassette-kernel.test.ts` (7/7 PASS), `tests/deno/cassette_gpu_golden.ts` (4/4 pinned PASS, `res = 0`), `experiments/oligomer/cassette-gpu-run.ts`

---

## Executive Summary

| Gate | Verdict | Grounded Evidence (4 seeds, exact integer `res = 0` everywhere) |
|---|---|---|
| **G3-0a (Parity & Conservation)** | **PASS** | 4/4 Stage 3 CPU↔WebGPU golden cases pass bit-for-bit with pinned digests (`413f65c3`, `5514d5dc`, `76361f5f`, `45d5b7f0`); every-step CPU conservation `res === 0n` and final-state GPU conservation `res === 0n` (including single-tile `262,144` Pass 3 overflow-boundary stress case); 7/7 vitest unit tests PASS. |
| **G3-0b (Anti-Bloat Discipline)** | **PASS** | 4/4 seeds (`48×48`, 4,000 steps) starting from viable bloated `L = 5` (`[2,0,0,1,1,0,1,0]`) in `NO_PHAGE_NO_REEF` stay alive (`W = 19.6k–257.2k`) and trim to `finalMeanLength = 2.14–3.35 < 3.5` (`res = 0`). |
| **G3-1a (Selected Genome Complexity)** | **FAIL** *(2/3 sub-criteria PASS 4/4; `gD1` sub-criterion FAIL)* | `FULL_ECOLOGY` beats `NO_PHAGE_NO_REEF` 4/4 non-overlapping on genome length (`L = 2.71–2.87` vs `1.59–1.76`, **+67%**) and smashes the 6-motif ceiling (`gCnt = 95.7–102.3 >> 6`), **but** `NO_PHAGE_NO_REEF` exhibits higher `gD1` (`23.80–35.89` vs `FULL_ECOLOGY` `8.72–10.03`). |
| **G3-1b (Uncapped Fitness & Inducible Sensing)** | **FAIL** *(biomass sub-criterion PASS 4/4; `SWI` copy-number vs `NO_PHAGE_NO_REEF` FAIL)* | `FULL_ECOLOGY` beats `FIXED_GENOME` 4/4 non-overlapping on living biomass (**`W = 1.95M–2.00M`**, **4/4 surviving**, 0/4 extinct vs **`0–1.37M`**, **1/4 surviving**, **3/4 extinct** at `t=1,500`, `11,500`, `17,500`; +193% mean `W`), **and** beats `NO_SWITCH_CASSETTE` 4/4 non-overlapping (**`W = 1.95M–2.00M`** vs **`1.79M–1.91M`**, +7.3% mean), **but** steady-state `SWITCH` copy number in `FULL_ECOLOGY` (`0.06`) sits below `NO_PHAGE_NO_REEF` (`0.19–0.22`). |

**Directly observed ablation findings (all 4/4 non-overlapping across `128×128`, 20,000-step WebGPU runs):**
1. **Uncapped modular evolution prevents phage extinction:** `FULL_ECOLOGY` sustains `W = 1,970,692` mean biomass (**4/4 surviving**, `0/4` extinct at `t=20,000`) vs `FIXED_GENOME` `W = 672,549` (**1/4 surviving**, **3/4 extinct**: seed 1 at `t=11,500`, seed 2 at `t=17,500`, seed 4 at `t=1,500`; 4/4 non-overlapping on late `W`).
2. **Phage-mediated Horizontal Gene Transfer (`#2`) doubles genome expansion and boosts novelty by +57%:** Comparing `FULL_ECOLOGY` (`pTransduce = 0.0005`) against matched `NO_TRANSDUCTION` (`pTransduce = 0`) yields **4/4 non-overlapping gains on every complexity metric**: mean genome length `L = 2.71–2.87` vs `1.26–1.53` (**+99%**), active genotypes `gCnt = 95.7–102.3` vs `64.3–73.2` (**+43%**), cumulative novel genotypes `273–303` vs `179–193` (**+57%**), and genotype Hill $D_1$ `8.72–10.03` vs `6.05–8.55` (**+26%**).
3. **Enabling the `SWITCH` cassette (`#8`) produces a 4/4 non-overlapping ecosystem-level biomass and diversity gain despite low equilibrium copy number:** `FULL_ECOLOGY` beats `NO_SWITCH_CASSETTE` 4/4 non-overlapping on late living biomass (`1,951,601–1,998,847` vs `1,789,505–1,913,707`, +7.3% mean), active genotype richness (`95.7–102.3` vs `77.6–87.5`), and cumulative novelty (`273–303` vs `228–255`), while maintaining `SWI = 0.06` copies/biomass.
4. **Mechanistic hypotheses & control caveats (not directly measured by census aggregates):**
   - *Hypothesis for `FULL_ECOLOGY` vs `NO_SWITCH_CASSETTE`:* Rare `SWITCH` carriers may transiently seed antigen-switched escape droplets during local phage surges, with descendants subsequently losing the costly `SWITCH` cassette once phage subsides. Note also that `switchEnabled = false` removes `SWITCH` from mutation and transduction eligibility (shrinking the reachable genotype space from 8 to 7 cassette types) rather than isolating induction alone; a future cassette-present, induction-off control (`switchEnabled = true, pInduceSwitch = 0`) plus direct lineage/event tracking would distinguish induction from eligibility effects.
   - *Hypothesis for why `NO_PHAGE_NO_REEF` had higher `gD1` (`23.8–35.9`) and `SWI` (`0.19–0.22`):* Without phage lysis, lower spatial turnover may allow stationary droplets to accumulate neutral mutations across all 6 enabled cassettes (`SHI/SWI/REP/HAR/COM ≈ 0.18–0.29` each), whereas phage turnover in `FULL_ECOLOGY` concentrates mass on high-`SYN` genotypes (`SYN = 2.35–2.51`, other cassettes `0.02–0.08`). Measuring clonal turnover rates directly or adding a non-selective mortality control would test this hypothesis directly.

---

## 1. Pre-Rung-1 Calibration Note (Rung 0 Gate Enforcement)

Before running any 4-seed Rung 1 confirmation, the initial draft parameters (`kDegBase = 0.054, kGeneCost = 0.0045` with `L = 6` bloated seed `[1,0,0,2,1,0,1,1]`) failed `G3-0b` because `kDeg_eff = 0.084` exceeded the `kLight = 0.026` droplet survival cliff (`~0.072`), dissolving all bloated seeds (`W = 0`) before trimming could occur. Calibrating `defaultCassetteKernelConfig()` to `kDegBase = 0.050, kGeneCost = 0.0036, kSynBase = 0.90, kSynBonus = 0.10, kRepairBonus = 0.004, kRepairSynTax = 0.14, shieldGateK = 96, kShieldSynTax = 0.02, kSenseCost = 0.001, senseThresh = 8, pInduceSwitch = 0.06, kInfect = 0.42, kDecayP = 0.015, pTransduce = 0.0005` and seeding Rung 0 with viable bloated `L = 5` (`[2,0,0,1,1,0,1,0]`, single-antigen arena matching Rung 1) restored viable trimming headroom (`L = 1..10`) without altering any Rung 1 gate thresholds.

---

## 2. Rung 0: Parity, Conservation & Anti-Bloat Gate (`G3-0a`, `G3-0b`)

### 2.1 Bit-Exact CPU↔WebGPU Golden Suite (`tests/deno/cassette_gpu_golden.ts`)

| Golden Case | Grid | Steps | Pinned Digest | Every-Step CPU `res` | Final GPU `res` | Result |
|---|---:|---:|---|---:|---:|---|
| `cassette-inherit-fission` | `48×48` | 400 | `413f65c3` | `0n` | `0n` | **PASS** |
| `cassette-phage-transduce` | `48×48` | 400 | `5514d5dc` | `0n` | `0n` | **PASS** |
| `cassette-inducible-switch` | `32×32` | 300 | `76361f5f` | `0n` | `0n` | **PASS** |
| `cassette-bounds-extreme` | `24×24` | 200 | `45d5b7f0` | `0n` | `0n` | **PASS** |

### 2.2 Anti-Bloat Discipline (`ANTI_BLOAT`, `48×48`, 4,000 steps, `L_init = 5.00`)

Command: `deno run -A experiments/oligomer/cassette-gpu-run.ts --rung all --out /tmp/stage3-confirm`

| Seed | Late `W` | Late Mean `L` | Final `L` (`t=4000`) | Peak `L` | Late `gCnt` | Late `gD1` | `res` | Speed |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 257,156 | 2.65 | **2.31** | 9 | 106.2 | 47.59 | `0` | 1,953 step/s |
| 2 | 175,143 | 3.12 | **2.97** | 9 | 106.2 | 60.56 | `0` | 2,070 step/s |
| 3 | 19,585 | 2.93 | **3.35** | 9 | 16.0 | 11.18 | `0` | 2,103 step/s |
| 4 | 182,073 | 2.81 | **2.14** | 8 | 90.7 | 40.76 | `0` | 2,111 step/s |

**Gate G3-0b verdict:** **PASS** (`conservationOk=true, fullCohort=true, antiBloatPass=true`).

---

## 3. Rung 1: 5-Arm Confirmation Suite (`128×128`, 20,000 steps, 4 seeds/arm, late window `t >= 8,000`)

All 20 runs started from a minimal `L = 1` (`SYN = 1`) monoculture and achieved `res = 0` on every census (~500–950 steps/s on WebGPU).

### 3.1 Per-Seed Full Table

| Arm | Seed | Late `W` | Late `R%` | Late `L` (max) | Late `gCnt` | Late `gD1` | Cum. Novel | `SYN` | `CALC` | `BORE` | `SHI` | `SWI` | `REP` | `HAR` | `COM` | `res` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`FULL_ECOLOGY`** | 1 | 1,998,847 | 3.6% | 2.73 (8) | 96.0 | 9.28 | 273 | 2.40 | 0.02 | 0.05 | 0.06 | 0.06 | 0.04 | 0.05 | 0.05 | `0` |
| **`FULL_ECOLOGY`** | 2 | 1,951,601 | 3.7% | 2.71 (8) | 102.3 | 10.03 | 303 | 2.35 | 0.02 | 0.06 | 0.06 | 0.06 | 0.04 | 0.05 | 0.06 | `0` |
| **`FULL_ECOLOGY`** | 3 | 1,965,247 | 3.6% | 2.76 (9) | 95.7 | 8.72 | 302 | 2.43 | 0.02 | 0.05 | 0.06 | 0.06 | 0.03 | 0.05 | 0.06 | `0` |
| **`FULL_ECOLOGY`** | 4 | 1,967,073 | 3.4% | 2.87 (8) | 100.1 | 8.94 | 297 | 2.51 | 0.02 | 0.05 | 0.08 | 0.06 | 0.04 | 0.05 | 0.06 | `0` |
| **`NO_TRANSDUCTION`** | 1 | 1,940,907 | 3.9% | 1.53 (7) | 73.2 | 8.55 | 193 | 1.18 | 0.02 | 0.05 | 0.07 | 0.06 | 0.04 | 0.05 | 0.05 | `0` |
| **`NO_TRANSDUCTION`** | 2 | 1,978,042 | 4.0% | 1.27 (6) | 65.6 | 6.32 | 179 | 0.91 | 0.02 | 0.06 | 0.07 | 0.06 | 0.04 | 0.05 | 0.05 | `0` |
| **`NO_TRANSDUCTION`** | 3 | 1,960,226 | 4.3% | 1.49 (6) | 73.0 | 8.34 | 191 | 1.14 | 0.02 | 0.05 | 0.07 | 0.06 | 0.04 | 0.05 | 0.05 | `0` |
| **`NO_TRANSDUCTION`** | 4 | 1,933,392 | 4.0% | 1.26 (6) | 64.3 | 6.05 | 186 | 0.91 | 0.02 | 0.05 | 0.07 | 0.06 | 0.05 | 0.05 | 0.05 | `0` |
| **`FIXED_GENOME`** | 1 | 298,061 *(ext@11500)* | 0.0% | 0.28 (1) | 0.3 | 0.28 | 1 | 0.28 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | `0` |
| **`FIXED_GENOME`** | 2 | 1,021,477 *(ext@17500)* | 0.0% | 0.76 (1) | 0.8 | 0.76 | 1 | 0.76 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | `0` |
| **`FIXED_GENOME`** | 3 | 1,370,657 | 0.0% | 1.00 (1) | 1.0 | 1.00 | 1 | 1.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | `0` |
| **`FIXED_GENOME`** | 4 | 0 *(ext@1500)* | 0.0% | 0.00 (0) | 0.0 | 0.00 | 1 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | `0` |
| **`NO_PHAGE_NO_REEF`** | 1 | 2,834,931 | 0.0% | 1.59 (7) | 163.6 | 23.80 | 338 | 0.63 | 0.00 | 0.00 | 0.19 | 0.19 | 0.18 | 0.20 | 0.20 | `0` |
| **`NO_PHAGE_NO_REEF`** | 2 | 2,573,774 | 0.0% | 1.76 (8) | 197.1 | 35.89 | 416 | 0.57 | 0.00 | 0.00 | 0.22 | 0.22 | 0.20 | 0.29 | 0.26 | `0` |
| **`NO_PHAGE_NO_REEF`** | 3 | 2,815,060 | 0.0% | 1.60 (9) | 165.4 | 24.43 | 388 | 0.64 | 0.00 | 0.00 | 0.18 | 0.19 | 0.18 | 0.21 | 0.21 | `0` |
| **`NO_PHAGE_NO_REEF`** | 4 | 2,716,518 | 0.0% | 1.69 (9) | 190.6 | 30.88 | 399 | 0.59 | 0.00 | 0.00 | 0.21 | 0.22 | 0.20 | 0.23 | 0.25 | `0` |
| **`NO_SWITCH_CASSETTE`** | 1 | 1,913,707 | 4.0% | 2.77 (9) | 87.0 | 8.24 | 229 | 2.44 | 0.02 | 0.05 | 0.09 | 0.00 | 0.05 | 0.06 | 0.06 | `0` |
| **`NO_SWITCH_CASSETTE`** | 2 | 1,789,505 | 3.2% | 2.89 (8) | 87.5 | 9.31 | 249 | 2.49 | 0.02 | 0.06 | 0.15 | 0.00 | 0.05 | 0.06 | 0.06 | `0` |
| **`NO_SWITCH_CASSETTE`** | 3 | 1,843,188 | 3.7% | 2.57 (8) | 87.5 | 9.58 | 255 | 2.24 | 0.03 | 0.06 | 0.08 | 0.00 | 0.05 | 0.06 | 0.06 | `0` |
| **`NO_SWITCH_CASSETTE`** | 4 | 1,798,754 | 3.6% | 2.91 (8) | 77.6 | 7.08 | 228 | 2.59 | 0.02 | 0.05 | 0.09 | 0.00 | 0.05 | 0.05 | 0.06 | `0` |

### 3.2 Arm-Level Summary (4-Seed Range & Mean)

| Arm | Late `W` (range) | Late `R%` | Late `L` (range) | Late `gCnt` | Late `gD1` | Cum. Novel |
|---|---|---|---|---|---|---|
| **`FULL_ECOLOGY`** | **1.95M–2.00M** (mean 1.97M) | 3.4–3.7% | **2.71–2.87** (mean 2.77) | **95.7–102.3** | **8.72–10.03** | **273–303** |
| **`NO_TRANSDUCTION`** | 1.93M–1.98M (mean 1.95M) | 3.9–4.3% | 1.26–1.53 (mean 1.39) | 64.3–73.2 | 6.05–8.55 | 179–193 |
| **`NO_SWITCH_CASSETTE`** | 1.79M–1.91M (mean 1.84M) | 3.2–4.0% | 2.57–2.91 (mean 2.79) | 77.6–87.5 | 7.08–9.58 | 228–255 |
| **`FIXED_GENOME`** | 0–1.37M (mean 0.67M) | 0.0% | 0.00–1.00 (mean 0.51) | 0.0–1.0 | 0.00–1.00 | 1 |
| **`NO_PHAGE_NO_REEF`** | 2.57M–2.83M (mean 2.74M) | 0.0% | 1.59–1.76 (mean 1.66) | 163.6–197.1 | 23.80–35.89 | 338–416 |

---

## 4. Scientific Interpretation & Next Open Questions

1. **Genuine HGT acceleration (`FULL_ECOLOGY` vs `NO_TRANSDUCTION`)**: Phage packaging + transduction (`pTransduce = 0.0005`) produces the cleanest positive signal in Stage 3 — 4/4 non-overlapping doubling of mean genome length (`2.77` vs `1.39`), +43% active genotype richness (`98.5` vs `69.0`), +57% cumulative novel genotypes (`294` vs `187`), and +26% Hill diversity (`9.24` vs `7.32`), coinciding with elevated `SYN` copy number (`2.42` vs `1.04`). Our working hypothesis (not directly tracked per transfer event by census aggregates) is that transduction accelerates horizontal spread of `SYN` copies and multi-cassette combinations across lineages.
2. **Ecosystem-level effect of `SWITCH` (`FULL_ECOLOGY` vs `NO_SWITCH_CASSETTE`)**: Disabling `SWITCH` (`switchEnabled = false`) drops late living biomass in **4/4 seeds** (`1.79M–1.91M` vs `1.95M–2.00M`), reduces active genotypes (`77.6–87.5` vs `95.7–102.3`), and coincides with elevated `SHIELD` (`0.08–0.15` vs `0.06–0.08`). Unlike `mycelium-r4`'s `TOLL-ONLY` negative result, enabling the phage-sensing switch cassette produces a consistent positive fitness separation at the ecosystem level; isolating induction from mutation-space eligibility via a `switchEnabled = true, pInduceSwitch = 0` control and direct switching-event counters is the natural next diagnostic.
3. **Why `G3-1a`/`G3-1b` did not pass verbatim**: Both failed clauses compared `FULL_ECOLOGY` against `NO_PHAGE_NO_REEF` on metrics (`gD1` and `SWI`) where `NO_PHAGE_NO_REEF` showed higher values (`gD1 = 23.8–35.9`, `SWI = 0.19–0.22`) alongside uniform copy numbers across all 6 enabled cassettes (`0.18–0.29` each). Our working hypothesis is that absence of phage lysis lowers clonal turnover and allows neutral drift across droplets; testing against a matched non-selective turnover control or measuring spatial heterogeneity across light gradients would test that hypothesis cleanly.
