#!/usr/bin/env bash
# Raw data are retained. New runs go to a temporary directory.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
ap=${1:-"$root/../autophage"}
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
# The studies ran on local commit 3b3dd398. Its simulator packages are identical to this commit, which is on main.
cg=60bef19ae6bf6016ad68821cf53f8e02b97fd189

git -C "$root" archive "$cg" deno.json packages/{schema,sim-ref,lineage}/src | tar -xf - -C "$scratch"
cp "$here/controller.ts" "$here/worlds.ts" "$scratch/"
(
  cd "$scratch"
  deno check controller.ts worlds.ts
  deno run --allow-write=routes.csv controller.ts routes.csv > controller.csv
  deno run --allow-read=routes.csv worlds.ts routes.csv > worlds.csv
)
cmp "$scratch/worlds.csv" "$here/worlds.csv"
cmp "$scratch/routes.csv" "$here/routes.csv"
cmp "$scratch/controller.csv" "$here/controller.csv"
python3 "$here/probe.py" "$ap" > "$scratch/paired.csv"
cmp "$scratch/paired.csv" "$here/paired.csv"
python3 "$here/summarize.py"
echo "All four CSVs reproduced byte for byte."
