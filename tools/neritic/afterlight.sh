#!/bin/bash
set -eu
mkdir -p output/delta
node tools/neritic/delta.ts 40 1 112 live >output/delta/fourth-watch &
watch_pid=$!
for i in 1 2 3 4; do
 node tools/neritic/delta.ts 40 "$((4010+i))" 48 live >"output/delta/clear-$i" &
 pids="${pids:-} $!"
done
bash tools/neritic/delta.sh 40 48
for p in $pids;do wait "$p";done
cat output/delta/clear-{1,2,3,4} >docs/neritic/data/clear40.jsonl
wait "$watch_pid"
cp output/delta/fourth-watch docs/neritic/data/fourth-watch.jsonl
python3 -B tools/neritic/ledger.py 40 clear40 fourth-watch
