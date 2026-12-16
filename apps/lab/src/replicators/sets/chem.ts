/**
 * The chemistry of the `sets` world: short binary polymers, and a fixed sparse table of which kind catalyses which
 * join or cut. The table is drawn once from CHEM_SEED and is the same in every run, seed and condition.
 *
 * Kinds are binary strings of length 1..MAXLEN. Kind id = (1 << len) - 2 + bits, so ids 0 and 1 are the monomers
 * '0' and '1', 2..5 the dimers (monomers and dimers together are the food, FOOD_KINDS), 6..13 the trimers, and so
 * on up to NK - 1. Only kinds of length >= minCatLen catalyse, and no kind catalyses its own formation or its own
 * cutting: nothing in this chemistry makes itself.
 */
import { Rng } from '../rng.ts';

export const MAXLEN = 5;
export const NK = (1 << (MAXLEN + 1)) - 2; // 62 kinds
export const LEN = new Int32Array(NK);
export const BITS = new Int32Array(NK);
export const ONES = new Int32Array(NK);
for (let len = 1; len <= MAXLEN; len++) for (let b = 0; b < 1 << len; b++) {
  const k = (1 << len) - 2 + b; LEN[k] = len; BITS[k] = b;
  let o = 0; for (let x = b; x; x >>= 1) o += x & 1; ONES[k] = o;
}
export const kindId = (len: number, bits: number) => (1 << len) - 2 + bits;
/** The kind made by joining a then b, or -1 if it would be longer than MAXLEN. */
export function joinOf(a: number, b: number): number {
  const l = LEN[a] + LEN[b];
  return l > MAXLEN ? -1 : kindId(l, (BITS[a] << LEN[b]) | BITS[b]);
}
export const FOOD_KINDS = 6;
export function kindName(k: number): string { return BITS[k].toString(2).padStart(LEN[k], '0'); }

/** Table knobs. Each reaction gets `tries` chances, each with probability pJoin (pCut), to gain a catalyst chosen
 *  uniformly among kinds of length >= minCatLen, with rate constant 2^u, u uniform in 0..kSpan-1. */
export interface ChemKnobs { pJoin: number; pCut: number; tries: number; minCatLen: number; kSpan: number }
export const CHEM_KNOBS: ChemKnobs = { pJoin: 0.25, pCut: 0.1, tries: 3, minCatLen: 3, kSpan: 8 };
export const CHEM_SEED = 104;

/** Catalysis edges grouped by catalyst. Join edge: c catalyses a + b -> p at rate k. Cut edge: c catalyses
 *  x -> a + b at rate k. */
export interface Chemistry {
  joinStart: Int32Array; join: Int32Array; // per catalyst c: rows joinStart[c]..joinStart[c+1], 4 ints (a, b, p, k)
  cutStart: Int32Array; cut: Int32Array;   // per catalyst c: rows, 4 ints (x, a, b, k)
  edges: number;
}

export function drawChemistry(seed: number, knobs: ChemKnobs): Chemistry {
  const rng = new Rng(0x5e75 ^ Math.imul(seed, 0x9e3779b1));
  const lo = kindId(knobs.minCatLen, 0), ncat = NK - lo;
  const den = 1 << 20, pj = Math.round(knobs.pJoin * den), pc = Math.round(knobs.pCut * den);
  const joins: number[][] = [], cuts: number[][] = [];
  for (let c = 0; c < NK; c++) { joins.push([]); cuts.push([]); }
  let edges = 0;
  // Joins in fixed order: every ordered pair (a, b) whose product fits.
  for (let a = 0; a < NK; a++) for (let b = 0; b < NK; b++) {
    const p = joinOf(a, b); if (p < 0 || LEN[p] <= 2) continue; // dimers form by the food chemistry, uncatalysed
    for (let t = 0; t < knobs.tries; t++) {
      if (rng.int(den) >= pj) continue;
      const c = lo + rng.int(ncat), u = rng.int(knobs.kSpan);
      if (c === p) continue;
      joins[c].push(a, b, p, 1 << u); edges++;
    }
  }
  // Cuts: every polymer at every cut point.
  for (let x = FOOD_KINDS; x < NK; x++) for (let at = 1; at < LEN[x]; at++) {
    const lb = LEN[x] - at;
    const a = kindId(at, BITS[x] >> lb), b = kindId(lb, BITS[x] & ((1 << lb) - 1));
    for (let t = 0; t < knobs.tries; t++) {
      if (rng.int(den) >= pc) continue;
      const c = lo + rng.int(ncat), u = rng.int(knobs.kSpan);
      if (c === x) continue;
      cuts[c].push(x, a, b, 1 << u); edges++;
    }
  }
  const pack = (rows: number[][]) => {
    const start = new Int32Array(NK + 1); let n = 0;
    for (let c = 0; c < NK; c++) { start[c] = n; n += rows[c].length / 4; }
    start[NK] = n;
    return { start, flat: Int32Array.from(rows.flat()) };
  };
  const j = pack(joins), c = pack(cuts);
  return { joinStart: j.start, join: j.flat, cutStart: c.start, cut: c.flat, edges };
}

let cached: Chemistry | null = null;
/** The one chemistry every run uses. */
export function chemistry(): Chemistry { return (cached ??= drawChemistry(CHEM_SEED, CHEM_KNOBS)); }
