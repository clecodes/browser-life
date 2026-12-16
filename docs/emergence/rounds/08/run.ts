// Round 8 panel. One job per line of `--list`.
//   deno run --no-lock --allow-read docs/emergence/rounds/08/run.ts --list
//   deno run --no-lock --allow-read --allow-env docs/emergence/rounds/08/run.ts mouth 801
//   node docs/emergence/tools/panel.mjs docs/emergence/rounds/08/run.ts docs/emergence/rounds/08/panel.jsonl
//   node docs/emergence/tools/panel.mjs docs/emergence/rounds/08/run.ts out.jsonl "" --rehearsal
// Every job grows the same Bask tank from its seed to day FORK, marks two
// lines of descent, takes one copy with the arm's stop on mutation, and
// prints one line for that copy from the day after FORK to day END. Rules
// and measures: PLAN.md, written first.
import { FOUNDER, feeding, fits, width, world, type Body, type Genome, type Probe } from "../../../../apps/lab/src/emergence/r08/model.ts";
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
export const SEEDS = set("seeds", Array.from({ length: 8 }, (_, i) => 801 + i));
export const FORK = set("fork", 150); // the day the lines are marked and the copy taken
export const END = set("end", 550); // the copies stop here
export const WINDOW = set("window", 100); // days in a window of counts
export const EVERY = set("every", 50); // days between censuses of mouths and adult sizes
// What each arm stops from the day after FORK. `fixed` are the inherited
// numbers that do not mutate; `within` is the mark of the only line they are
// stopped in (1 the eaters' line, 2 the rest; 0 everyone).
export const ARMS: Record<string, { mutate: boolean; fixed: (keyof Genome)[]; within: number }> = {
  live: { mutate: true, fixed: [], within: 0 },
  stop: { mutate: false, fixed: [], within: 0 },
  size: { mutate: true, fixed: ["adult"], within: 0 },
  mouth: { mutate: true, fixed: ["mouth"], within: 0 },
  both: { mutate: true, fixed: ["adult", "mouth"], within: 0 },
  "size-eaters": { mutate: true, fixed: ["adult"], within: 1 },
  "size-rest": { mutate: true, fixed: ["adult"], within: 2 },
  "mouth-eaters": { mutate: true, fixed: ["mouth"], within: 1 },
  "mouth-rest": { mutate: true, fixed: ["mouth"], within: 2 },
};
export const JOBS = Object.keys(ARMS);

// Whether a body's grown gape lets a unit particle slip out: such a mouth
// takes only bodies. This is read from inherited numbers alone.
export const wide = (g: Genome) => feeding(g) > 32;
// The oil a body has itself kept since birth, leaving out what it kept from
// swallowing its own newborns: that was its own oil.
export const kept = (m: Body) => m.life[0] + m.life[1] + m.life[2] + m.life[3] - m.own;
// A grown body is one that has divided. Its class, as in round 7: 1 a
// light-catcher, more than four fifths from light; 2 a middle eater and 3 a
// wide eater, at least a fifth from bodies other than its own newborns;
// 0 neither, or fewer than 8 units kept, or not grown.
export const klass = (m: Body) => {
  const all = kept(m);
  if (!m.kids || all < 8) return 0;
  return 5 * (m.life[3] - m.own) >= all ? (wide(m) ? 3 : 2) : 5 * m.life[2] > 4 * all ? 1 : 0;
};
export const CAP = 255; // newborns and swallowed bodies are counted by their units of oil; one larger than this stops the job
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

// What a copy's probe counts, by line of descent (index 0 the eaters' line,
// 1 the rest). All but the histograms are emptied each day; the histograms
// are emptied when a window of counts opens.
type Tally = {
  born: number[]; // newborns
  ate: number[][]; // bodies swallowed, an eater's own newborns included: [eater's line][the swallowed body's line]
  starved: number[];
  eaten: number[]; // bodies swallowed, their own parents' meals included, by the swallowed body's line
  flesh: number[]; // oil kept from bodies not the eater's own newborns: [0 by eaters wide by inheritance, 1 by others]
  kept: number[][]; // oil kept: [line][bloom, scrap, light, bodies]
  own: number[]; // of the oil kept from bodies, what parents kept from their own newborns
  young: number[][]; // newborns in the open window by oil at birth: [0 wide by inheritance, 1 not]
  meals: number[]; // bodies not their own newborns swallowed by bodies wide by inheritance in the open window, by units
  biting: boolean; // whether the meal being swallowed is the eater's own newborn
};
const tallyOf = (): Tally => ({
  born: [0, 0],
  ate: [
    [0, 0],
    [0, 0],
  ],
  starved: [0, 0],
  eaten: [0, 0],
  flesh: [0, 0],
  kept: [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  own: [0, 0],
  young: [new Array(CAP + 1).fill(0), new Array(CAP + 1).fill(0)],
  meals: new Array(CAP + 1).fill(0),
  biting: false,
});
const probeOf = (T: Tally): Probe => ({
  // A bite is reported before the meal is swallowed and its oil kept.
  bite(b, kind, _at, amount, victim) {
    T.biting = false;
    if (kind !== "flesh" || !victim) return;
    T.eaten[victim.tag - 1]++;
    T.ate[b.tag - 1][victim.tag - 1]++;
    T.biting = victim.parent === b.id;
    if (T.biting) return;
    if (amount > CAP) throw Error("A meal of " + amount + " units");
    if (wide(b)) T.meals[amount]++;
  },
  fed(b, food, units) {
    T.kept[b.tag - 1][food] += units;
    if (food === 3 && T.biting) T.own[b.tag - 1] += units;
    if (food === 3 && !T.biting) T.flesh[wide(b) ? 0 : 1] += units;
  },
  birth(_p, child) {
    T.born[child.tag - 1]++;
    if (child.oil > CAP) throw Error("A newborn of " + child.oil + " units");
    T.young[wide(child) ? 0 : 1][child.oil]++;
  },
  death(b, cause) {
    if (cause === "starved") T.starved[b.tag - 1]++;
  },
});

type Tank = ReturnType<typeof world>;
function grow(arm: string, seed: number) {
  const A = ARMS[arm];
  const base: Tank = world(seed, { arm: "bask", bud: false, founders: [{ genome: { ...FOUNDER }, count: 160 }] });
  for (let day = 1; day <= FORK; day++) {
    for (let i = 0; i < DAY; i++) base.step();
    base.check();
  }
  // The two lines: bodies whose inherited numbers give a grown mouth too wide
  // to hold a particle on the fork day, and everyone else. Children inherit
  // the mark whatever their own numbers come to be.
  const born = base.bodies as Body[];
  base.mark(new Set(born.filter((m) => wide(m)).map((m) => m.id)), 1);
  base.mark(new Set(born.filter((m) => !wide(m)).map((m) => m.id)), 2);
  const marked = [born.filter((m) => m.tag === 1).length, born.filter((m) => m.tag === 2).length];
  // The marks against other ways of drawing the line, on the fork day: by
  // line, bodies with an inherited mouth of 11 or 12 sixteenths; and bodies
  // in each class by diet (none, light-catcher, middle eater, wide eater).
  const cross = [1, 2].map((l) => {
    const mine = born.filter((m) => m.tag === l);
    return { mouth11: mine.filter((m) => m.mouth >= 11).length, classes: [0, 1, 2, 3].map((k) => mine.filter((m) => klass(m) === k).length) };
  });
  // The grown gape of the median body of the eaters' line on the fork day:
  // one fixed yardstick for whether a body fits a wide mouth. -1 where the
  // line has no bodies.
  const yard = mid(born.filter((m) => m.tag === 1).map((m) => feeding(m)));
  const forkHash = base.hash();
  const T = tallyOf();
  const tank: Tank = base.fork(0, { mutate: A.mutate, fixed: A.fixed, within: A.within, probe: probeOf(T) });

  const pair = <V>(f: () => V) => [f(), f()];
  const D = {
    n: [] as number[][], // bodies, by line
    inherit: [] as number[][], // bodies wide by inheritance, by line
    ways: [] as number[][][], // by line: grown light-catchers, middle eaters, wide eaters, and grown bodies with 8 units kept
    born: [] as number[][],
    ate: [] as number[][][],
    starved: [] as number[][],
    eaten: [] as number[][],
    flesh: [] as number[][],
    kept: [] as number[][][],
    own: [] as number[][],
    mouth: [] as number[][], // median mouth, by line
    adult: [] as number[][], // median adult size, by line
    gape: [] as number[], // median grown gape of bodies wide by inheritance, whatever their line
    prey: [] as number[][], // living bodies not wide by inheritance, as they are today, against the yardstick mouth: too narrow for it, fitting it, too wide for it; -1 each where the seed has no yardstick
    sizes: [] as number[], // median oil of living bodies not wide by inheritance
    top: [] as number[], // bodies in the top tenth of the water
    oil: [] as number[], // oil in bodies
    loose: [] as number[], // units of matter not in a body
  };
  const held: Record<string, { mouths: number[][]; adults: number[][] }> = {};
  const windows: Record<string, { young: number[][]; meals: number[] }> = {};
  let empty = 0;
  let before = marked;
  for (let day = FORK + 1; day <= END; day++) {
    if ((day - FORK - 1) % WINDOW === 0) for (const v of [...T.young, T.meals]) v.fill(0);
    for (const v of [T.born, ...T.ate, T.starved, T.eaten, T.flesh, ...T.kept, T.own]) v.fill(0);
    for (let i = 0; i < DAY; i++) tank.step();
    tank.check();
    const B = tank.bodies as Body[];
    const n = [0, 0],
      inherit = [0, 0],
      ways = pair(() => [0, 0, 0, 0]),
      mouths = pair(() => [] as number[]),
      adults = pair(() => [] as number[]),
      gapes: number[] = [];
    let top = 0,
      oil = 0;
    for (const m of B) {
      const l = m.tag - 1;
      n[l]++;
      if (wide(m)) (inherit[l]++, gapes.push(feeding(m)));
      const k = klass(m);
      if (k) ways[l][k - 1]++;
      if (m.kids && kept(m) >= 8) ways[l][3]++;
      mouths[l].push(m.mouth);
      adults[l].push(m.adult);
      oil += m.oil;
      if (10 * m.y >= 9 * H) top++;
    }
    D.n.push(n);
    D.inherit.push(inherit);
    D.ways.push(ways);
    D.born.push([...T.born]);
    D.ate.push(T.ate.map((v) => [...v]));
    D.starved.push([...T.starved]);
    D.eaten.push([...T.eaten]);
    D.flesh.push([...T.flesh]);
    // The day's births and deaths account for every body, line by line.
    for (const l of [0, 1]) if (n[l] !== before[l] + T.born[l] - T.starved[l] - T.eaten[l]) throw Error("Bodies of line " + (l + 1) + " do not add up on day " + day);
    before = n;
    D.kept.push(T.kept.map((v) => [...v]));
    D.own.push([...T.own]);
    D.mouth.push(mouths.map(mid));
    D.adult.push(adults.map(mid));
    const g = mid(gapes);
    D.gape.push(g);
    const others = B.filter((m) => !wide(m));
    const fit = others.filter((m) => fits(yard, width(m.oil))).length,
      large = others.filter((m) => width(m.oil) > yard).length;
    D.prey.push(yard < 0 ? [-1, -1, -1] : [others.length - fit - large, fit, large]);
    D.sizes.push(mid(others.map((m) => m.oil)));
    D.top.push(top);
    D.oil.push(oil);
    D.loose.push(tank.matter() - oil);
    if (day % EVERY === 0 || day === END) {
      const h = pair(() => new Array(12).fill(0) as number[]);
      for (const m of B) h[m.tag - 1][m.mouth - 1]++;
      // Adult sizes: a tenth, a quarter, the median, three quarters and nine tenths of the way up.
      const five = (a: number[]) => {
        const s = [...a].sort((x, y) => x - y);
        const rank = (p: number) => s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? -1;
        return [rank(0.1), rank(0.25), mid(s), rank(0.75), rank(0.9)];
      };
      held[day] = { mouths: h, adults: adults.map(five) };
    }
    if ((day - FORK) % WINDOW === 0) windows[day] = { young: T.young.map((v) => [...v]), meals: [...T.meals] };
    if (!B.length && !empty) empty = day;
  }
  console.log(
    JSON.stringify({ arm, seed, source: SOURCE, deno: Deno.version.deno, rehearsal: REHEARSAL, from: FORK, to: END, window: WINDOW, forkHash, marked, cross, yard, empty, held, windows, hash: tank.hash(), ...D }),
  );
}

if (import.meta.main) {
  // A rehearsal's jobs carry the flag, so each one reads the same sizes.
  if (ARGS[0] === "--list") for (const job of JOBS) for (const seed of SEEDS) console.log((REHEARSAL ? "--rehearsal " : "") + job + " " + seed);
  else {
    const [job, seed] = ARGS;
    if (!JOBS.includes(job) || !(+seed > 0)) throw Error("Give an arm (" + JOBS.join(", ") + ") and a seed");
    grow(job, +seed);
  }
}
