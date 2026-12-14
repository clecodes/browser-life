// Round 7 panel. One job per line of `--list`.
//   deno run --no-lock --allow-read docs/emergence/rounds/07/run.ts --list
//   deno run --no-lock --allow-read docs/emergence/rounds/07/run.ts bud 701
//   node docs/emergence/tools/panel.mjs docs/emergence/rounds/07/run.ts docs/emergence/rounds/07/panel.jsonl
//   node docs/emergence/tools/panel.mjs docs/emergence/rounds/07/run.ts out.jsonl "" --rehearsal
// Every job prints two lines: the tank, and its copy from day FORK run on to
// day COPY with mutation off (the arm's name with `-frozen`). Rules and
// measures: PLAN.md, written first.
import { FOUNDER, feeding, world, type Body, type Genome, type Probe } from "../../../../apps/lab/src/emergence/r07/model.ts";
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
export const SEEDS = set("seeds", Array.from({ length: 8 }, (_, i) => 701 + i));
export const DAYS = set("days", 800); // the tanks stop here
export const FORK = set("fork", 150); // the day the copies are taken
export const COPY = set("copy", 550); // the copies stop here
export const WINDOW = set("window", 100); // days in a window of counts
export const JOBS = ["bud", "half", "low", "narrow"] as const;
// Founders: `bud` and `half` have round 6's founder. `low` and `narrow` have
// a mouth of 6, too narrow to swallow anything at any size they live at;
// `low`'s take an eighth of the parent at division. The split can change in
// `bud` and `low` and never does in `half` and `narrow`.
export const FOUNDERS: Record<(typeof JOBS)[number], { mouth: number; share: number; bud: boolean }> = {
  bud: { mouth: FOUNDER.mouth, share: 8, bud: true },
  half: { mouth: FOUNDER.mouth, share: 8, bud: false },
  low: { mouth: 6, share: 2, bud: true },
  narrow: { mouth: 6, share: 8, bud: false },
};
export const EVERY = REHEARSAL ? 10 : 100; // days between samples of mouths and adult sizes

// Whether a body's grown gape lets a unit particle slip out: such a mouth
// takes only bodies, and bodies of more than 8 units among them.
export const wide = (g: Genome) => feeding(g) > 32;
// The oil a body has itself kept since birth (handed to no one), leaving
// out what it kept from swallowing its own newborns: that was its own oil.
export const kept = (m: Body) => m.life[0] + m.life[1] + m.life[2] + m.life[3] - m.own;
// A grown body is one that has divided. Its class, read from that oil:
// 1 a light-catcher, more than four fifths from light; 2 a middle eater and
// 3 a wide eater, at least a fifth from bodies other than its own newborns;
// 0 neither, or fewer than 8 units kept, or not grown.
export const klass = (m: Body) => {
  const all = kept(m);
  if (!m.kids || all < 8) return 0;
  return 5 * (m.life[3] - m.own) >= all ? (wide(m) ? 3 : 2) : 5 * m.life[2] > 4 * all ? 1 : 0;
};
// What became of a body that had never divided: 0 its parent swallowed it,
// 1 another body did, 2 it starved, 3 it divided.
export const FATES = ["swallowed by its parent", "swallowed by another", "starved", "divided"] as const;
// Size classes of a body, in units of oil: 1, 2 to 3, 4 to 7, 8 to 15, 16 or more.
export const size = (oil: number) => (oil < 2 ? 0 : oil < 4 ? 1 : oil < 8 ? 2 : oil < 16 ? 3 : 4);
export const CAP = 127; // sizes of swallowed bodies are counted up to this many units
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

// What a tank's probe counts. All but `meals` and `young` are emptied each
// day; `meals` is emptied when a window of counts opens; `young` lives as
// long as the tank and is copied with it.
type Tally = {
  born: number[]; // newborns by size
  ate: number[][]; // bodies swallowed, by whether the eater's grown gape is over 32, and the size of the body
  starved: number[]; // bodies starved, by size
  kept: number[]; // oil kept, by source: bloom, scrap, light, bodies
  own: number; // of the oil kept from bodies, what parents kept from their own newborns
  fate: number[][]; // bodies that had never divided, by size at birth and by what became of them (FATES)
  age: number[][]; // the sum of their ages in ticks when it did
  meals: number[][]; // bodies not their own newborns swallowed by grown eaters in the open window: [gape over 32][units, up to CAP]
  young: Map<number, number[]>; // every living body that has never divided and was born in the tank: [size at birth, tick of birth]
  biting: boolean; // whether the meal being swallowed is the eater's own newborn
};
const five = () => [0, 0, 0, 0, 0];
const tallyOf = (young = new Map<number, number[]>()): Tally => ({
  born: five(),
  ate: [five(), five()],
  starved: five(),
  kept: [0, 0, 0, 0],
  own: 0,
  fate: five().map(() => [0, 0, 0, 0]),
  age: five().map(() => [0, 0, 0, 0]),
  meals: [new Array(CAP + 1).fill(0), new Array(CAP + 1).fill(0)],
  young,
  biting: false,
});
const probeOf = (T: Tally, now: () => number): Probe => {
  const settle = (id: number, fate: number) => {
    const y = T.young.get(id);
    if (!y) return;
    T.young.delete(id);
    T.fate[y[0]][fate]++;
    T.age[y[0]][fate] += now() - y[1];
  };
  return {
    // A bite is reported before the meal is swallowed and its oil kept.
    bite(b, kind, _at, amount, victim) {
      T.biting = false;
      if (kind !== "flesh" || !victim) return;
      const w = +wide(b);
      const mine = victim.parent === b.id;
      T.ate[w][size(amount)]++;
      T.biting = mine;
      if (b.kids && !mine) T.meals[w][Math.min(CAP, amount)]++;
      settle(victim.id, mine ? 0 : 1);
    },
    fed(_b, food, units) {
      T.kept[food] += units;
      if (food === 3 && T.biting) T.own += units;
    },
    birth(p, child) {
      T.born[size(child.oil)]++;
      T.young.set(child.id, [size(child.oil), now()]);
      if (p.kids === 1) settle(p.id, 3);
    },
    death(b, cause) {
      if (cause !== "starved") return;
      T.starved[size(b.oil)]++;
      settle(b.id, 2);
    },
  };
};

type Tank = ReturnType<typeof world>;
// Runs one tank from the day after `from` to `to` and returns its line.
// `ends` are the last days of the windows of counts this tank has.
function follow(tank: Tank, T: Tally, name: string, seed: number, from: number, to: number, ends: number[], onFork?: () => void) {
  const D = {
    n: [] as number[], // bodies
    grown: [] as number[], // bodies that have divided
    ways: [] as number[][], // grown light-catchers, middle eaters, wide eaters, and grown bodies with 8 units kept
    share: [] as number[][], // bodies holding each share, 1 to 8
    gshare: [] as number[][], // grown bodies holding each share
    mock: [] as number[][], // bodies holding each value of the number that does nothing
    own: [] as number[], // oil parents kept from their own newborns today
    fate: [] as number[][][],
    age: [] as number[][][],
    waiting: [] as number[][], // living bodies born in the tank that have never divided, by size at birth
    born: [] as number[][],
    ate: [] as number[][][],
    starved: [] as number[][],
    kept: [] as number[][],
    top: [] as number[], // bodies in the top tenth of the water
    mouth: [] as number[][], // median mouth of each class (light-catcher, middle eater, wide eater)
    adult: [] as number[][], // median adult size of each class
    oil: [] as number[], // oil in bodies
    loose: [] as number[], // units of matter not in a body
  };
  const held: Record<string, { mouths: number[]; adults: number[]; ups: number[] }> = {};
  const meals: Record<string, number[][]> = {};
  let empty = 0;
  for (let day = from + 1; day <= to; day++) {
    if (ends.some((e) => day === e - WINDOW + 1)) for (const v of T.meals) v.fill(0);
    for (const v of [T.born, T.ate[0], T.ate[1], T.starved, T.kept, ...T.fate, ...T.age]) v.fill(0);
    T.own = 0;
    for (let i = 0; i < DAY; i++) tank.step();
    tank.check();
    const B = tank.bodies as Body[];
    const ways = [0, 0, 0, 0],
      share = [0, 0, 0, 0, 0, 0, 0, 0],
      gshare = [0, 0, 0, 0, 0, 0, 0, 0],
      mock = [0, 0, 0, 0, 0, 0, 0, 0],
      mouths: number[][] = [[], [], []],
      adults: number[][] = [[], [], []];
    let grown = 0,
      top = 0,
      oil = 0;
    for (const m of B) {
      const k = klass(m);
      if (m.kids) grown++;
      if (k) (ways[k - 1]++, mouths[k - 1].push(m.mouth), adults[k - 1].push(m.adult));
      if (m.kids && kept(m) >= 8) ways[3]++;
      share[m.share - 1]++;
      mock[m.mock - 1]++;
      if (m.kids) gshare[m.share - 1]++;
      oil += m.oil;
      if (10 * m.y >= 9 * H) top++;
    }
    D.n.push(B.length);
    D.grown.push(grown);
    D.ways.push(ways);
    D.share.push(share);
    D.gshare.push(gshare);
    D.mock.push(mock);
    D.own.push(T.own);
    D.fate.push(T.fate.map((v) => [...v]));
    D.age.push(T.age.map((v) => [...v]));
    const waiting = five();
    for (const y of T.young.values()) waiting[y[0]]++;
    D.waiting.push(waiting);
    D.born.push([...T.born]);
    D.ate.push([[...T.ate[0]], [...T.ate[1]]]);
    D.starved.push([...T.starved]);
    D.kept.push([...T.kept]);
    D.top.push(top);
    D.mouth.push(mouths.map(mid));
    D.adult.push(adults.map(mid));
    D.oil.push(oil);
    D.loose.push(tank.matter() - oil);
    if (day % EVERY === 0 || day === to) {
      const h = new Array(12).fill(0);
      for (const m of B) h[m.mouth - 1]++;
      const a = B.map((m) => m.adult).sort((x, y) => x - y);
      // Adult sizes: the value a tenth, a quarter, three quarters and nine
      // tenths of the way up the sorted list, with the median in the middle.
      const rank = (p: number) => a[Math.min(a.length - 1, Math.floor(a.length * p))] ?? 0;
      held[day] = { mouths: h, adults: [rank(0.1), rank(0.25), mid(a), rank(0.75), rank(0.9)], ups: [mid(B.map((m) => m.up))] };
    }
    if (ends.includes(day)) meals[day] = [[...T.meals[0]], [...T.meals[1]]];
    if (day === FORK && onFork) onFork();
    // An empty tank is run and checked to its last day like any other, so
    // every seed has a row for every day and a copy.
    if (!B.length && !empty) empty = day;
  }
  return JSON.stringify({ arm: name, seed, source: SOURCE, deno: Deno.version.deno, rehearsal: REHEARSAL, from, to, window: WINDOW, empty, held, meals, hash: tank.hash(), ...D });
}

function grow(job: (typeof JOBS)[number], seed: number) {
  const F = FOUNDERS[job];
  const T = tallyOf();
  const tank: Tank = world(seed, {
    arm: "bask",
    bud: F.bud,
    founders: [{ genome: { ...FOUNDER, mouth: F.mouth, share: F.share, mock: F.share }, count: 160 }],
    probe: probeOf(T, () => tank.t),
  });
  let copy: { tank: Tank; T: Tally } | null = null;
  const line = follow(tank, T, job, seed, 0, DAYS, [COPY, DAYS], () => {
    // The copy counts for itself from the day it is taken, and starts with
    // the tank's record of which bodies have yet to divide.
    const mine = tallyOf(new Map([...T.young].map(([id, y]) => [id, [...y]])));
    const fork: Tank = tank.fork(0, { mutate: false, probe: probeOf(mine, () => fork.t) });
    copy = { tank: fork, T: mine };
  });
  console.log(line);
  const c = copy as { tank: Tank; T: Tally } | null;
  if (c) console.log(follow(c.tank, c.T, job + "-frozen", seed, FORK, COPY, [COPY]));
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
