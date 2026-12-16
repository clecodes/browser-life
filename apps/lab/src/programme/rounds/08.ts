import { mobile, type Frame } from "./06.ts";
import { schedule } from "./07.ts";
import { key } from "../../wake/water.ts";
import type { Spec } from "../measure.ts";
type Parent = { ids: number[]; released: number; births: number[] };
type Pending = {
  a: number[];
  b: number[];
  born: number;
  seen: number[];
  births: number[];
};
export function words(length: number, end: number) {
  const genes = new Map<number, Parent>(),
    queue: Pending[] = [];
  const stats: Record<string, number> = {},
    unique = new Set<number>(),
    claimed = new Set<number>();
  for (const k of ["trials", "exact", "serial", "disjoint"])
    for (const p of ["early_", ""]) stats[p + k + length] = 0;
  let longest = 0,
    latest = "";
  const code = (ids: number[], types: Uint8Array) =>
    ids.map((x) => (types[x] ? "B" : "A")).join("");
  function inspect(f: Frame) {
    const { t, east, west, birth, pair, via, sourceBorn, recent, types } = f;
    const add = (k: string) =>
      stats[(t > end / 2 ? "" : "early_") + k + length]++;
    if (t === end / 2 + 1) claimed.clear();
    const starts = new Set<number>();
    for (const i of recent) {
      let u = i;
      for (let j = 1; j < length && u; j++) {
        starts.add(u);
        u = west[u];
      }
    }
    for (const x of starts) {
      const b = [x];
      while (b.length < length && east[b.at(-1)!]) b.push(east[b.at(-1)!]);
      if (b.length !== length || !pair[x]) continue;
      const a = b.map((y) => pair[y]);
      if (!a.every(Boolean)) continue;
      const links = b.slice(0, -1),
        births = links.map((y) => birth[y]),
        first = Math.min(...births);
      if (
        !links.every(
          (y, i) =>
            east[a[i]] === a[i + 1] &&
            birth[a[i]] < first &&
            via[y] === a[i] &&
            sourceBorn[y] === birth[a[i]],
        )
      )
        continue;
      add("trials");
      if (
        !a.some((y) => types[y] !== types[a[0]]) ||
        a.some((y, i) => types[y] === types[b[i]])
      )
        continue;
      const p = genes.get(a[0]);
      const prior =
        p &&
        p.births.every((v, i) => birth[a[i]] === v) &&
        p.ids.slice(-length).every((v, i) => v === a[i])
          ? p
          : undefined;
      if (prior && prior.released >= first) continue;
      const seen = prior?.ids ?? a;
      if (b.some((y) => seen.includes(y))) continue;
      queue.push({ a, b, born: t, seen, births });
    }
    let n = 0;
    const released: Pending[] = [];
    for (const q of queue) {
      if (
        !q.births.every(
          (v, i) => birth[q.b[i]] === v && east[q.b[i]] === q.b[i + 1],
        )
      )
        continue;
      if (!f.apart(q.b[0], q.a)) {
        queue[n++] = q;
        continue;
      }
      released.push(q);
    }
    queue.length = n;
    for (const { a, b, births, seen } of released.sort(
      (u, v) => u.b[0] - v.b[0],
    )) {
      add("exact");
      const ids = seen.concat(b),
        depth = seen.length / length;
      genes.set(b[0], { ids, released: t, births });
      longest = Math.max(longest, depth);
      if (depth >= longest)
        latest =
          code(a, types) +
          " → " +
          code(b, types) +
          " at " +
          t +
          " · depth " +
          depth;
      if (depth < 2) continue;
      add("serial");
      if (t > end / 2) for (const u of b) unique.add(u);
      if (b.some((u) => claimed.has(u))) continue;
      add("disjoint");
      for (const u of b) claimed.add(u);
    }
  }
  return {
    inspect,
    label: () => latest,
    metrics: () => ({
      ...stats,
      ["unique" + length]: unique.size,
      ["depth" + length]: longest,
    }),
  };
}
export const spec: Spec = {
  name: "Braid",
  question: "How many letters from one strand can cross two handoffs together?",
  arms: ["interior", "flat", "universal", "permuted"],
  contrasts: [
    ["interior", "flat"],
    ["interior", "universal"],
    ["interior", "permuted"],
  ],
  first: 28001,
  n: 24,
  create(seed, arm) {
    const end = 9600,
      r = schedule(seed, "periodic", end),
      four = words(4, end),
      six = words(6, end),
      rates = new Uint8Array(385);
    const sim = mobile(seed, {
      end,
      rung: (_, t) => r[t],
      inspect(f) {
        four.inspect(f);
        six.inspect(f);
      },
      loss(t, east, west) {
        rates.fill(arm === "universal" ? 1 : 2);
        if (arm === "flat" || arm === "universal") return rates;
        const all: number[] = [];
        let count = 0;
        for (let u = 1; u < east.length; u++)
          if (east[u]) {
            if (arm === "permuted") all.push(u);
            if (west[u] && east[east[u]]) {
              count++;
              if (arm === "interior") rates[u] = 1;
            }
          }
        if (arm === "permuted") {
          for (let i = 0; i < count; i++) {
            const j = i + (key(seed, t, 830000 + i) % (all.length - i));
            rates[all[j]] = 1;
            all[j] = all[i];
          }
        }
        return rates;
      },
    });
    return {
      ...sim,
      caption: () =>
        "Longest verified releases · " +
        (six.label() || four.label() || "waiting for a run of four"),
      extras: () => ({ ...sim.extras!(), ...four.metrics(), ...six.metrics() }),
    };
  },
};
