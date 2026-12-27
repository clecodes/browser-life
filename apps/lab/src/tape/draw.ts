/**
 * Plain pictures of tanks, as pixels in a byte array, so the page (a canvas) and the film tool (raw frames) draw the
 * same thing. Colour shows only what is in the world: a plain cell, a motor, ground food, drift food. No colour
 * stands for a family, a tank or a sheet, and nothing is written on the picture.
 */

import { KIND_MOTOR, KIND_NOSE, KIND_PLAIN, type PartsWorld } from '../parts/kernel.ts';

type Rgb = readonly [number, number, number];
export const COLOUR_EMPTY: Rgb = [13, 19, 17];
export const COLOUR_PLAIN: Rgb = [223, 230, 226];
export const COLOUR_MOTOR: Rgb = [240, 190, 62];
export const COLOUR_NOSE: Rgb = [240, 138, 62];
/** Between tanks. */
export const COLOUR_GAP: Rgb = [0, 0, 0];

export interface SheetLayout {
  /** Tiles along a tank's side, pixels per tile, pixels between tanks, tanks per row and rows. */
  size: number; scale: number; gap: number; cols: number; rows: number;
  width: number; height: number;
}

export function sheetLayout(size: number, scale: number, gap: number, cols = 4, rows = 4): SheetLayout {
  return { size, scale, gap, cols, rows, width: cols * size * scale + (cols - 1) * gap, height: rows * size * scale + (rows - 1) * gap };
}

/** One colour per tile (three bytes each): the tank as it is at one step, food dim behind the bodies. */
export function tankTiles(w: PartsWorld): Uint8Array {
  const out = new Uint8Array(w.n * 3);
  for (let t = 0; t < w.n; t++) {
    const k = w.kind[t]!;
    let c: Rgb;
    if (k === KIND_PLAIN) c = COLOUR_PLAIN;
    else if (k === KIND_MOTOR) c = COLOUR_MOTOR;
    else if (k === KIND_NOSE) c = COLOUR_NOSE;
    else {
      const g = Math.min(60, w.ground[t]! * 4), d = Math.min(110, w.drift[t]! * 9);
      c = [COLOUR_EMPTY[0] + (g >> 2), COLOUR_EMPTY[1] + g + (d >> 2), COLOUR_EMPTY[2] + d];
    }
    out[t * 3] = c[0]; out[t * 3 + 1] = c[1]; out[t * 3 + 2] = c[2];
  }
  return out;
}

/** Sub-samples in one exposure. A count fits in four bits. */
export const EXPOSURE_SAMPLES = 10;

/**
 * A long exposure of the bodies alone. Each tile holds one byte: in the low four bits, how many of the samples found
 * a plain cell there; in the high four, how many found a motor of either sort. `addExposure` adds one sample.
 */
export function addExposure(frame: Uint8Array, w: PartsWorld): void {
  for (let t = 0; t < w.n; t++) {
    const k = w.kind[t]!;
    if (k === KIND_PLAIN) frame[t] = frame[t]! + 1;
    else if (k !== 0) frame[t] = frame[t]! + 16;
  }
}

/** One colour per tile for an exposure: a body that sat still is solid, one that moved is a faint trail. */
export function exposureTiles(frame: Uint8Array): Uint8Array {
  const out = new Uint8Array(frame.length * 3);
  for (let t = 0; t < frame.length; t++) {
    const plain = (frame[t]! & 15) / EXPOSURE_SAMPLES, motor = (frame[t]! >> 4) / EXPOSURE_SAMPLES;
    const empty = Math.max(0, 1 - plain - motor);
    for (let c = 0; c < 3; c++) out[t * 3 + c] = Math.min(255, Math.round(COLOUR_EMPTY[c]! * empty + COLOUR_PLAIN[c]! * plain + COLOUR_MOTOR[c]! * motor));
  }
  return out;
}

/**
 * Paints tank number `index` of a sheet into `out`, an image `stride` pixels wide with `channels` bytes a pixel
 * (3 for a raw frame, 4 for a canvas), with the sheet's corner at (`left`, `top`).
 */
export function paintTank(out: Uint8Array | Uint8ClampedArray, stride: number, channels: 3 | 4, layout: SheetLayout, index: number, tiles: Uint8Array, left = 0, top = 0): void {
  const { size, scale, gap, cols } = layout;
  const x0 = left + (index % cols) * (size * scale + gap), y0 = top + Math.floor(index / cols) * (size * scale + gap);
  for (let ty = 0; ty < size; ty++) for (let tx = 0; tx < size; tx++) {
    const s = (ty * size + tx) * 3;
    for (let py = 0; py < scale; py++) {
      let o = ((y0 + ty * scale + py) * stride + x0 + tx * scale) * channels;
      for (let px = 0; px < scale; px++) {
        out[o] = tiles[s]!; out[o + 1] = tiles[s + 1]!; out[o + 2] = tiles[s + 2]!;
        if (channels === 4) out[o + 3] = 255;
        o += channels;
      }
    }
  }
}

/** Fills an image with the colour between tanks. */
export function clearImage(out: Uint8Array | Uint8ClampedArray, channels: 3 | 4): void {
  for (let o = 0; o < out.length; o += channels) {
    out[o] = COLOUR_GAP[0]; out[o + 1] = COLOUR_GAP[1]; out[o + 2] = COLOUR_GAP[2];
    if (channels === 4) out[o + 3] = 255;
  }
}

/**
 * One colour per tile for a "specimen" tile: the outlines in `shapes` (as `PartsWorld.shapeOf` writes them) drawn
 * side by side on an empty ground `size` tiles square, commonest first. Shapes that do not fit are left out.
 */
export function specimenTiles(shapes: string[], size: number): Uint8Array {
  const out = new Uint8Array(size * size * 3);
  for (let t = 0; t < size * size; t++) { out[t * 3] = COLOUR_EMPTY[0]; out[t * 3 + 1] = COLOUR_EMPTY[1]; out[t * 3 + 2] = COLOUR_EMPTY[2]; }
  const parsed = shapes.filter((s) => s !== '').map((shape) => {
    const cells = shape.split(' ').map((s) => {
      const m = /^(-?\d+),(-?\d+)(.)$/.exec(s)!;
      return { x: Number(m[1]), y: Number(m[2]), k: m[3]! };
    });
    const x0 = Math.min(...cells.map((c) => c.x)), y0 = Math.min(...cells.map((c) => c.y));
    return { cells: cells.map((c) => ({ x: c.x - x0, y: c.y - y0, k: c.k })), wide: Math.max(...cells.map((c) => c.x)) - x0 + 1, tall: Math.max(...cells.map((c) => c.y)) - y0 + 1 };
  });
  let x = 1;
  for (const p of parsed) {
    if (x + p.wide + 1 > size || p.tall + 2 > size) break;
    const y = Math.floor((size - p.tall) / 2);
    for (const c of p.cells) {
      const t = (y + c.y) * size + x + c.x, col = c.k === 'p' ? COLOUR_PLAIN : c.k === 'm' ? COLOUR_MOTOR : COLOUR_NOSE;
      out[t * 3] = col[0]; out[t * 3 + 1] = col[1]; out[t * 3 + 2] = col[2];
    }
    x += p.wide + 2;
  }
  return out;
}
