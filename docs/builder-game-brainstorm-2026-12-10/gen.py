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

# ---------- hero: where the hand sits ----------
def hero():
    o = ARROW
    o += R(150, 40, 220, 250, "jar", 14) + R(152, 62, 216, 226, "wa", 12)
    o += L(150, 62, 370, 62, "ln")
    # 2 food from above
    o += R(170, 20, 180, 12, "pipe", 6) + L(215, 32, 215, 58, "acs", AR) + L(305, 32, 305, 58, "acs", AR)
    o += snow(215, 72, 6) + snow(305, 72, 4)
    # 3 baffle and jet
    o += R(170, 150, 90, 7, "solid", 2) + L(275, 160, 335, 160, "acs", AR) + L(275, 172, 335, 172, "acs", AR)
    # bodies
    o += body(200, 120, 5) + body(300, 110, 4) + body(215, 200, 6) + body(320, 235, 3) + body(180, 255, 2)
    # 4 net
    o += R(152, 205, 216, 26, "net", 0)
    # 5 sockets
    o += R(252, 262, 14, 14, "sock", 3) + R(330, 262, 14, 14, "sock", 3)
    o += "".join(C(272 + i * 11, 269, 4, "bd") for i in range(5)) + L(266, 269, 330, 269, "bond")
    # 1 pipe out to a second jar
    o += R(440, 110, 80, 130, "jar", 10) + R(441.5, 140, 77, 98.5, "wa", 8) + body(470, 180, 3) + body(495, 215, 2)
    o += P("M370 185 H405 V160 H440", "acs", AR)
    def tag(n, x, y):
        return C(x, y, 11, "num") + T(x, y + 4, str(n), "numt", "middle", 12)
    o += tag(1, 405, 142) + tag(2, 260, 14) + tag(3, 135, 154) + tag(4, 135, 218) + tag(5, 298, 250)
    return f'<svg viewBox="110 0 430 300" role="img" aria-label="A jar in cross-section with five places a player can build">{o}</svg>'

# ---------- per-direction drawings ----------
def d1_phone():
    o = jar(34, 70, 60, 84, "A nursery") + jar(126, 70, 60, 84, "B size pays") + jar(34, 186, 60, 84, "D thin", 0.7, 1, True, True) + jar(126, 186, 60, 84, "C hunters", 0.75, 2, False, True)
    o += L(94, 100, 124, 100, "acs", AR) + L(156, 154, 156, 182, "acs", AR) + L(126, 236, 97, 236, "wrn", ARW)
    o += P("M34 246 H24 V112 H31", "pipe2", AR) + T(21, 180, "matter back", "mu", "middle", 8).replace("<text", '<text transform="rotate(-90 21 180)"')
    o += R(24, 290, 172, 34, "card", 8) + T(32, 304, "Pipe C to D stalled: bodies sit", "tx", "start", 9) + T(32, 316, "above the tap band (12 to 18)", "tx", "start", 9)
    o += BTN(24, 332, 82, "Move tap", True) + BTN(114, 332, 82, "Open jar C")
    return phone("Pipe board", o, "Four jars joined by pipes; one pipe has stalled")

def d1_desk():
    o = ""
    for i in range(12):
        x = 26 + (i % 6) * 44; y = 44 + (i // 6) * 78
        o += jar(x, y, 32, 52, "ABCDEFGHIJKL"[i], 0.7, 1)
        if i % 6 < 5: o += L(x + 32, y + 26, x + 43, y + 26, "acs", AR)
    o += L(262, 96, 262, 120, "acs", AR)
    o += R(292, 28, 124, 100, "card", 6) + T(300, 44, "Family tree across jars", "mu b", "start", 9)
    o += P("M304 116 V96 H330 V70 M330 96 H360 V60 M360 80 H392 V54 M304 96 V56", "acs")
    o += R(292, 136, 124, 108, "card", 6) + T(300, 152, "Matter per pipe", "mu b", "start", 9)
    for i, h in enumerate([40, 62, 28, 70, 18, 52]): o += R(304 + i * 18, 236 - h, 11, h, "bar", 2)
    o += R(26, 196, 254, 48, "card", 6) + T(34, 212, "Blueprint: a three-jar loop that feeds itself", "tx", "start", 9.5) + T(34, 228, "holds pipes and depths, never genomes", "mu", "start", 9)
    return desk(o, "Twelve jars with a cross-jar family tree and flow chart", "Desktop: the same save with more jars, a cross-jar family tree, blueprints")

def d2_phone():
    o = R(30, 50, 160, 220, "jar", 10) + R(31.5, 76, 157, 192.5, "wa", 8)
    o += R(40, 58, 140, 10, "pipe", 5) + T(110, 54, "trunk from the reservoir", "mu", "middle", 8)
    o += L(70, 68, 70, 108, "acs", AR) + L(150, 68, 150, 176, "acs", AR)
    o += C(70, 112, 5, "ac") + C(150, 180, 5, "ac") + snow(70, 122, 5, 22) + snow(150, 190, 5, 22)
    o += body(64, 150, 5) + body(92, 134, 3) + body(140, 226, 6) + body(166, 212, 3)
    o += T(36, 92, "upper", "mu", "start", 8.5) + T(36, 206, "lower", "mu", "start", 8.5)
    o += R(31.5, 258, 157, 10, "floor", 0) + P("M186 262 H198 V63 H182", "pipe2", AR)
    o += R(24, 282, 172, 22, "card", 8) + T(32, 297, "Lower district missed 2 windows", "tx", "start", 9)
    o += BTN(24, 312, 52, "Higher") + BTN(84, 312, 52, "Lower", True) + BTN(144, 312, 52, "Split")
    o += R(24, 342, 172, 14, "card", 4) + "".join(R(28 + i * 21, 345, 17, 8, "ac" if i in (0, 3, 5) else "slot", 2) for i in range(8))
    return phone("Snow line", o, "A side slice of the column with a food trunk and two outlets at different depths")

def d2_desk():
    o = R(26, 28, 250, 150, "jar", 8) + R(27.5, 46, 247, 130.5, "wa", 6) + R(34, 34, 234, 8, "pipe", 4)
    for i, (x, d) in enumerate([(60, 70), (110, 120), (165, 90), (220, 140), (250, 70)]):
        o += L(x, 42, x, d, "acs", AR) + snow(x, d + 8, 3, 18)
    o += body(70, 110, 5) + body(120, 150, 6) + body(170, 125, 4) + body(225, 162, 5) + body(245, 105, 3)
    o += P("M60 100 Q120 170 170 120 T250 95", "trail") + T(150, 192, "herd track over the last 16,000 steps", "mu", "middle", 9)
    o += R(292, 28, 124, 150, "card", 6) + T(300, 44, "Phase scope", "mu b", "start", 9)
    o += P("M300 90 q10 -30 20 0 t20 0 t20 0 t20 0 t20 0", "acs") + P("M300 130 q10 -18 20 0 t20 0 t20 0 t20 0 t20 0", "wrn")
    o += T(300, 166, "snow fall vs feeding", "mu", "start", 9)
    o += R(26, 204, 390, 40, "card", 6) + T(34, 218, "Timeline", "mu b", "start", 9)
    o += "".join(R(34 + i * 23.5, 226, 20, 10, "ac" if i % 3 == 0 or i in (5, 10) else "slot", 2) for i in range(16))
    return desk(o, "A larger tank with many outlets, a herd track, a phase scope and a pulse timeline", "Desktop: more districts, a pulse timeline, herd tracks, sensors that gate an outlet")

def d3_phone():
    o = R(56, 46, 96, 262, "jar", 10) + R(57.5, 62, 93, 244.5, "wa", 8)
    o += R(57.5, 168, 93, 12, "plane", 0) + T(48, 177, "slice", "mu", "end", 8.5)
    o += R(66, 126, 50, 6, "solid", 2) + T(48, 132, "shelf", "mu", "end", 8.5)
    o += L(70, 100, 130, 100, "acs", AR) + L(70, 110, 130, 110, "acs", AR) + T(48, 108, "jet", "mu", "end", 8.5)
    o += L(62, 220, 146, 220, "sieve") + T(48, 224, "sieve", "mu", "end", 8.5)
    o += R(120, 276, 28, 12, "sock", 3) + T(48, 286, "weir", "mu", "end", 8.5)
    o += body(88, 146, 6) + body(122, 204, 5) + body(84, 250, 2) + body(110, 262, 2) + snow(100, 68, 4, 50) + C(134, 240, 3, "bd")
    o += R(170, 60, 12, 240, "rail", 6) + R(166, 164, 20, 20, "btnp", 10) + T(176, 52, "depth", "mu", "middle", 8.5)
    for i, s in enumerate(["Jet", "Sieve", "Nozzle", "Weir"]): o += BTN(22 + i * 45, 322, 41, s, i == 1)
    return phone("Waterworks", o, "A tall column with a depth rail, a shelf, a current jet, a sieve and a weir")

def d3_desk():
    o = R(26, 28, 150, 216, "card", 6) + T(34, 44, "3D view", "mu b", "start", 9)
    o += P("M60 70 L130 56 L156 80 L156 210 L86 226 L60 200 Z M60 70 L86 96 L156 80 M86 96 V226", "ln")
    o += body(100, 130, 6) + body(120, 180, 4) + P("M70 150 q30 -20 60 0", "acs", AR)
    o += R(186, 28, 110, 216, "card", 6) + T(194, 44, "Side cut", "mu b", "start", 9) + R(200, 54, 82, 180, "wa", 4)
    o += R(206, 110, 44, 5, "solid", 2) + L(204, 170, 278, 170, "sieve") + P("M210 80 q25 14 50 0 M210 140 q25 14 50 0 M210 200 q25 14 50 0", "acs", AR)
    o += R(306, 28, 110, 216, "card", 6) + T(314, 44, "Blueprint stamps", "mu b", "start", 9)
    for i, s in enumerate(["Sheltered alcove", "Size separator", "Return updraft"]):
        o += R(314, 56 + i * 60, 94, 50, "btn", 6) + T(361, 100 + i * 60, s, "tx", "middle", 9) + R(340, 66 + i * 60, 40, 5, "solid", 2) + L(336, 82 + i * 60, 384, 82 + i * 60, "acs", AR)
    return desk(o, "Split 3D and side-cut views with a library of blueprint stamps", "Desktop: split views, flow lines, stamp and rotate whole assemblies, more columns")

def d4_phone():
    o = R(30, 50, 160, 170, "jar", 10) + R(31.5, 68, 157, 150.5, "wa", 8)
    o += R(31.5, 104, 157, 34, "net", 0) + T(110, 100, "net: depth band 12 to 18", "mu", "middle", 8.5)
    o += body(60, 122, 3) + body(150, 84, 3) + body(70, 176, 6) + body(120, 196, 5) + body(158, 170, 4) + body(96, 160, 3)
    o += P("M190 121 H202 V240", "acs", AR)
    o += R(24, 244, 172, 20, "card", 6) + T(32, 258, "Press", "mu b", "start", 9) + "".join(R(70 + i * 20, 249, 14, 10, "ac", 2) for i in range(4)) + T(188, 258, "queue 3", "mu", "end", 8.5)
    o += R(24, 270, 172, 20, "card", 6) + T(32, 284, "Silo", "mu b", "start", 9) + R(70, 276, 118, 8, "slot", 4) + R(70, 276, 52, 8, "ac", 4)
    o += R(24, 296, 172, 22, "card", 8) + T(32, 311, "Catch thinning: they moved deeper", "tx", "start", 9)
    o += BTN(24, 328, 52, "Cast", True) + BTN(84, 328, 52, "Rest") + BTN(144, 328, 52, "Refeed")
    return phone("Tithe", o, "A jar with a net across one depth band, a press, a silo and three buttons")

def d4_desk():
    o = ""
    for i in range(3): o += jar(30 + i * 64, 50, 48, 90, ["Tank", "Tank", "Cube 128"][i], 0.75, 2) + R(31.5 + i * 64, 84 + i * 12, 45, 12, "net", 0) + L(54 + i * 64, 140, 54 + i * 64, 160, "acs", AR)
    o += R(30, 164, 176, 22, "card", 6) + T(38, 179, "Shared silo", "mu b", "start", 9) + R(100, 171, 98, 8, "slot", 4) + R(100, 171, 60, 8, "ac", 4)
    o += R(30, 194, 176, 50, "card", 6) + T(38, 209, "Ledger: matter is conserved exactly,", "tx", "start", 9) + T(38, 222, "so a bigger jar is paid for with", "tx", "start", 9) + T(38, 235, "matter you took. Nothing is minted.", "tx", "start", 9)
    o += R(218, 28, 198, 216, "card", 6) + T(226, 44, "Catch by family, per haul", "mu b", "start", 9)
    for i in range(9):
        a = 70 - i * 7; b = 10 + i * 6
        o += R(230 + i * 20, 228 - a, 14, a, "bar", 2) + R(230 + i * 20, 228 - a - b, 14, b, "bar2", 2)
    o += T(226, 62, "the netted family thins, another fills in", "mu", "start", 9)
    return desk(o, "Three jars with nets feeding a shared silo, a ledger and a catch chart", "Desktop: several nets and jars on one ledger, catch by family over time")

def d5_phone():
    o = R(30, 50, 160, 210, "jar", 10) + R(31.5, 68, 157, 190.5, "wa", 8)
    o += R(44, 132, 22, 22, "sock", 4) + T(55, 126, "in", "mu", "middle", 9) + R(154, 132, 22, 22, "sock", 4) + T(165, 126, "out", "mu", "middle", 9)
    xs = [74, 88, 102, 116, 130, 144]
    o += L(66, 143, 154, 143, "bond") + "".join(C(x, 143 + (2 if i % 2 else -2), 5.5, "bd") for i, x in enumerate(xs))
    o += L(102, 143, 102, 170, "bond") + C(102, 172, 5, "bd") + L(102, 172, 114, 188, "bond") + C(116, 190, 4.5, "bud") + T(126, 194, "new bud", "mu", "start", 8.5)
    o += "".join(C(x + 6, 136, 1.6, "fd") for x in xs[:-1]) + P("M70 112 H148", "acs", AR) + T(110, 106, "matter carried along links", "mu", "middle", 8.5)
    o += body(70, 220, 3) + body(164, 84, 2) + P("M165 154 V236 H55 V156", "pipe2", AR) + T(110, 248, "collected, back to the reservoir", "mu", "middle", 8.5)
    o += R(24, 272, 172, 34, "card", 8) + T(32, 286, "Link 4 went dark: a cell wore out.", "tx", "start", 9) + T(32, 298, "Hold the draw and let it regrow.", "tx", "start", 9)
    o += BTN(24, 318, 82, "Move out") + BTN(114, 318, 82, "Hold", True)
    return phone("Living span", o, "Two sockets in the water with a chain of bonded cells carrying matter between them")

def d5_desk():
    o = R(26, 28, 250, 216, "card", 6) + T(34, 44, "Parallel spans with link flow", "mu b", "start", 9)
    for i in range(3):
        y = 76 + i * 56
        o += R(40, y - 9, 18, 18, "sock", 3) + R(244, y - 9, 18, 18, "sock", 3) + L(58, y, 244, y, "bond" if i != 1 else "dead")
        o += "".join(C(70 + j * 17, y + (2 if j % 2 else -2), 5, "bd" if not (i == 1 and j in (5, 6)) else "ghost") for j in range(11))
        o += T(150, y + 24, ["carrying 14 per 1,000 steps", "broken at link 6, regrowing", "carrying 9 per 1,000 steps"][i], "wn" if i == 1 else "mu", "middle", 9)
    o += R(286, 28, 130, 216, "card", 6) + T(294, 44, "Checkpoint compare", "mu b", "start", 9)
    o += R(296, 56, 52, 80, "wa", 4) + R(356, 56, 52, 80, "wa", 4) + L(304, 96, 340, 96, "bond") + P("M362 110 Q382 70 402 96", "bond")
    o += T(322, 150, "step 8,000", "mu", "middle", 8.5) + T(382, 150, "step 20,000", "mu", "middle", 8.5) + T(294, 176, "Did later spans grow a", "tx", "start", 9) + T(294, 189, "shape that carries more?", "tx", "start", 9)
    return desk(o, "Three parallel living spans, one broken and regrowing, beside a checkpoint comparison", "Desktop: many spans, a per-link flow overlay, compare shapes across checkpoints")

# ---------- content ----------
def chips(*xs): return "".join(f'<span class="chip {c}">{E(s)}</span>' for s, c in xs)

DIRS = [
 dict(n=1, name="Jar Works", hand="between jars",
  pitch="A network of small jars, each a different habitat. You lay the pipes and taps between them. Each jar's ecology is a machine that drifts.",
  council=[("Fable: Strata, top pick", "yes"), ("Antigravity: Conduit, top pick", "yes"), ("Codex: Detritus Freight (food only), 4th", "mid")],
  place="Jars with different food settings, taps on a depth band, pipes with a flow limit, matter return lines.",
  evolves="Everything inside every jar. Depth is an inherited gene, so a tap at one height picks lineages by a heritable trait with no trait menu.",
  output="Living bodies delivered to a deliberately hard end jar, and surviving there.",
  loop=["Spot a depth band where something new lives", "Place a tap on it", "Pipe it to another jar", "Watch arrivals fail, settle or take over", "Move the tap, add a source, balance the matter"],
  puzzle="A topology problem on a conserved matter budget: over-tap a jar and you kill the supplier; the machines drift, so a working pipe stalls when the bodies move out of its band.",
  kernel="No change to the per-step rules. Taps and inlets are edits between steps (remove cells in a box, found cells in another jar) plus an export ledger so the residual stays exactly zero. CPU first; mostly game layer.",
  best="a family thriving in a thin jar that none of your upstream jars could grow alone, with a family tree that crosses all four jars.",
  risk="The one-family problem moves up a level: the first exporter fills every jar with clones. Or transfers are too gentle and each jar settles alone. Transfers can also feel like teleporting rather than life moving.",
  first="Two or three linked small jars on the CPU twin, different food settings, one tap, one inlet, ledger check (2 to 3 days). Look for: do depth bands differ in plan or genes; do arrivals ever found a family beside a resident; does the residual hold at zero.",
  away="Pipes are standing orders, so a hosted island can keep the network running and report which pipe delivered what.",
  phone=d1_phone, desk=d1_desk),
 dict(n=2, name="Snow Line", hand="on the food",
  pitch="You never touch a creature. You build the supply: pipes, outlets and a timetable for the snow, and the herds follow the food.",
  council=[("Codex: Snowworks, top pick", "yes"), ("Antigravity: Drift Feeder, 3rd", "mid"), ("Fable: Drovers (scent roads), 2nd; also Tide Table", "mid")],
  place="A trunk from the reservoir, outlets at chosen depths, splitters, a pulse timetable, floor dredges that send settled food back up. Later: scent lures that pull herds without feeding them.",
  evolves="Body shape, buoyancy and food chase, in answer to where and when food arrives.",
  output="Food actually eaten in each district per delivery window. Snow that falls past everyone is a miss.",
  loop=["Watch a plume fall and see who fed", "Connect a hungry district, pick a depth", "Give its branch a share of the next patch", "See the losing branch when the trunk runs short", "Move, widen or re-time; keep two districts fed"],
  puzzle="The same matter comes round again, so a thriving upper outlet starves the lower one. Snow takes about 500 steps to reach the floor, so timing and phase matter.",
  kernel="One small optional rule in the snow stage (routed outlets or a pulse mask), mutually exclusive with feeding grounds; optionally a lure table added to the scent source. Both are a few lines on the CPU twin and a modest WGSL edit.",
  best="a plume split, swimmers intercept the lower branch, and a ribbon of bodies stream from one falling plume to the next as you re-time it.",
  risk="One layout wins and becomes a permanent setting; a strictly periodic timetable gives a picture that repeats. If bodies cannot swim far enough to follow food, migration collapses into local boom and bust.",
  first="Move one snow column slowly round a circle at three speeds, with whole-body steering on, and record body tracks (1 day). If bodies visibly follow, this is the core mechanic. If they starve in place, stop or retune.",
  away="A timetable is an honest standing order: it keeps running and the report is who tracked it and who did not.",
  phone=d2_phone, desk=d2_desk),
 dict(n=3, name="Waterworks", hand="on the water",
  pitch="Build inside one tall column: shelves, current jets, size sieves and weirs. The water gets a shape, and life has to live in it.",
  council=[("Antigravity: Strata Works, 2nd pick", "yes"), ("Codex: not proposed", "no"), ("Fable: not proposed (avoided walls on purpose)", "no")],
  place="Solid shelves, directional jets, sieves that pass singles and stop bodies, nozzles, harvest weirs, all snapped to a slice you slide with your thumb.",
  evolves="Buoyancy, body geometry, sheltering and swimming, to ride an updraft, hide in an eddy or slip a grate.",
  output="Bodies of a wanted grade arriving at a weir without draining the breeding stock.",
  loop=["Slide the depth plane to see where life gathers", "Stamp a part on the slice", "Watch snow bend and bodies tumble", "Find the escape: a lineage floats above the weir", "Re-plumb: bypass, updraft, second sieve"],
  puzzle="Retention against extraction against escape. Too much current washes life out; too little lets single cells own the food.",
  kernel="The heaviest of the five. There is no solid, current or light in the kernel today. It needs a per-voxel table read in the mechanics substep (push, block) and in the food fields (drift), plus nozzles and weirs, on both twins.",
  best="snow curling round a shelf, big colonies gathered in the calm behind it, singles washing through a grate, and one lineage learning to ride the return updraft.",
  risk="Bodies wedge into a corner pile (which also hits the slow pair scan), or currents overpower swimming and creatures become drifting confetti.",
  first="CPU only: one jet band, one shelf, two nozzles in a tall 64 x 64 x 128 column, drawn as wireframes (2 to 3 days). Look for bodies that surf, shelter and swim against it without jamming.",
  away="The plumbing is static, so the column just keeps running; a shutter can close weirs if the population crashes.",
  phone=d3_phone, desk=d3_desk),
 dict(n=4, name="Tithe", hand="on what leaves",
  pitch="A jar is a garden you take a share of. The matter you take pays for bigger jars. The net you cast is a pressure the jar evolves around.",
  council=[("Fable: Tithe, 3rd", "mid"), ("Codex: Runway Harvest, 3rd", "mid"), ("Antigravity: Reaper's Mill, 4th", "mid")],
  place="Nets or gates on a depth band, a press with a fixed rate, a silo with a cap, refeeds.",
  evolves="Where bodies live and what they look like, in answer to where you net.",
  output="Matter. It is conserved exactly, so a Cube 128 costs four tanks of it and nothing is minted.",
  loop=["Cast a net on a band", "The press queues the catch", "Watch the jar's health; over-take and it collapses", "Rest or refeed", "The catch thins: they moved. Move the net or buy a jar"],
  puzzle="Maximum sustainable yield on a stock that changes shape. Nets, press, silo and refeed share one matter budget.",
  kernel="No per-step rule for the simple version: a harvest edit and a refeed between steps with the same export ledger as Jar Works. A crossing gate that skims passing bodies needs a small optional rule and per-cell arming state.",
  best="after many hauls, a jar whose bodies hug the floor under your net, armoured bodies now common, and you have to move the net.",
  risk="A net that takes big bodies pushes the world to single cells, the known failure. The jar settles just outside the net and the loop becomes move, wait, repeat. Netting life may also feel cold for a garden.",
  first="A depth-band harvest edit on one tank, with and without the net, six seeds (1 to 2 days). Look for the lift gene shifting away from the band, and whether bodies shrink.",
  away="A net with a standing limit and a health floor runs unattended; you return to a ledger.",
  phone=d4_phone, desk=d4_desk),
 dict(n=5, name="Living Span", hand="on sockets life must bridge",
  pitch="Place an inlet and an outlet across a gap. The conveyor is whatever bonded tissue grows across and carries matter along its own links.",
  council=[("Codex: Living Span, 2nd pick, 'the strongest bigger bet'", "yes"), ("Antigravity: Bio-Span, 'do not build'", "no"), ("Fable: not proposed", "no")],
  place="Paired sockets, their spacing and draw rate; later anchors and shelters.",
  evolves="The tissue itself: which plans bridge, carry and regrow.",
  output="Matter that really travelled down mother-to-daughter links from inlet to outlet.",
  loop=["Put an inlet beside a growing edge", "Place the outlet one cell away", "Open it; see which links carry store", "Back off when the outlet cell is too poor to grow", "Add a second span beside a working one"],
  puzzle="A living bottleneck: more suction starves the bridge; a brace holds shape without moving food.",
  kernel="Uncertain and possibly large. Sockets wrap the existing flow stage, but flow today is slow diffusion (1/64, at most 1/8) against upkeep and wear on every cell, and nothing lets a body hold on to a fixed point. Long spans may need new transport and anchoring rules.",
  best="a growing edge find a socket, turn one trembling bridge into two working paths, and grow one back after it tears.",
  risk="Flow rounds small differences to zero and nothing useful arrives. If it does work, the win state is a frozen coral pipe, which is the 'pretty static' verdict.",
  first="A planted two or three cell fixture between one socket pair on the CPU twin with a link overlay (2 to 3 days). Look for ordinary division restoring a broken path. Stop if it only works by forcing cells to stay attached.",
  away="A bounded unattended window that stops at the first long break and reopens on it.",
  phone=d5_phone, desk=d5_desk),
]

MATRIX = [
 # name, kernel, day-one watch, attacks one-family, static risk, phone fit, backing
 ("Jar Works", ("None per step", "good"), ("Medium", "mid"), ("Yes, by migration", "good"), ("Jars turn into clones", "mid"), ("Best: 2D board, small jars", "good"), ("2 top picks + 1 variant", "good")),
 ("Snow Line", ("Small", "good"), ("High", "good"), ("Partly", "mid"), ("One layout wins", "mid"), ("Good: side slice", "good"), ("1 top pick + 3 variants", "good")),
 ("Waterworks", ("Heavy", "bad"), ("Highest, if it works", "good"), ("Unknown", "mid"), ("Corner piles, confetti", "bad"), ("Good: depth rail", "good"), ("1 second pick", "mid")),
 ("Tithe", ("None to small", "good"), ("Medium", "mid"), ("Moves the pressure", "mid"), ("Treadmill; shrinks bodies", "bad"), ("Good", "good"), ("3 variants, no top pick", "mid")),
 ("Living Span", ("Uncertain, maybe large", "bad"), ("Low until a fixture works", "bad"), ("No", "bad"), ("A frozen pipe", "bad"), ("Fine", "mid"), ("Split: 1 for, 1 against", "bad")),
]

def direction(d):
    loop = "".join(f'<span class="step"><b>{i+1}</b>{E(s)}</span>' for i, s in enumerate(d["loop"]))
    return f'''
<section class="dir" id="d{d["n"]}">
  <header><span class="big">{d["n"]}</span><div><p class="eyebrow">Your hand sits {E(d["hand"])}</p><h2>{E(d["name"])}</h2></div></header>
  <p class="pitch">{E(d["pitch"])}</p>
  <div class="chips">{chips(*d["council"])}</div>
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

def page():
    navs = "".join(f'<a href="#d{d["n"]}"><b>{d["n"]}</b> {E(d["name"])}</a>' for d in DIRS)
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Builder Game Directions</title><style>{CSS}</style></head><body><main>
<p class="eyebrow">Council of three: Fable 5.2, Codex Sol 6.2 High, Antigravity Neon High · 10 December 2026</p>
<h1>Five ways to build a factory out of water that is alive</h1>
<p class="lede">A phone-first builder game on Soft Roam 3D, growing onto the desktop. The three models each proposed five directions without seeing each other's work. Their fifteen proposals fall into five groups that differ in one thing: where your hand sits.</p>

<div class="box rec"><p class="eyebrow">Recommendation</p>
<p><b>Build Jar Works, with Snow Line as what you do inside a jar.</b> Two of three members made the jar network their top pick, independently, and for the same reason: migration between different habitats is the only proposal that attacks "one family wins the run" with a mechanism. It needs no change to the per-step rules, the phone board is flat and thumb-friendly, and the desktop grows the same save by adding jars.</p>
<ol><li><b>First, one day:</b> the moving-snow watch from Snow Line. All three members flagged that nobody has measured whether bodies visibly travel, and four of the five directions depend on it.</li>
<li><b>Then, two to three days:</b> three linked small jars on the CPU twin with one tap and a matter ledger. You watch whether arrivals ever found a family beside a resident.</li></ol>
<p class="note">Both steps are exploratory, on seen seeds, with something to watch at the end of each. Nothing here has been built or run yet.</p></div>

<h2 class="sec">Where the hand sits</h2>
<p>In a factory game you build the machines. Here nothing designs a creature, so each direction puts the builder somewhere else. A sixth position, wiring sensors to actuators as a control circuit, was proposed twice and rejected by both proposers: a good controller makes the jar steadier, which is the "pretty static" verdict. It survives as a desktop layer on the others.</p>
<figure class="box hero">{hero()}<ol class="legend">
<li><b>Between jars.</b> Pipes and taps that move life and matter from one jar to another.</li>
<li><b>On the food.</b> Where and when the snow falls.</li>
<li><b>On the water.</b> Walls, currents and sieves.</li>
<li><b>On what leaves.</b> Nets, and a ledger of the matter taken.</li>
<li><b>On sockets that life must bridge.</b> The tissue is the conveyor.</li></ol>
<figcaption>Nothing here designs a creature. Growth plans and genes stay inherited.</figcaption></figure>
<nav aria-label="Directions">{navs}</nav>

{"".join(direction(d) for d in DIRS)}

<h2 class="sec">Side by side</h2>
<p>The ratings are my reading of the three answers, not measurements.</p>
{matrix()}

<h2 class="sec">How they combine</h2>
<div class="cols">
<div class="box"><h3 style="margin-top:0">One game, in layers</h3><ul class="plain">
<li><b>Spine:</b> Jar Works. The network is the base you keep growing.</li>
<li><b>Inside a jar:</b> Snow Line. Routing food is the cheapest way to make one jar differ from the next.</li>
<li><b>Currency:</b> Tithe's ledger. Matter you take is what a bigger jar costs.</li>
<li><b>Later, on desktop:</b> sensors that gate a pipe or an outlet; Waterworks as what you build inside one large jar.</li>
<li><b>Side bet:</b> one Living Span fixture test, only if the idea of tissue as conveyor is worth three days to you.</li></ul></div>
<div class="box"><h3 style="margin-top:0">Phone to desktop</h3><ul class="plain">
<li>A running jar cannot be resized: a saved state is refused by a world of different dimensions. So the save grows by <b>adding jars</b>, and a desktop can dock a tank or Cube 128 into the same network.</li>
<li>The honest phone rung is the tank or smaller. Small jars (64 x 64 x 32) are allowed by the rules but their ecology has never been run.</li>
<li>Cube 256 and Cube 512 have the same cell cap, so the ladder is not a steady climb.</li>
<li>Blueprints hold pipes, depths and timetables. They never hold genomes.</li></ul></div>
</div>

<h2 class="sec">What the council corrected</h2>
<p>All three read the code on main. These points change the plan.</p>
<ul class="plain">
<li><b>There is no way to act on a running 3D world today.</b> Every control on the page restarts from step 0. Every direction needs a logged player-action path: seed, config and an action log replay the run. Codex and Fable both sketched the same design, kept out of the snapshot so existing pinned digests do not move.</li>
<li><b>The renderer needs WebGPU.</b> The simulation can fall back to a CPU worker, but a phone without WebGPU cannot draw the 3D view at all today. There is also no pinch zoom yet.</li>
<li><b>Phone speed is unmeasured.</b> Every number in the repo is from one M1 Max (about 118 steps a second on the page). A step issues 125 compute dispatches, and the renderer uses a volumetric raymarch with bloom. WebGPU support in Safari on iOS 26 and Chrome on Android was checked on the web; frame rate, heat and battery were not checked by anyone.</li>
<li><b>Away time is contested.</b> Antigravity assumed a few thousand steps of catch-up in seconds. Fable pointed out a 12,000-step year takes about 100 seconds on the M1 Max, so a night away has to be a hosted island or a short bounded window, not replay on the phone. The repo's numbers support Fable.</li>
<li><b>Bodies do not move as one piece by default.</b> Each cell chases its own scent slope unless whole-body steering is switched on, and bodies are flat sheets tilting in 3D. Whether a body travels far enough to see is still unmeasured.</li>
<li><b>Hunting by sight is already on main</b> in both twins. My brief had that wrong.</li>
<li><b>Same results across phone GPUs are untested.</b> The bit-for-bit match is pinned on one machine.</li></ul>

<h2 class="sec">Decisions for you</h2>
<ul class="plain">
<li>Is the jar network the spine, or do you want the single living column (Snow Line or Waterworks) to be the whole game?</li>
<li>Should the one-day moving-snow watch run first? It decides between several directions cheaply.</li>
<li>Is harvesting life as a currency in the spirit of the garden, or too cold?</li>
<li>Is away time worth a hosted island from the start, or should version one simply pause?</li></ul>
<p class="note">Full answers from each member, the brief they were given and the script that draws this page are in docs/builder-game-brainstorm-2026-12-10/. The note beside this page, docs/builder-game-brainstorm-2026-12-10.md, adds three points found after the page was drawn.</p>
</main></body></html>'''

if len(sys.argv) > 2:
    keep = [int(c) for c in sys.argv[2]]
    DIRS[:] = [d for d in DIRS if d["n"] in keep]
open(sys.argv[1], "w").write(page())
print("ok", len(page()))
