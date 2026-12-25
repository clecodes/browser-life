/** The lab and the CLI use the same specks, preparation and microscope. */
import type { SoftRoamWorld } from './kernel.ts';
import type { SoftRoamOptions } from './view.ts';
import { REACH, SPECK_RULES, type CompartmentRules } from './compartments.ts';

export const SLOPE = ['slow', 'leaker', 'one', 'two'] as const;
export type Stage = typeof SLOPE[number];
export type Preparation = 'founders' | 'mixed' | 'control' | Stage;
export const isStage = (p: string): p is Stage => SLOPE.some(stage => stage === p);

export function speckOptions(seed: number, prep: Preparation, rules: CompartmentRules = SPECK_RULES): SoftRoamOptions {
  if (![1, 2, 3, 4].includes(seed)) throw new Error('This probe is for seen seeds 1–4 only');
  if (!['founders', 'control', 'mixed'].includes(prep) && !isStage(prep)) throw new Error('Unknown preparation');
  if ((prep === 'mixed' || prep === 'two') && rules.room < 2) throw new Error('A prepared pair needs at least two places');
  const founders = prep === 'slow' ? 180 : prep === 'two' ? 300 : prep === 'mixed' || isStage(prep) ? 240 : 120;
  return {
    seed, start: 'grown-specks', founders, preparation: prep,
    planMut: 0, mut: prep === 'founders' ? (rules.tide ? 0.35 : 0.2) : 0, day: rules.dayLength ?? 200,
    size: rules.tide ? 64 : 128,
    overrides: { life: 500, birthStore: 60, minStore: 15, bite: 8, leakCell: 0.16, thrustMax: 1024, compartments: rules,
      ...(rules.tide ? { matter: 64000, maxCells: 4608, patchFood: 800, patchEvery: 8, startPatches: 12,
        patchRadius: 3, year: 3000, winter: 0.5, patchSeason: true, leakCell: 0.08, bite: 16 } : {}),
      ...(rules.spring ? { matter: 128000, maxCells: 8704, patchEvery: 4, patchFood: 1200, patchRadius: 5,
        winter: 0.8, bite: 32 } : {}) },
  };
}

/** Unscored fixtures only. First 120 alternate the two competitors.
 * Every additional cell has already been paid for by found(). */
export function preparePairs(w: SoftRoamWorld, prep: Stage | 'mixed' = 'mixed'): void {
  const p = w.compartments;
  if (!p || w.cfg.mut || w.step || w.nextCid !== speckOptions(w.cfg.seed, prep, p.rules).founders! + 1)
    throw new Error('Wrong population for an unmutating diagnostic');
  const slots: number[] = [];
  for (let c = 0; c < w.cap; c++) if (w.alive[c]) slots[w.cid[c] - 1] = c;
  let next = 120;
  for (let i = 0; i < 120; i++) {
    const stage = prep === 'mixed' ? (i % 2 ? 'two' : undefined) : SLOPE[SLOPE.indexOf(prep) - 1 + (i % 2)];
    if (!stage) continue;
    const h = slots[i], l = slots[next++];
    p.setRim(h, [0, 0, 0, 0, 0, 3, 3, 3, 0, 3, 3, 3, 0, 0, 0, 0]);
    p.setRim(l, Array(16).fill(1));
    p.digest[h] = stage === 'slow' ? 1 : 0;
    p.share[h] = stage === 'one' || stage === 'two' ? 1 : 0;
    p.leak[l] = stage === 'slow' ? 0 : 2;
    p.enter(h, l);
    if (stage === 'two') {
      const r = slots[next++];
      p.setRim(r, Array(16).fill(2));
      p.leak[r] = 1;
      p.enter(h, r);
    }
  }
}

export interface CellMark {
  id: number;
  host: number;
  x: number;
  y: number;
  radius: number;
  jobs: number[];
  membrane: number[];
  passed: number;
  rim: number[];
  angle: number;
  store: number;
  threshold: number;
  parent: number;
  founder: number;
  generation: number;
  origin: number;
  inputs: number[];
  pools: number[];
}

export function markers(w: SoftRoamWorld, alpha: number): CellMark[] {
  const p = w.compartments!;
  const marks: CellMark[] = [];
  const wrap = (x: number) => (x + w.size) % w.size;
  function mark(c: number, x: number, y: number, radius: number) {
    marks.push({ id: w.cid[c], host: p.hostCid[c], x: wrap(x), y: wrap(y), radius,
      jobs: Array.from(p.jobs.subarray(4 * c, 4 * c + 4)),
      membrane: [p.gulp[c], p.digest[c], p.leak[c], p.share[c]], passed: p.passed[c],
      rim: Array.from(p.rim.subarray(16 * c, 16 * c + 16)), angle: w.heading[c] * Math.PI / 512,
      store: w.store[c], threshold: p.splitAt(c), parent: p.parents[w.cid[c]], founder: p.founder[c],
      origin: p.origin[c], generation: p.generation[c],
      pools: p.solutes ? Array.from(p.solutes.pools.subarray(3 * c, 3 * c + 3)) : [],
      inputs: [w.ateFromGround(c), p.lightGain[c], p.recycled[c], p.flux[c]] });
  }
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c] || p.hostCid[c]) continue;
    const x = (w.x[c] - (1 - alpha) * w.dlt(w.prevX[c], w.x[c])) / 1024;
    const y = (w.y[c] - (1 - alpha) * w.dlt(w.prevY[c], w.y[c])) / 1024;
    const list = p.members.get(c);
    mark(c, x, y, p.rules.tide ? 0.5 : list ? 0.64 : 0.42);
    if (!list) continue;
    list.forEach((g, j) => {
      const angle = j * 2 * Math.PI / list.length;
      const r = list.length === 1 ? 0 : p.rules.tide ? 0.14 : list.length > 2 ? 0.34 : 0.25;
      const radius = p.rules.tide ? Math.min(list.length === 1 ? 0.16 : 0.09, 0.4 / list.length) : Math.min(0.225, 0.88 / list.length);
      mark(g, x + r * Math.cos(angle), y + r * Math.sin(angle), radius);
    });
  }
  return marks;
}

// Amber, mint, orchid and blue. Equal allocation makes a pearl grey speck.
export const palette = [[255, 177, 68], [74, 244, 164], [227, 129, 244], [96, 183, 255]];
export function paintSpecks(w: SoftRoamWorld, scale: number, alpha: number, out: Uint8ClampedArray | Uint8Array): void {
  const size = w.size * scale;
  for (let ty = 0; ty < w.size; ty++) for (let tx = 0; tx < w.size; tx++) {
    const light = w.light(tx, ty) / 12;
    const food = Math.min(80, 15 * Math.log2(1 + w.food[ty * w.size + tx]));
    for (let dy = 0; dy < scale; dy++) {
      let i = 4 * ((ty * scale + dy) * size + tx * scale);
      for (let dx = 0; dx < scale; dx++) {
        out[i++] = 6 + light * 0.65;
        out[i++] = 15 + light + food * 0.55;
        out[i++] = 29 + light + food;
        out[i++] = 255;
      }
    }
  }
  for (const m of markers(w, alpha)) {
    const cx = m.x * scale, cy = m.y * scale, radius = Math.max(0.8, m.radius * scale);
    const rgb = [0, 1, 2].map(k => m.jobs.reduce((s, b, j) => s + palette[j][k] * b / 16, 0));
    for (let y = Math.floor(cy - radius); y <= cy + radius; y++) for (let x = Math.floor(cx - radius); x <= cx + radius; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      let r = Math.hypot(dx, dy) / radius;
      let edge = rgb;
      if (m.rim.length) {
        const pos = (Math.atan2(dy, dx) - m.angle) * 8 / Math.PI;
        const j = Math.floor(pos), frac = pos - j;
        const a = m.rim[j & 15], b = m.rim[(j + 1) & 15];
        r *= 512 / ((1 - frac) * REACH[a] + frac * REACH[b]);
        edge = palette[frac < 0.5 ? a : b];
      }
      if (r > 1) continue;
      const i = 4 * (((y + size) % size) * size + ((x + size) % size));
      const rim = r > 0.76;
      for (let k = 0; k < 3; k++) out[i + k] = m.host && rim && radius > 2 ? 10 :
        Math.min(255, rim ? edge[k] * 1.15 : rgb[k] * (0.56 + 0.46 * Math.min(1, m.store / m.threshold) - dy * 0.17 / radius));
    }
  }
}
