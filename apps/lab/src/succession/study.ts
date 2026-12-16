import { Tank, type Motif } from "../confluence/tank.ts";
import { END, LATE, SWITCH, Weather, trial, type Settings } from "./weather.ts";
import { History } from "./history.ts";

export const FINAL = 1500;

export class Study {
  readonly tank: Tank;
  readonly water: Weather;
  readonly history = new History();
  constructor(readonly cfg: Settings) {
    this.tank = new Tank(trial(cfg), (s) => new Weather(s, cfg), Infinity);
    this.water = this.tank.film as Weather;
  }
  get now() {
    return this.tank.now;
  }
  run(until = END) {
    if (!Number.isInteger(until) || until < this.now || until > END)
      throw Error("Invalid horizon");
    while (this.now < until) {
      this.tank.step();
      this.history.observe(this.tank, this.water.sheared);
    }
    return this;
  }
  get rims() {
    return this.tank.motifs.filter((m) => m.sampled);
  }
}

export const late = (m: Motif) => m.stage >= 4 && m.event.tick > FINAL;
export function releaseCounts(ms: Motif[]) {
  const groups = new Map<number, Set<number>>();
  for (const m of ms) {
    const g = groups.get(m.event.id) ?? new Set<number>();
    g.add(m.id);
    groups.set(m.event.id, g);
  }
  return {
    rims: ms.length,
    strict: ms.filter((m) => m.strict).length,
    events: groups.size,
    joint: [...groups.values()].filter((g) => g.size >= 2).length,
    founders: new Set(ms.map((m) => m.id)).size,
  };
}

export function measure(run: Study) {
  const { tank, water, history: h } = run;
  tank.check();
  const ms = run.rims;
  const kids = new Map<Motif, number>();
  for (const m of ms)
    if (m.parent) kids.set(m.parent, (kids.get(m.parent) ?? 0) + 1);
  // Six counts per transfer depth. The last four are a risk set and
  // the same parents weighted by the number of sampled child discharges.
  const depth = Array.from({ length: 10 }, (_, i) => {
    const rows = ms.filter((m) => m.stage === i);
    const eligible = rows.filter((m) => m.event.tick <= 2000);
    const sum = (a: Motif[], f: (m: Motif) => number) =>
      a.reduce((n, m) => n + f(m), 0);
    const count = (m: Motif) => kids.get(m) ?? 0;
    return [
      rows.length,
      sum(rows, (m) => m.bits),
      eligible.length,
      sum(eligible, (m) => m.bits),
      sum(eligible, count),
      sum(eligible, (m) => m.bits * count(m)),
    ];
  });
  const offers = tank.connections.filter((c) => c.tick > SWITCH);
  const transmitted = h.joins.filter((b) => {
    const paid = offers.find((o) => o.edge === b.edge && o.tick === b.paid)!;
    return b.rims
      .slice(0, 2)
      .every((m, i) => m.inherited.includes(paid.donors[i]));
  });
  return {
    ...releaseCounts(ms.filter(late)),
    immediate: ms.filter((m) => m.event.tick > LATE && m.event.tick <= FINAL)
      .length,
    deepest: Math.max(0, ...ms.map((m) => m.stage)),
    foundersAfter: ms.filter((m) => !m.stage && m.event.tick > SWITCH).length,
    exposure: water.exposures,
    broken: water.breaks,
    rebound: water.rebound,
    ports: water.later.contacts,
    ready: water.later.ready,
    offers: offers.length,
    cost: offers.length * 32,
    flips: water.mutations,
    joins: h.joins.length,
    transmitted: transmitted.length,
    repairs: h.repairs.length,
    rediscovered: h.rediscoveries.length,
    novel: h.rediscoveries.filter((x) => x.novel).length,
    survived: h.rediscoveries.filter((x) => x.next).length,
    repeats: h.repeats.length,
    extensions: h.extensions.length,
    extended: h.extensions.filter((x) => x.next).length,
    depth,
  };
}
