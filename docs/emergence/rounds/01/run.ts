// Round 1 panel. One job per line of `--list`.
//   deno run --no-lock docs/emergence/rounds/01/run.ts --list
//   deno run --no-lock docs/emergence/rounds/01/run.ts panel evolve 101
//   deno run --no-lock docs/emergence/rounds/01/run.ts invade 101
// Normally run through docs/emergence/tools/panel.mjs.
import {
  ballast,
  FOODS,
  FOUNDER,
  type Arm,
  type Body,
  type Genome,
} from "../../../../apps/lab/src/emergence/r01/model.ts";
import { DAY, H } from "../../../../apps/lab/src/tidepool/water.ts";
import { BANDS, guildsOf, partition, record, type Use } from "../../tools/niche.ts";

export const ARMS: Arm[] = ["evolve", "clone", "standing", "shuffle", "weightless", "ungated", "free", "stirred"];
export const SEEDS = Array.from({ length: 16 }, (_, i) => 101 + i);
export const TICKS = 200_000;
export const SEASON = 7 * DAY;
export const WINDOW = 4 * SEASON; // the last 28 tank days
const LEAST = 20; // units an eater needs in the window to be counted
const NULLS = 200;

// Genotype clusters are fixed bins of the two body genes, set before the run.
const adultBin = (a: number) => (a < 16 ? 0 : a < 24 ? 1 : a < 32 ? 2 : a < 48 ? 3 : a < 64 ? 4 : a < 96 ? 5 : 6);
export const cluster = (g: Genome) => (g.frame >> 1) * 8 + adultBin(g.adult);

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Meal = { t: number; eater: number; group: number; food: number; band: number; amount: number };
// Only eaters that took at least LEAST units in the window are counted.
function eligible(meals: Meal[]) {
  const totals = new Map<number, number>();
  for (const m of meals) totals.set(m.eater, (totals.get(m.eater) ?? 0) + m.amount);
  return meals.filter((m) => totals.get(m.eater)! >= LEAST);
}
const NONE = { observed: 1, null: 1, excess: 0, eaters: 0 };
// Information between eater (or group of eaters) and resource state, minus
// the same number after labels are shuffled. The unit is one unit of matter:
// a bite of five units is five rows. Shuffling unit labels keeps both how much
// each eater ate and how much of each food was eaten in all. Units of one bite
// are not independent, so the shuffled value is a slight underestimate.
function guilds(kept: Meal[], by: "eater" | "group", states: "both" | "food", seed: number) {
  if (!kept.length) return NONE;
  const n = states === "both" ? FOODS.length * BANDS : FOODS.length;
  const index = new Map<number, number>();
  const eaters = new Set<number>();
  const row: number[] = [],
    label: number[] = [];
  for (const m of kept) {
    eaters.add(m.eater);
    const id = by === "eater" ? m.eater : m.group;
    let r = index.get(id);
    if (r === undefined) index.set(id, (r = index.size));
    for (let j = 0; j < m.amount; j++) {
      row.push(r);
      label.push(states === "both" ? m.food * BANDS + m.band : m.food);
    }
  }
  const rows = Int32Array.from(row),
    labels = Int32Array.from(label);
  const observed = guildsOf(rows, labels, index.size, n);
  const random = rng(seed * 7919 + (by === "eater" ? 1 : 2) + (states === "both" ? 10 : 20));
  let sum = 0;
  for (let k = 0; k < NULLS; k++) {
    for (let i = labels.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const v = labels[i];
      labels[i] = labels[j];
      labels[j] = v;
    }
    sum += guildsOf(rows, labels, index.size, n);
  }
  return { observed: +observed.toFixed(4), null: +(sum / NULLS).toFixed(4), excess: +(observed - sum / NULLS).toFixed(4), eaters: eaters.size };
}

// How many clusters each have a food of their own. Two clusters count as
// distinct when each gets at least 20% of its diet from a food that is at most
// 5% of the other's. A ladder, where one cluster's diet contains another's,
// scores 1. `differ` is the looser count: 20 points more of some food each way.
function distinct(kept: Meal[]) {
  const rows = new Map<number, number[]>();
  let all = 0;
  for (const m of kept) {
    let r = rows.get(m.group);
    if (!r) rows.set(m.group, (r = [0, 0, 0, 0]));
    r[m.food] += m.amount;
    all += m.amount;
  }
  const big = [...rows.entries()]
    .filter(([, r]) => r.reduce((a, b) => a + b) >= 0.05 * all)
    .map(([k, r]) => {
      const sum = r.reduce((a, b) => a + b);
      return { k, share: r.map((v) => v / sum), units: sum };
    });
  const own = (a: number[], b: number[]) => a.some((v, i) => v >= 0.2 && b[i] <= 0.05);
  const more = (a: number[], b: number[]) => a.some((v, i) => v - b[i] >= 0.2);
  const largest = (apart: (a: number[], b: number[]) => boolean) => {
    let best = big.length ? 1 : 0;
    for (let mask = 1; mask < 1 << big.length; mask++) {
      const set = big.filter((_, i) => mask & (1 << i));
      if (set.length <= best) continue;
      if (set.every((a, i) => set.every((b, j) => i >= j || (apart(a.share, b.share) && apart(b.share, a.share))))) best = set.length;
    }
    return best;
  };
  return {
    clusters: big.length,
    distinct: largest(own),
    differ: largest(more),
    diets: big
      .sort((a, b) => b.units - a.units)
      .slice(0, 4)
      .map((c) => ({ k: c.k, units: c.units, share: c.share.map((v) => +v.toFixed(2)) })),
  };
}

const variance = (v: number[]) => {
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  return v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length;
};
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
const modal = (list: Body[]): Genome => {
  const count = new Map<string, [number, Genome]>();
  for (const b of list) {
    const k = b.frame + "," + b.adult + "," + b.pace;
    const e = count.get(k) ?? [0, { frame: b.frame, adult: b.adult, pace: b.pace, mark: b.mark }];
    e[0]++;
    count.set(k, e);
  }
  return [...count.values()].sort((a, b) => b[0] - a[0])[0][1];
};
function shares(bodies: Body[]) {
  const c = new Map<number, number>();
  for (const b of bodies) c.set(cluster(b), (c.get(cluster(b)) ?? 0) + 1);
  return new Map([...c].map(([k, v]) => [k, v / bodies.length]));
}

function panel(arm: Arm, seed: number, ticks = TICKS) {
  let meals: Meal[] = [];
  const first: Record<string, number> = { leaf: -1, flesh: -1 };
  const line: Record<string, Set<number>> = { leaf: new Set(), flesh: new Set() };
  const drift = { mark: -1, frame: -1 };
  let recording = false;
  const g = ballast(seed, {
    arm,
    probe: {
      bite(b, kind, at, amount) {
        if (kind === "leaf" || kind === "flesh") {
          if (first[kind] < 0) {
            first[kind] = g.t;
            line[kind].add(b.id);
          }
        }
        if (recording)
          meals.push({
            t: g.t,
            eater: b.id,
            group: cluster(b),
            food: FOODS.indexOf(kind),
            band: Math.min(BANDS - 1, Math.floor((at.y / H) * BANDS)),
            amount,
          });
      },
      birth(parent, child) {
        for (const k of ["leaf", "flesh"]) if (line[k].has(parent.id)) line[k].add(child.id);
        if (drift.mark < 0 && Math.abs(child.mark - FOUNDER.mark) >= 3) drift.mark = g.t;
        if (drift.frame < 0 && child.frame - FOUNDER.frame >= 3) drift.frame = g.t;
      },
    },
  });
  const census: Map<number, number>[] = [];
  const series: number[][] = [];
  const kept: Record<string, number> = { leaf: -1, flesh: -1 };
  let extinct = -1,
    people = 0,
    samples = 0,
    plants = 0;
  for (let t = 1; t <= ticks; t++) {
    recording = t > ticks - WINDOW;
    g.step();
    if (t % 1000 === 0) g.check();
    const b = g.bodies;
    if (!b.length) {
      extinct = t;
      break;
    }
    for (const k of ["leaf", "flesh"])
      if (first[k] >= 0 && kept[k] < 0 && t === first[k] + SEASON)
        kept[k] = b.filter((m) => line[k].has(m.id)).length;
    if (t % (10 * DAY) === 0)
      series.push([
        t / DAY,
        b.length,
        +mean(b.map((m) => m.frame)).toFixed(2),
        +mean(b.map((m) => m.adult)).toFixed(1),
        +mean(b.map((m) => m.y / H)).toFixed(3),
        g.sites.reduce((s, p) => s + p.mass, 0),
      ]);
    if (t > ticks - WINDOW && t % DAY === 0) {
      people += b.length;
      plants += g.sites.reduce((s, p) => s + p.mass, 0);
      samples++;
    }
    if (ticks - t < 4 * SEASON && (ticks - t) % SEASON === 0) census.push(shares(b));
  }
  const b = g.bodies;
  // A population that died out scores nothing, whatever it did on the way.
  const kept4 = extinct < 0 ? eligible(meals) : [];
  for (const k of ["leaf", "flesh"]) if (extinct >= 0 && first[k] >= 0 && kept[k] < 0) kept[k] = 0;
  // Clusters holding a tenth of the bodies at four censuses a season apart,
  // the last of them at the final tick.
  let coexist = 0,
    top = 0;
  if (census.length === 4 && extinct < 0) {
    for (const k of census[0].keys()) if (census.every((c) => (c.get(k) ?? 0) >= 0.1)) coexist++;
    top = Math.max(...census[3].values());
  }
  const genes = (name: keyof Genome, step: number) => {
    const v = b.map((m) => m[name]);
    return v.length ? { mean: +mean(v).toFixed(2), scaled: +(variance(v) / step ** 2).toFixed(3) } : { mean: 0, scaled: 0 };
  };
  const out: Record<string, unknown> = {
    job: "panel",
    arm,
    seed,
    ticks,
    extinct,
    n: b.length,
    people: samples ? +(people / samples).toFixed(1) : 0,
    plants: samples ? +(plants / samples).toFixed(0) : 0,
    births: g.births,
    generation: +mean(b.map((m) => m.gen)).toFixed(1),
    height: +mean(b.map((m) => m.y / H)).toFixed(3),
    mass: +mean(b.map((m) => m.oil + m.bone)).toFixed(1),
    frame: genes("frame", 1),
    adult: genes("adult", 2),
    pace: genes("pace", 1),
    mark: genes("mark", 1),
    coexist,
    top: +top.toFixed(3),
    meals: FOODS.map((_, i) => meals.filter((m) => m.food === i).reduce((s, m) => s + m.amount, 0)),
    guilds: guilds(kept4, "eater", "both", seed),
    diet: guilds(kept4, "eater", "food", seed),
    heritable: guilds(kept4, "group", "food", seed),
    ...distinct(kept4),
    firstLeaf: first.leaf,
    firstFlesh: first.flesh,
    leafLineKept: kept.leaf,
    fleshLineKept: kept.flesh,
    markDrift3: drift.mark,
    frameRise3: drift.frame,
    series,
    hash: g.hash(),
  };
  // Scramble: move every body to a random place. Does each cluster's feeding
  // depth come back? Compared over the two days before and days 2 to 3 after.
  if (arm === "evolve" && extinct < 0) {
    const info = (list: Meal[]) => {
      const use: Use = new Map();
      for (const m of list) record(use, m.group, m.band, BANDS, m.amount);
      return +Math.log(partition(use, 1).guilds).toFixed(4);
    };
    const before = info(meals.filter((m) => m.t > ticks - 2 * DAY));
    g.scramble();
    for (let t = 0; t < DAY; t++) g.step();
    meals = [];
    for (let t = 0; t < 2 * DAY; t++) g.step();
    g.check();
    out.scramble = { before, after: info(meals), meals: meals.length };
  }
  return out;
}

// Mutual invasion. The two commonest clusters at the end of `evolve` are each
// introduced at 5% into an established clone population of the other.
function invade(seed: number) {
  const g = ballast(seed, { arm: "evolve" });
  for (let t = 0; t < TICKS; t++) g.step();
  const ranked = [...shares(g.bodies)].sort((a, b) => b[1] - a[1]);
  if (ranked.length < 2) return { job: "invade", seed, tested: false };
  const type = ranked.slice(0, 2).map(([k]) => modal(g.bodies.filter((m) => cluster(m) === k)));
  const result = [0, 1].map((i) => {
    const resident = type[i],
      invader = type[1 - i];
    const w = ballast(seed + 1000 + i, { arm: "clone", founders: [{ genome: resident, count: 160 }] });
    for (let t = 0; t < 30 * DAY; t++) w.step();
    const residents = w.bodies.length;
    // An invasion of an empty or collapsing tank says nothing about coexistence.
    if (residents < 20) return { resident: resident.frame + "/" + resident.adult + "/" + resident.pace, residents, valid: false, grew: false };
    const same = (m: Body) => m.frame === invader.frame && m.adult === invader.adult && m.pace === invader.pace;
    const placed = w.stock(invader, Math.max(4, Math.ceil(residents / 20)));
    const track: number[] = [];
    for (let t = 1; t <= 20 * DAY; t++) {
      w.step();
      if (t % (5 * DAY) === 0) track.push(w.bodies.filter(same).length);
    }
    w.check();
    return {
      resident: resident.frame + "/" + resident.adult + "/" + resident.pace,
      invader: invader.frame + "/" + invader.adult + "/" + invader.pace,
      residents,
      placed,
      invaders: track,
      total: w.bodies.length,
      valid: true,
      grew: track[track.length - 1] > placed,
    };
  });
  return { job: "invade", seed, tested: true, shares: ranked.slice(0, 2).map(([, v]) => +v.toFixed(3)), result };
}

if (import.meta.main) {
  const [job, a, b, c] = Deno.args;
  if (job === "--list") {
    for (const arm of ARMS) for (const seed of SEEDS) console.log("panel " + arm + " " + seed);
    for (const seed of SEEDS.slice(0, 4)) console.log("invade " + seed);
  } else if (job === "panel") console.log(JSON.stringify(panel(a as Arm, +b, c ? +c : TICKS)));
  else if (job === "invade") console.log(JSON.stringify(invade(+a)));
  else throw Error("Unknown job");
}
