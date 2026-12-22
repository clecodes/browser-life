/** Draws a crust world, and says who holds its poorest sixth. No DOM beyond a 2D context. */

import { type CrustWorld, DIGGER, GREEN, PLAIN } from './kernel.ts';

const COLOURS: Record<number, [number, number, number]> = { [PLAIN]: [221, 211, 174], [GREEN]: [124, 196, 95], [DIGGER]: [224, 122, 66] };

/** One square a cell, a little dimmer when either of its stores is low. Bare ground is a little lighter where it is rich. */
export function paintCrust(w: CrustWorld, ctx: CanvasRenderingContext2D, side: number): void {
  const s = w.size;
  const u = side / s;
  const gap = u >= 6 ? 1 : 0;
  for (let x = 0; x < s; x++) {
    const rich = 1 - Math.abs(x - s / 2) / (s / 2);
    ctx.fillStyle = `rgb(${46 + 20 * rich},${32 + 15 * rich},${24 + 10 * rich})`;
    ctx.fillRect(x * u, 0, u + 1, side);
  }
  for (let i = 0; i < w.n; i++) {
    if (!w.alive[i]) continue;
    const full = 0.8 + 0.2 * Math.min(1, Math.min(w.carbon[i], w.mineral[i]) / 200);
    const c = COLOURS[w.kind[i]];
    ctx.fillStyle = `rgb(${c[0] * full},${c[1] * full},${c[2] * full})`;
    const x = i % s;
    ctx.fillRect(x * u + gap / 2, ((i - x) / s) * u + gap / 2, u - gap, u - gap);
  }
}

export interface PoorShare { plain: number; oneJob: number; bare: number }

/** Shares (0 to 1) of the poorest sixth's tiles. */
export function poorShare(w: CrustWorld): PoorShare {
  const b = w.census().bands[5];
  const plain = b.kinds[PLAIN] / b.tiles;
  const oneJob = (b.kinds[GREEN] + b.kinds[DIGGER]) / b.tiles;
  return { plain, oneJob, bare: 1 - plain - oneJob };
}
