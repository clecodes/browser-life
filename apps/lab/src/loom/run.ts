import { create, EMPTY, SLOTS, step, bridge, type Mode, type World } from "./kernel.ts";
import { census } from "./observe.ts";

const WINDOW = 1024;
function log() {
  return {
    spans: new Uint8Array(WINDOW),
    products: new Float64Array(WINDOW+1),
    reused: new Float64Array(WINDOW+1),
  };
}
type Log = ReturnType<typeof log>;
function record(w: World, data: Log) {
  const n = w.tick % (WINDOW+1);
  data.spans[w.tick % WINDOW] = w.lastReach;
  data.products[n] = w.totals.products;
  data.reused[n] = w.totals.reused;
}

export function recent(w: World, data: Log) {
  const n = (w.tick+1) % (WINDOW+1);
  return {
    reach: Math.max(...data.spans),
    products: w.totals.products-data.products[n],
    reused: w.totals.reused-data.reused[n],
  };
}

type Point = { tick: number; reach: number; mean: number };
export type Run = {
  a: World;
  b?: World;
  mode: Mode;
  split: number;
  mutate: boolean;
  sideways: boolean;
  edited: boolean;
  points: Point[];
  first: Log;
  second: Log;
};

export function start(seed: number, mutate = true): Run {
  return { a: create(seed,true), first:log(), second:log(), mode: "live", split: 0, mutate, sideways:false, edited:false, points: [{tick:0,reach:0,mean:0}] };
}
export function fork(r: Run, mode: Mode) {
  r.b = structuredClone(r.a);
  r.b.history = undefined;
  r.second = structuredClone(r.first);
  r.split = r.a.tick;
  r.mode = mode;
  if (mode === "local") r.b.wires.to.fill(EMPTY);
  if (mode === "turned") {
    // Pre-split flashes came from different bearings. Do not draw those
    // events on the newly rotated wires.
    r.b.wires.fired.fill(0);
    r.b.wires.paid.fill(0);
    r.b.wires.observed.fill(0);
  }
}
export function advance(r: Run) {
  if (r.b) {
    // The geometry comparison always uses the other construction rule.
    if (r.mode === "lateral") step(r.b,r.sideways ? "live" : "lateral",r.mutate);
    else step(r.b,r.mode,r.mutate,r.a,r.sideways);
    record(r.b,r.second);
  }
  step(r.a,r.sideways ? "lateral" : "live",r.mutate);
  record(r.a,r.first);
  if (r.a.tick % 128 === 0) {
    const data = census(r.a);
    r.points.push(point(data));
    if (r.points.length > 512) r.points.shift();
  }
}
export function point(data: ReturnType<typeof census>): Point {
  return { tick: data.tick, reach: data.furthest, mean: data.totalLength / (data.links || 1) };
}

export function bestBridge(w: World, except = -1) {
  const g = w.wires;
  let pick = -1, score = -1;
  for (let s = 0; s < SLOTS; s++) {
    if (g.to[s] === EMPTY || !bridge(g,s) || !g.uses[s] || s === except) continue;
    const retired = w.history && w.history.current[s] <= w.history.births - w.history.at.length;
    const value = (retired ? 0 : 500) + g.length[s] * 4 + Math.min(g.depth[s],30) + Math.min(g.uses[s],10);
    if (value > score) {
      score = value;
      pick = s;
    }
  }
  return pick;
}
