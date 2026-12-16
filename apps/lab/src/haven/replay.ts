import { GardenRun, WINDOW, type Design } from "./garden.ts";
import { Tank } from "./tank.ts";
import { copy, intervene } from "./fork.ts";
import { Lee, junctions, channel } from "./lee.ts";
import { edges, points, X, Y, current, wrap } from "../wake/water.ts";
import { findLoose, same, follows } from "../wake/measure.ts";
import { audit } from "../wake/audit.ts";
import type { Event } from "../wake/watch.ts";

export const stories = {
  duel: { seed: 653, from: 0, a: 98, at: 182, finish: 342 },
  strand: { seed: 903, from: 4060, a: 4162, at: 4261, finish: 4404 },
  delay: { seed: 904, from: 6046, a: 6143, at: 6178, finish: 6390 },
  gate: { seed: 902, from: 3142, a: 3261, at: 3279, finish: 3471 },
  fork: { seed: 922, from: 1024, a: 1048, at: 1062, finish: 1322 },
};
export type Story = keyof typeof stories;
type Run = Tank | GardenRun;
export type Pair = [Run, Run];
export function count(r: Run, list: number[]) {
  return list.reduce((n, k) => n + Number(r.w.sea.voltage[k] !== 0), 0);
}
// Unwrap each connected graph one bond at a time, including those
// extending more than halfway around the periodic tank.
function midpoint(list: number[]) {
  const first = edges[list[0]].a;
  const seen = new Map([[first, { x: points[first].x, y: points[first].y }]]);
  for (const [i, p] of seen) {
    for (const k of list) {
      const { a, b } = edges[k];
      if (i !== a && i !== b) continue;
      const j = i === a ? b : a;
      if (!seen.has(j))
        seen.set(j, {
          x: p.x + wrap(points[j].x - points[i].x, X),
          y: p.y + wrap(points[j].y - points[i].y, Y),
        });
    }
  }
  let x = 0,
    y = 0,
    h = 0;
  for (const [i, p] of seen) {
    x += p.x;
    y += p.y;
    h += points[i].h;
  }
  return { x: x / seen.size, y: y / seen.size, h: h / seen.size };
}
export class Comparison {
  readonly from: number;
  readonly finish: number;
  readonly at: number;
  readonly release: number;
  readonly make: () => Pair;
  readonly source: number[];
  readonly target: number[];
  readonly third?: Event;
  readonly pivot?: Event;
  readonly trajectory;
  readonly outcomes;
  readonly centres;
  private trace = new Lee();
  pair: Pair;
  removed = 0;
  constructor(
    readonly setup: Story | Design,
    readonly mask: number = channel.all,
  ) {
    if (typeof setup === "string") {
      const { seed, from, finish, at, a } = stories[setup];
      const planted = setup === "duel";
      const initial = new Tank({
        seed,
        founders: planted ? "rivals" : "loose",
        effect: planted ? "shelter" : "all",
      }).run(from);
      this.make = () => [copy(initial), copy(initial)];
      const baseline = copy(initial).run(finish);
      const f = baseline.writers[0];
      const [root, b, c] = planted
        ? [f.root!, f.descendants[0], f.third[0]]
        : findLoose(baseline.w.records, true)
            .verified.flatMap(([x, y, z]) => [
              [x, y, z],
              [y, z],
            ])
            .find(([e]) => e.tick === a)!;
      if (root.tick !== a || root.last < from || !b)
        throw Error("Missing recorded sequence");
      this.source = root.edges;
      this.target = b.edges;
      this.pivot = root;
      this.third = c;
      this.from = from;
      this.finish = finish;
      this.at = at;
      this.release = a;
    } else {
      this.make = () => [
        new GardenRun({ ...setup, garden: "home" }),
        new GardenRun(setup),
      ];
      const g = this.make()[0] as GardenRun;
      this.source = g.source;
      this.target = g.target;
      this.from = 0;
      this.finish = WINDOW;
      this.at = 40;
      this.release = 1;
    }
    this.centres = [
      this.source,
      this.target,
      ...(this.third ? [this.third.edges] : []),
    ].map(midpoint);
    // Plan the timeline with independent simulations. Playback reruns the rules.
    this.pair = this.make();
    const tracks: number[][] = [[], []];
    let difference = 0;
    for (let t = this.from; t <= this.finish; t++) {
      this.seek(t);
      const n = this.pair.map((r) => count(r, this.target));
      n.forEach((v, i) => tracks[i].push(v));
      if (!difference && n[0] !== n[1]) difference = t;
    }
    this.trajectory = tracks;
    if (typeof setup !== "string") this.at = difference || 40;
    this.outcomes = this.pair.map((r) => {
      audit(r.w.sea);
      if (r instanceof GardenRun) return { hit: r.hit?.tick, third: undefined };
      const a = this.pivot!;
      const b = r.w.records.find(
        (e) =>
          e.parent === a.id &&
          follows(a, e, true) &&
          same(e.edges, this.target),
      );
      const c =
        this.third &&
        b &&
        r.w.records.find(
          (e) =>
            e.parent === b.id &&
            follows(b, e, true) &&
            same(e.edges, this.third!.edges) &&
            !e.grains.some((g) => a.grains.includes(g)),
        );
      return { hit: b?.tick, third: c?.tick };
    });
    this.seek(this.from);
  }
  get now() {
    return this.pair[0].w.sea.t;
  }
  seek(t: number) {
    if (t < this.from || t > this.finish || !Number.isInteger(t))
      throw Error("Outside replay");
    if (t < this.now) {
      this.pair = this.make();
      this.trace = new Lee();
      this.removed = 0;
    }
    while (this.now < t) {
      const next = this.now + 1;
      if (this.pivot) {
        this.trace.settle(next);
        if (next > this.pivot.last && next <= this.release)
          for (const i of junctions(this.source))
            this.trace.emit(
              next,
              i,
              current(next + this.pair[0].w.sea.phase),
              "broad",
            );
      }
      for (const r of this.pair) r.step();
      if (this.pivot && next === this.release) {
        const alt = this.pair[1] as Tank;
        const actual = alt.w.records.find((e) => e.id === this.pivot!.id)!;
        this.removed = intervene(alt, actual, false, this.mask);
      }
    }
  }
  field(i: number) {
    if (!this.pivot) return this.pair[i].bed.depth;
    if (i === 0 || this.now < this.release) return this.trace.depth;
    return undefined;
  }
  private get moveOn() {
    return Math.max(
      this.outcomes[0].hit ?? Infinity,
      this.outcomes[1].hit ?? 0,
    );
  }
  get stage() {
    if (this.now < this.release) return 0;
    if (this.third && this.now >= this.moveOn) return 2;
    return 1;
  }
  get links() {
    return [this.source, this.target, this.third?.edges][this.stage]!;
  }
  focus() {
    const k = this.stage;
    if (!k) return this.centres[0];
    const a = this.centres[k - 1],
      b = this.centres[k];
    const f = Math.min(
      1,
      (this.now - (k === 1 ? this.release : this.moveOn)) / 6,
    );
    return {
      x: a.x + wrap(b.x - a.x, X) * f,
      y: a.y + wrap(b.y - a.y, Y) * f,
      h: a.h + (b.h - a.h) * f,
    };
  }
}
