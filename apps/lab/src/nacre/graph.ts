// This observer only sees an undirected graph. No coordinates, lattice
// axes, site colours, age, or parent graph enter the decoder.
import { links } from "./lattice.ts";
export type Pair = [number, number];
export interface Reading {
  vertices: number;
  edges: number;
  components: number;
  rings: number;
  code: string | null;
}
export function read(pairs: Pair[]): Reading {
  const adj = new Map<number, number[]>();
  function add(i: number, j: number) {
    if (!adj.has(i)) adj.set(i, []);
    adj.get(i)!.push(j);
  }
  for (const [a, b] of pairs) {
    add(a, b);
    add(b, a);
  }
  const time = new Map<number, number>(),
    low = new Map<number, number>();
  const bridges: Pair[] = [];
  function visit(i: number, parent: number) {
    const t = time.size + 1;
    time.set(i, t);
    low.set(i, t);
    for (const j of adj.get(i)!) {
      if (j === parent) continue;
      if (!time.has(j)) {
        visit(j, i);
        if (low.get(j)! > t) bridges.push([i, j]);
        low.set(i, Math.min(low.get(i)!, low.get(j)!));
      } else low.set(i, Math.min(low.get(i)!, time.get(j)!));
    }
  }
  let components = 0;
  for (const i of adj.keys())
    if (!time.has(i)) {
      components++;
      visit(i, -1);
    }
  const result: Reading = {
    vertices: adj.size,
    edges: pairs.length,
    components,
    rings: 0,
    code: null,
  };
  for (const [i, j] of bridges) {
    adj.set(
      i,
      adj.get(i)!.filter((v) => v !== j),
    );
    adj.set(
      j,
      adj.get(j)!.filter((v) => v !== i),
    );
  }
  const part = new Map<number, number>(),
    cycles: number[][] = [];
  for (const i of adj.keys())
    if (!part.has(i)) {
      const block = new Set([i]);
      for (const v of block) for (const j of adj.get(v)!) block.add(j);
      for (const v of block) part.set(v, cycles.length);
      if (
        block.size !== 6 ||
        [...block].some((v) => adj.get(v)!.length !== 2)
      ) {
        cycles.push([]);
        continue;
      }
      const ring = [i];
      while (ring.length < 6) {
        const v = adj.get(ring.at(-1)!)!.find((j) => !ring.includes(j));
        if (v === undefined) return result;
        ring.push(v);
      }
      result.rings++;
      cycles.push(ring);
    }
  // All edges count, including unrelated debris. The bridge quotient must
  // be one path. Distances on its inner cycles are the inherited feature.
  if (components !== 1 || result.rings !== cycles.length || cycles.length < 3)
    return result;
  const out = cycles.map(() => [] as Pair[]);
  for (const [a, b] of bridges) {
    out[part.get(a)!].push([a, part.get(b)!]);
    out[part.get(b)!].push([b, part.get(a)!]);
  }
  if (out.some((v) => v.length > 2)) return result;
  let node = out.findIndex((v) => v.length === 1),
    prior = -1;
  const sequence: number[] = [];
  while (node >= 0) {
    const ports = out[node];
    if (ports.length === 2) {
      const [a, b] = ports.map(([p]) => cycles[node].indexOf(p));
      const gap = Math.abs(a - b);
      if (gap === 0) return result;
      sequence.push(Math.min(gap, 6 - gap));
    }
    const next = ports.find(([, v]) => v !== prior);
    prior = node;
    node = next ? next[1] : -1;
  }
  if (sequence.length === cycles.length - 2)
    result.code = [sequence.join(""), sequence.reverse().join("")].sort()[0];
  return result;
}
export function pairsOf(bond: Uint16Array) {
  const pairs: Pair[] = [];
  for (let e = 0; e < bond.length; e++)
    if (bond[e]) pairs.push([links[e].a, links[e].b]);
  return pairs;
}
export const inspect = (bond: Uint16Array) => read(pairsOf(bond));
