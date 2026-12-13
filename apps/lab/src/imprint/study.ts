import { Tank } from "../confluence/tank.ts";
import { late, releaseCounts } from "../succession/study.ts";
import { trial } from "../undertow/tide.ts";
import type { Water } from "../wake/physics.ts";
import { edges } from "../wake/water.ts";
import {
  END,
  FORK,
  SWITCH,
  Memory,
  PERIOD,
  type Settings,
  type Probe,
} from "./memory.ts";

// Addresses are reused. A side is identified by its address AND birth tick.
export const id = (edge: number, born: number) => born * edges.length + edge;
export class Study {
  readonly tank: Tank;
  readonly tide: Memory;
  readonly depth = Array.from({ length: 10 }, () => [0, 0]);
  readonly emitted = new Map<number, number>();
  readonly sent = new Set<number>();
  readonly recruited = new Set<number>();
  readonly start: number;
  total = 0;
  constructor(
    readonly cfg: Settings,
    medium?: (s: Water) => Memory,
  ) {
    this.start = cfg.fork ? FORK : SWITCH;
    this.tank = new Tank(
      trial({ seed: cfg.seed }),
      medium ?? ((s) => new Memory(s, cfg)),
      Infinity,
    );
    this.tide = this.tank.film as Memory;
  }
  get now() {
    return this.tank.now;
  }
  get rims() {
    return this.tank.motifs.filter((m) => m.sampled);
  }
  step() {
    const { tank, tide } = this,
      next = tank.motifs.length;
    tank.step();
    const log = tide.lastChange!;
    if (this.now > SWITCH) {
      this.total += log.joined.length;
      for (const k of log.joined) {
        const b = tank.w.bonds.get(k)!;
        this.recruited.add(b.u);
        this.recruited.add(b.v);
      }
      for (const f of log.flashes)
        if (f.power > 0) this.sent.add(id(f.e, tide.launchedBorn[f.e]));
    }
    for (let j = next; j < tank.motifs.length; j++) {
      const m = tank.motifs[j];
      if (!m.sampled) continue;
      for (const k of m.links)
        this.emitted.set(id(k, m.event.tick), tide.launchedBorn[k]);
      if (!this.depth[m.stage]) continue;
      this.depth[m.stage][0]++;
      for (const k of m.links)
        this.depth[m.stage][1] += tide.launchedReceiver[k];
    }
  }
  run(until = END) {
    if (!Number.isInteger(until) || until < this.now || until > END)
      throw Error("Invalid horizon");
    while (this.now < until) this.step();
    return this;
  }
}

export const right = (p: Probe) => +(p.predicted === p.rough);
export const guess = (p: Probe) => +(p.zero === p.rough);

export function measure(run: Study) {
  const { tank, tide: t, start } = run,
    c = t.counts;
  tank.check();
  const paid = c.joined + c.redirected;
  if (
    tank.connections.filter((o) => o.tick > SWITCH).length !== paid ||
    c.spent !== paid * 32 + c.braced * 16
  )
    throw Error("Action ledger");
  const lit = new Set(
    t.births.filter((b) => b.tick > start).map((b) => id(b.edge, b.tick)),
  );
  let first = 0,
    carriers = 0,
    correct = 0,
    zero = 0,
    due = 0,
    dueCorrect = 0,
    pairs = 0,
    before = 0,
    after = 0,
    afterZero = 0,
    early = 0,
    earlyCorrect = 0,
    last = 0,
    lateCorrect = 0,
    oneUpdate = 0,
    threeUpdates = 0,
    sent = 0,
    youngSent = 0;
  const scheduled = new Map<number, { initial: number; count: number }>();
  for (const p of t.probes) {
    if (p.tick <= start) continue;
    const k = id(p.edge, p.born);
    if (p.age === 1 && lit.has(k)) {
      first++;
      carriers += +(p.weight !== 0);
      correct += right(p);
      zero += guess(p);
      if (run.sent.has(k)) {
        sent++;
        youngSent++;
      }
    }
    if (!p.due) continue;
    due++;
    dueCorrect += right(p);
    if (p.tick > FORK && p.tick <= 1800) {
      early++;
      earlyCorrect += right(p);
    }
    if (p.tick > 1800) {
      last++;
      lateCorrect += right(p);
    }
    if (!lit.has(k)) continue;
    const row = scheduled.get(k);
    if (!row) {
      oneUpdate++;
      scheduled.set(k, { initial: right(p), count: 1 });
      if (run.sent.has(k)) youngSent--;
    } else if (++row.count === 2) {
      pairs++;
      before += row.initial;
      after += right(p);
      afterZero += guess(p);
    } else if (row.count === 3) threeUpdates++;
  }
  const rims = run.rims,
    copies = rims.filter((m) => m.parent);
  return {
    ...releaseCounts(rims.filter(late)),
    births: lit.size,
    mutations: t.mutations,
    paid,
    spent: c.spent,
    lost: t.missed,
    exposed: c.exposed,
    pivotal: t.bids.length,
    changed: t.bids.filter((b) => b.choice !== b.alternative).length,
    first,
    carriers,
    correct,
    zero,
    due,
    dueCorrect,
    pairs,
    before,
    after,
    afterZero,
    early,
    earlyCorrect,
    late: last,
    lateCorrect,
    oneUpdate,
    threeUpdates,
    sent,
    youngSent,
    total: run.total,
    recruited: run.recruited.size,
    occupied: tank.w.bonds.size,
    gaps: copies.length,
    gap: copies.reduce((n, m) => n + m.event.tick - m.parent!.event.tick, 0),
    depth: run.depth,
  };
}

// Follow one selected packet through two physically sampled discharges.
// Nothing in the solver reads this retrospective index.
export function witnesses(run: Study) {
  const { tide: t } = run;
  const births = new Map(t.births.map((b) => [id(b.edge, b.tick), b]));
  const samples = new Map<number, Probe[]>();
  for (const p of t.probes) {
    const k = id(p.edge, p.born);
    if (!samples.has(k)) samples.set(k, []);
    samples.get(k)!.push(p);
  }
  return run.rims.flatMap((child) => {
    const parent = child.parent;
    if (!parent || !child.strict) return [];
    return child.links.flatMap((edge) => {
      // All six contact winners belong to this specific discharge. Resolve
      // repeated addresses using the exact side present at child emission.
      const born = run.emitted.get(id(edge, child.event.tick));
      if (born === undefined) return [];
      const b = births.get(id(edge, born));
      if (
        !b ||
        b.source !== parent.event.id ||
        b.launch !== parent.event.tick ||
        !parent.links.includes(b.parent) ||
        !b.received ||
        b.received !== b.weight ||
        b.code !== b.parentCode
      )
        return [];
      const obs =
        samples
          .get(id(b.parent, b.parentBorn))
          ?.filter((p) => p.learned && p.tick <= b.launch) ?? [];
      const initial = samples.get(id(edge, born))?.[0];
      if (
        !obs.length ||
        obs.at(-1)!.after !== b.weight ||
        !initial ||
        initial.age !== 1 ||
        initial.predicted === initial.zero ||
        initial.weight !== b.received
      )
        return [];
      const bid = t.bids.find(
        (p) =>
          p.edge === edge &&
          p.born === born &&
          p.age + b.phase < (run.cfg.period ?? PERIOD) &&
          p.choice !== p.alternative,
      );
      return [{ parent, child, b, obs, initial, bid }];
    });
  });
}
export type Witness = ReturnType<typeof witnesses>[number];
