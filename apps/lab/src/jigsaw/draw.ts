/**
 * A plain picture of the sheet: pale cells, a dark line wherever two owners meet, the gap a dead cell leaves in a
 * darker tone, and the line of a pull. No colour stands for a family or a table.
 */
import type { JigsawWorld } from './kernel.ts';

const CELL = [233, 228, 216], LINE = [43, 42, 39], GAP = [122, 50, 38];

/** One world pixel to one image pixel. A pixel is line if its owner differs from the pixel to its left or above. */
export function sheetImage(w: JigsawWorld, img: ImageData): void {
  const { S, own } = w, d = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const a = own[y * S + x], l = own[y * S + ((x - 1) & (S - 1))], u = own[((y - 1) & (S - 1)) * S + x];
    const c = a !== l || a !== u ? LINE : a === 0 ? GAP : CELL, o = (y * S + x) * 4;
    d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
  }
}

export interface Pull {
  /** Corner points of a route, x then y, as the kernel gives them. */
  path: number[];
  /** How many edges of it to draw: the pull's reach. */
  upto: number;
}

/**
 * Draw the sheet into a square of `side` screen pixels at (left, top), and a pull over it if given. The route is drawn
 * only as far as the pull reaches, so a route longer than the pull stops short.
 */
export function drawSheet(g: CanvasRenderingContext2D, w: JigsawWorld, left: number, top: number, side: number, pull?: Pull): void {
  const S = w.S;
  const key = `jigsaw${S}`, store = g.canvas as unknown as Record<string, { c: OffscreenCanvas | HTMLCanvasElement; img: ImageData }>;
  let off = store[key];
  if (!off) {
    const c = typeof OffscreenCanvas === 'undefined' ? Object.assign(document.createElement('canvas'), { width: S, height: S }) : new OffscreenCanvas(S, S);
    off = store[key] = { c, img: new ImageData(S, S) };
  }
  sheetImage(w, off.img);
  (off.c.getContext('2d') as CanvasRenderingContext2D).putImageData(off.img, 0, 0);
  g.imageSmoothingEnabled = false;
  g.drawImage(off.c, left, top, side, side);
  if (!pull || pull.upto < 1 || pull.path.length < 4) return;
  const z = side / S, n = Math.min(pull.upto, pull.path.length / 2 - 1);
  g.save();
  g.beginPath(); g.rect(left, top, side, side); g.clip();
  g.lineWidth = Math.max(2, z * 1.4); g.lineJoin = 'round'; g.lineCap = 'round';
  // The route can leave one side and come back on the other, so it is drawn nine times, a sheet apart.
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
    g.beginPath();
    for (let k = 0; k <= n; k++) {
      const x = left + (pull.path[2 * k] + ox * S) * z, y = top + (pull.path[2 * k + 1] + oy * S) * z;
      if (k) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.strokeStyle = 'rgba(20, 16, 12, 0.9)'; g.lineWidth = Math.max(4, z * 2.6); g.stroke();
    g.strokeStyle = '#f2b530'; g.lineWidth = Math.max(2, z * 1.3); g.stroke();
  }
  g.restore();
}
