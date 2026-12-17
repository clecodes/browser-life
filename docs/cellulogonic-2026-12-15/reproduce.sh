#!/usr/bin/env bash
# Run from any directory. Requires the pinned Git objects, Python 3.10+, cc and Deno.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
cm=${1:-"$root/../cellulogonic-mecha"}
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
reef=7ca7774d9cdb1f16c5f2847039d88291c483bd1d

python3 "$here/probe.py" "$cm" "$scratch/embryo.csv"
cmp "$here/embryo.csv" "$scratch/embryo.csv"
for mod in model observe; do
  git -C "$root" show "$reef:apps/lab/src/reef/$mod.ts" > "$scratch/$mod.ts"
done
cp "$here/reef.ts.in" "$scratch/reef.ts"
deno check --no-config "$scratch/reef.ts"
deno run --no-config "$scratch/reef.ts" > "$scratch/reef.csv"
cmp "$here/reef.csv" "$scratch/reef.csv"
echo "Both exploratory CSVs reproduced byte for byte."
