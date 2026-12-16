// Round 3, after the panel and after posthoc.ts was read. Unplanned, and
// written because of what posthoc.ts showed: two of twelve gape tanks died
// out between day 300 and day 400, and Lime's bony type recovered with
// mutation off when the dead were left where they were.
//   deno run --no-lock --allow-read docs/emergence/rounds/03/posthoc2.ts --list
//   still <seed>     the gape tank copied at day 200 and run to day 400, once
//                    with mutation off and once with it on (same salt)
//   limecull <seed>  Lime, bony type made rare with mutation off: bone moved to
//                    the sand (oil left in place), and round 2's own cull (oil
//                    to the sediment, bone over the sand), with its own sham
//
// Written before either job ran.
// still: if the copies with mutation off die out about as often as those with
// it on, the collapses are chance in small numbers. If none of twelve without
// mutation dies out and several with it do, the growth in size is what ends
// the tanks. Twelve and twelve cannot tell a small difference; in between is
// reported as "cannot say".
// limecull: no reading is attached to the plan's Lime sentence, which stays
// "unclear". The job only says which of three things differs from round 2:
// where the oil went, where the bone went, or mutation.
import { feeding, world, type Body, type Genome } from "../../../../apps/lab/src/emergence/r03/model.ts";
import { lime, quota, type Body as LimeBody } from "../../../../apps/lab/src/emergence/r02/model.ts";
import { DAY, L, W, key } from "../../../../apps/lab/src/tidepool/water.ts";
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
const type = (g: Genome) => typeOf(g, "gape");
const order = <B extends { id: number }>(list: B[], stream: number, n: number) =>
  [...list].sort((a, b) => key(stream, n, a.id) - key(stream, n, b.id) || a.id - b.id);
const census = (bodies: Body[]) => {
  const c = [0, 0, 0];
  for (const m of bodies) if (!m.dead) c[type(m)]++;
  return c;
};
const traits = (bodies: Body[]) =>
  [0, 1, 2].map((k) => {
    const b = bodies.filter((m) => !m.dead && type(m) === k);
    return [median(b.map((m) => m.adult)), median(b.map((m) => m.mouth)), median(b.map(feeding))];
  });

const [job, a] = Deno.args;
if (job === "--list") {
  for (const seed of SEEDS) console.log("still " + seed);
  for (const seed of LIME_SEEDS) console.log("limecull " + seed);
} else if (job === "still") {
  const seed = +a;
  const tank = world(seed, { arm: "gape" });
  for (let i = 0; i < 200 * DAY; i++) tank.step();
  const row = panel.find((r) => r.job === "panel" && r.arm === "gape" && r.seed === seed);
  if (tank.hash() !== row.hash) throw Error("Not the panel's tank: gape " + seed);
  const out: Record<string, unknown> = { job, seed };
  for (const mutate of [false, true]) {
    const f = tank.fork(1, { mutate });
    const daily = [census(f.bodies)],
      series = [{ day: 200, traits: traits(f.bodies) }];
    let extinct = -1;
    for (let day = 201; day <= 400 && extinct < 0; day++) {
      for (let i = 0; i < DAY && extinct < 0; i++) {
        f.step();
        if (!f.bodies.length) extinct = f.t;
      }
      f.check();
      daily.push(census(f.bodies));
      if (day % 25 === 0) series.push({ day, traits: traits(f.bodies) });
    }
    out[mutate ? "on" : "off"] = { extinct, daily, series, hash: f.hash() };
  }
  console.log(JSON.stringify(out));
} else if (job === "limecull") {
  const seed = +a;
  const tank = lime(seed, { arm: "lime-1" });
  for (let i = 0; i < 200 * DAY; i++) tank.step();
  const row = panel.find((r) => r.job === "lime" && r.seed === seed);
  if (tank.hash() !== row.hash) throw Error("Not the panel's tank: lime " + seed);
  const group = (m: LimeBody) => +(quota(m) > 0);
  // deno-lint-ignore no-explicit-any
  const follow = (f: any) => {
    const line = () => f.bodies.filter((m: LimeBody) => !m.dead && m.tag === 1 && group(m) === 1).length;
    const track = [line()];
    return {
      track,
      run(afterFirst?: () => void) {
        for (let day = 1; day <= 60; day++) {
          for (let i = 0; i < DAY; i++) {
            f.step();
            if (day === 1 && i === 0) afterFirst?.();
          }
          if (day % 10 === 0) track.push(line());
        }
        f.check();
        const other = f.bodies.filter((m: LimeBody) => !m.dead && group(m) === 0).length;
        const outside = f.bodies.filter((m: LimeBody) => !m.dead && m.tag !== 1 && group(m) === 1).length;
        return { track, other, outside, hash: f.hash() as string };
      },
    };
  };
  // deno-lint-ignore no-explicit-any
  const markLine = (f: any) => f.mark(new Set(f.bodies.filter((m: LimeBody) => !m.dead && group(m) === 1).map((m: LimeBody) => m.id)), 1);
  // run.ts's "on sand" fork: the same deaths in the same tick, then the dead
  // bodies' grains are lifted and put down on the sand.
  const sand = (salt: number, mutate: boolean) => {
    const stream = key(seed ^ 0xc011, 2, salt);
    const mine = new Set<number>(),
      grains = new Map<number, [number, number]>();
    const f = tank.fork(salt, {
      mutate,
      probe: {
        death(b: LimeBody) {
          if (mine.has(b.id)) for (let j = 0; j < b.bone; j++) grains.set(f.state.serial + 1 + j, [b.id, j]);
        },
      },
    });
    const dying = order(f.bodies.filter((m) => group(m) === 1), stream, 1).slice(KEEP);
    for (const m of dying) {
      mine.add(m.id);
      m.dead = 1;
    }
    markLine(f);
    return follow(f).run(() => {
      let moved = 0;
      for (const p of f.grit) {
        const from = grains.get(p.id);
        if (!from) continue;
        const r = key(key(stream, 4, 0), from[0], from[1]);
        p.x = Math.min(W - 1, Math.max(0, Math.round(((r & 8191) * W) / 8192)));
        p.y = 0;
        p.z = Math.min(L - 1, Math.max(0, Math.round((((r >>> 13) & 4095) * L) / 4096)));
        moved++;
      }
      if (moved !== grains.size) throw Error("Lost a grain between death and sand");
    });
  };
  // Round 2's cull: the bodies leave whole, oil to the sediment, bone over the sand.
  const cull = (salt: number, mutate: boolean, kind: "rare" | "sham", match: number) => {
    const stream = key(seed ^ 0xc011, 2, salt);
    const f = tank.fork(salt, { mutate });
    let going: LimeBody[];
    if (kind === "rare") going = order(f.bodies.filter((m) => group(m) === 1), stream, 1).slice(KEEP);
    else {
      going = [];
      let oil = 0;
      for (const m of order(f.bodies, stream, 3)) {
        if (oil >= match) break;
        going.push(m);
        oil += m.oil;
      }
    }
    const freed = f.cull(new Set(going.map((m) => m.id)), key(stream, 4, 0));
    markLine(f);
    return { freed, ...follow(f).run() };
  };
  const out = [];
  for (const salt of SALTS) {
    const sandOn = sand(salt, true);
    const was = panel.find((r) => r.job === "fork" && r.world === "lime" && r.seed === seed && r.focal === "bony" && r.kind === "on sand" && r.salt === salt);
    if (sandOn.hash !== was.hash) throw Error("Not the panel's sand fork: lime " + seed + " salt " + salt);
    const sandOff = sand(salt, false);
    const cullOff = cull(salt, false, "rare", 0);
    const cullOn = cull(salt, true, "rare", 0);
    const cullSham = cull(salt, false, "sham", cullOff.freed.oil);
    out.push({ salt, sandOff, cullOff, cullOn, cullSham });
  }
  console.log(JSON.stringify({ job, seed, forks: out }));
} else throw Error("Unknown job");
