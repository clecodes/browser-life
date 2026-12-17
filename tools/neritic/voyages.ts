import type { Body } from "../../apps/lab/src/neritic/model.ts";
import { H, DAY } from "../../apps/lab/src/tidepool/water.ts";
// The first complete transit per individual, observed before feeding.
export function voyages() {
  const records = new WeakMap<
    Body,
    { low: number; high: number; meal: number; back: number; split: number }
  >();
  let ticks = 0,
    returns = 0,
    fed = 0,
    after = 0;
  const passages: number[][] = [];
  const cycles = new Map<number, { v: number; log: number[][]; n: number }>();
  let twice = 0;
  const examples: number[][][] = [];
  return {
    late(m: Body, t: number) {
      const r = cycles.get(m.id) ?? { v: 0, log: [] as number[][], n: 0 };
      cycles.set(m.id, r);
      const k = r.log.length;
      if (
        (k === 0 && m.y < H / 3) ||
        (k === 1 && m.y > (2 * H) / 3) ||
        (k >= 2 && m.y < H / 3)
      ) {
        r.log.push([m.id, t, m.y, m.energy, m.lift ?? m.b, Math.round(r.v)]);
        if (k >= 2) {
          if (k === 3) {
            r.n++;
            if (r.n === 2) twice++;
            if (examples.length < 5) examples.push(r.log);
          }
          r.log = [];
        }
      }
    },
    moved(m: Body, dy: number) {
      const c = cycles.get(m.id);
      if (c) c.v += dy;
    },
    track(m: Body, t: number) {
      ticks++;
      const r = records.get(m);
      if (!r) {
        if (m.y < H / 3)
          records.set(m, { low: t, high: 0, meal: 0, back: 0, split: 0 });
        return;
      }
      if (!r.high && m.y > (2 * H) / 3) r.high = t;
      if (r.high && !r.back && m.y < H / 3) {
        returns++;
        r.back = t;
        if (r.meal) {
          fed++;
          if (passages.length < 16)
            passages.push([m.id, r.low, r.high, r.meal, t, m.gen]);
        }
      }
    },
    meal(m: Body, t: number) {
      const c = cycles.get(m.id);
      if (c?.log.length === 2 && m.y > (2 * H) / 3)
        c.log.push([m.id, t, m.y, m.energy, m.lift ?? m.b, Math.round(c.v)]);
      const r = records.get(m);
      if (r?.high && !r.back && m.y > (2 * H) / 3 && !r.meal) r.meal = t;
    },
    birth(m: Body, t: number) {
      const r = records.get(m);
      if (r?.back && r.meal && !r.split) {
        r.split = t;
        after++;
      }
    },
    results() {
      return {
        ticks,
        returns,
        fed,
        after,
        returnRate: ticks ? +((fed * DAY) / ticks).toFixed(6) : null,
        passages,
        twice,
        examples,
      };
    },
  };
}
