#!/bin/bash
set -eu
mkdir -p output/delta
pids=""
for n in 1 2 3 4;do
 node tools/neritic/delta.ts "$1" "$((100*$1+n))" "$2" >"output/delta/$1-$n" &
 pids="$pids $!"
done
for p in $pids;do wait "$p";done
cat output/delta/"$1"-{1,2,3,4} >"docs/neritic/data/$1.jsonl"
python3 -B tools/neritic/delta.py "$1"
