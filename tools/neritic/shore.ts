// node tools/neritic/shore.ts ROUND SEED DAYS [single arm]
import {
  tank,
  angles,
  dist,
  terminal,
  type Hooks,
  type Body,
} from "../../apps/lab/src/neritic/model.ts";
import type { CutLog } from "../../apps/lab/src/neritic/strain.ts";
import { patch } from "../../apps/lab/src/neritic/bed.ts";
import { H, DAY } from "../../apps/lab/src/tidepool/water.ts";
import { diversity } from "./diversity.ts";
import { voyages } from "./voyages.ts";
import { createHash } from "node:crypto";
const [round, seed, days] = process.argv.slice(2, 5).map(Number);
const cap = new Int32Array(days * DAY + 1);
const ratio = (a: number, b: number) => (b ? +(a / b).toFixed(5) : null);
const arms = ["live", "off", "clone", "redraw"];
if (round === 11) arms.push("still", "neutral", "cap");
if (round === 12) arms.push("dark", "floor");
if (round === 13) arms.push("fixed", "straight");
if (round === 14) arms.push("linear", "mirror", "free");
if (round === 15) arms.push("weld", "full", "replay");
const cuts: CutLog = new Map();
if (round === 16) arms.push("sham", "age", "random");
if (round === 17) arms.push("pad", "cleave");
if (round === 18) arms.push("neutral", "scrambled", "positive", "negative");
if (round === 19) arms.push("sham", "shamSwap");
if (round === 20) arms.push("freeVolume", "permute");
function run(arm: string) {
  const census = [],
    origin = new WeakMap<Body, number[]>();
  const late = (days * DAY * 3) / 4;
  let high = 0,
    lateBirths = 0,
    home = 0,
    upper = 0,
    drift = 0,
    samples = 0,
    low = 0,
    daily = 0,
    near = 0,
    young = 0;
  const meals = [0, 0, 0, 0],
    born = [0, 0, 0, 0],
    foods: Record<string, number> = {};
  const heights = (y: number) => Math.floor((4 * y) / H);
  const events: unknown[] = [];
  const transmitted = new Set<number>(),
    shapes: unknown[] = [];
  let faithful = 0,
    fertile = 0,
    varied = 0,
    built = 0,
    straight = 0,
    rebuilt = 0;
  let headMiss = 0,
    bendOnly = 0;
  const reached: number[][] = [];
  let midBirths = 0;
  let inside = 0,
    multi = 0,
    fertileInside = 0;
  const internal = new Set<number>(),
    ruptures: number[][] = [],
    risk: Record<string, number[]> = {};
  const stratum = (m: Body, n: number, i: number, t: number) =>
    (risk[[n, +(t - m.born >= 960), i].join()] ??= [0, 0]);
  const extensions = new Set<number>(),
    passed = new Set<number>(),
    relays = new Set<number>(),
    regrew = new Set<number>(),
    long = new Set<number>(),
    repeatCuts: number[][] = [];
  const div = diversity(days);
  const trips = voyages();
  const tracks: number[][][] = [],
    byMeal = [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    byBirth = byMeal.map((a) => a.slice()),
    byParent = Array(36).fill(0);
  const sideOf = (m: Body) => +!g.transplant!.slots[m.family - 1].intact;
  let sumB = 0;
  const hooks: Hooks = {
    randomizeSites: arm === "permute",
    freeExpansion: arm === "freeVolume",
    shamSwap: round === 19 && arm.startsWith("sham"),
    floatGain: arm === "positive" ? 4 : arm === "negative" ? -4 : undefined,
    shuffleLift: arm === "scrambled",
    sample:
      round >= 18
        ? (m, t) => {
            trips.track(m, t);
            if (t > late) trips.late(m, t);
          }
        : undefined,
    moved: round >= 18 ? trips.moved : undefined,
    pad: arm === "pad",
    noResin: arm === "cleave",
    ageOnly: arm === "age",
    shamResin: round === 16 && arm === "sham",
    randomBond: arm === "random",
    risk:
      round < 16
        ? undefined
        : (m, n, i, t) => {
            if (n >= 3) stratum(m, n, i, t)[0]++;
          },
    cut(m, n, i, t, c) {
      if (round === 20 && c) div.cut(m, n, i, t, c, g.sky().sun > 340);
      if (round >= 17 && c && n > m.word!.length) {
        passed.add(c.id);
        if (m.parent) {
          regrew.add(m.id);
          if (passed.has(m.id)) {
            relays.add(m.id);
            if (g.sky().sun > 350 && repeatCuts.length < 6)
              repeatCuts.push([t, m.parent, m.id, c.id, m.word!.length, n, i]);
          }
        }
      }
      if (n >= 3) {
        multi++;
        stratum(m, n, i, t)[1]++;
      }
      if (i > 0) {
        inside++;
        if (c) internal.add(c.id);
        if (c && t > 4 * DAY && g.sky().sun > 380 && ruptures.length < 5)
          ruptures.push([t, m.id, c.id, n, i]);
      }
    },
    weld: arm === "weld",
    fullTemplate: arm === "full",
    recordCuts: arm === "live" && round === 15 ? cuts : undefined,
    replayCuts: arm === "replay" ? cuts : undefined,
    reach: arm === "linear" || arm === "free" ? 0 : arm === "mirror" ? -1 : 1,
    leaf(m, s, r, t) {
      if (!m.word) return;
      const beyond = dist(m, s) >= r * r,
        missed = dist(terminal(m, 0), s) >= r * r;
      if (t > late) {
        headMiss += +beyond;
        bendOnly += +missed;
      }
      if (
        beyond &&
        missed &&
        t > DAY * 8 &&
        g.sky().sun > 450 &&
        reached.length < 3
      )
        reached.push([t, m.id, s.id, m.lobes.length]);
    },
    fixedLength: arm === "fixed",
    straightDrag: arm === "straight" || arm === "free",
    dark: arm === "dark",
    floor: arm === "floor",
    stillBed: arm === "still",
    neutral: arm === "neutral",
    cap: arm === "cap" ? cap : undefined,
    birth(p, m) {
      if (round >= 18) trips.birth(p, m.born);
      if (p.parent && p.children === 1) {
        fertile++;
        if (internal.has(p.id)) fertileInside++;
        if (transmitted.has(p.id) && p.word) {
          faithful++;
          if (p.lobes.length === p.word.length) {
            rebuilt++;
            if (m.born > 8 * DAY && g.sky().sun > 400 && shapes.length < 5)
              shapes.push([m.born, p.id, m.id, p.word, m.word]);
          }
        }
      }
      if (
        p.word &&
        String(p.word) !== "0,0,0" &&
        String(p.word) === String(m.word)
      )
        transmitted.add(m.id);
      high = Math.max(high, m.gen);
      origin.set(m, [m.x, m.y, m.z]);
      if (m.born > (days * DAY) / 2 && m.born <= late) midBirths++;
      if (m.born > late) {
        lateBirths++;
        if (round === 19) {
          byBirth[sideOf(m)][heights(m.y)]++;
          byParent[m.family - 1]++;
        }
        born[heights(m.y)]++;
      }
      if (m.born > DAY * 8 && g.sky().sun > 520 && events.length < 4)
        events.push([m.born, p.id, m.id, m.gen, p.y]);
    },
    meal(m, t) {
      if (round >= 18) trips.meal(m, t);
      if (t <= late) return;
      meals[heights(m.y)]++;
      if (round === 19) byMeal[sideOf(m)][heights(m.y)]++;
      const k = m.lastFood!.source;
      foods[k] = (foods[k] ?? 0) + 1;
    },
  };
  const mode =
    arm === "cap" || arm === "cleave" || arm === "shamSwap"
      ? "off"
      : arm === "off" || arm === "clone" || arm === "redraw"
        ? arm
        : "live";
  const g = tank(round, seed, mode, hooks);
  const initial = g.matter();
  const roots = new Set(g.sites.map(patch));
  for (let t = 1; t <= days * DAY; t++) {
    const prev = g.stats.roots;
    g.step();
    g.check();
    if (round >= 17)
      for (const m of g.movers)
        if (m.parent) {
          if (m.lobes.length > m.word!.length) extensions.add(m.id);
          if (m.lobes.length >= 4) long.add(m.id);
        }
    if (arm === "live") cap[t] = g.stats.roots - prev;
    if (t % 40) continue;
    for (const m of g.movers) {
      if (round === 20) div.sample(m, t);
      daily++;
      near += +(m.y < H / 4);
      if (t <= late) continue;
      samples++;
      sumB += m.b;
      low += +(m.y < H / 4);
      const a = origin.get(m);
      if (a) {
        young++;
        home += +(
          (a[0] - m.x) ** 2 + (a[1] - m.y) ** 2 + (a[2] - m.z) ** 2 <
          512 ** 2
        );
      }
    }
    if (t > late)
      for (const p of g.snow)
        if (p.source !== "waste") {
          drift++;
          upper += +(p.y > H / 2);
        }
    if (t % DAY === 0) {
      if (round >= 13 && t > late) {
        const byLength = Array.from({ length: 7 }, () => new Set<string>());
        for (const m of g.movers)
          if (m.word && m.lobes.length) {
            built++;
            const seq = angles(m);
            straight += +seq.every((x) => x === 0);
            byLength[seq.length].add(seq.join());
          }
        if (byLength.some((s) => s.size >= 3)) varied++;
      }
      if (g.transplant)
        tracks.push(
          [0, 1].map((i) => {
            const cohort = g.movers.filter((m) => sideOf(m) === i);
            const sum = (f: (m: Body) => number) =>
              cohort.reduce((x, m) => x + f(m), 0);
            return [
              cohort.length,
              sum((m) => m.mass),
              sum((m) => +!!m.parent),
              sum((m) => m.energy),
              sum((m) => m.lift!),
              sum((m) => +(m.y < H / 4)),
            ];
          }),
        );
      census.push([
        t / DAY,
        g.movers.length,
        new Set(g.movers.map((m) => m.family)).size,
        g.births,
        g.deaths,
        high,
        new Set(g.movers.map((m) => m.lobes.join(""))).size,
        ratio(near, daily),
      ]);
      daily = near = 0;
    }
  }
  const end = tracks.at(-1);
  const digest = createHash("sha256")
    .update(
      JSON.stringify([
        g.movers,
        g.snow,
        g.sites,
        g.soil?.stock,
        g.lace.map((a) => a.map((p) => [p.id, p.t, p.source.id])),
        g.sediment,
        g.field,
        g.fixed,
        g.spent,
      ]),
    )
    .digest("hex");
  return {
    round,
    seed,
    days,
    arm,
    initial,
    final: g.matter(),
    fixed: g.fixed,
    spent: g.spent,
    remaining: g.energy(),
    births: g.births,
    deaths: g.deaths,
    high,
    count: g.movers.length,
    lateBirths,
    meals,
    born,
    foods,
    bed: ratio(low, samples),
    home: ratio(home, young),
    upper: ratio(upper, drift),
    samples,
    roots: g.stats.roots,
    blocked: g.stats.blockedRoots,
    flux: g.soil?.moved,
    patches: roots.size,
    recovered: [...roots].filter((i) => (g.soil?.recovered[i] ?? 0) >= 2)
      .length,
    cycles: g.soil
      ? [...roots].map((i) => [
          i,
          g.soil!.recovered[i],
          g.soil!.recovered[i] + +(g.soil!.stock[i] === 0),
        ])
      : undefined,
    ...(round >= 12
      ? {
          launches: g.stats.launches,
          activated: g.stats.activated,
          settled: g.stats.loftSettled,
          loftEaten: g.stats.loftEaten,
          highEaten: g.stats.highEaten,
          firstHigh: g.stats.firstHigh,
          assim: g.stats.assimilated,
          upperBirths: born[2] + born[3],
          upperRate: ratio(born[2] + born[3], lateBirths),
        }
      : {}),
    ...(round >= 13
      ? {
          varied,
          faithful,
          rebuilt,
          straight: ratio(straight, built),
          fertile,
          perMillion: ratio(fertile * 1e6, g.fixed),
          net: g.births - g.deaths,
          shapes,
        }
      : {}),
    ...(round >= 14
      ? {
          headMiss,
          bendOnly,
          reached,
          leaf: foods.leaf ?? 0,
          perDay: ratio(lateBirths * 24, samples),
          plants: g.sites.reduce((a, b) => a + b.mass, 0),
        }
      : {}),
    ...(round >= 15
      ? {
          midBirths,
          breaks: g.stats.breaks,
          failed: g.stats.failed,
          below: g.stats.below,
          ageMatches: g.stats.ageMatches,
          snaps: g.stats.snaps,
        }
      : {}),
    ...(round >= 16
      ? {
          inside,
          multi,
          internalRate: ratio(inside, multi),
          fertileInside,
          risk,
          ruptures,
          spentResin: g.stats.spentResin,
          simultaneous: g.stats.simultaneous,
        }
      : {}),
    ...(round >= 17
      ? {
          builders: extensions.size,
          longChain: long.size,
          relay: relays.size,
          regrown: regrew.size,
          received: passed.size,
          relayRate: ratio(relays.size, passed.size),
          construction: g.stats.construction,
          repeatCuts,
        }
      : {}),
    ...(round >= 18
      ? {
          ...trips.results(),
          response: ratio(sumB, samples),
          upperMeals: meals[2] + meals[3],
        }
      : {}),
    ...(g.transplant && end
      ? {
          source: g.transplant.source,
          tracks,
          share: ratio(end[0][1], end[0][1] + end[1][1]),
          living: end[0][1] - end[1][1],
          descendants: end[0][2] - end[1][2],
          byMeal,
          byBirth,
          pairs: g.transplant.slots.map((s, j) => {
            const f = g.movers.filter((m) => m.family === j + 1);
            return [
              j + 1,
              s.donor,
              s.amount,
              +s.intact,
              f.reduce((a, b) => a + b.mass, 0),
              f.filter((m) => m.parent).length,
              byParent[j],
            ];
          }),
        }
      : {}),
    ...(round === 20
      ? { ...div.results(), expansion: g.stats.expansion, tick: g.t }
      : {}),
    events,
    census,
    digest,
  };
}
if (process.argv[5] === "cap" || process.argv[5] === "replay") run("live");
console.log(
  JSON.stringify((process.argv[5] ? [process.argv[5]] : arms).map(run)),
);
