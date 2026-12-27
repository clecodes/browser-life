/** Which outlines may be drawn, and the draw itself (used by draw.ts). */
import { type Cells, sameForm } from '../climb/lib.ts';
import { roamHash } from '../../../apps/lab/src/roam/kernel.ts';

interface Entry { art: string; fertile: boolean; capped: boolean; settled: boolean; steady: boolean; plan: number[]; size: number }
export const cellsOf = (art: string): Cells => art.split('/').flatMap((row, y) => [...row].flatMap((ch, x) => (ch === '#' ? [[x, y]] : [])));
export function pot(ring: Entry[], founder: string, evolved: string[]): Entry[] {
  return ring.filter((o) => o.fertile && !o.capped && o.settled && o.steady && !sameForm(cellsOf(o.art), cellsOf(founder)) && !evolved.includes(o.art));
}
export function draw(list: Entry[], n: number, seed: number): Entry[] {
  const ticket = (o: Entry) => [...o.art].reduce((h, ch, i) => roamHash(h, i, ch.charCodeAt(0), 93), seed) >>> 0;
  const out: Entry[] = [];
  for (const o of [...list].sort((a, b) => ticket(a) - ticket(b) || (a.art < b.art ? -1 : 1))) {
    if (out.length < n && !out.some((q) => sameForm(cellsOf(q.art), cellsOf(o.art)))) out.push(o);
  }
  return out;
}
