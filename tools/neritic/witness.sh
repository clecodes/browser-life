#!/bin/bash
set -eu
mkdir -p output/shore
for seed in 2001 2002 2003 2004;do
 node tools/neritic/witness.ts "$seed" >output/shore/"$seed-witness"
done
cat output/shore/200{1..4}-witness >docs/neritic/data/witness.jsonl
