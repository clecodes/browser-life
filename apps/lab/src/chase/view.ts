// Pictures of a Chase world, shared by the lab page and the headless tool.
import type { Chase } from './kernel.ts'

function hsl(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l)
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return [f(0) * 255, f(8) * 255, f(4) * 255]
}

// colour tables: [aim][brightness level 0..15]
const LEVELS = 16
const TABLE = new Uint8Array(16 * LEVELS * 3)
for (let a = 0; a < 16; a++) for (let v = 0; v < LEVELS; v++) {
  // grazers: soft green, brighter when heavier. hunters: warm hues by aim (red through yellow to magenta)
  const c = a === 0 ? hsl(135, 0.6, 0.22 + 0.4 * (v / (LEVELS - 1))) : hsl((350 + (a - 1) * 9) % 360, 0.95, 0.42 + 0.3 * (v / (LEVELS - 1)))
  TABLE.set(c.map(Math.round), (a * LEVELS + v) * 3)
}

/** Colour of site i into out[o..o+2]. */
export function siteColour(w: Chase, i: number, out: Uint8Array | Uint8ClampedArray, o: number) {
  const m = w.m[i]
  if (m) {
    const t = (w.aim[i] * LEVELS + Math.min(LEVELS - 1, m >> 2)) * 3
    out[o] = TABLE[t]; out[o + 1] = TABLE[t + 1]; out[o + 2] = TABLE[t + 2]
  } else {
    const nu = w.nut[i], v = nu <= 0 ? 0 : Math.min(1, Math.log2(1 + nu) / 7)
    const li = w.lit[i], u = li <= 0 ? 0 : Math.min(1, Math.log2(1 + li) / 7)
    out[o] = 8 + 10 * v + 34 * u; out[o + 1] = 10 + 26 * v + 16 * u; out[o + 2] = 16 + 60 * v + 4 * u
  }
}

/** Whole world as RGBA, one pixel per site. */
export function paintWorld(w: Chase, rgba: Uint8ClampedArray) {
  for (let i = 0; i < w.nn; i++) { siteColour(w, i, rgba, i * 4); rgba[i * 4 + 3] = 255 }
}

/** One row of the world as RGBA (for the row-over-time strip). */
export function paintRow(w: Chase, y: number, rgba: Uint8ClampedArray, o: number) {
  for (let x = 0; x < w.n; x++) { siteColour(w, y * w.n + x, rgba, o + x * 4); rgba[o + x * 4 + 3] = 255 }
}
