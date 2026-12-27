#!/bin/zsh
# The sixteen dishes of a moves reading (moves-reading.ts): seeds 1 to 4 in the four arms, from founders, side by side. Run from the checkout's top
# folder into a folder that does not exist yet; the log with its freeze row must be at runs/softroam/moves/log.jsonl on the machine that runs this.
#   experiments/softroam/moves-runs.sh OUTDIR WORKERS [STAGE] [STEPS]      writes OUTDIR/runs.jsonl
out=$1; workers=${2:-3}; stage=${3:-1}; steps=${4:-360000}
if [ -e $out ]; then echo "$out exists: give a new folder"; exit 2; fi
mkdir -p $out
for a in world armNumb armStill armDeaf; do for s in 1 2 3 4; do echo "$s $a"; done; done | xargs -P $workers -L 1 sh -c 'nice -n 10 deno run -A --no-lock experiments/softroam/moves-reading.ts --one $0:$1 --steps '$steps' --stage '$stage' --keep '$out'/$0-$1 > '$out'/$0-$1.row 2> '$out'/$0-$1.err'
cat $out/*.row > $out/runs.jsonl
echo "rows $(grep -c '^{' $out/runs.jsonl) of 16"
[ $(grep -c '^{' $out/runs.jsonl) -eq 16 ]
