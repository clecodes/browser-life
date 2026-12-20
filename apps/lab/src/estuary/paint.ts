import { fronds, plucks, birthSites, type BirthMap } from "./fronds";
import { cuticle } from "./cuticle";
import { landscape, waterlight } from "../shallows/habitat";
import { W, H, clip } from "../tidepool/water";
import type { Estuary } from "./pool";

type C = CanvasRenderingContext2D;
type Cell = Estuary["nodes"][number];
type Point = { x: number; y: number };
type Joint = Point & { node: Cell; angle: number };
const { PI, sin, cos, atan2, min, max, abs, hypot } = Math;
const tau = 2 * PI;

// Inherited kind -2 .. +2. Shadow, membrane, reflected light, vein.
const nacre = [
  ["#472079", "#bf81ff", "#ffe3ff", "#ffafde"],
  ["#005c7f", "#29e0ec", "#d8ffff", "#99ffcb"],
  ["#09535a", "#93ec76", "#eaffde", "#ffda6b"],
  ["#9e4010", "#ffac24", "#fffac9", "#ffeb75"],
  ["#961946", "#ff5b69", "#ffe9dc", "#ffbc76"],
];

function oval(
  c: C,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string | CanvasGradient,
  angle = 0,
) {
  c.beginPath();
  c.ellipse(x, y, w, h, angle, 0, tau);
  c.fillStyle = color;
  c.fill();
}

function stroke(c: C, color: string | CanvasGradient, width: number) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

// One curved sleeve for each spring. The handle lies along the local tissue
// tangent but cannot loop back towards the joint at a sharply folded hinge.
function sleeve(c: C, a: Joint, b: Joint, continuous: boolean) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  function handle(p: Joint) {
    const x = cos(p.angle),
      y = sin(p.angle);
    const d = (x * dx + y * dy) * 0.32;
    return { x: x * d, y: y * d };
  }
  const u = handle(a),
    v = handle(b);
  const p = nacre[a.node.kind + 2],
    q = nacre[b.node.kind + 2];
  const film = c.createLinearGradient(a.x, a.y, b.x, b.y);
  film.addColorStop(0, p[1] + "be");
  film.addColorStop(1, q[1] + "be");
  c.beginPath();
  c.moveTo(a.x, a.y);
  c.bezierCurveTo(a.x + u.x, a.y + u.y, b.x - v.x, b.y - v.y, b.x, b.y);
  if (continuous) {
    // A membrane follows the measured bond. Stock thickens it, strain thins it.
    const separation = hypot(b.node.x - a.node.x, b.node.y - a.node.y);
    const width = clip(
      ((110 + (a.node.stock + b.node.stock) * 6) * 145) / max(85, separation),
      80,
      168,
    );
    stroke(c, "#0a365abd", width + 10);
    stroke(c, "#cdf8ffae", width + 3);
    stroke(c, film, width);
    stroke(c, film, width * 0.75);
  }
  stroke(c, "#0928428c", 84);
  stroke(c, film, 77);
  stroke(c, "#0732545e", 51);
  stroke(c, "#fffee29a", 9);
}

// A pair of pleated vanes. Steep fans, broad lobes and split tips follow
// signed local chemistry, regardless of which cells share a founder.
function vane(c: C, kind: number, phase: number, pulse: number) {
  const [, color, ice, fire] = nacre[kind + 2];
  const reach = 87 + kind ** 2 * 16 + 16 * pulse + 9 * sin(phase);
  const sweep = kind * 32 + 17 * cos(phase);
  const gradient = c.createLinearGradient(0, 15, sweep, reach);
  gradient.addColorStop(0, color + "ee");
  gradient.addColorStop(0.58, color + "78");
  gradient.addColorStop(0.87, ice + "89");
  gradient.addColorStop(1, fire + "ed");
  const n = 5 - kind;
  const notch = 8 + kind * 11 + 12 * kind ** 2;
  c.beginPath();
  c.moveTo(-48, 9);
  const tips: Point[] = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n - 0.5;
    const x = sweep + f * (116 - kind * 11);
    const y = reach * (1 - f * f * (kind > 0 ? 2.2 : 1.13) - f * kind * 0.21);
    if (!i) c.quadraticCurveTo(-66, 65, x, y);
    else {
      const prev = tips[i - 1];
      c.quadraticCurveTo(
        (x + prev.x) / 2 - notch * kind * 0.19,
        (y + prev.y) / 2 - notch,
        x,
        y,
      );
    }
    tips.push({ x, y });
  }
  c.quadraticCurveTo(68, 55, 47, 9);
  c.fillStyle = gradient;
  c.fill();
  stroke(c, ice + "ba", 3);
  c.beginPath();
  for (const { x, y } of tips) {
    c.moveTo(0, 6);
    c.quadraticCurveTo(x * 0.7 - sweep * 0.33, y * 0.73, x, y);
  }
  stroke(c, ice + "72", 2.6);
  for (const { x, y } of tips) {
    oval(c, x, y, 3, 3, ice);
    if (abs(kind) === 2 && y > 75)
      oval(c, x * 0.86 - 0.11 * sweep, y * 0.88, 2.4, 5, fire, -atan2(x, y));
  }
}

function tissue(
  c: C,
  a: Joint,
  time: number,
  overlay: boolean,
  fine: boolean,
  connected: boolean,
) {
  const m = a.node;
  const [shadow, color, ice, fire] = nacre[m.kind + 2];
  const pulse = m.pulse / 16,
    phase = time * 2.8 + m.id;
  const fuel = clip(m.fuel / 600, 0, 1);
  c.save();
  c.translate(a.x, a.y);
  c.rotate(a.angle);
  c.scale(1, 0.83 + 0.25 * fuel + 0.21 * pulse);
  if (m.links.length < 2) {
    // Terminal filaments trail the exposed end, deflected by transverse speed.
    const drift = clip(m.vy * cos(a.angle) + m.vx * sin(a.angle), -32, 32);
    const fringe = m.kind < 0 ? 2 : 1;
    for (let j = -fringe; j <= fringe; j++) {
      const x = 187 - abs(j) * 42 - m.kind * 19;
      const y = 36 * j + 19 * sin(phase + j) + drift;
      c.beginPath();
      c.moveTo(10, j * 9);
      c.bezierCurveTo(86, j * 12, x * 0.67, y + 38 * sin(phase), x, y);
      c.bezierCurveTo(x * 0.67, y + 38 * sin(phase) - j * 12, 86, j * 7, 10, 0);
      c.fillStyle = color + "82";
      c.fill();
      stroke(c, ice + "ae", j ? 2.4 : 4);
      oval(c, x, y, 6, 4, fire);
    }
  }
  for (const side of [-1, 1]) {
    c.save();
    c.scale(1, side);
    if (connected && m.links.length === 2)
      c.scale(0.86, 0.68 + m.stock * 0.075);
    else if (fine && m.links.length === 2) c.scale(0.6, 0.5);
    if (m.links.length === 3) c.scale(0.7, 0.42);
    vane(c, m.kind, phase + side * 0.26, pulse);
    c.restore();
  }
  if (m.links.length === 3) {
    oval(c, 0, 0, 83, 81, "#d59b41aa");
    stroke(c, "#ffe8a1", 7);
  }
  const skin = c.createRadialGradient(-18, -11, 4, 0, 0, 64);
  skin.addColorStop(0, ice);
  skin.addColorStop(0.38, color);
  skin.addColorStop(0.78, shadow + "ee");
  skin.addColorStop(1, color + "c0");
  const waist =
    (connected && m.links.length >= 2 ? 63 : 54) + m.stock * 2 - 4 * m.kind;
  c.beginPath();
  c.moveTo(connected ? -88 : -75, 0);
  c.bezierCurveTo(
    -41,
    -waist,
    47,
    -waist - 12,
    connected && m.links.length >= 2 ? 88 : 74,
    0,
  );
  c.bezierCurveTo(53, waist, -27, waist + 18, connected ? -88 : -75, 0);
  c.fillStyle = skin;
  c.fill();
  stroke(c, ice + "d7", 3.5);
  oval(c, 2, 4, 40, 29, shadow + "c0");
  const core = fine ? 5 + fuel * 26 : 14 + fuel * 15;
  oval(c, 5, 1, core, 11 + fuel * 10, fire);
  oval(c, 1, -2, core * 0.56, core * 0.27, ice, -0.23);
  oval(c, -19, -30, 20, 4, "#ffffffbc", -0.29);
  if (!overlay)
    for (let i = 0; i < m.stock; i++) {
      const z = (i - (m.stock - 1) / 2) * 0.54;
      oval(c, 43 * sin(z), 37 * cos(z), 8, 8, "#fffadc");
    }
  if (pulse > 0) {
    c.globalAlpha = pulse;
    oval(c, 0, 0, 39, 26, "#ffffed");
    const r = 110 - 53 * pulse;
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    stroke(c, ice, 5);
  }
  c.restore();
}

/** Draw in CSS pixels. Focus and pick use live node IDs, never family IDs.
 * Pass pointer clientX/Y minus the canvas bounding rectangle's left/top.
 * Zoom follows that node. Overlay exposes the springs beneath the tissue. */
export function paint(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d", { alpha: false })!;
  let w = 0,
    h = 0,
    dpr = 0,
    land: HTMLCanvasElement;
  let hits: (Point & { id: number })[] = [],
    radius = 0;

  function pick(x: number, y: number) {
    let best = max(radius, 18),
      id: number | undefined;
    for (const p of hits) {
      const distance = hypot(p.x - x, p.y - y);
      if (distance < best) {
        best = distance;
        id = p.id;
      }
    }
    return id;
  }

  function draw(
    g: Estuary,
    focus?: number,
    zoom = false,
    overlay = false,
    sites?: BirthMap,
  ) {
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = min(globalThis.devicePixelRatio || 1, 2, 2600 / width);
    if (w !== width || h !== height || dpr !== ratio) {
      w = width;
      h = height;
      dpr = ratio;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      land = landscape(w, h, dpr);
    }

    const subject = g.nodes.find((n) => n.id === focus);
    const lens = zoom && subject !== undefined;
    const scale = lens ? 3.5 : 1;
    // The overview shows the entire tank. In the lens, restore equal units
    // on both axes so a phone can resolve even horizontal springs.
    const sy = ((w < h ? 0.68 : 0.76) * h) / H;
    const sx = lens ? sy : (0.92 * w) / W;
    const tankWidth = lens ? max(w / scale, (W * sx) / 0.92) : w;
    const floor = lens && w < h ? 0.84 : 0.88;
    const unit = Math.sqrt(sx * sy);
    const project = (p: Point) => ({
      x: ((tankWidth - W * sx) / 2 + p.x * sx) / unit,
      y: (h * floor - p.y * sy) / unit,
    });
    const joints = new Map<Cell, Joint>();
    for (const node of g.nodes) {
      const p = project(node);
      const [first, second] = node.links;
      const from = first
        ? project(first)
        : { x: p.x + node.vx, y: p.y - node.vy };
      const to = second ? project(second) : p;
      const angle = atan2(to.y - from.y, to.x - from.x);
      joints.set(node, { ...p, node, angle });
    }
    const target = subject && joints.get(subject);
    const ox = target
      ? clip(
          w * (w < h ? 0.5 : 0.6) - target.x * unit * scale,
          w - tankWidth * scale,
          0,
        )
      : 0;
    const oy = target
      ? clip(
          h * (w < h ? 0.4 : 0.45) - target.y * unit * scale,
          h * (1 - scale),
          0,
        )
      : 0;
    const time = g.t / 12,
      sun = g.outage() ? 0 : clip(g.sky().sun / 840, 0, 1);
    c.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
    c.drawImage(land, 0, 0, tankWidth, h);
    waterlight(c, tankWidth, h, time, sun);
    c.fillStyle = "rgba(3,12,53," + (0.12 + 0.51 * (1 - sun)) + ")";
    c.fillRect(0, 0, tankWidth, h);
    c.scale(unit, unit);
    c.lineCap = "round";
    for (const reef of g.reefs) {
      const { x, y } = project(reef);
      const r = 44 + min(36, reef.age * 0.1);
      oval(c, x, y, r, 0.74 * r, "#143044bc");
      for (let i = 0; i < 7; i++) {
        const a = (i * tau) / 7;
        oval(
          c,
          x + cos(a) * r * 0.52,
          y + sin(a) * r * 0.39,
          r * 0.46,
          r * 0.19,
          reef.kind > 0 ? "#d2805c" : "#4db7aa",
          a,
        );
        stroke(c, "#ffd7ab95", 3);
      }
    }
    fronds(c, g, project, sun, overlay);
    for (const grain of g.dust) {
      if (g.bed?.bound.has(grain)) continue;
      const { x, y } = project(grain);
      const r = grain.energy ? 11 : 6;
      const tone = grain.kind > 0 ? "#ffc94d" : "#63fff4";
      if (grain.energy) oval(c, x, y, 25, 25, tone + "25");
      oval(c, x, y, r, r, tone);
      if (grain.energy) oval(c, x - 2, y - 2, 5, 5, "#ffffdb");
    }

    hits = [];
    radius = 105 * unit * scale;
    const bonds: [Joint, Joint][] = [];
    for (const a of joints.values()) {
      hits.push({
        x: a.x * unit * scale + ox,
        y: a.y * unit * scale + oy,
        id: a.node.id,
      });
      for (const other of a.node.links) {
        const b = joints.get(other);
        if (b && other.id > a.node.id) bonds.push([a, b]);
      }
    }
    if (g.round >= 55 && !overlay) cuticle(c, g, joints, time);
    else {
      for (const [a, b] of bonds) {
        sleeve(c, a, b, g.round >= 50);
        if (g.round >= 44 && a.node.pulse + b.node.pulse >= 20) {
          c.beginPath();
          c.moveTo(a.x, a.y);
          c.lineTo(b.x, b.y);
          stroke(c, "#fffbaa", 23);
        }
      }
      for (const a of joints.values()) {
        const x = a.x * unit * scale + ox,
          y = a.y * unit * scale + oy;
        const pad = 260 * unit * scale;
        if (x >= -pad && x <= w + pad && y >= -pad && y <= h + pad) {
          if (g.round === 53 && a.node.links.length === 3 && a.node.stock >= 3)
            oval(c, a.x, a.y, 105, 105, "#ffc65788");
          tissue(c, a, time, overlay, g.round >= 49, g.round >= 50);
        }
      }
    }
    if (g.round >= 56)
      for (const j of joints.values()) {
        const drive = j.node.drive;
        if (g.round === 58 && j.node.links.length === 1 && drive) {
          const i = (j.node.x >> 9) + 13 * (3 + 6 * (j.node.y >> 9));
          const aperture = g.field.light[i] + 8 < j.node.trace / 32 ? 21 : 6;
          oval(c, j.x, j.y, aperture, aperture, "#173451");
          stroke(c, "#bcfdff", 4);
        }
        if (!drive || j.node.links.length !== 1) continue;
        c.save();
        c.translate(j.x, j.y);
        c.rotate(j.angle);
        c.beginPath();
        c.moveTo(41 * drive, -27);
        c.lineTo(65 * drive, 0);
        c.lineTo(41 * drive, 27);
        stroke(c, "#002139dc", 13);
        stroke(c, drive > 0 ? "#fff283" : "#fe98d3", 7);
        c.restore();
      }
    for (const [m, [x, y]] of g.jets) {
      const j = joints.get(m);
      if (!j) continue;
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(j.x + y * side * 4, j.y + x * side * 4);
        c.quadraticCurveTo(
          j.x - x * 11 + y * side * 9,
          j.y + y * 11 + x * side * 9,
          j.x - x * 23 + y * side * 4,
          j.y + y * 23 + x * side * 4,
        );
        stroke(
          c,
          g.round >= 57
            ? m.drive === 1
              ? "#ffe392dc"
              : "#ffadf9dc"
            : "#a5fbffad",
          7,
        );
      }
    }
    if (g.round >= 49)
      for (const [a, b] of bonds) {
        const k = g.conductance(a.node, b.node);
        const x = (a.x + b.x) / 2,
          y = (a.y + b.y) / 2,
          d = atan2(b.y - a.y, b.x - a.x);
        const since = g.seam(a.node, b.node);
        if (since) {
          if (g.flow.has(g.pair(a.node, b.node))) {
            oval(c, x, y, 53, 37, "#ffca51db", d);
            stroke(c, "#fffec5", 6);
          }
          const radius = 30 + Math.max(0, 38 - (g.t - since) * 2);
          oval(c, x, y, radius, radius * 0.84, "#372037cc", d);
          stroke(c, "#ffa99a", 6);
        }
        oval(c, x, y, 25, 14, "#082333eb", d);
        oval(
          c,
          x,
          y,
          k ? 21 : 4,
          k ? 4 + 3 * k : 12,
          k ? "#ffd176" : "#7ba3b2",
          d,
        );
      }
    plucks(c, g, project);
    for (const { from, to, tick } of g.scraps) {
      const a = joints.get(from),
        b = joints.get(to);
      if (!a || !b) continue;
      const f = (g.t - tick + 1) / 12;
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      stroke(c, "#ff9755b0", 14);
      oval(c, a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, 26, 26, "#ffe69d");
      stroke(c, "#a13e42", 6);
    }
    for (const { from, to, tick } of g.sparks) {
      const a = joints.get(from),
        b = joints.get(to);
      if (!a || !b) continue;
      const f = (g.t - tick + 1) / 12,
        x = a.x + (b.x - a.x) * f,
        y = a.y + (b.y - a.y) * f;
      oval(c, x, y, 42, 42, "#87faff66");
      oval(c, x, y, 20, 20, "#fff");
      stroke(c, "#087cae", 4);
    }
    for (const { from, to, tick } of g.packets) {
      const a = joints.get(from),
        b = joints.get(to);
      if (!a || !b || !from.links.includes(to)) continue;
      const f = (g.t - tick + 1) / 9;
      const x = a.x + (b.x - a.x) * f,
        y = a.y + (b.y - a.y) * f;
      oval(c, x, y, 35, 35, "#ffdd664c");
      oval(c, x, y, 14, 14, "#fff99c");
      stroke(c, "#ac610b", 3);
    }
    if (overlay) {
      c.beginPath();
      for (const [a, b] of bonds) {
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
      }
      stroke(c, "#081a36", 22);
      stroke(c, "#eeffff", 7);
      for (const { x, y, node } of joints.values()) {
        oval(c, x, y, 33, 33, "#09233e");
        const r = 10 + node.pulse;
        oval(c, x, y, r, r, node.pulse ? "#fffba2" : nacre[node.kind + 2][1]);
        for (let i = 0; i < node.stock; i++) {
          const px = x + (i - (node.stock - 1) / 2) * 22;
          oval(c, px, y + 42, 12, 12, "#072038");
          oval(c, px, y + 42, 8, 8, "#fffadc");
        }
      }
    }
    if (sites && !lens) birthSites(c, project, sites, g.t, unit);
    if (target) {
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.arc(
          target.x,
          target.y,
          78,
          (i * PI) / 2 + 0.39,
          ((i + 1) * PI) / 2 - 0.39,
        );
        stroke(c, "#05203b9c", 13);
        stroke(c, "#fffde8", 5);
      }
    }
  }
  return { draw, pick };
}
