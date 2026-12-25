/**
 * Draws a Heirloom tank from above. Colour stands only for a material that is in the world: clay (shell, pale),
 * flesh (coral), silt (the floor darkens with it), stone (grey, darker for heavier). Nothing marks a family.
 */
import { type Animal, COS, type HeirloomWorld, PIECES, SIDE, SIN, STONE_R, TAIL } from './kernel.ts';

const S = 4096;

/** The outline r, centred at (cx, cy), `unit` pixels to a fine unit, each piece scaled by `grow`. */
export function outlinePath(g: CanvasRenderingContext2D, r: number[], cx: number, cy: number, unit: number, grow = 1): void {
  g.beginPath();
  for (let i = 0; i < PIECES; i++) {
    const x = cx + (r[i] * COS[i] * unit * grow) / S, y = cy + (r[i] * SIN[i] * unit * grow) / S;
    if (i) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.closePath();
}

/** One animal: its shell, and inside it the flesh, as much of the shell's area as it fills. */
export function drawAnimal(g: CanvasRenderingContext2D, a: Animal, cx: number, cy: number, unit: number, soft = false): void {
  g.lineJoin = 'round';
  outlinePath(g, a.r, cx, cy, unit);
  g.fillStyle = soft ? '#efe6d2' : '#f8f4ea';
  g.fill();
  if (a.cap > 0 && a.flesh > 0) {
    outlinePath(g, a.r, cx, cy, unit, Math.sqrt(Math.min(1, a.flesh / a.cap)) * 0.94);
    g.fillStyle = '#d8684a';
    g.fill();
  }
  outlinePath(g, a.r, cx, cy, unit);
  g.strokeStyle = soft ? '#9a8468' : '#4a3828';
  g.lineWidth = Math.max(1, unit * 60_000) * (soft ? 0.7 : 1);
  g.stroke();
}

export function drawWorld(g: CanvasRenderingContext2D, w: HeirloomWorld, size: number): void {
  const unit = size / SIDE;
  // The floor: pale sand, darker the more silt lies on it.
  const silt = Math.min(1, w.silt / Math.max(1, w.cfg.flesh));
  const mix = (a: number, b: number) => Math.round(a + (b - a) * silt);
  g.fillStyle = `rgb(${mix(232, 196)},${mix(224, 180)},${mix(204, 146)})`;
  g.fillRect(0, 0, size, size);
  for (const o of w.rubble) {
    outlinePath(g, o.r, o.x * unit, o.y * unit, unit);
    g.fillStyle = 'rgba(248,244,234,0.55)';
    g.fill();
    g.strokeStyle = 'rgba(74,56,40,0.35)';
    g.lineWidth = 1;
    g.stroke();
  }
  for (const a of w.animals) {
    // A leaver is drawn on her way from the old shell to her new place while she is soft.
    const k = a.soft > 0 && w.cfg.soft > 0 ? a.soft / w.cfg.soft : 0;
    drawAnimal(g, a, (a.x + (a.fx - a.x) * k) * unit, (a.y + (a.fy - a.y) * k) * unit, unit, a.soft > 0);
  }
  for (const s of w.stones) {
    const x = (s.front * COS[s.d] - s.line * SIN[s.d]) / (S * S), y = (s.front * SIN[s.d] + s.line * COS[s.d]) / (S * S);
    const tone = Math.round(150 - (120 * s.weight) / TAIL);
    g.beginPath();
    g.arc(x * unit, y * unit, STONE_R * unit, 0, 7);
    g.fillStyle = `rgb(${tone},${tone + 4},${tone + 10})`;
    g.fill();
  }
}

/** Outlines side by side at one size, their flesh left out: rows of shapes to compare. */
export function drawRows(g: CanvasRenderingContext2D, rows: number[][][], width: number, height: number): void {
  g.fillStyle = '#e8e0cc';
  g.fillRect(0, 0, width, height);
  const across = Math.max(1, ...rows.map((r) => r.length)), cell = Math.min(width / across, height / Math.max(1, rows.length));
  rows.forEach((row, j) => row.forEach((r, i) => {
    const sum = r.reduce((s, v) => s + v, 0), cx = (i + 0.5) * (width / across), cy = (j + 0.5) * (height / rows.length);
    outlinePath(g, r, cx, cy, (cell * 0.3 * PIECES) / sum);
    g.fillStyle = '#f8f4ea'; g.fill();
    g.strokeStyle = '#4a3828'; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke();
  }));
}
