import { type LensWorld, radiusOf } from './kernel.ts';

/**
 * A plain picture of the tank: dark water, the light as thin bright threads that add up where they gather, each drop's
 * rim as a faint pale line, and its dark spot. No captions, and no colour that stands for a family or a label.
 * The light is always drawn bending, in the control too.
 */
export function drawWorld(g: CanvasRenderingContext2D, w: LensWorld, wide: number, high: number, slant?: number): void {
  const { width: W, height: H } = w.cfg, sx = wide / W, sy = high / H;
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#04070b';
  g.fillRect(0, 0, wide, high);

  // The jelly, barely there.
  const rims = w.drops.map((d) => w.outline(d));
  const trace = (p: number[]) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i] * sx, p[i + 1] * sy); g.closePath(); };
  g.fillStyle = 'rgba(120, 175, 205, 0.07)';
  for (const p of rims) { trace(p); g.fill(); }

  // Light. Each packet is a faint thread; where many cross, they add up to white.
  const path = w.beams(slant); // the sun as it stands now, unless a still asks for a set slant
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = 'rgba(255, 226, 160, 0.3)';
  g.lineWidth = Math.max(1, sx * 0.3);
  g.beginPath();
  for (let i = 0; i < path.length; i += 4) { g.moveTo(path[i] * sx, path[i + 1] * sy); g.lineTo(path[i + 2] * sx, (path[i + 3] + 0.001) * sy); }
  g.stroke();

  // Rims.
  g.globalCompositeOperation = 'source-over';
  g.strokeStyle = 'rgba(190, 228, 245, 0.6)';
  g.lineWidth = Math.max(1, sx * 0.3);
  g.lineJoin = 'round';
  for (const p of rims) { trace(p); g.stroke(); }

  // The dark spot: a black disc with a thin ring, wherever it lies in its own jelly.
  const { spot } = w.grids();
  g.fillStyle = '#000';
  g.strokeStyle = 'rgba(190, 228, 245, 0.75)';
  g.lineWidth = Math.max(1, sx * 0.25);
  w.drops.forEach((d, i) => {
    const r = radiusOf(d.j), cx = (d.x >> 12) + Math.trunc((d.sx * r) / 16), cy = (d.y >> 12) + Math.trunc((d.sy * r) / 16);
    if (cx < 0 || cx >= W || cy < 0 || cy >= H || spot[cy * W + cx] !== i + 1) return;
    g.beginPath();
    g.arc((cx + 0.5) * sx, (cy + 0.5) * sy, 2.5 * sx, 0, 2 * Math.PI);
    g.fill(); g.stroke();
  });
}
