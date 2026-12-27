#!/bin/zsh
# Copies the code the moves probes need to the work Mac (~/bl-moves, or the folder name given: a second engine gets its own folder), and the grown dishes of climb 2 once. Never touches another climb's folder there.
to=${1:-bl-moves}
cd "$(dirname "$0")/../.." && ssh work-mac "mkdir -p $to/runs/softroam/kept" && rsync -aR --delete deno.json apps/lab/src/softroam apps/lab/src/roam apps/lab/src/bodies experiments/softroam experiments/bodies/png.ts work-mac:$to/ && rsync -a runs/softroam/kept/b1-seed[1-4].bin work-mac:$to/runs/softroam/kept/
