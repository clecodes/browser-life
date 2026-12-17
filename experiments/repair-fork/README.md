# Post-injury controller switch

[Protocol](../../docs/autophage-2026-12-15/repair-fork/PROTOCOL.md) · [Results](../../docs/autophage-2026-12-15/repair-fork/RESULTS.md)

Run from the browser-life root with native WebGPU, Deno, Git and Python 3.10+. Use a fresh directory. This standalone diagnostic leaves the earlier screen and the simulation packages unchanged.

```sh
bash experiments/repair-fork/reproduce.sh runs/repair-fork/reproduction
```

The run must use the simulator packages the study used, so the script stops if they differ. `main` has moved on since. Check out the matching commit beside this repository and copy the study in:

```sh
git worktree add ../repair-repro 60bef19ae6bf6016ad68821cf53f8e02b97fd189
cp -R docs/autophage-2026-12-15 ../repair-repro/docs/
cp -R experiments/plateau-access experiments/repair-fork experiments/stalled-repair ../repair-repro/experiments/
cd ../repair-repro && pnpm install
```

The manifests name commit `3b3dd398`, a local commit whose `packages/` and `experiments/recovery-accessibility/` are identical to `60bef19a`. The original raw records (`runs/`) are not in Git, so the fast reread below works only where they were made; the full script makes its own.

To recheck the local evidence without simulating again, use the following commands.

```sh
mkdir -p runs/repair-fork/reread
deno run -A experiments/repair-fork/read.ts runs/repair-fork/v1 runs/repair-fork/reread
python3 -B experiments/repair-fork/analyze.py runs/repair-fork/reread
python3 -B experiments/repair-fork/figure.py runs/repair-fork/reread
```

## Design

[run.ts](run.ts) writes a manifest and two injured checkpoints per seed before the results for that seed. It checks the three previously seen parental controls against the original whole-life records. If those records are missing, the reproduction script first uses [reference.ts](reference.ts) to recreate the three historical batches and check their parental endpoint hashes against the archived CSV. The fresh panel uses separate seeds. The first and last fresh batches replay with byte checks on both source checkpoints and complete observation records.

[assay.ts](assay.ts) is a separate variant of the prior assay. It shares its fixed paths, GPU batch implementation and observer. Only two lanes grow. Each parent supplies one common, pre-edit injury. The other branches measure response to a separate tile-center injury, or grow intact in light and in darkness. All switch at absolute step 3,000. Each use of a genotype within the same background and seed reuses one lane.

[fork.ts](fork.ts) copies the state and writes the controller in all living cells of the single founder lineage. It verifies the original founder words, checks the result against direct byte deltas and requires the sham to preserve the state digest. A new GPU batch initializes both genome buffers from the edited copies. The state digest includes the genome and canonicalizes inactive storage. P and A can have distinct digests with identical physics.

[replay.ts](replay.ts) reads an injured checkpoint, independently edits the signed weight bytes, then runs the reference CPU for 2,000 steps. It checks exact accounting at each step, both overlap histories using their saved starting labels, and the switched and final hashes.

## Reading the outputs

- [cases.csv](../../docs/autophage-2026-12-15/repair-fork/cases.csv) contains one row per unique seed and controller. The source hash identifies the common injury. The first difference columns compare A to P in absolute steps. The first loss and recovery columns use steps since injury. Fast time and the alternate loss thresholds are descriptive checks.
- [quartets.csv](../../docs/autophage-2026-12-15/repair-fork/quartets.csv) contains P, A, B and AB recovery scores for every path and seed. P uses the original weights, A and B each use one edit and AB uses both. Ineligible rows remain visible. The primary analysis uses only fresh, eligible injuries.
- [summary.json](../../docs/autophage-2026-12-15/repair-fork/summary.json) records positive gains when AB recovers faster. Each sign test omits ties. All 27 primary contrasts enter Holm correction even when P and A coincide. The additional B versus P comparison is descriptive and outside the decision rule. Intact mass is the tile total after the light branch. Final remnant mass concerns only the tracked component.
