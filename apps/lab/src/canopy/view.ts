// Pictures of a Canopy world, shared by the lab page and the headless tool. One pixel per site, RGBA.
import { type Canopy, CLS, KIND } from './kernel.ts'

export type ColourBy = 'clade' | 'strategy' | 'flow'

function hsl(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l)
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)]
}

/** Class colours: speck, canopy, understory, creeper, perched, epiphyte. */
export const CLASS_RGB: [number, number, number][] = [
  [0, 0, 0], [235, 90, 80], [70, 205, 110], [60, 150, 175], [200, 170, 60], [170, 120, 220], [255, 120, 210],
]
export const SEED_RGB: [number, number, number] = [240, 236, 210]
export const GRAZER_RGB: [number, number, number] = [255, 60, 160]

const mix32 = (x: number) => { x = Math.imul(x ^ (x >>> 16), 0x7feb352d); x = Math.imul(x ^ (x >>> 15), 0x846ca68b); return (x ^ (x >>> 16)) >>> 0 }

/** Whole world as RGBA. `cls` (from world.bodies().cls) is needed for colourBy 'strategy'. */
export function paintWorld(wd: Canopy, rgba: Uint8ClampedArray, by: ColourBy = 'clade', cls?: Uint8Array) {
  const { w, h, cfg, kind } = wd
  const sun = cfg.sun << 8, murk = h - cfg.turbid, band0 = h - cfg.band
  for (let i = 0; i < wd.nn; i++) {
    const o = i * 4, k = kind[i], y = (i / w) | 0
    let r: number, g: number, b: number
    if (k === KIND.body) {
      if (by === 'flow') {
        // teal = holds matter, gold = holds energy; brightness = how full
        const s = Math.min(1, wd.store[i] / 64), c = Math.min(1, wd.chg[i] / 1024)
        r = 30 + 225 * c; g = 60 + 120 * s + 80 * c; b = 50 + 190 * s * (1 - 0.6 * c)
      } else if (by === 'strategy' && cls) {
        const t = CLASS_RGB[cls[i]] ?? CLASS_RGB[0]
        r = t[0]; g = t[1]; b = t[2]
      } else {
        const ch = mix32(wd.clade[i] * 2654435761 + 7)
        const gh = wd.genomeHash(i)
        const hue = (ch % 360 + ((gh & 31) - 16)) % 360
        const [cr, cg, cb] = hsl((hue + 360) % 360, 0.55 + ((gh >>> 5) & 7) / 30, 0.42 + ((gh >>> 8) & 7) / 50)
        r = cr; g = cg; b = cb
      }
      if (wd.trt[i] & (1 << 16)) { r = Math.min(255, r + 40); b = Math.min(255, b + 40) }
    } else if (k === KIND.seed) { [r, g, b] = SEED_RGB }
    else if (k === KIND.grazer) { [r, g, b] = GRAZER_RGB }
    else {
      // water: deep blue-green, murkier toward the floor, with golden light where the sun reaches
      // light below 1/4 sun fades fast, so shade under a canopy and the murk read as dark
      // lit water is steel blue with warm sun shafts (a fixed shimmer per column, for looks only); shade and murk go navy
      const L = cfg.uniform ? 0.3 : Math.min(1, wd.lit[i] / sun)
      const beam = L * L, x = i % w
      const ray = 0.35 + 0.65 * Math.max(0, Math.sin(x * 0.37 + y * 0.09) * Math.sin(x * 0.11 + 1.3))
      const deep = y >= murk && !cfg.uniform ? (y - murk + 1) / cfg.turbid : 0
      r = 6 + 26 * beam + 70 * beam * ray + 18 * deep; g = 14 + 50 * beam + 46 * beam * ray + 10 * deep; b = 30 + 52 * beam - 6 * beam * ray - 14 * deep
      const nu = wd.nut[i]
      if (nu > 0 && (y >= band0 || cfg.uniform)) {
        const v = Math.min(1, Math.log2(1 + nu) / 7)
        r += 70 * v; g += 50 * v; b += 22 * v
      }
      const d = wd.det[i]
      if (d > 0) { const v = Math.min(1, Math.log2(1 + d) / 5); r += 90 * v; g += 52 * v; b += 20 * v }
    }
    rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = b; rgba[o + 3] = 255
  }
}

/** One line of the canopy-over-time strip: per column, gold where the floor is lit (a gap), else green by how high the tallest body stands. */
export function paintProfile(wd: Canopy, rgba: Uint8ClampedArray, o: number) {
  const { w, h, kind, cfg } = wd
  const open = wd.openFloor
  for (let x = 0; x < w; x++) {
    let top = h
    for (let y = 0; y < h; y++) if (kind[y * w + x] === KIND.body) { top = y; break }
    const q = o + x * 4
    if (!cfg.uniform && wd.lit[(h - 1) * w + x] >= open) {
      rgba[q] = 235; rgba[q + 1] = 190; rgba[q + 2] = 70
    } else if (top < h) {
      const t = 1 - top / h
      rgba[q] = 20 + 40 * t; rgba[q + 1] = 60 + 190 * t; rgba[q + 2] = 50 + 70 * t
    } else { rgba[q] = 12; rgba[q + 1] = 16; rgba[q + 2] = 24 }
    rgba[q + 3] = 255
  }
}

export { CLS }
