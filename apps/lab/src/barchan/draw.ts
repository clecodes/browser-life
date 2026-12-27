/**
 * The desert from above under a low sun. Only the height of the sand is drawn: rock is dark, sand is pale, slopes facing
 * the sun are bright and the lee sides lie in shadow. No colour stands for a crust, a dune or a family.
 */
import type { BarchanWorld } from './kernel.ts';

/** A grain is a third as high as a square is wide, as in the slab model. */
const GRAIN = 1 / 3;
/** The sun stands upwind and a little to one side, 22 degrees up. */
const SUN = (() => {
  const up = Math.sin((22 * Math.PI) / 180), flat = Math.cos((22 * Math.PI) / 180);
  return { x: -flat * Math.cos(0.45), y: -flat * Math.sin(0.45), z: up, drop: Math.tan((22 * Math.PI) / 180) };
})();

let scratch: { canvas: HTMLCanvasElement | OffscreenCanvas; image: ImageData; a: Float32Array; b: Float32Array } | null = null;

export function drawDesert(g: CanvasRenderingContext2D, w: BarchanWorld, wide: number, high: number): void {
  const W = w.cfg.width, H = w.cfg.height;
  if (!scratch || scratch.image.width !== W || scratch.image.height !== H) {
    const canvas = typeof OffscreenCanvas === 'undefined' ? Object.assign(document.createElement('canvas'), { width: W, height: H }) : new OffscreenCanvas(W, H);
    scratch = { canvas, image: new ImageData(W, H), a: new Float32Array(W * H), b: new Float32Array(W * H) };
  }
  const { a, b, image } = scratch;
  // Soften the steps between whole grains: two passes of a small blur.
  for (let i = 0; i < W * H; i++) a[i] = w.h[i]!;
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const l = x === 0 ? W - 1 : x - 1, r = x === W - 1 ? 0 : x + 1;
      b[y * W + x] = (a[y * W + l]! + 2 * a[y * W + x]! + a[y * W + r]!) / 4;
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = y === 0 ? H - 1 : y - 1, d = y === H - 1 ? 0 : y + 1;
      a[y * W + x] = (b[u * W + x]! + 2 * b[y * W + x]! + b[d * W + x]!) / 4;
    }
  }
  const px = image.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const l = x === 0 ? W - 1 : x - 1, r = x === W - 1 ? 0 : x + 1, u = y === 0 ? H - 1 : y - 1, d = y === H - 1 ? 0 : y + 1;
    const sx = ((a[y * W + r]! - a[y * W + l]!) / 2) * GRAIN, sy = ((a[d * W + x]! - a[u * W + x]!) / 2) * GRAIN;
    const len = Math.hypot(sx, sy, 1);
    let light = Math.max(0, (-sx * SUN.x - sy * SUN.y + SUN.z) / len) / SUN.z; // 1 on level ground
    // Is the sun hidden by higher sand upwind?
    const z0 = a[i]! * GRAIN;
    let dark = 0;
    for (let k = 1; k <= 40; k++) {
      const over = a[y * W + ((x - k + W) % W)]! * GRAIN - z0 - k * SUN.drop;
      if (over > 0) { dark = Math.min(1, over * 4); break; }
    }
    light = Math.min(1.6, light) * (1 - 0.6 * dark);
    // Thin sand lets the rock show through.
    const cover = Math.min(1, a[i]! / 1.5);
    const R = (58 + (226 - 58) * cover) * (0.35 + 0.65 * light), G = (50 + (186 - 50) * cover) * (0.35 + 0.65 * light), B = (46 + (126 - 46) * cover) * (0.38 + 0.62 * light);
    px[4 * i] = Math.min(255, R); px[4 * i + 1] = Math.min(255, G); px[4 * i + 2] = Math.min(255, B); px[4 * i + 3] = 255;
  }
  (scratch.canvas.getContext('2d') as CanvasRenderingContext2D).putImageData(image, 0, 0);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(scratch.canvas as CanvasImageSource, 0, 0, wide, high);
}
