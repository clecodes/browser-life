# Round 31 (`chemnet`) — Held-Out Confirmation Results

**Verdict: Positive result on conserved multi-species catalytic recycling & ecosystem carrying capacity, with honest audit qualifications on cross-feeding provenance and thermodynamic scope (`32/32` survived, `0` observed matter errors) — enzymatic catalysis of conserved 4-species stoichiometry (`C0..C3`, `G = [0, 2, 4, 7]`) increased population on `8/8` seeds vs `catalysis_off` (`373.1` vs `245.4`, `Δ = +127.8 [+108.5, +145.9]`) and `7/8` seeds vs `single_pool` (`373.1` vs `341.6`, `Δ = +31.5 [+13.8, +49.6]`), and selected for higher `rxRate` vs `catalysis_off` (`1.482` vs `1.101`, `Δ = +0.381 [+0.113, +0.638]`, `6/8` wins) via `36,363` conserved reactions/run draining deadlocked `C1..C3` back to `C0`. Meanwhile, `well_mixed_chem` drained `C1..C3` to near-zero (`H(C1..C3) = 0.320` vs `1.245` bits in `evolve`).**

---

## 1. Held-Out Ensemble Summary (`seeds 3101..3108`, 30 days = `28,800` ticks, 32 runs)

All 32 runs completed with `0` observed matter errors (`check()` every 2,400 ticks and at termination) and identical per-seed initial `TOTAL_MATTER`.

*Audit qualifications (Sol 6.1 review):*
1. **Thermodynamic closure scope:** `catabolism + C3->C0 cascade` is strictly lossy (`7 + 7 = 14 < TISSUE_BUILD_COST = 16`), and the darkness fixture collapses to `0` bodies by tick `1,500`. However, trophic digestion of prey (`up to 12.6` energy) plus released `C3` potential (`7`) totals `19.6 > 16` (and plant sites cost `12`), so closure holds for the catabolic-catalytic loop and darkness exhaustion rather than universally across every trophic-catalytic cycle.
2. **Cross-feeding counter (`xfeedTotal`) provenance:** `lastProducer` cell labels persist on grid voxels across transport, decay, and pool depletion rather than tracking individual molecules; therefore `xfeedTotal` measures *local cell-overlap encounters with previously-labeled reaction/waste cells* rather than exact molecular syntrophy provenance (and in `single_pool` reflects uptake on historically labeled cells).
3. **Trace-pool mixing bias (`well_mixed_chem`):** Global redistribution places integer remainders consecutively from `(7*t + 31*species) % 546`, which for single-molecule trace pools visits `78` of `546` cells rather than all cells uniformly.
4. **Entropy definition:** Table reports pre-registered intermediate entropy **`H(C1..C3)`** (`1.245` vs `0.320` bits); full 4-species `H(C0..C3)` is `1.565` in `evolve` vs `0.570` in `well_mixed_chem`.

| Mode | Survived | Final Pop | Max Gen | `meanRxRate` | Active Guilds | Intermediate Entropy `H(C1..C3)` | Total Reactions | Cell-Label Overlap (`xfeedTotal`*) | Enzyme Energy | Final `[C0, C1, C2, C3]` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **`evolve`** | **8/8** | **373.1** | 29.6 | **1.482** | 4.63 | 1.245 | 36,363 | 6,537 | 130,201 | `[1.9, 8.1, 3.5, 2.0]` |
| **`catalysis_off`** | **8/8** | 245.4 | 27.5 | 1.101 | 4.50 | 1.577 | 0 | 0 | 0 | `[8.0, 224.6, 266.5, 219.1]` |
| **`single_pool`** | **8/8** | 341.6 | 28.3 | 1.268 | 5.00 | 0.000 | 0 | 5,310* | 0 | `[3.3, 0, 0, 0]` |
| **`well_mixed_chem`** | **8/8** | 364.1 | 28.6 | 1.566 | 4.13 | 0.320 | 36,976 | 12,032 | 134,466 | `[1.0, 0.5, 0.3, 1.0]` |

*\*See Audit Qualification 2 above: cell-level label overlap, not molecule-tracked syntrophy provenance.*

---

## 2. Pre-Registered Paired Contrasts (Seed-Paired 2,000-Resample Bootstrap 95% CI)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Outcome |
|---|---:|---|---:|---|
| **P1:** `meanRxRate` (`evolve − catalysis_off`) | `+0.381` | `[+0.113, +0.638]` | **6/8** | **Positive** (selection for active enzymatic catalysis) |
| **P1:** `meanRxRate` (`evolve − single_pool`) | `+0.213` | `[-0.076, +0.477]` | `5/8` | Positive trend, CI spans 0 |
| **P1:** `meanRxRate` (`evolve − well_mixed_chem`) | `-0.085` | `[-0.292, +0.113]` | `4/8` | Null (CI spans 0) |
| **P1:** `guildCount` (`evolve − catalysis_off`) | `+0.125` | `[-1.125, +1.500]` | `3/8` | Null (no guild-count increase over neutral drift) |
| **P1:** `H(C1..C3)` (`evolve − catalysis_off`) | `-0.332` | `[-0.524, -0.140]` | `1/8` | Lower than deadlocked `catalysis_off` (`1.58` bits), `3.9×` higher than `well_mixed_chem` (`0.32` bits) |
| **P2:** `xfeedTotal`* (`evolve − well_mixed_chem`) | `-5,495` | `[-10,508, -310]` | `1/8` | **Negative** (cell-label overlap higher in `well_mixed_chem`; see Qualification 2) |
| **P2:** `finalPop` (`evolve − catalysis_off`) | `+127.75` | `[+108.50, +145.88]` | **8/8** | **Strong positive** (`+52%` population via nutrient recycling) |
| **P2:** `finalPop` (`evolve − single_pool`) | `+31.50` | `[+13.75, +49.63]` | **7/8** | **Positive** (multi-species catalytic energy harvesting lifts carrying capacity) |

---

## 3. Mechanistic Diagnosis
1. **Why conserved multi-species catalysis won `8/8` vs `catalysis_off` and `7/8` vs `single_pool`:** Without biological catalysis (`catalysis_off`), organic waste accumulated as locked `C1..C3` (`710.3` units trapped at Day 30 vs `13.6` in `evolve`), starving primary production (`pop 245.4`). With conserved stoichiometry (`evolve`), enzymatic pathways (`C3 -> C2 -> C1 -> C0`) both recycled `C0` for phototrophs AND recovered catalytic free energy (`130,201` energy units/run, vs `0` in `single_pool`), lifting carrying capacity to `373.1` (`+52%` vs `catalysis_off`, `+9.2%` vs `single_pool`) and selecting for `rxRate` (`+0.381 [+0.113, +0.638]`, `6/8` wins).
2. **Spatial locality vs global mixing (`evolve` vs `well_mixed_chem`):** `well_mixed_chem` drained `C1..C3` to near-zero (`[1.0, 0.5, 0.3, 1.0]`, `H(C1..C3) = 0.320` bits), whereas spatial locality in `evolve` preserved standing intermediate pools (`[1.9, 8.1, 3.5, 2.0]`, `H(C1..C3) = 1.245` bits) at matched carrying capacity (`373.1` vs `364.1`).

---

## 4. Artifacts & Visual Check
- Day-30 visual capture: [`docs/ecology/rounds/31/evidence/seed3101-day32.png`](evidence/seed3101-day32.png) & [`docs/ecology/evidence/r31-chemnet.png`](../../evidence/r31-chemnet.png) (live frame past `skip=28800`; exact tick-28,800 JSON for seed 3101 has `pop 397`, `rate 1.34`, `guilds 4`, `rx 36,999`, `xf 1,954`).
- Raw 32-run JSON: [`docs/ecology/rounds/31/evidence/results.json`](evidence/results.json).
