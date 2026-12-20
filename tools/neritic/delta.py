import json,sys,statistics
from pathlib import Path
def rows(n):
    return [json.loads(line) for line in Path(f'docs/neritic/data/{n}.jsonl').read_text().splitlines()]
def check(n):
    data=rows(n)
    assert len(data)==(1 if n=="fourth-watch" else 4)
    for row in data:
        if int(row[0]['round'])in (31,32,33):assert len({r['fork'] for r in row})==1
        assert len({(r["initial"],r["charge"]) for r in row})==1
        for r in row:
            assert r["final"]==r["initial"] and r["charge"]+r["fixed"]==r["spent"]+r["remaining"]
            assert len(r["records"])==r["births"] and r["count"]==36+r["births"]-r["deaths"]
            assert r["tick"]==r["days"]*960 and len(r["census"])==r["days"]
            assert r["lateBirths"]==r["births"]-r["census"][r["days"]*3//4-1][3]
            for j,a in enumerate(r["census"],1):assert a[0]==j and a[1]==36+a[3]-a[4]
    for col in zip(*data):
        print(col[0]['arm'],*[str([r[k] for r in col]) for k in ("lateBirths","aloft","count")], "mixed",[(r["mixed"]["entries"],r["mixed"]["single"],len(r["mixed"]["ids"]),len(r["cohort"]["ids"]))for r in col])
if __name__=="__main__":
    for n in sys.argv[1:]:check(n)
