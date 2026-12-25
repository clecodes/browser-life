// Plain pictures of a suitor world: every animal is its own outline, in one ink. No labels, no colour codes.
import { AX, AY, FRAME, type SuitorWorld } from './kernel.ts';

export const PAPER = '#12161a';
const INK = [233, 224, 206];

type G = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** A square part of the torus: its top-left corner and its side, in world pixels. */
export interface View { x: number; y: number; side: number }

let scratch: HTMLCanvasElement | null = null;
/** Set pixels on a small picture, then draw it at (x, y), `scale` screen pixels to one, without smoothing. */
function blit(g: G, wide: number, high: number, x: number, y: number, scale: number, fill: (set: (px: number, py: number) => void) => void): void {
  scratch ??= document.createElement('canvas');
  if (scratch.width !== wide || scratch.height !== high) { scratch.width = wide; scratch.height = high; }
  const s = scratch.getContext('2d')!;
  const img = s.createImageData(wide, high);
  fill((px, py) => {
    const i = (py * wide + px) * 4;
    img.data[i] = INK[0]; img.data[i + 1] = INK[1]; img.data[i + 2] = INK[2]; img.data[i + 3] = 255;
  });
  s.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = false;
  g.fillStyle = PAPER;
  g.fillRect(x, y, wide * scale, high * scale);
  g.drawImage(scratch, x, y, wide * scale, high * scale);
}

/** The world, or a square part of it, drawn into the square at (x, y) of side `size`. */
export function drawWorld(g: G, w: SuitorWorld, x: number, y: number, size: number, view?: View): void {
  const n = w.cfg.size, v = view ?? { x: 0, y: 0, side: n };
  blit(g, v.side, v.side, x, y, size / v.side, (set) => {
    for (const a of w.animals) {
      for (let py = 0; py < FRAME; py++) {
        const row = a.rows[py];
        if (!row) continue;
        const vy = (((a.y - AY + py - v.y) % n) + n) % n;
        if (vy >= v.side) continue;
        for (let px = 0; px < FRAME; px++) {
          if (!((row >> px) & 1)) continue;
          const vx = (((a.x - AX + px - v.x) % n) + n) % n;
          if (vx < v.side) set(vx, vy);
        }
      }
    }
  });
}

/** How big a line-up of `count` outlines in rows of `across` is, at `scale`. */
export function lineupSize(count: number, across: number, scale: number): { wide: number; high: number } {
  return { wide: across * (FRAME + 2) * scale, high: Math.max(1, Math.ceil(count / across)) * (FRAME + 2) * scale };
}

/** Outlines stood side by side in rows of `across`, each in its own frame, with its corner at (x, y). */
export function drawLineup(g: G, outlines: ArrayLike<number>[], across: number, x: number, y: number, scale: number): void {
  const cell = FRAME + 2;
  blit(g, across * cell, Math.max(1, Math.ceil(outlines.length / across)) * cell, x, y, scale, (set) => {
    outlines.forEach((rows, k) => {
      const ox = (k % across) * cell + 1, oy = Math.floor(k / across) * cell + 1;
      for (let py = 0; py < FRAME; py++) for (let px = 0; px < FRAME; px++) if ((rows[py] >> px) & 1) set(ox + px, oy + py);
    });
  });
}
