#!/bin/bash
# Write an independent copy for comparison, without modifying archived results.
set -eu
mkdir -p output
for seed in 4001 4002 4003 4004; do
  node tools/neritic/forks.ts "$seed" > "output/branch-$seed" &
  pids="${pids:-} $!"
done
for branch in normal second terminal; do
  node tools/neritic/forks.ts 4004 "$branch" > "output/branch-$branch" &
  pids="$pids $!"
done
for pid in $pids; do wait "$pid"; done
cat output/branch-{4001,4002,4003,4004,normal,second,terminal} >output/forks40.jsonl
cmp output/forks40.jsonl docs/neritic/data/forks40.jsonl
