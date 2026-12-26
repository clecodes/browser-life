#!/bin/zsh
# Runs look.ts once per line of settings on stdin ("name --flag value ..."), two at a time.
export PATH=/opt/homebrew/bin:$PATH
OUT=$1; shift; mkdir -p $OUT
xargs -P 2 -I{} zsh -c "a=(\$=0); deno run -A --no-lock experiments/fern-volume/look.ts --out $OUT/\$a[1] $* \$a[2,-1] 2>&1" {}
