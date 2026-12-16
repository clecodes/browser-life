import { advance, observe, type Event } from "../wake/watch.ts";
import { water } from "../wake/physics.ts";
import { centre, shift, above } from "../wake/water.ts";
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
import { phase, plant, pose, exact, type Code } from "./garden.ts";
export type Founders = "rivals" | "ring" | "loose";
export interface Trial {
  seed: number;
  founders: Founders;
  effect: Effect;
  shear?: number;
  reach?: Reach;
  erase?: number;
  independent?: boolean;
  individualCooling?: boolean;
}
export type Shape = Code | "loop";
export class Founder {
  readonly sites: Set<number>;
  root?: Event;
  descendants: Event[] = [];
  third: Event[] = [];
  removed = 0;
  constructor(
    readonly shape: Shape,
    readonly list: number[],
    readonly at: number,
  ) {
    this.sites = new Set(junctions(list));
  }
  record(r: Event) {
    if (!r.complete) return;
    if (!this.root) {
      if (r.last === 0 && exact(r, this.list)) this.root = r;
      return;
    }
    if (r.parent === this.root.id && matches(this.root, r))
      this.descendants.push(r);
    if (
      !this.root.grains.some((g) => r.grains.includes(g)) &&
      this.descendants.some((d) => r.parent === d.id && matches(d, r))
    )
      this.third.push(r);
  }
}
export function matches(a: Event, b: Event) {
  if (
    !a.complete ||
    !b.complete ||
    b.edges.length !== a.edges.length ||
    a.code !== b.code
  )
    return false;
  return [0, 1, 2, 3, 4, 5].some((d) => same(translate(a.edges, d), b.edges));
}

export class Tank {
  readonly w;
  readonly bed = new Lee();
  readonly effects;
  readonly writers: Founder[] = [];
  total = 0;
  constructor(readonly config: Trial) {
    const { seed, founders, effect, shear = SHEAR } = config;
    const s = water(seed, "flow", phase(seed));
    if (founders !== "loose") {
      const a = shift(centre, seed % 2 ? 0 : 3, 3),
        b = shift(centre, seed % 2 ? 3 : 0, 3);
      const shapes: Shape[] = ["22", founders === "ring" ? "loop" : "33"];
      for (const [j, at] of [a, b].entries()) {
        const shape = shapes[j];
        const links =
          shape === "loop"
            ? stack("22", above(at, 0)).slice(7, 13)
            : pose(stack(shape, at), at, seed % 12);
        plant(s, links);
        this.writers.push(
          new Founder(
            shape,
            links.slice().sort((a, b) => a - b),
            at,
          ),
        );
      }
    }
    this.w = observe(s);
    this.effects = new WaterEffects(
      s,
      this.bed,
      effect,
      shear,
      config.independent ? 114000 : 12000,
      config.individualCooling,
    );
  }
  step() {
    const s = this.w.sea;
    this.bed.settle(s.t + 1);
    this.bed.write(s, this.config.reach ?? "broad");
    const intact = this.effects.preserved?.intact;
    if (intact) {
      intact.settle(s.t + 1);
      intact.write(s, this.config.reach ?? "broad");
    }
    const events = advance(this.w, undefined, this.effects);
    for (const r of events) {
      if (r.complete) this.total++;
      for (const [j, f] of this.writers.entries()) {
        f.record(r);
        // When an intact founder goes, every junction has held its first
        // grain since time zero. Remove only its past and in-flight deposits.
        if (j === this.config.erase && f.root === r)
          f.removed = this.bed.erase(f.sites);
      }
    }
    return events;
  }
  run(t: number) {
    while (this.w.sea.t < t) this.step();
    return this;
  }
}
