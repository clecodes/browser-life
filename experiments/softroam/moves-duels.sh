#!/bin/zsh
# (Folder names without spaces.) The duels of every dish in a runs file (moves-reading.ts), in parts side by side. First the sham of each of the first two arrivals of each world and
# armNumb dish (one run each, all draws). Then, for the arrivals whose sham can be heard (moves-reading.ts --todo), the swap draws in stretches of 25
# and the back draws in stretches of 20. Run from the checkout's top folder into a folder that does not exist yet. A part is published only when its
# command ended well; an empty part is allowed for `back` alone (the earlier way may have had no cells there); a missing part makes the script fail.
#   experiments/softroam/moves-duels.sh RUNS.jsonl OUTDIR WORKERS      writes OUTDIR/duels.jsonl   (SHAMS_ONLY=1: stop after the shams)
runs=$1; out=$2; workers=${3:-3}
if [ -e $out ]; then echo "$out exists: give a new folder"; exit 2; fi
mkdir -p $out/part
part() {
  xargs -P $workers -L 1 sh -c 'f=$0-$1-$2-$3-$4.jsonl; nice -n 10 deno run -A --no-lock experiments/softroam/moves-reading.ts --duels '$runs' --seed $0 --arm $1 --arrival $2 --mode $3 --first $4 --draws $5 > '$out'/part/$f 2> '$out'/part/$f.err || exit 0; if [ -s '$out'/part/$f ]; then mv '$out'/part/$f '$out'/$f; elif [ $3 = back ]; then touch '$out'/$f.empty; fi' < $1
}
python3 -c '
import json, sys
for line in open(sys.argv[1]):
    if not line.startswith("{"): continue
    r = json.loads(line)
    if r.get("kind") != "run" or r["arm"] not in ("world", "armNumb"): continue
    for y in r["ways"]:
        a = y.get("arrival")
        if a is not None and a <= 2: print(r["seed"], r["arm"], a, "sham", 101, 400)
' $runs > $out/jobs-sham.txt
part $out/jobs-sham.txt
if [ -s $out/jobs-sham.txt ]; then cat $out/*-sham-*.jsonl > $out/shams.jsonl; else : > $out/shams.jsonl; fi
deno run -A --no-lock experiments/softroam/moves-reading.ts --todo $runs --with $out/shams.jsonl > $out/jobs-swap.txt || exit 1
if [ "$SHAMS_ONLY" = 1 ]; then echo "shams done; swap and back parts owed: $(wc -l < $out/jobs-swap.txt) (SHAMS_ONLY: not run)"; exit 0; fi
part $out/jobs-swap.txt
want=$(cat $out/jobs-sham.txt $out/jobs-swap.txt | wc -l); got=$(ls $out | grep -c -E "^[0-9].*jsonl(.empty)?$")
: > $out/duels.jsonl || exit 1
if [ $got -gt 0 ]; then for f in $(ls $out | grep -E "^[0-9].*jsonl$"); do cat $out/$f >> $out/duels.jsonl || exit 1; done; fi
echo "parts done $got of $want (shams $(wc -l < $out/jobs-sham.txt), swap and back parts $(wc -l < $out/jobs-swap.txt))"
[ $got -eq $want ]
