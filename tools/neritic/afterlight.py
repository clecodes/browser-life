"""Censored first appearances, related releases, and conditional label shuffles."""
from collections import defaultdict
from math import ceil
from random import Random
from delta import rows

def productive(r):
    q=r['tick']//4
    by_id={a["id"]:a for a in r["records"]}
    events=list(by_id.values())
    bins=defaultdict(list)
    word=[]
    slot=[]
    builds=[]
    fresh=[]
    denom=[0]*4
    for i,a in enumerate(events):
        t=a['t']
        k=a['k']
        bins[((t-1)//3840,len(k))].append(i)
        word.append(k)
        quarter=(t-1)//q
        use=(t-1)%q<q-7680
        slot.append(quarter if use else -1)
        if use:denom[quarter]+=1
        b=by_id.get(a.get("next"))
        c=by_id.get(b.get("next")) if b else None
        success=bool(c and a["n"]>len(k) and b["n"]>len(b["k"]) and b["t"]-t<=3840 and c["t"]-b["t"]<=3840)
        builds.append(success)
        if success and t>19200 and len(set(k))>1 and k==b["k"]==c["k"] and min(a["n"],b["n"])>=2*len(k):
            fresh.append((a["id"],b["id"],c["id"]))
    mixed={k for k in word if len(set(k))>1}
    def score(labels):
        seen=set()
        hits=[0]*4
        for i,k in enumerate(labels):
            if k not in mixed or k in seen:continue
            seen.add(k)
            if slot[i]>=0 and builds[i]:hits[slot[i]]+=1
        return hits
    hits=score(word)
    rng=Random(r["seed"])
    null=[]
    for _ in range(199):
        copy=word[:]
        for index in bins.values():
            pool=[word[i] for i in index]
            rng.shuffle(pool)
            for i,k in zip(index,pool):copy[i]=k
        null.append(score(copy))
    bound=[sorted(a)[ceil(.95*len(a))-1] for a in zip(*null)]
    rates=[h/n if n else None for h,n in zip(hits,denom)]
    return hits,denom,bound,rates,fresh

def passed(live,off,clear):
    return (live["stock"]>=.8*clear["stock"]>0 and live["stock"]>off["stock"] and live["lateBirths"]>0
            and all(a[2]>=2 for a in live["census"][-12:]))

if __name__=="__main__":
    for row,(clear,) in zip(rows(40),rows("clear40")):
        live,off,terminal,wash=row
        assert live["beforeWash"]==wash["beforeWash"]
        assert live["beforePulse"]==clear["beforePulse"] and live["seed"]+10==clear["seed"]
        print(live["seed"],"stock live/off/clear",*[round(r["stock"],2) for r in (live,off,clear)],"release",live["lateBirths"],"minimum labels",min(a[2] for a in live["census"][-12:]),"pass",passed(live,off,clear))
        for r in (live,terminal,wash):
            h,n,b,rates,f=productive(r)
            print(r["arm"],h,n,b,"fresh",f[:4])
    watch=rows("fourth-watch")[0][0]
    print("watch",watch["census"][-1],productive(watch))
    print("first one family",next((a[0] for a in watch["census"] if a[2]<=1),None))
