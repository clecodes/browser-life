# Stage 1 Rung 0 Verification & Stop-Gate Report

**Date:** 2026-11-21  
**Branch:** `organelle-coacervates`  
**Specification:** [`PLAN.md`](./PLAN.md)

---

## 1. Gate G0a — Implementation, Conservation & CPU↔WebGPU Parity: **PASS**

Implemented the Stage 1 integer/fixed-point multi-phase Flory–Huggins organelle extension across:
- `apps/lab/src/oligomer/droplets-kernel.ts` (`OrganelleConfig`, `makeOrganelleChiMatrix`, `defaultOrganelleConfig`, `packKernelParams` bounds & symmetry validation, `organelleMode = 1` branches in Pass 1b, Pass 2, Pass 3 including overflow-safe hi/lo `diffWQ16 * dW` transport, Pass 4 shell-gated phage diffusion, and pure observers `observeOrganelles`, `NestedFissionTracker`, `observeNestedFission`)
- `apps/lab/src/oligomer/droplets-shaders.ts` (384-byte 16-byte-aligned uniform `Params` and line-for-line WGSL mirrors)
- `apps/lab/src/oligomer/droplets-gpu.ts` (96-word uniform buffer packing)
- `apps/lab/test/droplets-kernel.test.ts` (every-step conservation, extreme concentration Pass 3 overflow test, parameter/matrix bounds, shell-gated phage attenuation, `observeOrganelles`, and `observeNestedFission` including re-fusion and post-deadline checks)
- `tests/deno/droplets_gpu_golden.ts` (5 pinned legacy Phase B2 golden cases + 4 pinned organelle golden cases, with every-step CPU matter conservation checks)
- `experiments/oligomer/organelles-gpu-run.ts` (Rung 0 and Rung 1 6-arm WebGPU runner with validated CLI options, complete streaming TSV writes, and enforced stop-gate halt before Rung 1)

All 9 golden cases (5 legacy + 4 organelle, including a single-tile `262144` concentration spike exercising the `diffWQ16 * dW = 2^32` boundary) pass every-step CPU matter conservation (`res = 0n`) and final-state bit-for-bit CPU↔WebGPU parity/conservation (`res = 0n`), and all 5 legacy Phase B2 digests (`f50eda7d`, `12458855`, `a4a45bb1`, `dc5cbed7`, `e07ee103`) remain unchanged.

---

## 2. Gates G0b & G0c — Rung 0 Confirmation Run: **FAIL (Stop Before Rung 1)**

### 2.1 Literal Spec Operating Point (`deno run -A experiments/oligomer/organelles-gpu-run.ts --rung 0`)

Configuration: `48×48`, 4,000 steps, 4 seeds (`1..4`), census every 50 steps, `mobility = 0.008`, `diffW = 0.04`, `B_C = 1.60`, `kappa_C = 0.12`, `B_H = 0.25`, `kappa_H = 0.03`, `chi_CC = chi_HH = 1.50`, `chi_CH = 0.025`, `kPack = 2.0`, `kSyn = [1.05, 0.30]`, `kDeg = 0.060`, `kCross = 1.60`, `kInfect = 0`, `mutMotif = 0`.

- **`SHELL_ONLY_CONTROL`:** 4/4 seeds drop to `mH = 0`, `freeShell = 0` (`shellPass = true`, `res = 0`).
- **`CORE_ONLY_REF`:** 4/4 seeds survive and divide (`core = 1–4`, `mC = 373,752–431,653`, `pur = 1.00`, `res = 0`).
- **`FLAT_CHI`:** 4/4 seeds retain bare cores (`core = 2–3`, `mC ~ 421,070`, `mH = 0`, `nestedFraction = 0.00 <= 0.10`, `res = 0`).
- **`ORGANELLE`:** 4/4 seeds extinguish completely (`core = 0`, `mC = 0`, `mH = 0` by step 1,000, `res = 0`).
- **Verdict:** **G0b FAIL** (`demixPass = false`), **G0c FAIL** (`orgPass = false`).

### 2.2 Exploratory Diagnostic Observations (Not Confirmation Runs)

Ad-hoc WebGPU diagnostic probes (not part of the pinned confirmation suite) explored why the literal operating point failed and whether parameter re-tuning within the existing Stage 1 kernel reaches G0b + G0c:

1. **Convex linear diffusion dominates at Phase B2 defaults (`diffW / mobility = 5.0`):**  
   In Pass 3, `mob * dMu + diffW * dW` adds an effective convex term `+(diffW / mobility) * c = +5.0 * c` to the chemical potential, overwhelming the pure-Core double-well's minimum curvature (`-0.8` at `B_C = 1.60`). Even legacy Phase B2 droplets peak around `W ~ 310–350` (`c ~ 0.30`) rather than the `c_tot = 1.0` (`1024`) tie line used in `PLAN.md` §2.3's analytical spreading calculation.
2. **Passive wetting vs. demixing trade-off on the discrete lattice:**  
   At low `diffW` (`diffW = 0.0001–0.0002`, `mobility = 0.015–0.020`, `kSyn = kDeg = kCross = 0`, `kPack = 3.0–3.5`, `32×32`, 12k–20k steps):
   - Sharp interfaces (`B_C = 3.6, kappa_C = 0.05` -> $\xi_{C,S} = \sqrt{\kappa_C/B_C} \approx 0.12$ tiles) leave a 1-tile empty gap between Core and Shell (`wrap = 0.00`, `pur = 1.00`).
   - Resolved interfaces (`B_C = 1.6–2.5, kappa_C = 0.50–0.60, B_H = 0.15–0.25, kappa_H = 0.05–0.10, chi_CH = 0.04–0.10`) wrap completely (`wrap = 1.00`) but mix the Core interior (`pur = 0.28–0.30`).
   - Intermediate parameters (`B_C = 4.0, kappa_C = 0.35, B_H = 0.10, kappa_H = 0.02–0.08, chi_CH = 0.08–0.12`) produce demixed cores (`C ~ 1020`, `pur = 0.77–0.85`) surrounded by a Shell coat (`H = 559–758` on the far side), though the far-side coat is ~1 tile wide and partially overlaps the `W_C >= 256` core mask (`wrap = 0.42–0.53`).
3. **Active dynamics under lower Damköhler rates (Janus dominance; working hypothesis):**  
   At slower chemistry (`48×48`, 10k–12k steps, `mobility = 0.035, diffW = 0.0003, B_C = 4.0, kappa_C = 0.20, B_H = 0.10–0.35, kappa_H = 0.03–0.07, chi_CH = 0.12–0.15, kPack = 3.5, kSyn_C = 0.28–0.34, kSyn_H = 0.002, kDeg_C = 0.0055–0.006, kDeg_H = 0.0018–0.004, kCross = 0.32–0.44, kLight = 0.012–0.018`), `SHELL_ONLY_CONTROL` drops to `mH = 0` while Core and Shell co-grow across 2–10 droplets with clean core demixing (`pur = 0.86–0.91`, `mx = 0`) and isolated nested organelles (`1/2` to `2/7` nested, `meanWrap` up to `0.71`), but most dividing droplets remain partial/Janus (`nestedFraction` well below G0c's `0.75`).  
   A plausible working hypothesis (to be tested with spatial `F` profiles and controlled ablations rather than assumed proven) is that suppressing light activation `A -> F` inside Shell (`solvQ10 = max(0, 1024 - wSum)`) combined with interfacial `F` consumption via `kCross` creates an asymmetric `F` gradient that biases Cores to grow toward exposed solvent; note that `F` diffusion itself is already uniform and ungated (`phageGateK` gates only `P`).

---

## 3. Stop-Gate Action

Per `PLAN.md` §6 (Gates G0b and G0c), **Rung 1 is not run** on this operating point, and `experiments/oligomer/organelles-gpu-run.ts --rung all` enforces the halt with a non-zero exit code when Rung 0 fails. Any future Stage 1b/Stage 2 revision should test `solvQ10` / `F`-profile ablations and re-specify the default `mobility`/`diffW`/`kDeg` operating point before attempting Rung 1.
