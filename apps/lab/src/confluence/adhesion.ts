import { Film } from "../endowment/film.ts";
import {
  join,
  vacant,
  type Water,
  type Packet,
  type Change,
} from "../wake/physics.ts";
import { edges, key, other, patches, points } from "../wake/water.ts";
import { MIX, type Trial } from "./start.ts";

export interface Signal extends Packet {
  bit: number;
  source?: number;
  adhesionVariant: number;
}
export interface Offer {
  tick: number;
  edge: number;
  u: number;
  v: number;
  live: boolean;
  mutant: boolean;
  donors: [number, number];
}
const COST = 16;
// The physical bit travels on the very packet whose remaining lifetime won.
// Source identifiers and variant labels are observation only.
export class Adhesion extends Film {
  readonly bit = new Uint8Array(edges.length);
  readonly launched = new Uint8Array(edges.length);
  readonly winner = new Int32Array(edges.length);
  readonly launchedWinner = new Int32Array(edges.length);
  readonly variantId = new Float64Array(edges.length);
  readonly launchedVariant = new Float64Array(edges.length);
  readonly landed: (Signal | undefined)[] = new Array(patches.length);
  readonly offers: Offer[] = [];
  readonly seenSites = new Set<number>();
  contacts = 0;
  ready = 0;
  mutations = 0;
  adhesionCost = 0;
  constructor(
    s: Water,
    readonly trial: Trial,
  ) {
    super(s, {
      q: trial.q ?? 45,
      hazard: trial.hazard,
      noSplit: trial.noSplit,
      mode: trial.noFilm ? "discard" : "paid",
    });
  }
  // There are no arrivals during mixing. Only these four bond attributes
  // can then be non-default. Expiring film remains at the old endpoints.
  move(moves: Map<number, number>) {
    for (const field of [this.original, this.rate, this.bit, this.variantId]) {
      const old = field.slice();
      field.fill(0);
      for (const [k, j] of moves) field[j] = old[k];
    }
  }
  // An optional, externally imposed source of variation. The same flip
  // applies to any occupied contact, regardless of its shape or success.
  mixNoise() {
    const s = this.s;
    if (!this.trial.stormNoise || s.t >= MIX) return;
    for (const k of s.bonded)
      if ((key(s.seed, s.t + 1, 470000 + k) & 127) === 0) {
        this.bit[k] ^= 1;
        this.variantId[k] = (s.t + 1) * edges.length + k + 1;
        this.mutations++;
      }
  }
  override land(packet: Packet) {
    const won = super.land(packet);
    if (won) this.landed[packet.face] = packet as Signal;
    return won;
  }
  protected accepts(k: number) {
    return !!this.bit[k] && this.s.voltage[k] >= 48 && this.s.voltage[k] <= 256;
  }
  private donor(i: number) {
    const s = this.s;
    const bonds = points[i].edges.filter((k) => s.voltage[k]);
    const k = bonds[key(s.seed, s.t, 420000 + i) % bonds.length];
    return this.accepts(k) ? k : -1;
  }
  protected attempt(
    log: Change,
    mode = this.trial.mode ?? "on",
    counts?: { contacts: number; ready: number },
  ) {
    const s = this.s;
    if (
      ((mode === "off" && !counts) ||
        mode === "early" ||
        mode === "earlyInert") &&
      s.t > MIX
    )
      return;
    const single = mode === "once" || mode === "sham" || mode === "pin";
    if (single && this.offers.length) return;
    const candidates = new Set<number>();
    // Examine only neighbouring ports. A legal port may face a member
    // of the same structure or a stranger. Both cases use the same law.
    for (const k of s.bonded) {
      const { a, b } = edges[k];
      for (const i of [a, b]) {
        if (s.degree[i] !== 2 || this.seenSites.has(i)) continue;
        this.seenSites.add(i);
        for (const j of points[i].edges) {
          if (edges[j].a !== i || s.voltage[j] || s.degree[other(j, i)] !== 2)
            continue;
          candidates.add(j);
        }
      }
    }
    this.seenSites.clear();
    for (const e of [...candidates].sort((a, b) => a - b)) {
      const { a, b, faces } = edges[e];
      if (!vacant(s, a, e) || !vacant(s, b, e) || faces.some((f) => s.trace[f]))
        continue;
      if (s.t <= MIX) this.contacts++;
      if (counts) counts.contacts++;
      const i = this.donor(a),
        j = this.donor(b);
      if (i < 0 || j < 0) continue;
      if (s.t <= MIX) this.ready++;
      if (counts) counts.ready++;
      if (mode === "off" || key(s.seed, s.t, 430000 + e) & 7) continue;
      s.voltage[i] -= COST;
      s.voltage[j] -= COST;
      this.adhesionCost += 2 * COST;
      this.lost += 2 * COST;
      const live =
        mode !== "inert" &&
        mode !== "earlyInert" &&
        mode !== "sham" &&
        mode !== "pin";
      this.offers.push({
        tick: s.t,
        edge: e,
        u: s.grain[a],
        v: s.grain[b],
        live,
        mutant: !!(this.variantId[i] || this.variantId[j]),
        donors: [this.variantId[i], this.variantId[j]],
      });
      if (live) {
        if (!join(s, e)) throw Error("Occupied contact");
        log.joined.push(e);
        // Both donors had to express the bit. Transfer their shared value.
        this.bit[e] = this.bit[i] & this.bit[j];
        this.variantId[e] = 0;
        this.winner[e] = 0;
        this.bareContact(e, Math.min(this.rate[i], this.rate[j]));
      }
      if (single) break;
    }
  }
  override settle(log: Change) {
    const s = this.s;
    for (const { e } of log.flashes) {
      this.launched[e] = this.bit[e];
      this.launchedWinner[e] = this.winner[e];
      this.launchedVariant[e] = this.variantId[e];
    }
    const offset = s.packets.length - log.emitted.length;
    log.emitted.forEach((k, j) => {
      const p = s.packets[offset + j] as Signal;
      p.bit = this.bit[k];
      p.adhesionVariant = this.variantId[k];
    });
    super.settle(log);
    for (const e of log.joined) {
      this.winner[e] = 0;
      this.variantId[e] = 0;
      const r = key(s.seed, s.t, 440000 + e);
      if (!log.lit.has(e) || this.trial.redraw) {
        this.bit[e] = r & 1;
        continue;
      }
      const faces = edges[e].faces;
      const p = this.landed[faces[key(s.seed, s.t, 150000 + e) % faces.length]];
      if (!p) throw Error("Missing signalling face");
      this.winner[e] = p.source ?? 0;
      this.bit[e] = p.bit;
      this.variantId[e] = p.adhesionVariant;
      this.transmit(e, r, p);
    }
    this.attempt(log);
  }
  // The sampled packet and its physical source are already recorded.
  protected transmit(e: number, r: number, _packet: Signal) {
    if (this.trial.mutate && (r & 31) === 0) {
      this.bit[e] ^= 1;
      this.variantId[e] = this.s.t * edges.length + e + 1;
      this.mutations++;
    }
  }
}
