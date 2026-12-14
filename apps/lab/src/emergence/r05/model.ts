// Round 5 · Cling. Veer's world with one rule added: a mouth can take hold
// of a body far too wide for it to swallow, ride on it and tear mouthfuls
// from it. One more inherited number, `hold`, says how readily a body takes
// hold and how long it stays. With `hold` at 0 this is Veer, body for body
// (apps/lab/test/emergence-r05.test.ts).
// Rules in prose: docs/emergence/rounds/05/PLAN.md. Round 3's steering rule
// and the side arms of round 4 are gone from this file.
// All state is integer and lives in one object so a tank can be copied.
import {
  H,
  L,
  N,
  W,
  X,
  Z,
  cell,
  clip,
  cos,
  currents,
  key,
  sin,
  sky,
  water,
  type Point,
  type Water,
} from "../../tidepool/water.ts";

export type Arm =
  | "cling" // hold and bite
  | "nip" // bite once where a cling body would take hold; never attached
  | "ride" // hold, and no mouthful is ever taken
  | "shadow" // `hold` inherited and mutating, read by nothing: Veer
  | "scramble" // cling, but a newborn takes its `hold` from any living body
  | "any" // cling, but anything too wide to swallow can be held
  | "weed" // cling, and a leaf can be held and bitten as a wide body can
  | "spare" // a fork made after the panel: cling, but a large-mouthed body cannot be held
  | "shield"; // the same fork's other half: cling, but a small-mouthed body cannot be held
export const ARMS: Arm[] = ["cling", "nip", "ride", "shadow", "scramble", "any", "weed"];
// Two arms added after the panel had run (rounds/05/FORK.md), to ask whose
// being held costs a tank its large-mouthed form. They are kept out of ARMS
// so that the panel's arms, their order and their hashes stand as they ran.
export const FORKS: Arm[] = ["spare", "shield"];
// A thing slips out of a mouth more than this many times its width.
export const SLIP = 2;
// The width of a one-unit particle, in the units widths are counted in.
export const PARTICLE = 16;
// `bite` is a mouthful torn from a living body.
export type Food = "bloom" | "scrap" | "leaf" | "flesh" | "bite";
export const FOODS: Food[] = ["bloom", "scrap", "leaf", "flesh", "bite"];
// What a body has kept in its life, by where it came from.
export const SOURCES = ["particles", "bodies", "bites", "leaves"] as const;
const SOURCE: Record<Food, number> = { bloom: 0, scrap: 0, flesh: 1, bite: 2, leaf: 3 };
export interface Genome {
  adult: number; // oil at which the body divides
  pace: number; // the most its tail can push
  mark: number; // read by nothing
  mouth: number; // gape as a share of the body's width, in 16ths
  // Steering weights, each from -8 to 8: how hard to swim toward (+) or
  // away from (-) what is sensed.
  food: number; // loose particles
  small: number; // bodies narrower than this one (in `plain`: all other bodies)
  large: number; // bodies wider than this one (in `plain`: read by nothing)
  up: number; // which way is up
  roam: number; // a slowly turning heading of its own, 0 to 8
  // How readily it takes hold of something far too wide to swallow, and how
  // long it stays: a chance in 8, each time.
  hold: number;
}
export const WEIGHTS = ["food", "small", "large", "up", "roam"] as const;
// A founder can take a particle at every size it lives at: its gape runs
// from 17 at 4 oil to 26 at 15. It follows food and roams, and takes no
// notice of bodies or of up.
export const FOUNDER: Genome = { adult: 16, pace: 4, mark: 32, mouth: 11, food: 6, small: 0, large: 0, up: 0, roam: 4, hold: 0 };
export const RANGE: Record<keyof Genome, [number, number, number]> = {
  // lowest, highest, mutational step
  adult: [8, 120, 2],
  pace: [1, 8, 1],
  mark: [0, 63, 1],
  // A mouth is never wider than three quarters of its body.
  mouth: [1, 12, 1],
  food: [-8, 8, 1],
  small: [-8, 8, 1],
  large: [-8, 8, 1],
  up: [-8, 8, 1],
  roam: [0, 8, 1],
  hold: [0, 8, 1],
};
export type Site = Point & {
  id: number;
  mass: number;
  capacity: number;
  height: number;
};
export type Mote = Point & {
  id: number;
  kind: "bloom" | "scrap" | "ash";
  oil: number; // units of matter
  born: number;
  settled: number;
  gone: boolean;
};
export type Body = Point &
  Genome & {
    id: number;
    parent: number;
    founder: number;
    born: number;
    gen: number;
    vx: number;
    vy: number;
    vz: number;
    heading: number;
    oil: number;
    rest: number;
    target: number;
    meals: number;
    lastMeal: number;
    lastFood: (Point & { kind: Food; amount: number }) | null;
    ate: [number, number, number, number, number]; // recent matter by origin
    pitch: number; // where bites come from, above (+) or below (-)
    swum: number; // recent thrust
    work: number; // thrust averaged over about half a day, times 256
    tag: number; // set by an experimenter, handed to children, read by nothing
    dead: 0 | 1 | 2 | 3; // alive, starved, eaten, bitten below what it needs
    // Holding. grip: 0 nothing, 1 a body, 2 a leaf. `holds` is the id of what
    // is held, and the offset is where the holder sits against it.
    grip: 0 | 1 | 2;
    holds: number;
    ox: number;
    oy: number;
    oz: number;
    since: number; // the tick this hold began
    nips: number; // mouthfuls taken in this hold
    // What this body's own steering would have burnt while it held, in
    // 65536ths of a unit.
    saved: number;
    kept: [number, number, number, number]; // oil kept in its life, by SOURCES
    // Worked out again every tick, and read within it: how many bodies hold
    // this one, and their oil.
    riders: number;
  };
export interface Probe {
  // A meal, reported once the eater has digested it: `amount` is what was
  // taken, and the eater's lifetime counts already include what it kept.
  bite?(b: Body, kind: Food, at: Point, amount: number, victim?: Body): void;
  // A hold begins, on a body or on a leaf. In `nip` nothing is ever held.
  hold?(b: Body, on: Body | Site): void;
  // A hold ends. `host` is the body held, if it is still in the tank.
  release?(b: Body, why: "let go" | "host gone" | "holder gone", host?: Body): void;
  birth?(parent: Body, child: Body): void;
  death?(b: Body, cause: "starved" | "eaten" | "drained"): void;
  // The thrust a body chose this tick, before buoyancy and currents.
  move?(b: Body, tx: number, ty: number, tz: number): void;
}
export interface Options {
  arm?: Arm;
  founders?: { genome: Genome; count: number }[];
  mutate?: boolean;
  probe?: Probe;
}
// Everything that decides the next tick.
export interface State {
  seed: number;
  stream: number; // every chance draw in the water is keyed on this
  arm: Arm;
  mutate: boolean;
  bite: boolean; // whether a mouthful is taken from what is touched or held
  grips: boolean; // whether a body stays attached
  line: number; // a body can be held if wider than this many gapes
  leaves: boolean; // whether a leaf can be held and bitten
  scramble: boolean; // whether `hold` comes from any living body and not the parent
  exempt: 0 | 1 | 2; // who cannot be held: 0 nobody, 1 large-mouthed bodies, 2 small-mouthed bodies
  t: number;
  serial: number;
  sediment: number;
  growth: number;
  burns: number;
  lost: number;
  births: number;
  deaths: number;
  field: Water;
  sites: Site[];
  bodies: Body[];
  motes: Mote[];
}

// Shared constants. None of them names a species, a depth or a diet.
export const LEAF = 2; // hardness of a leaf tip
export const ROOT = 50; // half of every plant is stem that cannot be bitten off
const SENSE = 512; // one water cell
const REST = 10; // ticks to handle one unit bitten
const LIFT = 16; // buoyant drift of a body made only of oil
const ACC = 6; // largest change of speed per tick
const SETTLE = 150; // ticks a particle lies on the sand
const FRESH = 12; // ticks before a scrap can be eaten
const BASAL = 34; // burn chance per unit of mass^(3/4), out of 65536
const ORIGIN = 174;
// Steering by weights. A thing at distance d pulls with strength 65536 / d
// per unit of its matter. A weighted pull is divided by these to give thrust.
const FOOD_SCALE = 128;
const BODY_SCALE = 2048;
const round = Math.round;
const floorY = 70,
  ceilY = H - 70,
  marginX = 180,
  marginZ = 140;

// Integer power tables, so that no engine's pow() can change a replay.
const MAX = 400;
function root(n: number, k: number) {
  // largest r with r^k <= n
  let lo = 0,
    hi = 1 << 20;
  while (lo < hi) {
    const mid = Math.floor((lo + hi + 1) / 2);
    let p = 1;
    for (let i = 0; i < k && p <= n; i++) p *= mid;
    if (p <= n) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
const cbrt16 = new Int32Array(MAX + 1); // 16 * m^(1/3)
const area16 = new Int32Array(MAX + 1); // 16 * m^(2/3)
const power16 = new Int32Array(MAX + 1); // 16 * m^(3/4)
for (let m = 0; m <= MAX; m++) {
  cbrt16[m] = root(m * 4096, 3);
  area16[m] = root(m * m * 4096, 3);
  power16[m] = root(m * m * m * 65536, 4);
}
// A mouth reaches in proportion to body length. A tail pushes in proportion
// to the length of the flesh that drives it.
export const reach = (mass: number) => (70 * cbrt16[Math.min(MAX, mass)]) >> 4;
export const stride = (oil: number, pace: number) =>
  (pace * cbrt16[Math.min(MAX, oil)] * 38) >> 8;
// A body's width is the cube root of its oil, in 16ths of a particle's width.
export const width = (oil: number) => cbrt16[Math.min(MAX, Math.max(0, oil))];
// Its gape is an inherited share of that width. It grows and shrinks with
// the body.
export const gape = (oil: number, mouth: number) => (width(oil) * mouth) >> 4;
// A mouthful: as much oil as a thing just as wide as the gape would contain,
// in whole units. A gape narrower than one particle contains none.
const mouthfuls = new Int32Array(cbrt16[MAX] + 2);
for (let g = 0, n = 0; g < mouthfuls.length; g++) {
  while (n < MAX && cbrt16[n + 1] <= g) n++;
  mouthfuls[g] = n;
}
export const mouthful = (g: number) => mouthfuls[Math.min(mouthfuls.length - 1, Math.max(0, g))];
// The one test of what a mouth can take: the thing fits, and is not so small
// that it slips out.
export const fits = (g: number, w: number) => w <= g && w * SLIP >= g;
// The widest mouth a body ever feeds with: it divides on reaching `adult`.
export const feeding = (g: Genome) => gape(g.adult - 1, g.mouth);
// A body cannot burn its own structure: below this much oil it dies.
export const need = (adult: number) => adult >> 2;

function tip(s: Site) {
  s.y = round((s.height * (s.mass + 20)) / (s.capacity + 20));
}

function found(seed: number, options: Options): State {
  const arm = options.arm ?? "cling";
  const S: State = {
    seed,
    stream: seed,
    arm,
    mutate: options.mutate ?? true,
    bite: arm !== "ride" && arm !== "shadow",
    grips: arm !== "nip" && arm !== "shadow",
    line: arm === "any" ? 1 : SLIP,
    leaves: arm === "weed",
    scramble: arm === "scramble",
    exempt: arm === "spare" ? 1 : arm === "shield" ? 2 : 0,
    t: 0,
    serial: 0,
    sediment: 0,
    growth: 0,
    burns: 0,
    lost: 0,
    births: 0,
    deaths: 0,
    field: water(),
    sites: [],
    bodies: [],
    motes: [],
  };
  // The planting is Shallows' own: taller banks along the back glass.
  for (let row = 0; row < 3; row++)
    for (let j = 0; j < 10; j++) {
      const id = ++S.serial;
      const r = key(seed, 0, id);
      const f = 0.06 + (j + 0.5) * 0.088 + ((r & 31) - 15) / 900;
      const bank = Math.abs(f - 0.5) * 2;
      const height =
        (0.11 + (2 - row) * 0.065 + bank * bank * (0.55 - row * 0.11)) *
        (0.86 + ((r >>> 5) & 31) / 115);
      const s: Site = {
        id,
        x: round(f * W),
        y: 0,
        z: round((0.15 + row * 0.34) * L) + ((r >>> 10) & 511) - 256,
        height: round(H * Math.min(0.68, height)),
        capacity: 100,
        mass: 78 + ((r >>> 20) % 21),
      };
      tip(s);
      S.sites.push(s);
    }
  return S;
}

export function world(seed: number, options: Options = {}) {
  const S = found(seed, options);
  const tank = run(S, options.probe ?? {});
  // Founders are identical unless an experiment plants other genomes. Every
  // founder starts the same distance from starving, and founders are placed
  // until 1,600 units of oil are spent. Whatever is left of that starts as
  // drifting bloom, so every arm begins with the same fresh matter.
  const founders = options.founders ?? [{ genome: FOUNDER, count: 160 }];
  let spare = 1600,
    index = 0;
  place: for (const { genome, count } of founders)
    for (let j = 0; j < count; j++, index++) {
      const r = key(seed, 1, index),
        q = key(seed, 2, index);
      const oil = need(genome.adult) + 6;
      if (oil > spare) break place;
      spare -= oil;
      S.bodies.push(
        tank.make(genome, ((r & 8191) * W) / 8192, (((r >>> 13) & 1023) * H) / 1024, ((q & 4095) * L) / 4096, oil),
      );
    }
  S.sediment = 2600;
  for (let j = 0; j < 120 + spare; j++) {
    const r = key(seed, 3, j);
    tank.emit("bloom", ((r & 4095) * W) / 4096, (((r >>> 12) & 1023) * H) / 1024, ((r >>> 22) * L) / 1024);
  }
  tank.begin(true);
  return tank;
}

function run(S: State, probe: Probe) {
  const { arm, seed, sites } = S;
  let field = S.field;
  let total = 0,
    fresh0 = 0;

  function make(g: Genome, x: number, y: number, z: number, oil: number, parent?: Body): Body {
    const id = ++S.serial;
    const r = key(S.stream, S.t, id);
    return {
      adult: g.adult,
      pace: g.pace,
      mark: g.mark,
      mouth: g.mouth,
      food: g.food,
      small: g.small,
      large: g.large,
      up: g.up,
      roam: g.roam,
      hold: g.hold,
      id,
      parent: parent?.id ?? 0,
      founder: parent?.founder ?? id,
      born: S.t,
      gen: parent ? parent.gen + 1 : 0,
      x: clip(round(x), marginX, W - marginX),
      y: clip(round(y), floorY, ceilY),
      z: clip(round(z), marginZ, L - marginZ),
      vx: 0,
      vy: 0,
      vz: 0,
      heading: r % 360,
      oil,
      rest: S.t + REST,
      target: -1,
      meals: 0,
      lastMeal: -1,
      lastFood: null,
      ate: parent
        ? (parent.ate.map((v) => v >> 1) as Body["ate"])
        : [0, 0, 0, 0, 0],
      pitch: parent?.pitch ?? 0,
      swum: parent?.swum ?? 0,
      work: parent?.work ?? 0,
      tag: parent?.tag ?? 0,
      dead: 0,
      grip: 0,
      holds: 0,
      ox: 0,
      oy: 0,
      oz: 0,
      since: 0,
      nips: 0,
      saved: 0,
      kept: [0, 0, 0, 0],
      riders: 0,
    };
  }
  function emit(kind: Mote["kind"], x: number, y: number, z: number, oil = 1) {
    S.motes.push({
      id: ++S.serial,
      kind,
      oil,
      born: S.t,
      settled: -1,
      gone: false,
      x: clip(round(x), 0, W - 1),
      y: clip(round(y), 0, H - 1),
      z: clip(round(z), 0, L - 1),
    });
  }

  function refresh() {
    field.drag.fill(0);
    field.shade.fill(0);
    for (const s of sites) {
      const i = cell(s);
      field.shade[i] += s.mass * 2;
      field.drag[i] += s.mass;
    }
    currents(field, ORIGIN + S.t, "ocean");
  }

  // Sunlight turns spent sediment into fresh matter, in proportion to the
  // plant that catches it, stem included. Half of what a plant makes stays as
  // leaf. The other half, and everything a full plant makes, leaves the tip
  // as a particle.
  function grow() {
    for (const s of sites) {
      const r = key(S.stream, S.t, s.id);
      if (S.sediment && (r & 0x3fffff) < field.light[cell(s)] * s.mass * 18) {
        S.sediment--;
        S.growth++;
        if (s.mass < s.capacity && (r >>> 22) & 1) s.mass++;
        else emit("bloom", s.x, s.y + 90, s.z);
      }
      tip(s);
    }
  }
  function drift() {
    const t = S.t,
      motes = S.motes;
    let n = 0;
    for (const p of motes) {
      if (p.gone) continue;
      const i = cell(p),
        r = key(S.stream, t, p.id);
      const floating = p.kind === "bloom" && t - p.born < 94;
      const sink = floating ? -14 : p.kind === "bloom" ? 5 : 12;
      p.x = clip(p.x + (field.u[i] >> 1) + (r & 7) - 3, 0, W - 1);
      p.z = clip(p.z + (field.w[i] >> 1) + ((r >>> 4) & 7) - 3, 0, L - 1);
      p.y = clip(p.y + round(field.v[i] / 5) - sink, 0, H - 1);
      // The clock on a particle runs only while it lies on the sand.
      if (p.y > 0) p.settled = -1;
      else if (p.settled === -1) p.settled = t;
      // Whatever lies on the sand long enough is mineralised.
      if (p.settled >= 0 && t - p.settled >= SETTLE) {
        S.sediment += p.oil;
        if (p.kind !== "ash") S.lost += p.oil;
        continue;
      }
      motes[n++] = p;
    }
    motes.length = n;
  }

  // Buckets on the water cells. A body senses its own cell and the 26 around it.
  const moteHead = new Int32Array(N),
    bodyHead = new Int32Array(N),
    scent = new Int32Array(N),
    leafScent = new Int32Array(N);
  let moteNext = new Int32Array(1024),
    bodyNext = new Int32Array(1024);
  const tipsIn: Site[][] = Array.from({ length: N }, () => []);
  const byId = new Map<number, Body>();
  // Who is holding on to whom, rebuilt each tick and added to as holds form.
  const ridersOf = new Map<number, Body[]>();
  const siteById = new Map<number, Site>(sites.map((s) => [s.id, s]));
  function bucket() {
    const { motes, bodies } = S;
    moteHead.fill(-1);
    bodyHead.fill(-1);
    scent.fill(0);
    leafScent.fill(0);
    if (moteNext.length < motes.length) moteNext = new Int32Array(motes.length * 2);
    if (bodyNext.length < bodies.length) bodyNext = new Int32Array(bodies.length * 2);
    for (let i = 0; i < motes.length; i++) {
      const p = motes[i];
      if (p.kind === "ash") continue;
      const c = cell(p);
      moteNext[i] = moteHead[c];
      moteHead[c] = i;
      scent[c] += p.oil;
    }
    byId.clear();
    ridersOf.clear();
    for (let i = 0; i < bodies.length; i++) {
      const m = bodies[i];
      const c = cell(m);
      bodyNext[i] = bodyHead[c];
      bodyHead[c] = i;
      byId.set(m.id, m);
      m.riders = 0;
    }
    for (const m of bodies) {
      if (m.grip !== 1) continue;
      const host = byId.get(m.holds);
      if (!host) continue;
      host.riders++;
      const list = ridersOf.get(host.id);
      if (list) list.push(m);
      else ridersOf.set(host.id, [m]);
    }
    for (const list of tipsIn) list.length = 0;
    for (const s of sites) {
      const c = cell(s);
      tipsIn[c].push(s);
      if (s.mass > ROOT) leafScent[c] += s.mass - ROOT;
    }
  }

  // A body with its adult oil is full. It eats again once it has divided.
  const hungry = (m: Body) => m.oil < m.adult;
  // The oil of the bodies holding on to `m` as the tank stands at this moment
  // of the tick. A rider that has died, let go or been swallowed since the
  // tick began is not carried, and one that has fed weighs what it weighs now.
  function carried(m: Body) {
    const list = ridersOf.get(m.id);
    let sum = 0;
    if (list) for (const q of list) if (!q.dead && q.grip === 1 && q.holds === m.id) sum += q.oil;
    return sum;
  }
  function held(m: Body) {
    const list = ridersOf.get(m.id);
    if (list) for (const q of list) if (!q.dead && q.grip === 1 && q.holds === m.id) return true;
    return false;
  }

  type Kind = Food;
  type Found = { what: Mote | Site | Body | undefined; kind: Kind; d: number };
  const seen: Found = { what: undefined, kind: "bloom", d: 0 };
  // The nearest thing this body is able to bite, within one cell's reach.
  function seek(m: Body) {
    const { motes, bodies, t } = S;
    const cx = m.x >> 9,
      cy = m.y >> 9,
      cz = m.z >> 9;
    let best = SENSE * SENSE + 1,
      what: Found["what"],
      kind: Kind = "bloom";
    const food = hungry(m),
      g = gape(m.oil, m.mouth),
      // Where particles are one width, one test covers them all.
      loose = food && fits(g, PARTICLE),
      prey = food;
    for (let dy = -1; dy <= 1; dy++) {
      const y = cy + dy;
      if (y < 0 || y >= 7) continue;
      for (let dz = -1; dz <= 1; dz++) {
        const z = cz + dz;
        if (z < 0 || z >= Z) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const x = cx + dx;
          if (x < 0 || x >= X) continue;
          const c = x + X * (z + Z * y);
          if (loose)
            for (let i = moteHead[c]; i >= 0; i = moteNext[i]) {
              const p = motes[i];
              if (p.gone || (p.kind === "scrap" && t - p.born < FRESH)) continue;
              const ax = p.x - m.x,
                ay = p.y - m.y,
                az = p.z - m.z;
              const d = ax * ax + ay * ay + az * az;
              if (d < best || (d === best && what && p.id < what.id)) {
                best = d;
                what = p;
                kind = p.kind as Food;
              }
            }
          if (prey)
            for (let i = bodyHead[c]; i >= 0; i = bodyNext[i]) {
              const q = bodies[i];
              // It fits the mouth and is not small enough to slip out.
              if (q.dead || q === m || !fits(g, width(q.oil))) continue;
              const ax = q.x - m.x,
                ay = q.y - m.y,
                az = q.z - m.z;
              const d = ax * ax + ay * ay + az * az;
              if (d < best || (d === best && what && q.id < what.id)) {
                best = d;
                what = q;
                kind = "flesh";
              }
            }
        }
      }
    }
    seen.what = what;
    seen.kind = kind;
    seen.d = best;
    return what;
  }
  // Each unit of a meal has one chance in four of passing straight through
  // and leaving as a scrap.
  function swallow(m: Body, kind: Food, units: number) {
    let kept = 0;
    for (let j = 0; j < units; j++) {
      if ((key(S.stream ^ 0xa5, S.t, m.id * 512 + j) & 3) === 0) emit("scrap", m.x, m.y, m.z);
      else kept++;
    }
    m.oil += kept;
    m.kept[SOURCE[kind]] += kept;
    const k = FOODS.indexOf(kind);
    m.ate[k] += kept;
    if (m.ate[0] + m.ate[1] + m.ate[2] + m.ate[3] + m.ate[4] > 64)
      for (let i = 0; i < 5; i++) m.ate[i] >>= 1;
  }
  // `most` is the mouthful, where what is bitten is not taken whole.
  function eat(m: Body, what: Mote | Site | Body, kind: Kind, most = 1) {
    const t = S.t;
    let amount = 1;
    if (kind === "leaf" && (what as Site).mass <= ROOT) return;
    // Where the food was when it was bitten. A cropped leaf tip drops.
    const at = { x: what.x, y: what.y, z: what.z };
    if (kind === "leaf") {
      const s = what as Site;
      amount = Math.min(most, s.mass - ROOT);
      const from = cell(s);
      leafScent[from] -= s.mass - ROOT;
      s.mass -= amount;
      tip(s);
      const to = cell(s);
      if (to !== from) {
        tipsIn[from].splice(tipsIn[from].indexOf(s), 1);
        tipsIn[to].push(s);
      }
      leafScent[to] += s.mass - ROOT;
    } else if (kind === "bite") {
      // A mouthful torn from a living body. A body left with less than it
      // needs dies at once, and what is left of it is carrion.
      const q = what as Body;
      amount = Math.min(most, q.oil);
      q.oil -= amount;
      if (q.oil < need(q.adult) && !q.dead) q.dead = 3;
    } else if (kind === "flesh") {
      // Swallowed whole. Nothing of it is left to release when it is cleared.
      const q = what as Body;
      amount = q.oil;
      q.oil = 0;
      q.dead = 2;
    } else {
      const p = what as Mote;
      amount = p.oil;
      p.gone = true;
      scent[cell(p)] -= p.oil;
    }
    m.lastFood = { ...at, kind, amount };
    m.lastMeal = t;
    m.meals++;
    // A mouthful takes time in proportion to its size.
    m.rest = t + REST * amount;
    m.target = -1;
    m.pitch += (clip(at.y - m.y, -256, 256) - m.pitch) >> 3;
    swallow(m, kind, amount);
    probe.bite?.(m, kind, at, amount, kind === "flesh" || kind === "bite" ? (what as Body) : undefined);
  }

  const want = { x: 0, y: 0, z: 0 };
  // What a body senses within one cell's distance: the pull of loose
  // particles, of narrower bodies and of wider ones. Each thing pulls toward
  // itself in proportion to its matter over its distance. Every term is
  // rounded toward zero. A thing at the body's own position pulls nowhere.
  // Bodies act in turn within a tick: a body senses the tank as it stands
  // when its turn comes, so a particle or body swallowed earlier in the tick
  // is not sensed, and nobody has yet moved.
  const pull = new Float64Array(9);
  function sense(m: Body) {
    const { motes, bodies } = S;
    const cx = m.x >> 9,
      cy = m.y >> 9,
      cz = m.z >> 9,
      mine = width(m.oil);
    pull.fill(0);
    for (let dy = -1; dy <= 1; dy++) {
      const y = cy + dy;
      if (y < 0 || y >= 7) continue;
      for (let dz = -1; dz <= 1; dz++) {
        const z = cz + dz;
        if (z < 0 || z >= Z) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const x = cx + dx;
          if (x < 0 || x >= X) continue;
          const c = x + X * (z + Z * y);
          for (let i = moteHead[c]; i >= 0; i = moteNext[i]) {
            const p = motes[i];
            if (p.gone) continue;
            const ax = p.x - m.x,
              ay = p.y - m.y,
              az = p.z - m.z;
            const d = ax * ax + ay * ay + az * az;
            if (d > SENSE * SENSE || d === 0) continue;
            const k = p.oil * 65536;
            pull[0] += Math.trunc((ax * k) / d);
            pull[1] += Math.trunc((ay * k) / d);
            pull[2] += Math.trunc((az * k) / d);
          }
          for (let i = bodyHead[c]; i >= 0; i = bodyNext[i]) {
            const q = bodies[i];
            if (q.dead || q === m) continue;
            const theirs = width(q.oil);
            // 3: narrower. 6: wider.
            const at = theirs < mine ? 3 : theirs > mine ? 6 : -1;
            if (at < 0) continue;
            const ax = q.x - m.x,
              ay = q.y - m.y,
              az = q.z - m.z;
            const d = ax * ax + ay * ay + az * az;
            if (d > SENSE * SENSE || d === 0) continue;
            const k = q.oil * 65536;
            pull[at] += Math.trunc((ax * k) / d);
            pull[at + 1] += Math.trunc((ay * k) / d);
            pull[at + 2] += Math.trunc((az * k) / d);
          }
        }
      }
    }
  }
  // Swimming by weights: the weighted sum of what is sensed, of up and of a
  // heading of its own, as far as the tail can push.
  // `idle` asks only what the body would have done: a holder does not swim.
  function veer(m: Body, idle = false) {
    const w = m;
    sense(m);
    const most = stride(m.oil, m.pace);
    const r = key(S.stream ^ 0x77, S.t, m.id);
    m.heading = (m.heading + (r & 31) - 15 + 360) % 360;
    if (m.x <= marginX + 40 || m.x >= W - marginX - 40) m.heading = (540 - m.heading) % 360;
    if (m.z <= marginZ + 40 || m.z >= L - marginZ - 40) m.heading = (360 - m.heading) % 360;
    const far = w.large;
    let tx =
        Math.trunc((w.food * pull[0]) / FOOD_SCALE) +
        Math.trunc((w.small * pull[3] + far * pull[6]) / BODY_SCALE) +
        Math.trunc((w.roam * most * cos(m.heading)) / 8192),
      ty =
        Math.trunc((w.food * pull[1]) / FOOD_SCALE) +
        Math.trunc((w.small * pull[4] + far * pull[7]) / BODY_SCALE) +
        Math.trunc((w.up * most) / 8),
      tz =
        Math.trunc((w.food * pull[2]) / FOOD_SCALE) +
        Math.trunc((w.small * pull[5] + far * pull[8]) / BODY_SCALE) +
        Math.trunc((w.roam * most * sin(m.heading)) / 16384);
    // The tail's limit. The wanted thrust is scaled down by a length rounded
    // up, and each part is rounded toward zero, so what is applied is never
    // more than the stride. The body pays for what is applied.
    const wanted = tx * tx + ty * ty + tz * tz;
    if (wanted > most * most) {
      const n = Math.ceil(Math.sqrt(wanted));
      tx = Math.trunc((tx * most) / n);
      ty = Math.trunc((ty * most) / n);
      tz = Math.trunc((tz * most) / n);
    }
    const s = Math.min(most, round(Math.sqrt(tx * tx + ty * ty + tz * tz)));
    if (idle) return s;
    m.swum += (s - m.swum) >> 3;
    // A body that is held pushes its holders' oil as well as its own. It
    // pays for the push it makes, not for how far it gets.
    const load = carried(m);
    if (load > 0) {
      const all = m.oil + load;
      tx = Math.trunc((tx * m.oil) / all);
      ty = Math.trunc((ty * m.oil) / all);
      tz = Math.trunc((tz * m.oil) / all);
    }
    probe.move?.(m, tx, ty, tz);
    const i = cell(m);
    want.x = tx + (field.u[i] >> 2);
    want.y = ty + LIFT + (field.v[i] >> 2);
    want.z = tz + (field.w[i] >> 2);
    return s;
  }
  // Holding.
  function release(m: Body, why: "let go" | "host gone" | "holder gone", host?: Body) {
    if (host) {
      host.riders = Math.max(0, host.riders - 1);
    }
    probe.release?.(m, why, host);
    m.grip = 0;
    m.holds = 0;
    m.ox = m.oy = m.oz = 0;
  }
  // A death takes hold of nothing and is held by nothing, from the moment it
  // happens: the dead body's own hold ends, and so does every hold on it,
  // before the next body's turn. Called once the mouthful or the swallowing
  // that killed it has been recorded.
  function orphan(q: Body) {
    if (!q.dead) return;
    if (q.grip) release(q, "holder gone", q.grip === 1 ? byId.get(q.holds) : undefined);
    const list = ridersOf.get(q.id);
    if (list) for (const r of list) if (r.grip === 1 && r.holds === q.id) release(r, "host gone", q);
    ridersOf.delete(q.id);
  }
  // The nearest living thing within reach (a body; where leaves can be held,
  // also a leaf with something above its root), if that one thing is wide
  // enough and holds nothing itself. A nearer thing that does not qualify is
  // not passed over for a farther one.
  function holdable(m: Body, within: number): Body | Site | undefined {
    const { bodies } = S;
    const cx = m.x >> 9,
      cy = m.y >> 9,
      cz = m.z >> 9,
      wide = S.line * gape(m.oil, m.mouth);
    let best = within * within + 1,
      found: Body | Site | undefined,
      leaf = false;
    for (let dy = -1; dy <= 1; dy++) {
      const y = cy + dy;
      if (y < 0 || y >= 7) continue;
      for (let dz = -1; dz <= 1; dz++) {
        const z = cz + dz;
        if (z < 0 || z >= Z) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const x = cx + dx;
          if (x < 0 || x >= X) continue;
          const c = x + X * (z + Z * y);
          for (let i = bodyHead[c]; i >= 0; i = bodyNext[i]) {
            const q = bodies[i];
            if (q.dead || q === m) continue;
            const ax = q.x - m.x,
              ay = q.y - m.y,
              az = q.z - m.z;
            const d = ax * ax + ay * ay + az * az;
            if (d < best || (d === best && found && (leaf || q.id < found.id))) {
              best = d;
              found = q;
              leaf = false;
            }
          }
          if (S.leaves)
            for (const s of tipsIn[c]) {
              if (s.mass <= ROOT) continue;
              const ax = s.x - m.x,
                ay = s.y - m.y,
                az = s.z - m.z;
              const d = ax * ax + ay * ay + az * az;
              if (d < best || (d === best && found && leaf && s.id < found.id)) {
                best = d;
                found = s;
                leaf = true;
              }
            }
        }
      }
    }
    seen.kind = leaf ? "leaf" : "bite";
    if (!found) return undefined;
    // The one nearest thing is tested. A leaf is as wide as what it has
    // above its root.
    if (leaf) return width((found as Site).mass - ROOT) > wide ? found : undefined;
    const q = found as Body;
    // The forks: a body of one form cannot be held. The form is the one the
    // tables count, by the mouth the body will have when grown.
    if (S.exempt && (feeding(q) > PARTICLE * SLIP ? 1 : 2) === S.exempt) return undefined;
    return !q.grip && width(q.oil) > wide ? q : undefined;
  }
  // One mouthful from a body or a leaf. False if there was nothing to take.
  function nibble(m: Body, on: Body | Site, kind: Kind) {
    const most = mouthful(gape(m.oil, m.mouth));
    if (most < 1 || !hungry(m)) return false;
    if (kind === "leaf" && (on as Site).mass <= ROOT) return false;
    if (m.grip) m.nips++;
    eat(m, on, kind, most);
    // A host this mouthful killed is gone, and every hold on it ends with it.
    if (kind === "bite") orphan(on as Body);
    return true;
  }
  // A body that is holding nothing, and is held by nothing, may take hold of
  // what it touches, with chance `hold` in 8. Where bodies do not stay
  // attached, it takes one mouthful.
  function grasp(m: Body, within: number) {
    const on = holdable(m, within);
    if (!on) return;
    const kind = seen.kind;
    if ((key(S.stream ^ 0xb3, S.t, m.id) & 7) >= m.hold) return;
    if (!S.grips) {
      nibble(m, on, kind);
      return;
    }
    m.grip = kind === "leaf" ? 2 : 1;
    m.holds = on.id;
    m.ox = m.x - on.x;
    m.oy = m.y - on.y;
    m.oz = m.z - on.z;
    m.since = S.t;
    m.nips = 0;
    m.saved = 0;
    if (kind !== "leaf") {
      (on as Body).riders++;
      const list = ridersOf.get(on.id);
      if (list) list.push(m);
      else ridersOf.set(on.id, [m]);
    }
    probe.hold?.(m, on);
    // Its first turn is at once, so a mouthful comes on the same tick as it
    // would where bodies bite without holding.
    turn(m, on);
  }
  // A holder's turn, each time it has finished handling its last mouthful:
  // a mouthful if it is not full and mouthfuls are taken, then it keeps its
  // hold with chance `hold` in 8.
  function turn(m: Body, on: Body | Site) {
    const kind: Kind = m.grip === 2 ? "leaf" : "bite";
    if (!(S.bite && nibble(m, on, kind))) {
      // No mouthful was taken. Where holders take none, the wait is as long
      // as the mouthful it would have taken where they do: what the mouth
      // takes, or what there was to take if that is less.
      const most = mouthful(gape(m.oil, m.mouth));
      const there = kind === "leaf" ? (on as Site).mass - ROOT : (on as Body).oil;
      const would = !S.bite && most >= 1 && hungry(m) && there > 0;
      m.rest = S.t + REST * (would ? Math.min(most, there) : Math.max(1, most));
    }
    // A mouthful that killed the host has ended the hold already.
    if (!m.grip) return;
    if ((key(S.stream ^ 0xc7, S.t, m.id) & 7) >= m.hold) release(m, "let go", kind === "bite" ? (on as Body) : undefined);
  }

  function mutated(g: Genome, id: number): Genome {
    const out: Genome = { adult: g.adult, pace: g.pace, mark: g.mark, mouth: g.mouth, food: g.food, small: g.small, large: g.large, up: g.up, roam: g.roam, hold: g.hold };
    // Where `hold` is scrambled, it is that of a body drawn from all bodies
    // alive in the tank at this birth (the parent is one), and then mutates
    // like anyone's. Nothing else is taken from that body.
    if (S.scramble) {
      const living = S.bodies.filter((m) => !m.dead);
      const donor = living[key(S.stream ^ 0x6e, S.t, id) % living.length];
      out.hold = donor.hold;
    }
    if (!S.mutate) return out;
    let j = 0;
    for (const name of ["adult", "pace", "mark", "mouth"] as const) {
      const r = key(S.stream ^ 0x3c, S.t, id * 4 + j++);
      if ((r & 15) !== 0) continue;
      const [lo, hi, step] = RANGE[name];
      out[name] = clip(g[name] + (r & 16 ? step : -step), lo, hi);
    }
    // The weights draw from a stream of their own, so the four numbers above
    // mutate as they did in round 3.
    j = 0;
    for (const name of WEIGHTS) {
      const r = key(S.stream ^ 0x5d, S.t, id * 8 + j++);
      if ((r & 15) !== 0) continue;
      const [lo, hi, step] = RANGE[name];
      out[name] = clip(out[name] + (r & 16 ? step : -step), lo, hi);
    }
    // `hold` draws from a stream of its own, so every other number mutates
    // as it did in round 4.
    const r = key(S.stream ^ 0x91, S.t, id);
    if ((r & 15) === 0) out.hold = clip(out.hold + (r & 16 ? 1 : -1), RANGE.hold[0], RANGE.hold[1]);
    return out;
  }

  function step() {
    const t = ++S.t;
    refresh();
    grow();
    drift();
    bucket();
    const bodies = S.bodies;
    const n = bodies.length;
    const newborn: Body[] = [];
    // Rotate who goes first. A particle taken this tick is gone for the rest.
    for (let j = 0; j < n; j++) {
      const m = bodies[(t + j) % n];
      if (m.dead) continue;
      let what = seek(m),
        kind = seen.kind,
        d2 = seen.d;
      m.target = what?.id ?? -1;
      const mass = m.oil;
      const within = reach(mass);
      let ate = false;
      if (what && t >= m.rest && d2 <= within * within) {
        eat(m, what, kind);
        if (kind === "flesh" || kind === "bite") orphan(what as Body);
        what = undefined;
        ate = true;
      }
      // Holding. A holder whose host is gone is free again. Otherwise it has
      // a turn whenever it is not handling a meal.
      if (m.grip) {
        const on = m.grip === 1 ? byId.get(m.holds) : siteById.get(m.holds);
        if (!on || (m.grip === 1 && (on as Body).dead)) release(m, "host gone");
        else if (!ate && t >= m.rest) turn(m, on);
      } else if (!ate && (S.bite || S.grips) && m.hold > 0 && !held(m) && t >= m.rest) grasp(m, within);
      let thrust = 0;
      if (m.grip) {
        // It does not swim, and goes where what it holds goes. What its own
        // steering would have cost is kept as a record and charged to nobody.
        // As a chance of a burn in 65,536ths, never more than one burn a tick.
        const s = veer(m, true);
        const living = (BASAL * power16[Math.min(MAX, mass)]) >> 4;
        m.saved += Math.min(65536, living + Math.floor((s * s * s * area16[Math.min(MAX, mass)]) / 4096)) - Math.min(65536, living);
        m.swum -= m.swum >> 3;
        m.vx = m.vy = m.vz = 0;
      } else {
        thrust = veer(m);
        m.vx += clip(want.x - m.vx, -ACC, ACC);
        m.vy += clip(want.y - m.vy, -ACC, ACC);
        m.vz += clip(want.z - m.vz, -ACC, ACC);
      }
      m.work += ((thrust << 8) - m.work) >> 9;
      // Living and swimming burn oil. What is burnt is shed as spent matter.
      const cost =
        ((BASAL * power16[Math.min(MAX, mass)]) >> 4) +
        // Power against drag grows with the cube of speed.
        Math.floor((thrust * thrust * thrust * area16[Math.min(MAX, mass)]) / 4096);
      if ((key(S.stream ^ 0x19, t, m.id) & 65535) < cost) {
        m.oil--;
        S.burns++;
        emit("ash", m.x, m.y, m.z);
        if (m.oil < need(m.adult) && !m.dead) {
          m.dead = 1;
          orphan(m);
        }
      }
    }
    for (const m of bodies) {
      if (m.dead || m.grip) continue;
      m.x += m.vx;
      m.y += m.vy;
      m.z += m.vz;
      if (m.x < marginX || m.x > W - marginX) m.vx = 0;
      if (m.y < floorY || m.y > ceilY) m.vy = 0;
      if (m.z < marginZ || m.z > L - marginZ) m.vz = 0;
      m.x = clip(m.x, marginX, W - marginX);
      m.y = clip(m.y, floorY, ceilY);
      m.z = clip(m.z, marginZ, L - marginZ);
    }
    // A holder keeps its place against what it holds, inside the glass.
    for (const m of bodies) {
      if (m.dead || !m.grip) continue;
      const on = m.grip === 1 ? byId.get(m.holds) : siteById.get(m.holds);
      if (!on) continue;
      m.x = clip(on.x + m.ox, marginX, W - marginX);
      m.y = clip(on.y + m.oy, floorY, ceilY);
      m.z = clip(on.z + m.oz, marginZ, L - marginZ);
    }
    for (const m of bodies) {
      if (m.dead) continue;
      // A body divides at its adult oil. The odd unit stays with the parent.
      // A holder that divides keeps its hold, and its child is born free.
      if (m.oil >= m.adult) {
        const oil = m.oil >> 1;
        m.oil -= oil;
        const donor = m;
        const r = key(S.stream ^ 0x2b, t, m.id);
        const child = make(
          mutated(donor, S.serial + 1),
          m.x + (r & 127) - 64,
          m.y + ((r >>> 7) & 63) - 32,
          m.z + ((r >>> 13) & 127) - 64,
          oil,
          m,
        );
        // A newborn too small for the adult size it was handed cannot live.
        if (child.oil < need(child.adult)) child.dead = 1;
        newborn.push(child);
        S.births++;
        probe.birth?.(m, child);
      }
    }
    for (const b of newborn) bodies.push(b);
    // A hold ends in the tick its host dies, whoever's turn came first.
    for (const m of bodies) {
      if (m.dead || m.grip !== 1) continue;
      const on = byId.get(m.holds);
      if (!on || on.dead) release(m, "host gone");
    }
    // The dead leave their oil as carrion.
    let k = 0;
    for (const m of bodies) {
      if (!m.dead) {
        bodies[k++] = m;
        continue;
      }
      S.deaths++;
      if (m.grip) release(m, "holder gone", m.grip === 1 ? byId.get(m.holds) : undefined);
      probe.death?.(m, m.dead === 2 ? "eaten" : m.dead === 3 ? "drained" : "starved");
      for (let j = 0; j < m.oil; j++) {
        const r = key(S.stream ^ 0x4f, t, m.id * 64 + j);
        emit("scrap", m.x + (r & 63) - 32, m.y + ((r >>> 6) & 63) - 32, m.z + ((r >>> 12) & 63) - 32);
      }
    }
    bodies.length = k;
    let w = 0;
    for (const p of S.motes) if (!p.gone) S.motes[w++] = p;
    S.motes.length = w;
  }

  // Matter: sediment, particles, plants and oil.
  function matter() {
    let sum = S.sediment;
    for (const p of S.motes) sum += p.oil;
    for (const s of sites) sum += s.mass;
    for (const m of S.bodies) sum += m.oil;
    return sum;
  }
  // Fresh matter carries energy. It appears only by photosynthesis and
  // disappears only by burning or by lying on the sand too long.
  function fresh() {
    let sum = 0;
    for (const s of sites) sum += s.mass;
    for (const p of S.motes) if (p.kind !== "ash") sum += p.oil;
    for (const m of S.bodies) sum += m.oil;
    return sum;
  }
  // Ledger baselines. A new tank also works out its first water; a fork
  // carries its parent's water as it stands.
  function begin(first = false) {
    if (first) refresh();
    total = matter();
    fresh0 = fresh() - S.growth + S.burns + S.lost;
  }
  function check() {
    if (S.sediment < 0 || matter() !== total) throw Error("Matter imbalance");
    if (fresh() !== fresh0 + S.growth - S.burns - S.lost)
      throw Error("Energy imbalance");
    for (const p of S.motes) if (p.oil < 1) throw Error("Invalid particle");
    for (const m of S.bodies) {
      if (m.oil < need(m.adult)) throw Error("Invalid body");
      if (m.x < 0 || m.x >= W || m.y < 0 || m.y >= H || m.z < 0 || m.z >= L)
        throw Error("Outside tank");
    }
    for (const s of sites)
      if (s.mass < ROOT - 4 || s.mass > s.capacity) throw Error("Invalid plant");
  }
  // FNV-1a over the whole state, in order. Anything that could change a
  // later tick is in here. Two things a renderer reads are not: where a
  // body's last meal was (`lastFood`), and the water's flow, which is worked
  // out again each tick from what is hashed.
  function hash() {
    let h = 0x811c9dc5;
    const mix = (v: number) => {
      h = Math.imul(h ^ (v & 0xffff), 0x01000193);
      h = Math.imul(h ^ (v >>> 16), 0x01000193);
    };
    for (const v of [[...ARMS, ...FORKS].indexOf(S.arm), S.seed, S.stream, +S.mutate, +S.bite, +S.grips, S.line, +S.leaves, +S.scramble, S.t, S.serial, S.sediment, S.growth, S.burns, S.lost, S.births, S.deaths])
      mix(v);
    for (let i = 0; i < N; i++) mix(field.heat[i]);
    mix(sites.length);
    for (const s of sites) for (const v of [s.id, s.x, s.y, s.z, s.height, s.capacity, s.mass]) mix(v);
    mix(S.bodies.length);
    for (const m of S.bodies) {
      for (const v of [m.id, m.parent, m.founder, m.born, m.gen, m.x, m.y, m.z, m.vx, m.vy, m.vz, m.heading, m.oil, m.rest, m.target, m.meals, m.lastMeal, m.pitch, m.swum, m.work, m.tag, m.dead, m.adult, m.pace, m.mark, m.mouth, m.food, m.small, m.large, m.up, m.roam, m.hold, m.grip, m.holds, m.ox, m.oy, m.oz, m.since, m.nips, m.saved % 4294967296, Math.floor(m.saved / 4294967296)])
        mix(v);
      for (const v of m.ate) mix(v);
      for (const v of m.kept) mix(v);
    }
    mix(S.motes.length);
    for (const p of S.motes) {
      mix(p.id);
      mix(p.kind === "bloom" ? 0 : p.kind === "scrap" ? 1 : 2);
      mix(p.oil);
      mix(p.born);
      mix(p.settled);
      mix(p.x);
      mix(p.y);
      mix(p.z);
      mix(+p.gone);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
  }
  return {
    step,
    check,
    matter,
    fresh,
    hash,
    make,
    emit,
    begin,
    sites,
    arm,
    seed,
    state: S,
    get field() {
      return field;
    },
    get bodies() {
      return S.bodies;
    },
    get motes() {
      return S.motes;
    },
    sky: () => sky(S.t + ORIGIN, "ocean"),
    // A copy of this tank that can be run and changed apart from it. With no
    // salt its future is this tank's future. A salt gives it other luck.
    fork(salt = 0, options: { mutate?: boolean; probe?: Probe } = {}) {
      const copy = structuredClone(S);
      if (salt) copy.stream = (copy.stream ^ Math.imul(salt, 0x9e3779b1)) >>> 0;
      if (options.mutate !== undefined) copy.mutate = options.mutate;
      const tank = run(copy, options.probe ?? {});
      tank.begin();
      return tank;
    },
    // An experimenter's mark. It moves no matter and nothing reads it.
    mark(ids: Set<number>, tag: number) {
      for (const m of S.bodies) if (ids.has(m.id)) m.tag = tag;
    },
    get t() {
      return S.t;
    },
    get sediment() {
      return S.sediment;
    },
    get growth() {
      return S.growth;
    },
    get burns() {
      return S.burns;
    },
    get births() {
      return S.births;
    },
    get deaths() {
      return S.deaths;
    },
  };
}
export type Tank = ReturnType<typeof run>;
