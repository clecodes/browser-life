import { MIX } from "../confluence/start.ts";
import type { Tank, Motif } from "../confluence/tank.ts";
import type { Event } from "../wake/watch.ts";
import { edges, other, points } from "../wake/water.ts";
import { same, translate } from "../wake/measure.ts";

// A transaction earns one record only after a successful joint discharge.
// The first two rims touch the paid edge. An extension names a third rim
// already partnered with one of them before the transaction.
export interface Build {
  edge: number;
  lost?: number; // Same port and grain identities, whether or not sheared.
  shear?: number; // A shear separating these two rims, possibly at a different port.
  shearEdge?: number;
  paid: number;
  event: Event;
  next?: Event;
  rims: Motif[];
  ids: number[];
  repair: boolean;
  matureRepair: boolean;
  rediscovery: boolean;
  novel: boolean;
  extension: boolean;
  prior?: Build;
}

interface Gap {
  edge: number;
  tick: number;
  u: number;
  v: number;
  sheared: boolean;
}
interface Payment {
  tick: number;
  sides: [Set<number>, Set<number>];
  lost?: number;
  cuts: Gap[];
}
interface Bond {
  u: number;
  v: number;
  born: number;
  payment?: Payment;
}

function touches(m: Motif, site: number) {
  return m.links.some((k) => edges[k].a === site || edges[k].b === site);
}

// A novel connector differs in *position* from the translated direct
// connectors of the parent. A repeated payment alone does not qualify.
function newPort(a: Motif, b: Motif, k: number) {
  const prev = a.parent!;
  return !prev.event.directions.some(
    (d) =>
      same(translate(prev.links, d), a.links) &&
      same(translate(b.parent!.links, d), b.links) &&
      translate(prev.event.edges, d).includes(k),
  );
}

export class History {
  readonly joins: Build[] = [];
  readonly repairs: Build[] = [];
  readonly rediscoveries: Build[] = [];
  readonly extensions: Build[] = [];
  readonly repeats: Build[] = [];
  private bonds = new Map<number, Bond>();
  private gaps = new Map<number, Gap>();
  private byEvent = new Map<Event, Build[]>();
  private represented = new Map<Event, Set<number>>();
  private seen = 0;
  private payments = 0;

  private component(i: number) {
    const sites = new Set([i]);
    for (const site of sites)
      for (const k of points[site].edges)
        if (this.bonds.has(k)) sites.add(other(k, site));
    return sites;
  }

  // Every edge already in this graph preceded the offer, including ordinary
  // binding this tick and earlier paid offers. No later offer is visible.
  private payment(edge: number, now: number): Payment | undefined {
    const { a, b } = edges[edge];
    const left = this.component(a);
    if (left.has(b)) return;
    const right = this.component(b);
    const gap = this.gaps.get(edge);
    const cuts = [];
    for (const g of this.gaps.values()) {
      if (!g.sheared || g.tick >= now) continue;
      const old = edges[g.edge];
      // Both horizontal rims keep their depth. Every vertical edge is
      // oriented from the lower site to the higher one.
      if (left.has(old.a) && right.has(old.b)) cuts.push(g);
    }
    return {
      tick: now,
      sides: [left, right],
      lost: gap && gap.tick < now ? gap.tick : undefined,
      cuts,
    };
  }

  // Search only the actual two chains of parents, never a parallel copy
  // with the same founder IDs. Each intervening discharge must be shared.
  private prior(a: Motif, b: Motif, pulse: number) {
    let x = a.parent,
      y = b.parent;
    while (x && y && x.event === y.event) {
      for (const r of this.byEvent.get(x.event) ?? [])
        if (
          r.rediscovery &&
          r.shear !== undefined &&
          r.event.tick < pulse &&
          r.rims.includes(x) &&
          r.rims.includes(y)
        )
          return r;
      x = x.parent;
      y = y.parent;
    }
  }

  private record(event: Event, rims: Motif[]) {
    // Follow this discharge's actual parents. A parent can have multiple
    // children, so retain only its first complete joint continuation.
    for (const parent of new Set(rims.map((m) => m.parent!.event))) {
      for (const r of this.byEvent.get(parent) ?? []) {
        if (r.next || !r.rims.every((p) => rims.some((m) => m.parent === p)))
          continue;
        r.next = event;
        if (r.prior) this.repeats.push(r);
      }
    }
    if (rims.length < 2) return;
    const birth = (m: Motif) =>
      Math.max(...m.links.map((k) => this.bonds.get(k)!.born));
    const entries: Build[] = [];
    for (const k of event.edges) {
      const p = this.bonds.get(k)?.payment;
      if (!p) continue;
      const { a, b } = edges[k];
      const left = rims.find((m) => touches(m, a));
      const right = rims.find((m) => touches(m, b));
      if (!left || !right || left.id === right.id) continue;
      const ready = Math.max(birth(left), birth(right));
      if (ready >= p.tick) continue;
      const cuts = p.cuts.filter(
        (g) =>
          ready < g.tick &&
          touches(left, edges[g.edge].a) &&
          touches(right, edges[g.edge].b),
      );
      // A pulse may sever several ports at once. Prefer to show the exact
      // one restored, if the restored edge was among those severed.
      const cut = cuts.find((g) => g.edge === k) ?? cuts[0];
      const rediscovery = left.parent!.event === right.parent!.event;

      // For a larger merger choose a single witness to extension. Its
      // co-firing parent predates the newcomer and it is on that parent's
      // side of the gap before this transaction.
      const partner = (old: Motif, fresh: Motif, side: Set<number>) => {
        const parent = old.parent!.event;
        const ids = this.represented.get(parent);
        if (!ids || ids.has(fresh.id)) return;
        return rims.find(
          (m) =>
            m.id !== old.id &&
            m.id !== fresh.id &&
            m.parent!.event === parent &&
            birth(m) < p.tick &&
            side.has(edges[m.links[0]].a),
        );
      };
      const third = rediscovery
        ? undefined
        : (partner(left, right, p.sides[0]) ??
          partner(right, left, p.sides[1]));
      const members = third ? [left, right, third] : [left, right];
      const r: Build = {
        edge: k,
        lost: p.lost,
        shear: cut?.tick,
        shearEdge: cut?.edge,
        paid: p.tick,
        event,
        rims: members,
        ids: members.map((m) => m.id),
        repair: p.lost !== undefined,
        matureRepair: p.lost !== undefined && ready < p.lost,
        rediscovery,
        novel: rediscovery && newPort(left, right, k),
        extension: !!third,
        prior:
          rediscovery && cut ? this.prior(left, right, cut.tick) : undefined,
      };
      this.joins.push(r);
      if (r.repair) this.repairs.push(r);
      if (r.rediscovery) this.rediscoveries.push(r);
      if (r.extension) this.extensions.push(r);
      entries.push(r);
    }
    if (entries.length) this.byEvent.set(event, entries);
  }

  observe(t: Tank, sheared: ReadonlySet<number>) {
    const now = t.now;
    if (now <= MIX) {
      // Motion ends here. Subsequent contacts have fixed site addresses,
      // and the initial adhesive never earns credit.
      if (now === MIX) {
        this.bonds = new Map(t.w.bonds);
        this.payments = t.connections.length;
      }
      return;
    }
    const log = t.film.lastChange!;
    if (!log.broken.length && !log.flashes.length && !log.joined.length) {
      this.payments = t.connections.length; // An inert attempt may still have paid.
      return;
    }
    // The solver has already removed the flashing bonds. Use the previous
    // graph to identify their exact births, even if a site rebound this tick.
    const emitted = new Map<Event, Motif[]>();
    while (this.seen < t.motifs.length) {
      const m = t.motifs[this.seen++];
      // Even an unsampled claim is a veto against calling its founder new.
      if (!this.represented.has(m.event))
        this.represented.set(m.event, new Set());
      this.represented.get(m.event)!.add(m.id);
      if (!m.sampled || m.stage < 1) continue;
      if (!emitted.has(m.event)) emitted.set(m.event, []);
      emitted.get(m.event)!.push(m);
    }
    for (const [e, ms] of emitted) this.record(e, ms);
    for (const k of log.broken) {
      const old = this.bonds.get(k)!;
      if (edges[k].axis === 3)
        this.gaps.set(k, {
          edge: k,
          tick: now,
          u: old.u,
          v: old.v,
          sheared: sheared.has(k),
        });
      this.bonds.delete(k);
    }
    for (const { e } of log.flashes) this.bonds.delete(e);
    const live = new Set<number>();
    while (this.payments < t.connections.length) {
      const o = t.connections[this.payments++];
      if (o.live && edges[o.edge].axis === 3) live.add(o.edge);
    }
    const grain = t.w.sea.grain;
    for (const [k, g] of this.gaps) {
      const { a, b } = edges[k];
      if (grain[a] !== g.u || grain[b] !== g.v) this.gaps.delete(k);
    }
    for (const k of log.joined) {
      const payment = live.has(k) ? this.payment(k, now) : undefined;
      this.bonds.set(k, { ...t.w.bonds.get(k)!, payment });
      this.gaps.delete(k);
    }
    // A later separation cannot claim an earlier shear after a surviving
    // alternate route or an intervening reconnection. Physical gaps remain
    // eligible for a same-grain repair until the contact itself rebinds.
    if (log.broken.length || log.joined.length) {
      for (const [k, g] of this.gaps)
        if (g.sheared && this.component(edges[k].a).has(edges[k].b))
          g.sheared = false;
    }
  }
}
