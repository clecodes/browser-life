# Round 33 (`signaling`) — Held-Out Confirmation Results

**Verdict: Informative negative (`32/32` survived, `0` observed matter errors) — adding a zero-oracle local chemical/optical signal kernel (`R_SIG = 384u` around the advected emitter `(3u, 1.5v, 3w)`, `sigAmp ∈ 0..5`, `sigHue ∈ 0..7`, `rHue ∈ 0..7`, pre-contact mouth bite gate) on top of Round 32's high-turnover venom world yielded no detected evidence of honest aposematism (`ρ(sigAmp, toxinLoad) = -0.079` vs `-0.178` in `signal_off`, `Δ = +0.099 [-0.094, +0.283]`, `4/8`; vs `-0.014` in `predator_blind`, `Δ = -0.065 [-0.211, +0.084]`, `3/8`), Müllerian hue convergence among signaling defended genotypes (`H = 2.154` vs `2.150`), or excess Batesian mimic-genotype prevalence (`2.00%` vs `2.21%` in `deception_blocked`). Predators showed a descriptive, uncertain upward trend in food-hue signaling genotype fraction (`lurePredFrac = 19.6%` vs `8.3%` in `signal_off`, `Δ = +11.32 pp [-0.68, +24.57]`, exact `8^8` bootstrap `[-0.795, +24.413] pp`, `5/8` wins, spanning zero).**

---

## 1. Held-Out Ensemble Summary (`seeds 3301..3308`, 30 days = `28,800` ticks, 32 runs)

All 32 runs survived (`32/32`) with `0` observed matter errors (`check()` every 2,400 ticks and at termination), verified zero-oracle hidden-toxin invariance, and matched upkeep priority across all four modes (`apps/lab/test/signaling.test.ts`).

*Audit qualifications (see [`IMPL-REVIEW.md`](IMPL-REVIEW.md)):*
- `batesianMimicCount` / `batesianMimicFrac` classify by **genetic** `sigAmp >= 2` rather than active emitted `activeSig >= 2` (hence `deception_blocked` shows non-zero genotype proxies whose actual emission is capped by `activeToxin`). The pre-registered **Batesian per-contact avoidance endpoint is marked unevaluated** because archived per-contact ratios tracked only surviving Day-30 bodies without exporting raw contact/bite denominators.
- `defendedHueEntropy` was computed on defended **signaling** bodies (`toxinLoad >= 4 && sigAmp >= 2`) rather than all `toxinLoad >= 4` bodies as written in `PLAN.md:35` (protocol deviation disclosed).
- `ΔbiteGate` (listed as `deltaBiteRate` in JSON) evaluates the frozen predator's deterministic **conditional bite-gate opening difference** between `sigMouth = 0.6` and `sigMouth = 0` rather than a full encounter-level bite probability.
- The `R_SIG = 384u` biweight kernel is centered on the current-advected emitter position `(x + 3u, y + 1.5v, z + 3w)` (local and zero-oracle, displaced slightly from source body centers under current).

| Mode | Survived | Final Pop | Max Gen | `ρ(sigAmp, toxin)` | Mean `sigAmp` | Mean `toxinLoad` | Defended Sig `H(hue)`\* | Mimic-Genotype %\* | Lure-Genotype Pred % | Conditional `ΔbiteGate`\* | Bite Abstentions | Venom Rejects |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`evolve`** | **8/8** | 308.6 | 43.8 | `-0.079` | 1.516 | 4.553 | 2.154 | 2.00% | **19.6%** | `-0.288` | 26,175 | 11,522 |
| **`signal_off`** | **8/8** | 291.1 | 50.5 | `-0.178` | 1.747 | 4.766 | 2.150 | 1.29% | 8.3% | `-0.394` | 7,164 | 14,214 |
| **`deception_blocked`** | **8/8** | 288.6 | 49.6 | `-0.081` | 1.618 | 4.631 | 2.371 | 2.21% | 16.6% | `-0.273` | 19,825 | 12,595 |
| **`predator_blind`** | **8/8** | 298.4 | 44.5 | `-0.014` | 1.308 | 4.758 | 2.430 | 0.43% | 9.9% | `0.000`\*\* | 10,888 | 12,250 |

*\*\*In `predator_blind`, `ΔbiteGate = 0.000` by construction because receiver ablation zeroes `sigMouth` in the cue-swap assay.*

---

## 2. Pre-Registered Paired Contrasts (Seed-Paired 2,000-Resample Bootstrap 95% CI)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Outcome |
|---|---:|---|---:|---|
| **P1:** `ρ(sigAmp, toxinLoad)` (`evolve − signal_off`) | `+0.099` | `[-0.094, +0.283]` | `4/8` | **No evidence detected** (broad CI spans 0) |
| **P1:** `ρ(sigAmp, toxinLoad)` (`evolve − predator_blind`) | `-0.065` | `[-0.211, +0.084]` | `3/8` | **No evidence detected** |
| **P1:** Conditional `ΔbiteGate` (`evolve − signal_off`) | `+0.106` | `[-0.060, +0.272]` | `5/8` | **No evidence detected** (`signal_off` drifted more negative `w16 = -0.91` vs `+0.06` in `evolve`) |
| **P1:** Conditional `ΔbiteGate` (`evolve − predator_blind`) | `-0.288` | `[-0.386, -0.198]` | `0/8` | **Mechanical artifact** (`predator_blind` zeroes receiver in assay; not evolved selectivity above `signal_off`) |
| **P2:** Defended signaling `H(sigHue)` (`evolve − signal_off`) | `+0.004` | `[-0.346, +0.327]` | `5/8` | **No evidence detected** (computed on `toxinLoad >= 4 && sigAmp >= 2`) |
| **P2:** Mean `sigAmp` (`evolve − signal_off`) | `-0.231` | `[-1.318, +0.763]` | `3/8` | **No evidence detected** |
| **P2:** Mimic-genotype % (`evolve − deception_blocked`) | `-0.22 pp` | `[-5.28, +4.80]` | `4/8` | **No evidence detected** (genotype proxy; per-contact avoidance unevaluated) |
| **P2:** Mimic-genotype % (`evolve − predator_blind`) | `+1.56 pp` | `[-0.72, +4.89]` | `3/8` | **No evidence detected** |
| **P2:** Lure-genotype predator % (`evolve − signal_off`) | `+11.32 pp` | `[-0.68, +24.57]` *(exact `8^8`: `[-0.795, +24.413]`)* | `5/8` | **Descriptive, uncertain trend spanning zero** |

---

## 3. Mechanistic Interpretation & Hypotheses
1. **Metabolic cost vs direct chemical rejection:** Under Round 32's lock-and-key chemistry, defended prey already survive rejected bites (`11,522` rejects/run in `evolve`) without paying `0.003 * sigAmp/tick` for a pre-contact beacon. Over 30 days (~44–50 generations), we did not detect statistically separated aposematic coupling or receiver-mediated avoidance above `signal_off`.
2. **Receiver-side bite-gate drift was caught by `signal_off`:** In `evolve`, predators abstained `26,175` times and showed `ΔbiteGate = -0.288`, which would look positive against `predator_blind` (`0.000` by construction) — yet `signal_off` drifted to `ΔbiteGate = -0.394` (`meanW16 = -0.914` vs `+0.055` in `evolve`), preventing a false positive.
3. **Working hypothesis for the descriptive lure-genotype trend (`+11.32 pp`, CI spanning zero):** Because carcass/feed snow motes emit at `hue = 0`, predators carrying `sigHue ∈ {7, 0, 1}` might benefit if prey evolve positive `sigLR` steering toward food-hue plumes. However, founders start with zero signal-steering weights and no emission-ablation attraction or capture assay was run here, so testing whether lure emission causally attracts prey remains an open hypothesis for future work.

---

## 4. Artifacts & Visual Check
- Day-30 visual capture: [`docs/ecology/rounds/33/evidence/seed3301-day32.png`](evidence/seed3301-day32.png) & [`docs/ecology/evidence/r33-signaling.png`](../../evidence/r33-signaling.png).
- Raw 32-run JSON: [`docs/ecology/rounds/33/evidence/results.json`](evidence/results.json).
- Independent audit record: [`docs/ecology/rounds/33/IMPL-REVIEW.md`](IMPL-REVIEW.md).
