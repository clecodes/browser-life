#!/bin/bash
set -eu
mkdir -p output/delta
pids=""
id=${3:-$1}
offset=${4:-0}
for n in 1 2 3 4;do
 node tools/neritic/delta.ts "$1" "$((100*$1+n+offset))" "$2" >"output/delta/$id-$n" &
 pids="$pids $!"
done
for p in $pids;do wait "$p";done
cat output/delta/"$id"-{1,2,3,4} >"docs/neritic/data/$id.jsonl"
python3 -B tools/neritic/delta.py "$id"
