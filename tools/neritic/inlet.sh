#!/bin/bash
set -eu
r=$1
mkdir -p output/inlet
pids=
for ((i=1;i<=${3:-4};i++));do
 node tools/neritic/inlet.ts "$r" "$((100*r+i))" "$2" >output/inlet/"$r-$i" &
 pids="$pids $!"
done
for pid in $pids;do wait "$pid";done
for ((i=1;i<=${3:-4};i++));do cat output/inlet/"$r-$i";done >docs/neritic/data/"$r".jsonl
