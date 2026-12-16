// This instrument sees bond changes. The physical solver never imports it.
import { read } from "../nacre/graph.ts";
import { edges, points, patches, shift, above } from "./water.ts";
import {
  tick,
  LIFE,
  RANGE,
  type Water,
  type Cut,
  type Medium,
  type Change,
} from "./physics.ts";
import { start, edit, stack } from "./source.ts";

interface Bond {
  born: number;
  parent: number;
  u: number;
  v: number;
}
interface Mark {
  from: number;
  start: number;
  end: number;
}
export interface Event {
  id: number;
  tick: number;
  complete: boolean;
  parent: number;
  code: string | null;
  edges: number[];
  grains: number[];
  directions: number[];
  first: number;
  last: number;
  junctions: number;
  cycles: number;
  centre: number;
  fresh: boolean;
}
export interface World {
  sea: Water;
  bonds: Map<number, Bond>;
  marks: Map<number, Mark[]>;
  records: Event[];
  serial: number;
}
function born(s: Water, k: number, parent: number): Bond {
  const { a, b } = edges[k];
  return { born: s.t, parent, u: s.grain[a], v: s.grain[b] };
}
export function observe(sea: Water): World {
  const bonds = new Map<number, Bond>();
  for (const k of sea.bonded) bonds.set(k, born(sea, k, 0));
  return { sea, bonds, marks: new Map(), records: [], serial: 0 };
}
export const experiment = (...args: Parameters<typeof start>) =>
  observe(start(...args));
export function changeBridge(w: World, i: number) {
  const a = stack("22", i),
    b = stack("23", i);
  if (!edit(w.sea, i)) return false;
  w.bonds.delete(a.find((k) => !b.includes(k))!);
  const e = b.find((k) => !a.includes(k))!;
  w.bonds.set(e, born(w.sea, e, 0));
  return true;
}
export const graph = (list: number[]) =>
  read(list.map((e) => [edges[e].a, edges[e].b]));
export function centreOf(list: number[]) {
  // The axial intersection of a bottom hexagon is useful for the
  // manual edit and the camera. It plays no part in graph classification.
  const base = list
    .flatMap((e) => [edges[e].a, edges[e].b])
    .filter((i) => points[i].h === 1);
  if (base.length) {
    for (let d = 0; d < 6; d++) {
      const a = shift(base[0], d);
      if (
        Array.from({ length: 6 }, (_, j) => shift(a, j)).every((v) =>
          base.includes(v),
        )
      )
        return above(a, 0);
    }
  }
  return -1;
}
function emitter(w: World, log: Change) {
  // Reconstruct the graph immediately before the discharge. Exclude any
  // component that lost an edge to wear this tick or did not fire fully.
  const flashes = new Map(log.flashes.map((f) => [f.e, f]));
  const assigned = new Map<number, number>();
  const events: Event[] = [];
  for (const { e } of log.flashes) {
    if (assigned.has(e)) continue;
    const all = new Set([e]);
    for (const k of all)
      for (const j of edges[k].near) if (w.bonds.has(j)) all.add(j);
    const list = [...all].sort((a, b) => a - b);
    const id = ++w.serial;
    const complete = list.every((k) => flashes.has(k));
    for (const k of list) assigned.set(k, complete ? id : 0);
    const rows = list.map((k) => w.bonds.get(k)!);
    const grains = Array.from(new Set(rows.flatMap((r) => [r.u, r.v])));
    const parent = rows[0].parent;
    const prev = parent && w.records.find((r) => r.id === parent);
    const first = Math.min(...rows.map((r) => r.born));
    const fresh =
      !!prev &&
      complete &&
      prev.complete &&
      rows.every((r) => r.parent === parent) &&
      first > prev.tick &&
      w.sea.t > prev.tick + RANGE + LIFE &&
      grains.every((g) => !prev.grains.includes(g));
    const directions = new Set<number>();
    for (const k of list) {
      const p = flashes.get(k);
      if (p) {
        directions.add(p.d);
        if (p.split) directions.add((p.d + 3) % 6);
      }
    }
    const result = graph(list);
    const counts = new Map<number, number>();
    for (const r of rows)
      for (const i of [r.u, r.v]) counts.set(i, 1 + (counts.get(i) ?? 0));
    const rec: Event = {
      id,
      tick: w.sea.t,
      complete,
      code: result.code,
      edges: list,
      grains,
      parent: fresh ? parent : 0,
      fresh,
      first,
      last: Math.max(...rows.map((r) => r.born)),
      directions: [...directions],
      cycles: list.length - grains.length + 1,
      junctions: [...counts.values()].filter((k) => k === 3).length,
      centre: result.code ? centreOf(list) : -1,
    };
    events.push(rec);
    w.records.push(rec);
  }
  const offset = w.sea.packets.length - log.emitted.length;
  for (const [j, e] of log.emitted.entries()) {
    const p = w.sea.packets[offset + j];
    let f = p.face;
    for (let n = 0; n < p.left; n++) f = patches[f].next[p.d];
    const start = w.sea.t + p.left;
    const list = w.marks.get(f) ?? [];
    list.push({ from: assigned.get(e)!, start, end: start + p.power });
    w.marks.set(f, list);
  }
  return events;
}
function origin(w: World, e: number) {
  let id = -1;
  for (const f of edges[e].faces) {
    let found = false;
    for (const m of w.marks.get(f) ?? [])
      if (m.start <= w.sea.t && m.end > w.sea.t) {
        if (!m.from || (id !== -1 && id !== m.from)) return 0;
        id = m.from;
        found = true;
      }
    if (!found) return 0;
  }
  return id;
}
export function advance(w: World, cut?: Cut, medium?: Medium) {
  const change = tick(w.sea, cut, medium);
  const events = change.flashes.length ? emitter(w, change) : [];
  for (const e of change.broken) w.bonds.delete(e);
  for (const p of change.flashes) w.bonds.delete(p.e);
  for (const e of change.joined)
    w.bonds.set(e, born(w.sea, e, change.lit.has(e) ? origin(w, e) : 0));
  if (w.sea.t % 64 === 0) {
    for (const [f, a] of w.marks) {
      const keep = a.filter((m) => m.end > w.sea.t);
      if (keep.length) w.marks.set(f, keep);
      else w.marks.delete(f);
    }
  }
  return events;
}
export function triple(a: Event, b: Event, c: Event) {
  return (
    a.complete &&
    b.parent === a.id &&
    c.parent === b.id &&
    !a.grains.some((g) => c.grains.includes(g))
  );
}
