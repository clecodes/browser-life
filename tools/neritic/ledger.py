"""Recompute lineage and mass screens without importing the aquarium."""
from delta import rows, check
import sys

def audit(n):
    check(n)
    for row in rows(n):
        for r in row:
            events={x["id"]:x for x in r["records"]}
            assert len(events)==r["births"]
            first={}
            for a in events.values():
                first.setdefault(a["parent"],a)
                if a["parent"]>36:
                    b=events[a["parent"]]
                    assert b["t"]<a["t"] and a["f"]==b["f"]
                if "retained" in a:
                    assert len(a["retained"])+len(a["k"])==a["n0"]
                assert a["mass"]>=4*len(a["k"]) and a["e"]>0
            after={}
            for a in events.values():
                if a["t"]>3840:after.setdefault(a["parent"],a)
            launch=[a for a in events.values() if 3840<a["t"]<=r["tick"]-7680]
            for label,group in (("all",launch),("mixed",[a for a in launch if len(set(a["k"]))>1]),("cohort",r["day4"])):
                got=r[label]
                assert got["entries"]==len(group)
                grew=one=two=full=fresh=0
                for a in group:
                    b=(after if label=="cohort" else first).get(a["id"])
                    assert a.get("next")== (b and b["id"])
                    if not b or b["t"]-a["t"]>3840 or a["n"]<=len(a["k"]): continue
                    grew+=1
                    if b["k"]!=a["k"]: continue
                    one+=1
                    c=first.get(b["id"])
                    if not c or c["t"]-b["t"]>3840 or b["n"]<=len(b["k"]) or b["k"]!=c["k"]:continue
                    two+=1
                    full+=a["flags"]==b["flags"]==c["flags"]
                    fresh+=min(a["n"],b["n"])>=2*len(a["k"])
                assert (grew,one,two,full)==(got["grown"],got["single"],len(got["ids"]),got["full"])
                assert got.get("fresh",fresh)==fresh
            if "zone" in r:
                assert sum(r["tick"]*.75<a["t"] and 1792<=a["h"]<.85*3584 for a in events.values())==r["zone"]["releases"]

for name in sys.argv[1:]:audit(name)
