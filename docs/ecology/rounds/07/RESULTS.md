# Round 7 Results — `web` (Emergent Ecological Relationships)

## 1. Headline Findings (8 Unseen Seeds `401..408`, 30 Days = 28,800 Ticks)

All **32/32 runs** survived with **0 matter conservation errors** (`docs/ecology/rounds/07/evidence/results.json`).

| Condition | Survived | `meanPop` | `predBites` | `exudateShared` | `polRaw` | `polExcess` | `nnDist` | `wakeTurnResp` | `autoHeteroProxExcess` | `autoFrac` | `heteroFrac` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** | **8/8** | 331.1 | 28,381 | 389,072 | 0.376 | **+0.156** | 291.4 | 0.293 | **+0.146** | 0.821 | **0.166** |
| `social_sensors_off` | 8/8 | 319.1 | 28,249 | 341,437 | 0.423 | +0.143 | 292.8 | 0.000 | +0.085 | 0.861 | 0.130 |
| `exchange_off` | 8/8 | 341.6 | 24,450 | 355,975 | 0.398 | +0.154 | 291.1 | 0.309 | **+0.073** | 0.836 | 0.148 |
| `predation_off` | 8/8 | 381.8 | 0 | 44,596 | 0.462 | +0.182 | 276.5 | 0.280 | 0.000 | 1.000 | **0.000** |

### Paired Bootstrap 95% Confidence Intervals (All 8 Paired Surviving Seeds)

- **Cross-trophic spatial coupling (`evolve` vs `exchange_off`):**
  - **`Δ autoHeteroProxExcess = +0.073 [+0.006, +0.136]`** (`+0.146` vs `+0.073` — combined N-remineralization + bounded donor-debited exudate release locality approximately doubled cross-trophic spatial proximity excess over depth-matched spatial nulls!).
  - No detected population boost (`Δ pop = -10.5 [-41.6, +21.3]`).
- **Active schooling falsification (`evolve` vs `social_sensors_off`):**
  - Flow-relative nearest-neighbor polarization excess (`+0.156`) persisted almost identically when social wake & body-plume cues were disabled (`+0.143`, `Δ = +0.013 [-0.053, +0.097]`), cleanly leaving active schooling unproven and showing alignment arises without the disabled social sensors (approximate current-tick self-wake subtraction noted per Sol 6.1 audit).
- **Zero-oracle predation-driven trophic diversity (`evolve` vs `predation_off`):**
  - Living predation maintained the heterotroph guild (`16.6%` vs `0.0%` in `predation_off`), held total population lower (`Δ pop = -50.6 [-77.5, -22.4]`), and increased exudate transfer nearly 9× (`389,072` vs `44,596`, `Δ = +344,476 [+272,164, +401,224]`) under 100% local mouth-contact feeding and zero target-location oracle!

## 2. Live Visual Observation & Next Step (Round 8 — `engineer`)

Live observation of `/web/?seed=401&skip=28800` (`docs/ecology/rounds/07/evidence/seed401-day31.png`, MP4 `seed401-day31.mp4`) showed luminous cyan-green exudate transfer rings concentrated right where amber heterotrophs weave among emerald phototrophs.

**Remaining static scaffold:** The physical reef rocks and 30 rooted plant positions are still static Round 0 scenery! **Round 8 (`engineer`)** replaces them with **organism-deposited calcified `reefMass`** altering `field.drag`/`field.shade`/body drag plus **dynamic seeding/colonizing flora**!
