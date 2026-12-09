// Pictures of a vmbody world, shared by the lab page and the headless tool. Everything draws into RGBA buffers.
import { type ShapeCount, type VmWorld } from './kernel.ts'

export const SCALE = 4

export function hsl(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l)
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)]
}

/** Hue of an executed-bytecode signature: kept off the magenta band, which belongs to viruses. */
export function sigHue(sig: number): number {
  if (!sig) return 0
  return 20 + (sig % 240) // 20..259: red, gold, green, cyan, blue
}

/** Colour of cell i. */
export function cellColour(w: VmWorld, i: number): [number, number, number] {
  if (w.virus[i] >= 0) {
    const l = 0.5 + 0.15 * Math.min(1, w.store[i] / 40)
    return hsl(300, 1, l)
  }
  const sig = w.signature(i)
  if (!sig) return [150, 150, 150]
  return hsl(sigHue(sig), 0.72, 0.36 + 0.24 * Math.min(1, w.store[i] / 40))
}

function put(out: Uint8ClampedArray | Uint8Array, W: number, x: number, y: number, c: ArrayLike<number>) {
  const o = (y * W + x) * 4
  out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255
}

/** Ground colour of site i. */
function ground(w: VmWorld, i: number): [number, number, number] {
  const nu = w.nut[i], v = nu <= 0 ? 0 : Math.min(1, Math.log2(1 + nu) / 6)
  const de = w.det[i], u = de <= 0 ? 0 : Math.min(1, Math.log2(1 + de) / 7)
  const f = w.isFertile(i) ? 6 : 0
  return [7 + 8 * v + 30 * u + f, 9 + 22 * v + 14 * u + f, 14 + 52 * v + 4 * u + f]
}

const GOLD = [255, 205, 60]
const SPORE = [200, 90, 255]

/**
 * The world at SCALE pixels per site into `out` (RGBA, width n*SCALE). A cell is a 3x3 block; the pixels between two
 * bonded cells are filled (gold when food or mail moved along that bond this step), so bodies read as one piece.
 */
export function paintWorld(w: VmWorld, out: Uint8ClampedArray | Uint8Array) {
  const n = w.n, W = n * SCALE
  for (let i = 0; i < w.nn; i++) {
    const x0 = (i % n) * SCALE, y0 = ((i / n) | 0) * SCALE
    const g = ground(w, i)
    for (let dy = 0; dy < SCALE; dy++) for (let dx = 0; dx < SCALE; dx++) put(out, W, x0 + dx, y0 + dy, g)
    if (w.alive[i]) {
      const c = cellColour(w, i)
      for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) put(out, W, x0 + dx, y0 + dy, c)
      const b = w.bonds[i], sp = w.spark[i] | 0
      const dim = [c[0] * 0.75, c[1] * 0.75, c[2] * 0.75]
      // east bond: column 3, rows 0..2; south bond: row 3, columns 0..2 (each bond is drawn once, by its W/N cell)
      if (b & 2) {
        const j = w.nb[i * 4 + 1], gold = sp & 2 || w.spark[j] & 8
        for (let dy = 0; dy < 3; dy++) put(out, W, x0 + 3, y0 + dy, gold ? GOLD : dim)
      }
      if (b & 4) {
        const j = w.nb[i * 4 + 2], gold = sp & 4 || w.spark[j] & 1
        for (let dx = 0; dx < 3; dx++) put(out, W, x0 + dx, y0 + 3, gold ? GOLD : dim)
      }
    } else if (w.spore[i] >= 0) {
      put(out, W, x0 + 1, y0 + 1, SPORE)
    }
  }
}

/** One row of the world (1 pixel per site) as RGBA at out[o..], for the space-time strip. */
export function paintRow(w: VmWorld, y: number, out: Uint8ClampedArray | Uint8Array, o: number) {
  for (let x = 0; x < w.n; x++) {
    const i = y * w.n + x
    const c = w.alive[i] ? cellColour(w, i) : w.spore[i] >= 0 ? SPORE : ground(w, i)
    out[o + x * 4] = c[0]; out[o + x * 4 + 1] = c[1]; out[o + x * 4 + 2] = c[2]; out[o + x * 4 + 3] = 255
  }
}

/**
 * The gallery: up to `shapes.length` body silhouettes side by side, each in a `box` x `box` tile at (ox, oy) of an RGBA
 * buffer `W` wide. A tile's bar along the bottom shows how many bodies have the shape (white, relative to the first)
 * and the infected share (magenta).
 */
export function paintGallery(shapes: ShapeCount[], out: Uint8ClampedArray | Uint8Array, W: number, ox: number, oy: number, box: number, slots = 5) {
  const bg = [16, 20, 24], frame = [40, 48, 56]
  const top = shapes[0]?.count ?? 1
  for (let k = 0; k < slots; k++) {
    const bx = ox + k * box
    for (let y = 0; y < box; y++) for (let x = 0; x < box; x++) put(out, W, bx + x, oy + y, x === 0 || y === 0 || x === box - 1 || y === box - 1 ? frame : bg)
    const s = shapes[k]
    if (!s) continue
    let mx = 0, my = 0
    for (const [a, b] of s.cells) { if (a > mx) mx = a; if (b > my) my = b }
    const inner = box - 16
    const px = Math.max(2, Math.min(14, Math.floor(inner / (Math.max(mx, my) + 1))))
    const cx = bx + ((box - (mx + 1) * px) >> 1), cy = oy + ((box - 10 - (my + 1) * px) >> 1)
    const col = hsl(sigHue(s.sig), 0.72, 0.55)
    for (const [a, b] of s.cells) {
      for (let y = 1; y < px; y++) for (let x = 1; x < px; x++) put(out, W, cx + a * px + x, cy + b * px + y, col)
    }
    const barW = Math.max(1, Math.round((box - 8) * s.count / top)), infW = Math.round(barW * s.infected / Math.max(1, s.count))
    for (let y = box - 7; y < box - 3; y++) for (let x = 0; x < barW; x++) put(out, W, bx + 4 + x, oy + y, x < infW ? [230, 60, 230] : [210, 210, 210])
  }
}

/** RGBA to packed RGB (for the PNG writer). */
export function rgbaToRgb(rgba: Uint8ClampedArray | Uint8Array): Uint8Array {
  const out = new Uint8Array((rgba.length / 4) * 3)
  for (let p = 0, q = 0; p < rgba.length; p += 4, q += 3) { out[q] = rgba[p]; out[q + 1] = rgba[p + 1]; out[q + 2] = rgba[p + 2] }
  return out
}
