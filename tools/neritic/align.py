from delta import rows
def contrast(x,y):
    common=total=0
    for (n,a),(m,b) in zip(x["bins"],y["bins"]):
        if min(n,m):
            common+=min(n,m)
            total+=min(n,m)*(a/n-b/m)
    return (common,round(total/common,4) if common else None)
for row in rows(39):
    align=[x["align"] for x in row]
    print(row[0]["seed"],"counts",[(a["n"],a["enter"])for a in align],"gap",
          [round(a["near"]/a["n"]-a["far"]/a["f"],4) if a["n"] and a["f"] else None for a in align],
          "matched",[contrast(align[0],x) for x in align[1:]],"sum abs impulse",[r["impulses"]for r in row])
