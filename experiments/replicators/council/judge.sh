#!/bin/zsh
# Ask the two outside judges (Codex, Antigravity) for a verdict on one prototype's council packet. The third judge,
# Claude, is run as a fresh subagent with the same prompt.md. Usage: judge.sh <key> <round>   (e.g. judge.sh clay r1)
# Needs runs/replicators/<key>/council-<round>/ made by: node experiments/replicators/run.ts --sim <key> --packet ...
set -u
KEY=$1; ROUND=$2
WT=${0:A:h:h:h:h}
PKT=$WT/runs/replicators/$KEY/council-$ROUND
OUT=$WT/runs/replicators/council/$ROUND/$KEY
[[ -f $PKT/summary.md ]] || { echo "no packet at $PKT"; exit 1; }
mkdir -p $OUT
{
  cat $WT/experiments/replicators/council/rubric.md
  cat <<P

---

# This judgement

Simulation key: \`$KEY\`. Checkout: \`$WT\`. Do not edit anything. You may run short read-only commands to check a claim.

Read, in this order:

1. \`apps/lab/src/replicators/types.ts\`: the contract all five prototypes share.
2. Every file in \`apps/lab/src/replicators/$KEY/\`: the rules. Question 1 is answered from the code, not from prose.
3. \`experiments/replicators/$KEY.md\`: the builder's own account, including the weaknesses it admits. Treat it as a
   claim to check, not as the truth.
4. \`runs/replicators/$KEY/council-$ROUND/summary.md\`, \`assay.json\` and the \`census.csv\` files beside them
   (60 rows per run), made from the current code.
5. The contact sheets, which are images: \`runs/replicators/$KEY/council-$ROUND/evolve-1/sheet.png\`,
   \`evolve-2/sheet.png\`, \`neutral-1/sheet.png\`, \`nomut-1/sheet.png\`. Each holds 8 frames, left to right then top
   to bottom, evenly spaced from the first step to the last. Open them and say what you see.

Write your judgement as the rubric asks, and finish with the exact verdict lines.
P
} > $OUT/prompt.md
IMG=(-i $PKT/evolve-1/sheet.png -i $PKT/evolve-2/sheet.png -i $PKT/neutral-1/sheet.png -i $PKT/nomut-1/sheet.png)
codex exec -m gpt-6.1-sol -c model_reasoning_effort=high -s read-only -C $WT $IMG -o $OUT/codex.txt - < $OUT/prompt.md > $OUT/codex.log 2>&1 &
agy --model gemini-4-neon-medium --sandbox --add-dir $WT --print-timeout 1500s -p "$(cat $OUT/prompt.md)" > $OUT/agy.txt 2>&1 &
wait
echo "$KEY $ROUND: codex $(grep -m1 '^EVOLUTION:' $OUT/codex.txt)  agy $(grep -m1 '^EVOLUTION:' $OUT/agy.txt)"
