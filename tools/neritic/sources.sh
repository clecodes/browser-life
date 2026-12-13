#!/bin/bash
set -eu
mkdir -p output/shore
for seed in 1801 1802 1803 1804; do node tools/neritic/sources.ts "$seed" > "output/shore/$seed-seed" & done
wait
python3 - <<'PY'
from pathlib import Path
import json
inputs=[json.loads(Path(f'output/shore/{s}-seed').read_text()) for s in range(1801,1805)]
assert [len(x) for x in inputs]==[json.loads(row)[0]['count'] for row in Path('docs/neritic/data/18.jsonl').read_text().splitlines()]
Path('apps/lab/src/neritic/sources.ts').write_text('// Generated with bash tools/neritic/sources.sh\nexport const sources = '+json.dumps(inputs,separators=(',',':'))+';\n')
PY
