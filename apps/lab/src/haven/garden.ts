import { advance, observe, type Event } from "../wake/watch.ts";
import { water, THRESHOLD, join } from "../wake/physics.ts";
import {
  edges,
  centre,
  above,
  shift,
  points,
  current,
  link,
} from "../wake/water.ts";
import { stack } from "../wake/source.ts";
import {
  Lee,
  WaterEffects,
  junctions,
  SHEAR,
  type Effect,
  type Reach,
} from "./lee.ts";
import { same, translate } from "../wake/measure.ts";
export type Code = "22" | "33";
export type Garden = "home" | "rival" | "none" | "away" | "turn";
export const WINDOW = 211;
export const other = (code: Code): Code => (code === "22" ? "33" : "22");
export const phase = (seed: number) => (seed * 541) % 64367;
export function pose(list: number[], at: number, turn: number) {
  if (!turn) return list;
  const rotate = (i: number) => {
    const d = points[i].h;
    for (let j = 0; j < 6; j++)
      if (above(shift(at, j), d) === i)
        return above(shift(at, ((turn >= 6 ? -j : j) + turn) % 6), d);
    throw Error("Missing rim");
  };
  return list.map((k) => link(rotate(edges[k].a), rotate(edges[k].b)));
}
export function plant(s: ReturnType<typeof water>, group: number[]) {
  for (const k of group) if (!join(s, k)) throw Error("No stock at start");
}
export interface Design {
  seed: number;
  code: Code;
  garden: Garden;
  effect: Effect;
  reach?: Reach;
  shear?: number;
  silent?: boolean;
}
export function field(design: Design, d: number, turn: number) {
  const { garden, code, reach = "broad" } = design;
  const bed = new Lee();
  if (garden === "none") return bed;
  const at = garden === "away" ? shift(centre, (d + 2) % 6, 7) : centre;
  const writer = pose(
    stack(garden === "rival" ? other(code) : code, at),
    at,
    turn,
  );
  const sites = junctions(writer);
  // A held stack in constant current. Let the final shots settle.
  for (let t = -37; t <= 0; t++) {
    if (t <= -6) for (const i of sites) bed.emit(t, i, d, reach);
    bed.settle(t);
  }
  if (garden === "turn") bed.rotate(shift(centre, d, 4));
  return bed;
}
export function exact(e: Event, group: number[]) {
  return e.complete && same(e.edges, group);
}
export class GardenRun {
  readonly w;
  readonly bed;
  readonly effects;
  readonly source: number[];
  readonly target: number[];
  readonly d: number;
  readonly focus: number;
  readonly cover: number;
  readonly peak: number;
  readonly investment: number;
  readonly sites: number[];
  root?: Event;
  hit?: Event;
  formed = 0;
  best = 0;
  startBudget = 0;
  packets = 0;
  useful = 0;
  other = 0;
  deeper = 0;
  private family = new Set<number>();
  stock = 0;
  shots = 0;
  atRisk = 0;
  constructor(readonly config: Design) {
    const { seed, code, effect, shear = SHEAR } = config;
    const turn = seed % 12;
    const s = water(seed, config.silent ? "silent" : "flow", phase(seed));
    this.d = current(s.phase + 1);
    this.focus = shift(centre, this.d, 4);
    const list = pose(stack(code), centre, turn);
    plant(s, list);
    for (const e of list) s.voltage[e] = 512;
    s.voltage[list.find((e) => edges[e].axis === 3)!] = THRESHOLD;
    this.source = list.slice().sort((a, b) => a - b);
    this.target = translate(list, this.d);
    this.w = observe(s);
    this.bed = field(config, this.d, turn);
    this.effects = new WaterEffects(s, this.bed, effect, shear);
    this.sites = junctions(this.target);
    this.cover = this.sites.reduce((a, i) => a + this.bed.at(i), 0);
    this.investment = this.bed.depth.reduce((n, v) => n + v, 0);
    this.peak = Math.max(...this.bed.depth);
  }
  step() {
    const { sea: s } = this.w;
    if (s.t === 0) {
      const events = advance(this.w);
      this.root = events.find((e) => exact(e, this.source));
      if (this.root) this.family.add(this.root.id);
      this.packets = s.packets.length;
      this.startBudget = s.packets.reduce((n, p) => n + p.power, 0);
      s.policy = "flow";
      return;
    }
    this.bed.settle(s.t + 1);
    const events = advance(this.w, undefined, this.effects);
    for (const e of events) {
      if (!e.complete || e.first <= 1) continue;
      this.useful++;
      if (!this.family.has(e.parent)) this.other++;
      else {
        this.family.add(e.id);
        if (e.parent !== this.root?.id) this.deeper++;
        else if (exact(e, this.target) && e.code === this.config.code)
          this.hit ??= e;
      }
    }
    let n = 0;
    for (const k of this.target) if (s.voltage[k]) n++;
    this.best = Math.max(n, this.best);
    if (
      !this.formed &&
      n === this.target.length &&
      this.target.every((e) =>
        edges[e].near.every((j) => !s.voltage[j] || this.target.includes(j)),
      )
    )
      this.formed = s.t;
    if (s.t >= 5 && s.t <= 44) {
      for (const i of this.sites) {
        for (let g = s.free[i]; g; g = s.next[g]) this.stock++;
        this.shots++;
        if (!s.free[i] && !s.grain[i]) this.atRisk++;
      }
    }
  }
  run(t = WINDOW) {
    while (this.w.sea.t < t) this.step();
    return this;
  }
}
