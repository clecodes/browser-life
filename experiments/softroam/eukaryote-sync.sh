#!/bin/zsh
# Copies the code the eukaryote probes need to the work Mac (~/bl-euk).
cd "$(dirname "$0")/../.." && rsync -aR --delete deno.json apps/lab/src/softroam apps/lab/src/roam experiments/softroam experiments/bodies/png.ts work-mac:bl-euk/
