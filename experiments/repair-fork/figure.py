"""Plot each trial against the fastest of the three controls."""
import json
from pathlib import Path
import sys
from analyze import load, CONTROLS

root=Path(sys.argv[1])
rows={(r["path"],r["seed"]):r for r in load(root)}
assert len(rows)==288
summary=json.loads((root/"summary.json").read_text())
svg=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1120 544" width="1120" height="544">',
     '<title>Recovery of the double edit relative to the fastest control, by path and fresh seed</title>',
     '<rect width="1120" height="544" fill="#fbfaf5"/>',
     '<g font-family="Helvetica,Arial,sans-serif" fill="#153246">']


def text(x,y,s,size=15,weight=400,anchor="start",color="#153246"):
    svg.append(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" text-anchor="{anchor}" fill="{color}">{s}</text>')


def rect(x,y,color,width=23,height=28):
    svg.append(f'<rect x="{x}" y="{y}" width="{width}" height="{height}" rx="3" fill="{color}"/>')


text(28,39,"Did the double edit beat the fastest control?",26,700)
text(28,68,"Each column uses the same seed. Within a founder, all edits start from the same injured state.",16)
text(28,105,"Path",14,700)
text(104,105,"Founder",14,700,"middle")
text(1038,105,"Wins / eligible",14,700,"middle")
for j in range(32):
    text(164+25*j,105,f"{j+1:02d}",13,500,"middle")
colors=["#006858","#97d6be","#e0e6e8","#bf4f2e","#e8deca"]
labels=["≥100 faster","50 faster","Tied","Slower","Ineligible injury"]
marks=["+","+", "·","−","/"]
for p in range(1,10):
    y=118+(p-1)*34+(10 if p>3 else 0)
    text(43,y+20,p,16,700,"middle")
    text(104,y+20,summary[p-1]["cluster"],15,400,"middle")
    count=0
    for j in range(32):
        r=rows[p,74301+j]
        gain=min(r[a] for a in CONTROLS)-r["AB"]
        k=4 if not r["eligible"] else 0 if gain>=100 else 1 if gain>0 else 2 if gain==0 else 3
        count+=int(k==0)
        x=153+25*j
        svg.append(f'<g><title>Path {p}, seed {74301+j}. '+", ".join(f'{a} {r[a]}' for a in ["P","A","B","AB"])+'</title>')
        rect(x,y,colors[k])
        text(x+11.5,y+20,marks[k],17,600,"middle","#fff" if k in (0,3) else "#405465")
        svg.append("</g>")
    assert count==len(summary[p-1]["individual_wins"])
    text(1038,y+20,str(count)+" / "+str(summary[p-1]["eligible"]),16,700,"middle")
for k,x in enumerate([28,231,413,544,710]):
    rect(x,453,colors[k],19,19)
    text(x+28,468,labels[k],15,500)
text(28,504,"Wins require a gain of at least 100 steps against the parent and both single edits. Failed recoveries score 2,050 steps.",15)
text(28,527,"Seed labels show the last two digits of 74301–74332. Uninjured controls are reported separately.",14)
(root/"comparison.svg").write_text("\n".join(svg+["</g></svg>"])+"\n")
