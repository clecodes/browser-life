# Escaping an evolutionary plateau in Cadence Garden

**15 December 2026 · Experimental proposal · No changes to registered physics**

**Start with the mutation path.** Test whether a controller edit that leaves the body behaving the same can make a later edit useful. We already have nine examples in which the first edit was physically silent for 100 steps on two seeds and changed the consequence of the second. None showed a consistent terminal mass advantage over both its parent and the second edit alone.

The first deliverable should be a comparison of four related genomes on a tracked recovery task. Keep the existing simulator. Only build a heritable change to mutation if the simpler experiment finds useful paths and an equal-budget search can exploit them.

[Study and measured results](STUDY.md) · [25 candidate paths](routes.csv) · [Short-world observations](worlds.csv) · [Reproduce the study](reproduce.sh)

## What Autophage taught us

Autophage can rewrite its stored representation while preserving 64 decoded bytes. On average, 3.60 of the eight possible one-bit effects changed at each accepted rewrite in our late window. Decoder diversity increased in 22/24 pairs. Copy counts exceeded 110% of baseline in both late windows in 8/24 ordinary runs versus 10/24 with the new representation discarded. Of the two histories meeting our preselected flatness test, both rose only in the ordinary arm. That small subset is suggestive. Most late copies targeted occupied slots.

For Cadence Garden, the promising idea is **changing the consequences of the next edit while retaining what already works**. Counting more genotypes, mutation events or replacements would give the intervention credit for its own machinery. Use a separately measured function.

Our [evolvability program](../evolvability-discovery-2026-10-04/README.md) distinguishes what is physically possible, which changes are reachable, and whether one gain creates another opportunity. This work addresses reachability. The [earlier recovery screen](../recovery-accessibility-2026-10-24/RESULTS.md) tied at 28/32 and stopped. The [prior-art audit](../recovery-improvement-prior-art-2026-10-24.md) also warns that high-scoring founders leave little headroom and that turnover can accompany worse regeneration. This is a new diagnostic with independent seeds and endpoints. Leave the closed assay closed.

## 1 · Test the nine paths in the existing world

Proposed location: `experiments/plateau-access/`. Start from the [CPU reference](../../packages/sim-ref/src/step.ts), [founder set](../../packages/schema/src/founders.ts) and [recovery observer](../../experiments/recovery-accessibility/observer.ts). Use the observation logic in a separate runner with its own manifest. Avoid changes to the existing recovery protocol, frozen endpoints, archive and golden pins.

Build P (parent), A (first edit), B (second edit) and AB (both). Slots are zero-based signed controller weight offsets. Look founders up by **cluster ID**. The table is the complete two-seed interaction subset, selected after inspecting the exploratory data. Freeze it before collecting fresh trajectories.

| Cluster | First edit A | Second edit B | Output |
|---|---|---|---|
| 4 | 93 −12 | 101 +12 | Signal |
| 4 | 93 −12 | 109 +12 | Signal |
| 4 | 109 −12 | 101 +12 | Signal |
| 10 | 145 +12 | 97 −12 | Respiration |
| 10 | 93 −12 | 101 +12 | Signal |
| 10 | 93 −12 | 109 +12 | Signal |
| 10 | 109 −12 | 101 +12 | Signal |
| 10 | 149 −12 | 109 +12 | Signal |
| 10 | 145 +12 | 89 +12 | Respiration |

**First engineering check.** Reproduce the supplied tables. Test the quiet-path classifier using cluster 10, slot 147 +12, seed 73102. Its first divergence is step 86 despite identical probe outputs. Verify that a sole first edit producing this result cannot qualify as physically silent. Assert that undoing A in AB restores B byte for byte. Test “B alone wins”, “recovery by a different component” and “more copies with no gain” as deliberately misleading successes.

**Screen.** Use 16 paired seeds 74101–74116 and all nine paths. Run each genotype alone from a 64×64 tile, centered radius-10 founder, nutrient 32, biomass 64, energy 128, uniform light 200, mutation off, 3,000 steps of growth and 2,000 of recovery. Use separate runs at identical tile positions with identical seeds. Cache identical genotype/seed cases. P and A should see the same physical inputs until divergence. Compare the physical arrays, fluxes and ledger every step through growth and each branch below with a paired CPU runner, including immediately after injury. Full state hashes include genotype and therefore differ even when the motions and chemistry coincide.

**Injury and controls.** Pin the [evaluation protocol](../../packages/search/src/evaluate.ts#L280-L535) at `3b3dd398702e8018307dce53b1bcf46aa917ca32`. Use `DEFAULT_EVAL` with side and reps set to one, the paired seed and no background. Use `applyLesion` on the CPU. Cross-check one case against `evaluateBatch` with the observer at 25-step cadence before scaling. Make four independent copies of each grown world.

1. For the primary outcome, choose the largest eligible individual by mass at threshold 48 and minimum mass 128. Require four cells. Center the disc on the member farthest from the rounded centroid by toroidal distance. Increase radius from one until it covers 30% of member cells or reaches the evaluator cap. Reject coverage below 25%. Preserve the evaluator’s first-encountered ties throughout. Follow the post-injury component with greatest cell overlap. Save the target, disc and overlap evidence.
2. Run the separate tile-center injury at (32,32), radius 19, for the observer’s tile endpoint. Keep its result separate from the primary outcome.
3. Run the two intact controls in darkness (zero base, amplitude and seasonal amplitude) and unchanged light. Each of the four branches runs for 2,000 steps. Score light dependence only for a surviving grown individual when tile mass ends below 10% of grown mass in darkness and at least 50% in light.

**Outcome.** Record the first 50-step census at which the retained remnant reaches 90% of the original target mass and stays above that threshold through the final census. Assign 2,050 to every failed or ineligible case, including fusion, target loss or damage outside the earlier clean range. Use the existing clean-recovery requirements as an additional gate. Track survival, light dependence, removed fraction, pre-injury target mass and post-injury remnant separately. Check exact matter and energy residuals. A replay or accounting failure invalidates the batch and requires diagnosis.

**Advance at most one path.** Proposed screening thresholds, chosen for this future assay:

- A matches P physically throughout growth, injury, recovery and both intact controls on all 16 seeds. Record any divergence as a distinct phenotype and remove that path from the silent-path claim.
- AB has at least as many clean recoveries, survivals and light-dependent outcomes as each of P, A and B. It has at least 12 clean recoveries. Report absolute target, removed and immediate remnant masses and removed fractions by seed.
- Require comparable injuries in at least 12/16 quartets. All four must have a valid lesion, residual original cells, 20–50% mass removal and immediate remnant mass at most 80% of target. Against each comparator, AB’s target, removed and immediate remnant masses must each be within 10% of the corresponding positive comparator value and removed fractions within five percentage points. For any quartet failing this check, retain raw outcomes and assign all four times 2,050 for paired tests. This prevents an easier or missing injury from earning a win. Keep raw clean counts and survival checks on all seeds.
- For each comparator, the median paired reduction in penalized recovery time is at least 100 steps. Select the path with the largest minimum of those three reductions, breaking ties by table order. If no path qualifies, stop this line and publish the failures. A cheaper route through B alone is a useful result.

**Confirmation.** Freeze a new manifest before reading seeds 74201–74232. Test the selected quartet once. Require all screen conditions with 32/32 matching P and A trajectories across all phases, at least 24 comparable quartets and at least 24 clean AB recoveries. For each of three comparisons require a one-sided exact paired sign test of faster recovery, ties discarded, with Holm correction at 0.05. Report all ties, intervals, failure categories and raw paired times. This can support a particular genotype interaction. Heritable improvement in an evolving world remains an open question.

## 2 · Can a different proposal rule escape a measured stall?

Run this only after confirmation. The nine routes were chosen for interaction. They cannot estimate a search method’s general success. Use fresh starting backgrounds from independent histories with measured headroom. Exclude the discovery and confirmation worlds. Lock ancestry, eligibility, score, tuning and evaluation seed lists before selection. Keep at most one background per independent history.

1. Define the score as negative mean penalized recovery time on a fixed training panel, subject to the viability and damage checks above. Begin with ordinary single edits. After the last accepted improvement, require three consecutive blocks of 64 evaluated proposals without a ≥100-step improvement. Require ≥200 steps of remaining score headroom. Record every attempted history. A failed simulator, extinction or a score ceiling cannot qualify as a plateau.
2. Fork the exact genotype and search state at that point. Compare continuing ordinary mutation, retaining a physically silent intermediate for one further ordinary edit, same-output opposite-sign pairs, same-output same-sign pairs and rotated-output pairs. Include an ordinary two-step arm that can traverse a worse intermediate, so skipping a valley is distinguishable from escaping a flat region.
3. Allocate each arm 256 genotype evaluations with equal per-genotype seed panels and the same absolute edit budget per two-weight proposal. Charge each tested intermediate, discarded duplicate and out-of-bounds proposal. Report both cost per attempted edit and cost per simulated step. Keep the training and blinded evaluation panels disjoint.
4. Select one candidate per arm by training score only. On a fresh matched panel, require ≥100 steps faster recovery than the stalled ancestor with the same survival, damage and recovery safeguards. Reconstruct and assay the ordinary single-edit intermediates for every claimed two-edit escape. If either single already achieves the gain, classify it separately. Compare the fraction escaping and evaluations to first verified gain. Treat histories as units. Retain non-escapes in the denominator.
5. First run a feasibility batch of 32 independent backgrounds. If fewer than 12 stalls qualify, stop and investigate whether the chosen score is informative. If an arm gains fewer than three net additional verified escapes over ordinary mutation or fails to beat its matched two-edit controls, keep the existing proposal rule. Calibrate sample size on the feasibility batch before any new confirmatory comparison. No estimates from the two Autophage flat histories enter that calculation.

## 3 · What would justify changing the world?

Only a replicated search advantage justifies testing an inherited mutation rule. Start with a small optional modifier controlling which two existing weights are perturbed together. A modifier-only change must preserve all expressed weights, resource costs and controller outputs. Compare an inherited modifier against a fixed distribution, a per-event shuffle with the same marginal frequencies and an inert modifier that consumes the same draws. Match mutation opportunities per newly synthesized biomass. Preserve a control with the same distribution of total edit magnitudes.

Require repeated gains on held-out worlds within tracked descendants, persistence after removing imposed selection and a second improvement from the changed background. Discard explanations based on replacement by another founder, new lineage labels or an external breeder selecting rare winners. A search result alone does not demonstrate endogenous evolution.

For an intended dynamics change, design the schema, lineage replay, checkpoint and CPU/WGSL changes together. The current [lineage inspector](../../packages/lineage/src/genotype.ts#L162) reconstructs one slot per event. It would need to represent both edits and inherited modifier state. Keep default config keys absent, follow the rule-version policy, recheck integer bounds, verify CPU/GPU parity and continuous versus segmented replay. Until then, every experiment above fits in observation and candidate generation.

## Local commands

The [Autophage viewer](http://127.0.0.1:8787) uses a sibling checkout pinned at `0cc9a0cadfea9d178a9ce0f8e882e7162c5fb45b`. To rebuild on this Mac and restart it when stopped, run from the Cadence Garden root.

```sh
cd ../autophage
mkdir -p bin
clang -arch x86_64 -O3 -march=x86-64 -ffp-contract=off -DAUTOPHAGE_CI_PORTABLE -Iinclude src/*.c -o bin/autophage_linux -lm
./bin/autophage_linux stats --pairs 24 --epochs 100
node web/server.mjs
```

To reproduce the study from the Cadence Garden root, use Python 3.10+, Deno, Git and an x86-64-capable C compiler. The script exports the pinned Cadence source into a temporary directory, checks all four CSVs byte for byte and prints the seed-level comparisons. The Mac needs Rosetta. No network or cloud runs are required after checkout.

```sh
bash docs/autophage-2026-12-15/reproduce.sh
```
