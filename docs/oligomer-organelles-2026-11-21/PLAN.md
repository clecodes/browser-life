# Stage 1 Plan: Multi-Phase Flory–Huggins Organelles (Core–Shell Coacervates)

**Date:** 2026-11-21  
**Branch / Base:** `organelle-coacervates` from `origin/main` (`e8e06c18`, PR #180)  
**Status:** Specification only — no kernel edits, no simulations run yet.  
**Scope:** Minimal, falsifiable Stage 1 extension of the Phase B2 bit-exact integer WebGPU droplet+phage kernel (`apps/lab/src/oligomer/droplets-kernel.ts`, `droplets-shaders.ts`). All `RULE_VERSION 1` physics and all 5 existing Phase B2 golden digests remain byte-identical when `organelle` options are omitted.

---

## 1. Scientific Question & Why This Test

Phase B2 (`docs/oligomer-2026-11-20/PHASE-B2-GPU.md`) demonstrated pointer-free self-dividing droplets and 4/4 non-overlapping Kill-the-Winner Red Queen separation (`PHAGE` vs. `NO_PHAGE`, `SINGLE_WALL`, `NEUTRAL_PHAGE`) at 1,500–2,800 steps/s with `res = 0`. However, its evolvable state is a **flat 6-state motif ring** (`W_0..W_5`) with uniform scalar repulsion (`chi = 1.5`), so it cycles without building nested or multi-part organization.

Earlier multicellularity attempts (`RULE_VERSION 1` `adhesion`, `mycelium3d` `bonds`, `vesicle-thread` Stage 4 `ties`/`glue`) tried to assemble higher-level units by attaching *identical* cells externally and stalled in drift or generalist collapse.

**Stage 1 hypothesis:** Replacing Phase B2's uniform scalar phase-separation parameters with an asymmetric **multi-phase Flory–Huggins interaction matrix** (3 high-tension, phage-vulnerable **Core** motifs + 3 low-tension, phage-gating **Shell/surfactant** motifs that require Core cross-catalysis to grow) produces:
1. **Rung 0 (Biophysics & Composite Division):** Spontaneous pointer-free assembly of **core–shell composite droplets** (strictly demixed core wrapped by a shell coat) that **inherit nesting across spontaneous Zwicker fission**, with exact integer conservation (`res = 0`) and bit-exact CPU↔WebGPU parity.
2. **Rung 1 (Selective Advantage & De Novo Emergence):** Under obligate phage (`P_0..P_5`), spatially nested core–shell droplets outperform flat-$\chi$ (unwrapped) and ungated-shell controls, increase shell investment specifically under phage pressure, and can emerge *de novo* from a bare-core monoculture via existing conserved motif isomerization (`mutMotif`).

---

## 2. Exact Integer / Fixed-Point Physics Specification

### 2.1 State Layout (Zero New Storage Buffers)

The 14-channel per-tile state layout is **unchanged**:
- `A[N]`, `F[N]`, `W[6*N]`, `P[6*N]` (all `u32`, `KERNEL_SCALE = 1024` = Q10).
- Storage buffer count remains **4** (`stepBuf`, `state`, `state2`, `scratch`), well below WebGPU's universal limit of 8.
- Motifs are partitioned by `coreCount` (default `3`, legal range `1..5`):
  - **Core motifs:** $m \in C = \{0, \dots, \text{coreCount}-1\}$
  - **Shell motifs:** $m \in H = \{\text{coreCount}, \dots, 5\}$

### 2.2 Backward-Compatible Opt-In Configuration

Add an optional `organelle?: OrganelleConfig` field to `DropletKernelConfig` (absent in `defaultDropletKernelConfig()`). When `organelle` is undefined (`organelleMode = 0` in WGSL `Params`), every pass executes the exact existing Phase B2 code path and preserves all 5 pinned golden digests (`f50eda7d`, `12458855`, `a4a45bb1`, `dc5cbed7`, `e07ee103`).

```ts
export interface OrganelleConfig {
  readonly coreCount: number;                 // integer in 1..5 (default 3)
  readonly bulkB: readonly number[];          // length 6, each in [0, 4.0]
  readonly kappa: readonly number[];          // length 6, each in [0, 2.0]
  readonly chiMatrix: readonly number[];      // length 36 (row-major 6x6), symmetric, diag=0, entries in [0, 4.0]
  readonly kPack: number;                     // overpacking penalty above cTot=1, in [0, 4.0]
  readonly kSyn: readonly number[];           // length 6, each in [0, 10.0]
  readonly kDeg: readonly number[];           // length 6, each in [0, 1.0]
  readonly kCross: number;                    // core->shell interfacial cross-catalysis, in [0, 10.0]
  readonly phageGateK: number;                // shell phage-diffusion gate in Q10 (0 = off, else integer 1..32768)
}
```

WGSL uniform `Params` appends `organelleMode`, `coreCount`, `kPackQ16`, `kCrossQ16`, `phageGateK`, four `array<vec4<u32>, 2>` vectors (`bulkBVec`, `kappa6Vec`, `kSynVec`, `kDegVec`), and `chiMat: array<vec4<u32>, 9>` (~384 bytes total, 16-byte aligned).

### 2.3 Pass 2: Multi-Phase Flory–Huggins Chemical Potential (`organelleMode = 1`)

To produce **complete wetting** (core enclosed by shell, spreading coefficient $S = \gamma_{C,S} - (\gamma_{H,S} + \gamma_{C,H}) > 0$) while preserving exact bulk equilibrium at $c_{\text{tot}} \in \{0, 1\}$ and bulk Core–Shell immiscibility, define the free-energy density:

$$f(c_0,\dots,c_5) = \frac{1}{2}\left(\sum_{j=0}^{5} B_j c_j\right) c_{\text{tot}}(1 - c_{\text{tot}})^2 \mathbf{1}_{c_{\text{tot}} < 1} + \frac{k_{\text{pack}}}{2}\max(0, c_{\text{tot}} - 1)^2 + \sum_{m < k} \chi_{mk} c_m c_k + \frac{1}{2}\sum_{m=0}^5 \kappa_m |\nabla c_m|^2$$

where $c_{\text{tot}} = \sum_{j=0}^{5} c_j$.

**Analytical verification of the three interfaces:**
1. **Pure Core–Water ($c_C = s, c_{\text{tot}} = s$):** $f = \frac{B_C}{2} s^2(1-s)^2 \implies \gamma_{C,S} = \frac{1}{6}\sqrt{\kappa_C B_C}$.
2. **Pure Shell–Water ($c_H = s, c_{\text{tot}} = s$):** $f = \frac{B_H}{2} s^2(1-s)^2 \implies \gamma_{H,S} = \frac{1}{6}\sqrt{\kappa_H B_H}$.
3. **Core–Shell ($c_C = s, c_H = 1-s \implies c_{\text{tot}} = 1$):** The well term is identically zero along the tie line, leaving $f = \chi_{CH} s(1-s) \implies \gamma_{C,H} = \frac{\pi}{8}\sqrt{2(\kappa_C + \kappa_H)\chi_{CH}}$.
4. **Operating point check** ($B_C = 1.60, \kappa_C = 0.12$; $B_H = 0.25, \kappa_H = 0.03$; $\chi_{CC} = \chi_{HH} = 1.50$; $\chi_{CH} = 0.025$; $k_{\text{pack}} = 2.0$):
   - $\gamma_{C,S} = 0.0730$, $\gamma_{H,S} = 0.0144$, $\gamma_{C,H} = 0.0340$
   - $\gamma_{H,S} + \gamma_{C,H} = 0.0484 < 0.0730 = \gamma_{C,S}$ $\implies$ **strictly positive spreading ($S = +0.0246$, +51% margin)**.
   - Bulk Core–Shell immiscibility: at $(c_C, c_H) = (0.5, 0.5)$, $\chi_{CH} > 0$ drives spinodal demixing into pure core and pure shell; at $(c_C, c_H) = (1, 1)$, $k_{\text{pack}} = 2.0$ forbids overlap.
   - At a Core–Water interface ($c_C = 0.5, c_H \to 0$), $\mu_H < 0$ actively pulls Shell to coat the Core perimeter.

**Exact fixed-point integer discretization of $\mu_m = \partial f / \partial c_m$ (signed `i32`, Q10):**
Let `cTot = sum_{j=0..5} W[base + j]` and `cTotCap = min(cTot, 4096)`.
- **If `cTotCap < 1024`:**
  - Every `W[base + j] < 1024`, so compute:
    - `bBarQ16 = sum_{j=0..5} ((W[base + j] * bulkBQ16[j]) >> 10)`
    - `oneMinus = 1024 - cTotCap`
    - `u1 = (cTotCap * oneMinus) >> 10`
    - `f1Q10 = (u1 * oneMinus) >> 10`
    - `f2Q10 = (oneMinus * (1024 - 3 * cTotCap)) >> 10`
    - `term1 = (i32(bulkBQ16[m]) * f1Q10) >> 17`
    - `term2 = (i32(bBarQ16) * f2Q10) >> 17`
    - `bulkTerm = term1 + term2`
- **Else (`cTotCap >= 1024`):**
  - `bulkTerm = (i32(kPackQ16) * (cTotCap - 1024)) >> 16`
- **Pairwise Flory–Huggins repulsion:**
  - `chiTerm = sum_{k != m} ((i32(chiQ16[m * 6 + k]) * min(W[base + k], 2048)) >> 16)`
- **Isotropic 9-point gradient penalty:**
  - Identical `lapClamped` in `[-65536, 65536]` as Phase B2, using per-motif `kappa6Q16[m]`:
  - `lapTerm = (i32(kappa6Q16[m]) * lapClamped) >> 16`
- **Output:** `mu[base + m] = bulkTerm + chiTerm - lapTerm`.

*(Note: At `cTotCap = 1024`, both branches equal `0`, so `bulkTerm` is continuous across `cTot = 1.0`. For any single pure motif with `c_m = cTot < 1024`, `term1 + term2` reduces algebraically to `B_m * c * (1 - c) * (1 - 2c)`, matching Phase B2's exact double-well.)*

### 2.4 Pass 1b: Metabolic Complementarity (Core Engine + Core-Assisted Shell Synthesis)

To prevent Shell motifs from collapsing the ecology into a single-phase phage-resistant generalist:
- **Core motifs** ($m < \text{coreCount}$): standard self-catalysis `kSyn[m]` (default `1.05`, `kDeg[m] = 0.060`), identical to Phase B2.
- **Shell motifs** ($m \ge \text{coreCount}$): **sub-critical self-catalysis** `kSyn[m]` (default `0.30`, `kDeg[m] = 0.060`, calibrated so bare Shell droplets dissolve or fail to expand alone) plus **interfacial Core cross-catalysis** `kCross` (default `1.60`):
  - Let `wCore0 = min(1536, sum_{c < coreCount} wm0[c])` (pre-hydrolysis local core mass) and `cH = min(1536, wm0[h])`.
  - `selfQ10 = (cH * cH) >> 10`
  - `crossQ10 = (cH * wCore0) >> 10`
  - `rateQ16 = ((kSynQ16[h] * selfQ10) >> 10) + ((kCrossQ16 * crossQ10) >> 10)`
  - `clampedRate = min(65536, rateQ16)`
  - Demand `demQ8` then enters Phase B2's exact symmetric `f0` competition loop (so `sum(dFW) <= f0` identically).
- **Physical meaning:** Because Cahn-Hilliard interfaces have width ~1.5–3 tiles, `wCore0 > 0` and `cH > 0` coexist right at the Core–Shell boundary, fueling a finite-thickness Shell coat that tracks Core growth and cannot survive as a standalone bare-Shell cheat.

### 2.5 Pass 4: Shell-Gated Phage Diffusion (Physical Shielding, Zero Extra Buffers)

When `phageGateK > 0`, phage mobility out of a tile is attenuated by local Shell density $W_H(i) = \sum_{h = \text{coreCount}}^{5} W_h(i)$ (using the pre-Pass-4 `state` buffer):

$$\text{effDiffPQ16}(i) = \left\lfloor \frac{\text{diffPQ16} \cdot \text{phageGateK}}{\text{phageGateK} + \min(W_H(i), 2^{24}-1)} \right\rfloor$$

- Tile `i` uses `effDiffPQ16(i)` for `diffOut`, and each of its 4 neighbors pulls `diffSend(..., effDiffPQ16(i), ...)`.
- **Shielding physics:** In open water ($W_H = 0$), phage diffuses at full `diffP = 0.22` (decay length $\ell \approx 3.3$ tiles). Inside a Shell coat ($W_H \approx 1024$, `phageGateK = 128`), $D_{\text{eff}} \approx 0.0244$ ($\ell \approx 1.1$ tiles), so incoming core-targeting phage `P_c` stalls in the coat and decays back to monomer `A` (`kDecayP = 0.020`) before reaching the Core interior — while outer Shell motifs remain exposed to their own cognate phages `P_h` (preserving Red Queen turnover across both layers).

### 2.6 Pass 3 & Pass 5

- **Pass 3 (`pass3_flux`):** Identical edge-flux formula; in `organelleMode = 1`, `packKernelParams` additionally enforces `mobility <= 0.125` and clamps `dMu` to `[-65535, 65535]` (proving `i32` safety across the entire validated parameter range).
- **Pass 5 (`pass5_mut_motif_copy`):** **Unchanged** from Phase B2 (`r = 3` priority-resolved 1-for-1 isomerization across all 6 motifs). This allows both intra-class Red Queen switching *and* de novo emergence of Shell motifs from a bare-Core seed (`init = core-only`).

---

## 3. Arithmetic Overflow Bounds & Zero-Residual Conservation Proof

### 3.1 Strict `u32` / `i32` Bounds (All Enforced in `packKernelParams`)

| Operation | Operand Bounds | Worst-Case Product / Sum | Safety Margin |
|---|---|---|---|
| `bBarQ16` (`cTotCap < 1024`) | `W[j] < 1024`, `bulkBQ16[j] <= 262144` | `sum <= 262144` | $< 2^{19}$ (`u32`/`i32` safe) |
| `term1` (`bulkBQ16[m] * f1Q10`) | `<= 262144`, `f1Q10 in [0, 152]` | `<= 39,845,888` | $< 2^{26} \ll 2^{31}$ |
| `term2` (`bBarQ16 * f2Q10`) | `<= 262144`, `f2Q10 in [-2048, 1024]` | `|prod| <= 536,870,912` | $\le 2^{29} < 2^{31}$ |
| `pack` (`kPackQ16 * (cTotCap - 1024)`) | `<= 262144`, `<= 3072` | `<= 805,306,368` | $< 2^{30} < 2^{31}$ |
| `chiTerm` per `k` | `<= 262144`, `ck <= 2048` | `<= 536,870,912`; sum $\le 40,960$ | $\le 2^{29} < 2^{31}$ |
| `lapTerm` (`kappa6Q16[m] * lapClamped`) | `kappa <= 2.0` (`<= 21846`), `|lap| <= 65536` | `|prod| <= 1,431,700,480` | $< 2^{31}$ (tightened from Phase B2's `4.0`) |
| `pass3` `mobQ16 * dMu` | `mobility <= 0.125` (`<= 8192`), `|dMu| <= 65535` | `|prod| <= 536,862,720` | $< 2^{29} < 2^{31}$ |
| `pass1b` `kCrossQ16 * crossQ10` | `kCross <= 10` (`<= 655360`), `crossQ10 <= 2304` | `<= 1,509,949,440` | $< 2^{31}$ (`u32` safe) |
| `pass4` `diffPQ16 * phageGateK` | `<= 65536`, `phageGateK <= 32768` | `<= 2,147,483,648` | $\le 2^{31} < 2^{32}$ (`u32` safe) |

### 3.2 Exact Matter Conservation Proof (`res === 0n`)

Every modified pass preserves $\sum_i (A_i + F_i + \sum_m W_{i,m} + \sum_m P_{i,m})$ identically:
1. **Pass 1b:** Cross-catalysis only alters `synDem[h]`; actual synthesis `dFW` is still subtracted from `f` and added to `W[base + h]` with `dFW <= fLeft`.
2. **Pass 2–3:** Changing `mu` only changes edge fluxes `jE`, `jS`, which remain clamped to `[-(W_nb >> 2), +(W_i >> 2)]` and are added/subtracted antisymmetrically in Pass 4 (`W2 >= 0` guaranteed; net sum of flux divergences $= 0$).
3. **Pass 4 (`P` diffusion):** Because `effDiffPQ16(i)` is a pure function of tile `i`'s pre-Pass-4 `W_H(i)`, tile `i` subtracts `diffOut(p0, effDiffPQ16(i), rnd)` while its 4 neighbors receive `diffSend(p0, effDiffPQ16(i), rnd, dir)` for `dir = 0, 1, 2, 3`. By the exact identity $\sum_{d=0}^3 \text{diffSend}(v, r, \text{rnd}, d) \equiv \text{diffOut}(v, r, \text{rnd})$, every quantum leaving `i` arrives at exactly one neighbor.

---

## 4. Pure Observers (Nesting, Purity & Composite Division)

All observers are read-only functions over plain `(A, F, W, P)` snapshots (never mutating physics):

1. **`observeOrganelles(W, width, height, coreCount = 3)`:**
   - Finds all 4-connected **Core components** ($W_C(i) \ge 256$, area $\ge 3$).
   - For each Core component $k$:
     - **Perimeter wrap fraction `wrap(k)`:** Fraction of tiles in the 8-connected exterior boundary $\partial_1(k)$ that have $W_H \ge 180$ (or a 2-tile radial shell halo if needed; fixed before Rung 1 runs).
     - **Core demixing purity `corePurity(k)`:** Mean $W_C / (W_C + W_H)$ across interior tiles of $k$ (tiles whose 4-neighbors are all in $k$, or all tiles if no interior).
   - **Classifications:**
     - **Nested Core–Shell Organelle:** `wrap(k) >= 0.70` **and** `corePurity(k) >= 0.75` (rules out homogeneously mixed 50/50 mush!).
     - **Partial / Janus:** `0.20 <= wrap(k) < 0.70` and `corePurity(k) >= 0.75`.
     - **Bare Core:** `wrap(k) < 0.20`.
     - **Mixed Artifact:** `corePurity(k) < 0.75` (failure diagnostic: indicates broken demixing).
     - **Free Shell Droplet:** 4-connected $W_H \ge 256$ component (area $\ge 3$) whose $\partial_1$ touches zero Core tiles.
   - Summary metrics: `nestedCount`, `nestedFraction = nestedCount / coreCountTotal`, `meanWrap`, `meanCorePurity`, `freeShellCount`, `compositePairEntropy` (Hill $D_1$ over dominant `(core_m, shell_h)` pairs among nested organelles, up to $3 \times 3 = 9$ states).

2. **`observeNestedFission` (Operational Continuity Tracker, Rung 0 & Rung 1):**
   - Tracks Core components across 50-step snapshots by tile-overlap matching (explicitly labeled as an operational topological observer, following the repo's foundations-reset discipline).
   - A **parent fission** occurs when one tracked Core component splits into two disjoint Core components (each area $\ge 3$) overlapping the parent's prior mask.
   - **Composite Fission Fidelity:** Fraction of fissions from a wrapped parent (`wrap >= 0.70`) where **both** daughters independently achieve `wrap >= 0.70` and `corePurity >= 0.75` within 500 steps of the split (without re-fusing).

---

## 5. Experimental Design: Matched Arms & Controls

### Rung 0 — Biophysics, Parity & Inherited Nesting (CPU + WebGPU, Fast Gate)

1. **Golden & Conservation Suite (`tests/deno/droplets_gpu_golden.ts` + `apps/lab/test/droplets-kernel.test.ts`):**
   - All 5 existing Phase B2 golden cases must retain their exact digests (`res = 0`).
   - Add 4 new organelle golden cases (CPU↔WebGPU bit-exact, `res = 0`):
     - `organelle-wrap-assembly` (`48×48`, 500 steps, Core + adjacent Shell → wraps).
     - `organelle-phage-shield` (`48×48`, 500 steps, wrapped vs. bare Core under `P_0`).
     - `organelle-flat-chi-control` (`48×48`, 500 steps, symmetric $\chi$, no wrapping).
     - `organelle-bounds-extreme` (`24×24`, 200 steps, near-max `bulkB`, `kappa`, `chi`, `kPack`, `kCross`, `phageGateK` — zero `i32`/`u32` wrap).
2. **Single-Droplet Composite Fission Test (`48×48`, 4 seeds, 4,000 steps, `NO_PHAGE`, `mutMotif = 0`):**
   - Seed 1 Core (`m=0`, $r=3$) beside 1 Shell crescent/patch (`m=3`).
   - Compare **Structured $\chi_{ab}$ (`ORGANELLE`)** vs. **`FLAT_CHI`** (same `kSyn`, `kCross`, but flat $B_m = 0.30, \kappa_m = 0.06, \chi_{mk} = 1.5$).

### Rung 1 — Selective Advantage & De Novo Emergence (`128×128`, WebGPU, 20,000 steps, 4 seeds/arm)

Five matched arms (identical `initMatterPerTile = 1024`, identical seeds `1..4`, identical `kLight`, `kDeg`, `mutMotif = 2e-5`, `mutPhage = 1e-5`, `kInfect = 0.34`, `kDecayP = 0.020`, `diffP = 0.22` unless ablated):

| Arm | Wetting ($S > 0$) | Shell `phageGateK` | Phage (`kInfect`) | Initial Seed | What It Isolates |
|---|---|---|---|---|---|
| **`ORGANELLE_PHAGE`** | On | `128` | `0.34` | Mixed cores + shells | Full treatment |
| **`FLAT_CHI_PHAGE`** | **Off** (flat Phase B2 $\chi, B, \kappa$) | `128` | `0.34` | Mixed cores + shells | Spatial nesting topology (rules out non-nested 2-class chemistry) |
| **`NO_GATE_PHAGE`** | On | **Off** (`0`) | `0.34` | Mixed cores + shells | Functional phage-shielding selection (rules out passive wetting hitchhiking) |
| **`ORGANELLE_NO_PHAGE`** | On | `128` | **Off** (`0`) | Mixed cores + shells | Cost of coat without phage (checks if phage actively elevates/maintains nesting) |
| **`CORE_ONLY_PHAGE`** | On | `128` | `0.34` | **100% bare Core `m=0`** (`mutMotif` on) | **De novo emergence** of shell coats from bare cores |
| **`SHELL_ONLY_CONTROL`** | On | `128` | `0` | **100% Shell** (`mutMotif = 0`) | Anti-cheat check: proves Shells cannot survive as standalone generalists |

---

## 6. Pass / Fail Stop Gates (Fixed Before Running)

| Gate | Criterion | Stop / Pivot Action If Failed |
|---|---|---|
| **G0a (Parity & Conservation)** | 9/9 golden cases (5 legacy + 4 organelle) match bit-for-bit CPU↔WebGPU; `res === 0n` at every step; `pnpm typecheck` and `pnpm test` green. | Fix integer discrepancy before any science run. |
| **G0b (Anti-Cheat Demixing & Shell Dependence)** | `SHELL_ONLY_CONTROL` drops to `0` droplets (or $< 10\%$ of `CORE_ONLY` mass) by step 4,000; in `ORGANELLE` Rung 0, `mixedArtifact === 0` and `meanCorePurity >= 0.75`. | Re-tune `kSyn_H` downward or raise `chi_CH`/`kPack` *before* Rung 1; do not proceed with a standalone shell generalist or mixed mush. |
| **G0c (Composite Wrapping & Inherited Division)** | In Rung 0 (`48×48`, 4 seeds): `ORGANELLE` reaches $\ge 4$ nested droplets (`nestedFraction >= 0.75`) with **Composite Fission Fidelity $\ge 0.60$**, vs. `FLAT_CHI` `nestedFraction <= 0.10` in 4/4 seeds. | If droplets wrap but shed bare daughters on fission, diagnose Shell replenishment rate (`kCross` vs. `kSyn_C`) or stop and document the fission-inheritance barrier. |
| **G1a (Topology-Dependent Fitness Gain)** | In Rung 1 (`128×128`, 4 seeds, late window `t >= 8,000`): `ORGANELLE_PHAGE` achieves strictly higher late Core biomass (or Core droplet count) than **both** `FLAT_CHI_PHAGE` and `NO_GATE_PHAGE` in **4/4 seeds** (non-overlapping ranges), with `nestedFraction >= 0.50` and `res = 0`. | If `ORGANELLE_PHAGE` fails to beat `NO_GATE_PHAGE`, shell shielding is too weak or too costly (stop and report negative result rather than tuning post-hoc on confirmation seeds). |
| **G1b (Composite Red Queen & De Novo Emergence)** | `ORGANELLE_PHAGE` sustains `compositePairEntropy` $D_1 > 3.0$ (exceeding single-class 3-motif ceiling) with positive `lagR`; in `CORE_ONLY_PHAGE`, shells emerge *de novo* and reach `nestedFraction >= 0.30` in $\ge 3/4$ seeds. | Report whether nesting is maintainable-only vs. spontaneously discoverable from bare cores. |

---

## 7. Implementation Checklist (When Approved)

1. **`apps/lab/src/oligomer/droplets-kernel.ts`:** Add optional `OrganelleConfig`, validation + bounds in `packKernelParams`, `organelleMode = 1` branches in Pass 1b, Pass 2, Pass 3, Pass 4, and pure observers (`observeOrganelles`, `observeNestedFission`). Keep default path untouched.
2. **`apps/lab/src/oligomer/droplets-shaders.ts` & `droplets-gpu.ts`:** Mirror uniform packing and `organelleMode = 1` branches line-for-line in WGSL.
3. **Tests:** Extend `apps/lab/test/droplets-kernel.test.ts` (conservation, bounds, demixing, shell dependence, Rung 0 wrap & fission) and `tests/deno/droplets_gpu_golden.ts` (4 new organelle golden cases alongside 5 unchanged legacy cases).
4. **Experiment Runner:** Add `experiments/oligomer/organelles-gpu-run.ts` implementing Rung 0 and Rung 1's 6 arms with streaming census summaries and JSON/TSV readout.
5. **Verification & Review:** Run `pnpm typecheck`, `pnpm test`, `deno run -A tests/deno/droplets_gpu_golden.ts`, run Rung 0 gate, then run a read-only Codex Sol 6.1 High review before Rung 1 or commit.
