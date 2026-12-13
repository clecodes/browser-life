#!/bin/bash
# Supplement to the four original comparisons. Chunk by source.
set -eu
mkdir -p output/shore
pids=
for i in 1 2 3 4;do
  (
   for s in $((1912+i)) $((1920+i));do
     for arm in live off;do
       node tools/neritic/shore.ts 19 "$s" 12 "$arm" >output/shore/"$s-$arm"
     done
   done
  ) &
  pids="$pids $!"
done
for p in $pids;do wait "$p";done
python3 - <<'PY'
import json
from pathlib import Path
base=[json.loads(line)[:2] for line in Path("docs/neritic/data/19.jsonl").read_text().splitlines()]
def passed(rows):
    return all(r['descendants']>0 and all(x[0][1]>x[1][1] for x in r['tracks'][-3:]) for r in rows)
with open('docs/neritic/data/sites.jsonl','w') as out:
    for j in range(4):
        result=[passed(base[j])]
        for s in (1913+j,1921+j):
            rows=[json.loads(Path(f'output/shore/{s}-{arm}').read_text())[0] for arm in ('live','off')]
            assert all(r['source']==1801+j for r in rows)
            print(json.dumps(rows,separators=(',',':')),file=out)
            result.append(passed(rows))
        print(j+1801,result)
PY
