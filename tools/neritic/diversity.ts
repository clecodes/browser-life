import type { Body } from "../../apps/lab/src/neritic/model.ts";
import { instruction } from "../../apps/lab/src/neritic/model.ts";
import { DAY } from "../../apps/lab/src/tidepool/water.ts";
export function diversity(days: number) {
  const seen = new Set<string>(),
    lines = new Map<number, { pattern: string; n: number }>();
  const q = Array.from({ length: 4 }, () => ({
    cuts: 0,
    fresh: 0,
    carried: 0,
    streak: 0,
    parents: new Set<number>(),
    mixed: new Set<number>(),
    groups: {} as Record<string, number[]>,
    examples: [] as (string | number)[][],
    last: [] as (string | number)[],
  }));
  const index = (t: number) => Math.floor((4 * (t - 1)) / (days * DAY));
  let plates = 0,
    soft = 0,
    mixedTime = 0,
    chains = 0;
  function sample(m: Body, t: number) {
    if (t <= days * DAY * 0.75 || !m.lobes.length) return;
    const k = m.lobes.reduce((n, _, j) => n + +(instruction(m, j) > 2), 0);
    soft += k;
    plates += m.lobes.length;
    chains++;
    mixedTime += +(k > 0 && k < m.lobes.length);
  }
  function cut(
    m: Body,
    n: number,
    i: number,
    t: number,
    c: Body,
    lit: boolean,
  ) {
    if (!m.parent) return;
    const indexQ = index(t),
      r = q[indexQ];
    const seq = Array.from({ length: n }, (_, j) => instruction(m, j));
    const pattern = seq.map((x) => x + 2).join("");
    const full = seq.filter((x) => x > 2).length;
    const f = seq.slice(i).filter((x) => x > 2).length;
    const mix = f > 0 && f < n - i;
    const fresh = !seen.has(pattern);
    const prior = lines.get(m.id);
    const streak = (prior?.pattern === pattern ? prior.n : 0) + 1;
    lines.set(c.id, { pattern, n: streak });
    r.streak = Math.max(r.streak, streak);
    if (streak === 3) r.carried++;
    if (!r.parents.has(m.id)) {
      const k = [n, full].join(",");
      const row = (r.groups[k] ??= [0, 0, 0]);
      row[0]++;
      row[1] += +fresh;
      row[2] += +mix;
    }
    seen.add(pattern);
    r.fresh += +fresh;
    r.cuts++;
    r.parents.add(m.id);
    if (mix) {
      r.mixed.add(m.id);
      if (lit) {
        r.last = [t, m.id, c.id, n, i, pattern, m.gen, streak];
        if (r.examples.length < 6 && n >= 4) r.examples.push(r.last);
      }
    }
  }
  return {
    sample,
    cut,
    results: () => ({
      plates,
      soft,
      mixedTime,
      chains,
      quarters: q.map((r) => ({
        ...r,
        parents: r.parents.size,
        mixed: r.mixed.size,
      })),
    }),
  };
}
