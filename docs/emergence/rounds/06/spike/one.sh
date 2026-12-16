#!/bin/sh
# $1 = "seed:yield:mouth:days:arm:every"; run from the worktree root.
s=$(echo $1 | cut -d: -f1); y=$(echo $1 | cut -d: -f2); m=$(echo $1 | cut -d: -f3); d=$(echo $1 | cut -d: -f4); a=$(echo $1 | cut -d: -f5); e=$(echo $1 | cut -d: -f6)
deno run --no-lock --allow-read docs/emergence/rounds/06/spike/spike.ts $s $a $y $m $d ${e:-50} > docs/emergence/rounds/06/spike/logs/long-$a-s$s-y$y-m$m-d$d.log 2>&1
