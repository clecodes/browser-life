import { stack } from "../wake/source.ts";
import { water, RANGE, LIFE } from "../wake/physics.ts";
import { advance, observe, type Event } from "../wake/watch.ts";
import { same, translate } from "../wake/measure.ts";
import { centre, shift, site, edges } from "../wake/water.ts";
import { audit } from "../wake/audit.ts";
import { phase, pose, plant } from "../haven/garden.ts";
import { Film, type Climate, type SignalStats } from "./film.ts";
export type Layout =
  "race" | "single" | "stack" | "rings" | "loose" | "fleet" | "spread";
export interface Trial extends Climate {
  seed: number;
  swap?: boolean;
  stack: number;
  loop: number;
  layout?: Layout;
  code?: "22" | "33";
}
export const END = 1500,
  LATE = 3000;
interface Candidate {
  e: Event;
  destinations: number[][];
  prev?: Event;
}
function candidate(e: Event, prev?: Event): Candidate {
  return {
    e,
    prev,
    destinations: e.directions.map((d) => translate(e.edges, d)),
  };
}
function physical(a: Candidate, b: Event) {
  return (
    b.tick > a.e.tick + RANGE + LIFE &&
    b.first >= a.e.tick + RANGE &&
    b.last < a.e.tick + RANGE + LIFE &&
    b.edges.length === a.e.edges.length &&
    b.code === a.e.code &&
    a.destinations.some((x) => same(x, b.edges)) &&
    !b.grains.some((g) => a.e.grains.includes(g) || a.prev?.grains.includes(g))
  );
}
// Observer only. Keep a generous parallel count of matches in the right
// place and time even when a second signal prevents exclusive attribution.
export class Line {
  root?: Candidate;
  b: Candidate[] = [];
  c: Event[] = [];
  coveredB: Candidate[] = [];
  coveredC: Event[] = [];
  physicalB: Candidate[] = [];
  physicalC: Event[] = [];
  constructor(
    readonly initial: number[],
    readonly side: number,
  ) {}
  add(e: Event, sources: Map<number, number[]>) {
    const litBy = (id: number) =>
      e.edges.every((k) => sources.get(k)?.includes(id));
    if (!e.complete || e.edges.length !== this.initial.length) return;
    if (!this.root) {
      if (e.last === 0 && same(e.edges, this.initial)) this.root = candidate(e);
      return;
    }
    if (physical(this.root, e)) {
      const child = candidate(e, this.root.e);
      this.physicalB.push(child);
      if (litBy(this.root.e.id)) this.coveredB.push(child);
      if (e.parent === this.root.e.id) this.b.push(child);
    }
    if (this.coveredB.some((p) => physical(p, e) && litBy(p.e.id)))
      this.coveredC.push(e);
    if (this.physicalB.some((p) => physical(p, e))) this.physicalC.push(e);
    if (this.b.some((p) => p.e.id === e.parent && physical(p, e)))
      this.c.push(e);
  }
}
export class Race {
  readonly w;
  private sources = new Map<number, number[]>();
  readonly film: Film;
  readonly lines: Line[] = [];
  readonly signals = new Map<number, SignalStats>();
  constructor(readonly config: Trial) {
    const { seed, swap = false, layout = "race" } = config;
    const s = water(seed, "flow", phase(seed));
    const at = (side: number) => shift(centre, !!side === swap ? 0 : 3, 3);
    function sorted(list: number[]) {
      return list.slice().sort((a, b) => a - b);
    }
    if (layout === "fleet") {
      for (let rate = 0; rate < 5; rate++) {
        const j = (rate + seed) % 5,
          at = site(3 + (j % 3) * 6, j < 3 ? 3 : 9, 0);
        this.lines.push(
          new Line(sorted(pose(stack("22", at), at, seed % 12)), 0),
        );
      }
    } else if (layout !== "loose") {
      if (layout !== "rings")
        this.lines.push(
          new Line(
            sorted(pose(stack(config.code ?? "22", at(0)), at(0), seed % 12)),
            0,
          ),
        );
      if (layout !== "stack") {
        for (const h of layout === "single" ? [seed % 4] : [0, 1, 2, 3]) {
          const where =
            layout === "spread" ? shift(at(1), [1, 2, 4, 5][h], 3) : at(1);
          const set = stack("22", where);
          this.lines.push(new Line(sorted(set.slice(7 * h, 7 * h + 6)), 1));
        }
      }
    }
    for (const line of this.lines) plant(s, line.initial);
    this.w = observe(s);
    this.film = new Film(s, config);
    for (const [index, line] of this.lines.entries())
      this.film.seed(
        line.initial,
        line.side,
        layout === "fleet" ? index : line.side ? config.loop : config.stack,
      );
  }
  step() {
    const f = this.film;
    f.begin();
    const events = advance(this.w, undefined, f);
    for (const e of events) {
      if (!e.complete) continue;
      let sum = 0,
        mutant = 0,
        repeated = 0,
        power = 0,
        packets = 0,
        split = false;
      for (const k of e.edges) {
        sum += f.emittedRate[k];
        repeated += f.emittedRepeated[k];
        mutant += f.emittedMutation[k];
        packets += f.emittedCount[k];
        power += f.emittedPower[k] * f.emittedCount[k];
        split ||= !!f.emittedSplit[k];
      }
      this.signals.set(e.id, {
        sum,
        mutant,
        repeated,
        split,
        power,
        packets,
        rates: e.edges.map((k) => f.emittedRate[k]),
        inherited: e.edges.map((k) => f.emittedSampled[k]),
        variants: e.edges.map((k) => f.emittedVariant[k]),
      });
      for (const l of this.lines) l.add(e, this.sources);
    }
    // Resolve overlapping actual marks at birth, before their expiry.
    // Process joins after releases to handle a same-tick replacement.
    const log = f.lastChange!;
    for (const e of log.joined) {
      this.sources.delete(e);
      if (!log.lit.has(e)) continue;
      const faces = edges[e].faces;
      const live = (id: number) =>
        (this.w.marks.get(id) ?? [])
          .filter((m) => m.from && m.start <= this.now && m.end > this.now)
          .map((m) => m.from);
      let ids = live(faces[0]);
      for (let k = 1; k < faces.length && ids.length; k++) {
        const present = live(faces[k]);
        ids = ids.filter((id) => present.includes(id));
      }
      this.sources.set(e, ids);
    }
    return events;
  }
  // Once the signal expires, a missing contact can no longer have been
  // born in its window. This test prunes observation, never the simulation.
  pending() {
    const still = (p: Candidate) =>
      this.now < p.e.tick + RANGE + LIFE ||
      p.destinations.some((list) =>
        list.every((k) => {
          const b = this.w.bonds.get(k);
          return (
            b && b.born >= p.e.tick + RANGE && b.born < p.e.tick + RANGE + LIFE
          );
        }),
      );
    return this.lines.some((l) =>
      l.root
        ? still(l.root) || l.physicalB.some(still)
        : l.initial.every((e) => this.w.bonds.get(e)?.born === 0),
    );
  }
  get now() {
    return this.w.sea.t;
  }
  run(t: number, prune = false) {
    while (this.now < t) {
      if (
        prune &&
        this.now % 24 === 0 &&
        this.lines.length > 0 &&
        (!this.film.remaining || this.now >= END) &&
        !this.pending()
      )
        break;
      this.step();
    }
    return this;
  }
  check() {
    audit(this.w.sea);
    this.film.audit();
  }
}
