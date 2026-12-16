import { dirs } from "../nacre/lattice.ts";
import { sin, key } from "../tidepool/water.ts";
export { dirs, key };
export const X = 18,
  Y = 12,
  Z = 6,
  N = X * Y * Z;
export const mod = (x: number, n: number) => ((x % n) + n) % n;
export const wrap = (x: number, n: number) => mod(x + n / 2, n) - n / 2;
// When r wraps, move q by half the width of that row to keep the
// Cartesian horizontal coordinate continuous across the seam.
export function site(q: number, r: number, h: number) {
  if (h < 0 || h >= Z) return -1;
  return mod(q + Math.floor(r / Y) * (Y / 2), X) + X * (mod(r, Y) + Y * h);
}
export const points = Array.from({ length: N }, (_, i) => {
  const q = i % X,
    r = Math.floor(i / X) % Y,
    h = Math.floor(i / X / Y);
  return {
    q,
    r,
    h,
    x: mod(q + r / 2, X),
    y: r,
    edges: [] as number[],
    near: [] as number[],
  };
});
export const centre = site(6, 6, 0);
export function shift(i: number, d: number, n = 1) {
  const { q, r, h } = points[i];
  return site(q + n * dirs[d][0], r + n * dirs[d][1], h);
}
export function above(i: number, h: number) {
  return h >= 0 && h < Z ? (i % (X * Y)) + h * X * Y : -1;
}
export interface Edge {
  a: number;
  b: number;
  axis: number;
  faces: number[];
  near: number[];
}
export interface Patch {
  sites: number[];
  edges: number[];
  next: number[];
}
export const edges: Edge[] = [],
  patches: Patch[] = [];
const ids = new Map<number, number>();
const pair = (i: number, j: number) => Math.min(i, j) * N + Math.max(i, j);
export const link = (i: number, j: number) => ids.get(pair(i, j)) ?? -1;
export const other = (e: number, i: number) =>
  edges[e].a === i ? edges[e].b : edges[e].a;
for (let i = 0; i < N; i++) {
  for (let d = 0; d <= 3; d++) {
    const j = d === 3 ? above(i, points[i].h + 1) : shift(i, d);
    if (j >= 0) {
      ids.set(pair(i, j), edges.length);
      points[i].edges.push(edges.length);
      points[j].edges.push(edges.length);
      points[i].near.push(j);
      points[j].near.push(i);
      edges.push({ a: i, b: j, axis: d, faces: [], near: [] });
    }
  }
}
for (const [k, e] of edges.entries())
  e.near = points[e.a].edges.concat(points[e.b].edges).filter((j) => j !== k);
// Two triangles and three vertical rectangles per interior site.
// Keep a canonical anchor so translating face fields takes one local step.
const addresses = new Int32Array(N * 5).fill(-1);
for (let i = 0; i < N; i++)
  for (let k = 0; k < 5; k++) {
    if (k >= 2 && points[i].h === Z - 1) continue;
    const j = shift(i, k < 2 ? 3 * k : k - 2);
    const sites =
      k < 2 ? [i, j, shift(i, 3 * k + 1)] : [i, j, j + X * Y, i + X * Y];
    const rim = sites.map((p, u) => link(p, sites[(u + 1) % sites.length]));
    addresses[5 * i + k] = patches.length;
    if (rim.includes(-1)) throw Error(JSON.stringify({ i, k, j, sites, rim }));
    for (const e of rim) edges[e].faces.push(patches.length);
    patches.push({ sites, edges: rim, next: [] });
  }
for (let i = 0; i < N; i++)
  for (let k = 0; k < 5; k++) {
    const f = addresses[i * 5 + k];
    if (f >= 0)
      patches[f].next = dirs.map((_, d) => addresses[5 * shift(i, d) + k]);
  }
export function sun(t: number, steady = false) {
  return steady ? 512 : 512 + (sin(Math.floor((mod(t, 337) * 360) / 337)) >> 1);
}
export function current(t: number, steady = false) {
  return steady ? 0 : Math.floor((mod(t, 191) * 6) / 191);
}
export function heat(t: number, steady = false) {
  return steady
    ? 512
    : 512 + (sin(Math.floor((mod(t - 38, 337) * 360) / 337)) >> 1);
}
