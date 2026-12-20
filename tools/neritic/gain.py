"""Unweighted entries, their direct four-day issue and inherited response."""
from delta import rows
import sys

def score(r):
    events=r["records"]
    cohort=[a for a in events if 4*960<a["t"]<=r["tick"]-4*960]
    issued=[(a,b) for a in cohort for b in events if b["parent"]==a["id"] and b["t"]<=a["t"]+4*960]
    mean=sum(a["g"] for a in cohort)/max(1,len(cohort))
    cov=sum(a["g"]-mean for a,b in issued)/max(1,len(cohort))
    delta=sum(b["g"]-a["g"] for a,b in issued)/max(1,len(issued))
    return (len(cohort),len(issued),round(cov,3) if cohort else None,round(delta,3) if issued else None)

if __name__=="__main__":
    for col in zip(*rows(sys.argv[1])):
        print(col[0]["arm"])
        for r in col:
            print(r["seed"],[round(a["mg"]/a["mass"],2) if a["mass"] else None for a in r["response"]],round(r["stock"]),score(r),[sum((x[3]*s)>0 for x in r["survivors"]) for s in [-1,1]])
