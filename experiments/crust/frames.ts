/**
 * Picture sheets of the two jars, painted by the page's own code: top row exact copying, bottom row copy errors.
 *
 *   bun experiments/crust/frames.ts 1 /tmp/crust-seed1.png       (seed, file)
 */

import process from 'node:process';
import { CrustWorld, defaultCrustConfig } from '../../apps/lab/src/crust/kernel.ts';
import { paintCrust } from '../../apps/lab/src/crust/view.ts';
import { writePng } from '../bodies/png.ts';

const AT = [1000, 5000, 10000, 20000, 30000];
const SIDE = 240;
const GAP = 8;
const seed = Number(process.argv[2]);
const W = AT.length * (SIDE + GAP) - GAP;
const H = 2 * SIDE + GAP;
const px = new Uint8Array(W * H * 4).fill(255);

/** As much of a 2D context as `paintCrust` uses, drawing whole pixels at an offset. */
class Pen {
  fillStyle = '';
  constructor(readonly ox: number, readonly oy: number) {}
  fillRect(x: number, y: number, w: number, h: number): void {
    const c = this.fillStyle.match(/[\d.]+/g)!.map(Number);
    for (let j = Math.round(y); j < Math.min(SIDE, Math.round(y + h)); j++) {
      for (let i = Math.round(x); i < Math.min(SIDE, Math.round(x + w)); i++) px.set([c[0], c[1], c[2], 255], 4 * ((j + this.oy) * W + i + this.ox));
    }
  }
}

[0, 0.02].forEach((mut, row) => {
  const w = new CrustWorld({ ...defaultCrustConfig(), seed, mut });
  AT.forEach((t, k) => {
    w.advance(t - w.step);
    paintCrust(w, new Pen(k * (SIDE + GAP), row * (SIDE + GAP)) as unknown as CanvasRenderingContext2D, SIDE);
  });
});
writePng(process.argv[3], W, H, px);
