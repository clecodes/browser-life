# Stage 2 Results: Persistent Dead-Matter "Reef" Solid Phase (`R`) & 3-Guild Ecological Ratchet

**Date:** 2026-11-21  
**Branch:** `organelle-coacervates`  
**Plan & Pre-Registered Gates:** [`STAGE2-PLAN.md`](./STAGE2-PLAN.md)  
**Implementation:** `apps/lab/src/oligomer/droplets-kernel.ts`, `apps/lab/src/oligomer/droplets-shaders.ts`, `apps/lab/src/oligomer/droplets-gpu.ts`  
**Verification:** `apps/lab/test/droplets-kernel.test.ts` + `oligomer-droplet-viewer.test.ts` (72/72 PASS), `tests/deno/droplets_gpu_golden.ts` (13/13 pinned PASS, `res = 0`), `experiments/oligomer/reef-gpu-run.ts`

---

## Executive Summary

| Gate | Preset | Verdict | Grounded Evidence (4 seeds, exact integer `res = 0` everywhere) |
|---|---|---|---|
| **G2-0a (Parity & Conservation)** | `spec` | **PASS** | 13/13 CPU↔WebGPU golden cases pass bit-for-bit with pinned digests (5 Phase B2 unchanged + 4 Stage 1 unchanged + 4 new Stage 2: `2c454ced`, `6dbea557`, `4d517f6d`, `ff0fba21`); every-step CPU conservation `res === 0n` and final-state GPU conservation `res === 0n`; 72/72 vitest tests PASS. |
| **G2-0b (Reef Persistence & Anti-Cheat)** | `spec` | **FAIL** *(2/3 sub-criteria PASS; `R > 2%` floor FAIL)* | Exact conservation (`res = 0`), high 1,000-step geological persistence (`pers = 0.74–0.86 > 0.50` in 4/4 seeds), and clean Borer anti-cheat (`Bo = 0% < 15%` in 4/4 seeds), **but** late reef mass settles at `R = 0.8–1.4% < 2.0%` because free-riding Crevice-Dwellers (`D = 99–100%`) displace Builders (`B = 0%`). Note: the `R > 2%` non-triviality floor was implemented in `reef-gpu-run.ts` (and reconciled into `STAGE2-PLAN.md`) and is the sole clause that failed `G2-0b`; `--rung all --preset spec` halted cleanly at the stop gate (`exit code 2`). |
| **G2-1a (Phage-Selected Reef Architecture)** | `strong-shelter` *(exploratory)* | **FAIL** *(exploratory)* | Persistence passes (`pers = 0.55–0.96 >= 0.40`), and **reef sheltering prevents total cohort extinction** (`REEF_PHAGE`: **3/4 surviving** at `t=20,000` with late mean `W = 610k–761k` and terminal `W = 457k–1,178k`, 1/4 extinct [seed 2 hit `W=0` at `t=11,000`], vs `NO_SHELTER_REEF`: **0/4 surviving**, 4/4 extinct by `t=3,500–6,500`), **but** free-riding Dwellers displace Builders (`B = 0%` in all arms, failing the `builderShare` clause) and steady-state `REEF_PHAGE R = 0.1–0.2%` stays below `REEF_NO_PHAGE R = 0.8–0.9%`. |
| **G2-1b (3-Guild Ratchet & Recycling)** | `strong-shelter` *(exploratory)* | **FAIL** *(exploratory)* | Active Borer reef-mining reduces locked reef 3–5× (`REEF_PHAGE R = 0.1–0.2%` vs `NO_BORER_REEF R = 0.5–0.7%`, `recycleOk = true`, 4/4 non-overlapping) and Borers reach `Bo = 21–36%` in the 3 surviving `REEF_PHAGE` seeds (vs `0–9%` in `NO_REEF_PHAGE`), **but** seed 2 went extinct at `t=11,000` (lowering its late-window mean `Bo` to `5.1%`) and Builder displacement caps guild diversity below 2.0 (`gD1 = 0.32–1.58`). |

**Core scientific finding — Genuine Ecological Effects Blocked by a Classic Public-Goods Tragedy of the Commons:**
1. **Geological memory & phage shelter rescue are real and dramatic:** A conserved immobile solid channel `R` creates persistent landscape memory (`pers = 0.74–0.86` at `Δt = 1,000`; `0.55–0.96` at `Δt = 2,000`). In the `strong-shelter` regime, functional reef sheltering (`reefPhageGateK = 16, reefInfectGateK = 16`) shifts survival from **0/4** (`NO_SHELTER_REEF`, all 4 seeds extinct at `t = 3,500–6,500`) to **3/4 surviving** at `t = 20,000` (`REEF_PHAGE`: late mean `W = 610k–761k` and terminal `W = 913,902`, `1,178,384`, `457,273` in seeds 1, 3, 4; seed 2 extinct at `t = 11,000`).
2. **Reef-Borers actively mine and recycle locked reef (`R -> F`):** Turning off Borer mining (`NO_BORER_REEF`) increases locked dead reef by **3–5×** (`0.5–0.7%` vs `0.1–0.2%`, 4/4 non-overlapping). Remarkably, `NO_BORER_REEF` also sustains *higher* living biomass (`W = 846k–977k` vs `REEF_PHAGE 67k–761k`) because intact reef shelter outweighs matter lock-up at `< 1%` reef fraction — meaning Borers act as **shelter-degrading reef parasites** in this regime!
3. **Why Builders are displaced (`B -> 0%`) in both regimes:** Calcification (`W_m -> R`) is modeled as a direct live-growth biomass tax paid privately by Builders (`m = 0, 1`), while the phage-sheltering benefit of `R` is a **pure spatial public good** shared equally by non-paying Crevice-Dwellers (`m = 2, 3`) on and adjacent to the reef. Free-riding Dwellers always outcompete Builders locally, cutting off new reef deposition once the initial Builder pulse is displaced.

---

## 1. Rung 0: Parity, Conservation & Literal `spec` Gate (`G2-0a`, `G2-0b`)

### 1.1 Bit-Exact CPU↔WebGPU Golden Suite (`tests/deno/droplets_gpu_golden.ts`)

All 9 prior Phase B2 + Stage 1 digests remained 100% byte-identical (`f50eda7d`, `12458855`, `a4a45bb1`, `dc5cbed7`, `e07ee103`, `6c7ed313`, `cd8c0ce1`, `d2123d55`, `71e3633d`), and all 4 new Stage 2 reef golden cases passed bit-for-bit with `res === 0n` at every CPU step and at final GPU readback:

| Stage 2 Golden Case | Grid | Steps | Pinned Digest | Every-Step CPU `res` | Final GPU `res` | Result |
|---|---:|---:|---|---:|---:|---|
| `reef-builder-growth` | `48×48` | 400 | `2c454ced` | `0n` | `0n` | **PASS** |
| `reef-3guild-phage` | `48×48` | 400 | `6dbea557` | `0n` | `0n` | **PASS** |
| `reef-organelle-composed` | `32×32` | 300 | `4d517f6d` | `0n` | `0n` | **PASS** |
| `reef-bounds-extreme` | `24×24` | 200 | `ff0fba21` | `0n` | `0n` | **PASS** |

### 1.2 Literal `spec` Rung 0 (`48×48`, 4,000 steps, 4 seeds)

Command: `deno run -A experiments/oligomer/reef-gpu-run.ts --rung all --preset spec --out /tmp/stage2-spec` (exited with status `2` at stop gate `G2-0b`).

| Arm | Seed | Late `R%` | Late `W` | `B%` | `D%` | `Bo%` | `gD1` | `shlt%` | `pers (Δt=1000)` | `res` | Speed |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `REEF_PHAGE` | 1 | 1.2% | 167,890 | 0% | 100% | 0% | 1.02 | 4% | 0.79 | `0` | 1,420 step/s |
| `REEF_PHAGE` | 2 | 1.4% | 279,703 | 0% | 100% | 0% | 1.01 | 4% | 0.74 | `0` | 1,603 step/s |
| `REEF_PHAGE` | 3 | 1.2% | 230,321 | 0% | 99% | 0% | 1.03 | 4% | 0.84 | `0` | 1,656 step/s |
| `REEF_PHAGE` | 4 | 0.8% | 246,409 | 0% | 100% | 0% | 1.01 | 4% | 0.86 | `0` | 1,673 step/s |
| `NO_REEF_NO_PHAGE` | 1 | 0.0% | 354,172 | 53% | 47% | 0% | 2.00 | 0% | n/a | `0` | 1,637 step/s |
| `NO_REEF_NO_PHAGE` | 2 | 0.0% | 353,611 | 48% | 52% | 0% | 2.00 | 0% | n/a | `0` | 1,633 step/s |
| `NO_REEF_NO_PHAGE` | 3 | 0.0% | 351,526 | 53% | 47% | 0% | 2.00 | 0% | n/a | `0` | 1,639 step/s |
| `NO_REEF_NO_PHAGE` | 4 | 0.0% | 353,016 | 50% | 50% | 0% | 2.00 | 0% | n/a | `0` | 1,483 step/s |

**Gate G2-0b verdict (`spec`):** **FAIL** (`conservationOk=true, fullCohort=true, persistencePass=false [R < 2%], borerAntiCheatPass=true`).

---

## 2. Exploratory Follow-On: `strong-shelter` Regime (`128×128`, 20,000 steps, 4 seeds × 5 arms)

To isolate reef phage-sheltering and Borer recycling under stronger phage selection and reduced open-water Borer penalty without altering `spec` defaults or `STAGE2-PLAN.md` gates, we ran the reproducible `--preset strong-shelter` follow-on (`kCalcify=0.006, kBore=0.50, kWeather=0.0002, rCap=768, reefPhageGateK=16, reefInfectGateK=16, reefLightShade=0.15, kSynOverride=[1,1,1,1,0.96,0.96], kInfect=0.40, kDecayP=0.015`).

Commands:
- `deno run -A experiments/oligomer/reef-gpu-run.ts --rung 0 --preset strong-shelter --out /tmp/stage2-strong`
- `deno run -A experiments/oligomer/reef-gpu-run.ts --rung 1 --preset strong-shelter --out /tmp/stage2-strong`

### 2.1 Rung 0 (`strong-shelter`, `48×48`, 4,000 steps)
- `REEF_PHAGE`: `R = 0.5–1.1%` (still `< 2%` due to Builder displacement -> `G2-0b FAIL`), `pers = 0.52–0.97`, `Bo = 0–58%`, `res = 0`.
- `NO_REEF_NO_PHAGE`: `Bo = 0%` in 4/4 seeds (`borerAntiCheatPass = true`), `res = 0`.

### 2.2 Rung 1 (`strong-shelter`, `128×128`, 20,000 steps, late window `t >= 8,000`, ~3,250 steps/s on WebGPU)

| Arm | Seed | Late `R%` | Late `W` | End Status (`t=20000`) | `B%` | `D%` | `Bo%` | `gD1` | `pers (Δt=2000)` | `res` |
|---|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| **`REEF_PHAGE`** | 1 | 0.2% | 761,278 | surviving | 0% | 79% | 21% | 1.57 | 0.55 | `0` |
| **`REEF_PHAGE`** | 2 | 0.1% | 67,198 | **extinct (`t=11000`)** | 0% | 19% | 5% | 0.32 | 0.96 | `0` |
| **`REEF_PHAGE`** | 3 | 0.2% | 728,231 | surviving | 0% | 63% | 36% | 1.58 | 0.57 | `0` |
| **`REEF_PHAGE`** | 4 | 0.2% | 609,937 | surviving | 0% | 72% | 28% | 1.51 | 0.58 | `0` |
| **`NO_REEF_PHAGE`** | 1 | 0.0% | 1,087,672 | surviving | 42% | 49% | 9% | 2.00 | n/a | `0` |
| **`NO_REEF_PHAGE`** | 2 | 0.0% | 1,061,410 | surviving | 40% | 54% | 6% | 1.92 | n/a | `0` |
| **`NO_REEF_PHAGE`** | 3 | 0.0% | 1,033,442 | surviving | 41% | 56% | 3% | 1.70 | n/a | `0` |
| **`NO_REEF_PHAGE`** | 4 | 0.0% | 255,443 | **extinct (`t=12000`)** | 27% | 4% | 0% | 0.44 | n/a | `0` |
| **`NO_SHELTER_REEF`** | 1 | 0.1% | **0** | **extinct (`t=4000`)** | 0% | 0% | 0% | 0.00 | 0.98 | `0` |
| **`NO_SHELTER_REEF`** | 2 | 0.0% | **0** | **extinct (`t=4500`)** | 0% | 0% | 0% | 0.00 | 0.98 | `0` |
| **`NO_SHELTER_REEF`** | 3 | 0.1% | **0** | **extinct (`t=3500`)** | 0% | 0% | 0% | 0.00 | 0.98 | `0` |
| **`NO_SHELTER_REEF`** | 4 | 0.1% | **0** | **extinct (`t=6500`)** | 0% | 0% | 0% | 0.00 | 0.98 | `0` |
| **`REEF_NO_PHAGE`** | 1 | 0.9% | 2,356,775 | surviving | 0% | 99% | 0% | 1.04 | 0.55 | `0` |
| **`REEF_NO_PHAGE`** | 2 | 0.8% | 2,366,387 | surviving | 0% | 99% | 0% | 1.05 | 0.57 | `0` |
| **`REEF_NO_PHAGE`** | 3 | 0.8% | 2,360,383 | surviving | 0% | 99% | 0% | 1.05 | 0.56 | `0` |
| **`REEF_NO_PHAGE`** | 4 | 0.9% | 2,349,520 | surviving | 0% | 99% | 0% | 1.04 | 0.56 | `0` |
| **`NO_BORER_REEF`** | 1 | 0.6% | 884,760 | surviving | 0% | 79% | 20% | 1.67 | 0.76 | `0` |
| **`NO_BORER_REEF`** | 2 | 0.7% | 976,640 | surviving | 0% | 78% | 22% | 1.67 | 0.72 | `0` |
| **`NO_BORER_REEF`** | 3 | 0.5% | 845,913 | surviving | 0% | 84% | 16% | 1.37 | 0.76 | `0` |
| **`NO_BORER_REEF`** | 4 | 0.6% | 862,350 | surviving | 0% | 86% | 14% | 1.49 | 0.76 | `0` |

### 2.3 Why `NO_REEF_PHAGE` Beat `REEF_PHAGE` on Biomass While `NO_SHELTER_REEF` Went Extinct
Notice an informative physical mechanism across the 3 phage arms:
- In `NO_SHELTER_REEF`, Builders paid `kCalcify = 0.006` during early phage establishment without receiving phage shelter, weakening early biomass enough that phage drove all 4 seeds to **total extinction (`W = 0` by `t = 3,500–6,500`)**.
- In `REEF_PHAGE`, the exact same early calcification *with* functional shelter (`GateK = 16`) kept **3/4 seeds surviving to `t = 20,000`** (late mean `W = 610k–761k`, terminal `W = 457k–1,178k`, with seed 2 going extinct later at `t = 11,000`), confirming strong protective reef sheltering.
- In `NO_REEF_PHAGE`, motifs `0,1` never paid `kCalcify`, giving **4** full-strength fast motifs (`m=0,1,2,3`) instead of **2** (`m=2,3`) to run Kill-the-Winner Red Queen cycling — hence higher `W` (`1.03M–1.09M` in the 3 surviving seeds; seed 4 went extinct at `t = 12,000`) and higher `gD1`.

---

## 3. Architectural Takeaway for Future Reef Work

Stage 2 proves that exact integer `R` mechanics work cleanly (~3,250 steps/s, `res = 0`, 13/13 bit-exact) and that spatial reef sheltering and Borer mining both exert strong selective forces, **but** live-growth public-goods calcification is evolutionarily unstable against free-riding Dwellers (Tragedy of the Commons). To sustain permanent, self-renewing Builder reefs in a future Stage 2b, calcification should be coupled to **non-cheatable or private-benefit physics** — e.g., **lysis/hydrolysis-coupled mineralization** (a fraction of lysed wall biomass precipitates into `R` at zero live-growth tax) or **Stage 3's horizontal cassette ecology** (where `CALC` is continuously regenerated by mutation + phage transduction, already sustaining `R = 3.4–4.3%` in Stage 3 Rung 1!).
