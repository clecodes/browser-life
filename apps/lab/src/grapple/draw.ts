/** Draws a stretch of a Grapple world from the side. Bodies with the same outline have the same colour. */
import { outline } from './plan.ts';
import { type Body, type GrappleWorld, SIDE } from './world.ts';

export interface View { at: number; across: number }

const hues = new WeakMap<Body, number>();
function hueOf(b: Body): number {
  let h = hues.get(b);
  if (h === undefined) {
    let n = 2166136261;
    for (const c of outline(b.squares)) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
    h = (n >>> 0) % 360;
    hues.set(b, h);
  }
  return h;
}

export function drawBody(g: CanvasRenderingContext2D, b: Body, X: (x: number) => number, Y: (y: number) => number, unit: number): void {
  const at = b.at, hue = hueOf(b);
  g.lineJoin = g.lineCap = 'round';
  const shape = (t: readonly number[]) => { g.beginPath(); t.forEach((p, i) => (i ? g.lineTo(X(at[2 * p]), Y(at[2 * p + 1])) : g.moveTo(X(at[2 * p]), Y(at[2 * p + 1])))); g.closePath(); };
  // Dark edge under everything, then flesh: brighter where a muscle is pulling.
  g.strokeStyle = '#0a0f0d'; g.lineWidth = 0.24 * unit;
  for (const t of b.tris) if (t) { shape(t); g.stroke(); }
  for (let k = 0; k < b.tris.length; k++) {
    const t = b.tris[k];
    if (!t) continue;
    const s = k >> 1, pull = Math.max(Math.abs(b.pull[2 * s]), Math.abs(b.pull[2 * s + 1]));
    g.fillStyle = g.strokeStyle = `hsl(${hue} 42% ${46 + Math.min(20, pull / 8)}%)`;
    g.lineWidth = 0.12 * unit; shape(t); g.stroke(); g.fill();
  }
  // The mouth: a dark spot, red while it is biting.
  const x = X(b.mid[0]), y = Y(b.mid[1]);
  g.fillStyle = b.grip ? '#e8482f' : '#0a0f0d';
  g.beginPath(); g.arc(x, y, 0.15 * unit, 0, 7); g.fill();
  if (b.grip) {
    const v = b.grip.victim.at, i = b.grip.at;
    g.strokeStyle = '#e8482f'; g.lineWidth = 0.09 * unit;
    g.beginPath(); g.moveTo(x, y); g.lineTo(X(v[2 * i]), Y(v[2 * i + 1])); g.stroke();
  }
}

export function drawWorld(g: CanvasRenderingContext2D, w: GrappleWorld, v: View, W: number, H: number): void {
  const unit = W / v.across, left = v.at - v.across / 2, base = H - 0.7 * unit;
  const X = (x: number) => (x - left) * unit, Y = (y: number) => base - y * unit;
  g.fillStyle = '#0d1311'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#26302c'; g.fillRect(0, base, W, H - base);
  g.fillStyle = '#18201d';
  if (left < 0) g.fillRect(0, 0, X(0), H);
  if (left + v.across > w.cfg.width) g.fillRect(X(w.cfg.width), 0, W, H);
  g.fillStyle = '#f0be3e';
  for (const f of w.crumbs) {
    const t = f.body.translation();
    if (Math.abs(t.x - v.at) > v.across / 2 + 1) continue;
    g.beginPath(); g.arc(X(t.x), Y(t.y), (0.05 + 0.07 * Math.sqrt(f.units / 150)) * unit, 0, 7); g.fill();
  }
  for (const b of w.bodies) if (Math.abs(b.mid[0] - v.at) < v.across / 2 + 16 * SIDE) drawBody(g, b, X, Y, unit);
}
