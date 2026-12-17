# Round 17 Results — `gait` (Multi-Actuator Embodied Locomotion)

## 1. Held-Out 4-Arm Confirmation (`8` Unseen Seeds `1701..1708`, `28,800` Ticks = 30 Days)

All **32/32 runs survived** to 30 days with **0 matter conservation or unilateral-contact errors**. Prior unit tests (`apps/lab/test/gait.test.ts`) verified non-increasing water-relative kinetic energy under implicit quadratic drag, exact `fin + jet + leg === 6` simplex conservation, `normalLoad === 0 => tractionForce === 0`, and deterministic mechanical crossover between pure-leg (`[0,0,6]`) and pure-fin (`[6,0,0]`) specialists across seabed vs mid-water habitats.

| Mode | Survived | Final Pop | Mean `fin` | Mean `jet` | Mean `leg` | Mean `duty` | Bed Frac | `ρ(leg, bed)` | Best Sil | `legVar` | `cotCrossover` | Total Meals |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** | 8/8 | **504.9** | **2.608** | **0.592** | **2.800** | 5.22 | 14.7% | +0.066 | 0.430 | 1.71 | +0.639 | **24,386** |
| `single_actuator` | 8/8 | 420.1 | 2.234 | **1.943** | 1.822 | 5.34 | 13.7% | −0.045 | 0.422 | 1.89 | +0.357 | **11,904** |
| `no_bed_traction` | 8/8 | 459.3 | 2.354 | **0.721** | **2.925** | 4.87 | 22.5% | +0.057 | 0.417 | 1.54 | +0.717 | 20,602 |
| `free_thrust` | 8/8 | 476.6 | 1.811 | **2.289** | 1.901 | 5.04 | 22.4% | −0.017 | 0.389 | 1.89 | +0.639 | 30,175 |

### Pre-Registered Paired Contrasts Across 8 Unseen Seeds (2,000-Resample 95% Bootstrap CIs)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Verdict |
|---|---:|---|---:|---|
| `evolve − single_actuator` `ρ(leg, bed)` | +0.111 | `[−0.050, +0.272]` | 5/8 | **Null — CI crosses zero** |
| `evolve − no_bed_traction` `ρ(leg, bed)` | +0.009 | `[−0.183, +0.206]` | 4/8 | **Null — no traction-specific habitat sorting** |
| `evolve − no_bed_traction` `meanLeg` | −0.125 | `[−0.810, +0.552]` | 4/8 | **Null — no detected leg advantage from ground traction** |
| `evolve − single_actuator` `bestSilhouette` | +0.008 | `[−0.025, +0.041]` | 5/8 | **Null — clustering matches 28-point simplex neutral drift** |
| `evolve − single_actuator` `cotCrossover` | +0.281 | `[−0.359, +0.953]` | 4/8 | **Null — no evolved reciprocal crossover above neutral drift** |
| `evolve − free_thrust` `finalPop` | +28.25 | `[−21.63, +80.63]` | 5/8 | Null (CI spans zero; `8/8` survival in both) |

### Exploratory Post-Hoc Contrasts (Independently Audited, 2,000-Resample 95% CIs)
- **`evolve − single_actuator` `meanJet`:** `−1.352 [−1.928, −0.764]` (`8/8` seeds lower in `evolve`: `0.39–0.82` vs `0.85–3.31`).
- **`evolve − single_actuator` `totalMeals`:** `+12,482 [+4,126, +20,662]` (`2.05×` foraging throughput when organisms can reallocate away from fixed `[2, 2, 2]`).

## 2. Scientific Verdict — Exploratory Pulse-Jet Purging, Informative Negative on Multi-Gait Branching

1. **Informative negative on multi-gait pelagic-vs-benthic branching.** None of the pre-registered multi-gait contrasts (`ρ(leg, bed)`, `meanLeg` vs `no_bed_traction`, simplex `bestSilhouette`, or `cotCrossover`) exceeded null expectations:
   - Simplex silhouette in `evolve` (`0.430`) was indistinguishable from fixed-`[2,2,2]` neutral drift (`0.422`, `Δ = +0.008 [−0.025, +0.041]`).
   - `ρ(leg, bedFrac)` (`+0.066`) did not distinguishably exceed `single_actuator` (`−0.045`, CI `[−0.050, +0.272]`) or `no_bed_traction` (`+0.057`, CI `[−0.183, +0.206]`).
   - `meanLeg` reached `2.925` even in `no_bed_traction` (`F_leg ≡ 0`), consistent with the hypothesis that `leg` expansion largely absorbed simplex budget vacated by purging `jet`, though the null CI (`[−0.810, +0.552]`) does not uniquely establish this mechanism.
2. **Exploratory signal: strong selection against high-slip mantle pulse-jets.** Both active-actuator arms strongly purged `jet` (`0.592` in `evolve`, `0.721` in `no_bed_traction` vs `1.943` in `single_actuator` and `2.289` in `free_thrust`; exploratory `evolve − single_actuator` CI `[−1.928, −0.764]`), accompanied by a `2.05×` exploratory increase in `totalMeals` (`+12,482 [+4,126, +20,662]`).

### Control & Metric Qualifications (Per Independent Audit)
- `single_actuator` holds the three-actuator physics fixed at `[2, 2, 2]` while genes drift neutrally; `free_thrust` replaces pulsed fin/jet thrust with continuous directional thrust while retaining duty-dependent drag, jet-assisted turning, and locomotion costs.
- `cotCrossover` caps individual COTs (including immobile sentinel `999`) at `2.0` and sums bed + water advantages; in `evolve`, mid-water contributes `0.6371` of the `0.6387` mean while seabed contributes `0.0016`.

## 3. Visual Inspection & Browser Evidence

Live capture of `/gait/?seed=1701&skip=29160` (`docs/ecology/rounds/17/evidence/seed1701-day32.png` and `docs/ecology/evidence/r17-gait.png`): `425` bodies at Day 31.5 (`gen 27`, `fin 1.59`, `jet 1.65`, `leg 2.76`, `bedFrac 14.1%`, `24,274` meals).
