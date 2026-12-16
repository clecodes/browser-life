// The second fork (rounds/05/FORK2.md): `shadow` replayed to day 400 and run
// on to day 800 with mutation off. Written and committed before it was run.
//   deno run --no-lock --allow-read docs/emergence/rounds/05/checks/alone.ts run <seed>            one line of JSON
//   deno run --no-lock --allow-read docs/emergence/rounds/05/checks/alone.ts read panel.jsonl alone.jsonl > checks/alone.md
// deno-lint-ignore-file no-explicit-any
import { DAY } from "../../../../../apps/lab/src/tidepool/water.ts";
import { world } from "../../../../../apps/lab/src/emergence/r05/model.ts";
import { typeOf } from "../run.ts";

const [mode, a, b, c] = Deno.args;
// The plan's days. `run` takes others only for a short trial on a seed outside the panel.
const SWITCH = mode === "run" && b ? +b : 400,
  END = mode === "run" && c ? +c : 800;
// Distinct inherited settings among the living: with mutation off this cannot rise.
const kinds = (tank: { bodies: any[] }) => new Set(tank.bodies.map((m) => [m.adult, m.pace, m.mark, m.mouth, m.food, m.small, m.large, m.up, m.roam, m.hold].join(","))).size;
const census = (tank: { bodies: any[] }) => {
  const f = [0, 0, 0];
  for (const m of tank.bodies) f[typeOf(m)]++;
  return f;
};
if (mode === "run") {
  const seed = +a;
  const tank = world(seed, { arm: "shadow" });
  const forms: number[][] = [];
  for (let day = 1; day <= SWITCH; day++) {
    for (let i = 0; i < DAY; i++) tank.step();
    forms.push(census(tank));
  }
  const before = tank.hash(),
    kindsBefore = kinds(tank);
  const fork = tank.fork(0, { mutate: false });
  let most = kindsBefore;
  for (let day = SWITCH + 1; day <= END; day++) {
    for (let i = 0; i < DAY; i++) fork.step();
    fork.check();
    forms.push(census(fork));
    most = Math.max(most, kinds(fork));
  }
  console.log(JSON.stringify({ arm: "shadow", seed, switch: SWITCH, days: END, hashAtSwitch: before, hash: fork.hash(), kinds: [kindsBefore, most, kinds(fork)], forms }));
} else if (mode === "read") {
  type Row = any;
  const read = (p: string): Row[] => Deno.readTextFileSync(p).trim().split("\n").map((l) => JSON.parse(l));
  const panel = read(a).filter((r) => r.arm === "shadow");
  const alone = read(b);
  const SEEDS = Array.from({ length: 12 }, (_, i) => 501 + i);
  const out: string[] = [];
  const say = (s = "") => out.push(s);
  const on = (seed: number) => panel.find((r) => r.seed === seed);
  const off = (seed: number) => {
    const rs = alone.filter((r) => r.seed === seed);
    if (rs.length !== 1) throw Error("Expected one line for seed " + seed + ", found " + rs.length);
    const r = rs[0];
    if (r.arm !== "shadow" || r.switch !== SWITCH || r.days !== END || r.kinds[1] > r.kinds[0] || r.forms.length !== END) throw Error("Seed " + seed + " is not the planned run");
    return r;
  };
  // The replay must be the panel's tank, day for day, up to the switch.
  let same = true;
  for (const seed of SEEDS) {
    const p = on(seed).daily.forms,
      q = off(seed).forms;
    for (let d = 0; d < SWITCH; d++) if (p[d][0] !== q[d][0] || p[d][1] !== q[d][1] || p[d][2] !== q[d][2]) same = false;
  }
  if (!same) throw Error("The replay to day " + SWITCH + " does not equal the panel's census. Nothing is read.");
  const median = (v: number[]) => {
    const s = [...v].sort((x, y) => x - y);
    return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  };
  const big = (f: number[][], d: number) => f[d - 1][1] + f[d - 1][2];
  const every = (f: number[][], lo: number, hi: number, g: (d: number) => boolean) => {
    if (f.length < hi) return false;
    for (let d = lo; d <= hi; d++) if (!g(d)) return false;
    return true;
  };
  const kept = (fs: number[][][], lo = 701, hi = 800) => fs.filter((f) => every(f, lo, hi, (d) => big(f, d) >= 10)).length;
  const offs = SEEDS.map((s) => off(s).forms as number[][]),
    ons = SEEDS.map((s) => on(s).daily.forms as number[][]);
  const n = kept(offs);
  say("# Round 5 · the second fork: mutation off from day 400");
  say();
  say("Made by `checks/alone.ts` from `panel.jsonl` and `alone.jsonl`. [What was asked and how it would be read](../FORK2.md), written first. `shadow`, seeds 501 to 512. The replay's census equals the panel's on every one of days 1 to 400 in all twelve tanks.");
  say();
  say("## The reading");
  say();
  say("Tanks of twelve with at least ten large-mouthed bodies on every day from 701 to 800: **" + n + "** with mutation off from day 400. With mutation on (the panel): " + kept(ons) + ".");
  say();
  say("By the table fixed beforehand: **" + (n >= 10 ? "the large-mouthed form replaces itself. Births below deaths was the arithmetic of arrivals, and \"kept up by mutation\" is withdrawn" : n <= 3 ? "the large-mouthed form is kept up by mutation: without new wide-mouthed children it dies out" : "it replaces itself in some tanks and not in others; neither sentence is used") + "**.");
  say();
  say("## The counts");
  say();
  say("| | Day 400 | 500 | 600 | 700 | 800 | Tanks with none at day 800 | Ten on every day, 501 to 600 | 601 to 700 | 701 to 800 |");
  say("|---|---|---|---|---|---|---|---|---|---|");
  for (const [name, fs] of [["Mutation off from day 400", offs], ["Mutation on (the panel)", ons]] as [string, number[][][]][])
    say("| " + name + ": median large-mouthed bodies | " + [400, 500, 600, 700, 800].map((d) => median(fs.map((f) => big(f, d)))).join(" | ") + " | " + fs.filter((f) => big(f, 800) === 0).length + " | " + kept(fs, 501, 600) + " | " + kept(fs, 601, 700) + " | " + kept(fs) + " |");
  say();
  say("Seed by seed, mutation off: large-mouthed bodies at days 400, 500, 600, 700 and 800, the fewest on any day from 701 to 800, and the fewest small-mouthed bodies on any day from 401 to 800.");
  say();
  say("| Seed | 400 | 500 | 600 | 700 | 800 | Fewest, 701 to 800 | Fewest small-mouthed, 401 to 800 | With mutation on: day 800 |");
  say("|---|---|---|---|---|---|---|---|---|");
  for (const seed of SEEDS) {
    const f = off(seed).forms as number[][];
    let low = Infinity,
      small = Infinity;
    for (let d = 701; d <= 800; d++) low = Math.min(low, big(f, d));
    for (let d = 401; d <= 800; d++) small = Math.min(small, f[d - 1][0]);
    say("| " + seed + " | " + [400, 500, 600, 700, 800].map((d) => big(f, d)).join(" | ") + " | " + low + " | " + small + " | " + big(on(seed).daily.forms, 800) + " |");
  }
  say();
  const lost = SEEDS.filter((s) => !every(off(s).forms, 401, 800, (d) => off(s).forms[d - 1][0] >= 10));
  say(lost.length ? "Tanks where the small-mouthed form fell below ten on some day after the switch: " + lost.join(", ") + ". Hunters with no prey say nothing about replacement." : "The small-mouthed form kept at least ten on every day after the switch in all twelve tanks.");
  say();
  console.log(out.join("\n"));
} else throw Error("Usage: alone.ts run <seed> | read panel.jsonl alone.jsonl");
