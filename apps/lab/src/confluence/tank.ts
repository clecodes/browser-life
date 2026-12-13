import { advance, observe, type Event } from "../wake/watch.ts";
import { audit } from "../wake/audit.ts";
import {
  LIFE,
  RANGE,
  type Change,
  type Packet,
  type Water,
} from "../wake/physics.ts";
import { edges } from "../wake/water.ts";
import { same, translate } from "../wake/measure.ts";
import { Adhesion, type Offer } from "./adhesion.ts";
import { scatter, MIX, type Trial } from "./start.ts";
import { drift } from "./drift.ts";

// A discharge may fan out in several directions. Test each link on
// the proposed route, including the power of its impulse.
export function sentOn(log: Change, d: number) {
  return (k: number) =>
    log.flashes.some(
      (p) =>
        p.e === k &&
        p.power > 0 &&
        (p.d === d || (p.split && (p.d + 3) % 6 === d)),
    );
}

export interface Motif {
  id: number; // founding ring
  stage: number;
  event: Event;
  links: number[];
  parent?: Motif;
  // All links on this path have a unique source / sampled that source.
  strict: boolean;
  sampled: boolean;
  exact: boolean;
  bits: number;
  variants: number[];
  // Labels arriving on the actual sampled packet from this rim's parent.
  inherited: number[];
  // New physical connection between previously separate intact founders.
  joined: boolean;
}
interface Target {
  parent: Motif;
  links: number[];
  whole: number[];
  allSent: boolean;
}
export interface Connection extends Offer {
  pair: number[];
  separate: boolean;
}
interface Birth {
  unique: number;
  possible: number[];
  tick: number;
}
const original: Birth = { unique: 0, possible: [], tick: 0 };

export class Tank {
  readonly w;
  readonly film: Adhesion;
  readonly founders;
  readonly motifs: Motif[] = [];
  readonly connections: Connection[] = [];
  // Active paid contacts are an observer overlay. All labels are downstream
  // of motion, charging and assembly.
  active = new Map<number, Connection>();
  private births = new Map<number, Birth>();
  private targets: Target[] = [];
  private owner = new Map<number, number>();
  readonly acquisitions = new Map<number, Connection[]>();
  contested = 0;
  constructor(
    readonly cfg: Trial,
    medium?: (s: Water) => Adhesion,
    private readonly maxStage = 2,
  ) {
    const { s, founders } = scatter(cfg);
    this.w = observe(s);
    this.founders = founders;
    this.film = medium ? medium(s) : new Adhesion(s, cfg);
    founders.forEach((f, id) => {
      this.film.seed(f.edges, 0, cfg.rate ?? 4);
      for (const k of f.edges) {
        this.film.bit[k] = f.bit;
        this.births.set(k, original);
      }
      for (const g of f.grains) this.owner.set(g, id);
    });
  }
  get now() {
    return this.w.sea.t;
  }
  private move() {
    const moves = drift(
      this.w,
      this.cfg.mode === "pin" ? this.film.offers[0] : undefined,
    );
    this.film.move(moves);
    for (const f of this.founders)
      f.edges = f.edges.map((k) => moves.get(k)!).sort((a, b) => a - b);
    this.active = new Map([...this.active].map(([k, v]) => [moves.get(k)!, v]));
    this.births = new Map([...this.births].map(([k, v]) => [moves.get(k)!, v]));
  }
  private emit(m: Omit<Motif, "variants" | "bits" | "inherited">) {
    const f = this.film;
    const motif: Motif = {
      ...m,
      bits: m.links.reduce((n, k) => n + f.launched[k], 0),
      variants: m.links.map((k) => f.launchedVariant[k]).filter(Boolean),
      inherited: m.links
        .filter(
          (k) =>
            m.parent &&
            f.launchedWinner[k] === m.parent.event.id &&
            m.parent.variants.includes(f.launchedVariant[k]),
        )
        .map((k) => f.launchedVariant[k]),
    };
    this.motifs.push(motif);
    if (m.stage < this.maxStage)
      for (const d of m.event.directions) {
        const sent = sentOn(f.lastChange!, d);
        if (!m.links.every(sent)) continue;
        this.targets.push({
          allSent: m.event.edges.every(sent),
          parent: motif,
          links: translate(m.links, d),
          whole: translate(m.event.edges, d),
        });
      }
  }
  private record(e: Event) {
    if (!e.complete || e.edges.length < 6) return;
    const contains = (links: number[]) =>
      links.length === 6 && links.every((k) => e.edges.includes(k));
    const roots = this.founders
      .map((f, i) => (contains(f.edges) ? i : -1))
      .filter((i) => i >= 0);
    if (roots.length > 1) {
      const offers = e.edges.flatMap((k) => {
        const paid = this.active.get(k);
        return paid?.separate && paid.pair.every((id) => roots.includes(id))
          ? [paid]
          : [];
      });
      if (offers.length) this.acquisitions.set(e.id, offers);
    }
    for (const id of roots) {
      const joined =
        this.acquisitions.get(e.id)?.some((c) => c.pair.includes(id)) ?? false;
      this.emit({
        id,
        stage: 0,
        event: e,
        links: this.founders[id].edges,
        strict: true,
        sampled: true,
        exact: true,
        joined,
      });
    }
    const candidates = new Map<string, Target[]>();
    for (const target of this.targets) {
      const { parent: p, links } = target;
      if (e.tick <= p.event.tick + RANGE + LIFE || !contains(links)) continue;
      if (
        !links.every((k) => this.births.get(k)?.possible.includes(p.event.id))
      )
        continue;
      if (
        e.grains.some(
          (g) =>
            p.event.grains.includes(g) || p.parent?.event.grains.includes(g),
        )
      )
        continue;
      const key = links.join(",");
      const claims = candidates.get(key) ?? [];
      claims.push(target);
      candidates.set(key, claims);
    }
    // No credit if more than one eligible route claims the same physical rim.
    for (const claims of candidates.values()) {
      if (claims.length !== 1) {
        this.contested++;
        continue;
      }
      const { links, whole, parent: p } = claims[0];
      this.emit({
        id: p.id,
        stage: p.stage + 1,
        event: e,
        links,
        parent: p,
        strict:
          p.strict &&
          links.every((k) => this.births.get(k)?.unique === p.event.id),
        sampled:
          p.sampled &&
          links.every((k) => this.film.launchedWinner[k] === p.event.id),
        exact:
          claims[0].allSent &&
          p.exact &&
          e.parent === p.event.id &&
          same(whole, e.edges),
        joined: p.joined,
      });
    }
  }
  private birth(k: number, lit: boolean): Birth {
    const unique = this.w.bonds.get(k)!.parent;
    if (unique || !lit)
      return { unique, possible: unique ? [unique] : [], tick: this.now };
    const live = (face: number) =>
      (this.w.marks.get(face) ?? [])
        .filter((m) => m.from && m.start <= this.now && m.end > this.now)
        .map((m) => m.from);
    const faces = edges[k].faces;
    let possible = live(faces[0]);
    for (const f of faces.slice(1)) {
      const marked = live(f);
      possible = possible.filter((id) => marked.includes(id));
    }
    return { unique, possible, tick: this.now };
  }
  private observeOffers(newOffers: Offer[]) {
    // Reconstruct connectivity just before each sequential transaction,
    // excluding this tick's later offers but including ordinary assembly.
    const later = new Set(newOffers.filter((x) => x.live).map((x) => x.edge));
    const s = this.w.sea;
    for (const o of newOffers) {
      const i = this.owner.get(o.u),
        j = this.owner.get(o.v);
      const pair =
        i !== undefined &&
        j !== undefined &&
        i !== j &&
        this.founders[i].edges.length &&
        this.founders[j].edges.length
          ? [i, j]
          : [];
      let separate = false;
      if (pair.length) {
        const start = this.founders[pair[0]].edges[0],
          end = this.founders[pair[1]].edges[0];
        const connected = new Set([start]);
        for (const k of connected)
          for (const v of edges[k].near)
            if (s.voltage[v] && !later.has(v)) connected.add(v);
        separate = !connected.has(end);
      }
      later.delete(o.edge);
      const entry = { ...o, pair, separate };
      this.connections.push(entry);
      if (o.live) this.active.set(o.edge, entry);
    }
  }
  step() {
    const f = this.film;
    if (!this.cfg.still && this.now < MIX && (this.now + 1) % 3 === 0)
      this.move();
    f.mixNoise();
    f.begin();
    const count = f.offers.length;
    const events = advance(this.w, undefined, f);
    if (this.now <= MIX && events.length)
      throw Error("Discharge during mixing");
    const log = f.lastChange!;
    if (log.emitted.length) {
      const sources = new Map<number, number>();
      for (const e of events)
        if (e.complete) for (const k of e.edges) sources.set(k, e.id);
      const packets = this.w.sea.packets as (Packet & { source?: number })[];
      const offset = packets.length - log.emitted.length;
      log.emitted.forEach(
        (k, i) => (packets[offset + i].source = sources.get(k) ?? 0),
      );
    }
    for (const e of events) this.record(e);
    for (const k of [...log.broken, ...log.flashes.map((x) => x.e)]) {
      this.births.delete(k);
      this.active.delete(k);
      for (const founder of this.founders)
        if (founder.edges.includes(k)) founder.edges = [];
    }
    for (const k of log.joined)
      this.births.set(k, this.birth(k, log.lit.has(k)));
    if (f.offers.length > count) this.observeOffers(f.offers.slice(count));
    // After the last possible signal, a missing contact cannot be restored
    // with the same parent. No physical update reads the observer.
    if (this.now % 16 === 0)
      this.targets = this.targets.filter(
        ({ links, parent: p }) =>
          this.now < p.event.tick + RANGE + LIFE ||
          links.every((k) => this.births.get(k)?.possible.includes(p.event.id)),
      );
  }
  run(until: number, prune = false) {
    if (!Number.isInteger(until) || until < this.now)
      throw Error("Invalid horizon");
    while (this.now < until) {
      if (
        prune &&
        this.founders.length &&
        this.now >= MIX &&
        this.targets.length === 0 &&
        !this.founders.some((f) => f.edges.length)
      )
        break;
      this.step();
    }
    return this;
  }
  check() {
    const matter = audit(this.w.sea);
    const voltage = this.film.audit();
    if (
      this.w.bonds.size !== this.w.sea.bonded.size ||
      this.births.size !== this.w.bonds.size
    )
      throw Error("Binding records disagree");
    if (this.film.adhesionCost !== 32 * this.connections.length)
      throw Error("Offer ledger");
    return { matter, voltage };
  }
}
