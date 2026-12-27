// Shared by the suitor tools: outlines as text, and how different two crests are.
import { FRAME, pixels, SUITOR, type SuitorWorld } from '../../apps/lab/src/suitor/kernel.ts';

export const RUNS = 'runs/ideas-2026-12-24/suitor';

/** An outline as 144 hex digits, six a row. */
export const hex = (rows: ArrayLike<number>): string => Array.from({ length: FRAME }, (_, y) => rows[y].toString(16).padStart(6, '0')).join('');
export const unhex = (s: string): Int32Array => Int32Array.from({ length: FRAME }, (_, y) => parseInt(s.slice(y * 6, y * 6 + 6), 16));

/** Pixels that are on in one picture and off in the other. */
export function differ(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const x = new Int32Array(FRAME);
  for (let y = 0; y < FRAME; y++) x[y] = a[y] ^ b[y];
  return pixels(x);
}

/** The crest alone: the pixels of an outline that lie outside the plain one. */
export function crestRows(rows: ArrayLike<number>, plain: ArrayLike<number>): Int32Array {
  return Int32Array.from({ length: FRAME }, (_, y) => rows[y] & ~plain[y]);
}

/** A tank's suitors as its distinct outlines and how many wear each, commonest first. */
export type Looks = [string, number][];
export function looksOf(w: SuitorWorld): Looks {
  const m = new Map<string, number>();
  for (const a of w.animals) if (a.sex === SUITOR) { const k = hex(a.rows); m.set(k, (m.get(k) ?? 0) + 1); }
  return [...m].sort((p, q) => q[1] - p[1] || (p[0] < q[0] ? -1 : 1));
}

/**
 * How different the crests of two sets of suitors are, over every pair with one suitor from each set. Crests are
 * compared pixel for pixel, with the bodies lined up, and only pixels outside the plain outline count (the pixels a
 * crest takes out of the body are the same for any crest of that size, so they would make different crests look alike).
 *
 *   pixels  the mean number of crest pixels that one of the pair has and the other does not
 *   share   those pixels as a share of all the crest pixels in the pairs: 0 the same crest, 1 nothing in common
 *
 * Either is null when there is nothing to measure: no pair, or no crest in any pair. With `same`, the two sets are one
 * tank and a suitor is not paired with itself.
 */
export function apart(a: Looks, b: Looks, plain: ArrayLike<number>, same = false): { pixels: number | null; share: number | null; pairs: number } {
  const crests = (l: Looks) => l.map(([h, n]) => { const rows = crestRows(unhex(h), plain); return { rows, n, size: pixels(rows) }; });
  const A = crests(a), B = same ? A : crests(b);
  let pairs = 0, sum = 0, base = 0;
  for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) {
    const n = same && i === j ? A[i].n * (A[i].n - 1) : A[i].n * B[j].n;
    if (!n) continue;
    pairs += n;
    sum += n * differ(A[i].rows, B[j].rows);
    base += n * (A[i].size + B[j].size);
  }
  return { pixels: pairs ? sum / pairs : null, share: base ? sum / base : null, pairs };
}
