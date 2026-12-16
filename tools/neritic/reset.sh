#!/bin/bash
set -eu
mkdir -p output/neritic
for kind in "${@:-reset}"; do
  pids=
  for s in 1001 1002 1003 1004 1005 1006; do
    node tools/neritic/reset.ts "$s" docs/neritic/data/10.jsonl "$kind" >"output/neritic/$kind-$s" &
    pids="$pids $!"
  done
  for pid in $pids; do wait "$pid"; done
  cat output/neritic/"$kind"-100? > "docs/neritic/data/$kind.jsonl"
done
