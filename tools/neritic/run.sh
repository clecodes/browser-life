#!/bin/bash
set -eu
r=$1
d=$(printf %02d "$r")
mkdir -p output/neritic
pids=
for i in 1 2 3 4 5 6; do
  node tools/neritic/panel.ts "$r" "$((100*r+i))" "${2:-24}" > "output/neritic/$d-$i.json" &
  pids="$pids $!"
done
for pid in $pids; do wait "$pid"; done
cat output/neritic/"$d"-[1-6].json > docs/neritic/data/"$d".jsonl
