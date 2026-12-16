import { Tank } from "../confluence/tank.ts";
import { History, type Build } from "../succession/history.ts";
import { late, releaseCounts } from "../succession/study.ts";
import { trial, END, SWITCH } from "../succession/weather.ts";
import { Tide, row, type Settings } from "./tide.ts";

type Bid = Tide["votes"][number] & { born: number };
export type Switch = { first: Bid; second: Bid };

// Bids enter this observer only when the other end was willing and both
// could pay. A variant ID identifies a single mutation, never a family name.
class Decisions {
  private seen = new Map<number, Bid>();
  private local = new Map<string, Bid>();
  private complete = new Set<number>();
  readonly switches: Switch[] = [];
  readonly same: Switch[] = [];
  copies = 0;
  accept = 0;
  observe(b: Bid) {
    const { donor: d } = b;
    if (!d.inherited || !d.label || d.choice === d.other) return;
    this.copies++;
    if (d.choice) this.accept++;
    const matches = (x: Bid | undefined): x is Bid =>
      !!x &&
      x.rough !== b.rough &&
      x.cue !== b.cue &&
      x.donor.code === d.code &&
      x.donor.choice !== d.choice;
    const first = this.seen.get(d.label);
    if (matches(first) && !this.complete.has(d.label)) {
      this.switches.push({ first, second: b });
      this.complete.add(d.label);
    }
    this.seen.set(d.label, b);
    const key = [d.label, d.edge, b.born, b.port].join("/");
    const prev = this.local.get(key);
    if (matches(prev)) this.same.push({ first: prev, second: b });
    this.local.set(key, b);
  }
}

export class Study {
  readonly tank: Tank;
  readonly tide: Tide;
  readonly history = new History();
  readonly decisions = new Decisions();
  readonly depth = Array.from({ length: 10 }, () => [0, 0, 0, 0]);
  births = 0;
  constructor(readonly cfg: Settings) {
    this.tank = new Tank(
      trial({ seed: cfg.seed }),
      (s) => new Tide(s, cfg),
      Infinity,
    );
    this.tide = this.tank.film as Tide;
  }
  get now() {
    return this.tank.now;
  }
  get rims() {
    return this.tank.motifs.filter((m) => m.sampled);
  }
  run(until = END) {
    if (!Number.isInteger(until) || until < this.now || until > END)
      throw Error("Invalid horizon");
    const { tank, tide } = this;
    while (this.now < until) {
      const next = tank.motifs.length,
        bid = tide.votes.length;
      tank.step();
      this.history.observe(tank, tide.sheared);
      this.births += tide.lastChange!.lit.size;
      for (let j = bid; j < tide.votes.length; j++) {
        const b = tide.votes[j],
          born = tank.w.bonds.get(b.donor.edge)?.born;
        if (born === undefined) throw Error("Missing offer donor");
        this.decisions.observe({ ...b, born });
      }
      // Capture the six packet genomes at discharge, before addresses are reused.
      for (let i = next; i < tank.motifs.length; i++) {
        const m = tank.motifs[i];
        if (!m.sampled) continue;
        const v = (this.depth[m.stage] ??= [0, 0, 0, 0]);
        v[0]++;
        for (const k of m.links) {
          const code = tide.launched[k],
            diff = row(code, true) ^ row(code, false);
          v[1] += +(diff !== 0);
          v[2] += diff & 1;
          v[3] += +(diff > 1);
        }
      }
    }
    return this;
  }
}

// A physical donor must lie on one of the two traced rims, with its
// label sampled from the actual parent. Keep each joint payment once.
export function witnessed(run: Study) {
  const out = new Map<Build, Switch>();
  for (const pair of run.decisions.same) {
    const bid = pair.second.donor.choice ? pair.second : pair.first;
    const j = run.history.joins.find(
      (x) => x.paid === bid.tick && x.edge === bid.port,
    );
    if (
      j &&
      j.rims
        .slice(0, 2)
        .some(
          (m) =>
            m.links.includes(bid.donor.edge) &&
            m.inherited.includes(bid.donor.label),
        )
    )
      out.set(j, pair);
  }
  return out;
}

export function firstDecision(run: Study) {
  return run.tide.votes.find(
    (b) =>
      b.tick <= 1500 &&
      b.donor.inherited &&
      b.donor.label &&
      b.donor.choice !== b.donor.other,
  );
}
export function measure(run: Study) {
  const { tank, tide, history: h, decisions: dec } = run;
  const { counts: c } = tide;
  tank.check();
  const paid = tank.connections.filter((o) => o.tick > SWITCH);
  if (
    paid.length !== c.joined + c.redirected ||
    c.spent !== 32 * paid.length + 16 * c.braced
  )
    throw Error("Disagreement between action and charge ledgers");
  const rims = run.rims,
    traces = [...witnessed(run).keys()];
  const moved = h.joins.filter((j) =>
    tide.actions.some(
      (a) => a.kind === "redirect" && a.tick === j.paid && a.edge === j.edge,
    ),
  );
  return {
    ...releaseCounts(rims.filter(late)),
    deepest: Math.max(0, ...rims.map((m) => m.stage)),
    births: run.births,
    mutations: tide.mutations,
    transmissions: tide.copies.length,
    paidPairs: h.joins.length,
    rediscovered: h.rediscoveries.length,
    extensions: h.extensions.length,
    handed: h.joins.filter((j) => j.next).length,
    movedPairs: moved.length,
    movedOn: moved.filter((j) => j.next).length,
    pivotal: dec.copies,
    accepted: dec.accept,
    switches: dec.switches.length,
    same: dec.same.length,
    continuous: new Set(dec.same.map((p) => p.first.donor.label)).size,
    traced: traces.length,
    tracedOn: traces.filter((j) => j.next).length,
    loads: tide.byLoad,
    // The planned trait contrasts use only depths 4–9. The ten archive
    // slots are fixed across worlds. Deeper rings still count in all yields.
    depth: run.depth.slice(0, 10),
  };
}
