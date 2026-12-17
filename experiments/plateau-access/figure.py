"""Draw a seed-by-path map from the exported quartet table."""
import csv
import sys
from pathlib import Path

root = Path(sys.argv[1])
with (root / "quartets.csv").open() as f:
    rows = {(int(r["path"]), int(r["seed"])): r for r in csv.DictReader(f)}
assert len(rows) == 144
svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="542" viewBox="0 0 1000 542">',
       '<title>Injury comparability and recovery by seed and mutation path</title>',
       '<rect width="100%" height="100%" fill="#f9faf7"/>',
       '<g font-family="Helvetica,Arial,sans-serif" fill="#1b3040">']


def text(x, y, t, size=15, bold=400, anchor="start", color="#1b3040"):
    svg.append(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{bold}" '
               f'text-anchor="{anchor}" fill="{color}">{t}</text>')


def box(x, y, color, w=39, h=29):
    svg.append(f'<rect x="{x}" y="{y}" rx="4" width="{w}" height="{h}" fill="{color}"/>')


text(30, 40, "How often did all four worlds receive comparable injuries?", 25, 700)
text(30, 68, "Each column is a paired seed. A path needs 12 comparable trials out of 16 to advance.", 16)
text(30, 108, "Path", 14, 600)
text(88, 108, "Cluster", 14, 600)
text(914, 108, "Comparable", 14, 600, "middle")
for j in range(16):
    text(176 + j * 43, 108, f"{j+1:02d}", 14, 600, "middle")
for i in range(9):
    y = 120 + i * 35
    text(47, y + 20, i+1, 16, 600, "middle")
    text(110, y + 20, 4 if i < 3 else 10, 15, 400, "middle")
    count = 0
    for j in range(16):
        r = rows[i+1, 74101+j]
        x = 157 + j * 43
        if int(r["matched"]):
            count += 1
            gain = min(int(r["paired_"+k]) for k in ["P", "A", "B"]) - int(r["paired_AB"])
            box(x, y, "#07675c" if gain >= 100 else "#375979")
            text(x+19, y+19, f"{gain:+}" if gain else "0", 12, 600, "middle", "#ffffff")
        else:
            box(x, y, "#e8d4b7" if "ineligible" in r["injury_issues"] else "#d7e0e5")
    text(914, y + 20, f"{count} / 16", 16, 600, "middle")
for x, color, title in [(30,"#e8d4b7","Ineligible injury"), (220,"#d7e0e5","Unequal injury"),
                        (410,"#07675c","Gain of 100 steps or more"),(678,"#375979","Other comparable outcome")]:
    box(x,457,color,18,18)
    text(x+26,471,title,14)
text(30, 505, "Values compare penalized times against the fastest control. Failures score 2,050 steps. Positive favors the double edit.", 15)
text(30, 528, "Seeds 74101–74116 are labeled by their final two digits. Ineligible injury takes priority when both exclusions apply.", 14)
(root / "injuries.svg").write_text("\n".join(svg + ["</g></svg>"]) + "\n")
