"""Small multiples for the preselected Path 1 on fresh injuries."""

import csv
import sys
from pathlib import Path
from xml.etree import ElementTree as ET

directory = Path(sys.argv[1])


def table(name):
    with (directory / f"{name}.csv").open() as fp:
        return [r for r in csv.DictReader(fp) if r["eligible"] == "True"]


cases = {(r["id"], r["seed"], r["lane"]): r for r in table("outcomes")}
rows = [r for r in table("pairings") if r["recipe"] == "1"]
width = 1216
svg = ET.Element(
    "svg",
    xmlns="http://www.w3.org/2000/svg",
    viewBox=f"0 0 {width} 536",
    width=str(width),
    height="536",
)
ET.SubElement(
    svg, "title"
).text = "Path 1 recovery times by stalled controller and fresh injury"
ink = "#172d3b"
muted = "#566876"


def box(x, y, w, h, fill, radius=0):
    ET.SubElement(
        svg,
        "rect",
        x=str(x),
        y=str(y),
        width=str(w),
        height=str(h),
        rx=str(radius),
        fill=fill,
    )


def label(x, y, text, size=15, weight=450, color=ink, anchor="start"):
    style = {
        "font-size": str(size),
        "font-weight": str(weight),
        "text-anchor": anchor,
        "font-family": "-apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif",
        "style": "font-variant-numeric: tabular-nums",
    }
    ET.SubElement(svg, "text", x=str(x), y=str(y), fill=color, **style).text = str(text)


box(0, 0, width, 536, "#f6f8fa")
label(28, 41, "Path 1   /   Recovery on fresh injuries", 27, 680)
label(
    28,
    70,
    "Steps to sustained recovery. Lower is faster. Each row starts from the same injured world.",
    17,
    450,
    muted,
)
for j, ident in enumerate(sorted({r["id"] for r in rows})):
    x = 24 + 394 * j
    sub = [r for r in rows if r["id"] == ident]
    n = len(sub)
    equal = sum(not r["diff"] for r in sub)
    box(x, 96, 380, 359, "#ffffff", 11)
    label(x + 16, 127, ident, 20, 680)
    label(x + 364, 126, f"A silent in {equal}/{n}", 15, 530, muted, "end")
    label(x + 16, 159, "Seed", 14, 600, muted)
    for i, arm in enumerate(["P", "A", "B", "AB", "Single"]):
        label(x + 102 + i * 58, 159, arm, 14, 650, ink if i == 3 else muted, "middle")
    for k, r in enumerate(sub):
        y = 170 + k * 34
        s = r["seed"]
        label(x + 16, y + 21, s, 15, 480, muted)
        parent = cases[ident, s, r["P"]]
        for i, lane in enumerate([r["P"], r["A"], r["B"], r["AB"], parent["ordinary"]]):
            t = int(cases[ident, s, lane]["time"])
            gain = int(parent["time"]) - t
            bg, fg = (
                ("#e5f4f0", "#006556")
                if gain > 0
                else ("#fbe8df", "#913912")
                if gain < 0
                else ("#f2f5f8", ink if t < 2050 else muted)
            )
            xc = x + 102 + i * 58
            box(xc - 27, y, 54, 30, bg, 4)
            label(
                xc,
                y + 21,
                t if t != 2050 else "Fail",
                15,
                680 if i == 3 else 440,
                fg,
                "middle",
            )
label(
    28,
    486,
    "P is the incumbent. A and B are the separate edits. AB combines them. Single is the best ordinary continuation from training.",
    16,
    450,
)
label(28, 514, "Faster than P", 15, 650, "#006556")
label(156, 514, "Slower than P", 15, 650, "#913912")
label(
    292,
    514,
    "Fail means no clean recovery within 2,000 steps. Timing ties can hide physical differences.",
    15,
    450,
    muted,
)
ET.indent(svg)
ET.ElementTree(svg).write(directory / "path-1.svg", encoding="utf-8")
