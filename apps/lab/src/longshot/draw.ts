/**
 * Longshot's pictures. Colour stands only for a material that is in the host world: a plain cell, a motor, food lying
 * on the ground, food drifting. Nothing is coloured by family, by how it feeds, or by whether it was chosen. The
 * followed body is sharp and in the middle; everything else is the same picture, dimmer and out of focus. No text.
 */
import { CROP_H, CROP_W, TILE_BYTES, TILE_DRIFT_SHIFT, TILE_KIND, TILE_OURS, shapeCells, type Frame } from './kernel.ts';
import type { PartsWorld } from '../parts/kernel.ts';

export const FILM_W = 1280;
export const FILM_H = 720;
/** Screen pixels to a tile in the film, unless the body would not fit: see `fitScale`. */
export const FILM_SCALE = 40;
export const FILM_SCALE_MIN = 21;
/** The blind strips: up to eight stills side by side, each this size, at this scale unless a body would not fit. */
export const PANEL_W = 200;
export const PANEL_H = 288;
export const PANEL_SCALE = 16;
export const PANEL_SCALE_MIN = 6;

/**
 * The zoom rule, the same for every film and every strip: the usual scale, or the largest whole scale at which the
 * widest and tallest the followed body ever gets still fits in 86% of the picture. One scale for a whole film or strip.
 */
export function fitScale(usual: number, least: number, w: number, h: number, wide: number, tall: number): number {
  return Math.max(least, Math.min(usual, Math.floor((w * 0.86) / Math.max(1, wide)), Math.floor((h * 0.86) / Math.max(1, tall))));
}
export const filmScale = (wide: number, tall: number): number => fitScale(FILM_SCALE, FILM_SCALE_MIN, FILM_W, FILM_H, wide, tall);

const BG = '#0d1311';
/** Part colours by the host's kind number: 1 plain cell, 2 motor, 3 nose motor. */
const PART = ['#000000', '#dfe6e2', '#f0be3e', '#f08a3e'];
const PART_FAR = ['#000000', '#6b7571', '#7d6428', '#7d522c'];

type Ctx = CanvasRenderingContext2D;
let scratch: HTMLCanvasElement | null = null;

function cell(g: Ctx, x: number, y: number, s: number): void {
  const gap = Math.max(1, s * 0.05), r = s * 0.2;
  g.beginPath();
  g.roundRect(x + gap, y + gap, s - 2 * gap, s - 2 * gap, r);
  g.fill();
}

/**
 * Draws one frame into the rectangle (x0, y0, w, h) at `s` pixels a tile, the followed body in the middle. The same
 * code draws the film, the stills and the strips.
 */
export function drawFrame(g: Ctx, f: Frame, x0: number, y0: number, w: number, h: number, s: number): void {
  // The surroundings are drawn on a sheet a little larger than the picture, so the blur has something to take from at the edges.
  const blur = s * 0.16, pad = Math.ceil(blur * 3);
  if (!scratch) scratch = document.createElement('canvas');
  if (scratch.width !== w + 2 * pad || scratch.height !== h + 2 * pad) { scratch.width = w + 2 * pad; scratch.height = h + 2 * pad; }
  const b = scratch.getContext('2d')!;
  b.fillStyle = BG;
  b.fillRect(0, 0, scratch.width, scratch.height);
  const hw = (CROP_W - 1) / 2, hh = (CROP_H - 1) / 2;
  const at = (i: number, j: number): [number, number] => [w / 2 + (i - hw - f.fx) * s - s / 2, h / 2 + (j - hh - f.fy) * s - s / 2];
  // Everything that is not the followed body: food and the neighbours.
  for (let j = 0; j < CROP_H; j++) for (let i = 0; i < CROP_W; i++) {
    const o = (j * CROP_W + i) * TILE_BYTES;
    const ground = f.tiles[o]!, c = f.tiles[o + 1]!, drift = c >> TILE_DRIFT_SHIFT;
    const [x, y] = at(i, j);
    if (x > w + pad || y > h + pad || x + s < -pad || y + s < -pad) continue;
    if (ground > 0) { b.fillStyle = `rgba(110, 190, 100, ${Math.min(1, ground / 24) * 0.34})`; b.fillRect(pad + x, pad + y, s, s); }
    if (drift > 0) { b.fillStyle = `rgba(90, 160, 240, ${Math.min(1, drift / 10) * 0.45})`; b.fillRect(pad + x + s * 0.2, pad + y + s * 0.2, s * 0.6, s * 0.6); }
    if ((c & TILE_KIND) !== 0 && (c & TILE_OURS) === 0) { b.fillStyle = PART_FAR[c & TILE_KIND]!; cell(b, pad + x, pad + y, s); }
  }
  g.save();
  g.beginPath();
  g.rect(x0, y0, w, h);
  g.clip();
  g.fillStyle = BG;
  g.fillRect(x0, y0, w, h);
  g.filter = `blur(${blur.toFixed(1)}px)`;
  g.drawImage(scratch, x0 - pad, y0 - pad);
  g.filter = 'none';
  // The followed body, sharp.
  g.shadowColor = 'rgba(0, 0, 0, 0.7)';
  g.shadowBlur = s * 0.35;
  for (let j = 0; j < CROP_H; j++) for (let i = 0; i < CROP_W; i++) {
    const c = f.tiles[(j * CROP_W + i) * TILE_BYTES + 1]!;
    if ((c & TILE_OURS) === 0) continue;
    const [x, y] = at(i, j);
    g.fillStyle = PART[c & TILE_KIND]!;
    cell(g, x0 + x, y0 + y, s);
  }
  g.restore();
}

/** Stills in the order given, left to right, as one picture with nothing else on it. One scale, by the zoom rule. */
export function drawStrip(g: Ctx, frames: Frame[]): void {
  const s = fitScale(PANEL_SCALE, PANEL_SCALE_MIN, PANEL_W, PANEL_H, Math.max(...frames.map((f) => f.wide)), Math.max(...frames.map((f) => f.tall)));
  frames.forEach((f, k) => drawFrame(g, f, k * PANEL_W, 0, PANEL_W, PANEL_H, s));
}

function outline(g: Ctx, shape: string, cx: number, cy: number, s: number): void {
  const cells = shapeCells(shape);
  const xs = cells.map((c) => c.x), ys = cells.map((c) => c.y);
  const mx = (Math.min(...xs) + Math.max(...xs) + 1) / 2, my = (Math.min(...ys) + Math.max(...ys) + 1) / 2;
  for (const c of cells) {
    g.fillStyle = PART['?pmn'.indexOf(c.k)] ?? PART[1]!;
    cell(g, cx + (c.x - mx) * s, cy + (c.y - my) * s, s);
  }
}

/** Two outlines side by side at one scale: the founder on the left, the last body on the line on the right. */
export function drawPair(g: Ctx, founder: string, descendant: string, w: number, h: number): void {
  g.fillStyle = BG;
  g.fillRect(0, 0, w, h);
  let across = 1, down = 1;
  for (const shape of [founder, descendant]) {
    const cells = shapeCells(shape);
    across = Math.max(across, Math.max(...cells.map((c) => c.x)) - Math.min(...cells.map((c) => c.x)) + 1);
    down = Math.max(down, Math.max(...cells.map((c) => c.y)) - Math.min(...cells.map((c) => c.y)) + 1);
  }
  const s = Math.min(FILM_SCALE * 1.4, (w * 0.36) / across, (h * 0.8) / down);
  outline(g, founder, w * 0.27, h / 2, s);
  outline(g, descendant, w * 0.73, h / 2, s);
}

/** The whole host world, plainly, for the first pass on the page. */
export function drawTank(g: Ctx, world: PartsWorld, w: number, h: number): void {
  const n = world.cfg.size, s = Math.min(w, h) / n, x0 = (w - s * n) / 2, y0 = (h - s * n) / 2;
  g.fillStyle = BG;
  g.fillRect(0, 0, w, h);
  for (let t = 0; t < world.n; t++) {
    const x = x0 + (t % n) * s, y = y0 + Math.floor(t / n) * s;
    const ground = world.ground[t]!, drift = world.drift[t]!, k = world.kind[t]!;
    if (ground > 0) { g.fillStyle = `rgba(110, 190, 100, ${Math.min(1, ground / 24) * 0.6})`; g.fillRect(x, y, s, s); }
    if (drift > 0) { g.fillStyle = `rgba(90, 160, 240, ${Math.min(1, drift / 10) * 0.7})`; g.fillRect(x + s * 0.2, y + s * 0.2, s * 0.6, s * 0.6); }
    if (k !== 0) { g.fillStyle = PART[k & TILE_KIND]!; cell(g, x, y, s); }
  }
}
