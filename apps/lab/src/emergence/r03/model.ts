// Round 3 · Gape. Lime's code with one change: what a mouth can take follows
// from widths. A mouth swallows whole what fits it and loses what is much
// smaller than itself. Bodies are food by the same rule.
// Rules in prose: docs/emergence/rounds/03/PLAN.md. There is no lime in this
// world, so no body holds bone; the code that carries bone is Lime's and is
// kept so the ledgers and the copy instrument are the ones already tested.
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
  | "gape" // fit and slip: the experiment
  | "no-slip" // fit only: a mouth takes anything no wider than itself
  | "no-prey" // fit and slip, but a body is never food
  | "slip-3" // the slip ratio at 3
  | "clone"; // no mutation
export const ARMS: Arm[] = ["gape", "no-slip", "no-prey", "slip-3", "clone"];
// A thing slips out of a mouth more than this many times its width. 0: never.
export const SLIP: Record<Arm, number> = { gape: 2, "no-slip": 0, "no-prey": 2, "slip-3": 3, clone: 2 };
// The width of a loose particle, in the units widths are counted in.
export const PARTICLE = 16;
export type Food = "bloom" | "scrap" | "leaf" | "flesh";
export const FOODS: Food[] = ["bloom", "scrap", "leaf", "flesh"];
export interface Genome {
  frame: number; // bone the body must hold to divide, in 16ths of its adult oil
  adult: number; // oil at which the body divides
  pace: number; // cruising thrust
  mark: number; // read by nothing
  mouth: number; // gape as a share of the body's width, in 16ths
}
// A founder can take a particle at every size it lives at: its gape runs
// from 17 at 4 oil to 26 at 15.
export const FOUNDER: Genome = { frame: 0, adult: 16, pace: 4, mark: 32, mouth: 11 };
export const RANGE: Record<keyof Genome, [number, number, number]> = {
  // lowest, highest, mutational step
  frame: [0, 16, 1],
  adult: [8, 120, 2],
  pace: [1, 8, 1],
  mark: [0, 63, 1],
  // A mouth is never wider than three quarters of its body.
  mouth: [1, 12, 1],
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
  born: number;
  settled: number;
  gone: boolean;
};
export type Grit = Point & { id: number; gone: boolean };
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
    bone: number;
    rest: number;
    target: number;
    meals: number;
    lastMeal: number;
    lastFood: (Point & { kind: Food | "grit"; amount: number }) | null;
    ate: [number, number, number, number]; // recent matter by origin
    pitch: number; // where bites come from, above (+) or below (-)
    swum: number; // recent thrust
    tag: number; // set by an experimenter, handed to children, read by nothing
    dead: 0 | 1 | 2; // alive, starved, eaten
  };
export interface Probe {
  bite?(b: Body, kind: Food | "grit", at: Point, amount: number, victim?: Body): void;
  birth?(parent: Body, child: Body): void;
  death?(b: Body, cause: "starved" | "eaten"): void;
}
export interface Options {
  arm?: Arm;
  lime?: number;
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
  slip: number; // 0 for no lower bound
  prey: boolean; // whether a body can be swallowed
  t: number;
  serial: number;
  sediment: number;
  growth: number;
  burns: number;
  lost: number;
  culled: number;
  births: number;
  deaths: number;
  field: Water;
  sites: Site[];
  bodies: Body[];
  motes: Mote[];
  grit: Grit[];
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
const FINE = 2; // how fast a grain of grit sinks in still water
const ORIGIN = 174;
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
// to the length of the flesh that drives it: bone is carried, it does not swim.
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
export const fits = (g: number, w: number, slip: number) => w <= g && (slip === 0 || w * slip >= g);
// The widest mouth a body ever feeds with: it divides on reaching `adult`.
export const feeding = (g: Genome) => gape(g.adult - 1, g.mouth);
// A body cannot burn its own structure: below this much oil it dies.
export const need = (adult: number) => adult >> 2;
// The bone a body must hold before it can divide.
export const quota = (g: Genome) => (g.adult * g.frame) >> 4;

function tip(s: Site) {
  s.y = round((s.height * (s.mass + 20)) / (s.capacity + 20));
}

function found(seed: number, options: Options): State {
  const arm = options.arm ?? "gape";
  const S: State = {
    seed,
    stream: seed,
    arm,
    mutate: options.mutate ?? arm !== "clone",
    slip: SLIP[arm],
    prey: arm !== "no-prey",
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
    grit: [],
  };
  // The planting is Shallows' own: taller banks along the back glass.
  for (let row = 0; row < 3; row++)
    for (let j = 0; j < 10; j++) {
      const id = ++S.serial;
      const r = key(seed, 0, id);
      const f = 0.06 + (j + 0.5) * 0.088 + ((r & 31) - 15) / 900;
      const bank = Math.abs(f - 0.5) * 2;
      const height =
        (0.11 + (2 - row) * 0.065 + bank ** 2 * (0.55 - row * 0.11)) *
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
        tank.make(genome, ((r & 8191) * W) / 8192, (((r >>> 13) & 1023) * H) / 1024, ((q & 4095) * L) / 4096, oil, 0),
      );
    }
  S.sediment = 2600;
  for (let j = 0; j < 120 + spare; j++) {
    const r = key(seed, 3, j);
    tank.emit("bloom", ((r & 4095) * W) / 4096, (((r >>> 12) & 1023) * H) / 1024, ((r >>> 22) * L) / 1024);
  }
  // No lime, unless an experiment asks for some.
  const units = options.lime ?? 0;
  for (let j = 0; j < units; j++) {
    const r = key(seed, 5, j);
    tank.grain(((r & 8191) * W) / 8192, 0, (((r >>> 13) & 4095) * L) / 4096);
  }
  tank.begin(true);
  return tank;
}

function run(S: State, probe: Probe) {
  const { arm, seed, sites } = S;
  const idle = false;
  let field = S.field;
  let total = 0,
    fresh0 = 0,
    lime0 = 0;

  function make(g: Genome, x: number, y: number, z: number, oil: number, bone: number, parent?: Body): Body {
    const id = ++S.serial;
    const r = key(S.stream, S.t, id);
    return {
      frame: g.frame,
      adult: g.adult,
      pace: g.pace,
      mark: g.mark,
      mouth: g.mouth,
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
      bone,
      rest: S.t + REST,
      target: -1,
      meals: 0,
      lastMeal: -1,
      lastFood: null,
      ate: parent
        ? (parent.ate.map((v) => v >> 1) as Body["ate"])
        : [0, 0, 0, 0],
      pitch: parent?.pitch ?? 0,
      swum: parent?.swum ?? 0,
      tag: parent?.tag ?? 0,
      dead: 0,
    };
  }
  function emit(kind: Mote["kind"], x: number, y: number, z: number) {
    S.motes.push({
      id: ++S.serial,
      kind,
      born: S.t,
      settled: -1,
      gone: false,
      x: clip(round(x), 0, W - 1),
      y: clip(round(y), 0, H - 1),
      z: clip(round(z), 0, L - 1),
    });
  }
  function grain(x: number, y: number, z: number) {
    S.grit.push({
      id: ++S.serial,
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
        S.sediment++;
        if (p.kind !== "ash") S.lost++;
        continue;
      }
      motes[n++] = p;
    }
    motes.length = n;
    // Grit is carried like any particle. It sinks slowly enough for rising
    // water to lift it, and it is never mineralised.
    for (const p of S.grit) {
      const i = cell(p),
        r = key(S.stream ^ 0x67, t, p.id);
      p.x = clip(p.x + (field.u[i] >> 1) + (r & 7) - 3, 0, W - 1);
      p.z = clip(p.z + (field.w[i] >> 1) + ((r >>> 4) & 7) - 3, 0, L - 1);
      p.y = clip(p.y + round(field.v[i] / 5) - FINE, 0, H - 1);
    }
  }

  // Buckets on the water cells. A body senses its own cell and the 26 around it.
  const moteHead = new Int32Array(N),
    gritHead = new Int32Array(N),
    bodyHead = new Int32Array(N),
    scent = new Int32Array(N),
    gritScent = new Int32Array(N),
    leafScent = new Int32Array(N);
  let moteNext = new Int32Array(1024),
    gritNext = new Int32Array(1024),
    bodyNext = new Int32Array(1024);
  const tipsIn: Site[][] = Array.from({ length: N }, () => []);
  function bucket() {
    const { motes, grit, bodies } = S;
    moteHead.fill(-1);
    gritHead.fill(-1);
    bodyHead.fill(-1);
    scent.fill(0);
    gritScent.fill(0);
    leafScent.fill(0);
    if (moteNext.length < motes.length) moteNext = new Int32Array(motes.length * 2);
    if (gritNext.length < grit.length) gritNext = new Int32Array(grit.length * 2);
    if (bodyNext.length < bodies.length) bodyNext = new Int32Array(bodies.length * 2);
    for (let i = 0; i < motes.length; i++) {
      const p = motes[i];
      if (p.kind === "ash") continue;
      const c = cell(p);
      moteNext[i] = moteHead[c];
      moteHead[c] = i;
      scent[c]++;
    }
    for (let i = 0; i < grit.length; i++) {
      const c = cell(grit[i]);
      gritNext[i] = gritHead[c];
      gritHead[c] = i;
      gritScent[c]++;
    }
    for (let i = 0; i < bodies.length; i++) {
      const c = cell(bodies[i]);
      bodyNext[i] = bodyHead[c];
      bodyHead[c] = i;
    }
    for (const list of tipsIn) list.length = 0;
    for (const s of sites) {
      const c = cell(s);
      tipsIn[c].push(s);
      if (s.mass > ROOT) leafScent[c] += s.mass - ROOT;
    }
  }

  // Where bone is idle it is not part of a body's size.
  const massOf = (m: Body) => (idle ? m.oil : m.oil + m.bone);
  // A body with its adult oil is full. It eats again once it has divided.
  const hungry = (m: Body) => m.oil < m.adult;
  const short = (m: Body) => m.bone < quota(m);

  const XZ = X * Z;
  type Kind = Food | "grit";
  type Found = { what: Mote | Site | Body | Grit | undefined; kind: Kind; d: number };
  const seen: Found = { what: undefined, kind: "bloom", d: 0 };
  // The nearest thing this body is able to bite, within one cell's reach.
  function seek(m: Body) {
    const { motes, grit, bodies, t } = S;
    const cx = m.x >> 9,
      cy = m.y >> 9,
      cz = m.z >> 9;
    let best = SENSE * SENSE + 1,
      what: Found["what"],
      kind: Kind = "bloom";
    const food = hungry(m),
      lime = short(m),
      g = gape(m.oil, m.mouth),
      // Particles are one width, so one test covers them all.
      loose = food && fits(g, PARTICLE, S.slip),
      prey = food && S.prey;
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
          if (lime)
            for (let i = gritHead[c]; i >= 0; i = gritNext[i]) {
              const p = grit[i];
              if (p.gone) continue;
              const ax = p.x - m.x,
                ay = p.y - m.y,
                az = p.z - m.z;
              const d = ax * ax + ay * ay + az * az;
              if (d < best || (d === best && what && p.id < what.id)) {
                best = d;
                what = p;
                kind = "grit";
              }
            }
          if (prey)
            for (let i = bodyHead[c]; i >= 0; i = bodyNext[i]) {
              const q = bodies[i];
              // It fits the mouth and is not small enough to slip out.
              if (q.dead || q === m || !fits(g, width(q.oil), S.slip)) continue;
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
  // One fresh unit in four passes straight through.
  function swallow(m: Body, kind: Food, units: number) {
    let kept = 0;
    for (let j = 0; j < units; j++) {
      if ((key(S.stream ^ 0xa5, S.t, m.id * 512 + j) & 3) === 0)
        emit("scrap", m.x, m.y, m.z);
      else kept++;
    }
    m.oil += kept;
    const k = FOODS.indexOf(kind);
    m.ate[k] += kept;
    if (m.ate[0] + m.ate[1] + m.ate[2] + m.ate[3] > 64)
      for (let i = 0; i < 4; i++) m.ate[i] >>= 1;
  }
  function eat(m: Body, what: Mote | Site | Body | Grit, kind: Kind) {
    const t = S.t;
    let amount = 1;
    if (kind === "leaf" && (what as Site).mass <= ROOT) return;
    // Where the food was when it was bitten. A cropped leaf tip drops.
    const at = { x: what.x, y: what.y, z: what.z };
    if (kind === "leaf") {
      const s = what as Site;
      amount = Math.min(1, s.mass - ROOT);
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
    } else if (kind === "flesh") {
      // Swallowed whole. Nothing of it is left to release when it is cleared.
      const q = what as Body;
      amount = q.oil;
      q.oil = 0;
      q.dead = 2;
    } else if (kind === "grit") {
      (what as Grit).gone = true;
      gritScent[cell(what)]--;
    } else {
      (what as Mote).gone = true;
      scent[cell(what)]--;
    }
    m.lastFood = { ...at, kind, amount };
    m.lastMeal = t;
    m.meals++;
    // A mouthful takes time in proportion to its size.
    m.rest = t + REST * amount;
    m.target = -1;
    m.pitch += (clip(at.y - m.y, -256, 256) - m.pitch) >> 3;
    probe.bite?.(m, kind, at, amount, kind === "flesh" ? (what as Body) : undefined);
    // Grit is not food. It is kept whole, as bone.
    if (kind === "grit") m.bone++;
    else swallow(m, kind, amount);
  }

  const want = { x: 0, y: 0, z: 0 };
  function steer(m: Body, what: Found["what"], d2: number) {
    const mass = massOf(m);
    let tx = 0,
      ty = 0,
      tz = 0,
      s = 0;
    if (what) {
      // Close on it at full pace.
      s = stride(m.oil, m.pace);
      const d = Math.max(1, Math.sqrt(d2));
      tx = round((s * (what.x - m.x)) / d);
      ty = round((s * (what.y - m.y)) / d);
      tz = round((s * (what.z - m.z)) / d);
    } else {
      // Follow the smell of what it could bite into a neighbouring cell,
      // else wander.
      const c = cell(m),
        cx = m.x >> 9,
        cy = m.y >> 9,
        cz = m.z >> 9;
      // The same test as for swallowing: a body that cannot take a particle
      // does not follow the smell of particles.
      const food = hungry(m) && fits(gape(m.oil, m.mouth), PARTICLE, S.slip),
        lime = short(m);
      const smell = (i: number) => (food ? scent[i] : 0) + (lime ? gritScent[i] : 0);
      let best = smell(c),
        ox = 0,
        oy = 0,
        oz = 0;
      const look = (i: number, x: number, y: number, z: number) => {
        const v = smell(i);
        if (v > best) {
          best = v;
          ox = x;
          oy = y;
          oz = z;
        }
      };
      if (cx > 0) look(c - 1, -1, 0, 0);
      if (cx < X - 1) look(c + 1, 1, 0, 0);
      if (cz > 0) look(c - X, 0, 0, -1);
      if (cz < Z - 1) look(c + X, 0, 0, 1);
      if (cy > 0) look(c - XZ, 0, -1, 0);
      if (cy < 6) look(c + XZ, 0, 1, 0);
      s = stride(m.oil, m.pace) >> 1;
      if (ox || oy || oz) {
        tx = ox * s;
        ty = oy * s;
        tz = oz * s;
      } else {
        const r = key(S.stream ^ 0x77, S.t, m.id);
        m.heading = (m.heading + (r & 31) - 15 + 360) % 360;
        if (m.x <= marginX + 40 || m.x >= W - marginX - 40) m.heading = (540 - m.heading) % 360;
        if (m.z <= marginZ + 40 || m.z >= L - marginZ - 40) m.heading = (360 - m.heading) % 360;
        tx = (s * cos(m.heading)) >> 10;
        tz = (s * sin(m.heading)) >> 11;
      }
    }
    m.swum += (s - m.swum) >> 3;
    // Oil floats and bone sinks. Water moves everything a little.
    const i = cell(m);
    const lift = idle ? LIFT : Math.trunc((LIFT * (m.oil - 3 * m.bone)) / Math.max(1, mass));
    want.x = tx + (field.u[i] >> 2);
    want.y = ty + lift + (field.v[i] >> 2);
    want.z = tz + (field.w[i] >> 2);
    return s;
  }

  function mutated(g: Genome, id: number): Genome {
    const out = { frame: g.frame, adult: g.adult, pace: g.pace, mark: g.mark, mouth: g.mouth };
    if (!S.mutate) return out;
    let j = 0;
    // The bone recipe does not vary in this world.
    for (const name of ["adult", "pace", "mark", "mouth"] as const) {
      const r = key(S.stream ^ 0x3c, S.t, id * 4 + j++);
      if ((r & 15) !== 0) continue;
      const [lo, hi, step] = RANGE[name];
      out[name] = clip(g[name] + (r & 16 ? step : -step), lo, hi);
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
      const mass = massOf(m);
      if (what && t >= m.rest && d2 <= reach(mass) ** 2) {
        eat(m, what, kind);
        what = undefined;
      }
      const thrust = steer(m, what, d2);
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
        if (m.oil < need(m.adult) && !m.dead) m.dead = 1;
      }
      // Bone beyond the recipe is let go.
      if (m.bone > quota(m)) {
        m.bone--;
        grain(m.x, m.y, m.z);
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
      // A body divides when its recipe is complete. Division halves both
      // stores. Odd units stay with the parent.
      if (m.oil >= m.adult && m.bone >= quota(m)) {
        const oil = m.oil >> 1,
          bone = m.bone >> 1;
        m.oil -= oil;
        m.bone -= bone;
        const donor = m;
        const r = key(S.stream ^ 0x2b, t, m.id);
        const child = make(
          mutated(donor, S.serial + 1),
          m.x + (r & 127) - 64,
          m.y + ((r >>> 7) & 63) - 32,
          m.z + ((r >>> 13) & 127) - 64,
          oil,
          bone,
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
    // The dead leave their bone as grit and their oil as carrion.
    let k = 0;
    for (const m of bodies) {
      if (!m.dead) {
        bodies[k++] = m;
        continue;
      }
      S.deaths++;
      probe.death?.(m, m.dead === 2 ? "eaten" : "starved");
      for (let j = 0; j < m.bone; j++) {
        const r = key(S.stream ^ 0x4e, t, m.id * 64 + j);
        grain(m.x + (r & 63) - 32, m.y + ((r >>> 6) & 63) - 32, m.z + ((r >>> 12) & 63) - 32);
      }
      for (let j = 0; j < m.oil; j++) {
        const r = key(S.stream ^ 0x4f, t, m.id * 64 + j);
        emit("scrap", m.x + (r & 63) - 32, m.y + ((r >>> 6) & 63) - 32, m.z + ((r >>> 12) & 63) - 32);
      }
    }
    bodies.length = k;
    let w = 0;
    for (const p of S.motes) if (!p.gone) S.motes[w++] = p;
    S.motes.length = w;
    w = 0;
    for (const p of S.grit) if (!p.gone) S.grit[w++] = p;
    S.grit.length = w;
  }

  // Matter: sediment, particles, plants and oil. Bone is not matter here.
  function matter() {
    let sum = S.sediment + S.motes.length;
    for (const s of sites) sum += s.mass;
    for (const m of S.bodies) sum += m.oil;
    return sum;
  }
  // Lime: grit and bone, and nothing else.
  function limeOf() {
    let sum = S.grit.length;
    for (const m of S.bodies) sum += m.bone;
    return sum;
  }
  // Fresh matter carries energy. It appears only by photosynthesis and
  // disappears only by burning, by lying on the sand too long, or when an
  // experimenter removes a body.
  function fresh() {
    let sum = 0;
    for (const s of sites) sum += s.mass;
    for (const p of S.motes) if (p.kind !== "ash") sum++;
    for (const m of S.bodies) sum += m.oil;
    return sum;
  }
  // Ledger baselines. A new tank also works out its first water; a fork
  // carries its parent's water as it stands.
  function begin(first = false) {
    if (first) refresh();
    total = matter();
    lime0 = limeOf();
    fresh0 = fresh() - S.growth + S.burns + S.lost + S.culled;
  }
  function check() {
    if (S.sediment < 0 || matter() !== total) throw Error("Matter imbalance");
    if (limeOf() !== lime0) throw Error("Lime imbalance");
    if (fresh() !== fresh0 + S.growth - S.burns - S.lost - S.culled)
      throw Error("Energy imbalance");
    for (const m of S.bodies) {
      if (m.oil < need(m.adult) || m.bone < 0) throw Error("Invalid body");
      if (m.x < 0 || m.x >= W || m.y < 0 || m.y >= H || m.z < 0 || m.z >= L)
        throw Error("Outside tank");
    }
    for (const p of S.grit)
      if (p.x < 0 || p.x >= W || p.y < 0 || p.y >= H || p.z < 0 || p.z >= L)
        throw Error("Grit outside tank");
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
    for (const v of [ARMS.indexOf(S.arm), S.seed, S.stream, +S.mutate, S.slip, +S.prey, S.t, S.serial, S.sediment, S.growth, S.burns, S.lost, S.culled, S.births, S.deaths])
      mix(v);
    for (let i = 0; i < N; i++) mix(field.heat[i]);
    mix(sites.length);
    for (const s of sites) for (const v of [s.id, s.x, s.y, s.z, s.height, s.capacity, s.mass]) mix(v);
    mix(S.bodies.length);
    for (const m of S.bodies) {
      for (const v of [m.id, m.parent, m.founder, m.born, m.gen, m.x, m.y, m.z, m.vx, m.vy, m.vz, m.heading, m.oil, m.bone, m.rest, m.target, m.meals, m.lastMeal, m.pitch, m.swum, m.tag, m.dead, m.frame, m.adult, m.pace, m.mark, m.mouth])
        mix(v);
      for (const v of m.ate) mix(v);
    }
    mix(S.motes.length);
    for (const p of S.motes) {
      mix(p.id);
      mix(p.kind === "bloom" ? 0 : p.kind === "scrap" ? 1 : 2);
      mix(p.born);
      mix(p.settled);
      mix(p.x);
      mix(p.y);
      mix(p.z);
      mix(+p.gone);
    }
    mix(S.grit.length);
    for (const p of S.grit) {
      mix(p.id);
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
    lime: limeOf,
    fresh,
    hash,
    make,
    emit,
    grain,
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
    get grit() {
      return S.grit;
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
    // Experimental interventions. Each keeps both ledgers exact.
    // Removed bodies leave the water whole: their oil goes to the sediment
    // and their bone is scattered over the whole sand, so no carcass is left
    // where they lived. The places are drawn from the caller's stream.
    cull(ids: Set<number>, stream: number) {
      let oil = 0,
        bone = 0,
        k = 0;
      for (const m of S.bodies) {
        if (!ids.has(m.id)) {
          S.bodies[k++] = m;
          continue;
        }
        S.sediment += m.oil;
        S.culled += m.oil;
        oil += m.oil;
        for (let j = 0; j < m.bone; j++) {
          const r = key(stream, m.id, j);
          grain(((r & 8191) * W) / 8192, 0, (((r >>> 13) & 4095) * L) / 4096);
        }
        bone += m.bone;
      }
      S.bodies.length = k;
      return { oil, bone };
    },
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
export type Lime = ReturnType<typeof run>;
