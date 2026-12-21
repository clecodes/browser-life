// The pair arm's look: the mirror arm's runner (../01/run.ts) with one other arm
// and the same seeds, so its lines read beside that panel's. One job per line of `--list`.
//   deno run --no-lock --allow-read docs/emergence/next/02/run.ts --list
//   deno run --no-lock --allow-read --allow-env docs/emergence/next/02/run.ts pair 1101
//   node docs/emergence/tools/panel.mjs docs/emergence/next/02/run.ts docs/emergence/next/02/panel.jsonl
//   node docs/emergence/tools/panel.mjs docs/emergence/next/02/run.ts out.jsonl "" --rehearsal
// Round 10's runner, with the arms of this experiment, fresh seeds, and
// three counts more (`strays`, `unlike`, `wander`). Every job grows one tank of Kin's world from its
// seed to day END, takes one copy of the tank on day FORK with mutation
// off, which also runs to day END, and prints two lines: the tank, and the
// copy. Intent and measures: NOTE.md.
import { FOUNDER, PARTICLE, SLIP, feeding, type Body, type Genome, type Probe } from "../../../../apps/lab/src/emergence/r10/model.ts";
import { ARMS, tankOf } from "../../../../apps/lab/src/emergence/n02/arms.ts";
import { way } from "../../../../apps/lab/src/emergence/r10/ways.ts";
import { DAY } from "../../../../apps/lab/src/tidepool/water.ts";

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
export const SEEDS = set("seeds", Array.from({ length: 8 }, (_, i) => 1101 + i));
export const FORK = set("fork", 300); // the day the copy is taken
export const END = set("end", 550);
export const WINDOW = set("window", 100); // the days at the end over which the counts are made
// The oil at and above which a grown body is called large for "size alone".
export const LARGE = 20;
// The arms are the page's own: apps/lab/src/emergence/n02/arms.ts.
export { ARMS, DAY };
export const JOBS = Object.keys(ARMS);

// Whether a body's inherited mouth and dividing size leave it a gape too
// wide to hold a particle when grown.
export const wide = (g: Genome) => feeding(g) > PARTICLE * SLIP;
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
  kills: number; // bodies swallowed that were not the eater's own young
  kept: number[]; // oil kept, by source: particles, scraps, light, bodies
  own: number; // of the oil kept from bodies, what parents kept from their own young
  biting: boolean; // whether the meal being swallowed is the eater's own young
  // For each living body, its parent's way of living at the moment of its
  // birth (1 a hunter, 3 a sipper, 0 under 8 units kept). Founders have none.
  parent: Map<number, number>;
  leaked: number; // children born that day with a held number that is not the founders'
  unlike: number; // children born that day that differ from their parent in any inherited number
};
const tallyOf = (parent = new Map<number, number>()): Tally => ({ born: 0, starved: 0, eaten: 0, kills: 0, kept: [0, 0, 0, 0], own: 0, biting: false, parent, leaked: 0, unlike: 0 });
const NUMBERS = Object.keys(FOUNDER) as (keyof Genome)[];
// The founders' inherited numbers in an arm, and the ones it holds still.
const startOf = (arm: string): Genome => ({ ...FOUNDER, mouth: ARMS[arm].mouth });
const probeOf = (T: Tally, arm: string): Probe => ({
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
  // The model has already counted this division, so the parent is grown.
  birth(p, child) {
    T.born++;
    T.parent.set(child.id, way(p));
    const start = startOf(arm);
    if (ARMS[arm].fixed.some((name) => child[name] !== start[name])) T.leaked++;
    if (NUMBERS.some((name) => child[name] !== p[name])) T.unlike++;
  },
  death(b, cause) {
    T.parent.delete(b.id);
    if (cause === "starved") T.starved++;
  },
});

type Tank = ReturnType<typeof tankOf>;
// Runs a tank from the day after `from` to day END, a day at a time, and
// returns its line. `onFork` is called at the end of day FORK.
function follow(tank: Tank, T: Tally, arm: string, seed: number, copy: boolean, from: number, extra: Record<string, unknown>, onFork?: () => void) {
  const D = {
    n: [] as number[], // bodies
    ways: [] as number[][], // grown bodies with 8 units kept: hunters, sippers, mixed
    wide: [] as number[][], // of those hunters and of those sippers, how many are wide by inheritance
    size: [] as number[][], // hunters holding LARGE oil or more; sippers holding less
    kills: [] as number[], // bodies swallowed that day that were not the eater's own young
    ticks: [] as number[], // living bodies summed over the day's ticks, each counted before the tick: DAY of these is one body-day
    born: [] as number[],
    starved: [] as number[],
    eaten: [] as number[],
    kept: [] as number[][], // oil kept that day by source: particles, scraps, light, bodies
    own: [] as number[],
    mouth: [] as number[], // median mouth
    adult: [] as number[], // median dividing size
    // Bodies alive at the day's end carrying a number the arm holds still
    // that is not the founders', and children born that day carrying one
    // (so a body that is born and dies within a day is still seen). In an
    // arm that holds nothing this is 0 by definition; in the others
    // anything but 0 means the stop leaked.
    strays: [] as number[],
    // Children born that day that differ from their parent in any inherited
    // number. In a copy, where nothing mutates, this must be 0.
    unlike: [] as number[],
    // Bodies alive at the day's end whose mouth is not the founders'.
    wander: [] as number[],
  };
  const held = ARMS[arm].fixed;
  const start = startOf(arm);
  let empty = 0,
    firstTen = 0;
  let before = (tank.bodies as Body[]).length;
  for (let day = from + 1; day <= END; day++) {
    T.born = T.starved = T.eaten = T.kills = T.own = T.leaked = T.unlike = 0;
    T.kept.fill(0);
    let ticks = 0;
    for (let i = 0; i < DAY; i++) {
      ticks += tank.bodies.length;
      tank.step();
    }
    tank.check();
    const B = tank.bodies as Body[];
    const ways = [0, 0, 0],
      wides = [0, 0],
      size = [0, 0];
    for (const m of B) {
      const k = way(m);
      if (k === 1) (ways[0]++, wide(m) && wides[0]++, m.oil >= LARGE && size[0]++);
      else if (k === 3) (ways[1]++, wide(m) && wides[1]++, m.oil < LARGE && size[1]++);
      else if (k === 4) ways[2]++;
    }
    // The day's births and deaths account for every body.
    if (B.length !== before + T.born - T.starved - T.eaten) throw Error("Bodies do not add up on day " + day);
    before = B.length;
    D.n.push(B.length);
    D.ways.push(ways);
    D.wide.push(wides);
    D.size.push(size);
    D.kills.push(T.kills);
    D.ticks.push(ticks);
    D.born.push(T.born);
    D.starved.push(T.starved);
    D.eaten.push(T.eaten);
    D.kept.push([...T.kept]);
    D.own.push(T.own);
    D.mouth.push(mid(B.map((m) => m.mouth)));
    D.adult.push(mid(B.map((m) => m.adult)));
    D.strays.push(B.filter((m) => held.some((name) => m[name] !== start[name])).length + T.leaked);
    D.unlike.push(T.unlike);
    D.wander.push(B.filter((m) => m.mouth !== start.mouth).length);
    if (!B.length && !empty) empty = day;
    if (!firstTen && ways[0] >= 10) firstTen = day;
    if (day === FORK && onFork) onFork();
  }
  // The last day, body by body.
  const B = tank.bodies as Body[];
  const hunters = B.filter((m) => way(m) === 1),
    sippers = B.filter((m) => way(m) === 3);
  const last = {
    mouths: Array.from({ length: 12 }, (_, i) => B.filter((m) => m.mouth === i + 1).length), // bodies with each mouth, 1 to 12
    hunters: [mid(hunters.map((m) => m.mouth)), mid(hunters.map((m) => m.adult))], // median mouth and dividing size; -1 for none
    sippers: [mid(sippers.map((m) => m.mouth)), mid(sippers.map((m) => m.adult))],
    lines: [new Set(B.map((m) => m.founder)).size, new Set(hunters.map((m) => m.founder)).size], // founders with a living descendant; founders with a living hunter descendant
    // Parentage: hunters whose parent was a hunter when it bore them, hunters
    // whose parent was a hunter or a sipper then, and the same two for sippers.
    parents: [hunters.filter((m) => T.parent.get(m.id) === 1).length, hunters.filter((m) => T.parent.get(m.id)).length, sippers.filter((m) => T.parent.get(m.id) === 1).length, sippers.filter((m) => T.parent.get(m.id)).length],
  };
  return JSON.stringify({ arm, seed, copy, source: SOURCE, deno: Deno.version.deno, rehearsal: REHEARSAL, from, to: END, fork: FORK, window: WINDOW, day: DAY, large: LARGE, empty, firstTen, hash: tank.hash(), ...extra, ...last, ...D });
}

function run(arm: string, seed: number) {
  const A = ARMS[arm];
  const T = tallyOf();
  const tank: Tank = tankOf(seed, arm, probeOf(T, arm));
  // The tank's line carries the hash it had when the copy was taken, and the
  // copy's line the same, so the two can be matched.
  const mark: { forkHash?: string } = {};
  let copy: { tank: Tank; T: Tally } | null = null;
  const line = follow(
    tank,
    T,
    arm,
    seed,
    false,
    0,
    mark,
    A.copy
      ? () => {
          const mine = tallyOf(new Map(T.parent));
          mark.forkHash = tank.hash();
          copy = { tank: tank.fork(0, { mutate: false, probe: probeOf(mine, arm) }), T: mine };
        }
      : undefined,
  );
  console.log(line);
  if (!A.copy) return;
  const c = copy as { tank: Tank; T: Tally } | null;
  if (!c || !mark.forkHash) throw Error("No copy was taken");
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
