#!/usr/bin/env bash
# Run from the repository root on native WebGPU.
set -euo pipefail
p=experiments/repair-fork
ref=docs/autophage-2026-12-15/repair-fork
out=${1:?Pass a fresh output directory}
prior=${2:-runs/plateau-access/v2}
test ! -e "$out"
mkdir -p "$out"/{raw,report}
# The studies ran on local commit 3b3dd398. Its simulator packages are identical to this commit, which is on main.
git diff --exit-code 60bef19ae6bf6016ad68821cf53f8e02b97fd189 -- packages experiments/recovery-accessibility
deno check "$p"/*.ts
deno test "$p/fork_test.ts"
python3 -B "$p/test_analysis.py"
if [[ ! -f "$prior/74104.json" || ! -f "$prior/74105.json" || ! -f "$prior/74111.json" ]]; then
  prior="$out/prior"
  mkdir "$prior"
  deno run -A "$p/reference.ts" "$prior"
fi
deno run -A "$p/run.ts" "$out/raw" "$prior"
for idx in 2 4; do deno run -A "$p/replay.ts" "$out/raw" 74301 "$idx"; done
for seed in 74321 74332; do deno run -A "$p/replay.ts" "$out/raw" "$seed" 1; done
deno run -A "$p/read.ts" "$out/raw" "$out/report"
python3 -B "$p/analyze.py" "$out/report"
python3 -B "$p/figure.py" "$out/report"
for name in cases.csv quartets.csv summary.json comparison.svg; do
  cmp "$out/report/$name" "$ref/$name"
done
