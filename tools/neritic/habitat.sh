#!/bin/bash
set -eu
mkdir -p output/neritic
pids=
for seed in 1 1001 1002 1003 1004 1005 1006; do
  node tools/neritic/habitat.ts "$seed" > "output/neritic/habitat-$seed.jsonl" &
  pids="$pids $!"
done
for pid in $pids; do wait "$pid"; done
cat output/neritic/habitat-1.jsonl output/neritic/habitat-100[1-6].jsonl > docs/neritic/data/habitat.jsonl
