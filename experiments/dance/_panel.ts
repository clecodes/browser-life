/** Hand-made dances for the assays. Each is 48 beats of (heading 0..15, push 0..3). */
import { beatOf, founderDance, hash } from '../../apps/lab/src/dance/kernel.ts';

const beats = (fn: (k: number) => [number, number]): number[] => Array.from({ length: 48 }, (_, k) => beatOf(...fn(k)));

/** A hard dash east and back, four times a round. */
export const dash = beats((k) => [k % 12 < 6 ? 0 : 8, 3]);
/** A figure of eight: one loop one way, one loop the other, then both again. */
export const eight = beats((k) => [k % 24 < 12 ? (k % 12) * 4 / 3 | 0 : (16 - ((k % 12) * 4 / 3 | 0)) & 15, 3]);
/** The plain circle flown in bursts: push, coast, push, coast. */
export const stutter = beats((k) => [k, k % 4 < 2 ? 3 : 0]);
/** A triangle: three hard strokes a third of a turn apart, twice a round. */
export const triangle = beats((k) => [[0, 5, 11][(k / 8 | 0) % 3]!, 3]);
/** A hook: a long stroke out, a small tight loop, and back. */
export const hook = beats((k) => (k < 14 ? [2, 3] : k < 30 ? [(2 + (k - 14) * 2) & 15, 2] : [10, 3]));
/** A slow wide circle with a hard dash across it once a round. */
export const slash = beats((k) => (k < 36 ? [(k * 16 / 36) | 0, 1] : [k < 42 ? 4 : 12, 3]));

/** A scribble nobody designed: a new heading and push every four beats, from a hash. */
export const scribble = (n: number): number[] => beats((k) => {
  const h = hash(977, n, k >> 2, 0);
  return [h % 16, 1 + ((h >>> 8) % 3)];
});

export const panel = (): { name: string; dance: number[] }[] => [
  { name: 'circle', dance: founderDance() },
  { name: 'dash', dance: dash }, { name: 'eight', dance: eight }, { name: 'stutter', dance: stutter },
  { name: 'triangle', dance: triangle }, { name: 'hook', dance: hook }, { name: 'slash', dance: slash },
  ...Array.from({ length: 9 }, (_, n) => ({ name: `scribble ${n + 1}`, dance: scribble(n + 1) })),
];
