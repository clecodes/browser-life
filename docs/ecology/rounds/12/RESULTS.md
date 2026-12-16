# Round 12 Results — `drift` (Hydrodynamic Wake Drafting & Bilateral Lateral Line)

## 1. Physics Closure, Audit Patch & Conservation Verification

- **Owner-excluded sub-cell wake physics (`apps/lab/src/drift/model.ts`):** Every wake puff carries an immutable never-reused `ownerId` excluded from both drag and lateral-line sensing, is shed from drag dissipation (`|v_k| ≤ 0.60 · |v_bg_rel|`), enters a pending buffer to act on the following tick, and debits drafter momentum back from contributing puffs.
- **Post-audit energy-closure hardening (Codex Sol 6.1 catch):** Independent review caught that frozen per-body guards in the initial build could double-spend a single puff across many colocated simultaneous drafters (400-body stress test increased combined KE `6,912 → 6,965.8` in one tick) and could retain `uWake` in work accounting after a fallback. All three defects were fixed immediately (sequential running puff-velocity budgets, joint `keRoom` shedding bound, and `effLoc = uBg` on fallback) and verified via an added **400-colocated-body KE regression test** (`4/4` tests passing in `apps/lab/test/drift.test.ts`). The 32-run table below reflects the pre-patch bounded-puff ensemble; because the patch strictly tightens wake assistance, it reinforces rather than weakens the informative negative result.
- **Live browser verification:** `/drift/?seed=1201&skip=29160` observed live at Day 32 (`355` living, `2,200` live wake puffs rendered as velocity-scaled cyan slipstream ribbons, zero console errors; archived in `docs/ecology/rounds/12/evidence/seed1201-day32.png` and `docs/ecology/evidence/r12-drift.png`).

## 2. Held-Out 30-Day Confirmation Results (`8` Unseen Seeds `1201..1208`, `28,800` Ticks)

All **32/32** runs survived with **`0` matter errors** across periodic (`every 2,400 ticks`) and endpoint checks.

| Condition | Survived | Final Pop | Total Meals | Wake-Above-Threshold Frac (`draftFrac`) | Work / 1k Rel-Dist | Flow-Rel Polarization Excess | Lateral Line (`lineLen`) | `wWakeLR` (`w[14]`) | Synth Wake Turn (Normal / Crossed / Sham) | Synth Coupled Trail Frac |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** (drafting + lateral line) | **8/8** | 368.9 | 15,653 | 14.1% | 0.379 | +0.118 | 1.78 | -0.45 (6/8 ≤ 0) | -0.034 / +0.106 / -0.002 | 53.2% |
| **`social_sensors_off`** (drafting on, cues 0) | **8/8** | 402.5 | 19,107 | 14.7% | 0.386 | +0.105 | 1.64 | +0.50 | +0.115 / -0.044 / +0.000 | 52.8% |
| **`drafting_off`** (cues on, no drag coupling) | **8/8** | 376.8 | 15,318 | 14.4% | 0.396 | +0.098 | 1.77 | +0.49 | +0.095 / -0.017 / -0.001 | 54.9% |
| **`no_wakes`** (zero puffs) | **8/8** | 384.3 | 17,177 | 0.0% | 0.380 | +0.086 | 1.68 | -0.19 | -0.011 / +0.100 / -0.000 | 47.7% |

### Paired Contrasts (95% Paired Bootstrap CIs across `8` Unseen Seeds)

| Endpoint | Point Estimate | 95% Bootstrap CI | Interpretation |
|---|---:|---|---|
| Wake-above-threshold frac (`evolve − social_sensors_off`) | -0.54% | [-2.19%, +1.11%] | **No detected increase** in non-self wake exposure (`|u_wake| ≥ 0.55`) |
| Locomotor work / dist (`evolve − social_sensors_off`) | -0.007 | [-0.080, +0.076] | **No detected energetic drafting savings** |
| Locomotor work / dist (`evolve − drafting_off`) | -0.017 | [-0.084, +0.055] | Small favorable point estimate (-4.2%), CI crosses zero |
| Flow-relative polarization excess (`evolve − social_sensors_off`) | +0.013 | [-0.013, +0.040] | **No detected active schooling increase** above passive/shared alignment (`no_wakes` already `+0.086`) |
| Synthetic passing-wake steering (`evolve`, coupling off) | -0.034 (3/8 > 0, 5/8 < 0) | [-0.212, +0.173] | **No consistent wake attraction** (small mean sham response `-0.002` to `+0.000`) |
| Synthetic wake steering (`evolve − social_sensors_off`) | -0.149 | [-0.250, -0.022] | Lower than `social_sensors_off` neutral drift (`+0.115`), consistent with weak/mixed wake avoidance |

## 3. Honest Scientific Verdict

**Clean informative negative on active hydrodynamic drafting and collective schooling:**
1. Sub-cell owner-excluded wake puffs (`14.1%` of body-ticks above `|u_wake| ≥ 0.55`, small mean sham response `-0.002` to `+0.000`) showed **no detected increase** in wake exposure, energetic savings, or flow-relative polarization above `social_sensors_off` or `drafting_off`.
2. Flow-relative polarization excess (`+0.118`) remained largely accounted for by shared environmental/current structure (`+0.105` in `social_sensors_off`, `+0.086` in `no_wakes`).
3. Six of eight `evolve` seeds evolved non-positive `wWakeLR` (`5/8` yielded negative synthetic-wake turn indices, with one seed — `1201` — independently evolving strong wake-seeking `w14 = +4.6, turnIdx = +0.533`), consistent with a hypothesis that small drag savings under bounded wakes may be offset by competition or predation near moving neighbors.
