import type { Signal } from "../confluence/adhesion.ts";
import { start } from "../credence/population.ts";
import {
  Trust,
  type Settings,
  type Transfer as TrustTransfer,
} from "../credence/trust.ts";
import { SWITCH, FORK } from "../imprint/memory.ts";
import { Study } from "../imprint/study.ts";
import { THRESHOLD, type Water, type Change } from "../wake/physics.ts";
import { edges, key, other, points } from "../wake/water.ts";

export type Route = "contact" | "gap";
export type Layout = "whole" | "mixed";
export type Mode = "open" | "silent" | "give" | "burn" | "hold";
export interface Config {
  seed: number;
  route: Route;
  layout?: Layout;
  invert?: boolean;
  mode: Mode;
  detail?: boolean;
}
interface Source {
  help: number;
  root: number;
  intact: number;
}
export interface Party extends Source {
  edge: number;
  born: number;
  charge: number;
}
export interface Act {
  tick: number;
  donor: Party;
  recipient: Party;
}
export interface Transfer extends TrustTransfer, Source {
  flip: boolean;
}

export const COST = 128;
const READY = THRESHOLD - COST;

// Address zero in the bank denotes a contact without founder ancestry.
// Number starting sides before physical mixing, within each ring in edge order.
export function initialHelp(
  seed: number,
  layout: Layout = "whole",
  invert = false,
) {
  const bank = new Uint8Array(49);
  const order = (first: number, size: number) => {
    const priority = (j: number) => key(seed, 0, 1010000 + j);
    return Array.from({ length: size }, (_, i) => first + i).sort(
      (a, b) => priority(a) - priority(b) || a - b,
    );
  };
  if (layout === "whole") {
    for (const i of order(0, 8).slice(0, 4)) bank.fill(1, 6 * i + 1, 6 * i + 7);
  } else {
    for (let i = 0; i < 8; i++)
      for (const j of order(6 * i + 1, 6).slice(0, 3)) bank[j] = 1;
  }
  if (invert) for (let i = 1; i < bank.length; i++) bank[i] ^= 1;
  return bank;
}

export class Dividend extends Trust {
  declare readonly transfers: Transfer[];
  readonly acts: Act[] = [];
  readonly help = new Uint8Array(edges.length);
  // Observation only. A reversion never restores intact ancestry.
  readonly root = new Uint8Array(edges.length);
  readonly intact = new Uint8Array(edges.length);
  readonly initialHelp: Uint8Array;

  constructor(
    s: Water,
    settings: Settings,
    readonly experiment: Config,
  ) {
    super(s, settings);
    this.initialHelp = initialHelp(
      experiment.seed,
      experiment.layout,
      experiment.invert,
    );
  }
  override initialize(rings: { edges: number[] }[]) {
    super.initialize(rings);
    rings.forEach((ring, i) =>
      ring.edges.forEach((e, j) => {
        this.root[e] = 6 * i + j + 1;
        this.help[e] = this.initialHelp[this.root[e]];
        this.intact[e] = 1;
      }),
    );
  }
  override move(moves: Map<number, number>) {
    super.move(moves);
    for (const field of [this.help, this.root, this.intact]) {
      const old = field.slice();
      field.fill(0);
      for (const [from, to] of moves) field[to] = old[from];
    }
  }

  private eligible(e: number) {
    const { voltage, degree } = this.s;
    const { axis, a, b } = edges[e];
    return (
      axis !== 3 &&
      voltage[e] >= READY &&
      voltage[e] <= 844 &&
      degree[a] + degree[b] > 2
    );
  }
  private candidates(e: number) {
    if (this.experiment.route === "contact")
      return edges[e].near.filter((k) => this.eligible(k));

    const pool: number[] = [];
    // One link can be reached across either of two empty axial ports.
    for (const i of [edges[e].a, edges[e].b]) {
      for (const p of points[i].edges) {
        if (edges[p].axis !== 3 || this.s.voltage[p]) continue;
        for (const k of points[other(p, i)].edges)
          if (this.eligible(k) && !pool.includes(k)) pool.push(k);
      }
    }
    return pool;
  }
  private party(edge: number): Party {
    return {
      edge,
      born: this.born[edge],
      charge: this.s.voltage[edge],
      help: this.help[edge],
      root: this.root[edge],
      intact: this.intact[edge],
    };
  }

  override begin() {
    super.begin();
    const { mode } = this.experiment;
    const s = this.s,
      tick = s.t + 1;
    if (
      tick <= SWITCH ||
      mode === "silent" ||
      (mode !== "open" && (tick > FORK || this.acts.length))
    )
      return;

    // Nominate against one snapshot after film and maintenance payments.
    // The donor and recipient charge bands cannot overlap.
    const proposals: { from: number; to: number; rank: number }[] = [];
    for (const e of s.bonded) {
      if (
        !this.help[e] ||
        edges[e].axis === 3 ||
        s.voltage[e] < 160 ||
        s.voltage[e] >= READY
      )
        continue;
      const pool = this.candidates(e);
      if (!pool.length) continue;
      proposals.push({
        from: e,
        to: pool[key(s.seed, tick, 1020000 + e) % pool.length],
        rank: key(s.seed, tick, 1030000 + e),
      });
    }
    if (!proposals.length) return;
    proposals.sort((a, b) => a.rank - b.rank || a.from - b.from);
    const taken = new Set<number>();
    for (const { from, to } of proposals) {
      if (taken.has(to)) continue;
      taken.add(to);
      this.acts.push({
        tick,
        donor: this.party(from),
        recipient: this.party(to),
      });
      if (mode !== "hold") {
        s.voltage[from] -= COST;
        if (mode === "burn") this.lost += COST;
        else s.voltage[to] += COST;
      }
      if (mode !== "open") break;
    }
  }

  protected override transmit(e: number, r: number, signal: Signal) {
    super.transmit(e, r, signal);
    const p = signal as Signal & Source;
    const flip = (key(this.s.seed, this.s.t, 1040000 + e) & 63) === 0;
    this.help[e] = p.help ^ +flip;
    this.root[e] = p.root;
    this.intact[e] = flip ? 0 : p.intact;
    Object.assign(this.transfers[this.transfers.length - 1], {
      help: this.help[e],
      root: this.root[e],
      intact: this.intact[e],
      flip,
    });
  }

  override settle(log: Change) {
    // Tag packets before clearing old occupants. Parent settlement may reuse
    // these same addresses for unrelated contacts during this tick.
    const { packets } = this.s,
      offset = packets.length - log.emitted.length;
    log.emitted.forEach((e, j) => {
      const p = packets[offset + j] as Signal & Source;
      p.help = this.help[e];
      p.root = this.root[e];
      p.intact = this.intact[e];
    });
    for (const { e } of log.flashes)
      this.help[e] = this.root[e] = this.intact[e] = 0;
    for (const e of log.broken)
      this.help[e] = this.root[e] = this.intact[e] = 0;
    super.settle(log);
  }
}

export class Game extends Study {
  declare readonly tide: Dividend;
  constructor(readonly config: Config) {
    const { seed, detail } = config;
    const settings: Settings = {
      seed,
      detail,
      regime: "shifting",
      ...start(seed),
    };
    super(settings, (s) => new Dividend(s, settings, config));
    this.tide.initialize(this.tank.founders);
  }
}
export const world = (cfg: Config) => new Game(cfg);
