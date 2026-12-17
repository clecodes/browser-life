#!/usr/bin/env bash
# Run from the browser-life root. Only the screen seeds are used.
set -euo pipefail
p=experiments/plateau-access
out=${1:?Pass a fresh output directory}
test ! -e "$out"
mkdir -p "$out"/{cal,screen,report}
# The studies ran on local commit 3b3dd398. Its simulator packages are identical to this commit, which is on main.
git diff --exit-code 60bef19ae6bf6016ad68821cf53f8e02b97fd189 -- packages experiments/recovery-accessibility
deno check "$p"/*.ts
deno test "$p/protocol_test.ts"
run_plateau_script() { deno run -A "$p/$1.ts" "${@:2}"; }
check_plateau_phases() {
  local phase pid
  local -a jobs=()
  for phase in grown tile-lesion-end regen-end dark-end light-end; do
    run_plateau_script "$1" "$2" "$phase" &
    jobs+=("$!")
  done
  for pid in "${jobs[@]}"; do wait "$pid"; done
}
run_plateau_script check "$out/cal"
check_plateau_phases check "$out/cal"
run_plateau_script calibrate "$out/cal"
run_plateau_script screen "$out/screen"
run_plateau_script verify "$out/screen"
check_plateau_phases pair "$out/screen"
run_plateau_script read "$out/screen" "$out/report"
for file in cases.csv quartets.csv summary.json; do
  cmp "$out/report/$file" "docs/autophage-2026-12-15/regeneration/$file"
done
python3 "$p/figure.py" "$out/report"
cmp "$out/report/injuries.svg" docs/autophage-2026-12-15/regeneration/injuries.svg
