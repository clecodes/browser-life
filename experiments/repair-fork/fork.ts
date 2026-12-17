import {
  cellCount,
  cloneState,
  encodeGenome,
  G,
  GENOME_CHANNELS,
  isLiving,
  stateHash,
  type WorldState,
} from "@bl/schema";
import { genome, keys } from "../plateau-access/protocol.ts";
export const clusters = [4, 10];
export const seeds = Array.from({ length: 32 }, (_, i) => 74301 + i);
export const retrospective = [74104, 74105, 74111];
export const parent = (lane: number) => clusters.indexOf(keys[lane][0]);
export const expand = <T>(sources: T[]) =>
  keys.map((_, i) => sources[parent(i)]);
export function rewrite(s: WorldState, key: number[]) {
  const base = encodeGenome(genome([key[0]]), 0, 1);
  const desired = encodeGenome(genome(key), 0, 1);
  const out = cloneState(s);
  const n = cellCount(s.cfg);
  if (s.step !== 3000 || s.cfg.mutRate !== 0) {
    throw Error("unexpected fork boundary");
  }
  let living = 0;
  for (let i = 0; i < n; i++) {
    if (!isLiving(s, i)) continue;
    living++;
    for (let w = 0; w < GENOME_CHANNELS; w++) {
      const p = w * n + i;
      if (s.genome[p] !== base[w]) throw Error("unexpected source genome " + w);
      if (w >= G.W0) out.genome[p] = desired[w];
    }
  }
  // Independently construct the expected byte deltas, leaving even inactive
  // genome storage untouched. Compare raw memory as well as the sham digest.
  const expected = s.genome.slice();
  for (let k = 1; k < key.length; k += 2) {
    const slot = key[k], shift = 8 * (slot % 4);
    for (let i = 0; i < n; i++) {
      if (isLiving(s, i)) {
        const p = (G.W0 + (slot >> 2)) * n + i;
        const value = (expected[p] >>> shift) & 255;
        expected[p] = (expected[p] & ~(255 << shift)) |
          (((value + key[k + 1]) & 255) << shift);
      }
    }
  }
  for (let j = 0; j < expected.length; j++) {
    if (out.genome[j] !== expected[j]) throw Error("wrong edit");
  }
  for (let j = 0; j < s.cells.length; j++) {
    if (out.cells[j] !== s.cells[j]) throw Error("physical difference");
  }
  if (
    out.step !== s.step || out.cfg !== s.cfg || out.lightIn !== s.lightIn ||
    out.heatOut !== s.heatOut || out.flux.some((v, i) => v !== s.flux[i])
  ) throw Error("ledger or config");
  if (key.length === 1 && stateHash(out) !== stateHash(s)) {
    throw Error("sham changed");
  }
  return { state: out, living };
}
export const forks = (s: WorldState[]) =>
  keys.map((k, i) => rewrite(s[parent(i)], k).state);
