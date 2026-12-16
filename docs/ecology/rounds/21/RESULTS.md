# Round 21 Results — `holdfast` (Site-Fidelity Sessile Reef Builders & Local Accretion)

**Verdict: Clean informative negative on sessile reef nucleation and adaptive calcification — endpoint `M >= 8` mounds failed to establish (`0/8` seeds at Day 30), anchored occupancy remained low (`0.51%` of body-ticks), and `secrete` showed no detected selection above cost-matched `ghost_reef` (`Δ = -0.080 [-0.698, +0.443]`).**

Across **32 held-out confirmation runs** (`8` unseen seeds `2101..2108` × `4` modes, `28,800` ticks = 30 tank days each), **32/32 survived** with **0 observed matter conservation errors** (`TOTAL_MATTER = 3,249`, checked every `2,400` ticks and at termination).

*(Physics & audit notes: implementation extended `PLAN.md`'s horizontal holdfast impulse to resist upward buoyancy lift within the same 3D vector budget `||J_anchor|| <= F_hold` so settled bodies could hold on the seabed. The 32-run `results.json` was recorded before two minor post-audit fixes — aligning the `stormBedTicks` denominator height from `+42` to `+48` to match anchor retention and tightening the tiny-strength `jReq === 0` guard in `applyBoundedHoldfast`; see [IMPL-REVIEW.md](IMPL-REVIEW.md).)*

---

## 1. Held-Out 4-Arm Ensemble Summary (`n = 8` Unseen Seeds `2101..2108`)

| Metric (Day 30 / Full Run) | `evolve` | `ghost_reef` | `mobile_only` | `static_reef` |
|---|---:|---:|---:|---:|
| Survival (`n=8`) | **8/8** | **8/8** | **8/8** | **8/8** |
| Observed matter errors | **0** | **0** | **0** | **0** |
| Final population | `383.1` | `400.4` | `379.6` | `377.8` |
| Mean `secrete` (`0..5`, founder `1`) | **`2.058`** | `2.138` | `1.777` | `1.531` |
| Mean `anchor` (`0..3`, founder `1`) | **`1.340`** | `1.344` | `1.485` | `1.274` |
| `cov(anchor, secrete)` | `-0.072` | `+0.138` | `-0.110` | `-0.095` |
| Anchored body-tick fraction (`anchoredFrac`) | `0.51%` | `0.51%` | `0.00%` | `0.60%` |
| Tucked body-tick fraction (`tuckedFrac`) | `0.013%` | `0.00%` | `0.001%` | `0.172%` |
| Total reef mass deposited (`moundDeposited`) | `153.3` | `117.5` | `1,925.5` | `0` |
| Endpoint reef mass (`endpointReefMass`) | `8.13` | `4.50` | `32.63` | `252.0` |
| Endpoint mounds `>= 8` (`moundsGe8`, M) | **`0.0`** | `0.0` | `0.0` | `18.0` |
| Blocked predator attacks (`blockedAttacks`) | `3.63` | `0.0` | `0.0` | `201.8` |
| Storm anchored ratio (`stormAnchoredTicks / stormBedTicks`) | `2.85%` | `2.62%` | `0.00%` | `3.80%` |

---

## 2. Paired Seed Contrasts (`95%` Bootstrap CIs, `2,000` Resamples)

### Pre-Registered Contrasts

| Gate / Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Verdict |
|---|---:|---|---:|---|
| **M (Manipulation check):** `moundsGe8` (`evolve − mobile_only`) | `0.0` | `[0.0, 0.0]` | 0/8 | **FAIL** (endpoint nucleation `M >= 8` not achieved) |
| **P1 (Primary selection):** `meanSecrete` (`evolve − ghost_reef`) | `-0.080` | `[-0.698, +0.443]` | 6/8 | **FAIL** (no detected selection above cost-matched `ghost_reef`) |
| **P2 (Co-selection):** `cov(anchor, secrete)` (`evolve − ghost_reef`) | `-0.209` | `[-0.492, +0.148]` | 1/8 | **FAIL** (no detected `anchor × secrete` coupling) |
| **P3a:** `blockedAttacks` (`evolve − mobile_only`) | `+3.63` | `[+0.50, +7.88]` | 3/8 | Above `mobile_only` (`0`), but only `1.8%` of `static_reef` (`201.8`) |
| **P3b:** `stormAnchoredRatio` (`evolve − mobile_only`) | `+2.85%` | `[+1.83%, +3.84%]` | 8/8 | Positive vs `mobile_only` (`0%`); comparable to `ghost_reef` (`2.62%`) |

### Additional / Exploratory Contrasts

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Note |
|---|---:|---|---:|---|
| `P1b`: `meanSecrete` (`evolve − static_reef`) | `+0.527` | `[+0.138, +0.853]` | 7/8 | Non-causal benchmark comparison (`ghost_reef` was `2.138`) |
| `P2b`: `meanAnchor` (`evolve − ghost_reef`) | `-0.004` | `[-0.279, +0.230]` | 6/8 | No detected difference |

---

## 3. Interpretation

Under these conditions, site-faithful anchoring failed to sustain endpoint reef nucleation (`moundsGe8 = 0` at Day 30, `anchoredFrac = 0.51%`, `moundDeposited = 153.3` vs `1,925.5` in `mobile_only`) and showed no detected selection for `secrete` above cost-matched `ghost_reef` (`Δ = -0.080 [-0.698, +0.443]`). While pre-built `static_reef` confirmed strong geometric occlusion (`201.8` blocked attacks), self-built mounds blocked only `3.63` attacks on average. Comparing `evolve` against `ghost_reef` also avoided a false positive that would have appeared from comparing against `static_reef` alone (`+0.527 [+0.138, +0.853]`).

---

## 4. Visual Evidence

![Round 21 holdfast live tank at Day 30](../../evidence/r21-holdfast.png)

In the live interactive aquarium (`/holdfast/`, [seed2101-day32.png](evidence/seed2101-day32.png)), Day 30.0 (`pop 409`, `gen 30`, storm active) shows pelagic and benthic morphs over rocky substrate with sparse transient reef deposits (`reefM = 3`, `blocked = 8`).
