# Round 30 (`gaitscale`) — Held-Out Confirmation Results

**Verdict: Clean informative negative on Reynolds-coupled actuator-size specialization (`32/32` survived, `0` observed matter errors, `Re < 1` = `52.9%` / `Re >= 1` = `47.1%`, `speedClampFrac = 0.0009%`) — despite a clear physical static Cost-of-Transport (COT) crossover where pure cilia win at `mass 1..8` and pure jet wins at `mass 16..128`, neither `corr(cilia, log2 m)` nor `corr(jet, log2 m)` separated positively from `scale_flat_actuators` or `mass_capped` (in fact `corr(jet, log2 m)` was *negative* vs `mass_capped`, `Δ = -0.138 [-0.254, -0.0008]`, `1/8` wins), and benthic `corr(leg, bedFrac)` showed only a positive trend whose 95% CI spanned zero (`Δ = +0.101 [-0.031, +0.261]`, `6/8` wins).**

---

## 1. Static Physical Cost-of-Transport (COT) Assay (`assayGaitscaleCOT()`)

Pure equal-density `[8,0,0,0]` (cilia), `[0,8,0,0]` (fin), `[0,0,8,0]` (jet), and `[0,0,0,8]` (leg) evaluated across `mass ∈ {1, 2, 4, 8, 16, 32, 64, 128}`:

| Habitat | `mass = 1` | `mass = 2` | `mass = 4` | `mass = 8` | `mass = 16` | `mass = 32` | `mass = 64` | `mass = 128` |
|---|---|---|---|---|---|---|---|---|
| **Water** | **cilia** (`0.00026`) | **cilia** (`0.00041`) | **cilia** (`0.00076`) | **cilia** (`0.00165`) | **jet** (`0.00321`) | **jet** (`0.00495`) | **jet** (`0.00799`) | **jet** (`0.01359`) |
| **Bed** | **cilia** (`0.00026`) | **cilia** (`0.00041`) | **cilia** (`0.00076`) | **cilia** (`0.00165`) | **jet** (`0.00321`) | **jet** (`0.00495`) | **jet** (`0.00800`) | **jet** (`0.01360`) |

*Honest physical finding (verified in Sol 6.1 audit):* In static COT, **cilia** strictly wins low-`Re` water and bed (`mass 1..8`, `2.3×–13.5×` cheaper than fin/jet at `mass 1`), while **jet** wins inertial `mass 16..128`. Reproducing the assay shows jet is actually **faster** than duty-4 fin at every mass `16..128` (at `mass 128`, mean speed `12.617` vs fin's `10.566`) with slightly higher mechanical-work COT (`0.00396` vs `0.00349`); jet's total COT advantage arises from **lower basal energy per distance traveled and lower slip cost**. Leg COT is strictly `∞` in open water (`null` in JSON) and finite on the bed (`0.00091–0.03052`).

---

## 2. Held-Out Ensemble Summary (`seeds 3001..3008`, 30 days = `28,800` ticks, 32 runs)

All 32 runs completed with `0` observed matter errors (`check()` every 2,400 ticks and at termination), identical per-seed initial `TOTAL_MATTER`, and balanced `[2,2,2,2]` founders in `evolve`, `scale_flat_actuators`, and `mass_capped` (`[0,8,0,0]` fixed in `single_actuator`).

*Pre-run implementation disclosures & post-audit provenance (Sol 6.1 audit):* (1) Prior to running the 32 held-out seeds, `model.ts` used `max(0.2, L^2)` in the slip denominator (reducing `mass=1` slip by ~4.6% vs unfloored `L^2`), omitted the `/4` factor in raw leg force, and charged leg swing cost `0.0025` under bed load (vs `0.004` in `PLAN.md`); all 4 arms share these exact physics. (2) Drag dissipation matches the exact backward-Euler identity to floating-point precision (relative error `< 6e-16`, max absolute `7.28e-11`). (3) In the archived `results.json` runs, `lastRelSpeed` was stored before floor projection and leg traction; post-audit `model.ts` was patched to store post-contact, post-traction relative speed (pre-clamp). (4) P1 correlates current actuator genes with current `log2(mass)` at tick `28,800`; P2 correlates `leg` with lifetime bed-contact fraction among survivors aged `>= 40` ticks.

| Mode | Survived | Final Pop | Max Gen | `[cilia, fin, jet, leg]` | `corr(cilia, log2 m)` | `corr(jet, log2 m)` | `corr(leg, bedFrac)` | Max Mass | `Re < 1` / `>= 1` | Speed Clamp |
|---|---:|---:|---:|---|---:|---:|---:|---:|---|---:|
| **`evolve`** | **8/8** | 250.0 | 24.0 | `[2.03, 1.80, 2.32, 1.85]` | +0.082 | -0.111 | +0.021 | 44.9 | 52.9% / 47.1% | 0.0009% |
| **`scale_flat_actuators`** | **8/8** | 296.1 | 25.6 | `[2.17, 1.91, 1.88, 2.04]` | +0.052 | +0.008 | -0.080 | 42.0 | 54.3% / 45.7% | 0.0011% |
| **`mass_capped`** | **8/8** | 314.3 | 26.6 | `[2.18, 1.59, 2.01, 2.22]` | +0.061 | +0.027 | -0.024 | 24.0 | 57.0% / 43.0% | 0.0016% |
| **`single_actuator`** | **8/8** | 244.5 | 22.8 | `[0.00, 8.00, 0.00, 0.00]` | 0.000 | 0.000 | 0.000 | 52.0 | 45.8% / 54.2% | 0.0018% |

---

## 3. Pre-Registered Paired Contrasts (Seed-Paired 2,000-Resample Bootstrap 95% CI)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Outcome |
|---|---:|---|---:|---|
| **P1:** `corr(cilia, log2 m)` (`evolve − scale_flat`) | `+0.030` | `[-0.135, +0.256]` | `3/8` | Null (predicted `< 0`, CI spans 0) |
| **P1:** `corr(cilia, log2 m)` (`evolve − mass_capped`)* | `+0.021` | `[-0.152, +0.205]` | `4/8` | Null (CI spans 0) |
| **P1:** `corr(jet, log2 m)` (`evolve − scale_flat`) | `-0.119` | `[-0.338, +0.100]` | `3/8` | Null (predicted `> 0`, CI spans 0) |
| **P1:** `corr(jet, log2 m)` (`evolve − mass_capped`)* | `-0.138` | `[-0.254, -0.0008]` | `1/8` | Opposite to prediction (`evolve < mass_capped`) |
| **P1:** `meanCilia` (`evolve − scale_flat`) | `-0.137` | `[-0.631, +0.292]` | `5/8` | Null (CI spans 0) |
| **P1:** `meanJet` (`evolve − scale_flat`) | `+0.437` | `[-0.197, +1.162]` | `5/8` | Null (CI spans 0) |
| **P2:** `corr(leg, bedFrac)` (`evolve − scale_flat`) | `+0.101` | `[-0.031, +0.261]` | `6/8` | Positive trend, CI spans 0 |
| **P2:** `corr(leg, bedFrac)` (`evolve − mass_capped`) | `+0.045` | `[-0.080, +0.174]` | `4/8` | Null (CI spans 0) |
| **P3:** `finalPop` (`evolve − single_actuator`) | `+5.50` | `[-28.63, +35.38]` | `6/8` | Null (CI spans 0) |

*\*Computed from the archived `results.json` rows using `experiment.ts`'s exact deterministic bootstrap procedure (`seed 3001` PRNG stream).*

---

## 4. Mechanistic Diagnosis
1. **Why a genuine physical COT crossover did not sort organisms by size:** Even though pure cilia beat jet by `13.5×` at `mass 1` and jet beat cilia by `4.1×` at `mass 128` in static COT, actual populations clustered around intermediate masses (`~5..20`, right near the `Re = 1` crossover where `cilia`, `fin`, and `jet` have nearly equal COT `0.0016–0.0036`) and spent energy overwhelmingly on basal upkeep + foraging encounter rate rather than transport COT alone.
2. **Equal-density simplex held cleanly:** With zero buoyancy or mass cheat across all 165 simplex allocations (`21,120` mass–allocation pairs verified identical in geometry and basal upkeep), `[cilia, fin, jet, leg]` remained near the `[2, 2, 2, 2]` neutral center (`[2.03, 1.80, 2.32, 1.85]` in `evolve` vs `[2.17, 1.91, 1.88, 2.04]` in `scale_flat_actuators`), confirming that strict equal-density Reynolds coupling did not drive multi-scale actuator-size partitioning.

---

## 5. Artifacts & Visual Check
- Day-30 visual capture: [`docs/ecology/rounds/30/evidence/seed3001-day32.png`](evidence/seed3001-day32.png) & [`docs/ecology/evidence/r30-gaitscale.png`](../../evidence/r30-gaitscale.png) (live frame past `skip=28800`; exact tick-28,800 JSON for seed 3001 has `pop 290`, `[c=2.65, f=0.77, j=1.44, l=3.14]`).
- Raw 32-run JSON & static COT table: [`docs/ecology/rounds/30/evidence/results.json`](evidence/results.json).
