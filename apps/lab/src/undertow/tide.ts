import { Adhesion, type Signal } from "../confluence/adhesion.ts";
import { MIX } from "../confluence/start.ts";
import { SWITCH, trial as stock } from "../succession/weather.ts";
import { join, vacant, type Change, type Water } from "../wake/physics.ts";
import { X, edges, key, link, mod, other, points } from "../wake/water.ts";

export { SWITCH, END } from "../succession/weather.ts";
export const FORK = 1200;
export type Arm =
  | "inherit"
  | "blocked"
  | "always"
  | "brace"
  | "switch"
  | "freeze"
  | "shifted"
  | "smoothRow"
  | "roughRow"
  | "invert";
export type WaterMode = "band" | "reverse" | "smooth" | "rough";
export interface Settings {
  seed: number;
  arm?: Arm;
  water?: WaterMode;
  fork?: boolean;
  // External replay intervention. No trait or ancestry information is read.
  misread?: { tick: number; port: number; edge: number };
}
export function trial(cfg: Settings) {
  return stock({ seed: cfg.seed });
}
export interface Vote {
  edge: number;
  // A donor can have its own estimate of conditions at a shared port.
  cue?: boolean;
  code: number;
  label: number;
  inherited: boolean;
  choice: number;
  other: number;
}
export interface Action {
  tick: number;
  edge: number;
  from?: number;
  kind: "join" | "dissolve" | "brace" | "redirect" | "failed" | "hit" | "shear";
  rough: boolean;
  cue: boolean;
  donors: Vote[];
}
export interface Bid {
  tick: number;
  port: number;
  rough: boolean;
  cue: boolean;
  donor: Vote;
}
const counts = () => ({
  ports: 0,
  ready: 0,
  occupied: 0,
  upkeep: 0,
  exposed: 0,
  protectedHits: 0,
  shear: 0,
  joined: 0,
  braced: 0,
  dissolved: 0,
  redirected: 0,
  failed: 0,
  spent: 0,
  withdrawn: 0,
});
export type Counts = ReturnType<typeof counts>;
type Move = { action: Action; partner: number };

// Use physical x (staggered rows) in half-column units. X=18 permits an
// exact quarter-cycle displacement. An exposed band covers nine columns.
function load(cfg: Settings, t: number, i: number, offset: number) {
  if (t <= SWITCH) return false;
  const mode = cfg.fork && t <= FORK ? "band" : cfg.water;
  if (mode === "smooth" || mode === "rough") return mode === "rough";
  const elapsed = t - SWITCH - 1;
  const start =
    mode === "reverse" ? -Math.floor(elapsed / 8) : Math.floor(elapsed / 16);
  return mod(2 * (points[i].x - start) + offset, 2 * X) < X;
}
export function rough(cfg: Settings, t: number, site: number) {
  return load(cfg, t, site, 0);
}
function arm(cfg: Settings, t: number): Arm {
  return cfg.fork && t <= FORK ? "inherit" : (cfg.arm ?? "inherit");
}
export function cue(cfg: Settings, t: number, site: number) {
  switch (arm(cfg, t)) {
    case "shifted":
      return load(cfg, t, site, X / 2);
    case "invert":
      return !rough(cfg, t, site);
    case "roughRow":
      return true;
    case "smoothRow":
      return false;
    default:
      return rough(cfg, t, site);
  }
}

export function row(code: number, rough: boolean) {
  return (code >>> (+rough * 3)) & 7;
}
// The low bit of a row governs offers. The upper two encode hold,
// dissolve, reinforce and redirect, respectively.
export function response(code: number, sensed: boolean, rule: Arm) {
  switch (rule) {
    case "blocked":
      return 0;
    case "always":
      return 1;
    case "brace":
      return 5;
    case "switch":
      return sensed ? 5 : 0;
    case "smoothRow":
      return row(code, false);
    case "roughRow":
      return row(code, true);
    default:
      return row(code, sensed);
  }
}
const COST = 16;
export class Tide extends Adhesion {
  readonly sheared = new Set<number>();
  readonly until = new Uint16Array(edges.length);
  readonly actions: Action[] = [];
  readonly votes: Bid[] = [];
  readonly counts = counts();
  readonly byLoad = [counts(), counts()];
  // A copy is logged only when a nonzero variant arrived unchanged.
  readonly copies: [number, number, number, number, number][] = [];
  private readonly inherited = new Uint8Array(edges.length);
  private readonly cuts = new Set<number>();
  private readonly moves: Move[] = [];
  constructor(
    s: Water,
    readonly cfg: Settings,
  ) {
    super(s, trial(cfg));
  }

  private add(high: boolean, field: keyof Counts, n = 1) {
    this.counts[field] += n;
    this.byLoad[+high][field] += n;
  }
  protected vote(
    e: number,
    t: number,
    sensed: boolean,
    upkeep: boolean,
    _port: number,
  ): Vote {
    const code = this.bit[e];
    const read = (r: boolean) => {
      const value = response(code, r, arm(this.cfg, t));
      return upkeep ? value >> 1 : value & 1;
    };
    return {
      edge: e,
      code,
      label: this.variantId[e],
      inherited: !!this.inherited[e],
      choice: read(sensed),
      other: read(!sensed),
    };
  }
  protected override transmit(e: number, r: number, _packet: Signal) {
    const { t } = this.s;
    const frozen = this.cfg.fork
      ? t > FORK
      : t > SWITCH && this.cfg.arm === "freeze";
    this.inherited[e] = +(this.variantId[e] !== 0);
    if (frozen || r & 3) {
      if (this.inherited[e])
        this.copies.push([
          t,
          e,
          this.variantId[e],
          this.bit[e],
          this.winner[e],
        ]);
      return;
    }
    const shift = r & 4 ? 3 : 0;
    if (r & 8) {
      const p = shift + 1;
      const value = (this.bit[e] >>> p) & 3;
      const replacement = (value + 1 + ((r >>> 4) % 3)) & 3;
      this.bit[e] ^= (value ^ replacement) << p;
    } else this.bit[e] ^= 1 << shift;
    this.variantId[e] = t * edges.length + e + 1;
    this.inherited[e] = 0;
    this.mutations++;
  }

  override allowBare(e = 0) {
    return (key(this.s.seed, this.s.t, 660000 + e) & 15) === 0;
  }
  protected override accepts(k: number) {
    const v = this.s.voltage[k];
    return v >= 48 && v <= 256; // temporary glue during mixing only
  }
  override settle(log: Change) {
    super.settle(log);
    for (const k of log.joined) {
      this.until[k] = 0;
      if (!log.lit.has(k)) {
        this.bit[k] = 0;
        this.inherited[k] = 0;
      }
    }
  }
  override released(e: number, n: number) {
    this.until[e] = 0;
    super.released(e, n);
  }

  private charged(e: number) {
    const v = this.s.voltage[e];
    return v >= 48 && v <= 760;
  }
  private order(list: number[], t: number) {
    const rank = (e: number) => key(this.s.seed, t, 820000 + e);
    return list.sort((a, b) => rank(a) - rank(b) || a - b);
  }

  // Film payments happen first. Cuts enter the normal wear path so that
  // grain cooling, contact histories and voltage accounting all agree.
  override begin() {
    super.begin();
    this.cuts.clear();
    this.moves.length = 0;
    this.sheared.clear();
    const s = this.s,
      t = s.t + 1;
    if (t <= SWITCH) return;
    const nominations: number[] = [];
    for (const e of s.bonded) {
      if (edges[e].axis !== 3) continue;
      if (this.until[e] < t) this.until[e] = 0;
      this.add(rough(this.cfg, t, edges[e].a), "occupied");
      if (key(s.seed, t, 800000 + e) % 24 === 0) nominations.push(e);
    }
    for (const e of this.order(nominations, t)) {
      const { a, b, near } = edges[e];
      const pool = near.filter((k) => edges[k].axis !== 3 && this.charged(k));
      if (!pool.length) continue;
      const i = pool[key(s.seed, t, 830000 + e) % pool.length];
      const high = rough(this.cfg, t, a),
        read = cue(this.cfg, t, a);
      this.add(high, "upkeep");
      const v = this.vote(i, t, read, true, e);
      if (!v.choice) continue;
      const local = { tick: t, rough: high, cue: v.cue ?? read, donors: [v] };
      if (v.choice === 2) {
        if (this.until[e]) continue;
        this.until[e] = t + 47;
        s.voltage[i] -= COST;
        this.lost += COST;
        this.add(high, "spent", COST);
        this.add(high, "braced");
        this.actions.push({ ...local, kind: "brace", edge: e });
        continue;
      }
      if (v.choice === 3) {
        // Follow the nominating side to the opposite port. Commit to the
        // withdrawal only if a parallel side exists. It can still refuse.
        const bottom = edges[i].a === a || edges[i].b === a;
        const from = bottom ? a : b,
          opposite = bottom ? b : a;
        const to = other(i, from);
        const far = to + opposite - from;
        const partner = link(opposite, far),
          dest = link(to, far);
        if (!s.voltage[partner] || dest < 0) continue;
        const action: Action = {
          ...local,
          kind: "failed",
          edge: dest,
          from: e,
        };
        this.moves.push({ action, partner });
      } else {
        this.actions.push({ ...local, kind: "dissolve", edge: e });
        this.add(high, "dissolved");
      }
      this.cuts.add(e);
      this.add(high, "withdrawn", s.voltage[e]);
    }
  }
  override wear(e: number, base: number) {
    if (this.cuts.has(e)) return 65536;
    const normal = super.wear(e, base);
    const { seed, t } = this.s,
      { a, axis } = edges[e];
    if (
      axis !== 3 ||
      !rough(this.cfg, t, a) ||
      (key(seed, t, 2000 + e) & 65535) < normal
    )
      return normal;
    this.add(true, "exposed");
    if (key(seed, t, 810000 + e) % 48) return normal;
    const held = this.until[e] >= t;
    this.actions.push({
      tick: t,
      edge: e,
      kind: held ? "hit" : "shear",
      rough: true,
      cue: cue(this.cfg, t, a),
      donors: [],
    });
    if (held) {
      this.add(true, "protectedHits");
      return normal;
    }
    this.sheared.add(e);
    this.add(true, "shear");
    return 65536;
  }

  private open(e: number) {
    const s = this.s,
      { a, b, faces } = edges[e];
    return (
      !s.voltage[e] &&
      !this.cuts.has(e) &&
      s.degree[a] === 2 &&
      s.degree[b] === 2 &&
      vacant(s, a, e) &&
      vacant(s, b, e) &&
      !faces.some((f) => s.trace[f])
    );
  }
  private pay(log: Change, e: number, i: number, j: number, high: boolean) {
    const s = this.s,
      { a, b } = edges[e];
    if (!join(s, e)) throw Error("Occupied port");
    s.voltage[i] -= COST;
    s.voltage[j] -= COST;
    this.adhesionCost += 2 * COST;
    this.lost += 2 * COST;
    this.add(high, "spent", 2 * COST);
    this.offers.push({
      tick: s.t,
      edge: e,
      u: s.grain[a],
      v: s.grain[b],
      live: true,
      mutant: !!(this.variantId[i] || this.variantId[j]),
      donors: [this.variantId[i], this.variantId[j]],
    });
    log.joined.push(e);
    this.winner[e] = 0;
    this.variantId[e] = 0;
    this.bit[e] = 0;
    this.bareContact(e, Math.min(this.rate[i], this.rate[j]));
  }

  private redirect(log: Change, { action, partner }: Move) {
    const s = this.s,
      i = action.donors[0].edge,
      e = action.edge;
    // Ordinary assembly gets priority. A replacement side is born with
    // charge one, so it cannot substitute for a lost donor here.
    if (
      !s.voltage[action.from!] &&
      this.open(e) &&
      this.charged(i) &&
      this.charged(partner)
    ) {
      const consent = this.vote(
        partner,
        s.t,
        cue(this.cfg, s.t, edges[e].a),
        false,
        e,
      );
      action.donors.push(consent);
      if (consent.choice) {
        const { a } = edges[e];
        const bottom = edges[i].a === a || edges[i].b === a;
        this.pay(
          log,
          e,
          bottom ? i : partner,
          bottom ? partner : i,
          action.rough,
        );
        action.kind = "redirect";
      }
    }
    this.add(
      action.rough,
      action.kind === "redirect" ? "redirected" : "failed",
    );
    this.actions.push(action);
  }

  protected override attempt(log: Change) {
    const s = this.s,
      t = s.t;
    if (t <= MIX) return super.attempt(log);
    if (t <= SWITCH) return;
    for (const move of this.moves) this.redirect(log, move);
    const ports: number[] = [];
    for (const k of s.bonded) {
      const { a, b } = edges[k];
      for (const i of [a, b]) {
        if (s.degree[i] !== 2 || this.seenSites.has(i)) continue;
        this.seenSites.add(i);
        for (const e of points[i].edges)
          if (
            edges[e].axis === 3 &&
            edges[e].a === i &&
            s.degree[edges[e].b] === 2
          )
            ports.push(e);
      }
    }
    this.seenSites.clear();
    const sample = (i: number) => {
      const pool = points[i].edges.filter((e) => s.voltage[e]);
      return pool[key(s.seed, t, 420000 + i) % pool.length];
    };
    for (const e of this.order(ports, t)) {
      if (!this.open(e)) continue;
      const { a, b } = edges[e],
        high = rough(this.cfg, t, a);
      this.add(high, "ports");
      const i = sample(a),
        j = sample(b);
      if (!this.charged(i) || !this.charged(j)) continue;
      this.add(high, "ready");
      if (key(s.seed, t, 430000 + e) & 7) continue;
      const read = cue(this.cfg, t, a),
        fault = this.cfg.misread;
      const target = fault?.tick === t && fault.port === e ? fault.edge : -1;
      const leftCue = i === target ? !read : read,
        rightCue = j === target ? !read : read;
      const left = this.vote(i, t, leftCue, false, e),
        right = this.vote(j, t, rightCue, false, e);
      const bid = { tick: t, port: e, rough: high };
      // The other donor has already consented. The recorded vote alone
      // decides the bid, whether it accepts or refuses this opportunity.
      if (right.choice)
        this.votes.push({ ...bid, cue: left.cue ?? leftCue, donor: left });
      if (left.choice)
        this.votes.push({ ...bid, cue: right.cue ?? rightCue, donor: right });
      if (!left.choice || !right.choice) continue;
      this.pay(log, e, i, j, high);
      this.add(high, "joined");
      this.actions.push({
        tick: t,
        edge: e,
        kind: "join",
        rough: high,
        cue: left.cue ?? leftCue,
        donors: [left, right],
      });
    }
  }
}
