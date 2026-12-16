#!/bin/bash
set -eu
mkdir -p output/shore
pids=
for s in 2001 2002 2003 2004;do
 node tools/neritic/material.ts "$s" >output/shore/"$s-material" &
 pids="$pids $!"
done
for p in $pids;do wait "$p";done
cat output/shore/200{1..4}-material >docs/neritic/data/material.jsonl
