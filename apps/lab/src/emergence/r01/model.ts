// Round 1 · Ballast. One kind of resident, made of oil and bone.
// Rules in prose: docs/emergence/rounds/01/PLAN.md. All state is integer and
// every unit of matter is accounted for on every tick.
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
} from "../../tidepool/water.ts";

export type Arm =
  | "evolve" // the mechanism as written
  | "clone" // no mutation: identical bodies
  | "standing" // no mutation: founders drawn across the whole gene range
  | "shuffle" // a newborn's genes come from a random living body
  | "weightless" // bone still gates biting but weighs nothing
  | "ungated" // bone still weighs, anyone may bite a leaf, nobody bites a body
  | "free" // bone does nothing at all
  | "stirred"; // loose particles are moved to random places
export type Food = "bloom" | "scrap" | "leaf" | "flesh";
export const FOODS: Food[] = ["bloom", "scrap", "leaf", "flesh"];
export interface Genome {
  frame: number; // bone the body builds, in 16ths of its flesh
  adult: number; // flesh at which the body divides
  pace: number; // cruising thrust
  mark: number; // read by nothing
}
export const FOUNDER: Genome = { frame: 0, adult: 16, pace: 4, mark: 32 };
export const RANGE: Record<keyof Genome, [number, number, number]> = {
  // lowest, highest, mutational step
  frame: [0, 16, 1],
  adult: [8, 120, 2],
  pace: [1, 8, 1],
  mark: [0, 63, 1],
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
  h: number; // in stirred water, the height the particle would have had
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
    bone: number;
    rest: number;
    target: number;
    meals: number;
    lastMeal: number;
    lastFood: (Point & { kind: Food; amount: number }) | null;
    ate: [number, number, number, number]; // recent matter by origin
    pitch: number; // where bites come from, above (+) or below (-)
    swum: number; // recent thrust
    dead: 0 | 1 | 2; // alive, starved, eaten
  };
export interface Probe {
  bite?(b: Body, kind: Food, at: Point, amount: number, victim?: Body): void;
  birth?(parent: Body, child: Body): void;
  death?(b: Body, cause: "starved" | "eaten"): void;
}
export interface Options {
  arm?: Arm;
  founders?: { genome: Genome; count: number }[];
  mutate?: boolean;
  probe?: Probe;
}

// Shared constants. None of them names a species, a depth or a diet.
export const LEAF = 2; // hardness of a leaf tip
export const ROOT = 50; // half of every plant is stem that cannot be bitten off
const SENSE = 512; // one water cell
const REST = 10; // ticks between bites
const LIFT = 16; // buoyant drift of a body made only of oil
const ACC = 6; // largest change of speed per tick
const SETTLE = 150; // ticks a particle lies on the sand
const FRESH = 12; // ticks before a scrap can be eaten
const BASAL = 34; // burn chance per unit of mass^(3/4), out of 65536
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
export const gape = (mass: number) => 1 + Math.floor(mass / 24);
// A body cannot burn its own structure: below this much flesh it dies.
export const need = (adult: number) => adult >> 2;

export function ballast(seed: number, options: Options = {}) {
  const arm = options.arm ?? "evolve";
  const probe = options.probe ?? {};
  const mutate = options.mutate ?? (arm !== "clone" && arm !== "standing");
  const weighs = arm !== "free" && arm !== "weightless";
  const bites = arm !== "free" && arm !== "ungated";
  const stirred = arm === "stirred";
  const field = water();
  const sites: Site[] = [];
  let bodies: Body[] = [];
  let motes: Mote[] = [];
  let t = 0,
    serial = 0,
    sediment = 0,
    growth = 0,
    burns = 0,
    lost = 0,
    stocked = 0,
    births = 0,
    deaths = 0;
  const origin = 174;

  function tip(s: Site) {
    s.y = round((s.height * (s.mass + 20)) / (s.capacity + 20));
  }
  // The planting is Shallows' own: taller banks along the back glass.
  for (let row = 0; row < 3; row++)
    for (let j = 0; j < 10; j++) {
      const id = ++serial;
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
      sites.push(s);
    }

  function make(g: Genome, x: number, y: number, z: number, oil: number, bone: number, parent?: Body): Body {
    const id = ++serial;
    const r = key(seed, t, id);
    return {
      ...g,
      id,
      parent: parent?.id ?? 0,
      founder: parent?.founder ?? id,
      born: t,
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
      rest: t + REST,
      target: -1,
      meals: 0,
      lastMeal: -1,
      lastFood: null,
      ate: parent
        ? (parent.ate.map((v) => v >> 1) as Body["ate"])
        : [0, 0, 0, 0],
      pitch: parent?.pitch ?? 0,
      swum: parent?.swum ?? 0,
      dead: 0,
    };
  }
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
      let g = genome;
      if (arm === "standing" && !options.founders) {
        // Variation without mutation: every gene drawn across its range.
        const v = key(seed, 4, index);
        g = {
          frame: v % 17,
          adult: 8 + 2 * ((v >>> 8) % 57),
          pace: 1 + ((v >>> 16) & 7),
          mark: (v >>> 24) & 63,
        };
      }
      const oil = need(g.adult) + 6;
      if (oil > spare) break place;
      spare -= oil;
      bodies.push(
        make(g, ((r & 8191) * W) / 8192, (((r >>> 13) & 1023) * H) / 1024, ((q & 4095) * L) / 4096, oil, 0),
      );
    }
  sediment = 2600;

  function emit(kind: Mote["kind"], x: number, y: number, z: number) {
    motes.push({
      id: ++serial,
      kind,
      born: t,
      settled: -1,
      gone: false,
      x: clip(round(x), 0, W - 1),
      y: clip(round(y), 0, H - 1),
      z: clip(round(z), 0, L - 1),
      h: clip(round(y), 0, H - 1),
    });
  }
  for (let j = 0; j < 120 + spare; j++) {
    const r = key(seed, 3, j);
    emit("bloom", ((r & 4095) * W) / 4096, (((r >>> 12) & 1023) * H) / 1024, ((r >>> 22) * L) / 1024);
  }

  function refresh() {
    field.drag.fill(0);
    field.shade.fill(0);
    for (const s of sites) {
      const i = cell(s);
      field.shade[i] += s.mass * 2;
      field.drag[i] += s.mass;
    }
    currents(field, origin + t, "ocean");
  }
  refresh();

  // Sunlight turns spent sediment into fresh matter, in proportion to the
  // plant that catches it, stem included: a plant cropped to its stem still
  // makes half what a full one does. Half of what a plant makes stays as leaf.
  // The other half, and everything a full plant makes, leaves the tip as a
  // particle.
  function grow() {
    for (const s of sites) {
      const r = key(seed, t, s.id);
      if (sediment && (r & 0x3fffff) < field.light[cell(s)] * s.mass * 18) {
        sediment--;
        growth++;
        if (s.mass < s.capacity && (r >>> 22) & 1) s.mass++;
        else emit("bloom", s.x, s.y + 90, s.z);
      }
      tip(s);
    }
  }
  function drift() {
    let n = 0;
    for (const p of motes) {
      if (p.gone) continue;
      const i = cell(p),
        r = key(seed, t, p.id);
      const floating = p.kind === "bloom" && t - p.born < 94;
      const sink = floating ? -14 : p.kind === "bloom" ? 5 : 12;
      const fall = round(field.v[i] / 5) - sink;
      if (!stirred) {
        p.x = clip(p.x + (field.u[i] >> 1) + (r & 7) - 3, 0, W - 1);
        p.z = clip(p.z + (field.w[i] >> 1) + ((r >>> 4) & 7) - 3, 0, L - 1);
        p.y = clip(p.y + fall, 0, H - 1);
        if (p.y === 0 && p.settled === -1) p.settled = t;
      } else if (p.settled < 0) {
        // The water column is mixed. A particle rises and sinks on its usual
        // schedule, kept as a hidden height, so it reaches the sand when it
        // would have. Where it is meanwhile is redrawn every 32 ticks.
        p.h = clip(p.h + fall, 0, H - 1);
        if (p.h === 0) {
          p.y = 0;
          p.settled = t;
        } else if (((t + p.id) & 31) === 0) {
          const q = key(seed ^ 0x51, t, p.id);
          p.x = ((q & 4095) * W) >> 12;
          p.y = 1 + ((((q >>> 12) & 1023) * (H - 2)) >> 10);
          p.z = ((q >>> 22) * L) >> 10;
        }
      }
      // Whatever lies on the sand long enough is mineralised.
      if (p.settled >= 0 && t - p.settled >= SETTLE) {
        sediment++;
        if (p.kind !== "ash") lost++;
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
      scent[c]++;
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

  const XZ = X * Z;
  type Found = { what: Mote | Site | Body | undefined; kind: Food; d: number };
  const found: Found = { what: undefined, kind: "bloom", d: 0 };
  // The nearest fresh thing this body is able to bite, within one cell's reach.
  function seek(m: Body) {
    const cx = m.x >> 9,
      cy = m.y >> 9,
      cz = m.z >> 9;
    let best = SENSE * SENSE + 1,
      what: Found["what"],
      kind: Food = "bloom";
    const leafy = !bites || m.bone >= LEAF;
    const mass = m.oil + m.bone;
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
          if (leafy)
            for (const s of tipsIn[c]) {
              if (s.mass <= ROOT) continue;
              const ax = s.x - m.x,
                ay = s.y - m.y,
                az = s.z - m.z;
              const d = ax * ax + ay * ay + az * az;
              if (d < best) {
                best = d;
                what = s;
                kind = "leaf";
              }
            }
          if (bites && m.bone > 0)
            for (let i = bodyHead[c]; i >= 0; i = bodyNext[i]) {
              const q = bodies[i];
              // Softer than the biter, and small enough to get a mouth around.
              if (q.dead || q.bone >= m.bone || 2 * (q.oil + q.bone) > mass || q === m) continue;
              const ax = q.x - m.x,
                ay = q.y - m.y,
                az = q.z - m.z;
              const d = ax * ax + ay * ay + az * az;
              if (d < best) {
                best = d;
                what = q;
                kind = "flesh";
              }
            }
        }
      }
    }
    found.what = what;
    found.kind = kind;
    found.d = best;
    return what;
  }
  // One fresh unit in four passes straight through.
  function swallow(m: Body, kind: Food, units: number) {
    let kept = 0;
    for (let j = 0; j < units; j++) {
      if ((key(seed ^ 0xa5, t, m.id * 8 + j) & 3) === 0)
        emit("scrap", m.x, m.y, m.z);
      else kept++;
    }
    m.oil += kept;
    const k = FOODS.indexOf(kind);
    m.ate[k] += kept;
    if (m.ate[0] + m.ate[1] + m.ate[2] + m.ate[3] > 64)
      for (let i = 0; i < 4; i++) m.ate[i] >>= 1;
  }
  function eat(m: Body, what: Mote | Site | Body, kind: Food) {
    let amount = 1;
    if (kind === "leaf" && (what as Site).mass <= ROOT) return;
    // Where the food was when it was bitten. A cropped leaf tip drops.
    const at = { x: what.x, y: what.y, z: what.z };
    if (kind === "leaf") {
      const s = what as Site;
      amount = Math.min(gape(m.oil + m.bone), s.mass - ROOT);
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
      const q = what as Body;
      amount = Math.min(gape(m.oil + m.bone), q.oil);
      q.oil -= amount;
      if (q.oil < need(q.adult)) q.dead = 2;
    } else {
      (what as Mote).gone = true;
      scent[cell(what)]--;
    }
    m.lastFood = { ...at, kind, amount };
    m.lastMeal = t;
    m.meals++;
    m.rest = t + REST;
    m.target = -1;
    m.pitch += (clip(at.y - m.y, -256, 256) - m.pitch) >> 3;
    probe.bite?.(m, kind, at, amount, kind === "flesh" ? (what as Body) : undefined);
    swallow(m, kind, amount);
  }

  const want = { x: 0, y: 0, z: 0 };
  function steer(m: Body, what: Found["what"], d2: number) {
    const mass = m.oil + m.bone;
    let tx = 0,
      ty = 0,
      tz = 0,
      s = 0;
    if (what) {
      // Close on the food at full pace.
      s = stride(m.oil, m.pace);
      const d = Math.max(1, Math.sqrt(d2));
      tx = round((s * (what.x - m.x)) / d);
      ty = round((s * (what.y - m.y)) / d);
      tz = round((s * (what.z - m.z)) / d);
    } else {
      // Follow the smell of bitable food into a neighbouring cell, else wander.
      const c = cell(m),
        cx = m.x >> 9,
        cy = m.y >> 9,
        cz = m.z >> 9;
      const leafy = !bites || m.bone >= LEAF;
      const smell = (i: number) => scent[i] + (leafy ? leafScent[i] >> 3 : 0);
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
        const r = key(seed ^ 0x77, t, m.id);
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
    // Where bone is weightless, every body rises like a boneless one.
    const lift = weighs ? Math.trunc((LIFT * (m.oil - 3 * m.bone)) / Math.max(1, mass)) : LIFT;
    want.x = tx + (field.u[i] >> 2);
    want.y = ty + lift + (field.v[i] >> 2);
    want.z = tz + (field.w[i] >> 2);
    return s;
  }

  function mutated(g: Genome, id: number): Genome {
    const out = { ...g };
    if (!mutate) return out;
    let j = 0;
    for (const name of ["frame", "adult", "pace", "mark"] as const) {
      const r = key(seed ^ 0x3c, t, id * 4 + j++);
      if ((r & 15) !== 0) continue;
      const [lo, hi, step] = RANGE[name];
      out[name] = clip(g[name] + (r & 16 ? step : -step), lo, hi);
    }
    return out;
  }

  function step() {
    t++;
    refresh();
    grow();
    drift();
    bucket();
    const n = bodies.length;
    const newborn: Body[] = [];
    // Rotate who goes first. A particle taken this tick is gone for the rest.
    for (let j = 0; j < n; j++) {
      const m = bodies[(t + j) % n];
      if (m.dead) continue;
      let what = seek(m),
        kind = found.kind,
        d2 = found.d;
      m.target = what?.id ?? -1;
      const mass = m.oil + m.bone;
      if (what && t >= m.rest && d2 <= reach(mass) ** 2) {
        eat(m, what, kind);
        what = undefined;
      }
      const thrust = steer(m, what, d2);
      m.vx += clip(want.x - m.vx, -ACC, ACC);
      m.vy += clip(want.y - m.vy, -ACC, ACC);
      m.vz += clip(want.z - m.vz, -ACC, ACC);
      // Living and swimming burn oil. The ash becomes bone or is shed.
      const cost =
        ((BASAL * power16[Math.min(MAX, mass)]) >> 4) +
        // Power against drag grows with the cube of speed.
        Math.floor((thrust * thrust * thrust * area16[Math.min(MAX, mass)]) / 4096);
      if ((key(seed ^ 0x19, t, m.id) & 65535) < cost) {
        m.oil--;
        burns++;
        if (m.bone < (m.oil * m.frame) >> 4) m.bone++;
        else emit("ash", m.x, m.y, m.z);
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
      // Division halves both stores. Odd units stay with the parent.
      if (m.oil >= m.adult) {
        const oil = m.oil >> 1,
          bone = m.bone >> 1;
        m.oil -= oil;
        m.bone -= bone;
        let donor = m;
        if (arm === "shuffle") {
          // The genes of a random living body, which may be the parent.
          // A draw that lands on a body that died this tick is drawn again.
          let i = key(seed ^ 0x6d, t, m.id) % bodies.length;
          for (let k = 1; bodies[i].dead; k++)
            i = key(seed ^ 0x6d ^ (k << 8), t, m.id) % bodies.length;
          donor = bodies[i];
        }
        const r = key(seed ^ 0x2b, t, m.id);
        const child = make(
          mutated(donor, serial + 1),
          m.x + (r & 127) - 64,
          m.y + ((r >>> 7) & 63) - 32,
          m.z + ((r >>> 13) & 127) - 64,
          oil,
          bone,
          m,
        );
        // A newborn too small for the adult size it was handed cannot live.
        // Only shuffled genes can do this.
        if (child.oil < need(child.adult)) child.dead = 1;
        newborn.push(child);
        births++;
        probe.birth?.(m, child);
      }
    }
    for (const b of newborn) bodies.push(b);
    // The dead leave their bone behind as spent particles.
    let k = 0;
    for (const m of bodies) {
      if (!m.dead) {
        bodies[k++] = m;
        continue;
      }
      deaths++;
      probe.death?.(m, m.dead === 2 ? "eaten" : "starved");
      for (let j = 0; j < m.bone; j++) {
        const r = key(seed ^ 0x4e, t, m.id * 64 + j);
        emit("ash", m.x + (r & 63) - 32, m.y + ((r >>> 6) & 63) - 32, m.z + ((r >>> 12) & 63) - 32);
      }
      // What flesh is left is carrion: fresh scraps anyone may eat.
      for (let j = 0; j < m.oil; j++) {
        const r = key(seed ^ 0x4f, t, m.id * 64 + j);
        emit("scrap", m.x + (r & 63) - 32, m.y + ((r >>> 6) & 63) - 32, m.z + ((r >>> 12) & 63) - 32);
      }
    }
    bodies.length = k;
    let w = 0;
    for (const p of motes) if (!p.gone) motes[w++] = p;
    motes.length = w;
  }

  function matter() {
    let sum = sediment + motes.length;
    for (const s of sites) sum += s.mass;
    for (const m of bodies) sum += m.oil + m.bone;
    return sum;
  }
  // Fresh matter carries energy. It appears only by photosynthesis and
  // disappears only by burning or by lying on the sand too long.
  function fresh() {
    let sum = 0;
    for (const s of sites) sum += s.mass;
    for (const p of motes) if (p.kind !== "ash") sum++;
    for (const m of bodies) sum += m.oil;
    return sum;
  }
  const total = matter(),
    fresh0 = fresh();
  function check() {
    if (sediment < 0 || matter() !== total) throw Error("Matter imbalance");
    if (fresh() !== fresh0 + growth - burns - lost + stocked)
      throw Error("Energy imbalance");
    for (const m of bodies) {
      if (m.oil < need(m.adult) || m.bone < 0) throw Error("Invalid body");
      if (m.x < 0 || m.x >= W || m.y < 0 || m.y >= H || m.z < 0 || m.z >= L)
        throw Error("Outside tank");
    }
    for (const s of sites)
      if (s.mass < ROOT - 4 || s.mass > s.capacity) throw Error("Invalid plant");
  }
  // FNV-1a over canonical integer state, for replay and pinning.
  function hash() {
    let h = 0x811c9dc5;
    const mix = (v: number) => {
      h = Math.imul(h ^ (v & 0xffff), 0x01000193);
      h = Math.imul(h ^ (v >>> 16), 0x01000193);
    };
    mix(t);
    mix(sediment);
    mix(serial);
    mix(growth);
    mix(burns);
    for (let i = 0; i < N; i++) mix(field.heat[i]);
    for (const s of sites) mix(s.mass);
    for (const m of bodies) {
      mix(m.id);
      mix(m.x);
      mix(m.y);
      mix(m.z);
      mix(m.oil);
      mix(m.bone);
      mix(m.frame * 65536 + m.adult * 256 + m.pace * 64 + m.mark);
    }
    for (const p of motes) {
      mix(p.id);
      mix(p.x + p.y * 8192);
      mix(p.z);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
  }
  return {
    step,
    check,
    matter,
    fresh,
    hash,
    field,
    sites,
    arm,
    seed,
    get bodies() {
      return bodies;
    },
    get motes() {
      return motes;
    },
    sky: () => sky(t + origin, "ocean"),
    // Experimental interventions. Each keeps matter exactly conserved.
    scramble() {
      for (const m of bodies) {
        const r = key(seed ^ 0x5a, t, m.id),
          q = key(seed ^ 0x5b, t, m.id);
        m.x = clip(round(((r & 8191) * W) / 8192), marginX, W - marginX);
        m.y = clip(round((((r >>> 13) & 1023) * H) / 1024), floorY, ceilY);
        m.z = clip(round(((q & 4095) * L) / 4096), marginZ, L - marginZ);
      }
    },
    stock(genome: Genome, count: number, oil = need(genome.adult) + 6) {
      // Draws matter from the sediment to plant new bodies. The experimenter
      // supplies their energy, and the ledger records it.
      let made = 0;
      for (let j = 0; j < count && sediment >= oil; j++) {
        sediment -= oil;
        stocked += oil;
        const r = key(seed ^ 0x5c, t, serial + 1),
          q = key(seed ^ 0x5d, t, serial + 1);
        bodies.push(make(genome, ((r & 8191) * W) / 8192, (((r >>> 13) & 1023) * H) / 1024, ((q & 4095) * L) / 4096, oil, 0));
        made++;
      }
      return made;
    },
    get t() {
      return t;
    },
    get sediment() {
      return sediment;
    },
    get growth() {
      return growth;
    },
    get burns() {
      return burns;
    },
    get births() {
      return births;
    },
    get deaths() {
      return deaths;
    },
  };
}
export type Ballast = ReturnType<typeof ballast>;
