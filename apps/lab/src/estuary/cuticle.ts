import type { Estuary, Node } from "./pool";

type C = CanvasRenderingContext2D;
type Joint = { node: Node; x: number; y: number; angle: number };
const { PI, atan2, cos, sin, hypot, min, max, sqrt } = Math;
const tau = PI * 2;

// Deep pigment, transmitted light, reflected light and fuel, from -2 to +2.
const pigment = [
  ["#5325a9", "#ca82ff", "#ffe4ff", "#ffadcb"],
  ["#1054b0", "#2fe5fb", "#d8ffff", "#9fffdd"],
  ["#047266", "#8fe979", "#ecffcb", "#ffe76d"],
  ["#ce5121", "#ffb628", "#fff4c6", "#ffe986"],
  ["#a81659", "#ff6366", "#ffe6dc", "#ffbe64"],
];

function stroke(c: C, ink: string, width: number) {
  c.strokeStyle = ink;
  c.lineWidth = width;
  c.stroke();
}

const fullness = (n: Node) => sqrt(min(1, n.fuel / 600));
const radius = (n: Node) =>
  31 + 36 * fullness(n) + n.stock * 2 + n.pulse * 0.5 - n.kind * 3;

// The side facing into the flow tucks its fringe in. Flow and velocity use
// tank coordinates, with positive y up. Projected angles have positive y down.
function trailing(n: Node, angle: number) {
  const x = n.vx + n.wx,
    y = n.vy + n.wy;
  return (y * sin(angle) - x * cos(angle)) / hypot(x, y, 6);
}

// Each sector is the piece of membrane between two consecutive neighbours
// in projection. At a tip the same bond enters and leaves on opposite sides.
type Sector = {
  from: Joint;
  to: Joint;
  angle: number;
  gap: number;
  x: number;
  y: number;
  drawn: boolean;
};

function sectors(p: Joint, joints: Map<Node, Joint>): Sector[] {
  const ports = p.node.links.map((n) => {
    const q = joints.get(n)!;
    return { q, angle: atan2(q.y - p.y, q.x - p.x) };
  });
  ports.sort((a, b) => a.angle - b.angle);
  return ports.map(({ q, angle }, i) => {
    const next = ports[(i + 1) % ports.length];
    return {
      from: q,
      to: next.q,
      angle,
      gap: next.angle - angle + (i + 1 === ports.length ? tau : 0),
      x: 0,
      y: 0,
      drawn: false,
    };
  });
}

// Trace both banks of every spring once. This also traces the inner rims of
// closed loops in reverse, leaving the water in their centres transparent.
function outline(c: C, part: Joint[], fan: Map<Joint, Sector[]>) {
  c.beginPath();
  if (part.length === 1) {
    const { x, y, angle, node } = part[0];
    const r = radius(node);
    c.ellipse(x, y, 1.46 * r, r, angle, 0, tau);
    return;
  }
  const exit = (p: Joint, s: Sector) =>
    fan.get(s.to)!.find((e) => e.from === p)!;
  for (const p of part) {
    for (const s of fan.get(p)!) {
      const t = exit(p, s);
      const q = s.to;
      // Neck at the spring midpoint. Taper both sides of a tight fold
      // before the two inner banks cross, even in the compressed overview.
      const d = hypot(p.x - q.x, p.y - q.y);
      const width = min(
        (radius(p.node) + radius(q.node)) / 2,
        0.48 * d * Math.tan(min(s.gap, t.gap, PI * 0.99) / 2),
      );
      t.x = (p.x + q.x) / 2 - sin(t.angle) * width;
      t.y = (p.y + q.y) / 2 + cos(t.angle) * width;
    }
  }
  for (const start of part) {
    for (const first of fan.get(start)!) {
      if (first.drawn) continue;
      let p = start;
      let s = first;
      c.moveTo(s.x, s.y);
      do {
        s.drawn = true;
        const t = exit(p, s);
        const r = radius(p.node);
        const a = s.angle;
        const b = a + s.gap;
        const u = hypot(p.x - s.from.x, p.y - s.from.y) / 2;
        const v = hypot(p.x - s.to.x, p.y - s.to.y) / 2;
        if (s.from === s.to) {
          const drift = trailing(p.node, a + PI);
          const x = p.x - cos(a) * r * 1.57;
          const y = p.y - sin(a) * r * 1.57;
          const h = u + r * 0.44;
          const lip = r * (0.81 - drift * 0.64);
          const swell = r * (0.35 - drift * 0.69);
          c.bezierCurveTo(
            s.x - h * cos(a) - swell * sin(a),
            s.y - h * sin(a) + swell * cos(a),
            x - lip * sin(a),
            y + lip * cos(a),
            x,
            y,
          );
          c.bezierCurveTo(
            x + lip * sin(a),
            y - lip * cos(a),
            t.x - h * cos(a) + swell * sin(a),
            t.y - h * sin(a) - swell * cos(a),
            t.x,
            t.y,
          );
        } else {
          const bend = -cos(s.gap / 2);
          const reach = (d: number) =>
            bend < 0
              ? max(0, d + (r * bend) / max(0.01, sin(s.gap / 2))) * 0.8
              : d * (0.8 + 0.55 * bend) + r * bend;
          const h = reach(u),
            k = reach(v);
          c.bezierCurveTo(
            s.x - h * cos(a),
            s.y - h * sin(a),
            t.x - k * cos(b),
            t.y - k * sin(b),
            t.x,
            t.y,
          );
        }
        p = s.to;
        s = t;
      } while (s !== first);
      c.closePath();
    }
  }
}

// A pleat opens into available water. The local x axis points out of the
// exposed sector. The trailing edge bows with transverse drift.
function fin(c: C, p: Joint, angle: number, spread: number, time: number) {
  const n = p.node;
  const tip = n.links.length < 2;
  const k = n.kind;
  const [deep, hue, ice, gold] = pigment[k + 2];
  const fuel = fullness(n),
    pulse = n.pulse / 16;
  const phase = time * 2.3 + (n.x - n.y * 0.6) * 0.004;
  const drift = n.vx * sin(angle) + n.vy * cos(angle);
  const tail = trailing(n, angle);
  const sweep = max(-52, min(52, 5 * drift)) + 25 * sin(phase) + k * 19;
  const length =
    (tip ? 142 + tail * 84 : 176 + tail * 34) + 9 * k * k + 34 * pulse;
  const span = (tip ? 107 + tail * 25 : 105) - 8 * k;
  const folds = 6 - k;
  c.save();
  c.translate(p.x, p.y);
  c.rotate(angle);
  c.scale(
    (0.51 + 0.6 * fuel + n.stock * 0.035) * spread,
    (0.62 + 0.41 * fuel + 0.12 * cos(phase)) * spread,
  );
  c.globalAlpha = 0.73 + 0.27 * fuel;
  const silk = c.createLinearGradient(0, 0, length, sweep);
  silk.addColorStop(0, deep + "ea");
  silk.addColorStop(0.42, hue + "cd");
  silk.addColorStop(0.67, hue + "5f");
  silk.addColorStop(0.8, ice + "ad");
  silk.addColorStop(0.87, hue + "c0");
  silk.addColorStop(0.94, ice + "e0");
  silk.addColorStop(1, gold + "dc");
  const rays = [];
  for (let i = 0; i <= folds; i++) {
    const f = (2 * i) / folds - 1;
    const flare = (tip ? 0.12 - 0.19 * tail : 0.36) + k * 0.14;
    const x = length * (0.93 - f * f * flare + 0.19 * f * sin(phase));
    const y = span * f + sweep * (1 - 0.16 * f * f);
    rays.push({ x, y, bow: f * span * 0.59 - sweep * 0.22 });
  }
  c.beginPath();
  c.moveTo(0, -22);
  for (let i = 0; i <= folds; i++) {
    const { x, y } = rays[i];
    if (!i) c.quadraticCurveTo(length * 0.38, -span, x, y);
    else {
      const last = rays[i - 1];
      c.quadraticCurveTo(
        (x + last.x) / 2 - 12 - k * k * 8,
        (y + last.y) / 2,
        x,
        y,
      );
    }
  }
  c.quadraticCurveTo(length * 0.45, span, 0, 22);
  c.fillStyle = silk;
  c.fill();
  stroke(c, ice + "cc", 3.6);
  for (const [i, { x, y, bow }] of rays.entries()) {
    c.beginPath();
    c.moveTo(10, 0);
    c.quadraticCurveTo(x * 0.62, bow, x, y);
    c.quadraticCurveTo(x * 0.6, bow + 19, 10, 0);
    c.fillStyle = i % 2 ? deep + "86" : ice + "af";
    c.fill();
  }
  if (tip) {
    // Long free threads only grow out of an unoccupied end.
    for (const side of [-1, 1]) {
      const x = length * (1.34 + 0.17 * side * cos(phase));
      const y = sweep * 1.5 + 0.58 * span * side;
      c.beginPath();
      c.moveTo(24, side * 7);
      c.bezierCurveTo(
        x * 0.44,
        7 * side - sweep,
        x * 0.7,
        y + 53 * sin(phase),
        x,
        y,
      );
      stroke(c, ice + "cc", 3.8);
      c.beginPath();
      c.ellipse(x, y, 8, 4, -0.62 * sin(phase), 0, tau);
      c.fillStyle = gold;
      c.fill();
    }
  }
  c.restore();
}

function reserves(c: C, p: Joint) {
  const n = p.node;
  const [deep, , ice, gold] = pigment[n.kind + 2];
  const pulse = n.pulse / 16;
  const fuel = fullness(n);
  c.save();
  c.translate(p.x, p.y);
  c.rotate(p.angle);
  // A tapered reservoir lies along the spring tangent. An empty chamber
  // collapses to a thread. A meal flushes the exposed edge with light.
  const width = 2 + 20 * fuel + 11 * pulse;
  const len = 10 + 50 * fuel;
  if (pulse > 0) {
    const flash = c.createRadialGradient(0, 0, 0, 0, 0, 98 - pulse * 41);
    flash.addColorStop(0, "#fffde8");
    flash.addColorStop(0.5, gold + "ee");
    flash.addColorStop(1, gold + "00");
    c.globalAlpha = pulse;
    c.fillStyle = flash;
    c.fillRect(-100, -100, 200, 200);
    c.globalAlpha = 1;
  }
  c.beginPath();
  c.moveTo(-len, 0);
  c.bezierCurveTo(-10, -width, len * 0.46, -width * 1.6, len, 0);
  c.bezierCurveTo(0, width * 0.35, -len * 0.34, width, -len, 0);
  c.fillStyle = pulse > 0.3 ? ice : gold;
  stroke(c, deep + "bc", 7);
  c.fill();
  for (let i = 0; i < n.stock; i++) {
    const x = (i - (n.stock - 1) / 2) * 17;
    c.beginPath();
    c.ellipse(x, width + 12 - x * x * 0.006, 6, 8, x * 0.015, 0, tau);
    c.fillStyle = "#fffadc";
    c.fill();
  }
  c.restore();
}

/** Reconstruct the cuticle from this frame's living springs. Components
 * exist only for painting, so an unlinked neighbour keeps its own outline. */
export function cuticle(
  c: C,
  g: Estuary,
  joints: Map<Node, Joint>,
  time: number,
) {
  c.save();
  c.lineJoin = "round";
  c.lineCap = "round";
  const fan = new Map<Joint, Sector[]>();
  for (const n of g.nodes) {
    const start = joints.get(n)!;
    if (fan.has(start)) continue;
    const part = [start];
    fan.set(start, sectors(start, joints));
    for (const p of part) {
      const sides = fan.get(p)!;
      if (!sides.length) fin(c, p, p.angle, 1, time);
      for (const s of sides) {
        if (!fan.has(s.to)) {
          fan.set(s.to, sectors(s.to, joints));
          part.push(s.to);
        }
        if (s.gap > PI * 0.79) {
          const spread = min(1.14, 0.76 + (s.gap - PI) * 0.31);
          fin(c, p, s.angle + s.gap / 2, spread, time);
        }
      }
    }

    outline(c, part, fan);
    stroke(c, "#01273c98", 11);
    c.fillStyle = "#064059a8";
    c.fill();
    c.save();
    c.clip();
    for (const p of part) {
      const [deep, hue, ice] = pigment[p.node.kind + 2];
      const fill = c.createRadialGradient(p.x - 14, p.y - 48, 0, p.x, p.y, 164);
      fill.addColorStop(0, ice);
      fill.addColorStop(0.36, hue + "fd");
      fill.addColorStop(0.7, deep + "96");
      fill.addColorStop(1, deep + "00");
      c.globalAlpha = min(
        1,
        0.43 + fullness(p.node) * 0.79 + p.node.pulse / 30,
      );
      c.fillStyle = fill;
      c.fillRect(p.x - 164, p.y - 164, 328, 328);
    }
    c.globalAlpha = 1;
    stroke(c, "#00486638", 31);
    stroke(c, "#eeffd351", 17);
    stroke(c, "#f7fff7d9", 6);

    c.beginPath();
    for (const p of part) {
      for (const s of fan.get(p)!) {
        if (p.node.id > s.to.node.id) continue;
        c.moveTo(p.x, p.y);
        const dx = s.to.x - p.x,
          dy = s.to.y - p.y;
        c.bezierCurveTo(
          p.x + dx * 0.32 - dy * 0.1,
          p.y + dy * 0.32 + dx * 0.1,
          s.to.x - dx * 0.32 + dy * 0.1,
          s.to.y - dy * 0.32 - dx * 0.1,
          s.to.x,
          s.to.y,
        );
      }
    }
    stroke(c, "#07274765", 21);
    stroke(c, "#e3fff9b8", 6);
    for (const p of part) reserves(c, p);
    c.restore();
  }
  c.restore();
}
