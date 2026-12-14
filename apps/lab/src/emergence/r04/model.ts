// Round 4 · Veer. Gape's world with the steering rule taken out of the
// author's hands: a body carries five inherited weights that say how hard it
// swims toward or away from what it senses. Eating is by contact.
// Rules in prose: docs/emergence/rounds/04/PLAN.md. Lime and bone, which
// Gape carried and did not use, are gone from this file. The `gape` arm is
// round 3's world, body for body (apps/lab/test/emergence-r04.test.ts).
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
  | "veer" // inherited steering, with a sense that tells wider from narrower
  | "plain" // inherited steering, one sense for all other bodies
  | "shadow" // weights inherited and mutating, every body steers by the founder's
  | "scramble" // veer, but a newborn takes its weights from any living body, not its parent
  | "no-prey" // veer, but a body is never food
  | "gape" // round 3's world: the authored steering rule
  | "remains"; // gape, and what passes through a mouth leaves as one particle
export const ARMS: Arm[] = ["veer", "plain", "shadow", "scramble", "no-prey", "gape", "remains"];
// How a body's swimming is decided. rule: the author's. own: its inherited
// weights. founder: the founder's weights, whatever it inherited.
export type Steering = "rule" | "own" | "founder";
export const STEERING: Record<Arm, Steering> = {
  veer: "own",
  plain: "own",
  shadow: "founder",
  scramble: "own",
  "no-prey": "own",
  gape: "rule",
  remains: "rule",
};
// A thing slips out of a mouth more than this many times its width.
export const SLIP = 2;
// The width of a one-unit particle, in the units widths are counted in.
export const PARTICLE = 16;
export type Food = "bloom" | "scrap" | "leaf" | "flesh" | "remains";
export const FOODS: Food[] = ["bloom", "scrap", "leaf", "flesh", "remains"];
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
}
export const WEIGHTS = ["food", "small", "large", "up", "roam"] as const;
// A founder can take a particle at every size it lives at: its gape runs
// from 17 at 4 oil to 26 at 15. It follows food and roams, and takes no
// notice of bodies or of up.
export const FOUNDER: Genome = { adult: 16, pace: 4, mark: 32, mouth: 11, food: 6, small: 0, large: 0, up: 0, roam: 4 };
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
  oil: number; // units of matter: 1, except for remains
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
    dead: 0 | 1 | 2; // alive, starved, eaten
  };
export interface Probe {
  bite?(b: Body, kind: Food, at: Point, amount: number, victim?: Body): void;
  birth?(parent: Body, child: Body): void;
  death?(b: Body, cause: "starved" | "eaten"): void;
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
  steering: Steering;
  sized: boolean; // whether a body tells wider bodies from narrower ones
  prey: boolean; // whether a body can be swallowed
  pellets: boolean; // whether what passes through a mouth leaves as one particle
  scramble: boolean; // whether weights come from any living body and not the parent
  // Set by an experimenter, by class of mouth. 1: large-mouthed bodies do not
  // sense smaller bodies. 2: small-mouthed bodies do not sense larger ones.
  // 4: large-mouthed bodies do not sense food.
  deaf: number;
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
  const arm = options.arm ?? "veer";
  const S: State = {
    seed,
    stream: seed,
    arm,
    mutate: options.mutate ?? true,
    steering: STEERING[arm],
    sized: arm !== "plain",
    prey: arm !== "no-prey",
    pellets: arm === "remains",
    scramble: arm === "scramble",
    deaf: 0,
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

  // A body with its adult oil is full. It eats again once it has divided.
  const hungry = (m: Body) => m.oil < m.adult;

  const XZ = X * Z;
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
      loose = food && (S.pellets || fits(g, PARTICLE)),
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
              if (S.pellets && !fits(g, width(p.oil))) continue;
              const ax = p.x - m.x,
                ay = p.y - m.y,
                az = p.z - m.z;
              const d = ax * ax + ay * ay + az * az;
              if (d < best || (d === best && what && p.id < what.id)) {
                best = d;
                what = p;
                kind = p.oil > 1 ? "remains" : (p.kind as Food);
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
  // Each unit of a meal has one chance in four of passing straight through.
  // What passes leaves as a scrap a unit, or, where remains are kept
  // together, as one particle.
  function swallow(m: Body, kind: Food, units: number) {
    let kept = 0,
      passed = 0;
    for (let j = 0; j < units; j++) {
      if ((key(S.stream ^ 0xa5, S.t, m.id * 512 + j) & 3) === 0) {
        if (S.pellets) passed++;
        else emit("scrap", m.x, m.y, m.z);
      } else kept++;
    }
    if (passed) emit("scrap", m.x, m.y, m.z, passed);
    m.oil += kept;
    const k = FOODS.indexOf(kind);
    m.ate[k] += kept;
    if (m.ate[0] + m.ate[1] + m.ate[2] + m.ate[3] + m.ate[4] > 64)
      for (let i = 0; i < 5; i++) m.ate[i] >>= 1;
  }
  function eat(m: Body, what: Mote | Site | Body, kind: Kind) {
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
    swallow(m, kind, amount);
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
  // The line between the two classes of mouth, used only to deafen one class.
  const big = (m: Body) => feeding(m) > PARTICLE * SLIP;
  function sense(m: Body) {
    const { motes, bodies } = S;
    const cx = m.x >> 9,
      cy = m.y >> 9,
      cz = m.z >> 9,
      mine = width(m.oil),
      deaf = S.deaf ? (big(m) ? S.deaf & 5 : S.deaf & 2) : 0;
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
          for (let i = deaf & 4 ? -1 : moteHead[c]; i >= 0; i = moteNext[i]) {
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
            // 3: narrower, or any body where sizes are not told apart. 6: wider.
            const at = !S.sized || theirs < mine ? 3 : theirs > mine ? 6 : -1;
            if (at < 0 || (at === 3 && deaf & 1) || (at === 6 && deaf & 2)) continue;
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
    const w = S.steering === "founder" ? FOUNDER : m;
    sense(m);
    const most = stride(m.oil, m.pace);
    const r = key(S.stream ^ 0x77, S.t, m.id);
    m.heading = (m.heading + (r & 31) - 15 + 360) % 360;
    if (m.x <= marginX + 40 || m.x >= W - marginX - 40) m.heading = (540 - m.heading) % 360;
    if (m.z <= marginZ + 40 || m.z >= L - marginZ - 40) m.heading = (360 - m.heading) % 360;
    const far = S.sized ? w.large : 0;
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
    want.y = ty + LIFT + (field.v[i] >> 2);
    want.z = tz + (field.w[i] >> 2);
    return s;
  }
  // Round 3's rule, for the arms that keep it.
  function steer(m: Body, what: Found["what"], d2: number) {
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
      // Where remains come in many widths, the smell a body follows is that
      // of the particles its mouth can take, each by its own width.
      const g = gape(m.oil, m.mouth),
        food = hungry(m) && (S.pellets || fits(g, PARTICLE));
      const smell = (i: number) => {
        if (!food) return 0;
        if (!S.pellets) return scent[i];
        let sum = 0;
        for (let k = moteHead[i]; k >= 0; k = moteNext[k]) {
          const p = S.motes[k];
          if (!p.gone && fits(g, width(p.oil))) sum += p.oil;
        }
        return sum;
      };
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
    probe.move?.(m, tx, ty, tz);
    // Oil floats. Water moves everything a little.
    const i = cell(m);
    want.x = tx + (field.u[i] >> 2);
    want.y = ty + LIFT + (field.v[i] >> 2);
    want.z = tz + (field.w[i] >> 2);
    return s;
  }

  function mutated(g: Genome, id: number): Genome {
    const out: Genome = { adult: g.adult, pace: g.pace, mark: g.mark, mouth: g.mouth, food: g.food, small: g.small, large: g.large, up: g.up, roam: g.roam };
    // Where weights are scrambled, they are those of a body drawn from all
    // bodies alive in the tank at this birth (the parent is one), and then
    // mutate like anyone's.
    if (S.scramble) {
      const living = S.bodies.filter((m) => !m.dead);
      const donor = living[key(S.stream ^ 0x6e, S.t, id) % living.length];
      for (const name of WEIGHTS) out[name] = donor[name];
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
      const thrust = S.steering === "rule" ? steer(m, what, d2) : veer(m);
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
        if (m.oil < need(m.adult) && !m.dead) m.dead = 1;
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
      // A body divides at its adult oil. The odd unit stays with the parent.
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
    for (const v of [ARMS.indexOf(S.arm), S.seed, S.stream, +S.mutate, ["rule", "own", "founder"].indexOf(S.steering), +S.sized, +S.prey, +S.pellets, +S.scramble, S.deaf, S.t, S.serial, S.sediment, S.growth, S.burns, S.lost, S.births, S.deaths])
      mix(v);
    for (let i = 0; i < N; i++) mix(field.heat[i]);
    mix(sites.length);
    for (const s of sites) for (const v of [s.id, s.x, s.y, s.z, s.height, s.capacity, s.mass]) mix(v);
    mix(S.bodies.length);
    for (const m of S.bodies) {
      for (const v of [m.id, m.parent, m.founder, m.born, m.gen, m.x, m.y, m.z, m.vx, m.vy, m.vz, m.heading, m.oil, m.rest, m.target, m.meals, m.lastMeal, m.pitch, m.swum, m.work, m.tag, m.dead, m.adult, m.pace, m.mark, m.mouth, m.food, m.small, m.large, m.up, m.roam])
        mix(v);
      for (const v of m.ate) mix(v);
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
    fork(salt = 0, options: { mutate?: boolean; deaf?: number; probe?: Probe } = {}) {
      const copy = structuredClone(S);
      if (salt) copy.stream = (copy.stream ^ Math.imul(salt, 0x9e3779b1)) >>> 0;
      if (options.mutate !== undefined) copy.mutate = options.mutate;
      if (options.deaf !== undefined) copy.deaf = options.deaf;
      const tank = run(copy, options.probe ?? {});
      tank.begin();
      return tank;
    },
    // Experimental interventions. Neither moves any matter.
    // Give bodies the two weights on other bodies of some donor, and nothing
    // else: where a body is, what it holds and how it meets food stay its own.
    graft(weights: Map<number, { small: number; large: number }>) {
      for (const m of S.bodies) {
        const w = weights.get(m.id);
        if (!w) continue;
        m.small = w.small;
        m.large = w.large;
      }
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
export type Tank = ReturnType<typeof run>;
