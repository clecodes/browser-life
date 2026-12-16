import { key } from "../wake/water.ts";
import {
  deadlines,
  type Options,
  type Policy,
  type Proposal,
} from "./fledge-types.ts";
import type { Gate } from "./timing.ts";
import { hazards } from "./fledge-hazards.ts";

export const scale = 1 << 24;
export const phase = (t: number) => Math.floor(((t - 1) % 192) / 24);
export const bin = (age: number) =>
  age <= 96 ? age - 1 : age <= 144 ? 96 : age <= 192 ? 97 : 98;
const zeros = () => Array<number>(8).fill(0);

export function maturation(seed: number, arm: Policy, options: Options = {}) {
  const pending = new Map<number, Proposal>(),
    events: Proposal[] = [];
  const live: (Proposal | undefined)[] = [];
  const sourceReady: boolean[] = [];
  const install = new Map<number, () => void>();
  const offered = zeros(),
    kept = zeros(),
    phases = zeros(),
    by = zeros();
  const table = options.hazards ?? hazards;
  let proposals = 0,
    discarded = 0,
    delaySum = 0,
    pendingDonations = 0,
    backDonations = 0;
  function promote(p: Proposal, t: number) {
    const apply = install.get(p.u);
    if (!apply || p.committed || p.discarded) throw Error("Invalid commitment");
    apply();
    p.committed = t;
    pending.delete(p.u);
    install.delete(p.u);
    const age = t - p.born;
    kept[p.next]++;
    phases[phase(t)]++;
    delaySum += age;
    for (let k = 0; k < deadlines.length; k++) if (age <= deadlines[k]) by[k]++;
  }
  const gate: Gate = {
    offer(c, t, u, x, old, donor, next, commit) {
      if (live[u] || pending.has(u)) throw Error("Conflicting proposal");
      const v = c.east[u],
        y = c.east[x],
        prior = pending.get(x);
      const p: Proposal = {
        u,
        v,
        x,
        y,
        born: t,
        old,
        donor,
        next,
        committed: 0,
        discarded: 0,
        fromPending: !!prior,
      };
      if (prior) {
        pendingDonations++;
        if (u === prior.x && v === prior.y) backDonations++;
      }
      sourceReady[u] = !!live[x]?.committed;
      pending.set(u, p);
      install.set(u, commit);
      live[u] = p;
      if (options.trace) events.push(p);
      proposals++;
      offered[next]++;
      if (arm === "immediate") promote(p, t);
      return arm === "silent" ? old : next;
    },
    discard(t, u) {
      const p = pending.get(u);
      if (p) {
        p.discarded = t;
        discarded++;
        pending.delete(u);
        install.delete(u);
      }
      live[u] = undefined;
    },
    finish(c, t, apart) {
      for (const p of pending.values()) {
        const { u, v, x, y, born } = p;
        if (c.east[u] !== v || c.birth[u] !== born)
          throw Error("Stale inheritance");
        const age = t - born;
        if (!age) continue;
        let ok: boolean;
        if (arm === "timer") {
          const threshold = table[bin(age) * 8 + phase(t)];
          if (threshold === undefined) throw Error("Missing timer calibration");
          ok = key(seed, t, 1540000 + u) >>> 8 < threshold;
        } else {
          const a = c.pair[u],
            b = c.pair[v];
          ok =
            a !== x &&
            a !== y &&
            b !== x &&
            b !== y &&
            (arm !== "mature" || apart(u, [x, y]));
        }
        options.risk?.(age, t, ok);
        if (ok) promote(p, t);
      }
    },
  };
  function metrics() {
    const summary: Record<string, number> = {
      proposals,
      discarded,
      open: pending.size,
      delaySum,
      pendingDonations,
      backDonations,
    };
    for (let k = 0; k < 8; k++) {
      summary["offers" + k] = offered[k];
      summary["kept" + k] = kept[k];
      summary["phase" + k] = phases[k];
      summary["by" + deadlines[k]] = by[k];
    }
    return summary;
  }
  return { ...gate, live, sourceReady, pending, events, metrics };
}
