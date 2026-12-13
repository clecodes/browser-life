// Round 2 panel. One job per line of `--list`.
//   deno run --no-lock docs/emergence/rounds/02/run.ts --list
//   deno run --no-lock docs/emergence/rounds/02/run.ts panel lime-3 201
// Normally run through docs/emergence/tools/panel.mjs. A job prints one
// "panel" line and, where the tank can be tested, one "fork" line per fork.
import {
  ARMS,
  FOODS,
  lime,
  quota,
  type Arm,
  type Body,
  type Genome,
  type Lime,
} from "../../../../apps/lab/src/emergence/r02/model.ts";
import { DAY, H, key } from "../../../../apps/lab/src/tidepool/water.ts";
import { guildsOf } from "../../tools/niche.ts";
import { rng } from "../../tools/stats.ts";

export { ARMS };
export const SEEDS = Array.from({ length: 12 }, (_, i) => 201 + i);
export const DAYS = 200;
export const WINDOW = 28; // tank days of bites that are scored
export const READ = [150, 175, 200]; // days on which both types must be present
export const TESTED: Arm[] = ["lime-1", "lime-3", "lime-9"];
export const ENOUGH = 40; // bodies of each type a tank needs to be forked
export const KEEP = 8; // survivors of the type made rare
export const FORK_DAYS = 60;
export const SALTS = [1, 2, 3];
const LEAST = 200; // bites a group must have taken to be scored
const NULLS = 200;

// A type is what the recipe calls for: no bone, or some.
export const heavy = (g: Genome) => quota(g) > 0;
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
const fix = (x: number, d = 3) => +x.toFixed(d);

// Information between a group of eaters and the food eaten, as an effective
// number of feeding groups, minus the same number after the food labels are
// shuffled between units. One unit of matter is one row.
function diet(units: number[][], bites: number[], seed: number) {
  // units[group][food]; bites[group] counts the bites those units came in.
  const sums = units.map((r) => r.reduce((a, b) => a + b, 0));
  const share = units.map((r, i) => r.map((v) => (sums[i] ? fix(v / sums[i], 3) : 0)));
  if (bites.some((n) => n < LEAST)) return { scored: false, units: sums, bites, share, observed: 1, null: 1, excess: 0, distinct: false };
  const row: number[] = [],
    label: number[] = [];
  units.forEach((r, g) => r.forEach((n, f) => {
    for (let j = 0; j < n; j++) {
      row.push(g);
      label.push(f);
    }
  }));
  const rows = Int32Array.from(row),
    labels = Int32Array.from(label);
  const observed = guildsOf(rows, labels, units.length, FOODS.length);
  const random = rng(seed * 7919 + 31);
  let sum = 0;
  for (let k = 0; k < NULLS; k++) {
    for (let i = labels.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const v = labels[i];
      labels[i] = labels[j];
      labels[j] = v;
    }
    sum += guildsOf(rows, labels, units.length, FOODS.length);
  }
  // Each group has a food that is a fifth of its diet and at most a
  // twentieth of the other's.
  const own = (a: number[], b: number[]) => a.some((v, i) => v >= 0.2 && b[i] <= 0.05);
  const [a, b] = units.map((r, i) => r.map((v) => v / sums[i]));
  return {
    scored: true,
    units: sums,
    bites,
    share,
    observed: fix(observed, 4),
    null: fix(sum / NULLS, 4),
    excess: fix(observed - sum / NULLS, 4),
    distinct: own(a, b) && own(b, a),
  };
}

function census(tank: Lime, day: number) {
  const b = tank.bodies;
  const light = b.filter((m) => !heavy(m)),
    dense = b.filter(heavy);
  const frames = new Array(17).fill(0);
  for (const m of b) frames[m.frame]++;
  const bone = b.reduce((s, m) => s + m.bone, 0);
  const short = dense.filter((m) => 2 * m.bone < quota(m));
  return {
    day,
    bodies: b.length,
    light: light.length,
    heavy: dense.length,
    adult: fix(mean(b.map((m) => m.adult)), 2),
    frame: fix(mean(b.map((m) => m.frame)), 2),
    frames,
    heightLight: fix(mean(light.map((m) => m.y / H))),
    heightHeavy: fix(mean(dense.map((m) => m.y / H))),
    inBone: fix(bone / tank.lime()),
    waiting: b.filter((m) => m.oil >= m.adult).length,
    short: short.length,
    heightShort: fix(mean(short.map((m) => m.y / H))),
    heightWhole: fix(mean(dense.filter((m) => 2 * m.bone >= quota(m)).map((m) => m.y / H))),
    plants: tank.sites.reduce((s, p) => s + p.mass, 0),
  };
}

// One fork of a tank at day 200, with mutation off. `focal` is the type made
// rare. In a rare fork all but KEEP of it are removed and KEEP of the other
// type are marked. In the sham the same number of bodies is removed at
// random, and both types are marked whole.
function fork(tank: Lime, seed: number, focal: "light" | "heavy", kind: "rare" | "sham", salt: number, days: number) {
  const depth = new Map<number, number>();
  let deepest = 0;
  const f = tank.fork(salt, {
    mutate: false,
    probe: {
      birth(parent: Body, child: Body) {
        if (child.tag !== 1) return;
        const d = (depth.get(parent.id) ?? 0) + 1;
        depth.set(child.id, d);
        if (d > deepest) deepest = d;
      },
    },
  });
  // The experimenter's own stream, apart from the water's.
  const stream = key(seed ^ 0xc011, focal === "light" ? 1 : 2, salt);
  const order = (list: Body[], n: number) =>
    [...list].sort((a, b) => key(stream, n, a.id) - key(stream, n, b.id) || a.id - b.id);
  const isFocal = (m: Body) => heavy(m) === (focal === "heavy");
  const mine = f.bodies.filter(isFocal),
    others = f.bodies.filter((m) => !isFocal(m));
  const removed = mine.length - KEEP;
  let freed;
  if (kind === "rare") {
    const ranked = order(mine, 1);
    freed = f.cull(new Set(ranked.slice(KEEP).map((m) => m.id)), key(stream, 4, 0));
    f.mark(new Set(ranked.slice(0, KEEP).map((m) => m.id)), 1);
    f.mark(new Set(order(others, 2).slice(0, KEEP).map((m) => m.id)), 2);
  } else {
    freed = f.cull(new Set(order(f.bodies, 3).slice(0, removed).map((m) => m.id)), key(stream, 4, 0));
    f.mark(new Set(f.bodies.filter(isFocal).map((m) => m.id)), 1);
    f.mark(new Set(f.bodies.filter((m) => !isFocal(m)).map((m) => m.id)), 2);
  }
  f.check();
  const count = () => {
    let a = 0,
      b = 0;
    for (const m of f.bodies) {
      if (m.tag === 1) a++;
      else if (m.tag === 2) b++;
    }
    return [a, b, f.bodies.length];
  };
  const track = [count()];
  for (let day = 1; day <= days; day++) {
    for (let i = 0; i < DAY; i++) f.step();
    if (day % 10 === 0 || day === days) track.push(count());
  }
  f.check();
  const first = track[0],
    last = track[track.length - 1];
  const growth = (i: number) => fix((last[i] + 0.5) / (first[i] + 0.5), 4);
  return {
    job: "fork",
    arm: tank.arm,
    seed,
    focal,
    kind,
    salt,
    removed,
    freed,
    track,
    focalGrowth: growth(0),
    otherGrowth: growth(1),
    generations: deepest,
    hash: f.hash(),
  };
}

function panel(arm: Arm, seed: number, days = DAYS, forkDays = FORK_DAYS) {
  // Units eaten in the scored window, by type and by state within the heavy
  // type. Grit is not food.
  const byType = [0, 1].map(() => [0, 0, 0, 0]),
    byState = [0, 1].map(() => [0, 0, 0, 0]);
  const bitesByType = [0, 0],
    bitesByState = [0, 0];
  const first: Record<string, number> = { grit: -1, leaf: -1, flesh: -1 };
  let recording = false,
    eaten = 0;
  const tank = lime(seed, {
    arm,
    probe: {
      bite(b, kind, _at, amount) {
        if (first[kind] === -1) first[kind] = tank.t;
        if (kind === "grit" || !recording) return;
        const f = FOODS.indexOf(kind);
        byType[+heavy(b)][f] += amount;
        bitesByType[+heavy(b)]++;
        if (heavy(b)) {
          byState[+(2 * b.bone >= quota(b))][f] += amount;
          bitesByState[+(2 * b.bone >= quota(b))]++;
        }
      },
      death(_b, cause) {
        if (recording && cause === "eaten") eaten++;
      },
    },
  });
  const series = [];
  const read: Record<number, boolean> = {};
  let extinct = -1;
  for (let day = 1; day <= days && extinct < 0; day++) {
    recording = day > days - WINDOW;
    for (let i = 0; i < DAY; i++) {
      tank.step();
      if (!tank.bodies.length) {
        extinct = tank.t;
        break;
      }
    }
    tank.check();
    if (extinct >= 0) break;
    if (day % 7 === 0 || READ.includes(day) || day === days) {
      const c = census(tank, day);
      series.push(c);
      if (READ.includes(day)) read[day] = c.light >= 0.1 * c.bodies && c.heavy >= 0.1 * c.bodies;
    }
  }
  const last = series[series.length - 1];
  const alive = extinct < 0;
  const testable = alive && TESTED.includes(arm) && last.light >= ENOUGH && last.heavy >= ENOUGH;
  console.log(
    JSON.stringify({
      job: "panel",
      arm,
      seed,
      days,
      extinct,
      // A population that died out scores nothing, whatever it did on the way.
      persistent: alive && READ.every((d) => read[d]),
      read,
      testable,
      last: alive ? last : null,
      series,
      diet: alive ? diet(byType, bitesByType, seed) : null,
      state: alive ? diet(byState, bitesByState, seed + 1) : null,
      eaten,
      first,
      births: tank.births,
      deaths: tank.deaths,
      generation: fix(mean(tank.bodies.map((m) => m.gen)), 1),
      hash: tank.hash(),
    }),
  );
  if (!testable) return;
  for (const focal of ["light", "heavy"] as const)
    for (const kind of ["rare", "sham"] as const)
      for (const salt of SALTS) console.log(JSON.stringify(fork(tank, seed, focal, kind, salt, forkDays)));
}

if (import.meta.main) {
  const [job, a, b, c, d] = Deno.args;
  if (job === "--list") {
    for (const arm of ARMS) for (const seed of SEEDS) console.log("panel " + arm + " " + seed);
  } else if (job === "panel") panel(a as Arm, +b, c ? +c : DAYS, d ? +d : FORK_DAYS);
  else throw Error("Unknown job");
}
