// Round 3 panel. One job per line of `--list`.
//   deno run --no-lock docs/emergence/rounds/03/run.ts --list
//   deno run --no-lock docs/emergence/rounds/03/run.ts panel gape 301
//   deno run --no-lock docs/emergence/rounds/03/run.ts lime 321
// Normally run through docs/emergence/tools/panel.mjs. A job prints one
// "panel" or "lime" line and, where the tank can be tested, one "fork" line
// per fork. Rules: PLAN.md, written before this file.
import {
  ARMS,
  feeding,
  world,
  type Arm,
  type Body,
  type Genome,
} from "../../../../apps/lab/src/emergence/r03/model.ts";
import {
  lime,
  quota,
  type Body as LimeBody,
} from "../../../../apps/lab/src/emergence/r02/model.ts";
import { DAY, H, L, W, key } from "../../../../apps/lab/src/tidepool/water.ts";

export { ARMS };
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
export const SEEDS = set("seeds", Array.from({ length: 12 }, (_, i) => 301 + i));
export const LIME_SEEDS = set("limeSeeds", Array.from({ length: 12 }, (_, i) => 321 + i));
export const DAYS = set("days", 200);
export const FROM = set("from", 150); // first day of the scored window
export const LISTS = set("lists", [150, 175, 200]); // days on which every genome is listed
export const TESTED: Arm[] = ["gape", "slip-3"];
export const ENOUGH = set("enough", 20); // bodies of each type a Gape tank needs to be forked
export const LIME_ENOUGH = set("limeEnough", 40);
export const KEEP = 8; // survivors of the type made rare
export const FORK_DAYS = set("forkDays", 60);
export const SALTS = [1, 2, 3];

// A type is read from the two inherited numbers. 0: sipper, a particle never
// slips from it. 1: marginal gulper. 2: clear gulper, a quarter past the line.
export const LINE = (arm: Arm) => (arm === "slip-3" ? 48 : 32);
export const CLEAR = (arm: Arm) => (arm === "slip-3" ? 60 : 40);
export const typeOf = (g: Genome, arm: Arm) => {
  const f = feeding(g);
  return f <= LINE(arm) ? 0 : f <= CLEAR(arm) ? 1 : 2;
};
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
const median = (v: number[]) => {
  if (!v.length) return -1;
  const s = [...v].sort((a, b) => a - b);
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
};
const fix = (x: number, d = 3) => +x.toFixed(d);
const grid = () => [0, 1, 2].map(() => [0, 0, 0]);
// The experimenter's own order of bodies, apart from the water's chance.
const order = <B extends { id: number }>(list: B[], stream: number, n: number) =>
  [...list].sort((a, b) => key(stream, n, a.id) - key(stream, n, b.id) || a.id - b.id);

interface Fork<B> {
  bodies: B[];
  step(): void;
  check(): void;
  hash(): string;
  mark(ids: Set<number>, tag: number): void;
}
// One fork of a tank, with mutation as the tank has it. `focal` is the group
// made rare (0 or 1). Removal is a death in place: the body's own flag is
// set and the world's rule turns it into scraps where it was.
//   rare: all but KEEP of the focal group die; the survivors are marked 1 and
//         nothing else is marked.
//   sham: bodies die in the experimenter's random order, whatever their
//         group, until at least `match` oil is released; then the focal
//         group is marked 1 and the other 2.
// The mark is inherited. Counted at days 0, 10, ... : bodies by mark (0, 1,
// 2) and by the group they are in now. `dying` is told who dies, before the
// first tick; `afterFirst` runs once the first tick has swept them.
function rarity<B extends { id: number; oil: number; dead: 0 | 1 | 2; tag: number }>(
  f: Fork<B>,
  group: (m: B) => number,
  focal: number,
  kind: "rare" | "sham",
  stream: number,
  days: number,
  match: number,
  parent: string, // the hash of the tank this fork was copied from
  hooks: { dying?: (list: B[]) => void; afterFirst?: () => void } = {},
) {
  const mine = f.bodies.filter((m) => group(m) === focal);
  let dying: B[];
  if (kind === "rare") dying = order(mine, stream, 1).slice(KEEP);
  else {
    dying = [];
    let oil = 0;
    for (const m of order(f.bodies, stream, 3)) {
      if (oil >= match) break;
      dying.push(m);
      oil += m.oil;
    }
  }
  hooks.dying?.(dying);
  let released = 0;
  const byGroup = [0, 0];
  for (const m of dying) {
    released += m.oil;
    byGroup[group(m)]++;
    m.dead = 1;
  }
  const alive = f.bodies.filter((m) => !m.dead);
  f.mark(new Set(alive.filter((m) => group(m) === focal).map((m) => m.id)), 1);
  if (kind === "sham") f.mark(new Set(alive.filter((m) => group(m) !== focal).map((m) => m.id)), 2);
  const count = () => {
    // count[mark][group]
    const c = [0, 1, 2].map(() => [0, 0]);
    for (const m of f.bodies) if (!m.dead) c[m.tag][group(m)]++;
    return c;
  };
  const track = [count()];
  for (let day = 1; day <= days; day++) {
    for (let i = 0; i < DAY; i++) {
      f.step();
      if (day === 1 && i === 0) hooks.afterFirst?.();
    }
    f.check();
    if (day % 10 === 0 || day === days) track.push(count());
  }
  return { rehearsal: REHEARSAL, parent, days, removed: dying.length, removedByGroup: byGroup, released, track, hash: f.hash() };
}

function panel(arm: Arm, seed: number, days = DAYS, forkDays = FORK_DAYS) {
  const type = (g: Genome) => typeOf(g, arm);
  // Ledgers over the whole run and over the scored window.
  const births = { all: grid(), window: grid() }, // [parent type][child type]
    swallows = { all: grid(), window: grid() }, // [eater type][eaten type]
    swallowed = { all: grid(), window: grid() }, // the same, in oil
    deaths = { all: [0, 1, 2].map(() => [0, 0]), window: [0, 1, 2].map(() => [0, 0]) }, // [type][starved, eaten]
    particles = { all: [0, 0, 0], window: [0, 0, 0] }; // particles taken, by type
  // Added after the first look through the glass, before the panel: where in
  // the water column bodies of each type are, and where swallows happen. Seven
  // layers, sand to surface.
  const layer = (y: number) => Math.min(6, Math.floor((7 * y) / H));
  const swallowsAt = [0, 0, 0, 0, 0, 0, 0];
  const first = { swallow: -1, gulper: -1, clear: -1 };
  // Bodies alive by type, kept by the probes and checked against every census.
  const alive = [0, 0, 0];
  // Times a gulper was born into a tank that held no living gulper, the first
  // origin included. The living are looked up at the birth itself: a gulper
  // swallowed earlier in the same tick is already gone.
  let founded = 0,
    stillborn = 0,
    scored = false,
    newTick = -1,
    newGulpers = 0,
    // The widest feeding gape of any body that ever lived in this tank. A
    // hungry body's mouth is never wider than its feeding gape, so if this
    // stays at or under the slipping width, no particle ever slipped.
    widest = 0;
  const tank = world(seed, {
    arm,
    probe: {
      bite(b, kind, _at, amount, victim) {
        if (kind === "flesh") {
          if (first.swallow < 0) first.swallow = tank.t;
          if (scored) swallowsAt[layer(b.y)]++;
          for (const led of scored ? [swallows.all, swallows.window] : [swallows.all]) led[type(b)][type(victim!)]++;
          for (const led of scored ? [swallowed.all, swallowed.window] : [swallowed.all]) led[type(b)][type(victim!)] += amount;
        } else {
          particles.all[type(b)]++;
          if (scored) particles.window[type(b)]++;
        }
      },
      birth(parent: Body, child: Body) {
        const p = type(parent),
          c = type(child);
        births.all[p][c]++;
        if (scored) births.window[p][c]++;
        if (c > 0 && first.gulper < 0) first.gulper = tank.t;
        if (c > 1 && first.clear < 0) first.clear = tank.t;
        if (c > 0) {
          if (tank.t !== newTick) {
            newTick = tank.t;
            newGulpers = 0;
          }
          if (!newGulpers && !tank.bodies.some((m) => !m.dead && type(m) > 0)) founded++;
          if (!child.dead) newGulpers++;
        }
        if (child.dead) stillborn++;
        widest = Math.max(widest, feeding(child));
        alive[c]++;
      },
      death(b, cause) {
        const k = type(b);
        alive[k]--;
        deaths.all[k][+(cause === "eaten")]++;
        if (scored) deaths.window[k][+(cause === "eaten")]++;
      },
    },
  });
  for (const m of tank.bodies) {
    alive[type(m)]++;
    widest = Math.max(widest, feeding(m));
  }
  const daily: number[][] = [],
    series = [],
    lists: Record<number, Record<string, number>> = {},
    layers: Record<number, number[][]> = {},
    medians: Record<number, number[]> = {};
  let extinct = -1;
  // A tank that dies out is still censused on every later day, as empty.
  for (let day = 1; day <= days; day++) {
    scored = day >= FROM;
    for (let i = 0; i < DAY && extinct < 0; i++) {
      tank.step();
      if (!tank.bodies.length) extinct = tank.t;
    }
    tank.check();
    const b = tank.bodies;
    const now = [0, 0, 0];
    for (const m of b) now[type(m)]++;
    if (now.join() !== alive.join()) throw Error("The probes lost count of the living: " + now + " against " + alive);
    daily.push(now);
    if (day % 10 === 0 || day === days)
      series.push({
        day,
        bodies: b.length,
        types: now,
        adult: fix(mean(b.map((m) => m.adult)), 2),
        mouth: fix(mean(b.map((m) => m.mouth)), 2),
        pace: fix(mean(b.map((m) => m.pace)), 2),
        feeding: fix(mean(b.map(feeding)), 2),
        // Mean height of each type, 0 at the sand and 1 at the surface.
        height: [0, 1, 2].map((k) => fix(mean(b.filter((m) => type(m) === k).map((m) => m.y / H)))),
        oil: b.reduce((s, m) => s + m.oil, 0),
        motes: tank.motes.length,
        plants: tank.sites.reduce((s, p) => s + p.mass, 0),
      });
    if (LISTS.includes(day) || day === days) {
      const list: Record<string, number> = {};
      for (const m of b) list[m.adult + "," + m.mouth] = (list[m.adult + "," + m.mouth] ?? 0) + 1;
      lists[day] = list;
      layers[day] = [0, 1, 2].map((k) => {
        const c = [0, 0, 0, 0, 0, 0, 0];
        for (const m of b) if (type(m) === k) c[layer(m.y)]++;
        return c;
      });
      // Median adult size of each type; -1 where there is none.
      medians[day] = [0, 1, 2].map((k) => median(b.filter((m) => type(m) === k).map((m) => m.adult)));
    }
  }
  const alive200 = extinct < 0;
  const last = daily[daily.length - 1] ?? [0, 0, 0];
  const testable = alive200 && TESTED.includes(arm) && last[0] >= ENOUGH && last[1] + last[2] >= ENOUGH;
  console.log(
    JSON.stringify({
      job: "panel",
      rehearsal: REHEARSAL,
      arm,
      seed,
      days,
      from: FROM,
      enough: ENOUGH,
      extinct,
      testable,
      daily,
      series,
      lists,
      layers,
      swallowsAt,
      medians,
      births,
      swallows,
      swallowed,
      deaths,
      particles,
      first,
      founded,
      stillborn,
      widest,
      totalBirths: tank.births,
      totalDeaths: tank.deaths,
      generation: fix(mean(tank.bodies.map((m) => m.gen)), 1),
      hash: tank.hash(),
    }),
  );
  if (!testable) return;
  // Sipper against gulper, marginal and clear together.
  const group = (m: Body) => +(type(m) > 0);
  const at = tank.hash();
  for (const focal of [0, 1])
    for (const salt of SALTS) {
      const stream = key(seed ^ 0xc011, focal + 1, salt);
      let match = 0;
      for (const kind of ["rare", "sham"] as const) {
        const r = rarity(tank.fork(salt), group, focal, kind, stream, forkDays, match, at);
        if (kind === "rare") match = r.released;
        console.log(JSON.stringify({ job: "fork", world: "gape", arm, seed, focal: focal ? "gulper" : "sipper", kind, salt, ...r }));
      }
    }
}

// The fair test on Lime. Frozen model, arm lime-1. A type is what the recipe
// calls for: no bone (0), or some (1).
function limeJob(seed: number, days = DAYS, forkDays = FORK_DAYS) {
  const group = (m: LimeBody) => +(quota(m) > 0);
  const tank = lime(seed, { arm: "lime-1" });
  for (let i = 0; i < days * DAY && tank.bodies.length; i++) tank.step();
  tank.check();
  const count = [0, 0];
  for (const m of tank.bodies) count[group(m)]++;
  const testable = count[0] >= LIME_ENOUGH && count[1] >= LIME_ENOUGH;
  console.log(JSON.stringify({ job: "lime", rehearsal: REHEARSAL, arm: "lime-1", seed, days, enough: LIME_ENOUGH, count, testable, hash: tank.hash() }));
  if (!testable) return;
  const at = tank.hash();
  for (const salt of SALTS) {
    // The bony type made rare. The same bodies die in both forks: the order
    // comes from the experimenter's stream, which the two share.
    const stream = key(seed ^ 0xc011, 2, salt);
    const inPlace = rarity(tank.fork(salt), group, 1, "rare", stream, forkDays, 0, at);
    console.log(JSON.stringify({ job: "fork", world: "lime", seed, focal: "bony", kind: "in place", salt, ...inPlace }));
    // On the sand: the same deaths in the same tick, so every grain and every
    // later body has the number it has in the other fork and every chance
    // draw is the same. Once that tick has turned the dead into grit where
    // they were, those very grains are lifted and put down across the sand,
    // at the places round 2's cull would have used. Nothing else differs.
    const mine = new Set<number>(),
      grains = new Map<number, [number, number]>(); // grit id -> [body id, index]
    const f = tank.fork(salt, {
      probe: {
        death(b: LimeBody) {
          // The sweep hands out the next numbers to this body's grains.
          if (mine.has(b.id)) for (let j = 0; j < b.bone; j++) grains.set(f.state.serial + 1 + j, [b.id, j]);
        },
      },
    });
    let moved = 0;
    const onSand = rarity(f, group, 1, "rare", stream, forkDays, 0, at, {
      dying: (list) => list.forEach((m) => mine.add(m.id)),
      afterFirst() {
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
        f.check();
      },
    });
    if (onSand.removed !== inPlace.removed || onSand.released !== inPlace.released) throw Error("The two bony forks removed different bodies");
    console.log(JSON.stringify({ job: "fork", world: "lime", seed, focal: "bony", kind: "on sand", salt, moved, ...onSand }));
    const sham = rarity(tank.fork(salt), group, 1, "sham", stream, forkDays, inPlace.released, at);
    console.log(JSON.stringify({ job: "fork", world: "lime", seed, focal: "bony", kind: "sham", salt, ...sham }));
    // The boneless type made rare, in place, with its sham.
    const other = key(seed ^ 0xc011, 1, salt);
    const rare = rarity(tank.fork(salt), group, 0, "rare", other, forkDays, 0, at);
    console.log(JSON.stringify({ job: "fork", world: "lime", seed, focal: "boneless", kind: "in place", salt, ...rare }));
    const sham0 = rarity(tank.fork(salt), group, 0, "sham", other, forkDays, rare.released, at);
    console.log(JSON.stringify({ job: "fork", world: "lime", seed, focal: "boneless", kind: "sham", salt, ...sham0 }));
  }
}

if (import.meta.main) {
  const [job, a, b, c, d] = Deno.args;
  if (job === "--list") {
    for (const arm of ARMS) for (const seed of SEEDS) console.log("panel " + arm + " " + seed);
    for (const seed of LIME_SEEDS) console.log("lime " + seed);
  } else if (job === "panel") panel(a as Arm, +b, c ? +c : DAYS, d ? +d : FORK_DAYS);
  else if (job === "lime") limeJob(+a, b ? +b : DAYS, c ? +c : FORK_DAYS);
  else throw Error("Unknown job");
}
