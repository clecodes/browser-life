# Round 8 Implementation & Scientific Review — `engineer` (Codex Sol 6.1)

## Independent Audit Findings

1. **Conservation & ghost control — PASS:** All 32 runs report `0` matter errors; `reefTotal === reefDeposited - reefEroded` holds across every run; `ghost` matches accounting rules while disabling reef drag, shade, photon opacity, and reef-substrate rooting. Note that `emptyLife` in `engineer.test.ts` verified full erosion (`468 -> 0` reef units over 4,500 ticks) with consumers absent while flora sites were initialized.
2. **Scientific claims calibrated (incorporated into `RESULTS.md`):**
   - **Dynamic-flora plant-free persistence (`24/24` zero final sites; `352.5` vs `312.0`, `Δ = +40.5 [+5.8, +77.5]`):** Attributed strictly to the combined dynamic-flora condition (`ROOT_REFUGE = 0`, 22 initial sites, seed turnover) rather than isolating `ROOT_REFUGE` alone; supports plant-free ecosystem persistence without claiming measured energy-source fractions.
   - **Informative negative on adaptive reef secretion:** `evolve` (`0.752`) did not exceed `ghost` (`1.158`, `Δ = -0.406 [-0.948, +0.067]`) or `shuffle` (`1.457`), with no detected body-mass (`Δ = +0.295 [-0.648, +1.250]`) or frontal-drag shift (`Δ = -0.049 [-0.518, +0.436]`).
