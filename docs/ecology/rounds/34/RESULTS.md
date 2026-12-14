# Round 34 (`reggraph`) — Held-Out Confirmation Results

**Verdict: Informative negative (`32/32` survived, `0` observed matter errors) — under this protocol, adding an evolvable bounded integer 3-effector regulatory graph (`(P, M, G)` summing to `8` where `P` scales phototrophy, `M` scales mouth feeding, and `G` scales digestion/growth; paid upkeep `0.005` per active edge per tick; 4 discrete cues `light`, `nutrient`, `energy`, `bed`) produced no detected advantage over `cue_scrambled` (lagged donor-cue control), `constitutive_only`, or `neutral_edges` across active edges `A`, lifetime firing fraction `F`, plasticity `Π`, light-coupled shift `ΔP_light`, population, or 50/50 paired clonal competition (`assayPlasticityPays`: `48.1%`, `Δ = -1.85% [-4.69%, +1.45%]`, `2/8` wins). Every pre-registered 95% bootstrap interval spanned zero.**

---

## 1. Held-Out Ensemble Summary (`seeds 3401..3408`, 30 days = `28,800` ticks, 32 runs)

All 32 runs survived (`32/32`) with `0` observed matter errors (`check()` every 2,400 ticks and at termination). `constitutive_only` and `neutral_edges` matched exposed physical state, population (`338.875`), `maxGeneration` (`35.875`), and mean `(P, M, G)` bit-for-bit across all 8 seeds, verifying exact physical neutrality of `neutral_edges`.

*Audit disclosures (see [`IMPL-REVIEW.md`](IMPL-REVIEW.md)):*
- **Lifetime firing fraction `F` (endpoint deviation from `PLAN.md:30`):** In the archived runs, `F` (`meanF`) accumulated edge-firing counts normalized over each surviving body's **lifetime** (`edgeFireCount / edgeEvalTicks`) rather than the planned rolling **last 960 ticks**, and threshold firing can occur even when share saturation prevents an actual effort transfer. Accordingly, `F` is reported as *Lifetime Edge-Firing Fraction*, not late-window effort fluctuation.
- **`cue_scrambled` qualification:** Implemented as a **lagged donor-cue control** (recording one randomly chosen donor's 4-cue vector per tick into a ring buffer and sampling lagged history with replacement, with synthetic warm-start vectors on Day 1 and pre-upkeep donor energy), rather than exact simultaneous population-distribution matching.
- **Paired clonal assay (`assayPlasticityPays`):** A symmetric **50/50 competition** (equal clone counts, matched slots and seeds, slot reversal, mutation off) between evolved Day-30 `evolve` genotypes and their own zero-edge constitutive clones; it evaluates the combined effect of dynamic switching plus edge upkeep (`50.0%` in control rows is an unrun placeholder).

| Mode | Survived | Final Pop | Max Gen | Mean Edges `L` | Active Edges `A` | Lifetime Firing Fraction `F`\* | Plasticity `Π` | `ΔP_light` (Lit − Dark) | Mean `(P, M, G)` | 50/50 Edged vs Edgeless Share (`assayPlasticityPays`) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---:|
| **`evolve`** | **8/8** | 349.8 | 35.4 | 2.047 | 2.039 | 0.808 | 0.616 | `-0.047` | `(2.40, 2.22, 3.38)` | `48.1%` |
| **`cue_scrambled`**\* | **8/8** | 349.1 | 35.5 | 1.542 | 1.533 | 0.889 | 0.536 | `+0.045` | `(2.28, 2.45, 3.26)` | `50.0%` (unrun) |
| **`constitutive_only`** | **8/8** | 338.9 | 35.9 | 0.000 | 0.000 | 0.000 | 0.000 | `0.000` | `(2.25, 2.33, 3.42)` | `50.0%` (unrun) |
| **`neutral_edges`** | **8/8** | 338.9 | 35.9 | **2.690** | 0.000 | 1.154 | 0.791 | `+0.144` | `(2.25, 2.33, 3.42)` | `50.0%` (unrun) |

---

## 2. Pre-Registered Paired Contrasts (Seed-Paired 2,000-Resample Bootstrap 95% CI)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Outcome |
|---|---:|---|---:|---|
| **P1:** Active edges `A` (`evolve − cue_scrambled`) | `+0.506` | `[-0.182, +1.197]` | `5/8` | **No evidence detected** (CI spans 0) |
| **P1:** Lifetime firing `F` (`evolve − cue_scrambled`) | `-0.080` | `[-0.381, +0.183]` | `4/8` | **No evidence detected** (lifetime-window deviation disclosed) |
| **P1:** Plasticity `Π` (`evolve − cue_scrambled`) | `+0.081` | `[-0.091, +0.236]` | `5/8` | **No evidence detected** |
| **P1:** Light-coupled photo shift `ΔP_light` (`evolve − cue_scrambled`) | `-0.092` | `[-0.233, +0.027]` | `4/8` | **No evidence detected** |
| **P2:** Total edges `L` (`evolve − neutral_edges`) | `-0.643` | `[-1.431, +0.098]` | `2/8` | **No evidence detected** (downward trend, CI spans 0) |
| **P2:** Final population (`evolve − constitutive_only`) | `+10.88` | `[-23.62, +44.25]` | `4/8` | **No evidence detected** |
| **P2:** 50/50 paired competition (`edgedWinShare − 0.50`, `evolve`) | `-1.85%` | `[-4.69%, +1.45%]` | `2/8` | **No evidence detected** (combines switching + upkeep) |

---

## 3. Scope of Conclusions
1. **No detected adaptive GRN advantage under this protocol:** Across all 7 pre-registered paired contrasts, every 95% bootstrap interval spanned zero (`meanL` vs `neutral_edges` trended downward `-0.643 [-1.431, +0.098]`, `meanA` vs `cue_scrambled` trended upward `+0.506 [-0.182, +1.197]`, and `assayPlasticityPays` averaged `48.1% [-4.69%, +1.45%]` relative to `50%`).
2. **Interpretation limits:** Because every CI spans zero and `assayPlasticityPays` bundles switching benefits with `0.005/edge/tick` upkeep, these results establish only that dynamic GRN regulation produced no detected net advantage over 30 days (~35 generations) under these parameters—not proof of constitutive optimality or isolated upkeep pruning.

---

## 4. Artifacts & Visual Check
- Day-30 visual capture: [`docs/ecology/rounds/34/evidence/seed3401-day32.png`](evidence/seed3401-day32.png) & [`docs/ecology/evidence/r34-reggraph.png`](../../evidence/r34-reggraph.png).
- Raw 32-run JSON: [`docs/ecology/rounds/34/evidence/results.json`](evidence/results.json).
- Independent audit record: [`docs/ecology/rounds/34/IMPL-REVIEW.md`](IMPL-REVIEW.md).
