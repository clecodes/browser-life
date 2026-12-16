import { kiln } from "./03.ts";
import { edges, key, N, other, points } from "../../wake/water.ts";
import type { Water } from "../../wake/physics.ts";
import type { Spec } from "../measure.ts";

export function route(s: Water, e: number, skip?: Set<number>) {
  const { a, b } = edges[e],
    via = new Int32Array(N).fill(-1),
    q = [a];
  via[a] = -2;
  for (const i of q)
    for (const j of points[i].edges) {
      if (!s.voltage[j] || j === e || skip?.has(j)) continue;
      const k = other(j, i);
      if (via[k] !== -1) continue;
      via[k] = j;
      if (k === b) {
        const result: number[] = [];
        let l = b;
        while (l !== a) {
          result.push(via[l]);
          l = other(via[l], l);
        }
        return result;
      }
      q.push(k);
    }
  return [];
}
const injury = 5760;
export function wounds(s: Water, h: Uint8Array) {
  const used = new Set<number>(),
    spares = new Set<number>();
  const lesions = [];
  for (const e of s.bonded) {
    if (used.has(e) || !h[e]) continue;
    const path = route(s, e, used);
    const distal = path.slice(1, -1).find((j) => h[j]);
    if (distal === undefined) continue;
    const { a, b } = edges[e];
    lesions.push({
      e,
      path,
      distal,
      u: s.grain[a],
      v: s.grain[b],
      current: false,
      original: true,
      rebound: false,
      closed: false,
      same: false,
      restored: false,
      seen: false,
      long: false,
      streak: 0,
      control: -1,
    });
    used.add(e);
    for (const j of path) used.add(j);
    if (lesions.length === 8) break;
  }
  for (const j of s.bonded) if (h[j] && !used.has(j)) spares.add(j);
  const state = (e: number) => s.degree[edges[e].a] + s.degree[edges[e].b];
  for (const x of lesions) {
    let best = Infinity;
    for (const j of spares) {
      const d =
        8 * Math.abs(state(j) - state(x.distal)) +
        Math.abs(points[edges[j].a].h - points[edges[x.distal].a].h);
      if (d < best) {
        x.control = j;
        best = d;
      }
    }
    spares.delete(x.control);
  }
  return lesions.filter((x) => x.control >= 0);
}
export const spec: Spec = {
  name: "Suture",
  moment: ["Injury", 5760],
  question:
    "Does a surviving path help close a gap after injury at tick 5,760?",
  arms: ["intact", "distal", "outside"],
  contrasts: [
    ["intact", "distal"],
    ["outside", "distal"],
  ],
  first: 24001,
  n: 32,
  create(seed, arm) {
    let lesions: ReturnType<typeof wounds> = [],
      cut = new Set<number>(),
      time = 0;
    const count = (f: (x: (typeof lesions)[number]) => boolean) =>
      lesions.filter(f).length;
    const sim = kiln(seed, {
      before(s, h) {
        if (s.t !== injury) return;
        lesions = wounds(s, h);
        cut = new Set(lesions.map((x) => x.e));
        for (const x of lesions)
          if (arm !== "intact") h[arm === "distal" ? x.distal : x.control] = 0;
      },
      weather(s, e, rate) {
        return s.t === injury && cut.has(e) ? 65536 : rate;
      },
      update(s, log) {
        time = s.t;
        if (time < injury) return;
        for (const x of lesions) {
          const { e } = x,
            { a, b } = edges[e];
          x.current = !!s.voltage[e] && route(s, e).length > 0;
          if (time > injury + 960) continue;
          for (let i = 0; i < 8; i++)
            if (key(seed, time, i + 70000) % edges.length === e) x.seen = true;
          if (log.broken.some((j) => x.path.includes(j))) x.original = false;
          x.closed ||= x.current;
          x.rebound ||= !!s.voltage[e];
          x.restored ||= x.current && x.original;
          x.same ||= !!s.voltage[e] && s.grain[a] === x.u && s.grain[b] === x.v;
          if (log.broken.includes(e)) x.streak = 0;
          x.streak = x.current ? x.streak + 1 : 0;
          x.long ||= x.streak >= 96;
        }
      },
      label: () =>
        time < injury
          ? "At tick 5,760 up to eight loops will be cut."
          : count((x) => x.current) +
            " of " +
            lesions.length +
            " marked gaps in cycles now. Gold marks open paths, white marks closures.",
      metrics: () => ({
        gaps: lesions.length,
        closed: count((x) => x.closed),
        rebound: count((x) => x.rebound),
        same: count((x) => x.same),
        restored: count((x) => x.restored),
        sampled: count((x) => x.seen),
        sustained: count((x) => x.long),
        final: count((x) => x.current),
      }),
    });
    return {
      ...sim,
      marks: () =>
        new Map(lesions.map((x) => [x.e, x.current ? "#ffffff" : "#ffd34c"])),
    };
  },
};
