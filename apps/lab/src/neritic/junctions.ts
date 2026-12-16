import type { Body } from "./model.ts";
import { key, clip } from "../tidepool/water.ts";

type Pair = {
  a: Body;
  b: Body;
  start: number;
  flow: number;
  out: number;
  back: number;
  counted: boolean;
};

function distance(a: Body, b: Body) {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2);
}

export function junctions(seed: number) {
  const links: Pair[] = [];
  const record = {
    joined: 0,
    long: 0,
    reciprocal: 0,
    through: 0,
    firstLink: 0,
    partners: [0, 0],
  };
  function prune() {
    let k = 0;
    for (const link of links) {
      const { a, b } = link;
      if (!a.mass || !b.mass || distance(a, b) > 610) {
        a.mate = 0;
        b.mate = 0;
      } else links[k++] = link;
    }
    links.length = k;
  }
  function step(
    t: number,
    all: Body[],
    near: Body[][],
    isSealed: (p: Pair) => boolean,
  ) {
    for (const a of all) {
      if (a.mate || !a.mass || !a.a) continue;
      for (const b of near[a.x >> 9]) {
        if (a === b || b.mate || !b.mass || !b.a || distance(a, b) > 360)
          continue;
        if ((key(seed, t, Math.imul(a.id, 65537) + b.id) & 4095) >= a.a * b.a)
          continue;
        a.mate = b.id;
        b.mate = a.id;
        links.push({
          a,
          b,
          start: t,
          flow: 0,
          out: 0,
          back: 0,
          counted: false,
        });
        record.joined++;
        break;
      }
    }
    for (const p of links) {
      const { a, b } = p;
      if (!a.mass || !b.mass) continue;
      const f = Math.max(0, 1 - 314 / Math.max(1, distance(a, b))) * 0.067;
      for (const [x, v] of axes) {
        const impulse = Math.round((b[x] - a[x]) * f);
        a[v] = clip(a[v] + impulse, -46, 46);
        b[v] = clip(b[v] - impulse, -46, 46);
      }
      const d = isSealed(p)
        ? 0
        : clip(Math.trunc((a.energy - b.energy) / 48), -4, 4);
      a.energy -= d;
      b.energy += d;
      p.flow = d;
      record.through += Math.abs(d);
      if (d > 0) p.out += d;
      else p.back -= d;
      if (t - p.start === 480) record.long++;
      if (t - p.start >= 480 && Math.min(p.out, p.back) >= 90 && !p.counted) {
        record.reciprocal++;
        p.counted = true;
      }
      if (!record.firstLink && t > 11520 && p.counted && d !== 0) {
        record.firstLink = t;
        record.partners = [a.id, b.id];
      }
    }
  }
  return { links, step, prune, record };
}
const axes = [
  ["x", "vx"],
  ["y", "vy"],
  ["z", "vz"],
] as const;
