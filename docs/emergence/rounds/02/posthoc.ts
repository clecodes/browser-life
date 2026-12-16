// Round 2, after the panel. Descriptive only: nothing here was planned and
// nothing here is a criterion.
//   long <arm> <seed>   the same tank run on to day 400, censused every 25 days
//   stall <arm> <seed>  the heavy-made-rare forks again, watching the eight
//                       survivors and the lime their kin left behind
//   who <arm> <seed>    added after the three reviews: over the panel's last 28
//                       days, who was born to whom and who bit whom, by recipe
//   still <arm> <seed>  added after the three reviews: the day-200 tank copied
//                       with mutation off and nothing else changed, to day 400
// Each job checks its day-200 hash against the panel's, so it is the same tank.
import { lime, quota, type Arm, type Body } from "../../../../apps/lab/src/emergence/r02/model.ts";
import { DAY, H, key } from "../../../../apps/lab/src/tidepool/water.ts";
import { FORK_DAYS, KEEP, SALTS, SEEDS, WINDOW, heavy } from "./run.ts";

const here = new URL(".", import.meta.url).pathname;
// deno-lint-ignore no-explicit-any
const panel: any[] = Deno.readTextFileSync(here + "panel.jsonl").trim().split("\n").map((l) => JSON.parse(l));
const row = (arm: string, seed: number) => panel.find((r) => r.job === "panel" && r.arm === arm && r.seed === seed);
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
const fix = (x: number, d = 2) => +x.toFixed(d);

function to200(arm: Arm, seed: number) {
  const tank = lime(seed, { arm });
  for (let i = 0; i < 200 * DAY; i++) tank.step();
  if (tank.hash() !== row(arm, seed).hash) throw Error("Not the panel's tank");
  return tank;
}

function long(arm: Arm, seed: number) {
  const tank = to200(arm, seed);
  const series = [];
  for (let day = 201; day <= 400; day++) {
    for (let i = 0; i < DAY && tank.bodies.length; i++) tank.step();
    if (day % 25) continue;
    const b = tank.bodies;
    const dense = b.filter(heavy);
    const frames = new Array(17).fill(0);
    for (const m of b) frames[m.frame]++;
    series.push({
      day,
      light: b.length - dense.length,
      heavy: dense.length,
      adult: fix(mean(b.map((m) => m.adult)), 1),
      quota: fix(mean(dense.map((m) => quota(m))), 2),
      frames,
    });
  }
  tank.check();
  console.log(JSON.stringify({ job: "long", arm, seed, series }));
}

function stall(arm: Arm, seed: number) {
  const tank = to200(arm, seed);
  for (const salt of SALTS) {
    // The rare fork exactly as run.ts makes it.
    const f = tank.fork(salt, { mutate: false });
    const stream = key(seed ^ 0xc011, 2, salt);
    const order = (list: Body[], n: number) =>
      [...list].sort((a, b) => key(stream, n, a.id) - key(stream, n, b.id) || a.id - b.id);
    const mine = f.bodies.filter(heavy),
      others = f.bodies.filter((m) => !heavy(m));
    const ranked = order(mine, 1);
    f.cull(new Set(ranked.slice(KEEP).map((m) => m.id)), key(stream, 4, 0));
    f.mark(new Set(ranked.slice(0, KEEP).map((m) => m.id)), 1);
    f.mark(new Set(order(others, 2).slice(0, KEEP).map((m) => m.id)), 2);
    const look = (day: number) => {
      const line = f.bodies.filter((m) => m.tag === 1);
      const loose = f.grit.length;
      return {
        day,
        line: line.length,
        // Holding their adult oil and so eating nothing, for want of bone.
        waiting: line.filter((m) => m.oil >= m.adult && m.bone < quota(m)).length,
        filled: fix(mean(line.map((m) => m.bone / quota(m)))),
        height: fix(mean(line.map((m) => m.y / H))),
        grit: loose,
        onSand: f.grit.filter((p) => p.y === 0).length,
        // Loose lime in the top third of the water, where these bodies live.
        high: f.grit.filter((p) => p.y > (2 * H) / 3).length,
        light: f.bodies.filter((m) => !heavy(m)).length,
      };
    };
    // What the eight survivors' recipes call for, and what they hold.
    const recipes = ranked.slice(0, KEEP).map((m) => quota(m)).sort((x, y) => x - y);
    const held = ranked.slice(0, KEEP).map((m) => m.bone).sort((x, y) => x - y);
    const track = [look(0)];
    for (let day = 1; day <= FORK_DAYS; day++) {
      for (let i = 0; i < DAY; i++) f.step();
      if (day % 10 === 0) track.push(look(day));
    }
    const fork = panel.find((r) => r.job === "fork" && r.arm === arm && r.seed === seed && r.focal === "heavy" && r.kind === "rare" && r.salt === salt);
    if (f.hash() !== fork.hash) throw Error("Not the panel's fork");
    const line = f.bodies.filter((m) => m.tag === 1);
    console.log(
      JSON.stringify({
        job: "stall",
        arm,
        seed,
        salt,
        growth: fork.focalGrowth,
        recipes,
        held,
        // The recipes in the survivors' line at day 60: recipe -> bodies.
        after: Object.fromEntries([...new Set(line.map((m) => quota(m)))].sort((x, y) => x - y).map((q) => [q, line.filter((m) => quota(m) === q).length])),
        track,
      }),
    );
  }
}

// Recipe classes: none, one bone, two, three or more.
const rank = (m: Body) => Math.min(3, quota(m));
const grid = () => [0, 1, 2, 3].map(() => [0, 0, 0, 0]);

function who(arm: Arm, seed: number) {
  const from = (200 - WINDOW) * DAY;
  let now = 0;
  const births = grid(), // parent class -> child class
    flesh = grid(), // eater class -> victim class, units of flesh
    kills = grid(), // eater class -> victim class, bites that killed
    deaths = [0, 1, 2, 3].map(() => ({ starved: 0, eaten: 0 }));
  const tank = lime(seed, {
    arm,
    probe: {
      birth(p, child) {
        if (now >= from) births[rank(p)][rank(child)]++;
      },
      bite(b, kind, _at, amount, victim) {
        if (now < from || kind !== "flesh" || !victim) return;
        flesh[rank(b)][rank(victim)] += amount;
        if (victim.dead === 2) kills[rank(b)][rank(victim)]++;
      },
      death(b, cause) {
        if (now >= from) deaths[rank(b)][cause]++;
      },
    },
  });
  for (now = 0; now < 200 * DAY; now++) tank.step();
  if (tank.hash() !== row(arm, seed).hash) throw Error("Not the panel's tank");
  const census = [0, 0, 0, 0];
  for (const m of tank.bodies) census[rank(m)]++;
  console.log(JSON.stringify({ job: "who", arm, seed, census, births, flesh, kills, deaths }));
}

function still(arm: Arm, seed: number) {
  const f = to200(arm, seed).fork(0, { mutate: false });
  const series = [];
  for (let day = 201; day <= 400; day++) {
    for (let i = 0; i < DAY && f.bodies.length; i++) f.step();
    if (day % 25) continue;
    const census = [0, 0, 0, 0];
    for (const m of f.bodies) census[rank(m)]++;
    series.push({ day, light: census[0], heavy: f.bodies.length - census[0], census });
  }
  f.check();
  console.log(JSON.stringify({ job: "still", arm, seed, series }));
}

if (import.meta.main) {
  const [job, a, b] = Deno.args;
  if (job === "--list") {
    for (const arm of ["lime-1", "lime-3"]) for (const seed of SEEDS) console.log("long " + arm + " " + seed);
    for (const r of panel) if (r.job === "panel" && r.testable) console.log("stall " + r.arm + " " + r.seed);
  } else if (job === "long") long(a as Arm, +b);
  else if (job === "stall") stall(a as Arm, +b);
  else if (job === "who") who(a as Arm, +b);
  else if (job === "still") still(a as Arm, +b);
  else if (job === "--list2") {
    for (const r of panel)
      if (r.job === "panel" && r.persistent) for (const j of ["who", "still"]) console.log(j + " " + r.arm + " " + r.seed);
  }
  else throw Error("Unknown job");
}
