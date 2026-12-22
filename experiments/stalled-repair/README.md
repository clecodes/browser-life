# Silent edits after a repair search stalls

[Protocol](../../docs/autophage-2026-12-15/stalled-repair/PROTOCOL.md) · [Results](../../docs/autophage-2026-12-15/stalled-repair/RESULTS.md)

Run at the repository root with Deno and native WebGPU. Use an empty directory. The analysis uses Python 3.10+ with assertions enabled. The 32 archived controllers are bundled in the report directory. The original solo runs are only needed to check their provenance with `sources.py`.

Use the simulator packages the study used. `main` has moved on since, and the type check below fails there. Check out the matching commit beside this repository, copy the study in and run everything from there:

```sh
git worktree add ../repair-repro 60bef19ae6bf6016ad68821cf53f8e02b97fd189
cp -R docs/autophage-2026-12-15 ../repair-repro/docs/
cp -R experiments/plateau-access experiments/repair-fork experiments/stalled-repair ../repair-repro/experiments/
cd ../repair-repro && pnpm install
```

```sh
x=experiments/stalled-repair
run=runs/stalled-repair-replay
mkdir -p "$run/cal"
deno run -A "$x/calibrate.ts" "$run/cal"
deno run -A "$x/seek.ts" "$run"
deno run -A "$x/routes.ts" "$run"
deno run -A "$x/validate.ts" "$run"
python3 "$x/analyze.py" "$run" "$run/report"

python3 "$x/figure.py" "$run/report"

# Separate second panel for the two backgrounds with fresh recoveries
deno run -A "$x/validate.ts" "$run" followup
python3 "$x/analyze.py" "$run" "$run/report/followup" followup

# Independent reference replays for the two Path 1 examples
deno run -A "$x/cpu.ts" "$run" 4200033 1 74501
deno run -A "$x/cpu.ts" "$run" 4200062 1 74501

# Optional check with the original solo archive
python3 "$x/sources.py" "$run/sources-check.json"
cmp docs/autophage-2026-12-15/stalled-repair/backgrounds.json "$run/sources-check.json"
```

The recorded run used `pipeline.ts` in place of `routes.ts` to start completed backgrounds as soon as `seek.ts` had written them. It needs `rank.json` before starting. It can stop with a JSON error if it reads a history file while `seek.ts` is still writing it; `routes.ts` does not have this problem. Both use the same route evaluator and freeze the same ordered list. Validation checks the list digest before finishing. The fallback to eight additional calibration seeds was implemented after the search review. It was never needed in this run. Rereading the initial 256 rows reproduced the ranking byte for byte.

## What to inspect

- `core.ts` grows the source, makes the injury once, clones the checkpoint, switches weights and tracks the original remnant. `batch.ts` uses the simulator shaders with separate storage offsets per world. A comparison checks cells and ledger at the fork and after every tick. The genome itself differs by design.
- `singles.csv` contains every ordinary proposal, including the 64 extra proposals after each stall. Each group of three times follows the seed order in `summary.json`.
- `training.csv` lists one row per distinct edit pair per history. The three timing columns for each controller follow the seed order in `summary.json`. An empty first-difference entry for a feasible pair means no physical difference. Infeasible pairs have no scores.
- `validation.csv` gives comparisons of AB with each control. Positive saved steps favor AB. Sign tests are one-sided and omit ties. The `qualifies` column checks the four recovery scores and first-edit silence on that panel alone. Only `escape` also applies the training, background and viability requirements. The stricter `exclusive_escape` also rules out a replicated ordinary continuation. Columns ending in `_89` or `_91` rescore the same tracks with an exploratory change to the recovered mass threshold. The primary outcome uses 90%.
- `outcomes.csv` has one row per fresh controller lane including the starting injury hash, the hash after the controller switch, mass in both intact controls and the final state hash. Join `pairings.csv` by history ID, seed and lane number for P, A, B and AB. Lane numbers are local to each history. First differences are absolute steps, with 3,000 at the fork. Blank recovery differences on excluded injuries are unmeasured. Intact light and dark controls also run for excluded seeds.
- `lock.json` preserves the selected controllers and input digests. The raw directory holds the calibration and fresh checkpoints, search trials and full traces on accepted fresh injuries. Regenerate from the pinned backgrounds to recover these large files.

```sh
deno check experiments/stalled-repair/*.ts
deno test -A experiments/stalled-repair/search_test.ts
python3 -B experiments/stalled-repair/test_analysis.py
pnpm vitest run experiments/test/recovery-accessibility.test.ts experiments/test/prereg-sync.test.ts
```
