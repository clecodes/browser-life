/** Draws the sheet: ink on paper, newest row at the top, and a dot on each pen that is still drawing. */
import { type ScrawlWorld } from './kernel.ts';

export const PAPER = [238, 236, 230];
export const INK = [28, 28, 32];
/** The live tip of a pen. It is a thing in the world, not a label: every pen gets the same dot. */
export const TIP = '#c2410c';

/** Fill `image` (one pixel a square, `width` by `rows`) with the kept rows, newest at the top. */
export function paintSheet(image: ImageData, w: ScrawlWorld): void {
  const { width, rows } = w.cfg, px = image.data;
  for (let r = 0; r < rows; r++) {
    const row = w.rowAt(w.base + rows - 1 - r);
    let at = r * width * 4;
    for (let x = 0; x < width; x++, at += 4) {
      const c = row[x] ? INK : PAPER;
      px[at] = c[0]; px[at + 1] = c[1]; px[at + 2] = c[2]; px[at + 3] = 255;
    }
  }
}

/** One row that has left the sheet, as pixels. */
export function paintRow(image: ImageData, row: Uint8Array): void {
  const px = image.data;
  for (let x = 0, at = 0; x < row.length; x++, at += 4) {
    const c = row[x] ? INK : PAPER;
    px[at] = c[0]; px[at + 1] = c[1]; px[at + 2] = c[2]; px[at + 3] = 255;
  }
}

/** Dots on the pens still drawing, on a canvas that shows the sheet `zoom` pixels a square. */
export function drawTips(g: CanvasRenderingContext2D, w: ScrawlWorld, zoom: number): void {
  const top = w.base + w.cfg.rows - 1;
  g.fillStyle = TIP;
  for (const p of w.pens) {
    g.beginPath();
    g.arc((p.x + 0.5) * zoom, (top - p.y + 0.5) * zoom, Math.max(2, zoom * 1.2), 0, Math.PI * 2);
    g.fill();
  }
}
