import {
  W,
  H,
  L,
  U,
  clip,
  key,
  water,
  type Mode,
  type Point,
  type Water,
} from "./water.ts";

export const MASS = 5,
  R = 82;
export interface Grain extends Point {
  id: number;
  parent: number;
  born: number;
  pigment: number; // 0..7, high absorbs more but weighs more
  yaw: number;
  tilt: number;
  turn: number;
  dx: number;
  dy: number;
  dz: number;
  food: number;
  energy: number;
  flash: number;
  wear: number;
  cool: number;
  prev: Grain | null;
  next: Grain | null;
  rimAt: number;
  joint: Joint | null;
}
export interface Joint {
  a: Grain;
  b: Grain;
  at: number;
  strength: number;
}
export interface Entry {
  at: number;
  kind: "dock" | "split" | "close" | "grow" | "loss" | "cut";
  a: number;
  b: number;
  left: number;
  right: number;
}
export interface Tank {
  seed: number;
  tick: number;
  mode: Mode;
  grains: Grain[];
  snow: Point[];
  field: Water;
  serial: number;
  total: number;
  log: Entry[];
  counts: {
    docks: number;
    rimJoins: number;
    release: number;
    repeat: number;
    splits: number;
    closed: number;
    opened: number;
    flashes: number;
    relays: number;
    carried: number;
    builds: number;
    losses: number;
    mutations: number;
  };
}
export function grain(
  id: number,
  p: Point,
  seed: number,
  born = 0,
  parent = 0,
): Grain {
  const r = key(seed, id, 3801);
  return {
    id,
    parent,
    born,
    x: p.x,
    y: p.y,
    z: p.z,
    pigment: r & 7,
    yaw: (r >>> 4) % 360,
    tilt: ((r >>> 12) % 130) - 65,
    turn: (r >>> 20) % 360,
    dx: 0,
    dy: 0,
    dz: 0,
    food: 0,
    energy: (r >> 8) & 63,
    flash: 0,
    cool: 0,
    wear: 0,
    prev: null,
    next: null,
    rimAt: -1,
    joint: null,
  };
}
export function plant(seed = 1, mode: Mode = "ocean", size = 144): Tank {
  const grains: Grain[] = [],
    snow: Point[] = [];
  function scatter(i: number) {
    return {
      x: U + (key(seed, i, 1) % (W - 2 * U)),
      y: U + (key(seed, i, 2) % (H - 2 * U)),
      z: U + (key(seed, i, 3) % (L - 2 * U)),
    };
  }
  for (let i = 1; i <= size; i++) grains.push(grain(i, scatter(i), seed));
  for (let i = 1; i <= size * 4; i++) snow.push(scatter(-i));
  return {
    seed,
    tick: 0,
    mode,
    grains,
    snow,
    field: water(),
    serial: size,
    total: size * MASS + snow.length,
    log: [],
    counts: {
      docks: 0,
      rimJoins: 0,
      release: 0,
      repeat: 0,
      splits: 0,
      closed: 0,
      opened: 0,
      flashes: 0,
      relays: 0,
      carried: 0,
      builds: 0,
      losses: 0,
      mutations: 0,
    },
  };
}
export const residual = (s: Tank) =>
  s.grains.reduce((v, p) => v + MASS + p.food, s.snow.length) - s.total;
export const other = (p: Grain) =>
  p.joint ? (p.joint.a === p ? p.joint.b : p.joint.a) : null;
export const dist2 = (a: Point, b: Point) =>
  (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
export function inside(p: Point) {
  p.x = clip(p.x, R, W - R);
  p.y = clip(p.y, R, H - R);
  p.z = clip(p.z, R, L - R);
}
export function members(start: Grain) {
  const set = new Set([start]);
  for (const g of set) {
    if (g.prev) set.add(g.prev);
    if (g.next) set.add(g.next);
    const q = other(g);
    if (q) set.add(q);
  }
  return set;
}
// Walk only complementary rim ports. For a cycle use the oldest grain first.
export function arc(g: Grain) {
  let h = g;
  while (h.prev && h.prev !== g) h = h.prev;
  if (h.prev) {
    for (let q = g.next; q && q !== g; q = q.next) if (q.id < h.id) h = q;
    if (g.id < h.id) h = g;
  }
  const list = [h];
  for (let p = h.next; p && p !== h; p = p.next) list.push(p);
  return list;
}
export function record(
  s: Tank,
  kind: Entry["kind"],
  a: Grain,
  b: Grain | null,
  left = 0,
  right = 0,
) {
  s.log.unshift({ at: s.tick, kind, a: a.id, b: b?.id ?? 0, left, right });
  if (s.log.length > 64) s.log.pop();
}
export function unlink(s: Tank, j: Joint, cut = false) {
  const { a, b } = j;
  a.joint = b.joint = null;
  a.cool = b.cool = 32;
  s.counts.release++;
  split(s, a, b, cut);
}
// Count each newly disconnected piece once, in edge removal order.
function split(s: Tank, a: Grain, b: Grain, cut: boolean) {
  const l = members(a);
  if (!l.has(b)) {
    s.counts.splits++;
    record(s, cut ? "cut" : "split", a, b, l.size, members(b).size);
  }
}
export function open(s: Tank, p: Grain, cut = false) {
  const q = p.next;
  if (!q) return;
  if (arc(p)[0].prev) s.counts.opened++;
  if (p.joint) unlink(s, p.joint, cut);
  if (q.joint) unlink(s, q.joint, cut);
  q.prev = p.next = null;
  p.rimAt = -1;
  p.cool = q.cool = 20;
  split(s, p, q, cut);
}
// A manual cut keeps every grain and its reserves.
export function cut(s: Tank, p: Grain) {
  if (p.joint) unlink(s, p.joint, true);
  else if (p.next) open(s, p, true);
  else if (p.prev) open(s, p.prev, true);
}
