// Round 9 panel. One job per line of `--list`.
//   deno run --no-lock --allow-read docs/emergence/rounds/09/run.ts --list
//   deno run --no-lock --allow-read --allow-env docs/emergence/rounds/09/run.ts sun-deep 901
//   node docs/emergence/tools/panel.mjs docs/emergence/rounds/09/run.ts docs/emergence/rounds/09/panel.jsonl
//   node docs/emergence/tools/panel.mjs docs/emergence/rounds/09/run.ts out.jsonl "" --rehearsal
// Every job grows one tank from its seed to day END and, on day FORK, takes
// one copy of it with mutation off, which also runs to day END. It prints
// two lines: the tank, and the copy. Rules and measures: PLAN.md, written
// first.
import { FOUNDER, feeding, world, type Arm, type Body, type Genome, type Probe } from "../../../../apps/lab/src/emergence/r09/model.ts";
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
export const SEEDS = set("seeds", Array.from({ length: 8 }, (_, i) => 901 + i));
export const FORK = set("fork", 300); // the day the copy is taken
export const END = set("end", 550);
export const WINDOW = set("window", 100); // the days at the end over which the counts are made
// The still point of the falling lift, in particles' widths.
export const STILL = 2;
// `inert` is round 4's world, plants and no light-catching; `both` is plants
// with bodies that also catch light. `sink` 0 is a lift of 16 for everyone.
export const ARMS: Record<string, { arm: Arm; sink: number }> = {
  veer: { arm: "inert", sink: 0 },
  "veer-deep": { arm: "inert", sink: STILL },
  sun: { arm: "both", sink: 0 },
  "sun-deep": { arm: "both", sink: STILL },
};
export const JOBS = Object.keys(ARMS);

// Whether a body's grown gape lets a unit particle slip out.
export const wide = (g: Genome) => feeding(g) > 32;
// The oil a body has itself kept since birth, leaving out what it kept from
// swallowing its own newborns: that was its own oil.
export const kept = (m: Body) => m.life[0] + m.life[1] + m.life[2] + m.life[3] - m.own;
// A grown body is one that has divided. Its way of living, from what it has
// kept in its own life: 1 a hunter, a fifth or more from bodies other than
// its own newborns; 2 a light-catcher, more than four fifths from light;
// 3 a sipper, more than four fifths from particles and scraps; 4 mixed.
// 0 for a body not grown or with fewer than 8 units kept.
export const way = (m: Body) => {
  const all = kept(m);
  if (!m.kids || all < 8) return 0;
  if (5 * (m.life[3] - m.own) >= all) return 1;
  if (5 * m.life[2] > 4 * all) return 2;
  if (5 * (m.life[0] + m.life[1]) > 4 * all) return 3;
  return 4;
};
const SOURCE = (() => {
  try {
    return Deno.env.get("PANEL_SOURCE") ?? "unknown";
  } catch {
    return "unknown";
  }
})();
// The median: the middle value, or the mean of the two middle values. -1 for none.
export const mid = (v: number[]) => {
  if (!v.length) return -1;
  const s = [...v].sort((a, b) => a - b);
  return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

// What a tank's probe counts in a day.
type Tally = {
  born: number;
  starved: number;
  eaten: number; // bodies swallowed, their own parents' meals included
  kills: number; // bodies swallowed that were not the eater's own newborns
  kept: number[]; // oil kept, by source: particles, scraps, light, bodies
  own: number; // of the oil kept from bodies, what parents kept from their own newborns
  biting: boolean; // whether the meal being swallowed is the eater's own newborn
};
const tallyOf = (): Tally => ({ born: 0, starved: 0, eaten: 0, kills: 0, kept: [0, 0, 0, 0], own: 0, biting: false });
const probeOf = (T: Tally): Probe => ({
  // A bite is reported before the meal is swallowed and its oil kept.
  bite(b, kind, _at, _amount, victim) {
    T.biting = false;
    if (kind !== "flesh" || !victim) return;
    T.eaten++;
    T.biting = victim.parent === b.id;
    if (!T.biting) T.kills++;
  },
  fed(_b, food, units) {
    T.kept[food] += units;
    if (food === 3 && T.biting) T.own += units;
  },
  birth() {
    T.born++;
  },
  death(_b, cause) {
    if (cause === "starved") T.starved++;
  },
});

type Tank = ReturnType<typeof world>;
// Runs a tank from the day after `from` to day END, a day at a time, and
// returns its line. `onFork` is called at the end of day FORK.
function follow(tank: Tank, T: Tally, arm: string, seed: number, copy: boolean, from: number, extra: Record<string, unknown>, onFork?: () => void) {
  const D = {
    n: [] as number[], // bodies
    ways: [] as number[][], // grown bodies with 8 units kept: hunters, light-catchers, sippers, mixed
    wideHunters: [] as number[], // hunters whose grown gape is too wide for a particle
    thirds: [] as number[][], // bodies in the top, middle and bottom third of the water's height
    oils: [] as number[][], // median oil of the bodies in the top third and in the bottom third; -1 for none
    adults: [] as number[][], // median inherited adult size of the bodies in the top third and in the bottom third; -1 for none
    up: [] as number[][], // median inherited weight on up of hunters and of all other bodies; -99 for none
    kills: [] as number[], // bodies swallowed that day that were not the eater's own newborns
    ticks: [] as number[], // living bodies summed over the day's ticks, each counted before the tick: DAY of these is one body-day
    heights: [] as number[][], // median height of hunters, light-catchers, sippers, mixed, in the model's units; -1 for none
    born: [] as number[],
    starved: [] as number[],
    eaten: [] as number[],
    kept: [] as number[][], // oil kept that day by source: particles, scraps, light, bodies
    own: [] as number[],
    mouth: [] as number[], // median mouth
    adult: [] as number[], // median adult size
    oil: [] as number[], // oil in bodies
    loose: [] as number[], // units of matter not in a body
  };
  let empty = 0;
  let before = (tank.bodies as Body[]).length;
  for (let day = from + 1; day <= END; day++) {
    T.born = T.starved = T.eaten = T.kills = T.own = 0;
    T.kept.fill(0);
    let ticks = 0;
    for (let i = 0; i < DAY; i++) {
      ticks += tank.bodies.length;
      tank.step();
    }
    tank.check();
    const B = tank.bodies as Body[];
    const ways = [0, 0, 0, 0],
      thirds = [0, 0, 0],
      top: number[] = [],
      bottom: number[] = [],
      topAdult: number[] = [],
      bottomAdult: number[] = [],
      ups: number[][] = [[], []],
      high: number[][] = [[], [], [], []];
    let wideHunters = 0,
      oil = 0;
    for (const m of B) {
      const k = way(m);
      if (k) (ways[k - 1]++, high[k - 1].push(m.y));
      if (k === 1 && wide(m)) wideHunters++;
      ups[k === 1 ? 0 : 1].push(m.up);
      if (3 * m.y >= 2 * H) (thirds[0]++, top.push(m.oil), topAdult.push(m.adult));
      else if (3 * m.y >= H) thirds[1]++;
      else (thirds[2]++, bottom.push(m.oil), bottomAdult.push(m.adult));
      oil += m.oil;
    }
    // The day's births and deaths account for every body.
    if (B.length !== before + T.born - T.starved - T.eaten) throw Error("Bodies do not add up on day " + day);
    before = B.length;
    D.n.push(B.length);
    D.ways.push(ways);
    D.wideHunters.push(wideHunters);
    D.thirds.push(thirds);
    D.oils.push([mid(top), mid(bottom)]);
    D.adults.push([mid(topAdult), mid(bottomAdult)]);
    D.up.push(ups.map((v) => (v.length ? mid(v) : -99)));
    D.kills.push(T.kills);
    D.ticks.push(ticks);
    D.heights.push(high.map(mid));
    D.born.push(T.born);
    D.starved.push(T.starved);
    D.eaten.push(T.eaten);
    D.kept.push([...T.kept]);
    D.own.push(T.own);
    D.mouth.push(mid(B.map((m) => m.mouth)));
    D.adult.push(mid(B.map((m) => m.adult)));
    D.oil.push(oil);
    D.loose.push(tank.matter() - oil);
    if (!B.length && !empty) empty = day;
    if (day === FORK && onFork) onFork();
  }
  return JSON.stringify({ arm, seed, copy, source: SOURCE, deno: Deno.version.deno, rehearsal: REHEARSAL, from, to: END, fork: FORK, window: WINDOW, height: H, day: DAY, empty, hash: tank.hash(), ...extra, ...D });
}

function run(arm: string, seed: number) {
  const A = ARMS[arm];
  const T = tallyOf();
  const tank: Tank = world(seed, { arm: A.arm, bud: false, sink: A.sink, founders: [{ genome: { ...FOUNDER }, count: 160 }], probe: probeOf(T) });
  // The tank's line carries the hash it had when the copy was taken, and the
  // copy's line the same, so the two can be matched.
  const mark: { forkHash?: string } = {};
  let copy: { tank: Tank; T: Tally } | null = null;
  const line = follow(tank, T, arm, seed, false, 0, mark, () => {
    const mine = tallyOf();
    mark.forkHash = tank.hash();
    copy = { tank: tank.fork(0, { mutate: false, probe: probeOf(mine) }), T: mine };
  });
  const c = copy as { tank: Tank; T: Tally } | null;
  if (!c || !mark.forkHash) throw Error("No copy was taken");
  console.log(line);
  console.log(follow(c.tank, c.T, arm, seed, true, FORK, { forkHash: mark.forkHash }));
}

if (import.meta.main) {
  // A rehearsal's jobs carry the flag, so each one reads the same sizes.
  if (ARGS[0] === "--list") for (const job of JOBS) for (const seed of SEEDS) console.log((REHEARSAL ? "--rehearsal " : "") + job + " " + seed);
  else {
    const [job, seed] = ARGS;
    if (!JOBS.includes(job) || !(+seed > 0)) throw Error("Give an arm (" + JOBS.join(", ") + ") and a seed");
    run(job, +seed);
  }
}
