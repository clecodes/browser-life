/**
 * Readouts. Nothing in the world reads these. They are worked out from the outlines and the mother links alone.
 */
import { type Animal, birthsApart, contact, dentDepth, type HeirloomWorld, PIECES, TAIL } from './kernel.ts';

export { birthsApart };

/** An outline with its size taken out: each piece as a share of the mean piece. */
export function shapeOf(r: number[]): number[] {
  let sum = 0;
  for (const v of r) sum += v;
  return r.map((v) => (v * PIECES) / sum);
}

/** How unlike two shapes are: the mean difference between matching pieces, as a share of the mean piece. Outlines do
 *  not turn in this world, so pieces are matched as they lie. */
export function unlike(a: number[], b: number[]): number {
  let d = 0;
  for (let i = 0; i < PIECES; i++) d += Math.abs(a[i] - b[i]);
  return d / PIECES;
}

/** Out of round: the spread of the pieces about their mean, as a share of the mean. 0 for a circle. */
export function outOfRound(r: number[]): number {
  const s = shapeOf(r);
  let q = 0;
  for (const v of s) q += (v - 1) ** 2;
  return Math.sqrt(q / PIECES);
}

/** Knobbliness: how far a piece stands above or below the line between its neighbours, on average, as a share of the
 *  mean piece. 0 for a circle, and for any smooth oval nearly 0. */
export function knobbly(r: number[]): number {
  const s = shapeOf(r);
  let q = 0;
  for (let i = 0; i < PIECES; i++) q += Math.abs(s[i] - (s[(i + 31) & 31] + s[(i + 1) & 31]) / 2);
  return q / PIECES;
}

/** Of 32 stones of the given weight, one from each direction, each aimed through the centre, the share this shell would
 *  live through. Uses the kernel's own crush test, and changes nothing. It is a gauge, not a promise: a stone off
 *  centre can still kill a shell that scores 1, and so can a second knock. */
export function proof(r: number[], blow: number, weight = TAIL): number {
  let lived = 0;
  for (let d = 0; d < PIECES; d++) {
    const j = contact(r, d, 0);
    if (j < 0 || dentDepth(r, j, blow, weight) < r[j]) lived++;
  }
  return lived / PIECES;
}

export interface Readout {
  step: number;
  animals: number;
  /** Middle generation of the living. */
  gen: number;
  births: number; crushed: number; stuck: number; hits: number; tornPieces: number;
  outOfRound: number; knobbly: number;
  /** Share of heaviest and of middling (2^3) stones lived through, over all animals and directions. */
  proofHeavy: number; proofMid: number;
  /** Mean unlikeness of pairs of living animals: 1, 2, 3 to 4 and 5 to 8 births apart, and pairs with no shared
   *  ancestor in four mothers. The pair counts follow in the same order. null where there are no pairs. */
  unlike: (number | null)[];
  pairs: number[];
  /** The look-alike test. For each animal, its nearest look-alike is sought among the others, leaving out its mother
   *  and daughters (they share a shell by rule) and any animal unlike it by less than 0.5% (no eye could tell them
   *  apart, and an unknocked copy is not evidence). kinNearest: of animals that have a relative two to four births
   *  apart among those left, the share whose nearest look-alike is such a relative (a tie with a stranger counts
   *  against). kinChance: the share expected if looks told nothing, the relatives' share of those left. */
  kinNearest: number | null;
  kinChance: number | null;
}

const BINS = [1, 2, 4, 8];
export function readout(w: HeirloomWorld): Readout {
  const a = w.animals, n = a.length, shapes = a.map((x) => shapeOf(x.r));
  const sum = [0, 0, 0, 0, 0], pairs = [0, 0, 0, 0, 0];
  // For each animal: its nearest look-alike so far, whether a relative is at that distance, whether a stranger is,
  // and how many relatives and how many animals in all it could have picked.
  const nearest = new Array<number>(n).fill(Infinity), kinAt = new Array<boolean>(n).fill(false), otherAt = new Array<boolean>(n).fill(false);
  const kin = new Array<number>(n).fill(0), choices = new Array<number>(n).fill(0);
  const offer = (i: number, d: number, close: boolean) => {
    choices[i]++;
    if (close) kin[i]++;
    if (d < nearest[i]) { nearest[i] = d; kinAt[i] = false; otherAt[i] = false; }
    if (d === nearest[i]) { if (close) kinAt[i] = true; else otherAt[i] = true; }
  };
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const apart = birthsApart(a[i], a[j]), d = unlike(shapes[i], shapes[j]);
      const bin = apart ? BINS.findIndex((b) => apart <= b) : 4;
      sum[bin] += d; pairs[bin]++;
      if (apart === 1 || d < 0.005) continue;
      offer(i, d, apart >= 2 && apart <= 4);
      offer(j, d, apart >= 2 && apart <= 4);
    }
  }
  let asked = 0, right = 0, chance = 0;
  for (let i = 0; i < n; i++) {
    if (!kin[i]) continue;
    asked++;
    if (kinAt[i] && !otherAt[i]) right++;
    chance += kin[i] / choices[i];
  }
  const mean = (f: (x: Animal) => number) => (n ? a.reduce((s, x) => s + f(x), 0) / n : 0);
  const gens = a.map((x) => x.gen).sort((p, q) => p - q);
  return {
    step: w.step, animals: n, gen: gens[n >> 1] ?? 0,
    births: w.births, crushed: w.crushed, stuck: w.stuck, hits: w.hits, tornPieces: w.tornPieces,
    outOfRound: mean((x) => outOfRound(x.r)), knobbly: mean((x) => knobbly(x.r)),
    proofHeavy: mean((x) => proof(x.r, w.cfg.blow)), proofMid: mean((x) => proof(x.r, w.cfg.blow, 3)),
    unlike: sum.map((s, i) => (pairs[i] ? s / pairs[i] : null)), pairs,
    kinNearest: asked ? right / asked : null, kinChance: asked ? chance / asked : null,
  };
}
