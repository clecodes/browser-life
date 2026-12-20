import {
  cell,
  clip,
  cos,
  H,
  L,
  sin,
  W,
  key,
  type Water,
} from "../tidepool/water.ts";
import type { Body } from "./model.ts";
export type Cut = [age: number, length: number, index: number];
export type CutLog = Map<number, Cut[]>;
export const strength = 13000;
// An integral of a linear tension gradient, allocated by rounded prefix sums.
export function spanLoads(n: number, total: number, shift: number) {
  const out = [0],
    sum = (n * n * n - n) / 6;
  let weight = 0,
    assigned = 0;
  for (let j = 1; j < n; j++) {
    weight += j * (n - j);
    const top = Math.round((total * weight) / sum);
    out[1 + ((j - 1 + shift) % (n - 1))] = top - assigned;
    assigned = top;
  }
  return out;
}
export function fracture(
  m: Body,
  field: Water,
  turns: number[],
  forced?: number,
  hardener?: (m: Body, i: number, load: number) => boolean,
  exposure?: (n: number, i: number, hit: boolean) => void,
  minimum = 0,
  profile = -1,
) {
  const fatigue = m.fatigue!;
  const n = turns.length;
  fatigue.length = n;
  if (m.resin) m.resin.length = n;
  if (n < 2) return;
  let x = m.x,
    y = m.y,
    z = m.z,
    fx = 0,
    fy = 0,
    fz = 0;
  const links = [];
  for (let j = 0; j < n; j++) {
    const a = turns[m.fabric ? Math.max(0, j - 1) : j];
    if (m.fabric && !j) {
      links.push({ x, y, z, u: 0, v: 0, w: 0 });
      continue;
    }
    const u = -Math.round((cos(a) * cos(m.heading)) / 1024),
      v = sin(a),
      w = -Math.round((cos(a) * sin(m.heading)) / 1024);
    x = clip(x + Math.round((96 * u) / 1024), 150, W - 150);
    y = clip(y + Math.round((96 * v) / 1024), 95, H - 140);
    z = clip(z + Math.round((96 * w) / 1024), 80, L - 80);
    links.push({ x, y, z, u, v, w });
  }
  let cut = -1;
  const raw: number[] = [];
  for (let i = n - 1; i >= (m.fabric ? 1 : 0); i--) {
    const p = links[i],
      a = cell(p);
    fx += field.u[a] - m.vx;
    fy += field.v[a] - m.vy;
    fz += field.w[a] - m.vz;
    const load = Math.max(
      0,
      Math.round((fx * p.u + fy * p.v + fz * p.w) / 1024),
    );
    raw[i] = load;
  }
  const applied =
    profile < 0
      ? raw
      : spanLoads(
          n,
          raw.reduce((a, b) => a + b, 0),
          profile,
        );
  for (let i = n - 1; i >= (m.fabric ? 1 : 0); i--) {
    const load = applied[i];
    const stress = hardener?.(m, i, load) ? Math.floor(load / 4) : load;
    fatigue[i] = Math.min(
      strength,
      Math.max(0, (fatigue[i] ?? 0) + stress - 10),
    );
    if (i <= n - 2) exposure?.(n, i, fatigue[i] >= strength);
    if (i >= minimum && i <= n - 2 && fatigue[i] >= strength) cut = i;
  }
  if (forced !== undefined) cut = forced;
  if (cut >= 0)
    return {
      cut,
      n,
      at: links[m.fabric ? cut : n - 1],
      hinge: cut ? links[cut - 1] : { x: m.x, y: m.y, z: m.z },
    };
}
export function assignments(
  pop: Body[],
  t: number,
  seed: number,
  requests: Cut[],
  stats: { ageMatches: number },
) {
  const cuts = new Map<Body, number>();
  for (const [age, n, cut] of requests) {
    const pool = pop.filter(
      (m) => !cuts.has(m) && m.lobes.length === n && m.mass >= 8 + n * 4,
    );
    const near = pool.filter(
      (m) => Math.floor((t - m.born) / 480) === Math.floor(age / 480),
    );
    if (!pool.length) continue;
    if (near.length) stats.ageMatches++;
    const group = near.length ? near : pool;
    cuts.set(group[key(seed, t, 742 + cuts.size) % group.length], cut);
  }
  return cuts;
}
