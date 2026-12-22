#!/bin/sh
# Every run in docs/crust-2026-12-22/NOTE.md. From the repo root: sh experiments/crust/runs.sh > rows.jsonl
# Settings not named here are the kernel's defaults (apps/lab/src/crust/kernel.ts). RUN picks the runtime.
RUN=${RUN:-"node --experimental-strip-types --no-warnings"}
for s in ${SEEDS:-1 2 3}; do
A="seed=$s steps=30000 series=1000"
echo "label=plain mut=0 $A"
echo "label=errors mut=0.02 $A"
echo "label=poison-off mut=0.02 poison=0 $A"
echo "label=leak-off mut=0.02 leak=off $A"
echo "label=leak-far mut=0.02 leak=far $A"
echo "label=green mut=0 start=green $A"
echo "label=digger mut=0 start=digger $A"
echo "label=even mut=0.02 rateRich=2.5 ratePoor=2.5 $A"
echo "label=together mut=0 start=together $A"
echo "label=together-leak-off mut=0 start=together leak=off $A"
echo "label=together-leak-far mut=0 start=together leak=far $A"
echo "label=life300-plain mut=0 life=300 $A"
echo "label=life300-errors mut=0.02 life=300 $A"
echo "label=life600-plain mut=0 life=600 $A"
echo "label=life600-errors mut=0.02 life=600 $A"
done | xargs -P4 -d '\n' -I{} sh -c "$RUN experiments/crust/look.ts {}" | sort
