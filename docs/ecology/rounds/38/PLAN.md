# Round 38 (`paleo`) — Pre-Registered Plan

## 1. Mechanism (`apps/lab/src/paleo/model.ts`)
Built directly on Round 37 (`accelerator`)'s zero-allocation SoA TypedArray kernel (`C0..C3` conserved stoichiometry + multi-scale `1..128` gape + 8-bit lock-and-key venom/detox + bit-for-bit isolated shadow pedigree), running **300 days (`288,000` ticks)** with exact integer per-mille solar forcing:
1. **Exact Integer Forcing Schedules (`totalTicks = 300 * DAY = 288,000`):**
   - `evolve_extinction`: `sunPermille(day) = (day >= 120 && day < 130) ? 100 : 1000` (10-day impact winter, exact deficit `9,000` per-mille-days).
   - `gradual_cooling`: `sunPermille(day) = (day >= 60 && day < 180) ? 925 : 1000` (120-day press stress, exact deficit `9,000` per-mille-days — exact integer photon parity with `evolve_extinction`!).
   - `no_extinction`: `sunPermille(day) = 1000` throughout (unperturbed baseline; identical state to `evolve_extinction` through Day 120!).
   - `stasis_extinction`: identical to `evolve_extinction` through Day 100 (`96,000` ticks), then live mutation gated off while keeping identical Day 120–129 impact pulse and shadow mutation!
2. **Zero Oracle Kills & Zero Rescues:** Darkness starves bodies strictly through conserved catabolism and carcass/sediment recycling. Zero population floors or reseeding; any extinction is reported unconditionally.
3. **Macro-Evolutionary Census (every 15 days, 20 snapshots across 300 days):**
   - At Day 115 (`110,400` ticks), tag every living body's `lineageId = body.id` (inherited by all descendants, observer-only, never read by physics!).
   - Measure:
     - **Extinction severity:** biomass ratio `B(135) / B(115)` and surviving Day-115 lineage count at Day 135 & Day 300.
     - **Lineage turnover:** Bray–Curtis dissimilarity of biomass per Day-115 lineage (`Day 115 -> Day 300`).
     - **Rarefied Wills trait disparity (`N = 64`):** Sum of variances across standardized `(log2(mass), jawTotal, toxinLoad, detoxLoad, rxRate)` on a counter-RNG rarefied sample of `64` bodies (`D(300) / D(115)` rebound ratio, plus identical rarefied shadow disparity rebound `D_shad(300) / D_shad(115)`!).
     - **Post-impact persistent motif novelty:** R36 interaction motifs `(actorGuild, targetGuild, edgeType)` never observed in Days `0..130` that persist across `>= 2` consecutive 15-day windows in Days `135..300`.

## 2. Controls & Held-Out Protocol (`seeds 3801..3806`, 6 seeds × 4 arms = 24 × `288,000`-tick runs)
- **4 arms:** `evolve_extinction`, `no_extinction`, `stasis_extinction`, `gradual_cooling`.
- **Pre-registered endpoints (`>= 5/6` paired seeds):**
  - **P1 (Mutational radiation):** `evolve_extinction` vs `stasis_extinction` on Day-300 rarefied disparity rebound `D(300)/D(115)` and persistent post-impact novel motifs.
  - **P2 (Pulse-driven clade turnover):** Day-115 → Day-300 Bray–Curtis lineage turnover in `evolve_extinction` vs `no_extinction`.
  - **P3 (Selection vs drift):** Live disparity rebound minus shadow disparity rebound in `evolve_extinction`.
  - **P4 (Pulse vs press):** `evolve_extinction` vs `gradual_cooling` at Day 300 and at matched 120-day post-stress lag (Day 250 vs Day 300).
  - **Integrity:** `0` matter errors across all `24 × 288,000` ticks, exact integer photon parity (`evolve_extinction === gradual_cooling`), and exact pre-divergence state-hash identity at Days 60, 100, and 120!
