import { edges, points, patches, N, key, X, Y } from "../wake/water.ts";
import type { Water, Medium, Packet, Change } from "../wake/physics.ts";
export const LIFE = 6;
export type Mode =
  "paid" | "discard" | "off" | "local" | "isotropic" | "responsive";
export interface Climate {
  q: number;
  hazard?: number;
  mode?: Mode;
  noSplit?: boolean;
  mutate?: boolean;
  reset?: boolean;
}
const plane = X * Y;
type Coded = Packet & {
  rate: number;
  priority: number;
  mutant: number;
  variant: number;
};
export interface Bill {
  income: number;
  paid: number;
}
export interface SignalStats {
  sum: number;
  repeated: number;
  rates: number[];
  inherited: number[];
  variants: number[];
  mutant: number;
  split: boolean;
  power: number;
  packets: number;
}
const bill = () => ({ income: 0, paid: 0 });
// The solver sees rates and local water only. Marking original contacts
// for their final bill never affects a physical decision.
export class Film implements Medium {
  readonly noSplit: boolean;
  readonly q: number;
  readonly hazard: number;
  readonly mode: Mode;
  readonly depth = new Uint16Array(N);
  private readonly buckets = Array.from({ length: LIFE }, () => [] as number[]);
  readonly rate = new Uint8Array(edges.length);
  // Observer-only traces. Nothing in allocation or wear reads these.
  lastChange?: Change;
  private readonly variant = new Float64Array(edges.length);
  private readonly faceVariant = new Float64Array(patches.length);
  private readonly sampled = new Int8Array(edges.length).fill(-1);
  readonly emittedVariant = new Float64Array(edges.length);
  readonly emittedSampled = new Int8Array(edges.length);
  private readonly changed = new Uint8Array(edges.length);
  private readonly repeated = new Uint8Array(edges.length);
  private readonly faceMutant = new Uint8Array(patches.length);
  readonly emittedRepeated = new Uint8Array(edges.length);
  private readonly face = new Uint8Array(patches.length);
  private readonly priority = new Uint32Array(patches.length);
  protected readonly original = new Uint8Array(edges.length);
  readonly bills = [bill(), bill(), bill()];
  readonly initial: number;
  remaining: number;
  income = 0;
  paid = 0;
  expired = 0;
  lost = 0;
  built = 0;
  changes = 0;
  copied = 0;
  random = 0;
  // Capture rates before same-tick replacement.
  readonly emittedRate = new Uint8Array(edges.length);
  readonly emittedMutation = new Uint8Array(edges.length);
  readonly emittedSplit = new Uint8Array(edges.length);
  readonly emittedPower = new Uint8Array(edges.length);
  readonly emittedCount = new Uint8Array(edges.length);
  constructor(
    readonly s: Water,
    readonly config: Climate,
  ) {
    this.mode = config.mode ?? "paid";
    this.q = config.q;
    this.hazard = config.hazard ?? 200;
    this.noSplit = !!config.noSplit;
    this.initial = s.voltage.reduce((a, b) => a + b, 0);
    this.remaining = s.bonded.size;
  }
  seed(list: number[], side: number, rate: number) {
    for (const e of list) {
      this.original[e] = side + 1;
      this.rate[e] = rate;
    }
  }
  // Counterfactual interventions between complete ticks. Neither refunds charge.
  drainNew = false;
  rinse() {
    for (const slot of this.buckets) {
      for (let i = 1; i < slot.length; i += 2) this.expired += slot[i];
      slot.length = 0;
    }
    this.depth.fill(0);
  }
  isMutant(e: number) {
    return !!this.changed[e];
  }
  cover(i: number) {
    let n = this.depth[i];
    if (this.mode === "isotropic")
      for (const j of points[i].near) n += this.depth[j];
    else if (this.mode !== "local") {
      if (i >= plane) n += this.depth[i - plane];
      if (i < N - plane) n += this.depth[i + plane];
    }
    return Math.min(this.q, n);
  }
  // A payment of p charge puts p HALF-charge units at each end.
  // Stage all pledges before applying any, including in responsive mode.
  begin() {
    const slot = this.buckets[this.s.t % LIFE];
    for (let j = 0; j < slot.length; j += 2) {
      const { a, b } = edges[slot[j]],
        n = slot[j + 1];
      this.depth[a] -= n;
      this.depth[b] -= n;
      this.expired += n;
    }
    slot.length = 0;
    if (this.mode === "off") return;
    for (const e of this.s.bonded) {
      let n = this.rate[e];
      if (this.mode === "responsive") {
        const { a, b } = edges[e];
        n = Math.min(n, this.q - ((this.cover(a) + this.cover(b)) >> 1));
      }
      if (!n || this.s.voltage[e] <= n) continue;
      this.s.voltage[e] -= n;
      this.paid += n;
      this.bills[this.original[e]].paid += n;
      if (this.drainNew) this.expired += n;
      else if (this.mode !== "discard") slot.push(e, n);
    }
    for (let j = 0; j < slot.length; j += 2) {
      const { a, b } = edges[slot[j]],
        n = slot[j + 1];
      this.depth[a] += n;
      this.depth[b] += n;
    }
  }
  wear(e: number, base: number) {
    const { a, b } = edges[e];
    return (
      base +
      Math.floor(
        (this.hazard * (2 * this.q - this.cover(a) - this.cover(b)) + this.q) /
          (2 * this.q),
      )
    );
  }
  flow(_: number, to: number) {
    return to;
  }
  allowBare() {
    return true;
  }
  harvest(e: number, n: number) {
    this.income += n;
    this.bills[this.original[e]].income += n;
  }
  released(e: number, n: number) {
    this.lost += n;
    if (this.original[e]) this.remaining--;
    this.original[e] = 0;
  }
  // Called after decay and before the physical max update. Equal lifetimes
  // use a seeded lottery. The last tie-break is the smaller rate.
  land(p: Packet) {
    const { face: f, power, rate, priority } = p as Coded,
      remaining = this.s.trace[f];
    if (
      power > remaining ||
      (power === remaining &&
        (priority > this.priority[f] ||
          (priority === this.priority[f] && rate < this.face[f])))
    ) {
      this.priority[f] = priority;
      this.face[f] = rate;
      this.faceMutant[f] = (p as Coded).mutant;
      this.faceVariant[f] = (p as Coded).variant;
      return true;
    }
    return false;
  }
  settle(log: Change) {
    this.lastChange = log;
    const { s } = this;
    for (const f of log.flashes) {
      this.emittedVariant[f.e] = this.variant[f.e];
      this.emittedSampled[f.e] = this.sampled[f.e];
      this.emittedRepeated[f.e] = this.repeated[f.e];
      this.emittedRate[f.e] = this.rate[f.e];
      this.emittedMutation[f.e] = this.changed[f.e];
      this.emittedSplit[f.e] = +f.split;
      this.emittedPower[f.e] = f.power;
      this.emittedCount[f.e] = 0;
    }
    const offset = s.packets.length - log.emitted.length;
    for (let j = 0; j < log.emitted.length; j++) {
      const e = log.emitted[j],
        p = s.packets[offset + j] as Coded;
      p.rate = this.rate[e];
      p.mutant = this.changed[e];
      p.variant = this.variant[e];
      p.priority = key(s.seed, s.t, 140000 + e) >>> 0;
      this.emittedCount[e]++;
    }
    this.built += log.joined.length;
    for (const e of log.joined) {
      const r = key(s.seed, s.t, 150000 + e);
      this.sampled[e] = -1;
      this.variant[e] = 0;
      this.changed[e] = 0;
      this.repeated[e] = 0;
      if (!log.lit.has(e) || this.config.reset) {
        this.rate[e] = r % 5;
        this.random++;
        continue;
      }
      const faces = edges[e].faces;
      const f = faces[r % faces.length];
      let n = this.face[f];
      this.sampled[e] = n;
      this.variant[e] = this.faceVariant[f];
      this.copied++;
      const u = key(s.seed, s.t, 160000 + e);
      if (this.config.mutate && (u & 31) === 0) {
        n = n === 0 ? 1 : n === 4 ? 3 : n + (u & 32 ? 1 : -1);
        this.changed[e] = 1;
        this.variant[e] = s.t * edges.length + e + 1;
        this.changes++;
      }
      if (!this.changed[e]) this.repeated[e] = this.faceMutant[f];
      this.rate[e] = n;
    }
  }
  // A supplementary birth after settle has no incoming film packet.
  protected bareContact(e: number, rate: number) {
    this.sampled[e] = -1;
    this.variant[e] = this.changed[e] = this.repeated[e] = 0;
    this.rate[e] = rate;
    this.built++;
  }
  audit() {
    const voltage = this.s.voltage.reduce((s, x) => s + x, 0);
    if (
      this.initial + this.income + this.built !==
      voltage + this.paid + this.lost
    )
      throw Error("Voltage residual");
    const held = this.depth.reduce((s, x) => s + x, 0);
    if (held !== 2 * (this.mode === "discard" ? 0 : this.paid - this.expired))
      throw Error("Film residual");
    return { voltage, held };
  }
}
