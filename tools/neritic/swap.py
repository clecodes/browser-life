from delta import rows
from statistics import mean
def share(a):
    return a["mass"]/a["all"] if a["all"] else 0
def flat(r):
    a,b=r["tags"][2:]
    return a["all"] and abs(b["all"]/a["all"]-1)<=.15
def result(r,h):
    assert len(set(r["marked"]))==6 and r["marked"]==h["marked"]
    a,b=r["tags"][2:],h["tags"][2:]
    gen=max((t[1] for t in r["last"]),default=0)
    lead=all(x["mass"]>96*r["tick"]/160 and share(x)>max(1/6,share(y)) for x,y in zip(a,b)) and gen>=2
    return (round(share(a[0]),3),round(share(a[1]),3),round(share(b[1]),3),gen,lead,bool(lead and gen>=3 and flat(r) and flat(h)))
if __name__=="__main__":
    for i in [0,2]:
        for first,second in zip(rows(38),rows("38b")):
            assert not set(first[i]["marked"])&set(second[i]["marked"])
            assert first[i+1]["census"]==second[i+1]["census"]
            print(i,first[i]["seed"],*[result(row[i],row[i+1]) for row in (first,second)],round(mean(share(row[i]["tags"][-1])-share(row[i+1]["tags"][-1]) for row in (first,second)),3))
