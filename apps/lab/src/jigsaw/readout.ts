/**
 * What the tools and the page read off a sheet. Nothing here changes the world, and the world uses none of it.
 */
import { ENTRIES, type JigsawWorld, MAX_CELLS } from './kernel.ts';

/** The eight standard pulls: both directions, four seams a quarter of the side apart. */
export function routes(w: JigsawWorld): number[] {
  const out: number[] = [];
  for (let dir = 0; dir < 2; dir++) for (let k = 0; k < 4; k++) out.push(w.route(dir, (k * w.S) >> 2).cost);
  return out;
}

/**
 * Strength: the cheapest route's length in per cent of the side, averaged over the eight standard pulls.
 * 100 is a straight cut. `none` says how many of the eight had no route at all: a reading with `none` above 0 is an
 * average over fewer pulls and must not be set beside the others (with all eight missing, `mean` is not a number).
 */
export function strength(w: JigsawWorld): { mean: number; least: number; none: number } {
  const all = routes(w), found = all.filter((c) => c >= 0);
  const pct = (c: number) => (100 * c) / w.S;
  return { mean: found.length ? pct(found.reduce((a, b) => a + b, 0) / found.length) : NaN, least: found.length ? pct(Math.min(...found)) : NaN, none: all.length - found.length };
}

/**
 * Edge length of every cell, counted in pixel sides, and how wavy that is: edge length over the edge of a square of
 * the same area. A square or any shape without dents scores 1 or a little more (a round pebble about 1.13), and dents
 * and knobs raise it.
 */
export function edges(w: JigsawWorld): { edge: Int32Array; wavy: (id: number) => number; middle: number } {
  const { S, own } = w, edge = new Int32Array(MAX_CELLS);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const a = own[y * S + x], r = own[y * S + ((x + 1) & (S - 1))], d = own[((y + 1) & (S - 1)) * S + x];
    if (a !== r) { edge[a]++; edge[r]++; }
    if (a !== d) { edge[a]++; edge[d]++; }
  }
  const wavy = (id: number) => (w.size[id] > 0 ? edge[id] / (4 * Math.sqrt(w.size[id])) : 0);
  const all = w.ids().map(wavy).sort((p, q) => p - q);
  return { edge, wavy, middle: all[all.length >> 1] ?? 0 };
}

/** The average table over living cells: one number from -1 to 1 for each of the 18 entries. */
export function meanTable(w: JigsawWorld): number[] {
  const sum = new Array<number>(ENTRIES).fill(0), ids = w.ids();
  for (const id of ids) for (let e = 0; e < ENTRIES; e++) sum[e] += w.table[id * ENTRIES + e];
  return sum.map((s) => (ids.length ? s / ids.length : 0));
}

/** Share of table entries, over all living cells, that are not "hold". */
export function changed(w: JigsawWorld): number {
  const ids = w.ids();
  let n = 0;
  for (const id of ids) for (let e = 0; e < ENTRIES; e++) if (w.table[id * ENTRIES + e]) n++;
  return ids.length ? n / (ids.length * ENTRIES) : 0;
}

/** Middle generation (divisions since a founder) of the living cells. */
export function generation(w: JigsawWorld): number {
  const g = w.ids().map((id) => w.gen[id]).sort((p, q) => p - q);
  return g[g.length >> 1] ?? 0;
}

/** A table as two rows of nine signs, not moved lately then moved lately: "+" push out, "." hold, "-" draw in. */
export function showTable(t: ArrayLike<number>): string {
  const row = (m: number) => Array.from({ length: 9 }, (_, n) => '-.+'[Math.round(t[n * 2 + m]) + 1]).join('');
  return `${row(0)} ${row(1)}`;
}

/** The other way: 18 signs (spaces ignored), not moved lately first, to a table. */
export function readTable(signs: string): number[] {
  const s = signs.replace(/[^-.+]/g, '');
  if (s.length !== 18) throw new Error('a table is 18 signs: nine bends not moved lately, then nine moved lately');
  return Array.from({ length: 18 }, (_, e) => '-.+'.indexOf(s[(e & 1) * 9 + (e >> 1)]) - 1);
}
