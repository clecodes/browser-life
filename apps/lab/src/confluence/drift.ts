import type { World } from "../wake/watch.ts";
import { edges, key, link, N, other, points, shift, Z } from "../wake/water.ts";

// Run before the tick during mixing. The film, loose grains and cooling
// grains stay in world coordinates. Return every old -> new contact address.
export function drift(
  w: World,
  tie?: { u: number; v: number },
): Map<number, number> {
  const s = w.sea;
  const headings = Array.from(
    { length: Z },
    (_, h) => key(s.seed, s.t + 1, 460000 + h) % 6,
  );
  const heading = (i: number) => headings[points[i].h];
  const blocked = new Set<number>();
  for (const k of s.bonded) {
    const { a, b } = edges[k];
    if (heading(a) !== heading(b)) {
      blocked.add(a);
      blocked.add(b);
    }
  }
  // The matched pin control transmits only the constraint on movement.
  const tether = new Map<number, number>();
  if (tie) {
    const a = s.grain.indexOf(tie.u),
      b = s.grain.indexOf(tie.v);
    if (a >= 0 && b >= 0) {
      tether.set(a, b);
      tether.set(b, a);
      if (heading(a) !== heading(b)) {
        blocked.add(a);
        blocked.add(b);
      }
    }
  }
  // Every shift within a layer is a permutation. Only a stationary
  // occupant can obstruct it, and there is exactly one upstream site.
  // Set iteration visits newly added vetoes until no more arrive.
  for (const i of blocked) {
    if (tether.has(i)) blocked.add(tether.get(i)!);
    for (const k of points[i].edges) if (s.voltage[k]) blocked.add(other(k, i));
    const upstream = shift(i, (heading(i) + 3) % 6);
    if (s.degree[upstream]) blocked.add(upstream);
  }

  const to = (i: number) => (blocked.has(i) ? i : shift(i, heading(i)));
  const grain = new Int32Array(N);
  const degree = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (!s.degree[i]) continue;
    const j = to(i);
    if (degree[j]) throw Error("Drift collision");
    degree[j] = s.degree[i];
    grain[j] = s.grain[i];
  }
  const moves = new Map<number, number>();
  const bonds: World["bonds"] = new Map();
  const voltage = new Uint16Array(edges.length);
  for (const k of s.bonded) {
    const { a, b } = edges[k];
    const j = link(to(a), to(b));
    const bond = w.bonds.get(k);
    if (j < 0 || bonds.has(j) || !bond || !s.voltage[k])
      throw Error("Invalid drift contact");
    if (grain[edges[j].a] !== bond.u || grain[edges[j].b] !== bond.v)
      throw Error("Drift changed contact identity");
    moves.set(k, j);
    bonds.set(j, bond);
    voltage[j] = s.voltage[k];
  }

  s.grain = grain;
  s.degree = degree;
  s.voltage = voltage;
  s.bonded = new Set(bonds.keys());
  w.bonds = bonds;
  return moves;
}
