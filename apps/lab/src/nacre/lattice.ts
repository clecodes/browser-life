// Axial triangular lattice, stacked vertically. Integer coordinates in the
// simulation. Only the lens computes Cartesian lengths.
export interface Site {
  q: number;
  r: number;
  h: number;
  edges: number[];
}
export interface Link {
  a: number;
  b: number;
  vertical: boolean;
  faces: number[];
}
export interface Face {
  corners: number[];
  edges: number[];
}
export const dirs = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [0, -1],
  [1, -1],
] as const;
export const radius = 4,
  height = 6;
const locations = new Map<number, number>();
const bonds = new Map<number, number>();
const lookup = new Map<string, number>();
export const sites: Site[] = [],
  links: Link[] = [],
  faces: Face[] = [];
const key = (q: number, r: number, h: number) => q + 16 + r * 32 + h * 1024;
export function site(q: number, r: number, h: number) {
  return locations.get(key(q, r, h)) ?? -1;
}
const pair = (a: number, b: number) =>
  Math.min(a, b) * sites.length + Math.max(a, b);
export const link = (a: number, b: number) =>
  a < 0 || b < 0 ? -1 : (bonds.get(pair(a, b)) ?? -1);
export const peer = (e: number, i: number) =>
  links[e].a === i ? links[e].b : links[e].a;
const tag = (corners: number[]) => [...corners].sort((a, b) => a - b).join(",");
export const face = (corners: number[]) => lookup.get(tag(corners)) ?? -1;
for (let h = 0; h < height; h++)
  for (let q = -radius; q <= radius; q++)
    for (let r = -radius; r <= radius; r++) {
      if (Math.abs(q + r) > radius) continue;
      locations.set(key(q, r, h), sites.length);
      sites.push({ q, r, h, edges: [] });
    }
function connect(a: number, b: number, vertical: boolean) {
  if (b < 0) return;
  const index = links.length;
  bonds.set(pair(a, b), index);
  links.push({ a, b, vertical, faces: [] });
  sites[a].edges.push(index);
  sites[b].edges.push(index);
}
for (const [i, { q, r, h }] of sites.entries()) {
  for (let j = 0; j < 3; j++)
    connect(i, site(q + dirs[j][0], r + dirs[j][1], h), false);
  connect(i, site(q, r, h + 1), true);
}
function hollow(corners: number[]) {
  if (corners.includes(-1) || face(corners) >= 0) return;
  const edges = corners.map((v, i) =>
    link(v, corners[(i + 1) % corners.length]),
  );
  if (edges.includes(-1)) throw Error("Open lattice face");
  for (const e of edges) links[e].faces.push(faces.length);
  lookup.set(tag(corners), faces.length);
  faces.push({ corners, edges });
}
for (const [i, { q, r, h }] of sites.entries()) {
  for (const [j, [dq, dr]] of dirs.entries()) {
    const [x, y] = dirs[(j + 1) % 6],
      b = site(q + dq, r + dr, h);
    hollow([i, b, site(q + x, r + y, h)]);
    if (j < 3) hollow([i, b, site(q + dq, r + dr, h + 1), site(q, r, h + 1)]);
  }
}

export interface Pose {
  q: number;
  r: number;
  turn: number;
  mirror: boolean;
}
export const origin: Pose = { q: 0, r: 0, turn: 0, mirror: false };
export function orient(q: number, r: number, p: Pose) {
  if (p.mirror) [q, r] = [r, q];
  for (let i = 0; i < p.turn; i++) [q, r] = [-r, q + r];
  return [q + p.q, r + p.r];
}
// Move a patch field without interpreting its contents. No material or
// graph is available to the next chamber.
export function relocate(mark: Uint16Array, from: Pose, to: Pose) {
  const moved = new Uint16Array(mark.length);
  const inverse = { ...origin, turn: (6 - from.turn) % 6 };
  const mapping = sites.map(({ q, r, h }) => {
    let [x, y] = orient(q - from.q, r - from.r, inverse);
    if (from.mirror) [x, y] = [y, x];
    const [u, v] = orient(x, y, to);
    return site(u, v, h);
  });
  let clipped = 0;
  for (let j = 0; j < mark.length; j++)
    if (mark[j]) {
      const dest = face(faces[j].corners.map((i) => mapping[i]));
      if (dest < 0) clipped += mark[j];
      else moved[dest] = mark[j];
    }
  return { moved, clipped };
}
