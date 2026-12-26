#!/bin/zsh
# Copies the code the moves probes need to the work Mac (~/bl-moves), and the grown dishes of climb 2 once. Never touches another climb's folder there.
cd "$(dirname "$0")/../.." && rsync -aR --delete deno.json apps/lab/src/softroam apps/lab/src/roam apps/lab/src/bodies experiments/softroam experiments/bodies/png.ts work-mac:bl-moves/ && rsync -a runs/softroam/kept/b1-seed[1-4].bin work-mac:bl-moves/runs/softroam/kept/
