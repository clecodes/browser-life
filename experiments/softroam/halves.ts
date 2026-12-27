/**
 * Shared readout for the round-2 builder watches (docs/builder-game-brainstorm-2026-12-26.md): who lives in each half of
 * a Soft Roam 3D tank. The tank is cut at x = spanXZ * cut (default a half) (x wraps, so the two halves also meet at x = 0). A body counts
 * in the half its root cell stands in.
 */

import { R3_NONE, type Roam3dSnapshot } from '@bl/softroam3d-ref';
import { bodiesOf } from '../../apps/lab/src/jars/pipe.ts';

export interface Half {
  cells: number;
  bodies: number;
  meanSize: number;
  largest: number;
  /** Cells by family, and the family holding the most cells (0 when empty) with its share. */
  families: Record<number, number>;
  top: number;
  topShare: number;
  /** Cells whose cid is above `bornAfter`: born since the last reading. */
  born: number;
}

/** The root slot of a body: its oldest cell with no mother (the fallback is its oldest cell). */
export const rootOf = (snap: Roam3dSnapshot, slots: number[]): number => slots.find((s) => snap.cells.mother[s] === R3_NONE) ?? slots[0];

export function halves(snap: Roam3dSnapshot, spanXZ: number, bornAfter: number, cut = 0.5): [Half, Half] {
  const c = snap.cells;
  const out: [Half, Half] = [0, 1].map(() => ({ cells: 0, bodies: 0, meanSize: 0, largest: 0, families: {}, top: 0, topShare: 0, born: 0 })) as [Half, Half];
  for (const slots of bodiesOf(snap)) {
    const h = out[c.x[rootOf(snap, slots)] < spanXZ * cut ? 0 : 1];
    h.bodies++;
    h.cells += slots.length;
    h.largest = Math.max(h.largest, slots.length);
    for (const s of slots) {
      h.families[c.fam[s]] = (h.families[c.fam[s]] ?? 0) + 1;
      if (c.cid[s] > bornAfter) h.born++;
    }
  }
  for (const h of out) {
    if (h.cells === 0) continue;
    h.meanSize = h.cells / h.bodies;
    for (const [f, n] of Object.entries(h.families)) if (n > (h.families[h.top] ?? 0)) h.top = Number(f);
    h.topShare = h.families[h.top] / h.cells;
  }
  return out;
}

export const fmtHalf = (h: Half): string =>
  `${h.cells}c/${h.bodies}b mean ${h.meanSize.toFixed(1)} max ${h.largest} top f${h.top} ${(100 * h.topShare).toFixed(0)}% born ${h.born}`;

/** Family shares as "f5 62% f2 30% ..." (families of at least 2% only). */
export const fmtFamilies = (h: Half): string =>
  Object.entries(h.families).sort((a, b) => b[1] - a[1]).filter(([, n]) => n >= 0.02 * h.cells)
    .map(([f, n]) => `f${f} ${((100 * n) / h.cells).toFixed(0)}%`).join(' ');
