"""Replay archived panels in separate Node processes. Default first seed, --all for all."""
import json
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from subprocess import check_output
import sys

root=Path(__file__).resolve().parents[2]
def replay(name):
    count=0
    for line in (root/"docs/neritic/data"/(name+".jsonl")).read_text().splitlines():
        row=json.loads(line)
        if name=="50-gardens":
            args=["gardens-v.mjs",row["source"]]
            count+=len(row['runs'])
        else:
            p=row[0]
            args=["turnover.ts",p["seed"]] if name=="41" else ["estuary.ts",p["round"],p["seed"],p["days"]]
            if len(row)==1:
                args+=["live"]
                if name=="fifth-watch":
                    p.pop("filmTick")
                    p.pop("caption")
                else:
                    args.append(name.split("-")[1])
            count+=len(row)
        out=json.loads(check_output(["node",str(root/"tools/neritic"/args[0]),*map(str,args[1:])],cwd=root))
        if out!=row:
            raise RuntimeError(f"Replay mismatch: {args}")
        if "--all" not in sys.argv: break
    print("matched",name,count,flush=True)
    return count

panels=[str(i) for i in range(41,51)]+["48-detached","50-clear","fifth-watch","50-gardens"]
with ThreadPoolExecutor(max_workers=4) as pool:
    print(sum(pool.map(replay,panels)),"archived runs confirmed")
