// Round 9 · Deep. Round 8's file with one rule that can be switched on:
// `sink`. With it, a body's lift is no longer the same for every body. Lift
// comes with a body's skin and weight with its bulk, so lift falls as the
// body grows: `lift(oil, still)` below. A small body floats, a body `sink`
// particles wide hangs still, and a larger one sinks unless it swims. Nothing
// in the rule names a depth or a diet. With `sink` 0 this file is round 8's, body
// for body (apps/lab/test/emergence-r09.test.ts).
// Plan: docs/emergence/rounds/09/PLAN.md.
//
// From round 8: mutation can be stopped in named inherited
// numbers (`fixed`) for every body or, with `within`, only for the bodies
// carrying one mark; or in every number for one line of descent (`still`).
// Children inherit their parent's mark.
// The chance draws are keyed on tick and body, so stopping one thing leaves
// every other draw as it was. With nothing stopped this file is round 7's,
// body for body (apps/lab/test/emergence-r08.test.ts).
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
  | "bask" // no plants, no bloom: what is not mouth catches light
  | "inert" // round 4's world: plants and bloom, and no body catches light
  | "both" // plants and bloom, and bodies catch light as well
  | "free" // bask, but every body catches light with a founder's share of surface, whatever its mouth
  | "scramble"; // bask, but a newborn takes its `mouth` from any living body
export const ARMS: Arm[] = ["bask", "inert", "both", "free", "scramble"];
// A thing slips out of a mouth more than this many times its width.
export const SLIP = 2;
// The width of a one-unit particle, in the units widths are counted in.
export const PARTICLE = 16;
// What a unit of oil came from: fresh particles, the remains of the dead,
// light, or a body swallowed whole.
export type Food = "bloom" | "scrap" | "light" | "flesh";
export const FOODS: Food[] = ["bloom", "scrap", "light", "flesh"];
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
  share: number; // the part of its oil a newborn takes at division, in 16ths
  mock: number; // mutates as `share` does; read by nothing
}
export const WEIGHTS = ["food", "small", "large", "up", "roam"] as const;
// A founder can take a particle at every size it lives at: its gape runs
// from 17 at 4 oil to 26 at 15. It follows food and roams, and takes no
// notice of bodies or of up. Five sixteenths of its surface catch light.
export const FOUNDER: Genome = { adult: 16, pace: 4, mark: 32, mouth: 11, food: 6, small: 0, large: 0, up: 0, roam: 4, share: 8, mock: 8 };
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
  // From a sixteenth of the parent to the even split.
  share: [1, 8, 1],
  mock: [1, 8, 1],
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
  oil: number; // units of matter: always 1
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
    ate: [number, number, number, number]; // recent oil by origin, in the order of FOODS
    life: [number, number, number, number]; // its own oil by origin since birth; handed to no one
    pitch: number; // where bites come from, above (+) or below (-)
    swum: number; // recent thrust
    work: number; // thrust averaged over about half a day, times 256
    tag: number; // set by an experimenter, handed to children; read only by `still`
    had: number; // the oil it was born with
    even: number; // the oil an even split of its parent would have given it
    own: number; // oil it has kept from swallowing its own newborns (counted in `life` as bodies)
    peak: number; // the most oil it has held
    kids: number; // times it has divided
    dead: 0 | 1 | 2; // alive, starved, eaten
  };
export interface Probe {
  bite?(b: Body, kind: Food, at: Point, amount: number, victim?: Body): void;
  // Oil a body has just kept, by where it came from (an index into FOODS).
  fed?(b: Body, food: number, units: number): void;
  // A unit of spent matter turned into oil by light.
  bask?(b: Body, at: Point): void;
  birth?(parent: Body, child: Body): void;
  death?(b: Body, cause: "starved" | "eaten"): void;
  // The thrust a body chose this tick, before buoyancy and currents.
  move?(b: Body, tx: number, ty: number, tz: number): void;
}
export interface Options {
  arm?: Arm;
  founders?: { genome: Genome; count: number }[];
  mutate?: boolean;
  // Whether the split is inherited. Off, every body divides evenly and
  // neither `share` nor `mock` mutates.
  bud?: boolean;
  // Oil a lit surface makes: see `bask`. A power of two; the plan says how it was set.
  yield?: number;
  // The experimenter's stops: see `State`.
  fixed?: (keyof Genome)[];
  within?: number;
  still?: number;
  sink?: number;
  probe?: Probe;
}
// Everything that decides the next tick.
export interface State {
  seed: number;
  stream: number; // every chance draw in the water is keyed on this
  arm: Arm;
  mutate: boolean;
  light: boolean; // whether a body's surface catches light
  cost: boolean; // whether the mouth takes surface from the light
  plants: boolean; // whether there are plants, which make the bloom
  scramble: boolean; // whether `mouth` comes from any living body and not the parent
  bud: boolean; // whether the split is inherited
  fixed: (keyof Genome)[]; // inherited numbers that do not mutate
  within: number; // the mark of the only line in which `fixed` holds; 0 for every body
  still: number; // the mark of the line of descent in which nothing mutates; 0 for none
  sink: number; // 0, or the width in particles at which a body hangs still: lift falls with size
  yield: number;
  t: number;
  serial: number;
  sediment: number;
  growth: number;
  burns: number;
  lost: number;
  culled: number; // oil of bodies an experimenter removed, returned as spent matter
  births: number;
  deaths: number;
  field: Water;
  sites: Site[];
  bodies: Body[];
  motes: Mote[];
}

// Shared constants. None of them names a species, a depth or a diet.
export const ROOT = 50; // half of every plant is stem that cannot be bitten off
const SENSE = 512; // one water cell
const REST = 10; // ticks to handle one unit bitten
const LIFT = 16; // buoyant drift of a body made only of oil
// Where lift falls with size: half of what the body's width falls short of
// `still` particles' widths. With 2: 3 at 4 units of oil, nothing at 8, 4
// downward at 16, 8 downward at 27, 16 downward at 64. With 3: 11 at 4,
// 4 at 16, nothing at 27, 8 downward at 64. Halving rounds toward the sand.
export const lift = (oil: number, still: number) => (still * PARTICLE - width(oil)) >> 1;
const ACC = 6; // largest change of speed per tick
const SETTLE = 150; // ticks a particle lies on the sand
const FRESH = 12; // ticks before a scrap can be eaten
const BASAL = 34; // burn chance per unit of mass^(3/4), out of 65536
const ORIGIN = 174;
export const YIELD = 16;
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
// The one test of what a mouth can take: the thing fits, and is not so small
// that it slips out.
export const fits = (g: number, w: number) => w <= g && w * SLIP >= g;
// The widest mouth a body ever feeds with: it divides on reaching `adult`.
export const feeding = (g: Genome) => gape(g.adult - 1, g.mouth);
// The lit surface of a body: 16 * oil^(2/3), less the share that is mouth
// (`mouth` is in 16ths; a mouth is never more than twelve of them).
export const frond = (oil: number, mouth: number) => (area16[Math.min(MAX, Math.max(0, oil))] * (16 - mouth)) >> 4;
// A body cannot burn its own structure: below this much oil it dies. Its
// structure is the largest of: one unit; a quarter of the most oil it has
// held, counting no more than its adult size; and a quarter of its adult
// size times the oil it was born with (`had`) over the oil an even split of
// its parent would have given it (`even`), rounded down. Two bodies born
// with the same oil from the same parent have the same structure whatever
// share is written in either. For a founder `had` and `even` are equal.
export const need = (m: { adult: number; had: number; even: number; peak: number }) =>
  Math.max(1, Math.floor((m.adult * m.had) / (4 * m.even)), Math.min(m.peak, m.adult) >> 2);

function tip(s: Site) {
  s.y = round((s.height * (s.mass + 20)) / (s.capacity + 20));
}

function found(seed: number, options: Options): State {
  const arm = options.arm ?? "bask";
  const S: State = {
    seed,
    stream: seed,
    arm,
    mutate: options.mutate ?? true,
    light: arm !== "inert",
    cost: arm !== "free" && arm !== "inert",
    plants: arm === "inert" || arm === "both",
    scramble: arm === "scramble",
    bud: options.bud ?? false,
    fixed: [...(options.fixed ?? [])],
    within: options.within ?? 0,
    still: options.still ?? 0,
    sink: options.sink ?? 0,
    yield: options.yield ?? YIELD,
    t: 0,
    serial: 0,
    sediment: 0,
    growth: 0,
    burns: 0,
    lost: 0,
    culled: 0,
    births: 0,
    deaths: 0,
    field: water(),
    sites: [],
    bodies: [],
    motes: [],
  };
  // The planting is Shallows' own: taller banks along the back glass. A tank
  // without plants draws the same numbers and keeps no site.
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
      if (S.plants) S.sites.push(s);
    }
  return S;
}

export function world(seed: number, options: Options = {}) {
  const S = found(seed, options);
  const tank = run(S, options.probe ?? {});
  // Founders are identical unless an experiment plants other genomes. Every
  // founder starts the same distance from starving, and founders are placed
  // until 1,600 units of oil are spent. Whatever is left of that starts as
  // drifting bloom (spent matter where there are no plants).
  const founders = options.founders ?? [{ genome: FOUNDER, count: 160 }];
  let spare = 1600,
    index = 0;
  place: for (const { genome, count } of founders)
    for (let j = 0; j < count; j++, index++) {
      const r = key(seed, 1, index),
        q = key(seed, 2, index);
      const oil = (genome.adult >> 2) + 6;
      if (oil > spare) break place;
      spare -= oil;
      S.bodies.push(
        tank.make(genome, ((r & 8191) * W) / 8192, (((r >>> 13) & 1023) * H) / 1024, ((q & 4095) * L) / 4096, oil),
      );
    }
  // Where there are plants the tank's spent matter starts as sediment under
  // them. Where there are none, the same amount starts in the water.
  if (S.plants) S.sediment = 2600;
  else
    for (let j = 0; j < 2600; j++) {
      const r = key(seed, 4, j);
      tank.emit("ash", ((r & 4095) * W) / 4096, (((r >>> 12) & 1023) * H) / 1024, ((r >>> 22) * L) / 1024);
    }
  for (let j = 0; j < 120 + spare; j++) {
    const r = key(seed, 3, j);
    tank.emit(S.plants ? "bloom" : "ash", ((r & 4095) * W) / 4096, (((r >>> 12) & 1023) * H) / 1024, ((r >>> 22) * L) / 1024);
  }
  tank.begin(true);
  return tank;
}

// Take ownership of an already founded, trusted snapshot, including its water.
export function resumeTank(state: State, probe: Probe = {}) {
  const tank = run(state, probe);
  tank.begin();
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
      share: g.share,
      mock: g.mock,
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
        : [0, 0, 0, 0],
      life: [0, 0, 0, 0],
      pitch: parent?.pitch ?? 0,
      swum: parent?.swum ?? 0,
      work: parent?.work ?? 0,
      tag: parent?.tag ?? 0,
      had: oil,
      even: parent ? Math.max(1, (parent.oil + oil) >> 1) : oil,
      own: 0,
      peak: oil,
      kids: 0,
      dead: 0,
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
    // A lit surface darkens the water below it, as a leaf does.
    if (S.light) for (const m of S.bodies) field.shade[cell(m)] += frond(m.oil, S.cost ? m.mouth : FOUNDER.mouth) >> 3;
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
      // Where there are no plants, spent matter is dissolved: it goes where
      // the water goes, spreads up and down through it, and does not sink.
      const dissolved = !S.plants && p.kind === "ash";
      const sink = dissolved ? 0 : floating ? -14 : p.kind === "bloom" ? 5 : 12;
      p.x = clip(p.x + (field.u[i] >> 1) + (r & 7) - 3, 0, W - 1);
      p.z = clip(p.z + (field.w[i] >> 1) + ((r >>> 4) & 7) - 3, 0, L - 1);
      p.y = clip(p.y + (dissolved ? (field.v[i] >> 1) + ((r >>> 8) & 127) - 63 : round(field.v[i] / 5) - sink), 0, H - 1);
      // The clock on a particle runs only while it lies on the sand.
      if (p.y > 0 || dissolved) p.settled = -1;
      else if (p.settled === -1) p.settled = t;
      // Whatever lies on the sand long enough is mineralised: into the
      // sediment under the plants, or, where there are none, into the water.
      if (p.settled >= 0 && t - p.settled >= SETTLE) {
        if (p.kind !== "ash") S.lost += p.oil;
        if (S.plants) {
          S.sediment += p.oil;
          continue;
        }
        p.kind = "ash";
        p.settled = -1;
      }
      motes[n++] = p;
    }
    motes.length = n;
  }

  // Buckets on the water cells. A body senses its own cell and the 26 around it.
  const moteHead = new Int32Array(N),
    ashHead = new Int32Array(N),
    bodyHead = new Int32Array(N),
    scent = new Int32Array(N);
  let moteNext = new Int32Array(1024),
    bodyNext = new Int32Array(1024);
  function bucket() {
    const { motes, bodies } = S;
    moteHead.fill(-1);
    ashHead.fill(-1);
    bodyHead.fill(-1);
    scent.fill(0);
    if (moteNext.length < motes.length) moteNext = new Int32Array(motes.length * 2);
    if (bodyNext.length < bodies.length) bodyNext = new Int32Array(bodies.length * 2);
    for (let i = 0; i < motes.length; i++) {
      const p = motes[i];
      // Spent matter has no smell and no mouth takes it. It is listed apart,
      // for the surfaces that catch light.
      if (p.kind === "ash") {
        if (S.light) {
          const c = cell(p);
          moteNext[i] = ashHead[c];
          ashHead[c] = i;
        }
        continue;
      }
      const c = cell(p);
      moteNext[i] = moteHead[c];
      moteHead[c] = i;
      scent[c] += p.oil;
    }
    for (let i = 0; i < bodies.length; i++) {
      const c = cell(bodies[i]);
      bodyNext[i] = bodyHead[c];
      bodyHead[c] = i;
    }
  }

  // A body with its adult oil is full. It eats again once it has divided.
  const hungry = (m: Body) => m.oil < m.adult;

  type Kind = Food;
  type Found = { what: Mote | Body | undefined; kind: Kind; d: number };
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
  // Each unit of a meal has one chance in four of passing straight through,
  // and leaves as a scrap.
  const fed = (m: Body, k: number, units: number) => {
    m.ate[k] += units;
    m.life[k] += units;
    probe.fed?.(m, k, units);
    if (m.ate[0] + m.ate[1] + m.ate[2] + m.ate[3] > 64) for (let i = 0; i < 4; i++) m.ate[i] >>= 1;
  };
  function swallow(m: Body, kind: Food, units: number) {
    let kept = 0;
    for (let j = 0; j < units; j++) {
      if ((key(S.stream ^ 0xa5, S.t, m.id * 512 + j) & 3) === 0) emit("scrap", m.x, m.y, m.z);
      else kept++;
    }
    m.oil += kept;
    fed(m, FOODS.indexOf(kind), kept);
    return kept;
  }
  // A lit surface turns spent matter that touches the body into oil, one
  // unit at a time: the chance each tick is the light where the body is,
  // times its lit surface. It takes the nearest unit within its reach. With
  // none in reach nothing is made.
  function bask(m: Body) {
    const lit = field.light[cell(m)] * frond(m.oil, S.cost ? m.mouth : FOUNDER.mouth) * S.yield;
    if (lit <= 0 || (key(S.stream ^ 0xb7, S.t, m.id) & 0x3fffff) >= lit) return;
    const { motes } = S;
    const cx = m.x >> 9,
      cy = m.y >> 9,
      cz = m.z >> 9,
      within = reach(m.oil);
    let best = within * within + 1,
      what: Mote | undefined;
    for (let dy = -1; dy <= 1; dy++) {
      const y = cy + dy;
      if (y < 0 || y >= 7) continue;
      for (let dz = -1; dz <= 1; dz++) {
        const z = cz + dz;
        if (z < 0 || z >= Z) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const x = cx + dx;
          if (x < 0 || x >= X) continue;
          for (let i = ashHead[x + X * (z + Z * y)]; i >= 0; i = moteNext[i]) {
            const p = motes[i];
            if (p.gone) continue;
            const ax = p.x - m.x,
              ay = p.y - m.y,
              az = p.z - m.z;
            const d = ax * ax + ay * ay + az * az;
            if (d < best || (d === best && what && p.id < what.id)) {
              best = d;
              what = p;
            }
          }
        }
      }
    }
    if (!what) return;
    what.gone = true;
    m.oil++;
    S.growth++;
    fed(m, 2, 1);
    probe.bask?.(m, what);
  }
  function eat(m: Body, what: Mote | Body, kind: Kind) {
    const t = S.t;
    let amount = 1;
    // Where the food was when it was bitten.
    const at = { x: what.x, y: what.y, z: what.z };
    if (kind === "flesh") {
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
    probe.bite?.(m, kind, at, amount, kind === "flesh" ? (what as Body) : undefined);
    const kept = swallow(m, kind, amount);
    // What a parent keeps of its own newborn is oil it already had.
    if (kind === "flesh" && (what as Body).parent === m.id) m.own += kept;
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
  function veer(m: Body) {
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
    m.swum += (s - m.swum) >> 3;
    probe.move?.(m, tx, ty, tz);
    const i = cell(m);
    want.x = tx + (field.u[i] >> 2);
    want.y = ty + (S.sink ? lift(m.oil, S.sink) : LIFT) + (field.v[i] >> 2);
    want.z = tz + (field.w[i] >> 2);
    return s;
  }
  function mutated(g: Genome, id: number, line: number): Genome {
    const out: Genome = { adult: g.adult, pace: g.pace, mark: g.mark, mouth: g.mouth, food: g.food, small: g.small, large: g.large, up: g.up, roam: g.roam, share: g.share, mock: g.mock };
    // The experimenter's stops. Every draw below is still made.
    const stopped = S.still !== 0 && line === S.still;
    const held = S.within === 0 || line === S.within;
    const free = (name: keyof Genome) => !stopped && !(held && S.fixed.includes(name));
    // Where `mouth` is scrambled, it is that of a body drawn from all bodies
    // alive in the tank at this birth (the parent is one), and then mutates
    // like anyone's. Nothing else is taken from that body. A stopped mouth
    // is not scrambled either.
    if (S.scramble && free("mouth")) {
      const living = S.bodies.filter((m) => !m.dead);
      out.mouth = living[key(S.stream ^ 0x6e, S.t, id) % living.length].mouth;
    }
    if (!S.mutate) return out;
    let j = 0;
    for (const name of ["adult", "pace", "mark", "mouth"] as const) {
      const r = key(S.stream ^ 0x3c, S.t, id * 4 + j++);
      if ((r & 15) !== 0 || !free(name)) continue;
      const [lo, hi, step] = RANGE[name];
      out[name] = clip(out[name] + (r & 16 ? step : -step), lo, hi);
    }
    // The weights draw from a stream of their own, so the four numbers above
    // mutate as they did in round 3.
    j = 0;
    for (const name of WEIGHTS) {
      const r = key(S.stream ^ 0x5d, S.t, id * 8 + j++);
      if ((r & 15) !== 0 || !free(name)) continue;
      const [lo, hi, step] = RANGE[name];
      out[name] = clip(out[name] + (r & 16 ? step : -step), lo, hi);
    }
    // The share draws from a stream of its own, so the nine numbers above
    // mutate as they did in round 6.
    if (S.bud) {
      const r = key(S.stream ^ 0x71, S.t, id);
      if ((r & 15) === 0 && free("share")) {
        const [lo, hi, step] = RANGE.share;
        out.share = clip(out.share + (r & 16 ? step : -step), lo, hi);
      }
      const q = key(S.stream ^ 0x72, S.t, id);
      if ((q & 15) === 0 && free("mock")) {
        const [lo, hi, step] = RANGE.mock;
        out.mock = clip(out.mock + (q & 16 ? step : -step), lo, hi);
      }
    }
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
      if (what && t >= m.rest && d2 <= within * within) {
        eat(m, what, kind);
        what = undefined;
      }
      if (S.light) bask(m);
      if (m.oil > m.peak) m.peak = m.oil;
      const thrust = veer(m);
      m.work += ((thrust << 8) - m.work) >> 9;
      m.vx += clip(want.x - m.vx, -ACC, ACC);
      m.vy += clip(want.y - m.vy, -ACC, ACC);
      m.vz += clip(want.z - m.vz, -ACC, ACC);
      // Living and swimming burn oil. What is burnt is shed as spent matter.
      const cost =
        ((BASAL * power16[Math.min(MAX, mass)]) >> 4) +
        // Power against drag grows with the cube of speed.
        Math.floor((thrust * thrust * thrust * area16[Math.min(MAX, mass)]) / 4096);
      if ((key(S.stream ^ 0x19, t, m.id) & 65535) < cost) {
        m.oil--;
        S.burns++;
        emit("ash", m.x, m.y, m.z);
        if (m.oil < need(m) && !m.dead) m.dead = 1;
      }
    }
    for (const m of bodies) {
      if (m.dead) continue;
      m.x += m.vx;
      m.y += m.vy;
      m.z += m.vz;
      if (m.x < marginX || m.x > W - marginX) m.vx = 0;
      if (m.y < floorY || m.y > ceilY) m.vy = 0;
      if (m.z < marginZ || m.z > L - marginZ) m.vz = 0;
      m.x = clip(m.x, marginX, W - marginX);
      m.y = clip(m.y, floorY, ceilY);
      m.z = clip(m.z, marginZ, L - marginZ);
      // A body divides at its adult oil. The newborn takes the parent's
      // share of it, rounded down, and never less than one unit. Where the
      // split cannot change it is the even one, whatever is written.
      if (m.oil >= m.adult) {
        const oil = Math.max(1, (m.oil * (S.bud ? m.share : 8)) >> 4);
        m.oil -= oil;
        m.kids++;
        const donor = m;
        const r = key(S.stream ^ 0x2b, t, m.id);
        const child = make(
          mutated(donor, S.serial + 1, donor.tag),
          m.x + (r & 127) - 64,
          m.y + ((r >>> 7) & 63) - 32,
          m.z + ((r >>> 13) & 127) - 64,
          oil,
          m,
        );
        // A newborn too small for the adult size it was handed cannot live.
        if (child.oil < need(child)) child.dead = 1;
        newborn.push(child);
        S.births++;
        probe.birth?.(m, child);
      }
    }
    for (const b of newborn) bodies.push(b);
    // The dead leave their oil as carrion.
    let k = 0;
    for (const m of bodies) {
      if (!m.dead) {
        bodies[k++] = m;
        continue;
      }
      S.deaths++;
      probe.death?.(m, m.dead === 2 ? "eaten" : "starved");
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
    fresh0 = fresh() - S.growth + S.burns + S.lost + S.culled;
  }
  function check() {
    if (S.sediment < 0 || matter() !== total) throw Error("Matter imbalance");
    if (fresh() !== fresh0 + S.growth - S.burns - S.lost - S.culled)
      throw Error("Energy imbalance");
    for (const p of S.motes) if (p.oil !== 1) throw Error("Invalid particle");
    for (const m of S.bodies) {
      if (m.oil < need(m)) throw Error("Invalid body");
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
    for (const v of [ARMS.indexOf(S.arm), S.seed, S.stream, +S.mutate, +S.light, +S.cost, +S.plants, +S.scramble, +S.bud, S.yield, S.t, S.serial, S.sediment, S.growth, S.burns, S.lost, S.culled, S.births, S.deaths])
      mix(v);
    // The stops are hashed only where one is set, so a tank with none hashes as round 7's does.
    // The falling lift is told apart only where it is on, so a tank without it
    // hashes as round 8's.
    if (S.sink) mix(0x50 + S.sink);
    if (S.still || S.fixed.length) for (const v of [S.still, S.within, ...Object.keys(RANGE).map((k) => +S.fixed.includes(k as keyof Genome))]) mix(v);
    for (let i = 0; i < N; i++) mix(field.heat[i]);
    mix(sites.length);
    for (const s of sites) for (const v of [s.id, s.x, s.y, s.z, s.height, s.capacity, s.mass]) mix(v);
    mix(S.bodies.length);
    for (const m of S.bodies) {
      for (const v of [m.id, m.parent, m.founder, m.born, m.gen, m.x, m.y, m.z, m.vx, m.vy, m.vz, m.heading, m.oil, m.rest, m.target, m.meals, m.lastMeal, m.pitch, m.swum, m.work, m.tag, m.dead, m.adult, m.pace, m.mark, m.mouth, m.food, m.small, m.large, m.up, m.roam, m.share, m.mock, m.had, m.even, m.own, m.peak, m.kids])
        mix(v);
      for (const v of m.ate) mix(v);
      for (const v of m.life) mix(v);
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
    fork(salt = 0, options: { mutate?: boolean; fixed?: (keyof Genome)[]; within?: number; still?: number; probe?: Probe } = {}) {
      const copy = structuredClone(S);
      if (salt) copy.stream = (copy.stream ^ Math.imul(salt, 0x9e3779b1)) >>> 0;
      if (options.mutate !== undefined) copy.mutate = options.mutate;
      if (options.fixed !== undefined) copy.fixed = [...options.fixed];
      if (options.within !== undefined) copy.within = options.within;
      if (options.still !== undefined) copy.still = options.still;
      return resumeTank(copy, options.probe ?? {});
    },
    // An experimenter's removal of chosen bodies, between ticks. Each leaves
    // its oil where it was as spent matter, a unit a particle, and the oil is
    // counted. Returns the oil removed.
    cull(ids: Set<number>) {
      let oil = 0,
        k = 0;
      for (const m of S.bodies) {
        if (!ids.has(m.id) || m.dead) {
          S.bodies[k++] = m;
          continue;
        }
        oil += m.oil;
        for (let j = 0; j < m.oil; j++) {
          const r = key(S.stream ^ 0xc3, S.t, m.id * 64 + j);
          emit("ash", m.x + (r & 63) - 32, m.y + ((r >>> 6) & 63) - 32, m.z + ((r >>> 12) & 63) - 32);
        }
      }
      S.bodies.length = k;
      S.culled += oil;
      return oil;
    },
    // An experimenter's mark. It moves no matter. Only `still` reads it.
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
