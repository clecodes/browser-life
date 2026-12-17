# Stage 2 Plan: Persistent Dead-Matter "Reef" Solid Phase (`R`) & 3-Guild Ecological Ratchet

**Date:** 2026-11-21  
**Branch / Base:** `organelle-coacervates` (layered cleanly on Phase B2 + Stage 1 `droplets-kernel.ts` / `droplets-shaders.ts`)  
**Scope:** Opt-in, bit-exact integer extension adding **one** immobile, slow-decay conserved solid channel `R[N]` (`diffR = 0`) to the Phase B2 WebGPU droplet+phage kernel. When `reef` is omitted (`reefMode = 0`), all 5 legacy Phase B2 golden digests and all 4 Stage 1 organelle golden digests remain 100% byte-identical.

---

## 1. Scientific Question & Ecological Ratchet Hypothesis

Phase B2 (`docs/oligomer-2026-11-20/PHASE-B2-GPU.md`) produces persistent Kill-the-Winner Red Queen cycling across 6 equivalent motifs on a flat torus, but suffers from **environmental amnesia**: lysed or hydrolyzed droplets return instantly to soluble monomer `A`, leaving no durable physical landscape for future generations to inherit, exploit, or reshape.

**Stage 2 hypothesis:** Adding one strictly conserved, immobile, slow-weathering mineral/matrix solid channel `R` (`diffR = 0`) with three motif guilds:
- **Guild 1 — Builders (`m ∈ {0, 1}`):** Pay a direct biomass tax (`W_m -> R` calcification) to build persistent immobile reef structures that physically attenuate phage diffusion (`reefPhageGateK`) and local phage infection (`reefInfectGateK`).
- **Guild 2 — Crevice-Dwellers (`m ∈ {2, 3}`):** Pay zero calcification or boring tax and opportunistically occupy phage-sheltered reef geometry.
- **Guild 3 — Reef-Borers (`m ∈ {4, 5}`):** Pay a metabolic cost in open water (`kSyn` lower or `kDeg` higher) and enzymatically mine locked dead reef back into local activated fuel (`R -> F`), unlocking matter sequestered by Builders.

produces:
1. **Rung 0 (Parity, Conservation & Persistent Reef Biophysics):** Exact integer matter conservation ($\sum_i (A_i + F_i + R_i + \sum_m W_{i,m} + \sum_m P_{i,m}) \equiv M_0$, `res === 0n`), bit-for-bit CPU↔WebGPU parity across 13 golden cases (5 Phase B2 + 4 Stage 1 + 4 Stage 2), persistent spatial reef memory (`reefPersistenceCorr > 0.50` across 1,000-step lags), and verified anti-cheat guild trade-offs (Borers lose without Reef; Builders lose without Phage or without Reef sheltering).
2. **Rung 1 (Phage-Driven Reef Architecture & 3-Guild Coexistence / Succession, `128×128`, 20,000 steps, 4 seeds/arm):** Under specialist phage, `REEF_PHAGE` constructs strictly more persistent reef mass than `REEF_NO_PHAGE` and `NO_SHELTER_REEF` in 4/4 seeds, sustains strictly higher Borer share/biomass than `NO_REEF_PHAGE` in 4/4 seeds, achieves higher living biomass `W` than `NO_BORER_REEF` (where locked `R` starves the system), and maintains multi-guild diversity (`guildHillD1 > 2.0`).

---

## 2. Exact Integer / Fixed-Point Physics Specification

### 2.1 State Layout (4 Storage Buffers, One New `u32` Channel `R`)

- CPU `DropletKernelRef`: adds `R: Uint32Array(N)` and ping-pong `R2: Uint32Array(N)` (initialized to `0`).
- GPU `DropletGpuSim`: packs `R` at `state[14N .. 15N - 1]` (total `15N` `u32` words; still only **4** storage buffers: `stepBuf`, `state`, `state2`, `scratch`).
- `observeTotalMatter(A, F, W, P, R?)` and `observeDigest(A, F, W, P, R?)` accept optional `R`; existing 4-arg calls remain unchanged and preserve all 9 prior golden pins.

### 2.2 Backward-Compatible Opt-In Configuration

Add optional `reef?: ReefConfig` to `DropletKernelConfig` (absent in `defaultDropletKernelConfig()`):

```ts
export interface ReefConfig {
  readonly kCalcify: readonly number[];       // length 6, each in [0, 1.0]: W_m -> R rate
  readonly kBore: readonly number[];          // length 6, each in [0, 4.0]: catalytic R -> F rate
  readonly kWeather: number;                  // in [0, 0.1]: slow abiotic weathering R -> A
  readonly rCap: number;                      // integer in [1, 4096]: saturation cap for calcification on a tile
  readonly reefPhageGateK: number;            // integer in [0, 32768]: P diffusion attenuation by R (0 = off)
  readonly reefInfectGateK: number;           // integer in [0, 32768]: local P infection attenuation by R (0 = off)
  readonly reefLightShade: number;            // in [0, 1.0]: fraction of R counting toward light occlusion in solvQ10
  readonly kSynOverride?: readonly number[];  // optional length 6, each in [0, 10.0]
  readonly kDegOverride?: readonly number[];  // optional length 6, each in [0, 1.0]
}
```

WGSL uniform `Params` appends `reefMode`, `rCap`, `kWeatherQ16`, `reefPhageGateK`, `reefInfectGateK`, `reefLightShadeQ16`, `reefHasSynOverride`, `reefHasDegOverride`, and four `array<vec4<u32>, 2>` vectors (`reefCalcifyVec`, `reefBoreVec`, `reefKSynVec`, `reefKDegVec`) — 136 `u32` words total (544 bytes, 16-byte aligned).

### 2.3 Pass 1 Local Conserved Reef Reactions (`reefMode = 1`)

All reactions happen locally on tile `i` with exact integer conservation:

1. **1a. Light Shading by `R`:**
   - `rShade = (min(r, 4096) * reefLightShadeQ16) >>> 16` (in `[0, 4096]`).
   - `occ = wSum + rShade`; `solvQ10 = occ < 1024 ? 1024 - occ : 0`.
2. **1b. Per-Motif `kSyn`/`kDeg` Overrides:**
   - When `organelleMode = 0` and `reefMode = 1`, `kSynOverride` / `kDegOverride` (if provided) supply per-motif `kSyn` / `kDeg` rates so guild metabolic costs (e.g., Borers having lower `kSyn` in open water) work cleanly in both Phase B2 and Stage 1 modes. (When `organelleMode = 1`, `OrganelleConfig.kSyn`/`kDeg` take precedence unless overridden.)
   - **Rule precedence (explicit):** If `reefHasSynOverride != 0`, use `reefKSyn[m]`; else if `organelleMode != 0`, use `orgKSyn[m]`; else use scalar `kSynQ16`. Same for `kDeg`.
3. **1b2. Calcification (`W_m -> R`, Builders):**
   - After synthesis in Pass 1b, iterate motifs in randomized order `m0 = hash32(seed, step, i, 505) % 6`:
   - If `r < rCap` and `wm > 0` and `kCalcifyQ16[m] > 0`:
     - `dWR = mulStochQ16(wm, kCalcifyQ16[m], hash32(seed, step, i, 500 + m))`
     - `dWR = min(dWR, wm, rCap - r)`
     - `W[base + m] -= dWR`; `r += dWR`.
4. **1b3. Enzymatic Reef Boring (`R -> F`, Borers):**
   - Using current post-calcification `W[base + m]` (or pre-calcification — let's use current post-synthesis `W[base + m]` capped at `1536` per motif):
   - `boreRateQ16 = sum_{m=0..5} ((kBoreQ16[m] * min(W[base + m], 1536)) >>> 10)`
   - `boreRateClamped = min(boreRateQ16, 65536)`
   - If `r > 0 && boreRateClamped > 0`:
     - `dRF = min(r, mulStochQ16(r, boreRateClamped, hash32(seed, step, i, 510)))`
     - `r -= dRF`; `f += dRF`.
5. **1b4. Abiotic Reef Weathering (`R -> A`):**
   - If `r > 0 && kWeatherQ16 > 0`:
     - `dRA = min(r, mulStochQ16(r, kWeatherQ16, hash32(seed, step, i, 511)))`
     - `r -= dRA`; `a += dRA`.
6. **1c. Reef-Attenuated Phage Infection (`reefInfectGateK > 0`):**
   - Using updated `r` on tile `i`: if `reefInfectGateK > 0 && r > 0`:
     - `rCapInf = min(r, 0xffffff)`
     - `rateQ16 = floor((rateQ16 * reefInfectGateK) / (reefInfectGateK + rCapInf))`
   - Applies identically in both specialist and neutral phage paths.

### 2.4 Pass 4: Reef-Gated Phage Diffusion (`reefPhageGateK > 0`) & Immobile `R`

- `effDiffPQ16(tile)` first applies Stage 1's shell gate (if `organelleMode != 0 && phageGateK > 0`), then applies Stage 2's reef gate (if `reefMode != 0 && reefPhageGateK > 0`):
  $$\text{eff} \leftarrow \left\lfloor \frac{\text{eff} \cdot \text{reefPhageGateK}}{\text{reefPhageGateK} + \min(R(\text{tile}), 2^{24}-1)} \right\rfloor$$
- Because `effDiffPQ16(tile)` is a pure function of tile `tile`'s pre-Pass-4 `(W, R)` state, every phage quantum leaving `tile` arrives at exactly one of its 4 cardinal neighbors (`sum(diffSend) === diffOut`), preserving exact conservation (`res === 0n`).
- `R` has zero diffusion (`diffR = 0`): `R2[i] = R[i]` in Pass 4, and `R[j] = R2[j]` in Pass 5.

---

## 3. Overflow Bounds & Conservation Proof

| Operation | Operand Bounds | Worst-Case Product / Sum | Safety Margin |
|---|---|---|---|
| `rShade` | `min(r, 4096) <= 4096`, `reefLightShadeQ16 <= 65536` | `<= 268,435,456` | `< 2^{29}` (`u32` safe) |
| `dWR` (`mulStochQ16`) | `wm <= 2^{30}`, `kCalcifyQ16 <= 65536` | Hi/lo split exact | `< 2^{32}` (`u32` safe) |
| `boreRateQ16` term | `kBoreQ16 <= 262144`, `wmCap <= 1536` | `<= 402,653,184`; sum `<= 2,359,296` | `< 2^{29}` (`u32` safe) |
| `rateQ16 * reefInfectGateK` | `rateQ16 <= 62259`, `reefInfectGateK <= 32768` | `<= 2,040,102,912` | `< 2^{31}` (`u32`/`i32` safe) |
| `eff * reefPhageGateK` | `eff <= 65536`, `reefPhageGateK <= 32768` | `<= 2,147,483,648` | `<= 2^{31} < 2^{32}` (`u32` safe; JS uses `>>> 0`) |

**Conservation:** Every Stage 2 reaction (`W_m -> R`, `R -> F`, `R -> A`) transfers an identical integer quantum between two channels of the same tile, and `effDiffPQ16` preserves exact pull-based diffusion flux identity. Total matter `sum(A + F + R + sum_m W_m + sum_m P_m)` is invariant at every step (`res === 0n`).

---

## 4. Pure Observers (`observeReef`)

Read-only function over `(A, F, W, P, R, width, height, reefCfg)`:
- **Reef coverage & architecture:** `reefMassTotal`, `reefMassFraction = reefMassTotal / totalMatter`, `reefTileCount` (`R >= 128`), `reefAreaFraction`, `reefComponentCount` (4-connected components of `R >= 128`, area `>= 3`), `meanReefDensity` on occupied reef tiles.
- **Spatial geological memory (`reefPersistenceCorr(prevR, curR)`):** Pearson correlation between `R(t)` and `R(t + Δt)` across all `N` tiles (measures whether reef geometry persists over long ecological lags rather than dissolving into flat soup).
- **3-Guild breakdown** (partitioned by `kCalcify[m] > 0` = Builder, `kBore[m] > 0` = Borer, else = Dweller):
  - `builderMass`, `dwellerMass`, `borerMass` and shares (`builderShare`, `dwellerShare`, `borerShare`)
  - `guildHillD1 = exp(-sum g_k ln g_k)` (in `[0, 3]`)
  - `shelteredBiomassFraction`: fraction of total living `W` located on tiles with `R >= 64` or 4-adjacent to `R >= 128`.

---

## 5. Experimental Design: Matched Arms & Stop Gates

### Rung 0 — Parity, Conservation & Guild Anti-Cheat Gate (`48×48`, 4,000 steps, 4 seeds)
- **G2-0a (Parity & Conservation):** 13/13 golden cases (5 legacy Phase B2 + 4 Stage 1 + 4 Stage 2: `reef-builder-growth`, `reef-3guild-phage`, `reef-organelle-composed`, `reef-bounds-extreme`) pass every-step CPU conservation and final-state CPU↔WebGPU parity with pinned digests and `res === 0n`; `pnpm typecheck`, `deno check`, and vitest green.
- **G2-0b (Reef Persistence & Guild Trade-Offs):**
  - `reefPersistenceCorr` at lag `Δt = 1,000` in `REEF_PHAGE` exceeds `0.50` **and** late `reefMassFraction > 0.02` in 4/4 seeds (non-trivial persistent reef architecture, preventing trace-reef persistence from passing vacuously).
  - Anti-cheat: in `NO_REEF_NO_PHAGE` (no calcification, `kCalcify = 0`, no phage), Borers (`m=4,5`) lose strictly to Dwellers (`borerShare < 0.15` in 4/4 seeds), proving Borers cannot cheat in open water without Reef.

### Rung 1 — 5 Matched Arms (`128×128`, WebGPU, 20,000 steps, 4 seeds/arm, late window `t >= 8,000`)

| Arm | `kCalcify` (m=0,1) | `kBore` (m=4,5) | Reef Shelter (`GateK`) | Phage (`kInfect`) | What It Isolates |
|---|---|---|---|---|---|
| **`REEF_PHAGE`** | On (`0.014`) | On (`0.22`) | On (`64` / `192`) | `0.34` | Full 3-guild reef + phage ecology |
| **`NO_REEF_PHAGE`** | **Off (`0`)** | On (`0.22`) | On | `0.34` | Isolates reef creation (tests Borer dependence on Reef) |
| **`NO_SHELTER_REEF`** | On (`0.014`) | On (`0.22`) | **Off (`0` / `0`)** | `0.34` | Isolates functional phage sheltering (rules out passive calcification hitchhiking) |
| **`REEF_NO_PHAGE`** | On (`0.014`) | On (`0.22`) | On (`64` / `192`) | **Off (`0`)** | Isolates phage selection for reef building (cost of calcification without phage) |
| **`NO_BORER_REEF`** | On (`0.014`) | **Off (`0`)** | On (`64` / `192`) | `0.34` | Isolates Borer matter-recycling role (locked-matter starvation without Borers) |

### Pass / Fail Stop Gates (Fixed Before Rung 1)

- **G2-1a (Phage-Selected Reef Architecture):** In 4/4 seeds (non-overlapping ranges), `REEF_PHAGE` sustains strictly higher late `reefMassFraction` (and `builderShare`) than **both** `NO_SHELTER_REEF` and `REEF_NO_PHAGE`, with `reefPersistenceCorr(lag=2000) >= 0.40` and `res === 0n`.
- **G2-1b (3-Guild Ecological Ratchet & Recycling):** In 4/4 seeds, `REEF_PHAGE` sustains strictly higher late `borerShare` than `NO_REEF_PHAGE` (non-overlapping ranges), maintains `guildHillD1 >= 2.0`, and achieves strictly higher late living biomass `W` than `NO_BORER_REEF` (or strictly lower `reefMassFraction` lock-up showing active Borer recycling).
