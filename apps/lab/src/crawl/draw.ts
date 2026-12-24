/** Draws a stretch of the seabed from the side. Bodies pass each other, so each is drawn at its own depth on the sand. */
import { type Body, type CrawlWorld } from './kernel.ts';

export interface View {
  /** Middle of the picture along the seabed, and how many units it is across. */
  at: number;
  across: number;
}

/** 0 to 1, fixed for a number: which depth a body lies at, or where a crumb lies in the sand. */
const depthOf = (n: number): number => (Math.imul(n + 1, 0x9e3779b1) >>> 0) / 4294967296;

/** Every three points joined all round by springs: the flesh between them. */
const flesh = new WeakMap<Body, number[][]>();
function fleshOf(b: Body): number[][] {
  let t = flesh.get(b);
  if (!t) {
    const joined = new Set<number>();
    for (let s = 0; s < b.m; s++) { joined.add(b.a[s] * 64 + b.b[s]); joined.add(b.b[s] * 64 + b.a[s]); }
    t = [];
    for (let i = 0; i < b.n; i++) for (let j = i + 1; j < b.n; j++) if (joined.has(i * 64 + j)) for (let k = j + 1; k < b.n; k++) if (joined.has(i * 64 + k) && joined.has(j * 64 + k)) t.push([i, j, k]);
    flesh.set(b, t);
  }
  return t;
}

export function drawBody(g: CanvasRenderingContext2D, b: Body, left: number, base: number, unit: number, shade = 0): void {
  const px = (i: number) => (b.x[i] - left) * unit;
  const py = (i: number) => base - (b.y[i] + 0.16) * unit;
  const tone = 150 + Math.round(60 * shade);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < b.n; i++) { lo = Math.min(lo, px(i)); hi = Math.max(hi, px(i)); }
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath(); g.ellipse((lo + hi) / 2, base + 0.02 * unit, (hi - lo) / 2 + 0.2 * unit, 0.12 * unit, 0, 0, 7); g.fill();
  g.lineCap = 'round'; g.lineJoin = 'round';
  // Dark edge first, then the flesh: thicker where a spring is squeezed.
  for (const pass of [0, 1]) {
    g.strokeStyle = g.fillStyle = pass ? `rgb(${tone},${tone + 6},${tone + 2})` : '#0b100e';
    const grow = pass ? 0 : 0.1 * unit;
    if (pass) g.fillStyle = `rgb(${tone - 62},${tone - 52},${tone - 58})`;
    for (const [i, j, k] of fleshOf(b)) { g.beginPath(); g.moveTo(px(i), py(i)); g.lineTo(px(j), py(j)); g.lineTo(px(k), py(k)); g.fill(); }
    g.fillStyle = g.strokeStyle;
    for (let s = 0; s < b.m; s++) {
      g.lineWidth = (0.2 + 0.16 * b.act[s]) * unit + grow;
      g.beginPath(); g.moveTo(px(b.a[s]), py(b.a[s])); g.lineTo(px(b.b[s]), py(b.b[s])); g.stroke();
    }
    for (let i = 0; i < b.n; i++) { g.beginPath(); g.arc(px(i), py(i), 0.16 * unit + grow / 2, 0, 7); g.fill(); }
  }
}

export function drawWorld(g: CanvasRenderingContext2D, w: CrawlWorld, v: View, W: number, H: number): void {
  const unit = W / v.across;
  const left = v.at - v.across / 2;
  const top = H * 0.32, deep = H * 0.92 - top;
  g.fillStyle = '#0d1311'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#1b2320'; g.fillRect(0, top - 0.25 * unit, W, H);
  g.fillStyle = '#5c6b63';
  for (let k = Math.floor(left * 4); k < (left + v.across) * 4; k++) {
    const bin = w.binOf((k + 0.5) / 4);
    const n = Math.min(24, w.food[bin]);
    for (let q = 0; q < n; q++) {
      const s = bin * 31 + q * 7919;
      g.fillRect(((k + depthOf(s)) / 4 - left) * unit, top + depthOf(s + 13) * deep, 2, 2);
    }
  }
  const width = w.cfg.width;
  for (const { b, d } of w.bodies.map((q) => ({ b: q, d: depthOf(q.id) })).sort((p, q) => p.d - q.d || p.b.id - q.b.id)) {
    const mid = b.middle();
    const turn = Math.round((mid - v.at) / width) * width; // the copy of it nearest the picture
    if (Math.abs(mid - turn - v.at) > v.across / 2 + 6) continue;
    drawBody(g, b, left + turn, top + d * deep, unit, d);
  }
}
