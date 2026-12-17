"""Analyze the fixed panel. Positive time differences favor AB."""
import csv
import json
from math import comb
from pathlib import Path
from statistics import median
import sys

CONTROLS = ("P", "A", "B")
ARMS = (*CONTROLS, "AB")


def sign_tail(wins, losses):
    n = wins + losses
    return sum(comb(n, k) for k in range(wins, n+1)) / 2**n


def holm(tests):
    running = 0.0
    for rank, t in enumerate(sorted(tests, key=lambda t: t["p"])):
        running = max(running, min(1.0, (len(tests)-rank)*t["p"]))
        t["holm"] = running


def compare(rows, control, treated="AB"):
    differences = [r[control]-r[treated] for r in rows]
    wins = sum(d > 0 for d in differences)
    losses = sum(d < 0 for d in differences)
    rescues = sum(r["clean_"+treated] > r["clean_"+control] for r in rows)
    failures = sum(r["clean_"+treated] < r["clean_"+control] for r in rows)
    common = [r[control]-r[treated] for r in rows if r["clean_"+control] and r["clean_"+treated]]
    return dict(wins=wins, ties=len(rows)-wins-losses, losses=losses,
                rescued=rescues, lost=failures, median=median(differences) if rows else None,
                median_all=median(differences+[0]*(32-len(rows))),
                both_clean=len(common), median_both_clean=median(common) if common else None,
                p=sign_tail(wins, losses))


def analyze(rows):
    if len(rows) != 288 or {(r["path"],r["seed"]) for r in rows} != {
            (p,s) for p in range(1,10) for s in range(74301,74333)}:
        raise ValueError("Expected the complete fresh panel")
    results = []
    for path in range(1,10):
        panel = [r for r in rows if r["path"] == path]
        eligible = [r for r in panel if r["eligible"]]
        for r in panel:
            if any((r[a] < 2050) != bool(r["clean_"+a]) for a in ARMS):
                raise ValueError("failure score mismatch")
            if not r["eligible"] and any(r[a] != 2050 for a in ARMS):
                raise ValueError("ineligible recovery")
        n = len(eligible)
        clean = {a:sum(r["clean_"+a] for r in eligible) for a in ARMS}
        light = {a:sum(r["light_"+a] for r in eligible) for a in ARMS}
        vs = {a:compare(eligible,a) for a in CONTROLS}
        for a, comp in vs.items():
            comp["practical"] = (n >= 16 and clean["AB"]*4 >= 3*n and
                                 clean["AB"] >= clean[a] and light["AB"] >= light[a]
                                 and comp["median"] >= 100)
        intact = [r["intact_AB"]-r["intact_P"] for r in eligible]
        results.append(dict(path=path,cluster=panel[0]["cluster"],eligible=n,
                            silent=sum(r["silent"] for r in panel),clean=clean,light=light,
                            median_intact_AB_minus_P=median(intact) if intact else None,
                            individual_wins=[r["seed"] for r in eligible
                                             if min(r[a] for a in CONTROLS)-r["AB"] >= 100],
                            vs=vs,exploratory_B_vs_P=compare(eligible,"P","B")))
    holm([t for r in results for t in r["vs"].values()])
    for r in results:
        for comp in r["vs"].values():
            comp["supported"] = comp["practical"] and comp["holm"] <= .05
        for flag in ("practical","supported"):
            r[flag+"_vs_parent"] = r["vs"]["P"][flag]
            r[flag+"_two_edit"] = all(t[flag] for t in r["vs"].values())
    return results


def load(root):
    with (root/"quartets.csv").open() as f:
        return [{k:int(v) for k,v in r.items() if k!="panel"} for r in csv.DictReader(f) if r["panel"]=="fresh"]


if __name__ == "__main__":
    root=Path(sys.argv[1])
    results=analyze(load(root))
    (root/"summary.json").write_text(json.dumps(results,indent=2,allow_nan=False)+"\n")
    for r in results:
        print(r["path"], r["eligible"], r["silent"], list(r["clean"].values()),
              [[t[k] for k in ("wins","ties","losses","median","rescued","lost","holm")]
               for t in (r["vs"]["P"],r["vs"]["B"])],
              r["median_intact_AB_minus_P"], r["individual_wins"])
