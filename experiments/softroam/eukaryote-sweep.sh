#!/bin/zsh
# Runs one command per line of a file of settings, up to 9 at once, and prints the outputs in order.
#   experiments/softroam/eukaryote-sweep.sh SCRIPT SETTINGS_FILE [args...]     each line: a seed, a space, and a JSON override
# Example: eukaryote-sweep.sh experiments/softroam/eukaryote-run.ts /tmp/s.txt --steps 12000
script=$1; list=$2; shift 2
out=$(mktemp -d)
i=0
while IFS= read -r line; do
  i=$((i+1))
  seed=${line%% *}; ov=${line#* }
  while (( $(jobs -r | wc -l) >= 9 )); do sleep 0.2; done
  deno run -A --no-lock $script --seed $seed --ov "$ov" "$@" > $out/$(printf %03d $i).txt 2>&1 < /dev/null &
done < $list
wait
cat $out/*.txt
