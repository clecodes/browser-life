#!/usr/bin/env bash
# From the checkout root. Pass 02..10 or omit to verify every programme panel.
set -euo pipefail
base=docs/programme
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
for n in "${@:-all}";do
 if [ "$n" = all ]; then
   for q in "$base"/rounds/*/panel.jsonl;do bash "$0" "$(basename "$(dirname "$q")")";done
   exit
 fi
 case "$n" in 0[2-9]|10) ;; *) echo "Use a two-digit panel number from 02 to 10" >&2;exit 1;; esac
 q=$base/rounds/$n
 deno run --allow-read --no-lock "$base"/stats.ts "$n" "$q"/panel.jsonl > "$work"/stats
 cmp "$work"/stats "$q"/summary.json
 grep -q '"complete":true' "$work"/stats
 first=$(head -1 "$q"/panel.jsonl | cut -d, -f1 | cut -d: -f2)
 deno run --allow-read --no-lock "$base"/run-panel.ts "$n" "$first" "$first" > "$work"/seed
 head -1 "$q"/panel.jsonl | cmp - "$work"/seed
 echo "$n complete, statistics reproduced, first paired world replayed"
done
