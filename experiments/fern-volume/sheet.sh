#!/bin/zsh
# sheet.sh out.png a.png b.png ... : pictures two across.
O=$1; shift; a=(); for f in $@; do a+=(-i $f); done
R=$(( ($# + 1) / 2 )); /opt/homebrew/bin/ffmpeg -y -loglevel error ${a[@]} -filter_complex "concat=n=$#:v=1:a=0,tile=2x$R,scale=1600:-1" -frames:v 1 $O
