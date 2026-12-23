#!/usr/bin/env bash
set -euo pipefail

HOST="${1:-work-mac}"
DIR="${2:-bl-climb-3d}"
SOURCE_HASH="${3:-}"

if [[ ! "$HOST" =~ ^[A-Za-z0-9._@-]+$ ]] || [[ "$HOST" == -* ]]; then
  echo "sync.sh: unsafe HOST '$HOST' (only [A-Za-z0-9._@-] allowed)" >&2
  exit 2
fi
if [[ ! "$DIR" =~ ^[A-Za-z0-9._/-]+$ ]] || [[ "$DIR" == -* ]] || [[ "$DIR" == *".."* ]]; then
  echo "sync.sh: unsafe DIR '$DIR' (spaces, leading '-', and '..' are forbidden for openrsync safety)" >&2
  exit 2
fi
if [[ -n "$SOURCE_HASH" ]] && [[ ! "$SOURCE_HASH" =~ ^[0-9a-f]{24}$ ]]; then
  echo "sync.sh: invalid SOURCE_HASH '$SOURCE_HASH'" >&2
  exit 2
fi

if [[ -n "$SOURCE_HASH" ]]; then
  SNAP_REL="${DIR}/.snapshots/${SOURCE_HASH}"
  if ssh -o BatchMode=yes -o ConnectTimeout=6 "$HOST" "test -f $(printf '%q' "$SNAP_REL/.ready")"; then
    exit 0
  fi
  STAGE_REL="${DIR}/.snapshots/.tmp-${SOURCE_HASH}-$$-$RANDOM"
  ssh -o BatchMode=yes -o ConnectTimeout=6 "$HOST" "rm -rf $(printf '%q' "$STAGE_REL") && mkdir -p $(printf '%q' "$STAGE_REL")/packages $(printf '%q' "$STAGE_REL")/tools $(printf '%q' "$STAGE_REL")/experiments"
  rsync -az --delete packages/softroam3d-ref/ "${HOST}:${STAGE_REL}/packages/softroam3d-ref/"
  rsync -az --delete packages/softroam3d-gpu/ "${HOST}:${STAGE_REL}/packages/softroam3d-gpu/"
  rsync -az --delete tools/lib/ "${HOST}:${STAGE_REL}/tools/lib/"
  rsync -az --delete experiments/softroam3d-climb/ "${HOST}:${STAGE_REL}/experiments/softroam3d-climb/"
  rsync -az deno.json "${HOST}:${STAGE_REL}/deno.json"
  # 1. Verify remote computeSourceHash() inside STAGE_REL matches SOURCE_HASH BEFORE creating .ready.
  # 2. Atomically publish STAGE_REL -> SNAP_REL using POSIX os.rename (which fails with OSError rather than
  #    nesting STAGE_REL inside SNAP_REL if another worker won the race).
  ssh -o BatchMode=yes -o ConnectTimeout=8 "$HOST" "
    cd $(printf '%q' "$STAGE_REL") &&
    GOT=\$(/opt/homebrew/bin/deno eval --no-lock 'import { computeSourceHash } from \"./experiments/softroam3d-climb/lib.ts\"; console.log(computeSourceHash(Deno.cwd()));') &&
    test \"\$GOT\" = $(printf '%q' "$SOURCE_HASH") &&
    touch .ready &&
    cd ~ &&
    python3 -c '
import os, shutil, sys
st, sn = sys.argv[1], sys.argv[2]
try:
    os.rename(st, sn)
except OSError:
    shutil.rmtree(st, ignore_errors=True)
if not os.path.isfile(os.path.join(sn, \".ready\")):
    sys.exit(1)
' $(printf '%q' "$STAGE_REL") $(printf '%q' "$SNAP_REL")
  "
else
  ssh -o BatchMode=yes -o ConnectTimeout=6 "$HOST" "mkdir -p $(printf '%q' "$DIR")/packages $(printf '%q' "$DIR")/tools $(printf '%q' "$DIR")/experiments"
  rsync -az --delete packages/softroam3d-ref/ "${HOST}:${DIR}/packages/softroam3d-ref/"
  rsync -az --delete packages/softroam3d-gpu/ "${HOST}:${DIR}/packages/softroam3d-gpu/"
  rsync -az --delete tools/lib/ "${HOST}:${DIR}/tools/lib/"
  rsync -az --delete experiments/softroam3d-climb/ "${HOST}:${DIR}/experiments/softroam3d-climb/"
  rsync -az deno.json "${HOST}:${DIR}/deno.json"
fi
