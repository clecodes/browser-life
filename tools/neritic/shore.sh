#!/bin/bash
set -eu
r=$1
days=$2
mkdir -p output/shore
pids=
for ((i=1;i<=${3:-4};i++));do
  node tools/neritic/shore.ts "$r" "$((100*r+i))" "$days" >output/shore/"$r-$i" &
  pids="$pids $!"
done
for pid in $pids; do wait "$pid"; done
for ((i=1;i<=${3:-4};i++));do cat output/shore/"$r-$i"; done >docs/neritic/data/"$r".jsonl
