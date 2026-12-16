// Round 3, after the panel. None of this was planned. Every job rebuilds a
// panel tank and checks its hash against panel.jsonl before doing anything.
//   deno run --no-lock --allow-read docs/emergence/rounds/03/posthoc.ts --list
//   long <seed>      the gape tank run on to day 400
//   calm <seed>      at day 200, every gulper dies where it is; where do sippers go?
//   limeoff <seed>   Lime: the bony type made rare with mutation off, and what
//                    the recovering line's recipe did with mutation on
import { feeding, world, type Body, type Genome } from "../../../../apps/lab/src/emergence/r03/model.ts";
import { lime, quota, type Body as LimeBody } from "../../../../apps/lab/src/emergence/r02/model.ts";
import { DAY, H, key } from "../../../../apps/lab/src/tidepool/water.ts";
import { KEEP, LIME_SEEDS, SALTS, SEEDS, typeOf } from "./run.ts";

const here = new URL(".", import.meta.url).pathname;
// deno-lint-ignore no-explicit-any
type Row = any;
const panel: Row[] = Deno.readTextFileSync(here + "panel.jsonl").trim().split("\n").map((l) => JSON.parse(l));
const median = (v: number[]) => {
  if (!v.length) return -1;
  const s = [...v].sort((a, b) => a - b);
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
};
const layer = (y: number) => Math.min(6, Math.floor((7 * y) / H));
const type = (g: Genome) => typeOf(g, "gape");
const order = <B extends { id: number }>(list: B[], stream: number, n: number) =>
  [...list].sort((a, b) => key(stream, n, a.id) - key(stream, n, b.id) || a.id - b.id);

function gapeAt200(seed: number) {
  const tank = world(seed, { arm: "gape" });
  for (let i = 0; i < 200 * DAY; i++) tank.step();
  const row = panel.find((r) => r.job === "panel" && r.arm === "gape" && r.seed === seed);
  if (tank.hash() !== row.hash) throw Error("Not the panel's tank: gape " + seed);
  return tank;
}
const census = (bodies: Body[]) => {
  const c = [0, 0, 0];
  for (const m of bodies) c[type(m)]++;
  return c;
};
const traits = (bodies: Body[]) =>
  [0, 1, 2].map((k) => {
    const b = bodies.filter((m) => type(m) === k);
    return [median(b.map((m) => m.adult)), median(b.map((m) => m.mouth)), median(b.map(feeding))];
  });

const [job, a] = Deno.args;
if (job === "--list") {
  for (const seed of SEEDS) console.log("long " + seed);
  for (const seed of SEEDS) console.log("calm " + seed);
  for (const seed of LIME_SEEDS) console.log("limeoff " + seed);
} else if (job === "long") {
  const seed = +a;
  const tank = gapeAt200(seed);
  const series = [{ day: 200, types: census(tank.bodies), traits: traits(tank.bodies) }];
  let fewest = [Infinity, Infinity],
    extinct = -1;
  for (let day = 201; day <= 400 && extinct < 0; day++) {
    for (let i = 0; i < DAY && extinct < 0; i++) {
      tank.step();
      if (!tank.bodies.length) extinct = tank.t;
    }
    tank.check();
    const c = census(tank.bodies);
    fewest = [Math.min(fewest[0], c[0]), Math.min(fewest[1], c[1] + c[2])];
    if (day % 25 === 0) series.push({ day, types: c, traits: traits(tank.bodies) });
  }
  console.log(JSON.stringify({ job, seed, extinct, fewest, series, hash: tank.hash() }));
} else if (job === "calm") {
  // Is the sippers' lower place in the water inherited, or only who is left?
  // Every gulper dies where it is, mutation is off, and the sippers are
  // watched. A copy with no deaths runs beside it on the same water.
  const seed = +a;
  const tank = gapeAt200(seed);
  const out: Record<string, unknown> = { job, seed };
  for (const kind of ["calm", "as it was"]) {
    const f = tank.fork(1, { mutate: false });
    if (kind === "calm") for (const m of f.bodies) if (type(m) > 0) m.dead = 1;
    const track = [];
    for (let day = 0; day <= 20; day++) {
      if (day) for (let i = 0; i < DAY; i++) f.step();
      if ([0, 1, 2, 5, 10, 20].includes(day)) {
        const s = f.bodies.filter((m) => !m.dead && type(m) === 0);
        const layers = [0, 0, 0, 0, 0, 0, 0];
        for (const m of s) layers[layer(m.y)]++;
        track.push({ day, sippers: s.length, layers, top: +(layers[6] / Math.max(1, s.length)).toFixed(3) });
      }
    }
    f.check();
    out[kind] = track;
  }
  console.log(JSON.stringify(out));
} else if (job === "limeoff") {
  const seed = +a;
  const tank = lime(seed, { arm: "lime-1" });
  for (let i = 0; i < 200 * DAY; i++) tank.step();
  const row = panel.find((r) => r.job === "lime" && r.seed === seed);
  if (tank.hash() !== row.hash) throw Error("Not the panel's tank: lime " + seed);
  const group = (m: LimeBody) => +(quota(m) > 0);
  // run.ts's rarity fork, for the bony type, with mutation on or off.
  const run = (salt: number, kind: "rare" | "sham", mutate: boolean, match: number) => {
    const f = tank.fork(salt, { mutate });
    const stream = key(seed ^ 0xc011, 2, salt);
    let dying: LimeBody[];
    if (kind === "rare") dying = order(f.bodies.filter((m) => group(m) === 1), stream, 1).slice(KEEP);
    else {
      dying = [];
      let oil = 0;
      for (const m of order(f.bodies, stream, 3)) {
        if (oil >= match) break;
        dying.push(m);
        oil += m.oil;
      }
    }
    let released = 0;
    for (const m of dying) {
      released += m.oil;
      m.dead = 1;
    }
    const alive = f.bodies.filter((m) => !m.dead);
    f.mark(new Set(alive.filter((m) => group(m) === 1).map((m) => m.id)), 1);
    if (kind === "sham") f.mark(new Set(alive.filter((m) => group(m) !== 1).map((m) => m.id)), 2);
    const line = () => f.bodies.filter((m) => !m.dead && m.tag === 1 && group(m) === 1);
    // What the recipe of the line asks for: bone needed to divide.
    const recipe = () => {
      const l = line();
      return { n: l.length, quota: median(l.map(quota)), frame: median(l.map((m) => m.frame)), adult: median(l.map((m) => m.adult)) };
    };
    const first = recipe();
    for (let i = 0; i < 60 * DAY; i++) f.step();
    f.check();
    const other = f.bodies.filter((m) => group(m) === 0).length;
    return { released, first, last: recipe(), other, hash: f.hash() };
  };
  const out = [];
  for (const salt of SALTS) {
    const on = run(salt, "rare", true, 0);
    const was = panel.find((r) => r.job === "fork" && r.world === "lime" && r.seed === seed && r.focal === "bony" && r.kind === "in place" && r.salt === salt);
    if (on.hash !== was.hash) throw Error("Not the panel's fork: lime " + seed + " salt " + salt);
    const off = run(salt, "rare", false, 0);
    const sham = run(salt, "sham", false, off.released);
    const growth = off.last.n / off.first.n,
      shamGrowth = sham.first.n ? sham.last.n / sham.first.n : NaN;
    out.push({ salt, on: { first: on.first, last: on.last }, off: { first: off.first, last: off.last, other: off.other }, sham: { first: sham.first.n, last: sham.last.n }, recovers: off.last.n >= 17 && growth > shamGrowth && off.other >= 10 });
  }
  console.log(JSON.stringify({ job, seed, forks: out }));
} else throw Error("Unknown job");
