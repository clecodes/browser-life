import { Adhesion, type Signal } from "../confluence/adhesion.ts";
import { MIX, type Trial } from "../confluence/start.ts";
import type { Change, Water, Packet } from "../wake/physics.ts";
import { edges, key } from "../wake/water.ts";

export const SWITCH = 480,
  LATE = 1024,
  FIRST = 557,
  PERIOD = 229,
  END = 2400;
export type Arm =
  | "inherit"
  | "blocked"
  | "transient"
  | "revert"
  | "redraw"
  | "shuffle"
  | "fixed"
  | "freeze"
  | "inert"
  | "resetLinks"
  | "resetSignals"
  | "sham";
export interface Settings {
  seed: number;
  arm?: Arm;
  calm?: boolean;
  full?: boolean;
  noSplit?: boolean;
  period?: number;
  shared?: boolean;
}

export function trial(cfg: Settings): Trial {
  return {
    seed: cfg.seed,
    start: "none",
    rate: 3,
    q: 45,
    hazard: 10,
    noSplit: cfg.noSplit,
  };
}

function phase(tick: number, cfg: Settings) {
  return tick < FIRST ? Infinity : (tick - FIRST) % (cfg.period ?? PERIOD);
}
export function pulse(tick: number, cfg: Settings) {
  return !cfg.calm && phase(tick, cfg) === 0;
}

export class Weather extends Adhesion {
  readonly sheared = new Set<number>();
  exposures = 0;
  breaks = 0;
  rebound = 0;
  readonly later = { contacts: 0, ready: 0 };

  constructor(
    s: Water,
    readonly cfg: Settings,
  ) {
    super(s, trial(cfg));
    if (
      cfg.period !== undefined &&
      (!Number.isSafeInteger(cfg.period) || cfg.period <= 0)
    )
      throw Error("Pulse period must be a positive integer");
  }

  // Only the two trait fields move. Keep every packet's physical source,
  // lifetime and film rate, and each bond's position, charge and birth record.
  private reset(value: number, links: boolean, signals: boolean, sham = false) {
    if (links)
      for (const k of this.s.bonded) {
        this.bit[k] = sham ? this.bit[k] : value;
        this.variantId[k] = sham ? this.variantId[k] : 0;
      }
    if (signals) {
      const apply = (p: Signal) => {
        p.bit = sham ? p.bit : value;
        p.adhesionVariant = sham ? p.adhesionVariant : 0;
      };
      for (const p of this.s.packets) apply(p as Signal);
      for (const f of this.s.active) apply(this.landed[f]!);
    }
  }
  private shuffle() {
    const list = [...this.s.bonded].sort((a, b) => a - b);
    for (let i = list.length - 1; i > 0; --i) {
      const a = list[i],
        b = list[key(this.s.seed, LATE, 710000 + i) % (i + 1)];
      for (const field of [this.bit, this.variantId]) {
        const prev = field[a];
        field[a] = field[b];
        field[b] = prev;
      }
    }
  }

  override begin() {
    this.sheared.clear();
    // begin runs before Wake advances its clock. The full boundary tick is
    // identical across arms, including every release and signal in flight.
    const { arm } = this.cfg;
    if (this.s.t === SWITCH && arm === "fixed") this.reset(1, true, true);
    if (this.s.t === LATE) {
      if (arm === "shuffle") this.shuffle();
      if (
        arm === "revert" ||
        arm === "resetLinks" ||
        arm === "resetSignals" ||
        arm === "sham"
      )
        this.reset(
          0,
          arm !== "resetSignals",
          arm !== "resetLinks",
          arm === "sham",
        );
    }
    super.begin();
  }

  override allowBare(e = 0) {
    return (
      !!this.cfg.full || (key(this.s.seed, this.s.t, 660000 + e) & 15) === 0
    );
  }

  override wear(e: number, base: number) {
    const normal = super.wear(e, base);
    const { seed, t } = this.s;
    if (edges[e].axis !== 3 || !pulse(t, this.cfg)) return normal;
    this.exposures++;
    // Wake checks this same low word in discharge. A contact already
    // failing ordinary wear cannot count as an extra loss to shear.
    if (
      (key(seed, t, e + 2000) & 65535) < normal ||
      key(seed, t, 528000 + e) % 100 >= 90
    )
      return normal;
    this.sheared.add(e);
    this.breaks++;
    return 65536;
  }

  protected override accepts(k: number) {
    const v = this.s.voltage[k];
    // Temporary adhesion during mixing does not switch on a genetic bit.
    return v >= 48 && (this.s.t <= MIX ? v <= 256 : !!this.bit[k] && v <= 760);
  }
  protected override attempt(log: Change) {
    const { t } = this.s;
    if (t <= MIX) return super.attempt(log);
    // Calm water has the same pauses in bidding as storm water.
    if (t <= SWITCH || phase(t, this.cfg) < 4) return;
    const { arm } = this.cfg;
    super.attempt(
      log,
      arm === "blocked" ? "off" : arm === "inert" ? "inert" : "on",
      this.later,
    );
  }

  override land(packet: Packet) {
    const won = super.land(packet);
    if (won && this.cfg.shared)
      (packet as Packet & { arrival: number }).arrival = this.s.t;
    return won;
  }

  // Every birth still copies its own winning signal. In the shared
  // treatment only the flip is correlated across an arrival tick.
  protected override transmit(e: number, r: number, packet: Signal) {
    if (this.cfg.shared) {
      const arrival = (packet as Signal & { arrival: number }).arrival;
      if (arrival !== this.s.t - packet.power + this.s.trace[packet.face])
        throw Error("Bad inherited arrival time");
      r = key(this.s.seed, arrival, 750000);
    }
    const { t } = this.s;
    if (t > SWITCH) {
      const { arm } = this.cfg;
      if (arm === "freeze") return;
      if (arm === "transient" || arm === "redraw" || arm === "fixed") {
        this.variantId[e] = 0;
        this.bit[e] = arm === "fixed" ? 1 : arm === "redraw" ? r & 1 : 0;
        if (arm !== "transient") return;
      }
    }
    if ((r & 7) === 0) {
      this.bit[e] ^= 1;
      this.variantId[e] = t * edges.length + e + 1;
      this.mutations++;
    }
  }

  override settle(log: Change) {
    super.settle(log);
    // Ordinary unlit contacts and paid bridges are born with charge 1.
    // Neither can donate in its birth tick, so neither can pass on the
    // temporary default bit before we clear it here.
    const fixed = this.s.t > SWITCH && this.cfg.arm === "fixed";
    for (const e of log.joined) {
      if (!log.lit.has(e)) this.bit[e] = +fixed;
      if (this.sheared.has(e)) this.rebound++;
    }
  }
}
