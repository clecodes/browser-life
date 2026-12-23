#!/bin/sh
# Copy what a climb job needs to the second Mac: sh experiments/roam/climb/sync.sh work-mac:bl-climb
rsync -az --delete --exclude node_modules --include='/apps/' --include='/apps/lab/' --include='/apps/lab/src/' --include='/apps/lab/src/roam/***' --include='/experiments/' --include='/experiments/roam/***' --include='/experiments/bodies/***' --exclude='*' ./ "$1/"
