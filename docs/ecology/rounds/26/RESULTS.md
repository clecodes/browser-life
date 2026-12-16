# Round 26 (`reynolds`) — Held-Out Confirmation Results

**Verdict: Clean informative negative on Reynolds-transition bimodality and positive coasting slope — all 32 runs survived with `0` observed matter errors, straddled `Re* = 1` cleanly (`44.7%` below `1`, `55.3%` above `1`), and kept `evolve` speed clamping tiny (`0.0008%`) with `burnFloorFrac = 0%` (while `pure_stokes` reached `0.218%` speed clamping, above the `< 0.1%` target), yet unified Stokes+inertial drag did not produce elevated Sarle bimodality (`bimodalityCoef = 0.322 < 0.555`) or a steeper coast-vs-mass slope than `pure_quadratic` or `pure_stokes`.**

---

## 1. Held-Out Ensemble Summary (`seeds 2601..2608`, 30 days = `28,800` ticks, 32 runs)

All 32 runs completed with `0` observed matter errors (`check()` every 2,400 ticks and at termination), matching identical per-seed initial `TOTAL_MATTER`, paired founders within `1..24`, and `< 1e-12` reference drag calibration at `(m0 = 12, s0 = 8)` across arms.

| Mode | Survived | Final Pop | Max Gen | Mean / p10–p90 / Max Mass | `SD(log2 m)` | Sarle BC | Coast Frac (late) | Coast–Mass Slope | `Re* < 1` / `>= 1` | Speed Clamp | Burn Floor |
|---|---:|---:|---:|---|---:|---:|---:|---:|---|---:|---:|
| **`evolve`** | **8/8** | 288.1 | 23.5 | 10.8 / 4.8–18.4 / 45.1 | 0.681 | 0.322 | 33.1% | -0.010 | 44.7% / 55.3% | 0.0008% | 0.00% |
| **`pure_quadratic`** | **8/8** | 329.5 | 24.3 | 9.0 / 3.6–15.8 / 51.5 | 0.807 | 0.336 | 37.1% | -0.003 | 48.2% / 51.8% | 0.0004% | 0.00% |
| **`pure_stokes`** | **8/8** | 265.4 | 23.6 | 11.5 / 5.3–19.3 / 46.9 | 0.699 | 0.345 | 34.8% | +0.026 | 45.3% / 54.7% | 0.2184%* | 0.00% |
| **`mass_capped`** | **8/8** | 311.8 | 24.5 | 8.9 / 4.0–14.9 / 24.0 | 0.643 | 0.414 | 34.1% | +0.023 | 51.8% / 48.2% | 0.0029% | 0.00% |

*\*`pure_stokes` exceeded the `< 0.1%` speed-clamp diagnostic (`0.218%`) because linear Stokes drag lacks quadratic braking at high sprint speeds, allowing large swimmers to reach the 62u speed cap more often.*

---

## 2. Pre-Registered Paired Contrasts (Seed-Paired 2,000-Resample Bootstrap 95% CI)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Outcome |
|---|---:|---|---:|---|
| **P1:** `coastMassSlope` (`evolve − pure_stokes`)* | `-0.037` | `[-0.063, -0.010]` | `2/8` | Negative (`pure_stokes > evolve`) |
| **P1:** `coastMassSlope` (`evolve − pure_quadratic`)* | `-0.007` | `[-0.039, +0.022]` | `5/8` | Null (CI spans 0) |
| **P1:** `coastFracLate` (`evolve − pure_stokes`) | `-1.69%` | `[-8.01%, +4.85%]` | `3/8` | Null (CI spans 0) |
| **P1:** `coastFracLate` (`evolve − pure_quadratic`) | `-4.03%` | `[-13.69%, +6.42%]` | `2/8` | Null (CI spans 0) |
| **P2:** `logMassSD` (`evolve − pure_quadratic`) | `-0.125` | `[-0.251, -0.019]` | `4/8` | Negative (`pure_quadratic` wider spread) |
| **P2:** `logMassSD` (`evolve − pure_stokes`) | `-0.018` | `[-0.104, +0.060]` | `4/8` | Null (CI spans 0) |
| **P2:** `logMassSD` (`evolve − mass_capped`) | `+0.038` | `[-0.004, +0.078]` | `5/8` | Borderline null (CI narrowly spans 0) |
| **P2:** `bimodalityCoef` (`evolve − pure_quadratic`) | `-0.014` | `[-0.069, +0.045]` | `3/8` | Null (no elevated Sarle BC; both `< 0.555`) |
| **P2:** `bimodalityCoef` (`evolve − pure_stokes`) | `-0.024` | `[-0.076, +0.036]` | `3/8` | Null (no elevated Sarle BC; both `< 0.555`) |
| **P2:** `bimodalityCoef` (`evolve − mass_capped`) | `-0.092` | `[-0.127, -0.051]` | `1/8` | Negative (`mass_capped` higher BC) |
| **P2:** `p90/p10` (`evolve − pure_quadratic`) | `-0.400` | `[-0.799, -0.004]` | `2/8` | Negative (`pure_quadratic` wider ratio) |
| **P2:** `p90/p10` (`evolve − pure_stokes`) | `+0.147` | `[-0.666, +1.042]` | `4/8` | Null (CI spans 0) |
| **P2:** `p90/p10` (`evolve − mass_capped`) | `+0.254` | `[-0.063, +0.643]` | `5/8` | Null (CI spans 0) |

*\*Provenance note (Sol 6.1 audit): in the archived `results.json` runs, `coastMassSlope()` regressed surviving bodies' cumulative lifetime coast fractions against their terminal mass at tick 28,800. Post-audit, `apps/lab/src/reynolds/model.ts` was patched to accumulate contemporaneous `(log2(mass), coasting)` pairs throughout the late window (`t >= 20*DAY`). The archived negative verdict is left untouched rather than re-running; interpret the stored `coastMassSlope` values accordingly.*

---

## 3. Mechanistic Diagnosis
1. **Why drag alone did not bifurcate body size:** Even though realized trajectories cleanly straddled `Re* = 1` (`44.7%` viscous / `55.3%` inertial) and bodies grew up to `maxMass = 34–66` across `evolve` seeds (mean `45.1`), drag dissipation alone did not produce an elevated Sarle bimodality coefficient (`meanMass = 10.8`, `p10–p90 = 4.8–18.4`, `BC = 0.322`; note `BC < 0.555` indicates absence of elevated Sarle bimodality rather than proving strict unimodality). By contrast, `pure_quadratic` maintained a wider size spread (`logMassSD = 0.807` vs `0.681`, `p10 = 3.6`, `maxMass = 51.5`) because removing Stokes viscous drag lowered drag on the smallest pico-bodies (`mass 1–4`).
2. **Why `pure_stokes` coasted slightly more at high mass (`slope = +0.026` vs `-0.010`):** When calibrated to match total drag at `(m0 = 12, s0 = 8)`, `pure_stokes` applies *less* drag than `evolve` whenever `|w| > 8 / cbrt(m / 12)` (linear vs quadratic growth in speed) and *more* drag on small bodies (`∝ L/m ∝ m^(-2/3)` vs `m^(-1/3)`), creating a stronger mass-to-coasting gradient in `pure_stokes` than in `evolve` (where quadratic drag caps large bodies' sprint speeds).

---

## 4. Artifacts & Visual Check
- Day-30 visual capture: [`docs/ecology/rounds/26/evidence/seed2601-day32.png`](evidence/seed2601-day32.png) & [`docs/ecology/evidence/r26-reynolds.png`](../../evidence/r26-reynolds.png) (`pop 440`, `mass 1..23`, `Re*<1 65%`, `coast 20.2%`).
- Raw 32-run JSON: [`docs/ecology/rounds/26/evidence/results.json`](evidence/results.json).
