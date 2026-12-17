# Round 35 (`brain`) — Held-Out Confirmation Results

**Verdict: Informative negative with audit qualifications (`32/32` survived, `0` observed matter errors) — no learning advantage was detected under the implemented protocol (`nutritiousFrac = 49.52%` vs `49.28%` `plasticity_off`, `Δ = +0.25 pp [-0.20, +0.67]`; `mean |F| = 0.00045` within `F ∈ [-8, 8]`; reversal-dish `AI_exp = +0.045` vs `+0.047` `naive`, `+0.048` `synReset`, and `+0.048` `lesion`, all CIs spanning zero). Importantly, independent audit revealed a directional heading confound in the archived frozen reversal dish (initial heading faced target B, inflating non-plastic directional `AI` and lowering latencies) plus protocol deviations from `PLAN.md` (see §1 & [`IMPL-REVIEW.md`](IMPL-REVIEW.md)), limiting stronger causal claims from the archived dish numbers.**

---

## 1. Held-Out Ensemble Summary (`seeds 3501..3508`, 30 days = `28,800` ticks, 32 runs)

All 32 runs survived (`32/32`) with `0` observed matter errors (`check()` every 2,400 ticks and at termination), verified pre-sensing ecology upkeep debit, strict freezing of unpaid `F`/`e` updates and `h = 0` reset, and verified zero-oracle isolation (hidden `epochParity`/`patchParity` never enter sensory inputs).

*Post-audit disclosures & pre-patch provenance (see [`IMPL-REVIEW.md`](IMPL-REVIEW.md)):*
1. **Archived dish heading confound (patched post-audit):** In the archived `results.json`, `assayReversalDish` set `yaw = mirror ? PI : 0` (`model.ts:370`), which rotated initial heading *with* target B so even a zero-weight straight cruiser achieved `AI_post = 1, latency = 0` (explaining `reactive_linear`'s `AI = +0.517`, `latency = 25` even though `reactive_linear` collapses A+B into summed chemical inputs and cannot distinguish flavors!). Post-audit, `model.ts:370` was patched to orthogonal counterbalanced headings (`±π/2`) independent of A/B mirror.
2. **Archived reward credit (patched post-audit):** In archived runs, `tickGain` added uncapped digestion `gain` before the `maxEnergyOf` cap (`model.ts:1010-1011`). Patched post-audit to credit actual capped energy-ledger increment `max(0, b.energy - eBefore)`.
3. **Simplified dish protocol vs `PLAN.md`:** Archived dish selected `meals >= 4` (falling back to all bodies, no `age >= 600` filter), omitted the energy-200 upkeep ledger inside the dish (fixed `eNorm`/`gNorm`, synthetic reward injection), and did not export eligibility/tested counts.
4. **Lesion semantics:** The `lesion` variant disables post-flip reward-driven `η` plasticity while allowing recurrence `h` to continue and existing `F` to decay (an effective-`η` plasticity lesion, **not** a recurrence lesion).
5. **Fast-weight bounds:** Implementation bounds are `F ∈ [-8, 8]` (not `[-1, 1]`). Scrambled `mean |F|` (`0.00027`) was `58.8%` of `evolve` (`0.00045`), so matched realized drift is not established.

| Mode | Survived | Final Pop | Max Gen | Mean `η` | Mean `|ρ|` | Mean `|F|` | Nutritious Bite % | Archived Dish Latency\* (Exp / Naive / SynReset / η-Lesion) | Archived Dish Post-Flip `AI`\* (Exp / Naive / SynReset / η-Lesion / NoFlip) |
|---|---:|---:|---:|---:|---:|---:|---:|---|---|
| **`evolve`** | **8/8** | 733.6 | 33.1 | 5.09 | 2.20 | 0.00045 | 49.52% | `450 / 487.5 / 450 / 425` | `+0.045 / +0.047 / +0.048 / +0.048 / +0.078` |
| **`plasticity_off`** | **8/8** | 747.3 | 31.9 | 5.19 | 2.19 | 0.00000 | 49.28% | `300 / 300 / 300 / 300` | `+0.203 / +0.203 / +0.203 / +0.203 / +0.203` |
| **`reward_scrambled`** | **8/8** | 755.4 | 31.8 | 4.49 | 2.39 | 0.00027 | 49.71% | `250 / 212.5 / 200 / 262.5` | `+0.221 / +0.222 / +0.222 / +0.236 / +0.237` |
| **`reactive_linear`** | **8/8** | 729.4 | 32.1 | 5.53 | 2.15 | 0.00000 | 50.39% | `25 / 25 / 25 / 25` | `+0.517 / +0.517 / +0.517 / +0.517 / +0.517` |

---

## 2. Pre-Registered Paired Contrasts (Seed-Paired 2,000-Resample Bootstrap 95% CI)

| Contrast | Mean Δ | 95% Bootstrap CI | Seed Wins | Outcome |
|---|---:|---|---:|---|
| **P1:** Archived dish latency (`evolve − plasticity_off`) | `+150.0` ticks | `[-437.5, +675.0]` | `6/8` (slower) | **No benefit detected** (confounded dish) |
| **P1:** Archived dish latency (`evolve − reward_scrambled`) | `+200.0` ticks | `[-275.0, +650.0]` | `5/8` (slower) | **No benefit detected** (confounded dish) |
| **P1:** Archived dish latency (`evolve − reactive_linear`) | `+425.0` ticks | `[+137.5, +725.0]` | `6/8` (slower) | **Confounded** (straight-heading bias favored linear cruiser) |
| **P1:** Archived post-flip `AI` (`evolve − plasticity_off`) | `-0.159` | `[-0.483, +0.147]` | `3/8` | **No benefit detected** |
| **P1:** Archived post-flip `AI` (`evolve − reward_scrambled`) | `-0.176` | `[-0.498, +0.126]` | `3/8` | **No benefit detected** |
| **P1:** Within-`evolve` `AI` (`exp − naive`) | `-0.0023` | `[-0.0215, +0.0156]` | `4/8` | **No benefit detected** |
| **P1:** Within-`evolve` `AI` (`exp − synReset`) | `-0.0032` | `[-0.0100, +0.0007]` | `3/8` | **No benefit detected** |
| **P1:** Within-`evolve` `AI` (`exp − η-lesion`) | `-0.0036` | `[-0.0274, +0.0155]` | `5/8` | **No benefit detected** (disables post-flip `η`, not recurrence) |
| **P2:** Plasticity rate `η` (`evolve − plasticity_off`) | `-0.099` | `[-1.406, +1.132]` | `4/8` | **No benefit detected** |
| **P2:** Nutritious bite share (`evolve − plasticity_off`) | `+0.25 pp` | `[-0.20, +0.67]` | `6/8` | **No benefit detected** (both ~49.4% random in live tank) |
| **P2:** Final population (`evolve − reactive_linear`) | `+4.25` | `[-34.88, +33.63]` | `5/8` | **No benefit detected** |

*Omitted contrasts disclosure:* `experiment.ts` did not export bootstrap CIs for `exp − noFlip`, `AI` vs `reactive_linear`, or within-`evolve` latency deltas (`exp` vs `naive`/`synReset`/`lesion`), noted as a protocol omission.

---

## 3. Scope of Conclusions
1. **Live-tank negative holds independently of the dish confound:** In the live 30-day reversal world, `evolve` achieved `49.52%` nutritious bites vs `49.28%` (`plasticity_off`, `Δ = +0.25 pp [-0.20, +0.67]`) and `49.71%` (`reward_scrambled`), with tiny realized synaptic weights (`mean |F| = 0.00045` vs `[-8, 8]` bounds) and no `η` selection above `plasticity_off`.
2. **Assay & recurrence limits:** Because the archived dish had the heading-to-B confound and simplified upkeep/selection rules, and because `lesion` disables post-flip `η` rather than recurrence `h`, these runs establish only that **no learning advantage was detected under the implemented protocol** — without proving equivalence, recurrence irrelevance, or a single sparse-reward mechanism.

---

## 4. Artifacts & Visual Check
- Day-30 visual capture: [`docs/ecology/rounds/35/evidence/seed3501-day32.png`](evidence/seed3501-day32.png) & [`docs/ecology/evidence/r35-brain.png`](../../evidence/r35-brain.png).
- Raw 32-run JSON: [`docs/ecology/rounds/35/evidence/results.json`](evidence/results.json).
- Independent audit record: [`docs/ecology/rounds/35/IMPL-REVIEW.md`](IMPL-REVIEW.md).
