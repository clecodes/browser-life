/**
 * Observer-side family bookkeeping shared by the replicator prototypes: a tree of families (who was copied from
 * whom), a colour per family, and the "river" chart of family shares over time. Nothing here feeds back into a
 * world: no rule reads it, it draws nothing from a world's Rng, and it is left out of every digest.
 */
import { fnv } from './rng.ts';

function hsl(h: number, s: number, l: number): number {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return (f(0) << 16) | (f(8) << 8) | f(4);
}

/** Families by key (a hash of the heritable record). A founder family is slate; every new family takes its parent's
 *  hue moved a step round the wheel, so close relatives look alike and a long line of descent drifts in colour. */
export class Genealogy {
  private ids = new Map<number, number>();
  readonly parent: number[] = [];
  readonly born: number[] = [];
  readonly rgb: number[] = [];
  private hue: number[] = [];
  private roots = 0;

  get size(): number { return this.parent.length; }
  id(key: number): number { return this.ids.get(key) ?? -1; }

  /** The family with this key, made if new. `parentKey` null makes a founder family. */
  node(key: number, parentKey: number | null, t: number): number {
    const had = this.ids.get(key);
    if (had !== undefined) return had;
    const p = parentKey === null || parentKey === key ? -1 : this.node(parentKey, null, t);
    const id = this.parent.length, h = fnv([key]);
    let hue: number, sat: number, light: number;
    if (p < 0) { hue = (215 + 137 * this.roots++) % 360; sat = 0.22; light = 0.62; }
    else { hue = (this.hue[p] + ((h & 1) ? 1 : -1) * (18 + ((h >>> 1) % 30)) + 360) % 360; sat = 0.8; light = 0.46 + ((h >>> 8) % 20) / 100; }
    this.ids.set(key, id); this.parent.push(p); this.born.push(t); this.hue.push(hue); this.rgb.push(hsl(hue, sat, light));
    return id;
  }
}

export const RIVER_BG = 0x0a0c10;

/** Family shares over time. Each column is one sample; a family's band opens inside its parent's band. */
export class River {
  readonly ts: number[] = [];
  readonly cols: Map<number, number>[] = [];

  push(t: number, counts: Map<number, number>): void {
    this.ts.push(t); this.cols.push(counts);
    // Keep memory bounded on a long page run: drop every other sample.
    if (this.ts.length > 1200) for (let i = this.ts.length - 2; i > 0; i -= 2) { this.ts.splice(i, 1); this.cols.splice(i, 1); }
  }

  /** Draw into an RGBA buffer `stride` pixels wide, in the box (x0, y0, w, h). The time axis runs 0..tMax. Families
   *  that never held `minShare` of a column are drawn as part of their nearest shown ancestor. */
  draw(out: Uint8ClampedArray | Uint8Array, stride: number, x0: number, y0: number, w: number, h: number, tree: Genealogy, tMax: number, minShare = 0.03): void {
    const n = tree.size, peak = new Float64Array(n);
    for (const col of this.cols) {
      let tot = 0; for (const v of col.values()) tot += v;
      if (tot) for (const [id, v] of col) if (v / tot > peak[id]) peak[id] = v / tot;
    }
    const rep = new Int32Array(n), kids: number[][] = Array.from({ length: n }, () => []), roots: number[] = [];
    for (let id = 0; id < n; id++) {
      const p = tree.parent[id];
      if (p < 0 || peak[id] >= minShare) { rep[id] = id; if (p < 0) roots.push(id); else kids[rep[p]].push(id); }
      else rep[id] = rep[p];
    }
    const own = new Float64Array(n), sub = new Float64Array(n);
    let j = 0;
    for (let x = 0; x < w; x++) {
      const t = (x / Math.max(1, w - 1)) * tMax;
      while (j + 1 < this.ts.length && this.ts[j + 1] <= t) j++;
      const put = (ya: number, yb: number, rgb: number) => {
        for (let y = ya; y < yb; y++) { const o = ((y0 + y) * stride + x0 + x) * 4; out[o] = rgb >> 16; out[o + 1] = (rgb >> 8) & 255; out[o + 2] = rgb & 255; out[o + 3] = 255; }
      };
      if (!this.ts.length || this.ts[j] > t || t > this.ts[this.ts.length - 1]) { put(0, h, RIVER_BG); continue; }
      own.fill(0); sub.fill(0);
      let tot = 0;
      for (const [id, v] of this.cols[j]) { own[rep[id]] += v; tot += v; }
      if (!tot) { put(0, h, RIVER_BG); continue; }
      for (let id = n - 1; id >= 0; id--) if (rep[id] === id) { sub[id] += own[id]; const p = tree.parent[id]; if (p >= 0) sub[rep[p]] += sub[id]; }
      let acc = 0;
      const band = (amount: number, rgb: number) => { const ya = Math.round((acc / tot) * h); acc += amount; put(ya, Math.round((acc / tot) * h), rgb); };
      const place = (id: number) => {
        if (!sub[id]) return;
        band(own[id] / 2, tree.rgb[id]);
        for (const k of kids[id]) place(k);
        band(own[id] / 2, tree.rgb[id]);
      };
      for (const r of roots) place(r);
    }
  }
}
