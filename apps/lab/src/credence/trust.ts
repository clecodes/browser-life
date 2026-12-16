import type { Signal } from "../confluence/adhesion.ts";
import {
  type Birth,
  type Decision,
  END,
  Memory,
  type Probe,
  SWITCH,
  predict,
  type Settings as BaseSettings,
} from "../imprint/memory.ts";
import { Study } from "../imprint/study.ts";
import { type Change, type Water } from "../wake/physics.ts";
import { edges, key } from "../wake/water.ts";

export interface Settings extends BaseSettings {
  regime?: "steady" | "shifting";
  genes?: number[];
  shadows?: number[];
  fixed?: number;
  frozen?: boolean;
  neutral?: boolean;
  overrideRule?: { tick: number; edge: number; gene: number };
}

export interface Transfer extends Birth {
  gene: number;
  shadow: number;
  parentGene: number;
  parentShadow: number;
  depth: number;
  founder: boolean;
}
export interface Lesson extends Probe {
  gene: number;
  localBefore: number;
  localAfter: number;
}
export interface TrustDecision extends Decision {
  gene: number;
  localBefore: number;
  localPredicted: boolean;
  localChoice: number;
}

interface Message extends Signal {
  gene: number;
  shadow: number;
  depth: number;
  founder: boolean;
}

export function flips(seed: number) {
  const ticks: number[] = [];
  let tick = SWITCH + 1;
  while (true) {
    tick += 120 + (key(seed, ticks.length, 960000) % 121);
    if (tick > END) return ticks;
    ticks.push(tick);
  }
}

export function cap(code: number, weight: number) {
  const max = code & 3;
  return max ? Math.max(-max, Math.min(max, weight)) : 0;
}

// Observation numbers start at one. The contradiction test uses the
// original sign even when fading consumes the last unit of evidence.
export function update(
  code: number,
  weight: number,
  d: 1 | -1,
  sample: number,
) {
  const gain = code & 8 && weight * d < 0 ? 3 : 1;
  const fade = code & 4 && sample % 2 === 0 ? Math.sign(weight) : 0;
  return Math.min(3, Math.max(-3, weight - fade + gain * d));
}

function mutate(code: number, draw: number) {
  return draw & 15 ? code : code ^ (1 << ((draw >>> 4) & 3));
}

function valid(code: number) {
  return Number.isInteger(code) && code >= 0 && code <= 15;
}

export class Trust extends Memory {
  declare readonly policy: Settings;
  declare readonly bids: TrustDecision[];
  declare choices: TrustDecision[];
  readonly gene = new Uint8Array(edges.length);
  readonly shadow = new Uint8Array(edges.length);
  readonly launchedGene = new Uint8Array(edges.length);
  readonly launchedShadow = new Uint8Array(edges.length);
  readonly local = new Int8Array(edges.length);
  readonly transfers: Transfer[] = [];
  readonly lessons: Lesson[] = [];
  private readonly reversed = new Uint8Array(END + 1);
  private readonly prior = new Int8Array(edges.length);
  private readonly samples = new Uint16Array(edges.length);
  private readonly hops = new Uint16Array(edges.length);
  private readonly founder = new Uint8Array(edges.length);
  private readonly bare: number;

  constructor(s: Water, cfg: Settings) {
    super(s, cfg);
    for (const bank of [cfg.genes, cfg.shadows])
      if (bank && (bank.length !== 8 || !Array.from(bank).every(valid)))
        throw Error("Expected eight four-bit founder rules");
    if (
      (cfg.fixed !== undefined && !valid(cfg.fixed)) ||
      (cfg.overrideRule && !valid(cfg.overrideRule.gene))
    )
      throw Error("Invalid trust rule");
    this.bare = cfg.fixed ?? 3;
    this.gene.fill(this.bare);
    this.shadow.fill(this.bare);
    if (cfg.regime === "shifting") {
      const times = flips(cfg.seed);
      for (let j = 0; j < times.length; j += 2)
        this.reversed.fill(1, times[j], times[j + 1]);
    }
  }

  initialize(rings: { edges: number[] }[]) {
    const { fixed, genes, shadows } = this.policy;
    rings.forEach((ring, j) => {
      for (const e of ring.edges) {
        this.gene[e] = fixed ?? genes?.[j] ?? 3;
        this.shadow[e] = fixed ?? shadows?.[j] ?? 3;
        this.founder[e] = 1;
      }
    });
  }

  override move(moves: Map<number, number>) {
    super.move(moves);
    // Only founder flags and rules are non-default during initial mixing.
    for (const field of [this.gene, this.shadow, this.founder]) {
      const old = field.slice();
      field.fill(field === this.founder ? 0 : this.bare);
      for (const [from, to] of moves) field[to] = old[from];
    }
  }

  override forecast(tick: number, site: number, edge: number, weight: number) {
    return predict(
      this.policy,
      tick,
      site,
      edge,
      weight,
      this.reversed[tick] ? "reverse" : "stable",
    );
  }

  private expressed(e: number) {
    return this.policy.neutral ? 3 : this.gene[e];
  }

  protected override learn(e: number, weight: number, d: 1 | -1) {
    const code = this.expressed(e),
      n = ++this.samples[e];
    // Same realized cues and outcomes, blank receipt. This observer never
    // controls the living bond and is never sent on a packet.
    this.prior[e] = this.local[e];
    this.local[e] = update(code, this.local[e], d, n);
    return update(code, weight, d, n);
  }

  override harvest(e: number, n: number) {
    const count = this.probes.length,
      localBefore = this.local[e];
    super.harvest(e, n);
    if (this.probes.length !== count)
      this.lessons.push(
        Object.assign(this.probes[count], {
          gene: this.gene[e],
          localBefore,
          localAfter: this.local[e],
        }),
      );
  }

  protected override vote(
    e: number,
    tick: number,
    sensed: boolean,
    upkeep: boolean,
    port: number,
  ) {
    const v = super.vote(e, tick, sensed, upkeep, port);
    const d = v.decision;
    const localBefore =
      this.updatedAt[e] === tick ? this.prior[e] : this.local[e];
    const localPredicted =
      localBefore === 0 ? d.zero : localBefore > 0 ? d.colour : !d.colour;
    Object.assign(d, {
      gene: this.gene[e],
      localBefore,
      localPredicted,
      localChoice: localPredicted === d.predicted ? v.choice : v.other,
    });
    return v;
  }

  protected override transmit(e: number, r: number, signal: Signal) {
    super.transmit(e, r, signal);
    const p = signal as Message;
    const { fixed, frozen, overrideRule, seed } = this.policy;
    const tick = this.s.t,
      mutable = !frozen && fixed === undefined;
    let gene = mutable
      ? mutate(p.gene, key(seed, tick, 970000 + e))
      : (fixed ?? p.gene);
    const shadow = mutable
      ? mutate(p.shadow, key(seed, tick, 980000 + e))
      : (fixed ?? p.shadow);
    if (overrideRule?.tick === tick && overrideRule.edge === e)
      gene = overrideRule.gene;
    this.gene[e] = gene;
    this.shadow[e] = shadow;
    this.hops[e] = p.depth + 1;
    this.founder[e] = +p.founder;
    this.weight[e] = cap(this.expressed(e), this.weight[e]);
    this.transfers.push(
      Object.assign(this.births[this.births.length - 1], {
        received: this.weight[e],
        gene,
        shadow,
        parentGene: p.gene,
        parentShadow: p.shadow,
        depth: this.hops[e],
        founder: p.founder,
      }),
    );
  }

  private clear(e: number) {
    this.gene[e] = this.shadow[e] = this.bare;
    this.local[e] =
      this.prior[e] =
      this.samples[e] =
      this.hops[e] =
      this.founder[e] =
        0;
  }

  override settle(log: Change) {
    // Capture before clearing any address. The original winner selection,
    // parent weight, contact payments and construction code stay in Imprint.
    const packets = this.s.packets,
      offset = packets.length - log.emitted.length;
    log.emitted.forEach((e, j) => {
      const p = packets[offset + j] as Message;
      p.gene = this.gene[e];
      p.shadow = this.shadow[e];
      p.depth = this.hops[e];
      p.founder = !!this.founder[e];
    });
    for (const { e } of log.flashes) {
      this.launchedGene[e] = this.gene[e];
      this.launchedShadow[e] = this.shadow[e];
      this.clear(e);
    }
    for (const e of log.broken) this.clear(e);
    super.settle(log);
  }
}

export class TrustStudy extends Study {
  declare readonly tide: Trust;
  declare readonly cfg: Settings;
  constructor(cfg: Settings) {
    super(cfg, (s) => new Trust(s, cfg));
    this.tide.initialize(this.tank.founders);
  }
}
export const trustStudy = (cfg: Settings) => new TrustStudy(cfg);
