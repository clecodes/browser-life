import { neighbors } from "./neighbors.ts";
import {
  tank,
  type Body,
  type Mode,
} from "../../apps/lab/src/neritic/model.ts";
import { pattern } from "./retention.ts";
import { DAY, H } from "../../apps/lab/src/tidepool/water.ts";
import { createHash } from "node:crypto";
const [round, seed, days] = process.argv.slice(2, 5).map(Number);
const hash = (a: unknown) =>
  createHash("sha256").update(JSON.stringify(a)).digest("hex");
function run(arm: Mode) {
  const weather: {
    day: number;
    desc: number;
    families: number;
    light: number;
    editsOff: boolean;
  }[] = [];
  let beforePulse = "",
    beforeWash = "";
  const pairs = neighbors();
  const band = (y: number) => y >= H / 2 && y < 0.85 * H;
  const tags = Array.from({ length: 4 }, () => ({ mass: 0, all: 0, gen3: 0 }));
  const response = Array.from({ length: 4 }, () => ({
    mass: 0,
    mg: 0,
    pos: 0,
    neg: 0,
    bed: 0,
  }));
  const kin: Record<number, { stock: number; issued: number; intake: number }> =
    {};
  const family = (m: Body) =>
    (kin[m.family] ??= { stock: 0, issued: 0, intake: 0 });
  let nearby = 0;
  const stages = Array.from({ length: 4 }, () => ({
    tissue: 0,
    reserve: 0,
    pop: 0,
    desc: 0,
    releases: 0,
  }));
  const crossing = new Map<number, { side: number; legs: number }>();
  const trips = {
    n: 0,
    twice: 0,
    legs: 0,
    pitch: 0,
    rose: 0,
    back: 0,
    film: [] as number[][],
  };
  const zone = {
    food: 0,
    roof: 0,
    age: 0,
    drift: 0,
    abs: 0,
    grain: 0,
    pop: 0,
    stock: 0,
    bloom: 0,
    caught: 0,
    releases: 0,
    shots: [] as number[][],
  };
  const census = [],
    events: number[][] = [];
  const span = days * DAY,
    late = (span * 3) / 4;
  let bed = 0,
    obs = 0,
    samples = 0,
    low = 0,
    mid = 0,
    mass = 0,
    meals = 0,
    aloft = 0,
    high = 0,
    lateBirths = 0,
    upperBirths = 0,
    fork = "",
    filmTick = 0;
  type R = {
    id: number;
    t: number;
    k: string;
    flags: string;
    f: number;
    parent: number;
    next?: number;
    n?: number;
    h: number;
    e: number;
    mass: number;
  };
  const records = new Map<number, R>(),
    fixed: R[] = [];
  function item(m: Body, t: number): R {
    return {
      ...(round >= 37 ? { g: m.gain, response: m.keel } : {}),
      id: m.id,
      t,
      k: pattern(m),
      flags: m.fabric!.map((x) => +(x > 2)).join(""),
      f: m.family,
      parent: m.parent,
      h: m.y,
      e: m.energy,
      mass: m.mass,
    };
  }
  const g = tank(round, seed, arm, {
    exposure(t, n) {
      if (t > late) nearby += n;
    },
    strip(m, c, t, p) {
      const r = item(c, t);
      if (round >= 32) {
        Object.assign(r, {
          retained: pattern(m),
          n0: p.length + m.lobes.length,
        });
      }
      records.set(c.id, r);
      const n = m.lobes.length + p.length;
      for (const a of [records.get(m.id), fixed.find((x) => x.id === m.id)])
        if (a && !a.next) {
          a.next = c.id;
          a.n = n;
        }
      if (
        round >= 35 &&
        Math.abs(m.pitch ?? 0) > 18 &&
        m.born + 20 < t &&
        g.sky().sun > 350 &&
        t > 3 * DAY &&
        trips.film.length < 6
      )
        trips.film.push([t, m.id, c.id, m.pitch!, m.y]);
      if (
        round >= 34 &&
        t > 4 * DAY &&
        band(c.y) &&
        t > m.born + 16 &&
        g.sky().sun > 350 &&
        zone.shots.length < 12
      )
        zone.shots.push([t, m.id, c.id, c.y]);
      if (t > late && band(c.y)) zone.releases++;
      if (round >= 36) stages[Math.floor(((t - 1) * 4) / span)].releases++;
      if (t > late) {
        if (round >= 36) family(m).issued++;
        lateBirths++;
        upperBirths += +(c.y >= H / 2);
      }
      high = Math.max(high, c.gen);
      if (t > DAY && t > m.born + 18 && g.sky().sun > 390 && t + 30 <= span) {
        filmTick = t;
        if (events.length < 12) events.push([t, m.id, c.id, n, m.y]);
      }
    },
    meal(m, t) {
      if (t > late) {
        if (round >= 36) family(m).intake++;
        if (m.lastFood?.source === "bloom") {
          zone.bloom++;
          zone.caught += +band(m.y);
        }
        meals++;
        aloft += +(m.y >= H / 2);
      }
    },
  });
  const marked = g.movers.filter((m) => m.tag !== undefined).map((m) => m.id);
  const digest = () =>
    hash([
      g.movers,
      g.snow,
      g.sites,
      g.soil?.stock,
      g.lace.map((a) => a.map((p) => [p.id, p.t, p.source.id])),
      g.field,
      g.sediment,
      g.fixed,
      g.spent,
      g.t,
      ...(g.wakes ? [g.wakes.pending, g.wakes.last] : []),
    ]);
  const initial = g.matter(),
    charge = g.energy();
  for (let t = 1; t <= span; t++) {
    g.step();
    g.check();
    if (round === 40) {
      if (t === 18 * DAY) beforePulse = digest();
      if (t === 12 * DAY) beforeWash = digest();
      if (t % DAY === 0)
        weather.push({
          day: t / DAY,
          desc: g.movers.reduce((v, m) => v + (m.parent ? m.mass : 0), 0),
          families: new Set(g.movers.map((m) => m.family)).size,
          light: g.stats.solar,
          editsOff: arm === "redraw" && t > 12 * DAY,
        });
    }
    if (t === 4 * DAY) {
      fork = digest();
      for (const m of g.movers)
        if (new Set(pattern(m)).size > 1) fixed.push(item(m, t));
    }
    if (round >= 35 && t > late)
      for (const m of g.movers) {
        trips.n++;
        trips.pitch += Math.abs(m.pitch ?? 0);
        const side = m.y < H * 0.33 ? -1 : m.y > H * 0.6 ? 1 : 0;
        if (side) {
          const a = crossing.get(m.id);
          if (!a) crossing.set(m.id, { side, legs: 0 });
          else if (a.side !== side) {
            a.side = side;
            a.legs++;
            trips.legs++;
            if (side > 0) trips.rose++;
            else trips.back++;
            if (a.legs === 4) trips.twice++;
          }
        }
      }
    if (t % 40) continue;
    if (round === 39 && t > late) pairs.sample(g.movers);
    if (round >= 34 && t > late) {
      for (const p of g.snow)
        if (p.source === "bloom") {
          zone.grain++;
          zone.food += +band(p.y);
          zone.roof += +(p.y >= 0.85 * H);
          zone.age += t - p.born;
          zone.drift += p.drift ?? 0;
          zone.abs += Math.abs(p.drift ?? 0);
        }
      for (const m of g.movers)
        if (band(m.y)) {
          zone.pop++;
          zone.stock += m.mass;
        }
    }
    for (const m of g.movers) {
      if (round >= 36) {
        if (round === 38) {
          const a = tags[Math.floor(((t - 1) * 4) / span)];
          a.all += m.mass;
          if (m.tag !== undefined) {
            a.mass += m.mass;
            if (m.tag >= 3) a.gen3 += m.mass;
          }
        }
        const phase = stages[Math.floor(((t - 1) * 4) / span)];
        if (round >= 37) {
          const a = response[Math.floor(((t - 1) * 4) / span)];
          a.mass += m.mass;
          a.mg += m.mass * m.gain;
          if (m.gain > 0) a.pos += m.mass;
          if (m.gain < 0) a.neg += m.mass;
          if (m.y < H / 4) a.bed += m.mass;
        }
        if (t > late && m.parent) family(m).stock += m.mass;
        phase.pop++;
        phase.reserve += m.energy;
        if (m.parent) {
          phase.desc += m.mass;
          phase.tissue += 4 * m.lobes.length;
        }
      }
      obs++;
      bed += +(m.y < H / 4);
      if (t > late) {
        samples++;
        low += +(m.y < H / 4);
        mid += +(m.y >= H / 4 && m.y < 0.85 * H);
        mass += m.parent ? m.mass : 0;
      }
    }
    if (t % DAY === 0) {
      census.push([
        t / DAY,
        g.movers.length,
        new Set(g.movers.map((m) => m.family)).size,
        g.births,
        g.deaths,
        high,
        new Set(g.movers.map((m) => m.lobes.join(""))).size,
        obs ? bed / obs : null,
      ]);
      obs = bed = 0;
    }
  }
  const repeats = (src: R[]) => {
    const ids: number[][] = [];
    let single = 0,
      grown = 0,
      full = 0,
      fresh = 0;
    for (const a of src) {
      const b = records.get(a.next!),
        c = records.get(b?.next!);
      if (!b || b.t - a.t > 4 * DAY || a.n! <= a.k.length) continue;
      grown++;
      if (a.k !== b.k) continue;
      single++;
      if (!c || c.k !== a.k || c.t - b.t > 4 * DAY || b.n! <= b.k.length)
        continue;
      fresh += +(a.n! >= 2 * a.k.length && b.n! >= 2 * b.k.length);
      ids.push([a.t, a.id, b.t, b.id, c.t, c.id]);
      full += +(a.flags === b.flags && b.flags === c.flags);
    }
    return {
      ...(round >= 32 ? { fresh } : {}),
      entries: src.length,
      grown,
      single,
      full,
      ids,
    };
  };
  const all = [...records.values()],
    eligible = all.filter((r) => r.t > 4 * DAY && r.t <= span - 8 * DAY);
  const mixed = eligible.filter((r) => new Set(r.k).size > 1);
  return {
    ...(round === 40 ? { weather, beforePulse, beforeWash } : {}),
    ...(round === 39 ? { align: pairs.out, impulses: g.wakes?.delivered } : {}),
    ...(round === 38
      ? {
          marked,
          tags,
          last: g.movers
            .filter((m) => m.tag !== undefined)
            .map((m) => [m.id, m.tag, m.mass]),
        }
      : {}),
    ...(round >= 37
      ? {
          response,
          survivors: g.movers.map((m) => [
            m.id,
            m.family,
            m.mass,
            m.gain,
            m.power,
            m.weave,
            m.a,
            m.b,
            pattern(m),
          ]),
        }
      : {}),
    ...(round >= 36 ? { stages, nearby, kin, rotation: g.stats.rotation } : {}),
    ...(round >= 35 ? { trips } : {}),
    ...(round >= 34 ? { zone } : {}),
    round,
    seed,
    days,
    arm,
    initial,
    charge,
    final: g.matter(),
    fixed: g.fixed,
    spent: g.spent,
    remaining: g.energy(),
    tick: g.t,
    births: g.births,
    deaths: g.deaths,
    count: g.movers.length,
    lateBirths,
    upperBirths,
    meals,
    aloft,
    stock: mass / (span / 160),
    samples,
    low,
    mid,
    high,
    solar: g.stats.solar,
    work: g.stats.work,
    fork,
    digest: digest(),
    events,
    filmTick: filmTick || span - 30,
    cohort: repeats(fixed),
    mixed: repeats(mixed),
    all: repeats(eligible),
    census,
    records: all,
    day4: fixed,
  };
}
console.log(
  JSON.stringify(
    (process.argv[5]
      ? [process.argv[5]]
      : ["live", "off", "clone", "redraw"]
    ).map((k) => run(k as Mode)),
  ),
);
