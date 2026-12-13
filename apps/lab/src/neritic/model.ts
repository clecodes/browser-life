import { shallows, type Mote, type Site } from "../shallows/model.ts";
import {
  cell,
  clip,
  cos,
  currents,
  H,
  key,
  L,
  sin,
  sky,
  W,
  water,
  type Point,
} from "../tidepool/water.ts";

export type Mode = "live" | "clone" | "redraw" | "off";
export type Genes = { a: number; b: number };
export type Meal = Point & { source: Mote["source"] | "leaf" | "scale" };
export type Body = Point &
  Genes & {
    id: number;
    born: number;
    parent: number;
    family: number;
    gen: number;
    mass: number;
    energy: number;
    vx: number;
    vy: number;
    vz: number;
    meals: number;
    lastMeal: number;
    lastFood: Meal | null;
    phase: number;
    power: number;
    heading: number;
    children: number;
  };
const ancestor: Genes = { a: 8, b: 0 };
export const genes = ({ a, b }: Genes): Genes => ({ a, b });
const rand = (r: number, n: number) => (r >>> 0) % n;
export function edit(g: Genes, r: number) {
  const v = genes(g);
  if ((r & 3) < 2) {
    const k = r & 1 ? "a" : "b";
    v[k] = clip(
      v[k] + (r & 4 ? 2 : -2),
      k === "a" ? 0 : -8,
      k === "a" ? 16 : 8,
    );
  }
  return v;
}
function dist(p: Point, q: Point) {
  return (p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2;
}
export type Hooks = {
  tape?: Genes[];
  birth?: (p: Body, m: Body) => void;
  meal?: (m: Body, t: number) => void;
  death?: (m: Body, t: number) => void;
};
export function tank(
  round: number,
  seed: number,
  mode: Mode = "live",
  hooks: Hooks = {},
) {
  // Import the landscape alone. Its mobile actors never enter the simulation.
  const { sites, snow } = shallows(seed);
  const field = water(),
    movers: Body[] = [];
  let sediment = 540,
    t = 0,
    births = 0,
    deaths = 0,
    serial = 200,
    specimen = 0,
    fixed = 0,
    spent = 0;
  const active = (n: number) => round > n || (round === n && mode !== "off");
  const variation = active(1);
  function newBody(p: Point, g: Genes, parent?: Body): Body {
    const id = ++specimen,
      r = key(seed, t, id),
      heading = rand(r, 360);
    return {
      x: p.x,
      y: p.y,
      z: p.z,
      id,
      ...genes(g),
      born: t,
      parent: parent?.id ?? 0,
      family: parent?.family ?? id,
      gen: parent ? parent.gen + 1 : 0,
      mass: 16,
      energy: 1150,
      vx: 0,
      vy: 0,
      vz: 0,
      meals: 0,
      lastMeal: -100,
      lastFood: null,
      phase: (r >>> 16) % 360,
      power: 10,
      heading,
      children: 0,
    };
  }
  for (let i = 0; i < 36; i++) {
    const r = key(seed, 23, i);
    movers.push(
      newBody(
        {
          x: 410 + rand(r, W - 820),
          y: 410 + rand(r >>> 10, H - 820),
          z: 230 + rand(key(seed, 45, i), L - 460),
        },
        ancestor,
      ),
    );
  }
  function waterStep() {
    field.shade.fill(0);
    field.drag.fill(0);
    for (const s of sites) {
      field.shade[cell(s)] += 2 * s.mass;
      field.drag[cell(s)] += s.mass;
    }
    currents(field, 174 + t, "ocean");
  }
  waterStep();
  function emit(p: Point, source: Mote["source"]) {
    snow.push({
      id: ++serial,
      x: p.x,
      y: p.y,
      z: p.z,
      source,
      born: t,
      settled: -1,
    });
  }
  function tip(s: Site) {
    s.y = Math.round((s.height * (s.mass + 20)) / (s.capacity + 20));
  }
  function cycle() {
    if (t % 3 === 0) waterStep();
    for (const s of sites) {
      const r = key(seed, t, s.id);
      if (
        sediment &&
        s.mass < s.capacity &&
        (r & 8191) < field.light[cell(s)]
      ) {
        s.mass++;
        sediment--;
        fixed += 180;
      }
      if (s.mass > 18 && ((r >>> 16) & 4095) < s.mass - 14) {
        s.mass--;
        emit(s, "bloom");
      }
      tip(s);
    }
    let n = 0;
    for (const p of snow) {
      const i = cell(p),
        r = key(seed, t, p.id);
      const lift =
        p.source === "bloom" && t - p.born < 105
          ? 15
          : p.source === "waste"
            ? -17
            : -7;
      p.x = clip(p.x + (field.u[i] >> 1) + (r & 7) - 3, 0, W - 1);
      p.y = clip(p.y + Math.trunc(field.v[i] / 5) + lift, 0, H - 1);
      p.z = clip(p.z + (field.w[i] >> 1) + ((r >>> 3) & 7) - 3, 0, L - 1);
      if (!p.y && p.settled < 0) p.settled = t;
      if (p.settled >= 0 && t - p.settled >= 18) {
        sediment++;
        if (p.source !== "waste") spent += 180;
      } else snow[n++] = p;
    }
    snow.length = n;
  }
  function feed(m: Body) {
    let best = 244 ** 2,
      food: Mote | Site | undefined,
      contact = false;
    const hungry = t - m.lastMeal >= 24 && m.mass < 32;
    for (const s of sites) {
      const d = dist(s, m);
      if (d < 320 ** 2) contact = true;
      if (hungry && s.mass > 12 && d < best) {
        food = s;
        best = d;
      }
    }
    if (hungry)
      for (const p of snow) {
        if (p.source === "waste") continue;
        const d = dist(p, m);
        if (d < best) {
          food = p;
          best = d;
        }
      }
    if (food) {
      if ("height" in food) {
        food.mass--;
        tip(food);
      } else snow.splice(snow.indexOf(food), 1);
      m.lastFood = {
        x: food.x,
        y: food.y,
        z: food.z,
        source: "height" in food ? "leaf" : food.source,
      };
      m.meals++;
      m.lastMeal = t;
      m.mass++;
      const gain = Math.min(180, 1400 - m.energy);
      m.energy += gain;
      spent += 180 - gain;
      hooks.meal?.(m, t);
    }
    return contact;
  }
  function motion(m: Body, contact: boolean) {
    const i = cell(m);
    m.phase = (m.phase + 34) % 360;
    const noise = key(seed, t, m.id);
    m.heading = (m.heading + ((noise & 15) - ((noise >>> 5) & 15)) + 360) % 360;
    if (
      (m.x < 320 && cos(m.heading) < 0) ||
      (m.x > W - 320 && cos(m.heading) > 0)
    )
      m.heading = (540 - m.heading) % 360;
    if (
      (m.z < 220 && sin(m.heading) < 0) ||
      (m.z > L - 220 && sin(m.heading) > 0)
    )
      m.heading = (360 - m.heading) % 360;
    const speed = 20 + (sin(m.phase) >> 8),
      stick = contact && variation ? 16 - m.a : 16;
    const dx = (speed * cos(m.heading)) / 1024 + field.u[i] * 0.42;
    const dz = (speed * sin(m.heading)) / 1500 + field.w[i] * 0.36;
    const dy =
      (variation ? m.b : 0) + field.v[i] * 0.28 + sin(t + 47 * m.id) / 190;
    let x = 0,
      y = 0,
      z = 0;
    for (const q of movers)
      if (q !== m) {
        const d = dist(m, q);
        if (d >= 335 ** 2) continue;
        const f = (335 / Math.max(1, Math.sqrt(d)) - 1) * 0.09;
        x += (m.x - q.x) * f;
        y += (m.y - q.y) * f;
        z += (m.z - q.z) * f;
      }
    const ease = (v: number, u: number, p: number) =>
      Math.round(clip(0.75 * v + (u * stick) / 64 + p, -42, 42));
    m.vx = ease(m.vx, dx, x);
    m.vy = ease(m.vy, dy, y);
    m.vz = ease(m.vz, dz, z);
  }
  function life(m: Body) {
    m.x = clip(m.x + m.vx, 150, W - 150);
    m.y = clip(m.y + m.vy, 95, H - 140);
    m.z = clip(m.z + m.vz, 80, L - 80);
    const loss = Math.min(m.energy, 2 + +(field.heat[cell(m)] > 390));
    m.energy -= loss;
    spent += loss;
    if ((t - m.born) % 160 === 0 && m.mass > 8) {
      m.mass--;
      emit(m, "waste");
    }
    if (m.energy <= 0) {
      deaths++;
      hooks.death?.(m, t);
      for (let j = 0; j < m.mass; j++) emit(m, "waste");
      m.mass = 0;
    } else if (m.mass >= 32 && m.energy >= 440) {
      const base = mode === "redraw" ? ancestor : m;
      const g = hooks.tape?.length
        ? hooks.tape[births % hooks.tape.length]
        : mode === "clone"
          ? m
          : edit(base, key(seed, t, births + 780));
      const child = newBody(m, g, m);
      child.mass = 16;
      m.mass -= child.mass;
      child.energy = m.energy >> 1;
      m.energy -= child.energy;
      child.x = clip(m.x + (m.vx > 0 ? -105 : 105), 150, W - 150);
      movers.push(child);
      births++;
      m.children++;
      hooks.birth?.(m, child);
    }
  }
  function step() {
    t++;
    cycle();
    const n = movers.length;
    for (let j = 0; j < n; j++) {
      const m = movers[(j + t) % n];
      motion(m, feed(m));
    }
    for (let j = 0; j < n; j++) life(movers[j]);
    let k = 0;
    for (const m of movers) if (m.mass) movers[k++] = m;
    movers.length = k;
  }
  function matter() {
    return (
      sediment +
      snow.length +
      sites.reduce((s, m) => s + m.mass, 0) +
      movers.reduce((s, m) => s + m.mass, 0)
    );
  }
  function energy() {
    let e = 0;
    for (const s of sites) e += 180 * s.mass;
    for (const m of movers) e += m.energy;
    for (const p of snow) if (p.source !== "waste") e += 180;
    return e;
  }
  const initial = matter(),
    charge = energy();
  function check() {
    if (matter() !== initial || sediment < 0 || !Number.isSafeInteger(sediment))
      throw Error("Matter imbalance");
    if (energy() + spent !== charge + fixed) throw Error("Energy imbalance");
    for (const m of movers)
      if (
        !Number.isInteger(m.mass) ||
        m.mass < 1 ||
        m.energy < 1 ||
        m.mass > 32 ||
        m.energy > 1400 ||
        m.x < 0 ||
        m.x >= W ||
        m.y < 0 ||
        m.y >= H ||
        m.z < 0 ||
        m.z >= L
      )
        throw Error("Invalid body");
  }
  return {
    round,
    seed,
    mode,
    sites,
    snow,
    movers,
    field,
    step,
    matter,
    check,
    energy,
    sky: () => sky(t + 174, "ocean"),
    get t() {
      return t;
    },
    get births() {
      return births;
    },
    get deaths() {
      return deaths;
    },
    get sediment() {
      return sediment;
    },
    get fixed() {
      return fixed;
    },
    get spent() {
      return spent;
    },
  };
}
export type Tank = ReturnType<typeof tank>;
