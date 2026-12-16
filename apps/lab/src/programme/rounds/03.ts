import { edges, current, heat, key, sun } from "../../wake/water.ts";
import {
  stir,
  water,
  join,
  unbind,
  vacant,
  type Change,
  type Water,
} from "../../wake/physics.ts";
import { observe, type World } from "../../wake/watch.ts";
import { audit } from "../../wake/audit.ts";
import { clusters, type Spec, type Sim } from "../measure.ts";

// Rank of any edge-induced subgraph, including disconnected survivors.
export function rank(list: number[]) {
  const roots = new Map<number, number>();
  function root(a: number): number {
    while (roots.has(a)) a = roots.get(a)!;
    return a;
  }
  let n = 0;
  for (const e of list) {
    const a = root(edges[e].a),
      b = root(edges[e].b);
    if (a === b) n++;
    else roots.set(a, b);
  }
  return n;
}
export function growth(w: World, end: number) {
  const prior = new Map<number, ReturnType<typeof clusters>[number]>();
  const stats: Record<string, number> = {};
  return {
    stats,
    sample() {
      const t = w.sea.t;
      if (t % 192) return;
      const add = (name: string, x: number) => {
        const k = (t <= end / 2 ? "early_" : "") + name;
        stats[k] = (stats[k] ?? 0) + x / (end / 384);
      };
      const gs = clusters(w);
      let growing = 0,
        shared = 0,
        kept = 0,
        maximum = 0;
      for (const g of gs) {
        maximum = Math.max(maximum, g.edges.length);
        const old = g.edges.filter((e) => w.bonds.get(e)!.born <= t - 192);
        kept += old.length;
        if (g.cycles < 2 || !rank(old)) continue;
        const parents = new Set(
          old.map((e) => prior.get(e)!).filter((p) => p.cycles),
        );
        if (parents.size > 1) shared++;
        if (parents.size === 1 && g.cycles > [...parents][0].cycles) growing++;
      }
      prior.clear();
      for (const g of gs) for (const e of g.edges) prior.set(e, g);
      add("extensions", growing);
      add("mergers", shared);
      add("held", kept);
      add("dominance", maximum / (w.bonds.size || 1));
    },
  };
}
export type KilnRule = {
  deposits?: (s: Water, hard: Uint8Array) => void;
  reservoir?: () => number;
  extra?: (s: Water) => number[];
  before?: (s: Water, hard: Uint8Array) => void;
  choose?: (s: Water, ready: number[], hard: Uint8Array) => void;
  weather?: (s: Water, e: number, rate: number, hard: Uint8Array) => number;
  contact?: (s: Water, e: number, hard: Uint8Array, draw: number) => boolean;
  update?: (s: Water, log: Change, hard: Uint8Array) => void;
  label?: () => string;
  metrics?: () => Record<string, number>;
};
export function backed(s: Water, e: number) {
  const { a, b } = edges[e];
  return s.degree[a] > 1 && s.degree[b] > 1;
}
export function kiln(seed: number, rule: KilnRule = {}, end = 7680): Sim {
  const s = water(seed),
    w = observe(s),
    hard = new Uint8Array(edges.length),
    track = growth(w, end);
  let input = 0,
    lost = 0,
    cured = 0;
  function step() {
    const log: Change = {
      broken: [],
      joined: [],
      flashes: [],
      emitted: [],
      lit: new Set(),
    };
    const t = ++s.t,
      lamp = 1 + Math.min(3, sun(t) >> 8),
      temp = heat(t);
    rule.before?.(s, hard);
    stir(s, current(t));
    const ready: number[] = [];
    for (const e of s.bonded)
      if (s.voltage[e] < 192) {
        const v = Math.min(lamp, 192 - s.voltage[e]);
        input += v;
        if ((s.voltage[e] += v) === 192) ready.push(e);
      }
    if (rule.choose) rule.choose(s, ready, hard);
    else for (const e of ready) hard[e] = +backed(s, e);
    for (const e of ready) cured += hard[e];
    rule.deposits?.(s, hard);
    for (const e of s.bonded) {
      const rate = hard[e] ? 22 + (temp >> 6) : 480 + (temp >> 2);
      if (
        (key(seed, t, e + 90000) & 65535) <
        (rule.weather?.(s, e, rate, hard) ?? rate)
      )
        log.broken.push(e);
    }
    for (const e of log.broken) {
      lost += s.voltage[e];
      hard[e] = 0;
      unbind(s, e);
      w.bonds.delete(e);
    }
    const extras = rule.extra?.(s);
    for (let i = 0; i < 8 + (extras?.length ?? 0); i++) {
      const r = key(seed, t, i + 70000),
        e = i < 8 ? r % edges.length : extras![i - 8],
        { a, b } = edges[e];
      if (s.voltage[e] || !vacant(s, a, e) || !vacant(s, b, e)) continue;
      if (
        i < 8 &&
        !(
          rule.contact?.(s, e, hard, r) ??
          (s.degree[a] || s.degree[b] || !(r >>> 29))
        )
      )
        continue;
      if (join(s, e)) {
        input++;
        log.joined.push(e);
        w.bonds.set(e, { born: t, parent: 0, u: s.grain[a], v: s.grain[b] });
      }
    }
    rule.update?.(s, log, hard);
    track.sample();
    return log;
  }
  const energy = () => {
    let value = 0;
    for (const e of s.bonded) value += s.voltage[e];
    return value;
  };
  return {
    w,
    end,
    step,
    check() {
      audit(s);
      if (input !== lost + energy() || s.bonded.size !== w.bonds.size)
        throw Error("Unbalanced kiln");
    },
    extras: () => ({
      ...track.stats,
      input,
      lost: lost - (rule.reservoir?.() ?? 0),
      ...(rule.reservoir ? { reservoir: rule.reservoir() } : {}),
      stored: energy(),
      cured,
      ...rule.metrics?.(),
    }),
    caption: () =>
      rule.label?.() ??
      Array.from(s.bonded).reduce((sum, e) => sum + hard[e], 0) +
        " hard bonds now · " +
        energy().toLocaleString() +
        " stored energy units.",
  };
}
export const spec: Spec = {
  name: "Kiln",
  question: "Can slowly weathering interiors support new loops?",
  arms: ["supported", "soft", "universal", "shuffled"],
  contrasts: [
    ["supported", "soft"],
    ["supported", "universal"],
    ["supported", "shuffled"],
  ],
  first: 23001,
  n: 24,
  create(seed, arm) {
    return kiln(seed, {
      choose(s, ready, hard) {
        if (arm === "shuffled") {
          const quota = ready.filter((e) => backed(s, e)).length;
          const k = (e: number) => key(seed, s.t, e + 120000);
          ready.sort((a, b) => k(a) - k(b) || a - b);
          for (const e of ready.slice(0, quota)) hard[e] = 1;
        } else
          for (const e of ready)
            hard[e] = +(
              arm === "universal" ||
              (arm === "supported" && backed(s, e))
            );
      },
    });
  },
};
