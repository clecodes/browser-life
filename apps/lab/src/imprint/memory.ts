import type { Signal } from "../confluence/adhesion.ts";
import { FORK, rough, SWITCH, Tide, type Vote } from "../undertow/tide.ts";
import { type Change, RANGE, type Water } from "../wake/physics.ts";
import { edges, key } from "../wake/water.ts";

export { END, FORK, SWITCH } from "../undertow/tide.ts";
export const PERIOD = 48;
export type Mode = "copy" | "erase" | "negate" | "blank" | "evolve" | "neutral";
export type Convention = "stable" | "reverse" | "noise";
export interface Settings {
  seed: number;
  mode?: Mode;
  fork?: boolean;
  convention?: Convention;
  relearn?: boolean;
  free?: boolean;
  detail?: boolean;
  // A single-birth intervention for the paired replay, outside the survey.
  reset?: { edge: number; tick: number };
  period?: number;
  inheritPhase?: boolean;
}

export interface Birth {
  tick: number;
  edge: number;
  parent: number;
  parentBorn: number;
  source: number;
  launch: number;
  origin: number;
  face: number;
  arrival: number;
  d: number;
  power: number;
  weight: number;
  received: number;
  receiver: number;
  parentReceiver: number;
  code: number;
  parentCode: number;
  phase: number;
  parentPhase: number;
}
interface Forecast {
  rough: boolean;
  colour: boolean;
  predicted: boolean;
  zero: boolean;
}
interface Reading extends Forecast {
  tick: number;
  edge: number;
  born: number;
  age: number;
  weight: number;
}
export interface Probe extends Reading {
  after: number;
  due: boolean;
  learned: boolean;
}
export interface Decision extends Reading {
  upkeep: boolean;
  pivotal: boolean;
  port: number;
  choice: number;
  alternative: number;
}

// Only colour and the donor's own association are available to the predictor.
// Changing the convention leaves both the load and the keyed guess unchanged.
export function predict(
  cfg: Settings,
  tick: number,
  site: number,
  edge: number,
  weight: number,
  convention = cfg.fork && tick > FORK ? cfg.convention : "stable",
): Forecast {
  const high = rough(cfg, tick, site);
  const invert =
    !!(key(cfg.seed, 0, 920000) & 1) !== (convention === "reverse");
  const draw = key(cfg.seed, tick, 930000 + site);
  const colour =
    convention === "noise"
      ? !!(draw & 1)
      : (high !== invert) !== ((draw & 7) === 0);
  const zero = !!(key(cfg.seed, tick, 940000 + edge) & 1);
  const predicted = weight === 0 ? zero : weight > 0 ? colour : !colour;
  return { rough: high, colour, predicted, zero };
}

interface Parcel extends Signal {
  parent: number;
  parentBorn: number;
  parentReceiver: number;
  parentPhase: number;
  origin: number;
  launch: number;
  weight: number;
}
interface RecordedVote extends Vote {
  decision: Decision;
}

export class Memory extends Tide {
  readonly weight = new Int8Array(edges.length);
  readonly age = new Uint16Array(edges.length);
  readonly phase = new Uint16Array(edges.length);
  readonly born = new Uint16Array(edges.length);
  readonly receiver = new Uint8Array(edges.length);
  readonly launchedBorn = new Uint16Array(edges.length);
  readonly launchedReceiver = new Uint8Array(edges.length);

  // Lifetime logs retain only births, sampled forecasts and pivotal open bids.
  readonly births: Birth[] = [];
  readonly probes: Probe[] = [];
  readonly bids: Decision[] = [];
  recent: Probe[] = [];
  choices: Decision[] = [];
  predictions = 0;
  correct = 0;
  updates = 0;
  missed = 0;

  protected readonly updatedAt = new Uint16Array(edges.length);
  private readonly before = new Int8Array(edges.length);
  private readonly period: number;
  constructor(
    s: Water,
    readonly policy: Settings,
  ) {
    super(s, { seed: policy.seed, fork: policy.fork });
    this.period = policy.period ?? PERIOD;
    if (
      !Number.isInteger(this.period) ||
      this.period < 1 ||
      this.period > 65535
    ) {
      throw Error("Invalid observation period");
    }
  }

  override move(moves: Map<number, number>) {
    super.move(moves);
    // No samples or signals yet during mixing. Only birth time can be nonzero.
    const old = this.born.slice();
    this.born.fill(0);
    for (const [from, to] of moves) this.born[to] = old[from];
  }

  override begin() {
    if (this.policy.detail) {
      this.choices = [];
      this.recent = [];
    }
    super.begin();
  }

  private rule(t: number): Mode {
    return this.policy.fork && t <= FORK
      ? "copy"
      : (this.policy.mode ?? "copy");
  }

  // Credence supplies its own cue schedule and evidence rule. Keep the
  // timing of prediction, spending, voting and emission common to both.
  protected forecast(tick: number, site: number, edge: number, weight: number) {
    return predict(this.policy, tick, site, edge, weight);
  }

  protected learn(_edge: number, weight: number, delta: 1 | -1) {
    return Math.min(3, Math.max(-3, weight + delta));
  }

  override harvest(edge: number, n: number) {
    super.harvest(edge, n);
    const { t: tick, voltage } = this.s;
    if (tick <= SWITCH) return;
    const weight = this.weight[edge];
    const f = this.forecast(tick, edges[edge].a, edge, weight);
    this.predictions++;
    if (f.predicted === f.rough) this.correct++;
    else if (!this.policy.free) {
      const loss = Math.min(n, 2);
      voltage[edge] -= loss;
      this.lost += loss;
      this.missed += loss;
    }

    const age = ++this.age[edge];
    const due = ++this.phase[edge] === this.period;
    if (due) this.phase[edge] = 0;
    const frozen = this.policy.fork && tick > FORK && !this.policy.relearn;
    const learned = due && !frozen && this.rule(tick) !== "blank";
    if (learned) {
      this.updatedAt[edge] = tick;
      this.before[edge] = weight;
      const delta = f.rough === f.colour ? 1 : -1;
      this.weight[edge] = this.learn(edge, weight, delta);
      this.updates++;
    }

    if (age === 1 || due || this.policy.detail) {
      const sample: Probe = {
        tick,
        edge,
        born: this.born[edge],
        age,
        weight,
        ...f,
        after: this.weight[edge],
        due,
        learned,
      };
      if (age === 1 || due) this.probes.push(sample);
      if (this.policy.detail) this.recent.push(sample);
    }
  }

  protected override vote(
    edge: number,
    tick: number,
    _sensed: boolean,
    upkeep: boolean,
    port: number,
  ): RecordedVote {
    // Upkeep happens before harvesting, open offers afterwards. Neither may
    // use feedback from the same tick to infer the meaning of its colour.
    const weight =
      this.updatedAt[edge] === tick ? this.before[edge] : this.weight[edge];
    const f = this.forecast(tick, edges[port].a, edge, weight);
    const v = super.vote(edge, tick, f.predicted, upkeep, port);
    const decision: Decision = {
      tick,
      edge,
      born: this.born[edge],
      age: this.age[edge],
      weight,
      ...f,
      upkeep,
      port,
      pivotal: false,
      choice: v.choice,
      alternative: f.predicted === f.zero ? v.choice : v.other,
    };
    if (this.policy.detail) this.choices.push(decision);
    return { ...v, cue: f.predicted, decision };
  }

  protected override transmit(edge: number, r: number, signal: Signal) {
    const p = signal as Parcel;
    const { t: tick, seed } = this.s;
    const arrival = p.launch + RANGE;
    const left = arrival + p.power - tick;
    if (tick < arrival || left <= 0 || left !== this.s.trace[p.face])
      throw Error("Winning packet disagrees with the active face");
    super.transmit(edge, r, signal);
    const mode = this.rule(tick);
    const mutable = mode === "evolve" || mode === "neutral";
    const flip =
      mutable &&
      !(this.policy.fork && tick > FORK) &&
      (key(seed, tick, 950000 + edge) & 7) === 0;
    const receiver = p.parentReceiver ^ +flip;
    this.receiver[edge] = receiver;
    const read = mode === "copy" || (mode === "evolve" && receiver === 1);
    const received = read ? p.weight : mode === "negate" ? -p.weight : 0;
    const reset = this.policy.reset;
    this.weight[edge] =
      reset?.tick === tick && reset.edge === edge ? 0 : received;
    this.phase[edge] = this.policy.inheritPhase ? p.parentPhase : 0;

    this.births.push({
      tick,
      edge,
      parent: p.parent,
      parentBorn: p.parentBorn,
      source: p.source ?? 0,
      launch: p.launch,
      origin: p.origin,
      face: p.face,
      arrival,
      d: p.d,
      power: p.power,
      weight: p.weight,
      received: this.weight[edge],
      receiver,
      parentReceiver: p.parentReceiver,
      code: this.bit[edge],
      parentCode: p.bit,
      phase: this.phase[edge],
      parentPhase: p.parentPhase,
    });
  }

  private forget(e: number) {
    this.born[e] = this.weight[e] = this.receiver[e] = 0;
    this.age[e] = this.phase[e] = this.updatedAt[e] = 0;
  }

  override settle(log: Change) {
    // Stamp the very packet whose remaining lifetime competes at landing.
    // Capture the emitting bond before its address can be reused.
    const { t: tick, packets } = this.s;
    const offset = packets.length - log.emitted.length;
    log.emitted.forEach((e, j) => {
      const p = packets[offset + j] as Parcel;
      p.parent = e;
      p.parentBorn = this.born[e];
      p.parentReceiver = this.receiver[e];
      p.parentPhase = this.phase[e];
      p.origin = p.face;
      p.launch = tick;
      p.weight = this.weight[e];
    });
    for (const { e } of log.flashes) {
      this.launchedBorn[e] = this.born[e];
      this.launchedReceiver[e] = this.receiver[e];
      this.forget(e);
    }
    for (const e of log.broken) this.forget(e);

    const first = this.votes.length;
    super.settle(log);
    for (const e of log.joined) this.born[e] = tick;
    // Tide records a vote here only if the other donor actually consented.
    for (let i = first; i < this.votes.length; i++) {
      const { decision } = this.votes[i].donor as RecordedVote;
      decision.pivotal = true;
      this.bids.push(decision);
    }
  }
}
