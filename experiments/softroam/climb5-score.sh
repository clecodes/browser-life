#!/bin/zsh
# Scored runs of climb 5 from a clean export of a commit, here and on the work Mac, so that nothing edited meanwhile can get into them. Lines as fan.sh takes them, for rung4-reading.ts.
#   experiments/softroam/climb5-score.sh <commit> lines.txt out.jsonl <local> <work Mac>
# Dishes kept under runs/softroam/eukaryote/climb5/kept come back here when all is done.
cd "$(dirname "$0")/../.."
set -e
umask 077
c=$(git rev-parse $1); here=$PWD; tree=$HOME/.cache/bl-climb5/$c; kept=runs/softroam/eukaryote/climb5/kept
if [[ ! -d $tree ]]; then
  mkdir -p $HOME/.cache/bl-climb5; part=$(mktemp -d $HOME/.cache/bl-climb5/part.XXXXXX)
  git archive $c deno.json apps/lab/src/softroam apps/lab/src/roam experiments/softroam experiments/bodies/png.ts | tar -x -C $part && perl -e 'exit !rename($ARGV[0], $ARGV[1])' $part $tree || rm -rf $part
fi
[[ -O $tree ]] || { echo "$tree is not ours"; exit 1 }
ssh work-mac "mkdir -p bl-c5/$c" && rsync -a --exclude runs $tree/ work-mac:bl-c5/$c/
lines=$(cd $(dirname $2) && pwd)/$(basename $2)
BL_DIR=bl-c5/$c $tree/experiments/softroam/fan.sh experiments/softroam/rung4-reading.ts $lines $4 $5 > $here/$3
mkdir -p $kept
[[ -d $tree/$kept ]] && rsync -a $tree/$kept/ $kept/
rsync -a "work-mac:bl-c5/$c/$kept/" $kept/ 2>/dev/null || true
wc -l $here/$3
