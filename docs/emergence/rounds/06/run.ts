// Round 6 panel. One job per line of `--list`.
//   deno run --no-lock --allow-read docs/emergence/rounds/06/run.ts --list
//   deno run --no-lock --allow-read docs/emergence/rounds/06/run.ts bask 601
//   node docs/emergence/tools/panel.mjs docs/emergence/rounds/06/run.ts docs/emergence/rounds/06/panel.jsonl
//   node docs/emergence/tools/panel.mjs docs/emergence/rounds/06/run.ts out.jsonl "" --rehearsal
// A `bask` job prints two lines: the tank, and its copy from day FORK run on
// with mutation off (`frozen`). Rules and measures: PLAN.md, written first.
import { FOODS, FOUNDER, feeding, world, type Arm, type Body, type Genome, type Probe } from "../../../../apps/lab/src/emergence/r06/model.ts";
import { DAY, H } from "../../../../apps/lab/src/tidepool/water.ts";

// A rehearsal of the whole pipeline on development seeds is asked for by
// name: `--rehearsal` as the first argument, and its sizes in rehearsal.json
// beside this file. Without the flag the file is never read.
const ARGS = [...Deno.args];
const rehearsal: Record<string, number | number[]> | null = (() => {
  if (ARGS[0] !== "--rehearsal") return null;
  ARGS.shift();
  return JSON.parse(Deno.readTextFileSync(new URL("rehearsal.json", import.meta.url)));
})();
export const REHEARSAL = rehearsal !== null;
const set = <T>(name: string, value: T) => (rehearsal?.[name] as T | undefined) ?? value;
export const SEEDS = set("seeds", Array.from({ length: 8 }, (_, i) => 601 + i));
export const DAYS = set("days", 800); // `bask`, `frozen` and `free` stop here
export const FORK = set("fork", 300); // the day `frozen` is copied from `bask`
export const SHORT = set("short", 500); // `bask6` stops here
export const JOBS = ["bask", "free", "bask6"] as const;
export const EVERY = REHEARSAL ? 10 : 100; // days between samples of where bodies sit

// The band a body's grown gape falls in: 0 it can swallow nothing, 1 it
// takes a unit particle, 2 a particle slips out and it takes only bodies.
export const band = (g: Genome) => {
  const f = feeding(g);
  return f < 16 ? 0 : f <= 32 ? 1 : 2;
};
// A way of living, read from what a body has kept in its own life (nothing
// of it is handed down): 1 an eater, at least a fifth from other bodies;
// 2 a light-catcher, more than four fifths from light; 0 neither, or fewer
// than 8 units kept so far.
export const way = (life: number[]) => {
  const all = life[0] + life[1] + life[2] + life[3];
  return all < 8 ? 0 : 5 * life[3] >= all ? 1 : 5 * life[2] > 4 * all ? 2 : 0;
};
const SOURCE = (() => {
  try {
    return Deno.env.get("PANEL_SOURCE") ?? "unknown";
  } catch {
    return "unknown";
  }
})();
// The median: the middle value, or the mean of the two middle values. 0 for none.
const mid = (v: number[]) => {
  if (!v.length) return 0;
  const s = [...v].sort((a, b) => a - b);
  return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
// The value a tenth of the way up the sorted list: nine in ten are at or above it.
const tenth = (v: number[]) => (v.length ? [...v].sort((a, b) => a - b)[Math.floor(v.length / 10)] : 0);

type Tank = ReturnType<typeof world>;
// Runs one tank from the day after `from` to `to` and returns its line.
function follow(tank: Tank, name: string, seed: number, from: number, to: number, parent: Map<number, number>, made: number[], then: Map<number, number> | null, onFork?: (parent: Map<number, number>, bands: Map<number, number>) => void) {
  const D = {
    n: [] as number[][], // bodies in each band
    oil: [] as number[][], // their oil
    made: [] as number[][], // oil kept today: [band × (bloom, scrap, light, flesh)]
    adult: [] as number[][], // median adult size in each band
    ways: [] as number[][], // wide eaters (over-32 band), narrow light-catchers (the other bands), eaters of any band, light-catchers of any band, bodies with 8 units kept
    top: [] as number[], // bodies in the top tenth of the water
    gen: [] as number[], // median generation
    loose: [] as number[], // units of matter not in a body
  };
  const sits: number[][] = []; // [day, height nine in ten bodies are at or above (thousandths of the water), median height, median of the number for up]
  const mouths: Record<string, number[]> = {};
  let empty = 0;
  let at = then;
  for (let day = from + 1; day <= to; day++) {
    made.fill(0);
    for (let i = 0; i < DAY; i++) tank.step();
    tank.check();
    const B = tank.bodies as Body[];
    const n = [0, 0, 0],
      oil = [0, 0, 0],
      ad: number[][] = [[], [], []];
    const ways = [0, 0, 0, 0, 0];
    let top = 0;
    for (const m of B) {
      const k = band(m),
        w = way(m.life);
      n[k]++;
      oil[k] += m.oil;
      ad[k].push(m.adult);
      if (w === 1) (ways[2]++, k === 2 && ways[0]++);
      if (w === 2) (ways[3]++, k !== 2 && ways[1]++);
      if (m.life[0] + m.life[1] + m.life[2] + m.life[3] >= 8) ways[4]++;
      if (10 * m.y >= 9 * H) top++;
    }
    D.ways.push(ways);
    D.top.push(top);
    D.n.push(n);
    D.oil.push(oil);
    D.made.push([...made]);
    D.adult.push(ad.map(mid));
    D.gen.push(mid(B.map((m) => m.gen)));
    D.loose.push(tank.matter() - oil[0] - oil[1] - oil[2]);
    if (day % EVERY === 0 || day === to) sits.push([day, Math.round((1000 * tenth(B.map((m) => m.y))) / H), Math.round((1000 * mid(B.map((m) => m.y))) / H), mid(B.map((m) => m.up))]);
    if (day === FORK || day === to) {
      const h = new Array(12).fill(0);
      for (const m of B) h[m.mouth - 1]++;
      mouths[day] = h;
    }
    if (day === FORK && onFork) {
      at = new Map(B.map((m) => [m.id, band(m)]));
      onFork(parent, at);
    }
    // An empty tank is run and checked to its last day like any other, so
    // every seed has a row for every day and a `frozen` copy.
    if (!B.length && !empty) empty = day;
  }
  // The band, on day FORK, of each living body's ancestor alive that day.
  let descent: number[] | null = null;
  if (at) {
    descent = [0, 0, 0, 0]; // from band 0, 1, 2, and not traced
    for (const m of tank.bodies as Body[]) {
      let id = m.id;
      while (!at.has(id) && parent.has(id)) id = parent.get(id)!;
      descent[at.get(id) ?? 3]++;
    }
  }
  return JSON.stringify({ arm: name, seed, source: SOURCE, deno: Deno.version.deno, rehearsal: REHEARSAL, from, to, empty, sits, mouths, descent, hash: tank.hash(), ...D });
}

function grow(job: (typeof JOBS)[number], seed: number) {
  const arm: Arm = job === "free" ? "free" : "bask";
  const parent = new Map<number, number>();
  const made = new Array(3 * FOODS.length).fill(0);
  const probeOf = (parent: Map<number, number>, made: number[]): Probe => ({
    fed: (b, food, units) => void (made[band(b) * FOODS.length + food] += units),
    birth: (p, child) => void parent.set(child.id, p.id),
  });
  const tank = world(seed, { arm, founders: [{ genome: { ...FOUNDER, mouth: job === "bask6" ? 6 : FOUNDER.mouth }, count: 160 }], probe: probeOf(parent, made) });
  let frozen: { tank: Tank; parent: Map<number, number>; made: number[]; bands: Map<number, number> } | null = null;
  const line = follow(tank, job, seed, 0, job === "bask6" ? SHORT : DAYS, parent, made, null, job === "bask" ? (p, bands) => {
    const copy = new Map(p),
      tally = new Array(3 * FOODS.length).fill(0);
    frozen = { tank: tank.fork(0, { mutate: false, probe: probeOf(copy, tally) }), parent: copy, made: tally, bands };
  } : undefined);
  console.log(line);
  const f = frozen as { tank: Tank; parent: Map<number, number>; made: number[]; bands: Map<number, number> } | null;
  if (f) console.log(follow(f.tank, "frozen", seed, FORK, DAYS, f.parent, f.made, f.bands));
}

if (import.meta.main) {
  // A rehearsal's jobs carry the flag, so each one reads the same sizes.
  if (ARGS[0] === "--list") for (const job of JOBS) for (const seed of SEEDS) console.log((REHEARSAL ? "--rehearsal " : "") + job + " " + seed);
  else {
    const [job, seed] = ARGS;
    if (!JOBS.includes(job as (typeof JOBS)[number]) || !(+seed > 0)) throw Error("Give a job (" + JOBS.join(", ") + ") and a seed");
    grow(job as (typeof JOBS)[number], +seed);
  }
}
