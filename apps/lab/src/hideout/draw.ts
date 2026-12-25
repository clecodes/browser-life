/// <reference lib="dom" />
/**
 * Drawing a hideout world: the picture the eye sees, one square per pixel, and nothing else.
 * The four greys are materials: ground and skin are made of the same four. No colour stands for a family or a label.
 */
import type { HideoutWorld } from './kernel.ts';

/** The four greys, dark to pale, as red, green, blue. */
export const GREYS: readonly (readonly [number, number, number])[] = [[38, 34, 30], [88, 80, 70], [140, 129, 114], [198, 187, 166]];

let sheet: { canvas: HTMLCanvasElement | OffscreenCanvas; image: ImageData } | undefined;

/** Draw the world's picture to fill a canvas of the given size, with hard-edged pixels. */
export function drawWorld(g: CanvasRenderingContext2D, w: HideoutWorld, width: number, height: number): void {
  const W = w.cfg.width, H = w.cfg.height;
  if (!sheet || sheet.image.width !== W || sheet.image.height !== H) {
    const canvas = typeof OffscreenCanvas === 'undefined' ? Object.assign(document.createElement('canvas'), { width: W, height: H }) : new OffscreenCanvas(W, H);
    sheet = { canvas, image: new ImageData(W, H) };
  }
  const data = sheet.image.data, pic = w.pic;
  for (let i = 0, o = 0; i < pic.length; i++, o += 4) {
    const c = GREYS[pic[i]];
    data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 255;
  }
  (sheet.canvas.getContext('2d') as CanvasRenderingContext2D).putImageData(sheet.image, 0, 0);
  g.imageSmoothingEnabled = false;
  g.drawImage(sheet.canvas, 0, 0, width, height);
}
