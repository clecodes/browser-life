#!/usr/bin/env python3
"""Emit the council synthesis page as static HTML (no scripts needed to render)."""
import sys, html

E = html.escape

# ---------- tiny SVG helpers (classes carry the theme colours) ----------
def R(x, y, w, h, c="ln", rx=4, extra=""):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" class="{c}" {extra}/>'
def T(x, y, s, c="tx", a="start", size=11):
    return f'<text x="{x}" y="{y}" class="{c}" text-anchor="{a}" font-size="{size}">{E(s)}</text>'
def C(x, y, r, c="bd"):
    return f'<circle cx="{x}" cy="{y}" r="{r}" class="{c}"/>'
def L(x1, y1, x2, y2, c="ln", extra=""):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" class="{c}" {extra}/>'
def P(d, c="ln", extra=""):
    return f'<path d="{d}" class="{c}" {extra}/>'
def BTN(x, y, w, s, primary=False):
    return R(x, y, w, 24, "btnp" if primary else "btn", 12) + T(x + w / 2, y + 16, s, "btntp" if primary else "tx", "middle", 10)
def body(x, y, n=3, c="bd", r=4):
    pts = [(0, 0), (7, 3), (3, -6), (-6, 4), (9, -5), (-3, 8)][:n]
    out = "".join(L(x + pts[i][0], y + pts[i][1], x + pts[i + 1][0], y + pts[i + 1][1], "bond") for i in range(len(pts) - 1))
    return out + "".join(C(x + a, y + b, r, c) for a, b in pts)
def snow(x, y, n=5, spread=26):
    import random
    rnd = random.Random(int(x * 7 + y * 13))
    return "".join(C(x + rnd.randint(-spread // 2, spread // 2), y + i * 9 + rnd.randint(-2, 2), 1.6, "fd") for i in range(n))

ARROW = '<defs><marker id="ah" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L8 4 L0 8 z" class="ahf"/></marker><marker id="ahw" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L8 4 L0 8 z" class="ahw"/></marker></defs>'
AR = 'marker-end="url(#ah)"'
ARW = 'marker-end="url(#ahw)"'

def phone(title, inner, label):
    return (f'<figure class="dev"><svg viewBox="0 0 220 380" role="img" aria-label="{E(label)}">{ARROW}'
            + R(4, 4, 212, 372, "frame", 26) + R(14, 16, 192, 348, "screen", 14)
            + R(88, 8, 44, 5, "notch", 3) + T(24, 36, title, "tx b", "start", 12) + inner
            + f'</svg><figcaption>Phone, portrait, one thumb</figcaption></figure>')

def desk(inner, label, cap):
    return (f'<figure class="dev wide"><svg viewBox="0 0 440 300" role="img" aria-label="{E(label)}">{ARROW}'
            + R(4, 4, 432, 262, "frame", 12) + R(14, 14, 412, 242, "screen", 6)
            + R(180, 266, 80, 18, "frame", 2) + R(140, 284, 160, 8, "frame", 4) + inner
            + f'</svg><figcaption>{E(cap)}</figcaption></figure>')

def jar(x, y, w, h, name, fill=0.75, bodies=2, warn=False, below=False):
    wy = y + h * (1 - fill)
    o = R(x, y, w, h, "jar", 8) + R(x + 1.5, wy, w - 3, h * fill - 1.5, "wa", 6)
    for i in range(bodies):
        o += body(x + w * (0.3 + 0.4 * (i % 2)), wy + 14 + i * (h * fill - 24) / max(bodies, 1), 3, "bd", 3)
    o += T(x + w / 2, y + h + 12 if below else y - 5, name, "wn b" if warn else "mu b", "middle", 10)
    return o

# ---------- round 2 drawings (spliced into gen.py by build.sh) ----------
def zone(x, y, w, h, cls, name):
    return R(x, y, w, h, cls, 4) + T(x + w / 2, y + 12, name, "mu b", "middle", 9)

def hero():
    o = ARROW
    # one tank, five hands
    o += R(150, 40, 220, 240, "jar", 14) + R(152, 60, 216, 218, "wa", 12)
    # 1 law zones
    o += R(156, 66, 66, 120, "zsafe", 4) + R(296, 66, 68, 120, "zhunt", 4)
    o += body(185, 110, 3, "bd", 3) + body(200, 150, 2, "bd", 3) + body(255, 120, 6) + body(330, 105, 3, "bm", 4)
    # 2 cleared plot
    o += R(156, 200, 70, 70, "zclear", 4) + snow(180, 210, 5) + snow(205, 214, 4)
    o += body(300, 235, 5) + body(260, 250, 4)
    # 3 pinch to a fresh jar
    o += R(440, 120, 80, 120, "jar", 10) + R(441.5, 140, 77, 98.5, "wa", 8) + body(475, 200, 2, "bd", 3)
    o += P("M370 150 C400 150 410 180 440 180", "acs", AR)
    # 4 machine
    o += R(318, 196, 6, 40, "solid", 2) + C(321, 196, 7, "sock")
    # 5 camera
    o += R(108, 92, 26, 18, "cam", 4) + P("M134 96 L170 80 M134 106 L170 130", "pipe2")
    def tag(n, x, y):
        return C(x, y, 11, "num") + T(x, y + 4, str(n), "numt", "middle", 12)
    o += tag(1, 238, 74) + tag(2, 140, 236) + tag(3, 405, 148) + tag(4, 340, 196) + tag(5, 121, 76)
    return f'<svg viewBox="96 20 440 270" role="img" aria-label="One tank with the five places a player can build in round 2">{o}</svg>'

# 1 Lawfield
def d1_phone():
    o = R(24, 50, 172, 190, "wa", 8)
    o += zone(26, 52, 54, 186, "zsafe", "refuge") + zone(82, 52, 56, 186, "zeng", "size pays") + zone(140, 52, 54, 186, "zhunt", "hunters")
    o += body(44, 90, 2, "bd", 3) + body(60, 130, 3, "bd", 3) + body(40, 180, 2, "bd", 3) + body(66, 210, 2, "bd", 3)
    o += body(105, 110, 6) + body(112, 175, 6) + body(160, 100, 3, "bm", 4) + body(170, 190, 2, "bm", 4)
    o += L(80, 140, 96, 140, "acs", AR) + T(110, 232, "seam", "mu", "middle", 8)
    o += R(24, 250, 172, 40, "card", 8) + T(32, 264, "Hunters thin: 140. Grazers", "tx", "start", 9) + T(32, 277, "stay inside the refuge.", "tx", "start", 9)
    o += BTN(24, 300, 54, "Paint", True) + BTN(83, 300, 54, "Erase") + BTN(142, 300, 54, "Flux")
    o += T(110, 342, "drag a thumb to paint a zone", "mu", "middle", 9)
    return phone("Lawfield", o, "A tank split into a refuge, a zone where size pays, and a hunting zone")

def d1_desk():
    o = R(24, 24, 250, 222, "wa", 6)
    for i, (c, n) in enumerate([("zsafe", "refuge"), ("zeng", "size pays"), ("zhunt", "hunters")]):
        o += R(30 + i * 80, 34 + i * 18, 76, 150, c, 4) + T(68 + i * 80, 48 + i * 18, n, "mu b", "middle", 9)
    o += body(70, 120, 3, "bd", 3) + body(150, 150, 6) + body(230, 160, 3, "bm", 4) + body(200, 210, 4)
    o += T(150, 238, "3D zones by depth slice", "mu", "middle", 9)
    o += R(286, 24, 132, 104, "card", 6) + T(294, 40, "Seam traffic / 1,000 steps", "tx b", "start", 9)
    for i, (a, w) in enumerate([("refuge to size", 70), ("size to hunt", 40), ("hunt to refuge", 22)]):
        o += T(294, 60 + i * 22, a, "mu", "start", 8) + R(294, 64 + i * 22, w, 6, "bar", 2)
    o += R(286, 136, 132, 110, "card", 6) + T(294, 152, "Two layouts, one save", "tx b", "start", 9)
    o += R(294, 160, 54, 76, "wa", 4) + R(358, 160, 54, 76, "wa", 4) + R(294, 160, 20, 76, "zsafe", 2) + R(358, 160, 34, 76, "zsafe", 2)
    return desk(o, "Desktop: 3D zones, seam traffic, and two layouts compared", "Desktop: zones in 3D, traffic across each seam, A/B layouts from one checkpoint")

# 2 Fallow
def d2_phone():
    o = R(24, 50, 172, 170, "wa", 8)
    xs = [26, 69, 112, 155]
    ages = ["old", "400", "1,900", "old"]
    for i, x in enumerate(xs):
        o += R(x, 52, 40, 166, "zclear" if i == 1 else "zplot", 3)
        o += T(x + 20, 232, ages[i], "tx b" if i == 1 else "mu", "middle", 9)
    o += body(40, 100, 6) + body(46, 170, 6) + body(170, 90, 6) + body(176, 160, 5)
    o += snow(89, 64, 6, 20) + body(84, 170, 2, "bd", 3) + body(96, 196, 2, "bd", 3)
    o += body(128, 110, 3, "bd", 3) + body(134, 170, 4, "bd", 3)
    o += T(110, 246, "steps since each plot was cleared", "mu", "middle", 8)
    o += R(24, 256, 172, 34, "card", 8) + T(32, 270, "Births 212 / 1k steps. Plot 4", "tx", "start", 9) + T(32, 282, "is old and quiet.", "tx", "start", 9)
    o += BTN(24, 300, 82, "Clear plot", True) + BTN(114, 300, 82, "Rotate 2,000")
    o += T(110, 342, "cleared cells fall as snow in place", "mu", "middle", 9)
    return phone("Fallow", o, "A tank in four plots of different ages since clearing")

def d2_desk():
    o = R(24, 24, 392, 120, "wa", 6)
    o += R(24 + 140, 24, 50, 120, "zclear", 2) + snow(189, 36, 9, 40)
    o += P("M214 24 V144", "plough") + T(214, 156, "plough sweeps right", "mu", "middle", 8) + L(222, 84, 252, 84, "acs", AR)
    for x in (50, 90, 120, 290, 340, 380):
        o += body(x, 70 + (x % 3) * 20, 5)
    o += body(176, 110, 2, "bd", 3)
    o += R(24, 168, 392, 78, "card", 6) + T(32, 184, "Births by plot age", "tx b", "start", 9)
    for i in range(24):
        h = [8, 22, 34, 40, 36, 30, 24, 18, 14, 12, 10, 9, 8, 8, 7, 7, 6, 6, 6, 5, 5, 5, 5, 5][i]
        o += R(40 + i * 15, 238 - h, 10, h, "bar", 1)
    o += T(40, 250, "just cleared", "mu", "start", 8) + T(400, 250, "old", "mu", "end", 8)
    return desk(o, "Desktop: a sweeping plough and births by plot age", "Desktop: ploughs on a timeline, births and families by plot age, a bigger jar")

# 3 Starter
def d3_phone():
    o = ""
    for i, (n, f, b) in enumerate([("A rich", 0.8, 3), ("B lean", 0.7, 2), ("C empty", 0.65, 0)]):
        o += jar(28 + i * 58, 64, 48, 110, n, f, b, False, True)
    o += L(76, 120, 84, 120, "acs", AR) + L(134, 120, 142, 120, "acs", AR)
    o += R(84, 96, 52, 10, "zclear", 2) + T(110, 92, "draw band", "mu", "middle", 7)
    o += C(158, 150, 2.5, "bd") + C(166, 156, 2.5, "bd") + C(162, 144, 2.5, "bd")
    o += R(24, 200, 172, 52, "card", 8) + T(32, 214, "Bloom time by batch", "tx b", "start", 9)
    for i, h in enumerate([30, 28, 27, 24, 22, 20, 17, 15]):
        o += R(34 + i * 19, 248 - h, 12, h, "bar", 1)
    o += BTN(24, 262, 54, "Draw 8", True) + BTN(83, 262, 54, "Pour") + BTN(142, 262, 54, "Bank")
    o += T(32, 306, "shelf:", "mu", "start", 9) + R(64, 296, 40, 16, "chipbox", 6) + T(84, 308, "Tall-3", "tx", "middle", 8) + R(108, 296, 44, 16, "chipbox", 6) + T(130, 308, "Floor-9", "tx", "middle", 8)
    o += T(110, 342, "old jars retire; no matter crosses", "mu", "middle", 9)
    return phone("Starter", o, "A line of three jars; a pinch of bodies goes into the empty one")

def d3_desk():
    o = T(28, 34, "A plate of 16 wells, one culture", "tx b", "start", 10)
    for r in range(4):
        for c in range(4):
            x, y = 28 + c * 52, 44 + r * 50
            pick = (r, c) in ((1, 2), (3, 0))
            o += R(x, y, 44, 42, "jar", 6) + R(x + 1, y + 12, 42, 29, "wa", 5)
            o += body(x + 22, y + 26, 2 + (r * 4 + c) % 4, "bd", 2.5)
            if pick:
                o += R(x - 2, y - 2, 48, 46, "pick", 8)
    o += R(250, 30, 166, 210, "card", 6) + T(258, 46, "Pedigree of a culture", "tx b", "start", 9)
    ys = [70, 100, 130, 160, 190, 220]
    for i, y in enumerate(ys):
        o += C(300 + (i % 2) * 40, y, 6, "bd") + T(318 + (i % 2) * 40, y + 3, f"batch {i * 6 + 1}", "mu", "start", 8)
        if i:
            o += L(300 + ((i - 1) % 2) * 40, ys[i - 1] + 6, 300 + (i % 2) * 40, y - 6, "bond")
    return desk(o, "Desktop: a plate of wells running one culture, and its pedigree", "Desktop: a plate of 16 to 64 wells, pick the wells to carry on, the culture's pedigree")

# 4 Treadle Mill
def d4_phone():
    o = R(24, 50, 172, 170, "wa", 8)
    o += P("M104 70 L132 130", "paddle") + C(104, 70, 5, "sock") + T(140, 136, "paddle", "mu", "start", 8)
    o += body(70, 110, 3, "bd", 3) + L(84, 112, 100, 112, "acs", AR)
    o += R(120, 160, 60, 26, "rail", 4) + T(150, 177, "ratchet 37", "tx", "middle", 9)
    o += P("M108 80 C130 140 140 150 150 160", "pipe2")
    o += R(40, 186, 60, 20, "lane", 4) + T(70, 200, "shuttle", "mu", "middle", 8) + body(118, 200, 4)
    o += R(24, 230, 172, 46, "card", 8) + T(32, 244, "Press stalled: one big body", "tx", "start", 9) + T(32, 257, "is leaning on paddle 2.", "tx", "start", 9)
    o += BTN(24, 286, 82, "Lighten", True) + BTN(114, 286, 82, "Add paddle")
    o += T(110, 330, "small swimmers turn light paddles", "mu", "middle", 9)
    return phone("Treadle Mill", o, "A paddle pushed by swimming bodies turns a ratchet")

def d4_desk():
    o = R(24, 24, 250, 222, "wa", 6)
    for i in range(5):
        o += P(f"M{60 + i * 40} 60 L{75 + i * 40} 110", "paddle") + C(60 + i * 40, 60, 4, "sock")
    o += body(50, 140, 2, "bd", 3) + body(120, 150, 2, "bd", 3) + body(190, 130, 6)
    o += R(40, 190, 220, 22, "rail", 4) + T(150, 205, "drive shaft to presses", "mu", "middle", 9)
    o += R(286, 24, 132, 222, "card", 6) + T(294, 40, "Strokes by depth", "tx b", "start", 9)
    for i, w in enumerate([90, 70, 30, 12, 50]):
        o += T(294, 62 + i * 30, f"depth {i * 6 + 2}", "mu", "start", 8) + R(294, 66 + i * 30, w, 7, "bar", 2)
    return desk(o, "Desktop: a row of paddles on one shaft and strokes by depth", "Desktop: the whole drive layout, contact pulses by depth, dispatch timetables")

# 5 Field Station
def d5_phone():
    o = ""
    for i, (lab, n) in enumerate([("A", 3), ("B", 1), ("C", 2), ("D", 3)]):
        x, y = 26 + (i % 2) * 86, 52 + (i // 2) * 92
        o += R(x, y, 82, 86, "wa", 6) + T(x + 6, y + 14, f"{lab}  families {n}", "tx", "start", 8)
        for k in range(n + 1):
            o += body(x + 20 + k * 16, y + 40 + (k % 2) * 18, 2 + k % 3, "bd" if k % 2 == 0 else "bm", 3)
    o += R(110, 142, 82, 86, "pick", 6)
    o += R(24, 240, 172, 40, "card", 8) + T(32, 254, "Cam 2 caught a daughter leave;", "tx", "start", 9) + T(32, 267, "her line repeats the shape.", "tx", "start", 9)
    o += BTN(24, 290, 82, "Keep D", True) + BTN(114, 290, 82, "Share clip")
    o += T(110, 334, "four futures; keep one, or film", "mu", "middle", 9)
    return phone("Field Station", o, "Four futures of one jar, one picked, with a camera clip")

def d5_desk():
    o = R(24, 24, 200, 150, "wa", 6) + R(30, 30, 26, 18, "cam", 4) + R(190, 140, 26, 18, "cam", 4)
    o += P("M56 40 L120 70 M56 46 L110 110", "pipe2") + body(120, 90, 5) + body(160, 120, 3, "bm", 4)
    o += R(24, 186, 200, 60, "card", 6) + T(32, 202, "Event timeline", "tx b", "start", 9)
    for i, x in enumerate([40, 64, 90, 140, 150, 190]):
        o += C(x, 226, 4, "bd" if i % 2 else "ac")
    o += L(32, 226, 216, 226, "ln")
    o += R(236, 24, 182, 222, "card", 6) + T(244, 40, "Tree of kept futures", "tx b", "start", 9)
    pts = [(326, 60), (286, 100), (366, 100), (266, 140), (306, 140), (346, 140), (386, 140), (306, 180), (346, 220)]
    for a, b in [(0, 1), (0, 2), (1, 3), (1, 4), (2, 5), (2, 6), (4, 7), (7, 8)]:
        o += L(*pts[a], *pts[b], "bond")
    for i, (x, y) in enumerate(pts):
        o += C(x, y, 6, "ac" if i in (0, 1, 4, 7, 8) else "bd")
    return desk(o, "Desktop: cameras, an event timeline, and a tree of kept futures", "Desktop: synced cameras, the event timeline, the tree of kept futures to replay or fork")

def chips(*xs): return "".join(f'<span class="chip {c}">{E(s)}</span>' for s, c in xs)

DIRS = [
 dict(n=1, name="Lawfield", hand="on the law, by place",
  pitch="Paint where one body may take from another. A refuge here, a zone where size pays there, a hunting ground beside it: one tank, several ecologies, life crossing the seams.",
  council=[("Codex: Refuge Yard, top pick", "yes"), ("Antigravity: Lawfield, top pick", "yes"), ("Fable: Preserve, 3rd (best picture, dearest to try)", "mid")],
  notold="Not Waterworks: nothing moves water or food. Not Jar Works: one continuous tank, so whole bodies cross open seams instead of one founder cell through a pipe.",
  place="Zones painted on a coarse grid of the water (by depth slice on desktop). Each zone switches one rule the kernel already has: no taking by touch (refuge), engulf with sheltered wear (size pays), mouths and hunters. Later a clearing zone (see Fallow).",
  evolves="Growth plans, lift, chase and shell or mouth makeup on each side of every seam, and whatever learns to work the edge.",
  output="A food chain that keeps moving: matter passing from grazers to hunters with both still present, and different body forms holding different zones. Codex counts 'broods that leave cover and survive open water'.",
  loop=["Watch where one form is locking everything up, or where hunters are starving", "Paint or resize a zone", "Watch bodies cross the seam and meet a different law", "Read the seam meter: who crosses, who comes back", "Trade edge for core: many small refuges, or one big one"],
  puzzle="Edge against core on a fixed budget of paint. Too much safety and the hunters starve; too little and the grazers crash and take the hunters with them. A refuge next to a hunting ground is raided empty; one too far away feeds nothing.",
  away="Zones are standing laws, so a stretch replays exactly from the paint log. Pause on close; on return run a bounded catch-up and replay the moment a side crashed or broke through.",
  kernel="One new optional key: a per-voxel mask (Fable's 'preserve', Antigravity's 'lawZones', Codex's 'refugeTouch') read where touch and sight decide whether a body may act. Fable estimates about ten lines in the CPU reference. CPU only at first, because the hunter keys already are. The mask must be stored in the snapshot or the action log. About 30% engine, 70% game layer.",
  risk="The refuge is too safe and the jar becomes grazers with a line drawn on it. Or one medium generalist holds every zone anyway, and the seams change nothing.",
  first="Two to three days on the CPU twin. Fable: the mask, then the hunter panel's own runner on its six seeds with a third of the tank as refuge; pass if repeated swings show on more seeds than the recorded 0 of 6. Antigravity: one tank in two fixed halves (engulf on one side, hunters on the other), three seeds; look for different body sizes holding on each side of the seam.",
  best="grazers pouring out of a refuge after a feeding ground, hunters working its edge, the grazers thinning and pulling back, the hunters starving down, and the grazers pouring out again, no two rounds alike.",
  phone=d1_phone, desk=d1_desk),
 dict(n=2, name="Fallow", hand="on empty space",
  pitch="Keep one living jar young. You choose where and when it is cleared; the product is what grows back.",
  council=[("Fable: Fallow, 2nd pick", "yes"), ("Antigravity: Burnline, 2nd pick", "yes"), ("Codex: Return Works, would not build", "no")],
  notold="Not Tithe: nothing is taken out or spent; cleared cells fall as snow where they stood. Not Snow Line: you place gaps, not food.",
  place="Plots cleared in rotation, a plough (or Antigravity's burn beam) that sweeps the tank at a set speed and depth, hedges that are never cleared and act as seed stock. Later, a choice of where the freed matter goes.",
  evolves="Who reaches open water first, who holds old water, what a plot looks like at each age.",
  output="Fresh growth: births per 1,000 steps (the census already counts them), held up without the population falling through a floor. On screen, a patchwork of ages.",
  loop=["Watch the jar thicken and births fall", "Drag across a plot and clear it", "Watch the gap fill", "Read the age strip: who holds each plot at each age", "Set a rotation, leave hedges, move the plough when life adapts to it"],
  puzzle="Rotation length against regrowth time, and plot size against how far settlers travel. A plot far from any hedge fills slowly, which gives first settlers time before the old families arrive. Clear too often and the jar collapses; too seldom and it crusts over.",
  away="A rotation is a pure function of the step, so it replays exactly. On return, a time-lapse of the age strip.",
  kernel="None for the first version: clearing is an edit between steps, like the round-1 tap, with each cell's store going into the water under it as death already does. Later, for the GPU, one optional key ('clearings' or 'burnBeams'): a short table of boxes or moving slabs read in the death stage. 'corpseOut' (CPU only, on main) can send freed matter to the reservoir. About 90% game layer.",
  risk="The same winner at every age: branching colonies drift into the gap and fill it, and the player is mowing a lawn. Turnover without a new picture.",
  first="One day, no kernel change. One jar and an untouched copy; at step 6,000 clear half the tank; log family shares, body size and births in each half every 500 steps for 3,000 steps. Go if on 2 of 3 seeds the cleared half's first 1,000 steps are led by another family or by bodies under half the size. Watch it on the /jars/ page.",
  best="a jar that is a patchwork: bare water, a plot of darting single cells, a plot of small crosses, an old plot of branching colonies, each moving on a stage as the plough comes round, and the first settlers of a gap never the family that holds the old water.",
  phone=d2_phone, desk=d2_desk),
 dict(n=3, name="Starter", hand="on what carries over between batches",
  pitch="Life runs in batches: pour a pinch of an old jar into a fresh empty one, again and again, and build the line of jars that turns a wild culture into one that blooms where its founders could not.",
  council=[("Fable: Starter, top pick", "yes"), ("Antigravity: Brothworks, 4th", "mid"), ("Codex: none", "")],
  notold="The borderline one. Not Jar Works as a loop: there is no standing network, every transfer goes into an empty jar and the old jar retires. It reuses the round-1 pipe code and takes that plan's own fallback ('pipes are for empty jars') as the whole game.",
  place="Jar slots, each with a recipe fixed at founding (size rules, food layout, lean or rich); a draw rule per jar (when, which depth band, which body sizes, how many); the order of jars in a line; a shelf of banked cultures. Antigravity adds mixing two banked cultures in one empty vat.",
  evolves="Everything inside each jar, and so what a culture becomes over thirty batches.",
  output="Cultures: a handful of founders (four genes and a growth plan each, a few hundred bytes). Judged by how fast a culture fills a fresh jar, and whether it fills a jar its founders could not.",
  loop=["Pour a culture into an empty jar", "Watch it bloom", "When the bloom slows, drag the band and draw a pinch into the next jar", "Compare this bloom with the last five", "Change one thing in the line; bank the culture or send it to someone"],
  puzzle="Steps per second are the power, shared by every running jar. Draw too early and you breed fast single cells; too late and you spend power on a jar that has stopped changing. A smaller pinch selects harder and fails more often. A culture reaches a harsh jar only through jars a little less harsh.",
  away="A batch has a fixed number of steps, so its cost is known before it starts. Queued batches run on open, on a desktop tab, or on a hosted island. A batch is seed, recipe and pinch, so anyone can check it by its digest.",
  kernel="None. Founding, the round-1 tap and inlet, and per-jar recipes all exist. 100% game layer.",
  risk="Every batch blooms the same winner, so batch 30 looks like batch 1; or early draws grind the culture down to single cells. Untested: a jar founded once from eight evolved bodies (probe 4's jar was fed arrivals throughout).",
  first="One to two days. A script plus a /jars/ layout: 20 batches of 3,000 steps, a pinch of 8 bodies, three lines (drawn from the top band, the bottom band, at random) on two recipes. Look for bloom time falling across batches, the lines' lift genes moving apart, a different family or plan by batch 20, and how often a pinch fails. Then watch batch 1 next to batch 20.",
  best="batch 40 filling a lean jar in a third of the time batch 1 took, with bodies of a shape batch 1 never had, and a friend's phone blooming the same culture from a link.",
  phone=d3_phone, desk=d3_desk),
 dict(n=4, name="Treadle Mill", hand="on machines in the water",
  pitch="Put real machinery in the path of swimming bodies: paddles they push, lanes they block. The factory is mechanical; the creatures are its weather.",
  council=[("Codex: Treadle Mill, 4th; Sounding Line (freight around life), 2nd in list", "mid"), ("Antigravity: Biomill, would not build", "no"), ("Fable: none", "")],
  notold="Not Living Span: no socket is bridged by tissue. The machine is yours and is driven or blocked by contact with bodies that live their own lives.",
  place="Paddles that yield under pressure, ratchets and presses on a shaft; in the freight variant, docks, lanes and passing bays for shuttles that wait when cells block the way.",
  evolves="Everything; a hoped-for bet is that load near a machine favours a different kind of motion or form than open water.",
  output="Strokes and finished parts (game-layer goods), or cases delivered per shift.",
  loop=["Place a light paddle where swimmers pass", "Watch a push index the ratchet", "Connect a press; see if its load stalls the paddle", "Change the angle, or gang light paddles on one shaft", "Add a second press and reserve heavy contacts for it"],
  puzzle="Many weak pushes from small swimmers against one slow strong stroke from a big colony that then sits against the paddle. Short lanes against lanes with passing bays.",
  away="Advance one bounded work order on return; replay the first stall.",
  kernel="Freight variant: none (occupancy checks in the game layer). Paddle variant: one optional CPU key ('treadleLoad'), a capped integer resistance on cells touching a pad, settled in a fixed order. Antigravity warns that drag and contact rules may simply wedge bodies against a paddle.",
  risk="Creatures become animated traffic lights, or pads pin bodies and nothing turns. It gives the ecosystem no reason to diversify, so it can go static under a working machine.",
  first="One day: one yielding pad with two loads and an exposed ratchet; watch whether the light setting completes recurring strokes from bodies that then swim away.",
  best="little swimmers turning a row of light paddles in quick succession while a broad body pushes a heavier press through one slow stroke.",
  phone=d4_phone, desk=d4_desk),
 dict(n=5, name="Field Station", hand="on instruments and history",
  pitch="Build the station that catches what the world does: cameras, recorders and forks of the jar. The product is evidence: clips and kept futures others can replay and fork.",
  council=[("Codex: Field Station, 2nd pick", "yes"), ("Fable: Forking Paths, would not build as a game; keep as the save system", "mid"), ("Antigravity: none", "")],
  notold="No jar is linked, fed, shaped, harvested or bridged. The hand never touches life; it chooses where to look and which future continues.",
  place="Cameras with rolling buffers and a recorder with limited jobs (Codex); forks: a snapshot copied four times, each with one small nudge, and pick rules that choose for you (Fable).",
  evolves="Everything, untouched between picks.",
  output="Complete replay exhibits (a release and a later sighting of the same daughter; a pursuit that ends in a real transfer), and a tree of kept futures.",
  loop=["Pick an exhibit request, or fork the jar four ways", "Place cameras where the event might happen", "Watch clips queue while unfinished clips hold recorder space", "Replay a lost clip and move the camera; or keep one of four futures", "Publish a clip or a node; someone else forks from it"],
  puzzle="Wide shots see more, close shots read better, holding every lead fills the buffers. Forks: too short or too small a nudge and the four futures look the same; too long and you can afford few picks.",
  away="Arm a recording window or a fork batch before closing; it finishes on open, on desktop or on an island. A path is seed, recipe and a list of (step, nudge, pick): the best sharing story of the five.",
  kernel="None. Snapshot, restore and birth events exist; tracking and clips live in the save. 100% game layer.",
  risk="Camera placement becomes setup followed by passive viewing; the four futures always look the same. It exerts no selection itself, so it lives or dies on the world producing new things by itself, which is the thing not yet shown. The one record on picking by eye in this repo is negative.",
  first="One day: two cameras sharing one buffer and one release-and-resighting job; look for a missed shot that makes you want to move a camera. Or: fork at step 6,000 four ways, 2,000 steps each, and check whether the futures differ by more than a few percent.",
  best="one camera catching a daughter peeling away, another catching her descendants repeating a shape their ancestors never grew, and a friend's branch from your pick 23 that went somewhere else.",
  phone=d5_phone, desk=d5_desk),
]

MATRIX = [
 ("Lawfield", ("One mask key, CPU first", "mid"), ("High: seams", "good"), ("Yes: several laws, one tank", "good"), ("Refuge too safe", "mid"), ("Good: side cut, paint", "good"), ("2 top picks + 1 variant", "good")),
 ("Fallow", ("None first", "good"), ("High: gaps fill", "good"), ("Partly: resets the race", "mid"), ("Mowing one lawn", "mid"), ("Good: plots", "good"), ("2 second picks", "good")),
 ("Starter", ("None", "good"), ("Medium: blooms", "mid"), ("Sidesteps it: no jar is kept", "mid"), ("Batch 30 = batch 1", "mid"), ("Best: batches fit sessions", "good"), ("1 top pick + 1 variant", "mid")),
 ("Treadle Mill", ("None to small", "good"), ("Medium", "mid"), ("No", "bad"), ("Static under a working machine", "bad"), ("Fine", "mid"), ("1 low, 1 against", "bad")),
 ("Field Station", ("None", "good"), ("Only if the world makes events", "bad"), ("No: makes stasis visible", "bad"), ("Passive viewing", "bad"), ("Good: four panes", "good"), ("1 second pick, 1 as save system", "mid")),
]

def direction(d):
    loop = "".join(f'<span class="step"><b>{i+1}</b>{E(s)}</span>' for i, s in enumerate(d["loop"]))
    ch = chips(*[c for c in d["council"] if c[1]])
    return f'''
<section class="dir" id="d{d["n"]}">
  <header><span class="big">{d["n"]}</span><div><p class="eyebrow">Your hand sits {E(d["hand"])}</p><h2>{E(d["name"])}</h2></div></header>
  <p class="pitch">{E(d["pitch"])}</p>
  <div class="chips">{ch}</div>
  <p class="note"><b>Why it is new ground:</b> {E(d["notold"])}</p>
  <div class="devs">{d["phone"]()}{d["desk"]()}</div>
  <h3>The loop</h3>
  <div class="loop">{loop}<span class="step again"><b>↺</b>and round again</span></div>
  <dl>
    <dt>You place</dt><dd>{E(d["place"])}</dd>
    <dt>Evolves on its own</dt><dd>{E(d["evolves"])}</dd>
    <dt>The factory makes</dt><dd>{E(d["output"])}</dd>
    <dt>The puzzle</dt><dd>{E(d["puzzle"])}</dd>
    <dt>While you are away</dt><dd>{E(d["away"])}</dd>
    <dt>Engine cost</dt><dd>{E(d["kernel"])}</dd>
    <dt>How it goes static</dt><dd>{E(d["risk"])}</dd>
    <dt>First thing to watch</dt><dd>{E(d["first"])}</dd>
  </dl>
  <p class="best"><span>If this works completely, you will see</span> {E(d["best"])}</p>
</section>'''

def matrix():
    heads = ["", "Engine change", "Something to watch on day one", "Attacks 'one family wins'", "How it goes static", "Phone fit", "Council backing"]
    rows = "".join("<tr><th scope='row'>" + E(r[0]) + "</th>" + "".join(f'<td><span class="chip {c}">{E(s)}</span></td>' for s, c in r[1:]) + "</tr>" for r in MATRIX)
    return '<div class="scroll"><table><thead><tr>' + "".join(f"<th scope='col'>{E(h)}</th>" for h in heads) + f"</tr></thead><tbody>{rows}</tbody></table></div>"

def layers():
    o = ARROW
    rows = [("Field Station", "save, replay, share, forks", "acc"), ("Starter", "between jars: batches, cultures, the desktop plate", "life"),
            ("Lawfield", "the spine: zones of law in one tank", "acc"), ("Fallow", "a tool inside: clear a plot, sweep a plough", "life")]
    for i, (n, s, c) in enumerate(rows):
        y = 14 + i * 46
        o += R(20, y, 400, 38, "lay" + ("A" if c == "acc" else "B"), 8) + T(34, y + 17, n, "tx b", "start", 12) + T(34, y + 31, s, "mu", "start", 10)
    o += T(430, 120, "Treadle Mill", "mu b", "start", 10) + T(430, 134, "parked", "mu", "start", 9)
    return f'<svg viewBox="0 0 520 200" role="img" aria-label="How the directions stack into one game">{o}</svg>'

def phonearch():
    o = ARROW
    o += R(20, 20, 180, 150, "lay" + "B", 10) + T(110, 42, "Phone (the product)", "tx b", "middle", 12)
    for i, s in enumerate(["CPU worker, integer twin", "2D side view on a canvas", "one tank or quarter tanks", "steps per second = power"]):
        o += T(34, 66 + i * 22, "• " + s, "tx", "start", 10)
    o += R(300, 20, 200, 150, "lay" + "A", 10) + T(400, 42, "Desktop (the gain)", "tx b", "middle", 12)
    for i, s in enumerate(["WebGPU twin, same bits", "the 3D view, volumes", "cube128+, plates of jars", "runs the phone's queue"]):
        o += T(314, 66 + i * 22, "• " + s, "tx", "start", 10)
    o += L(200, 80, 298, 80, "acs", AR) + L(298, 120, 202, 120, "acs", AR)
    o += T(250, 72, "same save", "mu", "middle", 9) + T(250, 136, "results back", "mu", "middle", 9)
    o += T(250, 190, "seed + recipe + (step, action) log: a few hundred bytes, replays exactly", "mu", "middle", 10)
    return f'<svg viewBox="0 0 520 200" role="img" aria-label="Phone runs the CPU twin with a 2D view; desktop adds the WebGPU 3D view">{o}</svg>'
CSS = '''
:root{--f-card:#fffdf7;--f-sec:#efe9db;--f-ink:#22201b;--f-mu:#6d675a;--f-line:#b9b1a0;--f-acc:#c2571a;--f-life:#2f7d6b;--f-food:#b98a1e;--f-warn:#b3261e;--f-good:#2f7d4f;--f-mid:#7a5a00;--f-bg:#f6f2e9;--f-info:#3b8ea5}
@media (prefers-color-scheme:dark){:root{--f-card:#1c1f25;--f-sec:#262a32;--f-ink:#ece8df;--f-mu:#a09a8c;--f-line:#4b505b;--f-acc:#f08a4b;--f-life:#6fd0b6;--f-food:#e3b94e;--f-warn:#ff8a80;--f-good:#7fd6a0;--f-mid:#e6c667;--f-bg:#14161a;--f-info:#6cc3d8}}
:root{--panel:var(--card,var(--f-card));--panel2:var(--secondary,var(--f-sec));--ink:var(--foreground,var(--f-ink));--mu:var(--muted-foreground,var(--f-mu));--line:var(--border,var(--f-line));--acc:color-mix(in oklab,#e0691f 80%,var(--ink));--acc-ink:var(--background,var(--f-bg));--life:color-mix(in oklab,#1f9c80 80%,var(--ink));--food:color-mix(in oklab,#cf9a14 82%,var(--ink));--warn:var(--destructive,var(--f-warn));--good:var(--success,var(--f-good));--mid:var(--warning,var(--f-mid));--water:color-mix(in srgb,var(--info,var(--f-info)) 16%,transparent);--goodbg:color-mix(in srgb,var(--good) 16%,transparent);--midbg:color-mix(in srgb,var(--mid) 18%,transparent);--badbg:color-mix(in srgb,var(--warn) 14%,transparent)}
*{box-sizing:border-box}body{margin:0;color:var(--ink);font-size:16px;line-height:1.55}
main{max-width:1040px;margin:0 auto;padding:8px 0 24px}
h1{font:600 clamp(28px,5vw,44px)/1.1 ui-serif,Georgia,serif;margin:6px 0 12px;text-wrap:balance}
h2{font:600 26px/1.15 ui-serif,Georgia,serif;margin:0}h3{font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--mu);margin:22px 0 8px}
.sec{font:600 24px/1.2 ui-serif,Georgia,serif;margin:56px 0 10px}
p{margin:0 0 12px;max-width:70ch}.lede{font-size:18px}.eyebrow{font-size:12px;letter-spacing:.09em;text-transform:uppercase;color:var(--acc);margin:0 0 2px;font-weight:600}
.box{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius,14px);padding:16px}
.rec{border-left:5px solid var(--acc)}.rec ol{margin:8px 0 0;padding-left:20px}.rec li{margin:6px 0}
figure{margin:0}.hero{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:8px 20px;align-items:center}.hero svg{width:100%;height:auto;display:block;max-width:460px;margin:0 auto}.hero figcaption{grid-column:1/-1}.legend{margin:0;padding-left:22px}.legend li{margin:8px 0}.legend li::marker{color:var(--acc);font-weight:700}
nav{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0}nav a{color:var(--ink);text-decoration:none;border:1px solid var(--line);background:var(--panel);border-radius:999px;padding:6px 12px;font-size:14px}nav a b{color:var(--acc)}
.dir{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:20px;margin:22px 0}
.dir header{display:flex;gap:14px;align-items:center}.big{font:600 44px/1 ui-serif,Georgia,serif;color:var(--acc);min-width:34px}
.pitch{font-size:18px;margin-top:12px}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 4px}.chip{display:inline-block;font-size:12px;line-height:1.3;border-radius:8px;padding:4px 8px;background:var(--panel2);color:var(--ink)}
.chip.yes,.chip.good{background:var(--goodbg);color:var(--good)}.chip.mid{background:var(--midbg);color:var(--mid)}.chip.no,.chip.bad{background:var(--badbg);color:var(--warn)}
.devs{display:flex;flex-wrap:wrap;gap:16px;align-items:flex-end;margin:16px 0 4px}.dev{flex:0 1 220px;min-width:180px}.dev.wide{flex:1 1 380px;min-width:260px}.dev svg{width:100%;height:auto;display:block}
figcaption{font-size:12.5px;color:var(--mu);margin-top:4px;text-align:center}
.loop{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:6px}.step{background:var(--panel2);border-radius:10px;padding:8px 10px;font-size:14px;line-height:1.35}.step b{display:block;color:var(--acc);font-size:12px}.step.again{background:none;border:1px dashed var(--line);color:var(--mu)}
dl{display:grid;grid-template-columns:minmax(120px,170px) 1fr;gap:8px 16px;margin:18px 0 0}dt{font-weight:600;font-size:14px;color:var(--mu)}dd{margin:0;font-size:15px}
@media (max-width:560px){dl{grid-template-columns:1fr;gap:2px}dd{margin-bottom:10px}}
.best{margin:18px 0 0;padding:12px 14px;border-radius:10px;background:var(--panel2);max-width:none}.best span{display:block;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--acc);font-weight:600}
.scroll{overflow-x:auto;border:1px solid var(--line);border-radius:12px;background:var(--panel)}table{border-collapse:collapse;width:100%;min-width:690px;font-size:13px}th,td{padding:8px 7px;text-align:left;border-bottom:1px solid var(--line);vertical-align:top}thead th{font-size:12px;color:var(--mu);font-weight:600}tbody tr:last-child>*{border-bottom:0}tbody th{font:600 15px ui-serif,Georgia,serif;white-space:nowrap}
ul.plain{padding-left:20px;margin:8px 0}ul.plain li{margin:7px 0;max-width:72ch}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px}
small,.note{color:var(--mu);font-size:13.5px}
svg text{font-family:ui-sans-serif,system-ui,sans-serif}
.tx{fill:var(--ink)}.mu{fill:var(--mu)}.b{font-weight:600}.wn{fill:var(--warn)}
.ln{stroke:var(--line);fill:none;stroke-width:1.5}.jar{stroke:var(--mu);fill:var(--panel);stroke-width:1.5}.wa{fill:var(--water);stroke:none}
.frame{fill:var(--panel2);stroke:var(--line);stroke-width:1.5}.screen{fill:var(--panel);stroke:var(--line);stroke-width:1}.notch{fill:var(--line)}
.bd{fill:var(--life)}.bud{fill:none;stroke:var(--life);stroke-width:1.5;stroke-dasharray:2 2}.ghost{fill:none;stroke:var(--warn);stroke-width:1.2;stroke-dasharray:2 2}.bond{stroke:var(--life);stroke-width:1.5;fill:none;opacity:.75}.dead{stroke:var(--warn);stroke-width:1.5;stroke-dasharray:4 3}
.fd{fill:var(--food)}.ac{fill:var(--acc)}.acs{stroke:var(--acc);stroke-width:2;fill:none}.wrn{stroke:var(--warn);stroke-width:2;fill:none;stroke-dasharray:4 3}.ahf{fill:var(--acc)}.ahw{fill:var(--warn)}
.pipe{fill:var(--panel2);stroke:var(--acc);stroke-width:1.5}.pipe2{stroke:var(--mu);stroke-width:1.5;fill:none;stroke-dasharray:3 3}
.solid{fill:var(--mu)}.sieve{stroke:var(--mu);stroke-width:3;stroke-dasharray:3 5}.plane{fill:var(--acc);opacity:.22}.rail{fill:var(--panel2);stroke:var(--line)}
.net{fill:var(--acc);opacity:.2;stroke:var(--acc);stroke-dasharray:3 3}.sock{fill:var(--panel);stroke:var(--acc);stroke-width:2}.floor{fill:var(--food);opacity:.35}
.card{fill:var(--panel2);stroke:none}.btn{fill:var(--panel);stroke:var(--line)}.btnp{fill:var(--acc);stroke:none}.btntp{fill:var(--acc-ink);font-weight:600}.slot{fill:var(--line);opacity:.5}
.bar{fill:var(--life)}.bar2{fill:var(--food)}.trail{stroke:var(--food);stroke-width:1.5;fill:none;stroke-dasharray:2 4}
.num{fill:var(--acc)}.numt{fill:var(--acc-ink);font-weight:700}
'''
CSS += '''
.zsafe{fill:var(--life);opacity:.16}.zeng{fill:var(--food);opacity:.2}.zhunt{fill:var(--warn);opacity:.14}.zclear{fill:var(--food);opacity:.12;stroke:var(--food);stroke-dasharray:3 3}.zplot{fill:var(--life);opacity:.07}
.bm{fill:var(--warn)}.cam{fill:var(--panel2);stroke:var(--acc);stroke-width:1.5}.plough{stroke:var(--acc);stroke-width:4;fill:none}.paddle{stroke:var(--acc);stroke-width:5;stroke-linecap:round;fill:none}
.lane{fill:var(--panel2);stroke:var(--line);stroke-dasharray:3 2}.pick{fill:none;stroke:var(--acc);stroke-width:2.5}.chipbox{fill:var(--panel2);stroke:var(--line)}
.layA{fill:color-mix(in srgb,var(--acc) 14%,transparent);stroke:var(--acc)}.layB{fill:color-mix(in srgb,var(--life) 14%,transparent);stroke:var(--life)}
.wide2 svg{width:100%;height:auto;display:block;max-width:620px;margin:0 auto}
'''

def page():
    navs = "".join(f'<a href="#d{d["n"]}"><b>{d["n"]}</b> {E(d["name"])}</a>' for d in DIRS)
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Builder Game Directions, Round 2</title><style>{CSS}</style></head><body><main>
<p class="eyebrow">Council of three, round 2: Fable 5.2, Codex Sol 6.2 High, Antigravity Neon · 26 December 2026</p>
<h1>Five more ways to build a factory out of water that is alive</h1>
<p class="lede">A phone-first builder game on Soft Roam 3D, growing onto the desktop. This round had to find new ground: every direction differs from the five of 10 December (Jar Works, Snow Line, Waterworks, Tithe, Living Span) in where your hand sits. Each model read the round-1 probe results first and worked alone. Their fifteen proposals fall into five groups.</p>

<div class="box rec"><p class="eyebrow">Recommendation</p>
<p><b>Make Lawfield the spine, with Fallow as a tool inside it.</b> The strongest signal of the round: all three models came up with rules that differ by place on their own (Codex's Refuge Yard, Antigravity's Lawfield, Fable's Preserve), and two made it their top pick. It acts on the one lever the probes found that changes who wins (the rules of who may eat whom), not on food, which did not. Fallow was the other two models' second pick and goes at the other measured failure: 99% of the matter is locked in cells.</p>
<ol><li><b>First, ten minutes:</b> open <code>/jars/?jars=three</code> on your own phone. All three models flagged that nothing has run on a real phone and that you have not watched round 1's page.</li>
<li><b>Day one, no kernel change:</b> the Fallow half-clear watch. Clear half a tank at step 6,000 and see whether a different family or smaller bodies lead the regrowth.</li>
<li><b>Days two and three:</b> the Lawfield mask on the CPU twin and the split-tank watch: do different body forms hold on the two sides of a seam?</li></ol>
<p class="note">Compared with Jar Works + Snow Line, all three models say switch the spine and keep the code: the /jars/ page, its live worker, tap, inlet and outlet carry over. Nothing here has been built or run; all of it is exploratory, on seen seeds.</p></div>

<h2 class="sec">Where the hand sits</h2>
<p>Round 1 put the hand between jars, on the food, on the water, on what leaves, and on sockets. Round 2 found five other places. None of them designs a creature; growth plans and genes stay inherited.</p>
<figure class="box hero">{hero()}<ol class="legend">
<li><b>On the law, by place.</b> Zones where one body may or may not take from another.</li>
<li><b>On empty space.</b> Where and when part of the jar is cleared.</li>
<li><b>On what carries over.</b> A pinch of bodies into a fresh, empty jar.</li>
<li><b>On machines in the water.</b> Paddles and lanes that bodies push or block.</li>
<li><b>On instruments and history.</b> Cameras, and which future of the jar continues.</li></ol>
<figcaption>Each number is one direction below.</figcaption></figure>
<nav aria-label="Directions">{navs}</nav>

{"".join(direction(d) for d in DIRS)}

<h2 class="sec">Side by side</h2>
<p>The ratings are my reading of the three answers, not measurements.</p>
{matrix()}

<h2 class="sec">How they combine</h2>
<div class="cols">
<figure class="box wide2">{layers()}<figcaption>One game in layers. Fable pairs Starter and Fallow; Antigravity pairs Lawfield and Fallow (its burn line); Codex would start with Lawfield alone.</figcaption></figure>
<div class="box"><h3 style="margin-top:0">What the council agreed on</h3><ul class="plain">
<li><b>Switch from Jar Works and keep its code.</b> Round 1's results show pipes do nothing between living jars and every jar grows the same winner. Three of the five directions reuse the /jars/ page, its live worker, the tap and the outlet.</li>
<li><b>The phone is the CPU twin with a flat side view.</b> The /jars/ page already draws without WebGPU. The WebGPU 3D view is what the desktop adds.</li>
<li><b>One small shared piece:</b> a save that is seed, recipe and a list of (step, action). Every direction needs it; Field Station's forks and sharing are best used as this save system.</li>
<li><b>Treadle Mill is the weakest.</b> It gives the life no reason to diversify; Antigravity would not build its version.</li></ul></div>
</div>

<h2 class="sec">Phone first, desktop as the gain</h2>
<figure class="box wide2">{phonearch()}<figcaption>Checked in the repo: /jars/ draws on 2D canvases from a CPU worker; three tanks ran at about 23 steps a second, headless at phone size, on a Mac. The CPU reference does about 69 steps a second for one tank on an M1 Max. Not checked: any real phone, heat, battery.</figcaption></figure>

<h2 class="sec">Also proposed, folded in or left out</h2>
<ul class="plain">
<li><b>Chamberlock</b> (Antigravity): doors in one tank that let whole populations invade an empty room. A cousin of Lawfield with walls; its first watch (half a tank fed, a door cycling) is cheap if Lawfield's seams turn out too porous.</li>
<li><b>Cuttings</b> (Fable): a blade that cuts bonds so both pieces regrow. A gentler Fallow tool; a good one-day toy, maybe no more.</li>
<li><b>Sounding Line</b> (Codex): freight shuttles that wait for living traffic. Folded into Treadle Mill.</li>
<li><b>Left out on purpose:</b> crossing two cultures' growth plans (the Spore side of the line) and a rule book that unlocks over time (its best case is a dial we wrote).</li></ul>

<h2 class="sec">Corrections the council made to the brief</h2>
<ul class="plain">
<li>The numbers for "engulf decides the winner" (cross wins with about 1,500 tiny bodies, kinds gives about 500 bodies of about 5) are in no committed file. Only the script <code>experiments/softroam/winners.ts</code> is. Fable and Antigravity both flagged this. Lawfield's two-law version leans on those numbers; its hunter-refuge version leans on the recorded hunter panel.</li>
<li>The hunter keys and <code>corpseOut</code> are CPU only; the GPU twin refuses them. The panel recorded repeated swings on 0 of 6 seeds.</li>
<li>/jars/ already takes live actions without restarting. What is missing is the log and the save.</li>
<li>"Outlet depth moves the lift gene" joins two results: probe 3 counted where cells sit, and the lift-by-depth reading is from probe 2.</li>
<li>Whole-body steering is the optional <code>steer</code> key; by default each cell chases its own scent.</li>
<li>Probe 4's empty jar was fed arrivals throughout. A jar founded once from a handful of evolved bodies is untested, and Starter depends on it.</li></ul>

<h2 class="sec">Decisions for you</h2>
<ul class="plain">
<li>Is Lawfield the spine, or Starter (batches, the closest to a real production line, no kernel change)?</li>
<li>May the Fallow half-clear watch and the Lawfield split-tank watch run (CPU, local, seen seeds)?</li>
<li>Is a per-voxel law mask in the CPU reference acceptable as a first kernel change (optional key, pins untouched)?</li></ul>
<p class="note">Sources: <code>docs/builder-game-brainstorm-2026-12-26/</code> holds the brief, the three full answers and the script that draws this page.</p>
</main></body></html>'''

if len(sys.argv) > 2:
    keep = [int(c) for c in sys.argv[2]]
    DIRS[:] = [d for d in DIRS if d["n"] in keep]
open(sys.argv[1], "w").write(page())
print("ok", len(page()))
