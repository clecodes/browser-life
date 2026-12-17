# Round 16 Results — `venom` (Co-Evolving Lock-and-Key Chemical Arms Races)

## 1. Held-Out 4-Arm Confirmation (`8` Unseen Seeds `1601..1608`, `28,800` Ticks = 30 Days)

All **32/32 runs survived** to 30 days with **0 matter conservation errors** across all pools, continuous unconditional chemical upkeep (`0.004 * (toxinLoad + detoxLoad)`), contact-only zero-oracle bite toxicity, and fixed mean-Hamming (`h = 4`) evaluation in `neutral_tags`.

| Mode | Survived | Final Pop | Mean `toxinLoad` | Mean `detoxLoad` | Predation Bites | Chemical Spits | Non-Kin Contact `H` | `align ΔH` (diagnostic) | Top-5 Turnover | `natDiagExcess` | `stdDiagExcess` | `stdPastAdv` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** | 8/8 | 470.9 | **2.434** | **1.874** | 11,269 | **2,138** | 4.242 | −0.111 | 25.0% | +0.028 | **−0.021** | +0.054 |
| `neutral_tags` | 8/8 | 495.4 | 2.382 | **2.562** | 14,118 | 1,739 | 4.273 | +0.061 | 12.5% | +0.163 | **−0.021** | −0.050 |
| `static_chemistry` | 8/8 | 488.4 | 2.373 | **2.658** | 12,310 | 2,506 | 4.031 | −0.214 | 42.5% | −0.150 | +0.016 | −0.027 |
| `predation_off` | 8/8 | 481.0 | 1.949 | 1.881 | 0 | 0 | 4.000 | +0.236 | 17.5% | +0.109 | −0.014 | −0.055 |

### Pre-Registered Paired Contrasts Across 8 Unseen Seeds (2,000-Resample 95% Bootstrap CIs)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Verdict |
|---|---:|---|---:|---|
| **`evolve − neutral_tags` `stdDiagExcess`** (Primary) | **−0.001** | `[−0.127, +0.094]` | 5/8 | **Null — fails pre-registered ≥7/8 sign test; no Red Queen diagonal tracking** |
| `evolve − neutral_tags` `nativeDiagExcess` | −0.135 | `[−0.492, +0.196]` | 3/8 | Null |
| `static_chemistry − neutral_tags` `stdDiagExcess` | +0.037 | `[−0.030, +0.089]` | 6/8 | Null (CI crosses zero) |
| `evolve − neutral_tags` `meanToxinLoad` | +0.052 | `[−1.025, +0.964]` | 5/8 | Null |
| `evolve − predation_off` `meanToxinLoad` | +0.485 | `[−0.277, +1.188]` | 5/8 | Positive point estimate; CI spans zero across seeds |
| **`evolve − neutral_tags` `meanDetoxLoad`** | **−0.689** | **`[−0.948, −0.374]`** | 1/8 (`7/8` lower) | **Significant treatment reduction in predator `detoxLoad` under `evolve`** |
| `evolve − neutral_tags` `alignDeltaH` (diagnostic) | −0.171 | `[−0.471, +0.144]` | 3/8 | Uninterpretable as contemporaneous alignment (see caveat below) |

## 2. Scientific Verdict — Informative Negative on Red Queen Key Tracking, With Significant `detoxLoad` Treatment Contrast

1. **No detectable lock-and-key Red Queen tracking over 30 days.** Across archived Day 10, 20, and 30 cohorts, the double-centered standardized-load cross-epoch diagonal residual (`stdDiagExcess`) in `evolve` (`−0.021`) was indistinguishable from mean-Hamming-matched `neutral_tags` (`−0.021`, `Δ = −0.001 [−0.127, +0.094]`, `5/8` wins, below the pre-registered `7/8` threshold).
2. **Significant treatment reduction in `detoxLoad` under `evolve` (`−0.689 [−0.948, −0.374]`).** Although chemical deterrence operated strongly (`2,138` chemical spits/run in `evolve`, `1,739` in `neutral_tags`, `2,506` in `static_chemistry`), `meanDetoxLoad` in `evolve` (`1.874`, near `predation_off`'s `1.881`) finished significantly lower than in `neutral_tags` (`2.562`) and `static_chemistry` (`2.658`). A plausible hypothesis consistent with this contrast is that fluctuating multi-key prey chemistry (`H = 4.24` across ~`60+` active keys) lowers the expected return on specialist `detoxLoad` compared to fixed `h = 4` or non-mutating keys, though this contrast alone establishes the treatment effect rather than uniquely isolating key diversity as its mechanism.

### Methodological Caveats (Per Independent Audit)
- **`neutral_tags` parity:** Fixing `h = 4` matches the mean random-key Hamming distance, not exact mean damage, because `max(0, ...)`, spit probability, and assimilation efficiency are nonlinear in `h`.
- **`alignDeltaH` caveat:** `meanNonKinContactH` integrates contacts across all 30 days whereas `shuffledH` samples Day-30 survivors without bite-eligibility matching; accordingly, `alignDeltaH` is reported only as a diagnostic and not used to claim absence of instantaneous contact alignment.

## 3. Visual Inspection & Browser Evidence

Live capture of `/venom/?seed=1601&skip=29160` (`docs/ecology/rounds/16/evidence/seed1601-day32.png` and `docs/ecology/evidence/r16-venom.png`): `374` bodies at Day 32.6 (`gen 27`, `67` active 8-bit toxin keys, `10,216` living bites, `1,796` chemical spits).
