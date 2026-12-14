// Round 4 panel. One job per line of `--list`.
//   deno run --no-lock --allow-read docs/emergence/rounds/04/run.ts --list
//   deno run --no-lock --allow-read docs/emergence/rounds/04/run.ts trio 401
//   deno run --no-lock --allow-read docs/emergence/rounds/04/run.ts solo gape 401
// Normally run through docs/emergence/tools/panel.mjs. A `trio` job runs one
// seed's veer, shadow and no-prey tanks, because the tests at day 200 move
// weights between them. It prints one "run" line per tank and one line per
// copy made for a test. Rules: PLAN.md, written before this file.
import {
  FOODS,
  FOUNDER,
  WEIGHTS,
  feeding,
  width,
  world,
  type Arm,
  type Body,
  type Genome,
  type Tank,
} from "../../../../apps/lab/src/emergence/r04/model.ts";
import { DAY, H, key } from "../../../../apps/lab/src/tidepool/water.ts";

// A rehearsal of the whole pipeline on development seeds reads its sizes from
// rehearsal.json beside this file. The file is never committed, so a panel
// run from a checkout of the frozen commit cannot pick one up.
const rehearsal: Record<string, number | number[]> | null = (() => {
  let text: string;
  try {
    text = Deno.readTextFileSync(new URL("rehearsal.json", import.meta.url));
  } catch (e) {
    // Only a file that is not there means "no rehearsal".
    if (e instanceof Deno.errors.NotFound) return null;
    throw e;
  }
  const sizes = JSON.parse(text);
  if (sizes === null || typeof sizes !== "object" || Array.isArray(sizes)) throw Error("rehearsal.json must hold an object of sizes");
  return sizes;
})();
export const REHEARSAL = rehearsal !== null;
const set = <T>(name: string, value: T) => (rehearsal?.[name] as T | undefined) ?? value;
export const SEEDS = set("seeds", Array.from({ length: 12 }, (_, i) => 401 + i));
export const DAYS = set("days", 400);
export const MID = set("mid", 200); // the day tanks are copied for the tests
export const GARDEN_DAYS = set("gardenDays", 20);
export const DEAF_DAYS = set("deafDays", 10);
export const ENOUGH = set("enough", 20); // bodies of each class a tank needs to be tested
export const FEW = 10; // a class smaller than this is not scored
export const SALTS = [1, 2, 3];
export const TRIO: Arm[] = ["veer", "shadow", "no-prey"];
export const SOLO: Arm[] = ["plain", "scramble", "gape", "remains"];
// The two scored windows, as [first day, last day].
export const WINDOWS: [number, number][] = [
  [MID - 50 + 1, MID],
  [DAYS - 100 + 1, DAYS],
];
const SENSE = 512; // one water cell, as in the model
const SAMPLE = 96; // ticks between samples of where thrust points

// A type is read from the two inherited numbers that set the mouth. 0: small,
// a particle never slips from it. 1: middle. 2: large. Class: small against
// the other two together.
export const typeOf = (g: Genome) => {
  const f = feeding(g);
  return f <= 32 ? 0 : f <= 40 ? 1 : 2;
};
export const classOf = (g: Genome) => +(feeding(g) > 32);
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
const fix = (x: number, d = 3) => +x.toFixed(d);
const grid = (rows: number, cols: number) => Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
// The experimenter's own order of bodies, apart from the water's chance.
const order = <B extends { id: number }>(list: B[], stream: number, n: number) =>
  [...list].sort((a, b) => key(stream, n, a.id) - key(stream, n, b.id) || a.id - b.id);
const layer = (y: number) => Math.min(6, Math.floor((7 * y) / H));
const row = (m: Body) => [typeOf(m), m.adult, m.mouth, m.pace, m.food, m.small, m.large, m.up, m.roam, layer(m.y), m.mark, m.founder, m.gen];

// Where thrust points: for each body, the part of its chosen thrust that
// points at the nearest wider body and at the nearest narrower one within
// sensing range. Summed by class of the body: [class][wider, narrower] holds
// the summed projection, `speed` the summed thrust over the same bodies and
// `n` how many. projection / speed runs from -1 (straight away) to 1.
function aim() {
  const toward = grid(2, 2),
    speed = grid(2, 2),
    n = grid(2, 2);
  return {
    toward,
    speed,
    n,
    sample(tank: Tank, m: Body, tx: number, ty: number, tz: number) {
      const mine = width(m.oil);
      const best = [SENSE * SENSE + 1, SENSE * SENSE + 1],
        dir = [
          [0, 0, 0],
          [0, 0, 0],
        ];
      for (const q of tank.bodies) {
        if (q === m || q.dead) continue;
        const theirs = width(q.oil);
        if (theirs === mine) continue;
        const k = theirs > mine ? 0 : 1;
        const ax = q.x - m.x,
          ay = q.y - m.y,
          az = q.z - m.z;
        const d = ax * ax + ay * ay + az * az;
        if (d === 0 || d >= best[k]) continue;
        best[k] = d;
        dir[k] = [ax, ay, az];
      }
      const c = classOf(m),
        s = Math.sqrt(tx * tx + ty * ty + tz * tz);
      for (const k of [0, 1]) {
        if (best[k] > SENSE * SENSE) continue;
        const [ax, ay, az] = dir[k];
        toward[c][k] += (tx * ax + ty * ay + tz * az) / Math.sqrt(best[k]);
        speed[c][k] += s;
        n[c][k]++;
      }
    },
  };
}

// One tank grown from founders. `at` is called once, after day MID, with the
// tank as it stands; the tank then runs on.
function grow(arm: Arm, seed: number, days: number, at?: (tank: Tank) => void) {
  const win = (day: number) => WINDOWS.findIndex(([a, b]) => day >= a && day <= b);
  let w = -1,
    sampling = false;
  // Ledgers over the whole run (index 0) and over each window (1, 2).
  const births = [0, 1, 2].map(() => grid(3, 3)), // [parent type][child type]
    swallows = [0, 1, 2].map(() => grid(3, 3)), // bodies swallowed, [eater type][eaten type]
    matter = [0, 1, 2].map(() => grid(3, FOODS.length)), // matter swallowed, [eater type][food]
    deaths = [0, 1, 2].map(() => grid(3, 2)), // [type][starved, eaten]
    swallowsAt = [0, 1, 2].map(() => [0, 0, 0, 0, 0, 0, 0]);
  const first = { swallow: -1, middle: -1, large: -1 };
  const alive = [0, 0, 0];
  const thrust = aim();
  const led = <T>(books: T[]) => (w < 0 ? [books[0]] : [books[0], books[w + 1]]);
  const tank = world(seed, {
    arm,
    probe: {
      bite(b, kind, _at, amount, victim) {
        for (const m of led(matter)) m[typeOf(b)][FOODS.indexOf(kind)] += amount;
        if (!victim) return;
        if (first.swallow < 0) first.swallow = tank.t;
        for (const s of led(swallows)) s[typeOf(b)][typeOf(victim)]++;
        for (const s of led(swallowsAt)) s[layer(b.y)]++;
      },
      birth(parent, child) {
        const p = typeOf(parent),
          c = typeOf(child);
        for (const b of led(births)) b[p][c]++;
        if (c === 1 && first.middle < 0) first.middle = tank.t;
        if (c === 2 && first.large < 0) first.large = tank.t;
        alive[c]++;
      },
      death(b, cause) {
        const k = typeOf(b);
        alive[k]--;
        for (const d of led(deaths)) d[k][+(cause === "eaten")]++;
      },
      move(b, tx, ty, tz) {
        if (sampling) thrust.sample(tank, b, tx, ty, tz);
      },
    },
  });
  for (const m of tank.bodies) alive[typeOf(m)]++;
  const daily: number[][] = [],
    series = [],
    lists: Record<number, number[][]> = {},
    layers: Record<number, number[][]> = {};
  let extinct = -1;
  // A tank that dies out is still censused on every later day, as empty.
  for (let day = 1; day <= days; day++) {
    w = win(day);
    for (let i = 0; i < DAY && extinct < 0; i++) {
      // Thrust is sampled over the ten days before the tests.
      sampling = day > MID - 10 && day <= MID && i % SAMPLE === 0;
      tank.step();
      if (!tank.bodies.length) extinct = tank.t;
    }
    sampling = false;
    tank.check();
    const b = tank.bodies;
    const now = [0, 0, 0];
    for (const m of b) now[typeOf(m)]++;
    if (now.join() !== alive.join()) throw Error("The probes lost count of the living: " + now + " against " + alive);
    daily.push(now);
    if (day % 10 === 0 || day === days) {
      const by = [0, 1].map((c) => b.filter((m) => classOf(m) === c));
      series.push({
        day,
        bodies: b.length,
        types: now,
        // By class of mouth, small then large: means of what is inherited,
        // and height from 0 at the sand to 1 at the surface.
        adult: by.map((l) => fix(mean(l.map((m) => m.adult)), 2)),
        mouth: by.map((l) => fix(mean(l.map((m) => m.mouth)), 2)),
        pace: by.map((l) => fix(mean(l.map((m) => m.pace)), 2)),
        weights: by.map((l) => WEIGHTS.map((k) => fix(mean(l.map((m) => m[k])), 2))),
        height: by.map((l) => fix(mean(l.map((m) => m.y / H)))),
        oil: b.reduce((s, m) => s + m.oil, 0),
        motes: tank.motes.length,
        loose: tank.motes.reduce((s, p) => s + (p.kind === "ash" ? 0 : p.oil), 0),
        plants: tank.sites.reduce((s, p) => s + p.mass, 0),
      });
    }
    if (day === MID || day === days) {
      lists[day] = b.map(row);
      layers[day] = [0, 1, 2].map((k) => {
        const c = [0, 0, 0, 0, 0, 0, 0];
        for (const m of b) if (typeOf(m) === k) c[layer(m.y)]++;
        return c;
      });
    }
    if (day === MID && extinct < 0) at?.(tank);
  }
  console.log(
    JSON.stringify({
      job: "run",
      rehearsal: REHEARSAL,
      arm,
      seed,
      days,
      mid: MID,
      windows: WINDOWS,
      extinct,
      daily,
      series,
      lists,
      layers,
      births,
      swallows,
      matter,
      deaths,
      swallowsAt,
      first,
      aim: { toward: thrust.toward.map((r) => r.map((v) => fix(v, 1))), speed: thrust.speed.map((r) => r.map((v) => fix(v, 1))), n: thrust.n },
      totalBirths: tank.births,
      totalDeaths: tank.deaths,
      generation: fix(mean(tank.bodies.map((m) => m.gen)), 1),
      hash: tank.hash(),
    }),
  );
}

type Pair = { small: number; large: number };
const pair = (m: Genome): Pair => ({ small: m.small, large: m.large });

// A common garden. In a copy of `base` with mutation off, half of the bodies
// of one class take the two body weights of donors and the other half are
// re-written with their own. The mark is inherited: 1 for weights raised in
// veer, 2 for the others. `foreign` says which of the two the donors are.
export function garden(base: Tank, salt: number, focal: number, donors: Pair[], foreign: 1 | 2, stream: number, days: number) {
  // Who was eaten or starved, by mark, and the body-time each mark lived.
  const died = grid(3, 2),
    time = [0, 0, 0];
  const f = base.fork(salt, {
    mutate: false,
    probe: {
      death(b, cause) {
        died[b.tag][+(cause === "eaten")]++;
      },
    },
  });
  const mine = order(
    f.bodies.filter((m) => classOf(m) === focal),
    stream,
    1,
  );
  const weights = new Map<number, Pair>(),
    home = new Set<number>(),
    away = new Set<number>();
  mine.forEach((m, i) => {
    if (i % 2 === 0) {
      weights.set(m.id, donors[key(stream, 2, m.id) % donors.length]);
      away.add(m.id);
    } else {
      weights.set(m.id, pair(m));
      home.add(m.id);
    }
  });
  f.graft(weights);
  // The half that keeps its own weights carries whichever mark the donors do not.
  f.mark(away, foreign);
  f.mark(home, foreign === 1 ? 2 : 1);
  const count = () => {
    const c = [0, 0, 0];
    for (const m of f.bodies) if (!m.dead) c[m.tag]++;
    return c;
  };
  const track = [count()];
  for (let day = 1; day <= days; day++) {
    for (let i = 0; i < DAY; i++) {
      f.step();
      if (i % SAMPLE === 0) for (const m of f.bodies) time[m.tag]++;
    }
    f.check();
    if (day % 5 === 0 || day === days) track.push(count());
  }
  return { parent: base.hash(), days, grafted: away.size, kept: home.size, track, died, time: time.map((t) => fix((t * SAMPLE) / DAY, 2)), hash: f.hash() };
}

// A copy in which one class of mouth has lost a sense, and the events that
// the two claims about it count.
export function deafened(base: Tank, salt: number, deaf: number, days: number) {
  let eaten = 0, // small-mouthed bodies swallowed
    taken = 0; // matter swallowed by large-mouthed bodies
  const time = [0, 0]; // body-time by class
  const f = base.fork(salt, {
    mutate: false,
    deaf,
    probe: {
      bite(b, _kind, _at, amount) {
        if (classOf(b) === 1) taken += amount;
      },
      death(b, cause) {
        if (cause === "eaten" && classOf(b) === 0) eaten++;
      },
    },
  });
  const start = [0, 0];
  for (const m of f.bodies) start[classOf(m)]++;
  for (let i = 0; i < days * DAY; i++) {
    f.step();
    if (i % SAMPLE === 0) for (const m of f.bodies) time[classOf(m)]++;
  }
  f.check();
  const end = [0, 0];
  for (const m of f.bodies) end[classOf(m)]++;
  return { parent: base.hash(), days, start, end, eaten, taken, time: time.map((t) => fix((t * SAMPLE) / DAY, 2)), hash: f.hash() };
}

function trio(seed: number, days = DAYS) {
  // Each tank is kept as it stood at day MID. An unsalted copy has the
  // tank's own future, so it is a snapshot.
  const kept: Partial<Record<Arm, Tank>> = {};
  for (const arm of TRIO) grow(arm, seed, arm === "no-prey" ? Math.min(days, MID) : days, (tank) => (kept[arm] = tank.fork()));
  const veer = kept.veer,
    shadow = kept.shadow,
    unhunted = kept["no-prey"];
  const of = (tank: Tank | undefined, c: number) => (tank ? tank.bodies.filter((m) => classOf(m) === c) : []);
  const testable = of(veer, 0).length >= ENOUGH && of(veer, 1).length >= ENOUGH;
  const say = (line: Record<string, unknown>) => console.log(JSON.stringify({ rehearsal: REHEARSAL, seed, ...line }));
  say({ job: "tested", testable, veer: [of(veer, 0).length, of(veer, 1).length], shadow: [of(shadow, 0).length, of(shadow, 1).length], unhunted: [of(unhunted, 0).length, of(unhunted, 1).length] });
  if (!veer || !testable) return;
  for (const salt of SALTS) {
    const stream = key(seed ^ 0x6a4d, 1, salt);
    // Prey, among hunters: against weights raised with no hunters, and
    // against weights nobody selected.
    if (unhunted && of(unhunted, 0).length >= ENOUGH) {
      say({ job: "garden", kind: "hunted", salt, ...garden(veer, salt, 0, of(unhunted, 0).map(pair), 2, stream, GARDEN_DAYS) });
      say({ job: "garden", kind: "unhunted", salt, ...garden(unhunted, salt, 0, of(veer, 0).map(pair), 1, stream, GARDEN_DAYS) });
    }
    if (of(shadow, 0).length >= 5) say({ job: "garden", kind: "drifted", salt, ...garden(veer, salt, 0, of(shadow, 0).map(pair), 2, stream, GARDEN_DAYS) });
    // Hunters, against weights nobody selected.
    const drifted = of(shadow, 1).length >= 5;
    say({ job: "garden", kind: "hunters", salt, fallback: !drifted, ...garden(veer, salt, 1, drifted ? of(shadow, 1).map(pair) : [pair(FOUNDER)], 2, stream, GARDEN_DAYS) });
    // One class deafened, beside an untouched copy of the same luck.
    for (const [kind, deaf] of [
      ["none", 0],
      ["larger", 2],
      ["smaller", 1],
      ["smaller and food", 5],
    ] as const)
      say({ job: "deaf", kind, salt, ...deafened(veer, salt, deaf, DEAF_DAYS) });
  }
  // The still copy: the same tank from day MID with mutation off.
  const still = veer.fork(0, { mutate: false });
  const daily: number[][] = [];
  for (let day = MID + 1; day <= days; day++) {
    for (let i = 0; i < DAY && still.bodies.length; i++) still.step();
    still.check();
    const now = [0, 0, 0];
    for (const m of still.bodies) now[typeOf(m)]++;
    daily.push(now);
  }
  say({ job: "still", from: MID, days, daily, hash: still.hash() });
}

if (import.meta.main) {
  const [job, a, b, c] = Deno.args;
  if (job === "--list") {
    for (const seed of SEEDS) console.log("trio " + seed);
    for (const arm of SOLO) for (const seed of SEEDS) console.log("solo " + arm + " " + seed);
  } else if (job === "trio") trio(+a, b ? +b : DAYS);
  else if (job === "solo") grow(a as Arm, +b, c ? +c : DAYS);
  else throw Error("Unknown job");
}
