import { kiln, rank } from "./03.ts";
import { edges, key, N, points, shift, link } from "../../wake/water.ts";
import type { Water } from "../../wake/physics.ts";
import type { Spec } from "../measure.ts";
const wash = 5760;
export const offset = (e: number) =>
  link(shift(edges[e].a, 0, 9), shift(edges[e].b, 0, 9));
function strata(ids: number[]) {
  const groups = new Map<number, number[]>();
  for (const e of ids) {
    const k = edges[e].axis + 4 * points[edges[e].a].h;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(e);
  }
  return [...groups.values()];
}
export function permutation(seed: number) {
  const dest = new Int32Array(edges.length);
  for (const ids of strata(edges.map((_, e) => e))) {
    const k = (e: number) => key(seed, 389, e + 510000);
    const rand = ids.slice().sort((a, b) => k(a) - k(b) || a - b);
    ids.forEach((e, i) => (dest[e] = rand[i]));
  }
  return dest;
}
export function mix(s: Water) {
  const loose: number[] = [];
  for (const head of s.free) for (let g = head; g; g = s.next[g]) loose.push(g);
  s.free.fill(0);
  const at = (g: number) => key(s.seed, s.t, g + 420000) % N;
  for (const g of loose) {
    const i = at(g);
    s.next[g] = s.free[i];
    s.free[i] = g;
  }
  for (const c of s.cooling) c.site = at(c.grain);
}
// Record membership before a complete material reset. Never used to assemble.
function occupants(s: Water) {
  const seen = new Map<number, Set<number>>();
  for (const e of s.bonded) {
    const i = edges[e].a;
    if (seen.has(i)) continue;
    const ids = new Set<number>(),
      queue = [i];
    seen.set(i, ids);
    for (const j of queue) {
      ids.add(s.grain[j]);
      for (const b of points[j].near)
        if (!seen.has(b) && s.voltage[link(j, b)]) {
          seen.set(b, ids);
          queue.push(b);
        }
    }
  }
  return seen;
}
export const spec: Spec = {
  name: "Vestige",
  moment: ["After washout", 6144],
  question:
    "When the whole mesh dissolves at 5,760, can the water remember its shape?",
  arms: ["original", "shifted", "permuted", "blank", "mixed", "mixedBlank"],
  contrasts: [
    ["original", "permuted"],
    ["original", "blank"],
    ["shifted", "blank"],
    ["mixed", "mixedBlank"],
  ],
  first: 25001,
  n: 32,
  create(seed, arm) {
    const active = !arm.toLowerCase().includes("blank");
    const data: Record<string, number> = {};
    let sources: number[] = [],
      dest: number[] = [],
      left = 0,
      spent = 0,
      delivered = 0,
      written = 0,
      t = 0;
    let families = new Map<number, Set<number>>();
    const sim = kiln(seed, {
      deposits(s, h) {
        if (s.t !== wash) return;
        families = occupants(s);
        sources = [...s.bonded].filter((e) => h[e]);
        data.possible = rank(sources);
        data.sources = sources.length;
        const perm = arm === "permuted" ? permutation(seed) : undefined;
        dest = sources.map((e) =>
          arm === "shifted" ? offset(e) : perm ? perm[e] : e,
        );
        left = active ? 192 : 0;
        written = left * sources.length;
      },
      weather(s, e, r) {
        return s.t === wash ? 65536 : r;
      },
      reservoir: () => left * sources.length,
      extra(s) {
        t = s.t;
        const dt = t - wash;
        if (dt === 0 && s.bonded.size) throw Error("Incomplete washout");
        if (dt === 0 && arm.startsWith("mixed")) mix(s);
        if (!left || dt <= 0 || dt % 8) return [];
        left--;
        spent += sources.length;
        if (left * sources.length + spent !== written)
          throw Error("Trace imbalance");
        const attempts = dest.filter(
          (_, i) => (key(seed, t, 530000 + sources[i]) & 31) === 0,
        );
        delivered += attempts.length;
        return attempts;
      },
      update(s) {
        const dt = s.t - wash;
        if (![384, 960, 1920].includes(dt)) return;
        data["global" + dt] = rank([...s.bonded]);
        const hits = sources.filter((e) => s.voltage[e]);
        data["rank" + dt] = rank(hits);
        data["hit" + dt] = hits.length;
        data["shift" + dt] = rank(
          sources.map(offset).filter((e) => s.voltage[e]),
        );
        data["reused" + dt] = hits.filter((e) => {
          const { a, b } = edges[e],
            g = families.get(a)!;
          return g.has(s.grain[a]) || g.has(s.grain[b]);
        }).length;
        data["fresh" + dt] = rank(
          hits.filter((e) => {
            const { a, b } = edges[e],
              ids = families.get(a)!;
            return !ids.has(s.grain[a]) && !ids.has(s.grain[b]);
          }),
        );
        if (dt === 960) {
          let mean = 0;
          const groups = strata(sources).map((ids) => ({
            ids,
            n: ids.filter((e) => s.voltage[e]).length,
          }));
          for (let i = 0; i < 64; i++) {
            const k = (e: number) => key(seed, i, e + 490000);
            mean +=
              rank(
                groups.flatMap((g) =>
                  g.ids
                    .slice()
                    .sort((a, b) => k(a) - k(b) || a - b)
                    .slice(0, g.n),
                ),
              ) / 64;
          }
          data.nullRank = mean;
          data.joint = arm === "mixed" ? data.rank960 - mean : 0;
        }
      },
      metrics() {
        if (written !== spent || left) throw Error("Unspent trace");
        return { ...data, written, spent, delivered };
      },
      label: () =>
        t < wash
          ? "At 5,760 every bond will dissolve."
          : left
            ? left +
              " units per trace. Gold marks vacant traces, white marks rebinding."
            : delivered + " extra contact trials · no trace energy left.",
    });
    return {
      ...sim,
      marks: () =>
        new Map(
          (left ? dest : []).map((e) => [
            e,
            sim.w.sea.voltage[e] ? "#ffffff" : "#ffc948",
          ]),
        ),
    };
  },
};
