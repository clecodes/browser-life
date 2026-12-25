/**
 * A plain picture of a dance meadow: the glow that lies on it, and nothing else.
 *
 * Every shed unit of glow is drawn where it lies and joined to the one shed just before it by the same perch's flyer,
 * fainter the longer ago it was shed. So a flyer's last rounds show as a stroke, like a long photograph. One colour, for
 * the one material. No labels and nothing painted by family.
 */
import { type DanceWorld, UNIT } from './kernel.ts';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const BANDS = 8;

export function drawMeadow(g: Ctx, w: DanceWorld, wide: number, high: number): void {
  const c = w.cfg, across = c.field * c.fine, sx = wide / across, sy = high / across;
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.fillStyle = '#06090d';
  g.fillRect(0, 0, wide, high);
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const far = 8 * c.fine; // a longer jump is the meadow wrapping round, or a newcomer taking the perch
  const px = wide / c.field; // one square on the canvas
  // Oldest first, so the newest glow lies on top.
  for (let band = BANDS - 1; band >= 0; band--) {
    const from = Math.floor((band * c.trail) / BANDS), to = Math.floor(((band + 1) * c.trail) / BANDS);
    const fresh = 1 - band / BANDS;
    g.beginPath();
    for (let i = 0; i < w.n; i++) {
      let pen = false;
      for (let age = from; age <= to; age++) {
        const cell = w.shed(age, i);
        if (cell < 0) { pen = false; continue; }
        const x = (cell % across) + 0.5, y = Math.floor(cell / across) + 0.5;
        const before = pen ? w.shed(age - 1, i) : -1;
        if (before >= 0 && Math.abs((before % across) + 0.5 - x) <= far && Math.abs(Math.floor(before / across) + 0.5 - y) <= far) g.lineTo(x * sx, y * sy);
        else { g.moveTo(x * sx, y * sy); g.lineTo(x * sx, y * sy); }
        pen = true;
      }
    }
    g.strokeStyle = `rgba(150, 235, 70, ${(0.1 + 0.16 * fresh * fresh).toFixed(3)})`;
    g.lineWidth = Math.max(2.5, px * 1.5);
    g.stroke();
    g.strokeStyle = `rgba(214, 255, 120, ${(0.2 + 0.7 * fresh * fresh).toFixed(3)})`;
    g.lineWidth = Math.max(1, px * 0.4);
    g.stroke();
  }
  // The flyers themselves, where they are now, if they still glow.
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#fdffe6';
  for (let i = 0; i < w.n; i++) {
    if (w.flyers[i]!.glow <= 0) continue;
    g.beginPath();
    g.arc((w.placeX(i) / UNIT) * px, (w.placeY(i) / UNIT) * (high / c.field), Math.max(1.6, px * 0.6), 0, 2 * Math.PI);
    g.fill();
  }
}
