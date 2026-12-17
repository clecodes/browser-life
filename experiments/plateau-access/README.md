# Nine-path regeneration screen

[Protocol](../../docs/autophage-2026-12-15/PLAN.md) · [Results and seed tables](../../docs/autophage-2026-12-15/regeneration/RESULTS.md)

This standalone Deno diagnostic uses the M3 founders and the recovery-continuity-v1 observer. The four cases in each quartet share a seed and a tile position. Run from the repository root on native WebGPU. Use the pinned package sources and a fresh output directory.

```sh
bash experiments/plateau-access/reproduce.sh runs/plateau-access/reproduction
```

The run must use the simulator packages the study used, so the script stops if they differ. `main` has moved on since. Check out the matching commit beside this repository and copy the study in:

```sh
git worktree add ../repair-repro 60bef19ae6bf6016ad68821cf53f8e02b97fd189
cp -R docs/autophage-2026-12-15 ../repair-repro/docs/
cp -R experiments/plateau-access experiments/repair-fork experiments/stalled-repair ../repair-repro/experiments/
cd ../repair-repro && pnpm install
```

The manifests name commit `3b3dd398`, a local commit whose `packages/` and `experiments/recovery-accessibility/` are identical to `60bef19a`. The original raw records (`runs/`) are not in Git, so the fast reread below works only where they were made; the full script makes its own.

The script runs calibration, all 16 seeds, two full batch replays and independent comparisons. It checks the exported seed and summary tables byte for byte. For a fast reread of the original local campaign, create a new report directory and run the reader alone.

```sh
mkdir -p runs/plateau-access/reread
deno run -A experiments/plateau-access/read.ts runs/plateau-access/v2 runs/plateau-access/reread
```

## Evidence and scope

- [protocol.ts](protocol.ts) sets route order, seeds, exact injury matching, recovery time and advancement. The frozen plan and implementation digests are in the [manifest](../../docs/autophage-2026-12-15/regeneration/manifest.json). No confirmation seeds run here.
- [batch.ts](batch.ts) runs the generated single-world WGSL kernels in independent Z lanes. It offsets array addresses by the lane’s storage stride. Each world keeps its original cell numbers, seed, clock, genome buffers and ledger. A separate dispatch compares every cell channel and ledger word before stepping and after each tick. The first mismatch in each branch is an absolute step. Genome bytes are excluded. This replaces the plan’s CPU-only comparison for the main screen.
- [assay.ts](assay.ts) specializes the evaluation protocol to one tile, one founder and mutation off. It uses CPU lesions and the existing tracker and observer. The main campaign saves phase hashes, masses, lesion geometry, cell identities and overlap histories in the local JSON per seed. The calibration saves seven full checkpoints. A fresh simulation is needed to recover arbitrary intermediate physics arrays.
- [check.ts](check.ts) and [calibrate.ts](calibrate.ts) compare the standard evaluator, CPU reference and batched path at seed 73001. The 32×32 comparator fixture must find the known step-86 split and pass an identical pair. [verify.ts](verify.ts) compares four additional cases against the standard evaluator. [pair.ts](pair.ts) directly checks one full P/A pair with the CPU at every step. Its branch starts come from the standard evaluator’s grown checkpoints and must agree with the independent CPU growth replay.
- [read.ts](read.ts) checks manifest inputs, case identity, balance records, replay equality and observer evidence before reducing the complete screen. In cases.csv, lane values are zero-based within a seed. Only A lanes carry physical difference fields. In quartets.csv, P/A/B/AB point to lanes, raw times include individual failure penalties, and paired times include the quartet-wide injury penalty. Multiple injury issues may coexist. A blank issues field indicates comparable injuries.
