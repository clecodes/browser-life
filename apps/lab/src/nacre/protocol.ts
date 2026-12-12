import { key } from "../tidepool/water.ts";
import {
  links,
  sites,
  dirs,
  faces,
  origin,
  relocate,
  face,
  orient,
  site,
  type Pose,
} from "./lattice.ts";
import { inspect } from "./graph.ts";
import {
  bath,
  step,
  tie,
  release,
  STOCK,
  balance,
  type Bed,
} from "./kernel.ts";
import { example } from "./source.ts";

export const WRITE = 18,
  EMPTY = 16,
  READ = 92,
  STAND = 32;
export const PERIOD = WRITE + EMPTY + READ + STAND;
export type Control = "move" | "scramble" | "blank" | "stay" | "delay" | "turn";
export function pose(seed: number, pass: number): Pose {
  if (!pass) return origin;
  const k = key(seed, pass, 95);
  const [q, r] = dirs[(key(seed, 0, 24) + pass * 2) % 6];
  return { q, r, turn: k % 6, mirror: !!(k & 256) };
}
export function specimen(code: string, p = origin) {
  const edges = example(code, p);
  const s = bath(0);
  for (const i of edges) {
    const { a, b } = links[i];
    for (const j of [a, b])
      if (!s.degree[j]) {
        s.salt[j]++;
        s.units++;
      }
    if (!tie(s, i)) throw Error("Invalid example");
  }
  return s;
}
// Change one end bridge around the same occupied stack. The selected
// endpoints change degree, but the global degree inventory stays fixed.
export function alter(s: Bed, p: Pose) {
  const a = example("22", p),
    b = example("23", p);
  const remove = a.filter((i) => !b.includes(i)),
    add = b.filter((i) => !a.includes(i));
  if (
    remove.length !== 1 ||
    add.length !== 1 ||
    a.some((e) => !s.bonds[e]) ||
    s.bonds.some((v, i) => v && !a.includes(i))
  )
    return false;
  release(s, remove[0]);
  if (!tie(s, add[0])) throw Error("Edited bridge could not bind");
  return true;
}
export function stir(trace: Uint16Array, seed: number) {
  // Keep the histogram within each face type and elevation, including zeros.
  const bands = new Map<number, number[]>();
  for (let j = 0; j < trace.length; j++) {
    const f = faces[j],
      h = Math.min(...f.corners.map((i) => sites[i].h));
    const id = h * 10 + f.corners.length;
    if (!bands.has(id)) bands.set(id, []);
    bands.get(id)!.push(j);
  }
  for (const [id, list] of bands)
    for (let j = list.length - 1; j > 0; j--) {
      const a = list[j],
        b = list[key(seed, id, j) % (j + 1)];
      [trace[a], trace[b]] = [trace[b], trace[a]];
    }
}
// Rearrange an entire interlayer band by one sector. With both donors
// each ring stays in register. Only the relation between levels changes.
export function twist(trace: Uint16Array, h: number) {
  const before = trace.slice();
  for (const [i, f] of faces.entries()) {
    if (
      f.corners.length !== 4 ||
      Math.min(...f.corners.map((k) => sites[k].h)) !== h
    )
      continue;
    const rotated = face(
      f.corners.map((k) => {
        const p = sites[k],
          [q, r] = orient(p.q, p.r, { ...origin, turn: 1 });
        return site(q, r, p.h);
      }),
    );
    trace[rotated] = before[i];
  }
}
export interface Trial {
  seed: number;
  mode: Control;
  stationary: boolean;
  glass?: boolean;
  n: number;
  round: number;
  local: number;
  bed: Bed;
  total: number;
  spent: number;
  sealed: number;
  clipped: number;
  at: Pose;
}
export function experiment(
  code: string,
  seed: number,
  mode: Control = "move",
  n = 2,
): Trial {
  const bed = specimen(code);
  return {
    seed,
    mode,
    stationary: mode === "stay",
    n,
    round: 0,
    local: 0,
    bed,
    total: bed.units + n * STOCK,
    spent: 0,
    sealed: n * STOCK,
    clipped: 0,
    at: origin,
  };
}
export const residual = (w: Trial) =>
  w.sealed + w.spent + w.bed.units - w.total + balance(w.bed);
export const position = (w: Trial) => w.round * PERIOD + w.local;
export const stage = (w: Trial) =>
  w.local <= WRITE
    ? "print"
    : w.local <= WRITE + EMPTY
      ? "drain"
      : w.local <= PERIOD - STAND
        ? "read"
        : "stand";
export const done = (w: Trial) => w.round === w.n - 1 && w.local === PERIOD;

export function retire(w: Trial) {
  const next = w.stationary ? origin : pose(w.seed, w.round + 1);
  if (w.mode === "turn" && w.round === 0) twist(w.bed.trace, 3);
  const { moved, clipped } = relocate(w.bed.trace, w.at, next);
  w.clipped += clipped;
  w.spent += w.bed.units;
  // Replace the volume. The only writable array kept across this boundary
  // is the moved field. Empty medium first, then a separately sealed stock.
  w.bed = bath(0);
  w.at = next;
  if (w.mode === "blank") moved.fill(0);
  if (w.mode === "scramble") stir(moved, key(w.seed, w.round, 725));
  w.bed.trace = moved;
}
export function advance(w: Trial) {
  if (done(w)) return;
  if (w.local === PERIOD) {
    w.round++;
    w.local = 0;
  }
  if (w.local === WRITE) {
    retire(w);
    if (w.mode === "delay") for (let i = 0; i < 140; i++) step(w.bed, "drain");
  }
  if (w.local === WRITE + EMPTY) {
    const mark = w.bed.trace;
    w.bed = bath(key(w.seed, w.round, 371), STOCK);
    w.bed.trace = mark;
    w.sealed -= STOCK;
  }
  if (w.local === PERIOD - STAND) w.bed.trace.fill(0);
  w.local++;
  step(w.bed, stage(w), w.glass);
}
export function passage(w: Trial) {
  if (done(w)) throw Error("No unused stock");
  do {
    advance(w);
    if (residual(w)) throw Error("Matter imbalance");
  } while (w.local !== PERIOD);
  if (w.bed.trace.some(Boolean)) throw Error("Trace leak");
  return inspect(w.bed.bonds);
}
