import { dist2 } from "../tidepool/matter.ts";
import {
  H,
  L,
  W,
  cell,
  clip,
  currents,
  key,
  sin,
  sky,
  water,
  type Point,
} from "../tidepool/water.ts";

type Store = Point & { id: number; mass: number; capacity: number };
export type Site = Store & { height: number };
export type Kind = "shoal" | "grazer" | "shrimp" | "jelly" | "hunter";
export type Mover = Store & {
  kind: Kind;
  school: number;
  vx: number;
  vy: number;
  vz: number;
  lastMeal: number;
  lastFood:
    | (Point & {
        id: number;
        source: "leaf" | "scale" | Mote["source"];
        amount: number;
      })
    | null;
  meals: number;
  target: number;
};
export type Mote = Point & {
  id: number;
  source: "bloom" | "waste" | "feed";
  born: number;
  settled: number;
};

const round = Math.round;
const margin = round(W * 0.07);
const origin = 174;
const traits = {
  // Initial stores, cruising speed, bite radius, rest after feeding.
  shoal: { mass: 16, speed: 39, reach: 142, rest: 28 },
  grazer: { mass: 44, speed: 19, reach: 330, rest: 64 },
  shrimp: { mass: 10, speed: 13, reach: 150, rest: 38 },
  hunter: { mass: 58, speed: 51, reach: 490, rest: 140 },
  jelly: { mass: 20, speed: 7, reach: 245, rest: 25 },
};
const schools = [
  [0.26, 0.74, 0.42, 1],
  [0.74, 0.58, 0.6, -1],
  [0.36, 0.31, 0.77, -1],
  [0.6, 0.82, 0.26, 1],
];

// Distances are in Tidepool units. The planting and mobile traits are a
// designed starting community. Only light, current and material then drive it.
export function shallows(seed: number) {
  const field = water();
  const sites: Site[] = [];
  const movers: Mover[] = [];
  const snow: Mote[] = [];
  let t = 0,
    serial = 0,
    sediment = 560,
    growth = 0;
  function tip(s: Site) {
    s.y = round((s.height * (s.mass + 20)) / (s.capacity + 20));
  }
  // Taller banks along the back glass. The front opens onto a shallow bed.
  for (let row = 0; row < 3; row++) {
    for (let j = 0; j < 10; j++) {
      const id = ++serial;
      const r = key(seed, 0, id);
      const f = 0.06 + (j + 0.5) * 0.088 + ((r & 31) - 15) / 900;
      const bank = Math.abs(f - 0.5) * 2;
      const height =
        (0.11 + (2 - row) * 0.065 + bank ** 2 * (0.55 - row * 0.11)) *
        (0.86 + ((r >>> 5) & 31) / 115);
      const s = {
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
  }
  // Each swimmer only has one finite store. Shape and steering differ,
  // but feeding and loss always transfer whole units through that store.
  const headings: number[] = [];
  const phases: number[] = [];
  function add(
    kind: Kind,
    x: number,
    y: number,
    z: number,
    dir: number,
    school = -1,
  ) {
    const id = ++serial;
    const { speed, mass } = traits[kind];
    headings[id] = dir;
    phases[id] = key(seed, 0, id) % 360;
    movers.push({
      id,
      kind,
      school,
      mass,
      capacity: mass + 8,
      meals: 0,
      x: round(x * W),
      y: round(y * H),
      z: round(z * L),
      vx: dir * speed,
      vy: sin(phases[id]) >> 8,
      vz: 0,
      target: -1,
      lastMeal: -1,
      lastFood: null,
    });
  }
  add("grazer", 0.5, 0.49, 0.78, 1);
  add("grazer", 0.16, 0.43, 0.48, 1);
  add("grazer", 0.85, 0.3, 0.72, -1);
  add("grazer", 0.66, 0.24, 0.3, 1);
  add("grazer", 0.39, 0.61, 0.26, -1);
  add("grazer", 0.88, 0.73, 0.34, -1);
  for (const [school, [x, y, z, dir]] of schools.entries()) {
    for (let j = 0; j < 8; j++) {
      const r = key(seed, 0, serial + 1);
      add(
        "shoal",
        x + dir * (((j % 4) - 1.5) * 0.053 - (j >> 2) * 0.025),
        y + ((j >> 2) - 0.5) * 0.07 + ((r & 31) - 16) / 680,
        z + (((r >>> 5) & 31) - 16) / 165,
        dir,
        school,
      );
    }
  }
  for (const [x, z] of [
    [0.17, 0.79],
    [0.42, 0.47],
    [0.54, 0.9],
    [0.76, 0.72],
  ])
    add("shrimp", x, 0.064, z, x < 0.5 ? 1 : -1);
  add("jelly", 0.115, 0.69, 0.74, 1);
  add("jelly", 0.54, 0.67, 0.55, -1);
  add("jelly", 0.795, 0.8, 0.82, 1);

  add("hunter", 0.31, 0.49, 0.89, 1);
  function emit(source: Mote["source"], x: number, y: number, z: number) {
    snow.push({
      id: ++serial,
      source,
      born: t,
      settled: -1,
      x: clip(round(x), 0, W - 1),
      y: clip(round(y), 0, H - 1),
      z: clip(round(z), 0, L - 1),
    });
  }
  for (let j = 0; j < 85; j++) {
    const r = key(seed, 0, serial + 1);
    emit(
      "bloom",
      ((r & 4095) * W) / 4096,
      (((r >>> 12) & 1023) * H) / 1024,
      ((r >>> 22) * L) / 1024,
    );
  }
  function scatter(x: number, y: number, z: number) {
    if (![x, y, z].every(Number.isFinite)) return 0;
    const amount = Math.min(16, sediment);
    sediment -= amount;
    for (let j = 0; j < amount; j++) {
      const r = key(seed, t, serial + 1);
      emit(
        "feed",
        x + (r & 511) - 256,
        y + ((r >>> 9) & 255) - 128,
        z + ((r >>> 17) & 511) - 256,
      );
    }
    return amount;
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
  function grow() {
    for (const s of sites) {
      const r = key(seed, t, s.id);
      if (
        sediment &&
        s.mass < s.capacity &&
        (r & 16383) < (field.light[cell(s)] * 3) >> 1
      ) {
        s.mass++;
        sediment--;
        growth++;
      }
      // Leaves release small food particles near the canopy in moving water.
      if (s.mass > 37 && ((r >>> 16) & 4095) < s.mass - 28) {
        s.mass--;
        emit("bloom", s.x, s.y + 90, s.z);
      }
      tip(s);
    }
  }
  function drift() {
    let n = 0;
    for (const p of snow) {
      const i = cell(p),
        r = key(seed, t, p.id);
      // Short-lived buoyancy carries fresh plant particles into the lit
      // layers. Once spent, they rain through the lower feeding zones.
      const floating = p.source === "bloom" && t - p.born < 94;
      const sink = floating ? -14 : p.source === "waste" ? 12 : 5;
      p.x = clip(p.x + (field.u[i] >> 1) + (r & 7) - 3, 0, W - 1);
      p.z = clip(p.z + (field.w[i] >> 1) + ((r >>> 4) & 7) - 3, 0, L - 1);
      p.y = clip(p.y + round(field.v[i] / 5) - sink, 0, H - 1);
      if (p.y === 0 && p.settled === -1) p.settled = t;
      if (p.settled >= 0 && t - p.settled >= 44) sediment++;
      else snow[n++] = p;
    }
    snow.length = n;
  }
  function seek(m: Mover) {
    if (
      m.mass >= m.capacity ||
      (m.lastMeal >= 0 && t - m.lastMeal < traits[m.kind].rest)
    )
      return;
    let closest: Site | Mote | Mover | undefined;
    let best = Infinity;
    const graze = m.kind === "grazer";
    for (const p of m.kind === "hunter" ? movers : graze ? sites : snow) {
      let range = 0;
      if ("kind" in p) {
        if (p.kind !== "shoal" || p.mass < 12) continue;
        range = 2160;
      } else if ("capacity" in p) {
        if (p.mass < 53 || p.y < 380) continue;
        range = 1430;
      } else {
        // Faecal particles must disperse before scavenging. Shoals take
        // only fresh plankton or dropped food.
        if (p.source === "waste" && (m.kind === "shoal" || t - p.born < 12))
          continue;
        if (m.kind === "shrimp") {
          if (p.y > 485) continue;
          range = 950;
        } else {
          if (p.y < (m.kind === "shoal" ? 740 : 455)) continue;
          range = m.kind === "jelly" ? 620 : p.source === "feed" ? 2048 : 580;
        }
      }
      const d = dist2(m, p);
      if (d > range * range) continue;
      const scent = "source" in p && p.source === "feed" ? 0.14 : 1;
      const score = d * scent * (p.id === m.target ? 0.6 : 1);
      if (score < best) {
        best = score;
        closest = p;
      }
    }
    return closest;
  }
  function eat(m: Mover, p: Site | Mote | Mover) {
    const { id, x, y, z } = p;
    const amount = "height" in p ? Math.min(3, m.capacity - m.mass) : 1;
    m.lastFood = {
      id,
      x,
      y,
      z,
      amount,
      source: "kind" in p ? "scale" : "height" in p ? "leaf" : p.source,
    };
    if ("capacity" in p) {
      p.mass -= amount;
      if ("height" in p) tip(p);
    } else {
      snow.splice(snow.indexOf(p), 1);
    }
    m.mass += amount;
    m.lastMeal = t;
    m.meals++;
    m.target = -1;
  }
  // Resolve steering against a single position/velocity snapshot. A shoal
  // aligns with nearby peers, draws in distant peers and fans out up close.
  const next = movers.map(() => ({ x: 0, y: 0, z: 0 }));
  function steer(m: Mover, p: Site | Mote | Mover | undefined, out: Point) {
    const i = cell(m);
    const phase = phases[m.id],
      wave = sin(phase + t * 2) / 1024;
    const { kind, school } = m;
    const fish = kind === "shoal",
      low = kind === "shrimp",
      bell = kind === "jelly";
    let n = 0,
      cx = 0,
      cy = 0,
      cz = 0,
      ax = 0,
      ay = 0,
      az = 0;
    let awayX = 0,
      awayY = 0,
      awayZ = 0;
    for (const q of movers) {
      if (q === m) continue;
      const dx = q.x - m.x,
        dy = q.y - m.y,
        dz = q.z - m.z;
      const d = dx * dx + dy * dy + dz * dz;
      // A nearby fast swimmer breaks alignment until the school regroups.
      if (fish && q.kind === "hunter" && d < 780 * 780) {
        const pressure = (1 - Math.sqrt(d) / 780) * 0.14;
        awayX -= dx * pressure;
        awayY -= dy * pressure * 1.8;
        awayZ -= dz * pressure;
      }
      if (fish && q.school === school && d < 1830 ** 2) {
        n++;
        cx += dx;
        cy += dy;
        cz += dz;
        ax += q.vx;
        ay += q.vy;
        az += q.vz;
      }
      const room =
        fish && school === q.school
          ? 465
          : (kind === "grazer" ? 320 : 160) + (q.kind === "grazer" ? 320 : 160);
      const near = dx * dx + 2.85 * dy * dy + dz * dz * 0.25;
      if (near < room * room) {
        const push = (room / Math.max(10, Math.sqrt(near)) - 1) * 0.16;
        awayX -= dx * push;
        awayY -= dy * push * 2;
        awayZ -= dz * push * 0.45;
      }
    }
    const centre = m.x + (n ? cx / (n + 1) : 0);
    if (centre < W * 0.165) headings[m.id] = 1;
    if (centre > W * 0.835) headings[m.id] = -1;
    const dir = headings[m.id];
    const speed = traits[kind].speed;
    let x = dir * speed,
      y = 0,
      z = 0;
    if (fish) {
      const lane = schools[school];
      const level =
        lane[1] * H +
        sin(t + school * 79) * 0.35 +
        (field.light[i] - 360) * 0.45;
      x += wave * 4;
      y = clip((level - m.y) / 35, -14, 14) + wave * 6;
      z = (lane[2] * L - m.z) / 48 + sin(phase + t) / 180;
      if (n) {
        x += cx / (n * 42) + (ax / n - x) * 0.34;
        y += cy / (n * 25) + (ay / n - y) * 0.28;
        z += cz / (n * 34) + (az / n - z) * 0.25;
      }
    } else if (bell) {
      x = wave * 7 + field.u[i] * 0.56;
      const pulse = Math.max(0, sin(phase + t * 12) / 1024);
      y = 26 * pulse - 8 + (0.64 * H - m.y) / 115;
      z = sin(t + phase) / 180;
    } else if (low) {
      x *= 0.66 + wave * 0.52;
      y = (162 + sin(phase + t * 3) / 28 - m.y) / 9;
      z = wave * 9;
    } else {
      x *= 1 + wave * 0.2;
      y = (0.44 * H + sin(phase + t) * 0.72 - m.y) / 53;
      z = wave * 10;
    }
    if (kind === "hunter" && !p) {
      x *= 0.43;
      y = (H * 0.55 - m.y) / 42 + wave * 6;
    }
    if (p) {
      const d = Math.max(1, Math.sqrt(dist2(p, m)));
      const feed = "source" in p && p.source === "feed";
      const seek = fish ? (feed ? 0.84 : 0.3) : bell ? 0.42 : 0.86;
      const k = (speed * (feed || kind === "hunter" ? 1.48 : 1.13)) / d;
      x += (k * (p.x - m.x) - x) * seek;
      y += (k * (p.y - m.y) - y) * seek;
      z += (k * (p.z - m.z) - z) * seek;
    }
    const influence = low ? 0.06 : bell ? 0.28 : 0.16;
    x += awayX + field.u[i] * influence;
    y += awayY + field.v[i] * influence;
    z += awayZ + field.w[i] * influence;
    // Ease into the glass turns; hard bounds cover the final integer step.
    function turn(
      v: number,
      aim: number,
      at: number,
      lo: number,
      hi: number,
      max: number,
    ) {
      const target = clip(
        aim,
        Math.max(-max, (lo - at) / 8),
        Math.min(max, (hi - at) / 8),
      );
      const dv = target - v;
      const limit = fish ? 5 : kind === "hunter" ? 7 : 3;
      const change =
        Math.sign(dv) * Math.min(limit, Math.ceil(Math.abs(dv) / 6));
      const velocity = v + change;
      const room = velocity >= 0 ? hi - at : at - lo;
      // Reserve the full integer stopping distance before the next glass turn.
      let speed = Math.abs(velocity);
      while (speed > 0) {
        const steps = Math.ceil(speed / limit);
        if (steps * speed - (limit * steps * (steps - 1)) / 2 <= room) break;
        speed--;
      }
      return Math.sign(velocity) * speed;
    }
    out.x = turn(m.vx, x, m.x, margin, W - margin, fish ? 48 : speed + 8);
    out.y = turn(
      m.vy,
      y,
      m.y,
      low ? 86 : fish ? 605 : bell ? 800 : 390,
      low ? 440 : H - 325,
      low ? 7 : kind === "hunter" ? 35 : fish ? 25 : 18,
    );
    out.z = turn(
      m.vz,
      z,
      m.z,
      140,
      L - 140,
      kind === "hunter" ? 32 : fish ? 24 : 14,
    );
  }

  function step() {
    t++;
    refresh();
    grow();
    drift();
    // Rotate contested feeding priority. Touching one mote removes it
    // immediately. Detritus shed later cannot be eaten until the next tick.
    for (let j = 0; j < movers.length; j++) {
      const k = (t + j) % movers.length,
        m = movers[k];
      let p = seek(m);
      m.target = p?.id ?? -1;
      if (
        p &&
        dist2(m, p) <= traits[m.kind].reach ** 2 &&
        (m.kind === "jelly" || (p.x - m.x) * m.vx >= 0)
      ) {
        eat(m, p);
        p = undefined;
      }
      steer(m, p, next[k]);
    }
    for (let k = 0; k < movers.length; k++) {
      const m = movers[k],
        v = next[k];
      m.vx = v.x;
      m.vy = v.y;
      m.vz = v.z;
      m.x += m.vx;
      m.y += m.vy;
      m.z += m.vz;
      if (
        m.target !== -1 &&
        m.kind !== "grazer" &&
        m.kind !== "hunter" &&
        !snow.some((p) => p.id === m.target)
      )
        m.target = -1;
      const excess = m.mass - traits[m.kind].mass + 6;
      if (excess > 0 && (key(seed, t, m.id) & 511) < excess) {
        m.mass--;
        emit("waste", m.x, m.y - 140, m.z);
      }
    }
  }
  function matter() {
    return (
      sediment +
      snow.length +
      sites.reduce((sum, p) => sum + p.mass, 0) +
      movers.reduce((sum, p) => sum + p.mass, 0)
    );
  }
  const total = matter();
  function check() {
    if (sediment < 0 || !Number.isInteger(sediment) || matter() !== total)
      throw Error("Matter imbalance");
    for (const p of [...sites, ...movers, ...snow]) {
      if (
        !Number.isInteger(p.x) ||
        !Number.isInteger(p.y) ||
        !Number.isInteger(p.z) ||
        p.x < 0 ||
        p.x >= W ||
        p.y < 0 ||
        p.y >= H ||
        p.z < 0 ||
        p.z >= L
      )
        throw Error("Outside tank");
      if (
        "mass" in p &&
        (!Number.isInteger(p.mass) || p.mass <= 0 || p.mass > p.capacity)
      )
        throw Error("Invalid store");
    }
  }
  return {
    step,
    scatter,
    check,
    matter,
    field,
    sites,
    movers,
    snow,
    sky: () => sky(t + origin, "ocean"),
    get t() {
      return t;
    },
    get growth() {
      return growth;
    },
    get sediment() {
      return sediment;
    },
  };
}
export type Shallows = ReturnType<typeof shallows>;
