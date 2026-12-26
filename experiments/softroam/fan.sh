#!/bin/zsh
# Runs each line of a file as arguments of one deno script, on this machine (first number) and the work Mac (second) at once, results in the file's order.
#   experiments/softroam/fan.sh experiments/softroam/eukaryote-versus.ts lines.txt [7] [7]
cd "$(dirname "$0")/../.."
script=$1; out=$(mktemp -d); n=0
while IFS= read -r l; do n=$((n+1)); print -r -- "$l" > $out/$(printf %04d $n).a; done < $2
one() { # worker name, "" for here
  while true; do
    local got=""
    for f in $out/*.a(N); do mv $f ${f%.a}.$1 2>/dev/null && { got=${f%.a}; break; }; done
    [[ -z $got ]] && return
    local line="$(cat $got.$1)"
    if [[ $1 == h* ]]; then eval "deno run -A --no-lock $script $line" > $got.out 2>&1
    else ssh work-mac "cd ${BL_DIR:-bl-euk} && nice /opt/homebrew/bin/deno run -A --no-lock $script $line" < /dev/null > $got.out 2>&1; fi
  done
}
for i in {1..$((${3:-7}))}; do [[ ${3:-7} == 0 ]] && break; one h$i & done
for i in {1..$((${4:-7}))}; do [[ ${4:-7} == 0 ]] && break; one w$i & done
wait; cat $out/*.out; rm -r $out
