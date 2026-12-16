#!/bin/bash
set -eu
mkdir -p output/neritic
pids=
for seed in 1001 1002 1003 1004 1005 1006 1; do
 node tools/neritic/long.ts "$seed" > "output/neritic/long-$seed.jsonl" &
 pids="$pids $!"
done
for pid in $pids; do wait "$pid"; done
cat output/neritic/long-100[1-6].jsonl > docs/neritic/data/10.jsonl
cp output/neritic/long-1.jsonl docs/neritic/data/overnight.jsonl
