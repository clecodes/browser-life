import {
  N,
  edges,
  points,
  key,
  current,
  shift,
  wrap,
  X,
  Y,
  site,
} from "../wake/water.ts";
import type { Water, Medium } from "../wake/physics.ts";
export const CAP = 32,
  LIFETIME = 160,
  SHEAR = 144;
export type Reach = "broad" | 3 | 4 | 5;
export type Effect = "shelter" | "divert" | "retain" | "guard" | "all" | "bare";
interface Drop {
  launched: number;
  i: number;
  to: number;
  units: number;
}
export function junctions(links: number[]) {
  const count = new Map<number, number>();
  for (const k of links)
    for (const i of [edges[k].a, edges[k].b])
      count.set(i, (count.get(i) ?? 0) + 1);
  return [...count.keys()].filter((i) => count.get(i) === 3);
}
// A retarded current. Each deposit follows its launch direction for
// n steps. Only arrival, lifetime and site affect the local dynamics.
// The origin is retained solely to subtract an experimental treatment.
export class Lee {
  readonly depth = new Uint16Array(N);
  private incoming = new Map<number, Drop[]>();
  private drying = new Map<number, Drop[]>();
  cost = 0;
  emit(t: number, i: number, d: number, reach: Reach) {
    for (let n = 2; n <= 6; n++) {
      if (reach !== "broad" && reach !== n) continue;
      const at = t + n,
        units = reach === "broad" ? 1 : 5;
      const batch = this.incoming.get(at) ?? [];
      batch.push({ launched: t, i, to: shift(i, d, n), units });
      this.cost += units;
      this.incoming.set(at, batch);
    }
  }
  settle(t: number) {
    const gone = this.drying.get(t);
    if (gone) {
      for (const drop of gone) this.depth[drop.to] -= drop.units;
      this.drying.delete(t);
    }
    const due = this.incoming.get(t);
    if (due) {
      for (const drop of due) this.depth[drop.to] += drop.units;
      this.drying.set(t + LIFETIME, due);
      this.incoming.delete(t);
    }
  }
  // Only modify emissions after the final contact was formed. A control
  // moves those same deposits, preserving arrival and expiration times.
  erase(sites: Set<number>, after = 0, move = false) {
    let removed = 0;
    for (const queue of [this.incoming, this.drying])
      for (const [t, batch] of queue) {
        const keep = batch.filter((p) => {
          if (!sites.has(p.i) || p.launched <= after) return true;
          if (queue === this.drying) this.depth[p.to] -= p.units;
          removed += p.units;
          if (move) {
            p.to = shift(p.to, 1, 7);
            if (queue === this.drying) this.depth[p.to] += p.units;
          }
          return move;
        });
        if (keep.length) queue.set(t, keep);
        else queue.delete(t);
      }
    return removed;
  }
  rotate(at: number) {
    if (this.incoming.size) throw Error("Settle first");
    const c = points[at];
    this.depth.fill(0);
    for (const batch of this.drying.values())
      for (const p of batch) {
        const a = points[p.to],
          r = wrap(a.r - c.r, Y),
          q = wrap(a.x - c.x, X) - r / 2;
        p.to = site(c.q - r, c.r + q + r, a.h);
        this.depth[p.to] += p.units;
      }
  }
  write(s: Water, reach: Reach) {
    const d = current(s.t + 1 + s.phase, s.policy === "steady");
    for (let i = 0; i < N; i++)
      if (s.degree[i] === 3) this.emit(s.t + 1, i, d, reach);
  }
  at(i: number) {
    return Math.min(CAP, this.depth[i]);
  }
}
export const channel = {
  shelter: 1,
  retain: 2,
  guard: 4,
  divert: 8,
  all: 15,
} as const;
export class WaterEffects implements Medium {
  // In a partial erasure only the selected effects lose the deposits.
  preserved?: { intact: Lee; mask: number };
  private field(bit: number) {
    return this.preserved && !(this.preserved.mask & bit)
      ? this.preserved.intact
      : this.bed;
  }
  moved = 0;
  stayed = 0;
  blocked = 0;
  saved = 0;
  constructor(
    readonly s: Water,
    readonly bed: Lee,
    readonly effect: Effect,
    readonly shear: number = SHEAR,
    readonly coolingOffset = 12000,
    readonly individualCooling = false,
  ) {}
  flow(i: number, to: number) {
    if (this.effect === "all" || this.effect === "retain") {
      if (
        (key(this.s.seed, this.s.t, 100000 + i) & 63) <
        this.field(channel.retain).at(i)
      ) {
        this.stayed++;
        return i;
      }
    }
    if (this.effect === "all" || this.effect === "divert") {
      // Sample a second neighbour. Follow the gradient on a fraction
      // of encounters, moving the same unit without adding matter.
      const near = points[i].near,
        r = key(this.s.seed, this.s.t, 102000 + i);
      const j = near[(r >>> 6) % near.length];
      const bed = this.field(channel.divert);
      if ((r & 63) < bed.at(j) - bed.at(to)) {
        this.moved++;
        return j;
      }
    }
    return to;
  }
  wear(e: number, base: number) {
    const { a, b, axis } = edges[e];
    const raw = base + (axis === 3 ? this.shear : 0);
    if (this.effect !== "shelter" && this.effect !== "all") return raw;
    const bed = this.field(channel.shelter);
    const cover = bed.at(a) + bed.at(b);
    const threshold = Math.max(1, raw - ((raw * cover) >> 6));
    const r = key(this.s.seed, this.s.t, e + 2000) & 65535;
    if (r < raw && r >= threshold) this.saved++;
    return threshold;
  }
  allowBare(e: number) {
    if (this.effect !== "guard" && this.effect !== "all") return true;
    const { a, b } = edges[e];
    const bed = this.field(channel.guard);
    const blocked =
      (key(this.s.seed, this.s.t, 104000 + e) & 63) < bed.at(a) + bed.at(b);
    if (blocked) this.blocked++;
    return !blocked;
  }
}
