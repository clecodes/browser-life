import type { Contacts, Frame, Surface } from "./rounds/06.ts";
import { surface } from "./surface.ts";
import { times } from "./rhythm-types.ts";
import { key } from "../wake/water.ts";

export const PORTS = 384;
const SIZE = PORTS + 1;
export const bit = (n: number, d: number) => (n >> d) & 1;
export function histogram(registers: Uint8Array) {
  const counts = Array<number>(8).fill(0);
  for (let i = 1; i < SIZE; i++) counts[registers[i]]++;
  return counts;
}
export const balanced = () => Array<number>(8).fill(PORTS / 8);
function permutation(seed: number, t: number) {
  const rank = (i: number) => key(seed, t, 1500000 + i);
  return Array.from({ length: PORTS }, (_, i) => i + 1).sort(
    (a, b) => rank(a) - rank(b) || a - b,
  );
}
export function founders(seed: number, counts = balanced()) {
  if (
    counts.length !== 8 ||
    counts.some((n) => !Number.isInteger(n) || n < 0) ||
    counts.reduce((a, b) => a + b, 0) !== PORTS
  )
    throw Error("Invalid port mixture");
  const codes = new Uint8Array(SIZE);
  const order = permutation(seed, 0);
  let j = 0;
  counts.forEach((n, k) => {
    for (let i = 0; i < n; i++) codes[order[j++]] = k;
  });
  return codes;
}
// Optional delayed inheritance. The timing engine alone owns permanent writes,
// mutation draws and tags. A proposal can express a code without storing it.
export type Gate = {
  offer: (
    c: Contacts,
    t: number,
    u: number,
    template: number,
    old: number,
    donor: number,
    next: number,
    commit: () => void,
  ) => number;
  discard: (t: number, u: number) => void;
  finish: (c: Contacts, t: number, apart: Frame["apart"]) => void;
};
export function timing(
  seed: number,
  arm: string,
  hazard: Int32Array,
  mix?: number[],
  omit?: { tick: number; port: number },
  gate?: Gate,
) {
  const bed = surface(seed, "intact"),
    base = bed.rules;
  const codes = founders(seed, mix);
  if (arm.startsWith("fixed")) codes.fill(Number(arm.slice(5)), 1);
  const legacy = arm === "relay";
  const writable = ["evolve", "random", "clone", "shuffle"].includes(arm);
  const tags = Uint16Array.from(codes, (_, i) => i);
  const v = () => new Int32Array(SIZE);
  const retry = v(),
    partner = v(),
    incoming = v(),
    until = v(),
    cutNow = v(),
    releaseAge = v();
  const parentCodes = v(),
    parentBirths = v(),
    childCodes = v(),
    repaired = v();
  const select = [0, 0, 0],
    drift = [0, 0, 0],
    donorBias = [0, 0, 0];
  let c: Contacts,
    t = 0;
  let writes = 0,
    matches = 0,
    mutations = 0,
    heldTicks = 0,
    repairPaid = 0,
    repairs = 0,
    cuts = 0,
    guided = 0;
  let usedRepair = false;
  function shuffle() {
    const from = permutation(seed, t),
      old = codes.slice(),
      labels = tags.slice();
    from.forEach((u, i) => {
      codes[i + 1] = old[u];
      tags[i + 1] = labels[u];
    });
  }
  function inherit(u: number, template: number) {
    const donor =
      arm === "random" ? 1 + (key(seed, t, 1510000 + u) % PORTS) : template;
    const bits = codes[donor];
    const mut =
      !(omit?.tick === t && omit.port === u) &&
      arm !== "clone" &&
      (key(seed, t, 1520000 + u) & 31) === 0;
    const to = mut ? bits ^ (1 << (key(seed, t, 1530000 + u) % 3)) : bits;
    const tag = tags[donor],
      original = codes[template];
    function commit() {
      for (let k = 0; k < 3; k++) {
        // Center on the population immediately before this write. Keep an
        // integer sum to avoid rounding successive changes in frequency.
        const population = PORTS / 2 + select[k] + drift[k];
        donorBias[k] += PORTS * bit(bits, k) - population;
        select[k] += bit(bits, k) - bit(codes[u], k);
        drift[k] += bit(to, k) - bit(bits, k);
      }
      if (to === original) matches++;
      tags[u] = tag;
      codes[u] = to;
      writes++;
      if (mut) mutations++;
    }
    if (gate)
      return gate.offer(c, t, u, template, codes[u], original, to, commit);
    commit();
    return to;
  }
  function cancel(u: number) {
    if (!u || !partner[u]) return;
    incoming[partner[u]] = 0;
    retry[u] = partner[u] = 0;
  }
  function canCut(u: number, weak: number) {
    return (
      !!u &&
      !!c.east[u] &&
      t - Math.max(weak, c.birth[u]) >= releaseAge[u] &&
      bed.debit(u, 8)
    );
  }
  const rules: Surface = {
    init(contacts) {
      base.init(contacts);
      c = contacts;
    },
    start(now) {
      t = now;
      base.start(t);
      if (legacy) return;
      if (arm === "shuffle" && t % 192 === 0) shuffle();
      for (let u = 1; u < SIZE; u++) {
        if (retry[u] && retry[u] < t) cancel(u);
        if (until[u] >= t) {
          if (bed.debit(u, 1)) heldTicks++;
          else until[u] = 0;
        }
      }
      // All charges and rung decisions use the pre-loss graph. Do not pay for
      // spontaneous cuts. This is the same draw used in the mobile core.
      for (let u = 1; u < SIZE; u++) {
        const b = c.pair[u];
        if (b <= u || (key(seed, t, 12 * 4096 + u) & 1023) < hazard[t])
          continue;
        const w = c.weak[u];
        if (
          canCut(u, w) ||
          canCut(c.west[u], w) ||
          canCut(b, w) ||
          canCut(c.west[b], w)
        ) {
          cutNow[u] = t;
          cuts++;
        }
      }
    },
    finish: gate ? (apart) => gate.finish(c, t, apart) : undefined,
    drop(u) {
      gate?.discard(t, u);
      until[u] = 0;
      if (!legacy && bed.debit(u, 32)) {
        repairPaid++;
        retry[u] = t + times[1][bit(codes[u], 1)];
        partner[u] = c.east[u];
        incoming[partner[u]] = u;
      }
      base.drop(u);
    },
    held(u) {
      return legacy ? base.held(u) : t > 0 && until[u] >= t;
    },
    accept(u, b, draw, rate) {
      usedRepair =
        !legacy &&
        retry[u] === t &&
        partner[u] === b &&
        draw >= rate &&
        draw < rate + 512;
      if (usedRepair) {
        bed.assistedBy[u] = 0;
        return true;
      }
      return base.accept(u, b, draw, rate);
    },
    joined(u, template) {
      base.joined(u, template);
      cancel(u);
      cancel(incoming[c.east[u]]);
      parentCodes[u] = codes[template];
      parentBirths[u] = c.birth[template];
      let expressed = codes[u];
      if (template) {
        guided++;
        if (writable) expressed = inherit(u, template);
      }
      childCodes[u] = codes[u];
      repaired[u] = +usedRepair;
      if (usedRepair) repairs++;
      releaseAge[u] = times[2][bit(expressed, 2)];
      until[u] = bed.assistedBy[u]
        ? t + (legacy ? 24 : times[0][bit(expressed, 0)])
        : 0;
    },
  };
  function counters() {
    const freq = histogram(codes);
    const register: Record<string, number> = {};
    freq.forEach((n, i) => (register["code" + i] = n));
    for (const [i, name] of ["H", "R", "L"].entries()) {
      const n = freq.reduce((a, b, j) => a + b * bit(j, i), 0);
      register["long" + name] = n / PORTS;
      register["selection" + name] = select[i] / PORTS;
      register["mutation" + name] = drift[i] / PORTS;
      register["donor" + name] = donorBias[i] / (PORTS * PORTS);
      register["retention" + name] =
        (select[i] * PORTS - donorBias[i]) / (PORTS * PORTS);
      if (writable && n - PORTS / 2 !== select[i] + drift[i])
        throw Error("Port change mismatch");
    }
    const a = bed.account();
    return {
      ...a,
      contactMutations: a.mutations,
      ...register,
      guided,
      writes,
      matches,
      mutations,
      heldTicks,
      repairPaid,
      repairs,
      cuts,
      variants: freq.filter(Boolean).length,
      labels: new Set(tags.subarray(1)).size,
      timingCost: heldTicks + repairPaid * 32 + cuts * 8,
    };
  }
  return {
    bed,
    rules,
    codes,
    until,
    retry,
    partner,
    repaired,
    parentCodes,
    parentBirths,
    childCodes,
    counters,
    rung: (_temp: number, now: number, u: number) =>
      now > 0 && cutNow[u] === now ? 1024 : hazard[now],
  };
}
