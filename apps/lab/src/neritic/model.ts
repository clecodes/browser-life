import { wake, yaw } from "./wake.ts";
import { planting } from "./strangers.ts";
import { distance, garden, incline, type Grain } from "./braid.ts";
import { optics } from "./lightfall.ts";
import { accounted, erode, exchange } from "./cargo.ts";
import { crossing } from "./crossing.ts";
import { reflect, type Assay } from "./fragments.ts";
import { assignments, fracture, type CutLog } from "./strain.ts";
import { bed, patch } from "./bed.ts";
import { junctions } from "./junctions.ts";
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
export type Genes = {
  word?: number[];
  a: number;
  b: number;
  power: number;
  pigment: number;
  weave: number;
  gain: number;
};
export type Meal = Point & {
  at?: Point;
  source: Mote["source"] | "leaf" | "scale";
};
export type Body = Point &
  Genes & {
    braid?: boolean;
    keel?: number;
    angularDebt?: number;
    pitch?: number;
    momentAge?: number;
    momentSum?: number;
    rays?: number[];
    tag?: number;
    graded?: boolean;
    vaned?: boolean;
    cargo?: number[];
    flat?: boolean;
    fabric?: number[];
    serials?: number[];
    wound?: number;
    prior?: string;
    lift?: number;
    repeat?: "cycle" | "pad";
    resin?: number[];
    fatigue?: number[];
    snap?: number;
    cutAt?: Point;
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
    mate: number;
    trace: number;
    tilt: number;
    workDebt: number;
    juvenile: boolean;
    scar: number;
    taken: number;
    lost: number;
    drive: number;
    lobes: number[];
    sails: number;
    heading: number;
    children: number;
  };
const origin: Genes = { a: 8, b: 0, power: 10, pigment: 0, weave: 8, gain: 0 };
export const genes = ({
  a,
  b,
  power,
  pigment,
  weave,
  gain,
  word,
}: Genes): Genes => ({
  a,
  b,
  power,
  pigment,
  weave,
  gain,
  ...(word ? { word: word.slice() } : {}),
});
const rand = (r: number, n: number) => (r >>> 0) % n;
export function edit(g: Genes, r: number, round: number) {
  const v = genes(g);
  if (round >= 10 && ((r >> 8) & 3) === 0)
    v.gain = clip(v.gain + (r & 1024 ? 2 : -2), -8, 8);
  if (round >= 5 && ((r >> 4) & 3) === 0)
    v.weave = clip(v.weave + (r & 64 ? 4 : -4), 0, 16);
  if (round >= 3 && (r & 3) === 3)
    v.pigment = clip(v.pigment + (r & 4 ? 4 : -4), 0, 16);
  if (round >= 2 && (r & 3) === 2)
    v.power = clip(v.power + (r & 4 ? 2 : -2), 0, 16);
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
export function instruction(m: Body, j: number) {
  if (m.fabric && j < m.fabric.length) return m.fabric[j];
  const w = m.word;
  return w ? (w[m.repeat === "cycle" ? j % w.length : j] ?? 0) : 0;
}
// The compact symbol stores one turn (-2..2) and a flexible-material flag (+5).
export const turn = (code: number) => (code > 2 ? code - 5 : code);
export function switchJoint(word: number[], r: number, randomize = false) {
  if ((r & 3) === 0) {
    const j = (r >>> 8) % word.length;
    word[j] += word[j] > 2 ? -5 : 5;
  }
  if (randomize)
    for (let j = word.length - 1; j > 0; j--) {
      const k = key(r, j, 1342) % (j + 1),
        v = word[k],
        w = word[j];
      word[k] = turn(v) + (w > 2 ? 5 : 0);
      word[j] = turn(w) + (v > 2 ? 5 : 0);
    }
}
export function angles(m: Body, pitch = m.pitch ?? 0) {
  let a = pitch;
  if (m.flat) return m.lobes.map(() => 0);
  return m.lobes.map(
    (_, j) => (a = clip(a + turn(instruction(m, j)) * 32, -96, 96)),
  );
}
export function alter(word: number[], r: number, fixed = false) {
  if (r & 1) return;
  const j = (r >>> 8) % word.length;
  switch ((r >>> 1) & 3) {
    case 0:
      if (word.length < 6 && !fixed) word.splice(j, 0, word[j]);
      break;
    case 1:
      if (word.length > 1 && !fixed) word.splice(j, 1);
      break;
    default:
      word[j] =
        clip(turn(word[j]) + (r & 8 ? 1 : -1), -2, 2) + (word[j] > 2 ? 5 : 0);
  }
}
export function plateAt(m: Body, j: number, straight = false): Point {
  let { x, y, z } = m;
  const a = straight ? m.lobes.map(() => 0) : angles(m);
  for (let i = 0; i < j; i++) {
    const h = cos(a[i]);
    x = clip(
      x + Math.round((-96 * Math.round((h * cos(m.heading)) / 1024)) / 1024),
      150,
      W - 150,
    );
    y = clip(y + Math.round((96 * sin(a[i])) / 1024), 95, H - 140);
    z = clip(
      z + Math.round((-96 * Math.round((h * sin(m.heading)) / 1024)) / 1024),
      80,
      L - 80,
    );
  }
  return { x, y, z };
}
export function terminal(m: Body, sign = 1): Point {
  let along = 0,
    up = 0;
  for (const a of angles(m)) {
    along += cos(sign * a);
    up += sin(sign * a);
  }
  const len = 96 / 1024;
  return {
    x: m.x - Math.round((len * along * cos(m.heading)) / 1024),
    y: m.y + Math.round(len * up),
    z: m.z - Math.round((len * along * sin(m.heading)) / 1024),
  };
}
export function dist(p: Point, q: Point) {
  return (p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2;
}
export type Hooks = {
  straightSite?: boolean;
  exposure?: (t: number, near: number) => void;
  secondSlot?: boolean;
  gross?: boolean;
  permute?: boolean;
  debit?: (m: Body, t: number, work: number) => void;
  balanced?: boolean;
  masked?: boolean;
  reflectForce?: boolean;
  horizontal?: boolean;
  unhook?: boolean;
  sealedCargo?: boolean;
  swapCargo?: boolean;
  randomCargo?: boolean;
  nullBend?: boolean;
  foreign?: boolean;
  fixedSite?: boolean;
  intercept?: (m: Body, t: number, j: number, dist2: number, r: number) => void;
  molt?: boolean;
  strip?: (
    m: Body,
    c: Body,
    t: number,
    plate: number[],
    organs: number[],
  ) => void;
  assay?: Assay;
  wound?: (
    m: Body,
    c: Body,
    t: number,
    pattern: string,
    organs: string,
  ) => void;
  fixedLength?: boolean;
  straightDrag?: boolean;
  freeExpansion?: boolean;
  randomizeSites?: boolean;
  shamSwap?: boolean;
  floatGain?: number;
  shuffleLift?: boolean;
  shuffleSun?: boolean;
  sample?: (m: Body, t: number) => void;
  moved?: (m: Body, dy: number) => void;
  pad?: boolean;
  noResin?: boolean;
  ageOnly?: boolean;
  shamResin?: boolean;
  randomBond?: boolean;
  cut?: (m: Body, n: number, i: number, t: number, child?: Body) => void;
  risk?: (m: Body, n: number, i: number, t: number) => void;
  weld?: boolean;
  fullTemplate?: boolean;
  recordCuts?: CutLog;
  replayCuts?: CutLog;
  reach?: number;
  leaf?: (m: Body, s: Site, r: number, t: number) => void;
  floor?: boolean;
  dark?: boolean;
  stillBed?: boolean;
  neutral?: boolean;
  cap?: Int32Array;
  tape?: Genes[];
  passive?: boolean;
  freeze?: boolean;
  // Optional intervention for a named fragment and its descendants.
  frozenReading?: (m: Body) => 1 | 2 | undefined;
  built?: (m: Body, t: number) => void;
  instant?: boolean;
  disabled?: boolean;
  rigid?: boolean;
  transparent?: boolean;
  garden?: { referenceSide: number; other: "instant" | "scramble" | "reverse" };
  instantLight?: boolean;
  scramble?: boolean;
  founders?: (Genes | undefined)[];
  sealed?: boolean;
  sealStart?: number;
  sealID?: number;
  visit?: (m: Body, t: number, legacy: boolean) => void;
  sham?: boolean;
  graze?: (m: Body, q: Body, t: number, all: Body[]) => void;
  relocate?: boolean;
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
  const arm = mode;
  let plateSerial = 0;
  const clear40 = round === 40 && seed >= 4011 && seed <= 4014;
  if (clear40) seed -= 10;
  const dimmed = () =>
    round === 40 && !clear40 && t > 18 * 960 && t <= 20 * 960;
  const transplant38 = round === 38 ? planting(seed, arm) : undefined;
  if (transplant38) {
    seed = transplant38.environment;
    hooks = { ...hooks, freeze: true };
  }
  if (round >= 31) {
    mode = "live";
    hooks = { ...hooks };
  }
  const resident = mode === "clone" || mode === "redraw" ? 3 : 2;
  if (round === 30) hooks = { ...hooks };
  if (round === 29) hooks = { ...hooks, freeze: true };
  // Import the landscape alone. Its mobile actors never enter the simulation.
  const { sites, snow: initialSnow } = shallows(seed);
  const snow: Grain[] = initialSnow;
  const wakes = round === 39 ? wake(arm) : undefined;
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
  const soil = active(11) ? bed(seed, sediment) : undefined;
  const optics30 = round >= 30 ? optics(field, seed) : undefined;
  const locatePlate = active(30)
    ? (m: Body, j: number) => cell(j ? plateAt(m, j) : m)
    : (m: Body) => cell(m);
  const absorb = new Int32Array(field.light.length);
  const ancestor: Genes = {
    ...origin,
    ...(active(13) && !active(24) ? { word: [0, 0, 0] } : {}),
    pigment: round >= 3 ? 8 : 0,
  };
  const transplant =
    round === 19 ? crossing(seed, mode, ancestor, hooks.shamSwap) : undefined;
  const variation = active(1);
  const network = junctions(seed);
  const hinges = new WeakMap<Body, Point>();
  const stats = {
    rotation: 0,
    expansion: 0,
    spentResin: 0,
    simultaneous: 0,
    breaks: 0,
    below: 0,
    failed: 0,
    ageMatches: 0,
    snaps: [] as number[][],
    launches: 0,
    activated: 0,
    loftSettled: 0,
    loftEaten: 0,
    highEaten: 0,
    firstHigh: [0, 0, 0, 0],
    roots: 0,
    blockedRoots: 0,
    work: 0,
    travel: 0,
    exposure: 0,
    solar: 0,
    assimilated: 0,
    encounters: 0,
    refusals: 0,
    spill: 0,
    construction: 0,
    tailOnly: 0,
    firstTail: 0,
    lodged: 0,
    eroded: 0,
    flow: 0,
    free: 0,
    firstLegacy: 0,
    history: [0, 0, 0, 0],
    firstGraze: 0,
    firstTurn: 0,
    turner: 0,
    verticalImpulse: 0,
    firstPair: [0, 0],
    upkeep: 0,
    swaps: 0,
    flux: 0,
    blocked: 0,
    grazeEnergy: 0,
    grazeCost: 0,
  };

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
      ...(hooks.nullBend ? { flat: true } : {}),
      ...((round === 29 || round === 38) && parent?.tag !== undefined
        ? { tag: parent.tag + 1 }
        : {}),
      ...(round >= 37
        ? {
            keel:
              round === 37
                ? arm === "off"
                  ? 0
                  : arm === "clone"
                    ? 6
                    : g.gain
                : round === 39 || round === 41
                  ? 6
                  : round === 40
                    ? arm === "off"
                      ? 0
                      : 6
                    : g.gain,
          }
        : {}),
      ...(round >= 31 ? { braid: true } : {}),
      ...(round === 41 ? { serials: [] as number[] } : {}),
      ...(optics30 ? { rays: [] as number[] } : {}),
      ...(active(27) ? { graded: true } : {}),
      ...(active(26) ? { vaned: true } : {}),
      ...(active(25) ? { cargo: [] as number[] } : {}),
      ...(active(22) ? { fabric: [] as number[] } : {}),
      ...(active(18) ? { lift: 0 } : {}),
      ...(active(17) && !active(24)
        ? { repeat: hooks.pad ? ("pad" as const) : ("cycle" as const) }
        : {}),
      ...(active(16) && !hooks.noResin ? { resin: [] as number[] } : {}),
      ...(active(15) ? { fatigue: [] as number[] } : {}),
      born: t,
      parent: parent?.id ?? 0,
      family: parent?.family ?? id,
      gen: parent ? parent.gen + 1 : 0,
      mass: 16,
      energy: transplant ? 700 : 1150,
      vx: 0,
      vy: 0,
      vz: 0,
      meals: 0,
      lastMeal: -100,
      lastFood: null,
      phase: (r >>> 16) % 360,
      mate: 0,
      trace: -1,
      tilt: 0,
      workDebt: 0,
      juvenile: false,
      scar: -100,
      taken: 0,
      lost: 0,
      drive: g.power,
      lobes: [],
      sails: 0,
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
        transplant38?.founders[i] ??
          hooks.founders?.[i] ??
          transplant?.slots[i].genes ??
          ancestor,
      ),
    );
    if (transplant38?.founders[i].marked) movers[i].tag = 0;
  }
  function develop(m: Body) {
    const n = Math.min(
      m.repeat ? 6 : (m.word?.length ?? 6),
      Math.max(0, (m.mass - (m.fabric ? 0 : 8)) >> 2),
    );
    while (m.lobes.length > n) m.sails -= m.lobes.pop()!;
    if (m.fabric) m.fabric.length = m.lobes.length;
    if (m.serials) m.serials.length = m.lobes.length;
    while (m.lobes.length < n) {
      if (active(24) && t > 0 && !m.lobes.length) break;
      if (t && m.cargo && m.cargo.at(-1)! < 4) {
        stats.blocked++;
        break;
      }
      if (active(5) && t > 0 && !hooks.instant) {
        if (
          (hooks.disabled && m.parent) ||
          m.energy <= 32 ||
          (key(seed, t, m.id + 7162 + m.lobes.length) & 511) >= m.weave
        )
          break;
        m.energy -= 32;
        stats.construction += 32;
        spent += 32;
      }
      const frozen = hooks.frozenReading?.(m);
      const back = frozen
        ? Math.min(frozen, m.lobes.length)
        : round >= 31
          ? distance(m, round, arm, t, seed)
          : 1;
      const prev = m.lobes.at(-back);
      const signal =
        field.light[cell(m)] +
        (m.pigment - 8) * 45 +
        (prev === undefined ? 0 : prev ? 190 : -190);
      let sail = +(signal > 275);
      if (m.graded) {
        const r = key(seed, t, m.id * 17 + 12399 + m.lobes.length);
        const step =
          t &&
          !frozen &&
          !hooks.freeze &&
          !hooks.balanced &&
          mode !== "clone" &&
          !(r & 3)
            ? r & 4
              ? 1
              : -1
            : 0;
        sail = clip((prev ?? (round === 29 ? resident : 2)) + step, 0, 4);
      }
      m.sails += sail;
      if (active(24)) {
        const r = key(seed, t, m.id * 17 + m.lobes.length + 901);
        let u = m.fabric!.at(-back) ?? 0;
        if (t && hooks.foreign) {
          const start = key(seed, t, m.id + 8004) % movers.length;
          for (let k = 0; k < movers.length; k++) {
            const q = movers[(start + k) % movers.length];
            if (q !== m && q.fabric!.length) {
              u = q.fabric!.at(-1)!;
              break;
            }
          }
        }
        if (t && !frozen && !hooks.freeze && mode !== "clone") {
          const step = r & 3 ? 0 : r & 4 ? 1 : -1;
          u =
            clip(turn(u) + step, -2, 2) + (u > 2 !== ((r & 56) === 0) ? 5 : 0);
        }
        m.fabric!.push(u);
      } else m.fabric?.push(instruction(m, m.lobes.length));
      if (m.cargo) {
        if (t) m.cargo[m.cargo.length - 1] -= 4;
        m.cargo.push(0);
      }
      m.lobes.push(sail);
      m.serials?.push(++plateSerial);
      hooks.built?.(m, t);
      m.rays?.push(0);
    }
    m.juvenile = active(5) && m.lobes.length === 0;
    m.drive = m.vaned
      ? hooks.passive
        ? 0
        : m.power
      : active(5)
        ? Math.floor((m.power * Math.min(m.lobes.length, 2)) / 2)
        : m.power;
  }
  function area(m: Body) {
    if (m.graded) return hooks.masked ? 2 * m.lobes.length : m.sails;
    return m.pigment + (active(4) ? 2 * m.sails : 0);
  }
  type Deposit = { id: number; t: number; source: Body };
  const originator = new WeakMap<Mote, Body>();
  const lace = sites.map(() => [] as Deposit[]);
  const noDrag = water();
  const byCell = new Int32Array(field.light.length);
  let finalLight: Int32Array | undefined;
  function waterStep() {
    field.shade.fill(0);
    field.drag.fill(0);
    for (const s of sites) {
      field.shade[cell(s)] += 2 * s.mass;
      field.drag[cell(s)] += s.mass;
    }
    if (optics30) optics30.shade();
    else if (round >= 3)
      for (const m of movers) field.shade[cell(m)] += 6 * area(m);
    if (active(8) && !hooks.transparent) {
      noDrag.heat.set(field.heat);
      noDrag.drag.set(field.drag);
      for (const s of sites) {
        const n = lace[s.id - 1].length;
        field.drag[cell(s)] += n * 14;
        field.shade[cell(s)] += n * 20;
      }
      noDrag.shade.set(field.shade);
      currents(noDrag, 174 + t, "ocean");
    }
    currents(field, 174 + t, "ocean");
    if (dimmed() && t === 20 * 960) finalLight = field.light.slice();
    if (dimmed())
      for (let i = 0; i < field.light.length; i++) field.light[i] >>= 2;
    wakes?.apply(field);
    if (active(8) && !hooks.transparent)
      for (const s of sites)
        if (lace[s.id - 1].length) {
          const i = cell(s);
          stats.flow +=
            Math.abs(field.u[i]) + Math.abs(field.v[i]) + Math.abs(field.w[i]);
          stats.free +=
            Math.abs(noDrag.u[i]) +
            Math.abs(noDrag.v[i]) +
            Math.abs(noDrag.w[i]);
        }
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
    if (active(8) && source === "waste")
      originator.set(snow[snow.length - 1], p as Body);
  }
  function tip(s: Site) {
    s.y = Math.round((s.height * (s.mass + 20)) / (s.capacity + 20));
  }
  function cycle() {
    if (active(8)) {
      for (const [idx, a] of lace.entries())
        while (a.length && a[0].t + 1440 <= t) {
          a.shift();
          stats.eroded++;
          soil?.add(patch(sites[idx]));
          sediment++;
        }
    }
    if (t % 3 === 0) {
      waterStep();
      if (!hooks.stillBed) soil?.tide(t, field);
      if (active(12) && soil)
        for (let i = 0; i < soil.stock.length; i++) {
          const r = key(seed, t, i + 8841);
          if (soil.stock[i] && (r & 255) < field.v[i] - 4) {
            soil.add(i, -1);
            sediment--;
            stats.launches++;
            snow.push({
              x: (i % 13) * 512 + ((r >>> 8) & 511),
              z: ((i / 13) | 0) * 512 + ((r >>> 17) & 511),
              y: 30,
              born: t,
              source: "waste",
              id: ++serial,
              settled: -1,
              loft: true,
            });
          }
        }
    }
    let quota = hooks.cap?.[t] ?? Infinity;
    for (const s of sites) {
      const r = key(seed, t, s.id);
      if (
        sediment &&
        s.mass < s.capacity &&
        (r & 8191) < field.light[cell(s)]
      ) {
        if (quota && (!soil || soil.stock[patch(s)])) {
          quota--;
          s.mass++;
          soil?.add(patch(s), -1);
          sediment--;
          fixed += 180;
          stats.roots++;
        } else stats.blockedRoots++;
      }
      if (s.mass > 18 && ((r >>> 16) & 4095) < s.mass - 14) {
        s.mass--;
        emit(s, "bloom");
      }
      tip(s);
    }
    if (active(8)) {
      byCell.fill(0);
      for (const s of sites) byCell[cell(s)] = s.id;
    }
    if (round === 34 && arm !== "off") garden(snow, field, arm, t, seed);
    let n = 0;
    for (const p of snow) {
      const i = cell(p),
        r = key(seed, t, p.id);
      const rising = p.loft && t - p.born < 198;
      if (
        rising &&
        p.source === "waste" &&
        !hooks.dark &&
        (key(seed, t, p.id + 34903) & 65535) < field.light[i]
      ) {
        p.source = "bloom";
        fixed += 180;
        stats.activated++;
      }
      const lift =
        p.drift !== undefined
          ? p.drift
          : p.loft
            ? rising
              ? 13
              : -10
            : p.source === "bloom" && t - p.born < 105
              ? 15
              : p.source === "waste"
                ? -17
                : -7;
      p.x = clip(p.x + (field.u[i] >> 1) + (r & 7) - 3, 0, W - 1);
      p.y = clip(p.y + Math.trunc(field.v[i] / 5) + lift, 0, H - 1);
      if (p.loft && hooks.floor && p.source === "bloom" && rising) p.y = 95;
      p.z = clip(p.z + (field.w[i] >> 1) + ((r >>> 3) & 7) - 3, 0, L - 1);
      if (active(8) && !p.loft && p.source === "waste") {
        const a = lace[byCell[cell(p)] - 1];
        if (a && a.length < 18 && (r & 31) === 0) {
          a.push({ id: p.id, t, source: originator.get(p)! });
          stats.lodged++;
          continue;
        }
      }
      if (!p.y && p.settled < 0) p.settled = t;
      if (p.settled >= 0 && t - p.settled >= 18) {
        if (p.loft) stats.loftSettled++;
        soil?.add(patch(p));
        sediment++;
        if (p.source !== "waste") spent += 180;
      } else snow[n++] = p;
    }
    snow.length = n;
  }
  // Index a 512-unit slab and its neighbours. Preserve encounter order in each list.
  const bins = <T>() => Array.from({ length: W >> 9 }, () => [] as T[]);
  const mobile = bins<Body>(),
    drift = bins<Mote>();
  function scatter<T extends Point>(items: T[], idx: T[][]) {
    for (const a of idx) a.length = 0;
    for (const q of items) {
      const j = q.x >> 9;
      if (j) idx[j - 1].push(q);
      idx[j].push(q);
      if (j + 1 < idx.length) idx[j + 1].push(q);
    }
  }
  const sweep = round === 6 && active(6);
  function feed(m: Body) {
    const core = m.graded ? 244 : round >= 3 ? 308 - 8 * m.pigment : 244;
    const radius = sweep ? Math.round(core * 0.75) : core;
    let best = radius ** 2,
      food: Mote | Site | undefined,
      contact = false;
    const hungry = t - m.lastMeal >= 24 && m.mass < 32;
    const sieve = active(23);
    const n = Math.min(m.mass >> 2, m.lobes.length);
    if (sieve && (!hungry || !n))
      return sites.some((s) => dist(s, m) < 320 ** 2);
    const j = sieve
      ? Math.floor(
          (key(seed, hooks.fixedSite ? 0 : t, m.id + 3991) / 4294967296) * n,
        )
      : 0;
    let near = 0;
    const point = sieve
      ? plateAt(m, j, hooks.straightSite)
      : round === 14 && active(14) && m.lobes.length && hungry
        ? terminal(m, hooks.reach)
        : m;
    for (const s of sites) {
      const d = dist(s, point);
      if (dist(s, m) < 320 ** 2) contact = true;
      if (s.mass > 12 && d < radius ** 2) near++;
      if (s.mass > 12 && d < best) {
        food = s;
        best = d;
      }
    }
    for (const p of drift[(sieve ? point : m).x >> 9]) {
      if (p.settled === -2 || p.source === "waste") continue;
      const d = dist(p, sieve ? point : m);
      if (d < radius ** 2) near++;
      if (d < best) {
        food = p;
        best = d;
      }
    }
    const vanes = m.lobes.length - m.sails;
    if (!food && sweep && vanes > 0) {
      // Hold the length of the lever fixed across the sweep.
      const len = 225 + 22 * vanes;
      const angle =
        hooks.rigid || hooks.passive
          ? 0
          : Math.round((m.drive * 2 * sin(m.phase)) / 1024);
      const arm = (len * cos(angle)) / 1024;
      const q = {
        x: m.x - Math.round((arm * cos(m.heading)) / 1024),
        y: m.y - Math.round((len * sin(angle)) / 1024),
        z: m.z - Math.round((arm * sin(m.heading)) / 1024),
      };
      best = (125 + 13 * vanes) ** 2;
      for (const p of snow) {
        if (p.source === "waste") continue;
        const d = dist(q, p);
        if (d < best) {
          best = d;
          food = p;
        }
      }
      if (food && hungry) {
        stats.tailOnly++;
        if (!stats.firstTail && t > 10500 && field.light[cell(m)] > 300)
          stats.firstTail = t;
      }
    }
    if (active(7) && hungry && m.energy > 8) {
      let q: Body | undefined;
      for (const body of mobile[(sieve ? point : m).x >> 9])
        if (body !== m && body.mass > 0) {
          const d = dist(body, sieve ? point : m);
          if (d < radius ** 2) near++;
          if (d < best) {
            best = d;
            q = body;
          }
        }
      if (q) {
        hooks.exposure?.(t, near);
        m.energy -= 8;
        spent += 8;
        stats.grazeCost += 8;
        m.lastMeal = t;
        if (hooks.sham) {
          m.lastFood = null;
          return contact;
        }
        const removed = Math.floor(q.energy / q.mass);
        const gain = Math.min(1400 - m.energy, removed);
        stats.grazeEnergy += gain;
        m.energy += gain;
        q.energy -= removed;
        spent += removed - gain;
        m.mass++;
        if (m.cargo) m.cargo[j]++;
        erode(q);
        m.meals++;
        m.taken++;
        q.lost++;
        q.scar = t;
        m.lastFood = {
          source: "scale",
          x: q.x,
          y: q.y,
          z: q.z,
          ...(sieve ? { at: point } : {}),
        };
        hooks.intercept?.(m, t, j, dist(q, m), radius);
        if (
          !stats.firstGraze &&
          t > 10500 &&
          field.light[cell(m)] > 230 &&
          m.family !== q.family
        ) {
          stats.firstGraze = t;
          stats.firstPair = [m.id, q.id];
        }
        hooks.graze?.(m, q, t, movers);
        hooks.meal?.(m, t);
        return contact;
      }
    }
    if (hungry) hooks.exposure?.(t, near);
    if (food) {
      stats.encounters++;
      if (!hungry) {
        stats.refusals++;
        return contact;
      }
      const where = sieve ? { x: food.x, y: food.y, z: food.z, at: point } : {};
      hooks.intercept?.(m, t, j, dist(food, m), radius);
      if ("height" in food) {
        hooks.leaf?.(m, food, radius, t);
        food.mass--;
        tip(food);
      } else {
        if ("loft" in food && food.loft) {
          stats.loftEaten++;
          if (food.y >= H / 2) {
            stats.highEaten++;
            if (
              t > 8 * 960 &&
              !stats.firstHigh[0] &&
              field.light[cell(food)] > 250
            )
              stats.firstHigh = [t, m.id, food.id, food.y];
          }
        }
        snow.splice(snow.indexOf(food), 1);
        food.settled = -2;
      }
      m.lastFood = {
        x: food.x,
        y: food.y,
        z: food.z,
        source: "height" in food ? "leaf" : food.source,
        ...where,
        ...("height" in food && point !== m ? { at: point } : {}),
      };
      m.meals++;
      m.lastMeal = t;
      m.mass++;
      if (m.cargo) m.cargo[j]++;
      const gain = Math.min(180, 1400 - m.energy);
      m.energy += gain;
      spent += 180 - gain;
      stats.assimilated += gain;
      stats.spill += 180 - gain;
      hooks.meal?.(m, t);
    }
    return contact;
  }
  function motion(m: Body, contact: boolean) {
    const i = cell(m);
    m.phase = (m.phase + 34) % 360;
    let thrust = 0,
      lift = 0;
    if (m.vaned) {
      const a = round === 36 && arm === "redraw" ? angles(m, 0) : angles(m);
      let x = 0,
        y = 0;
      for (let j = 0; j < a.length; j++) {
        const units = m.graded
          ? hooks.masked
            ? 2
            : 4 - m.lobes[j]
          : m.lobes[j]
            ? 0
            : 4;
        if (!units) continue;
        const beat = Math.round(
          (units * m.drive * Math.max(0, sin(m.phase - 30 * j))) / 4096,
        );
        m.workDebt += beat * beat;
        const angle = hooks.horizontal ? 0 : a[j];
        x += beat * cos(angle);
        const flip =
          hooks.reflectForce &&
          key(seed, Math.floor((t * 34) / 360), m.id * 7 + j) & 1;
        y += (flip ? 1 : -1) * beat * sin(angle);
      }
      const paid = Math.min(m.energy, m.workDebt >> 8);
      m.workDebt %= 256;
      m.energy -= paid;
      spent += paid;
      stats.work += paid;
      hooks.debit?.(m, t, paid);
      if (m.energy && !hooks.unhook) {
        const drag = 1024 * (a.length + 1);
        thrust = Math.round((6 * x) / drag);
        lift = Math.round((6 * y) / drag);
        stats.verticalImpulse += Math.abs(lift);
      }
      m.tilt = 0;
    } else if (round >= 2) {
      const stroke = (p: number) =>
        Math.round((m.drive * Math.max(0, sin(p))) / 1024);
      const l = stroke(m.phase),
        r = stroke(m.phase - 48);
      if (!hooks.passive) {
        m.workDebt += l * l + r * r;
        const paid = Math.min(m.energy, m.workDebt >> 8);
        m.workDebt %= 256;
        m.energy -= paid;
        spent += paid;
        stats.work += paid;
        if (m.energy && active(2)) {
          m.heading = (m.heading + l - r + 360) % 360;
          thrust = (l + r) * 3;
          if (active(4))
            thrust = Math.round(
              (thrust * (12 + 2 * (m.lobes.length - m.sails))) /
                (12 + 3 * m.sails),
            );
          if (thrust && (m.word || m.fabric) && !hooks.straightDrag) {
            const drag = angles(m).reduce((a, b) => a + Math.abs(sin(b)), 0);
            thrust = Math.round((thrust * 7200) / (7200 + drag));
          }
        }
      }
    } else {
      const noise = key(seed, t, m.id);
      m.heading =
        (m.heading + ((noise & 15) - ((noise >>> 5) & 15)) + 360) % 360;
    }
    const rear =
      wakes && m.lobes.length > 1 ? cell(plateAt(m, m.lobes.length - 1)) : i;
    if (wakes)
      m.heading = (m.heading + yaw(field, i, rear, m.heading) + 360) % 360;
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
    if (!m.vaned && round >= 10) {
      const light = field.light[i];
      if (m.trace === -1) m.trace = light;
      const delta = light - m.trace;
      m.trace += Math.trunc((delta + Math.sign(delta) * 16) / 32);
      const rule =
        hooks.garden && (m.family - 1) % 2 !== hooks.garden.referenceSide
          ? hooks.garden.other
          : undefined;
      const sign =
        rule === "reverse" ||
        ((hooks.scramble || rule === "scramble") &&
          key(seed, Math.floor(t / 48), m.id) & 1)
          ? -1
          : 1;
      m.tilt = active(10)
        ? clip(
            Math.round(
              (m.gain *
                sign *
                (hooks.instantLight || rule === "instant"
                  ? light - 300
                  : delta)) /
                34,
            ),
            -60,
            60,
          )
        : 0;
      lift = Math.round((thrust * sin(m.tilt)) / 1024);
      thrust = Math.round((thrust * cos(m.tilt)) / 1024);
      stats.verticalImpulse += Math.abs(lift);
      if (!stats.firstTurn && t > 11520 && light > 240 && Math.abs(lift) > 10) {
        stats.firstTurn = t;
        stats.turner = m.id;
      }
    }
    wakes?.pulse(i, rear, m.heading, thrust, lift);
    const speed = round >= 2 ? thrust : 20 + (sin(m.phase) >> 8),
      stick = contact && variation ? 16 - m.a : 16;
    const dx = (speed * cos(m.heading)) / 1024 + field.u[i] * 0.42;
    const dz = (speed * sin(m.heading)) / 1500 + field.w[i] * 0.36;
    const dy =
      lift +
      (variation && !hooks.neutral ? (m.lift ?? m.b) : 0) +
      field.v[i] * 0.28 +
      (round >= 2 ? 0 : sin(t + 47 * m.id) / 190);
    let x = 0,
      y = 0,
      z = 0;
    for (const q of mobile[m.x >> 9])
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
  function life(m: Body, bill?: number) {
    if (!m.mass) {
      deaths++;
      hooks.death?.(m, t);
      return;
    }
    const { x, y, z } = m,
      i = cell(m);
    m.x = clip(m.x + m.vx, 150, W - 150);
    m.y = clip(m.y + m.vy, 95, H - 140);
    m.z = clip(m.z + m.vz, 80, L - 80);
    hooks.moved?.(m, m.y - y - field.v[i] * 0.28);
    stats.travel += Math.hypot(
      m.x - x - field.u[i] * 0.42,
      m.y - y - field.v[i] * 0.28,
      m.z - z - field.w[i] * 0.36,
    );
    stats.exposure++;
    if (active(3)) {
      const cap = Math.max(16, absorb[i]) * 128;
      const capture = optics30
        ? optics30.accept(m)
        : Math.min(
            1400 - m.energy,
            Math.floor(
              (field.light[i] * area(m) + (key(seed, t, m.id + 971) % cap)) /
                cap,
            ),
          );
      fixed += capture;
      m.energy += capture;
      stats.solar += capture;
    }
    const loss = Math.min(m.energy, bill ?? 2 + +(field.heat[cell(m)] > 390));
    stats.upkeep += loss;
    m.energy -= loss;
    spent += loss;
    if ((t - m.born) % 160 === 0 && m.mass > 8) {
      erode(m);
      emit(m, "waste");
    }
    if (m.energy <= 0) {
      deaths++;
      hooks.death?.(m, t);
      for (let j = 0; j < m.mass; j++) emit(m, "waste");
      m.mass = 0;
    } else if (!active(15) && m.mass >= 32 && m.energy >= 440) {
      const base = mode === "redraw" ? ancestor : m;
      const g = hooks.tape?.length
        ? hooks.tape[births % hooks.tape.length]
        : hooks.freeze || mode === "clone"
          ? m
          : edit(base, key(seed, t, births + 780), round);
      if (g.word && !hooks.freeze && mode !== "clone" && !hooks.tape)
        alter(g.word, key(seed, t, births + 81923), hooks.fixedLength);
      const child = newBody(m, g, m);
      if (hooks.neutral) child.b = 0;
      child.mass = active(5) ? 8 : 16;
      m.mass -= child.mass;
      child.energy = m.energy >> 1;
      m.energy -= child.energy;
      child.x = clip(m.x + (m.vx > 0 ? -105 : 105), 150, W - 150);
      if (hooks.relocate) {
        child.x = 150 + (key(seed, t, child.id + 401) % (W - 300));
        child.y = 95 + (key(seed, t, child.id + 402) % (H - 235));
        child.z = 80 + (key(seed, t, child.id + 403) % (L - 160));
      }
      movers.push(child);
      births++;
      m.children++;
      hooks.birth?.(m, child);
    }
  }
  function harden(m: Body, i: number, load: number) {
    if (active(20) && instruction(m, i) > 2) return false;
    const a = m.resin!;
    a[i] = (a[i] ?? 0) + 4;
    if (
      !(a[i] & 1) &&
      m.energy > 48 &&
      (hooks.ageOnly ? a[i] >= 240 * 4 : load >= 96)
    ) {
      m.energy -= 48;
      spent += 48;
      stats.spentResin += 48;
      a[i] |= 1;
      if (!hooks.shamResin) {
        let index = i;
        if (hooks.randomBond) {
          const free = [];
          for (let j = 0; j < a.length; j++) if (!(a[j] & 2)) free.push(j);
          index = free[key(seed, t, m.id + i * 91) % free.length];
        }
        a[index] = (a[index] ?? 0) | 2;
      }
    }
    return !!(a[i] & 2);
  }
  let firstWound = 0;
  function cleave(n: number) {
    for (let j = 0; j < n; j++) {
      const m = movers[j];
      while (m.lobes.length && m.mass < (m.fabric ? 0 : 8) + m.lobes.length * 4)
        m.sails -= m.lobes.pop()!;
    }
    const forced = hooks.replayCuts
      ? assignments(movers, t, seed, hooks.replayCuts.get(t) ?? [], stats)
      : undefined;
    for (let j = 0; j < n; j++) {
      const m = movers[j];
      if (!m.mass || !(m.word || m.fabric)) continue;
      let overloaded = 0;
      const hit = fracture(
        m,
        field,
        angles(m),
        forced ? (forced.get(m) ?? -1) : undefined,
        m.resin ? harden : undefined,
        hooks.risk
          ? (n, i, failed) => {
              hooks.risk!(m, n, i, t);
              overloaded += +failed;
            }
          : undefined,
        round === 32 && t > 3840 && (arm === "live" || arm === "clone") ? 2 : 0,
        round === 33 && t > 3840 && arm !== "off"
          ? arm === "redraw"
            ? 1
            : 0
          : -1,
      );
      if (overloaded > 1) stats.simultaneous++;
      if (!hit || hooks.weld) continue;
      const { cut, n: length, at } = hit;
      if (hooks.recordCuts) {
        const list = hooks.recordCuts.get(t) ?? [];
        list.push([t - m.born, length, cut]);
        hooks.recordCuts.set(t, list);
      }
      const identities = m.serials?.splice(cut, length - cut);
      const pockets = m.cargo?.splice(cut);
      const rays = m.rays?.splice(cut);
      const mass =
          4 * (length - cut) + (pockets?.reduce((a, b) => a + b, 0) ?? 0),
        energy = Math.floor((m.energy * mass) / m.mass);
      stats.breaks++;
      stats.below += +(m.mass < 32 || m.energy < 440);
      m.mass -= mass;
      m.energy -= energy;
      if (round === 21) m.prior = m.lobes.join("");
      if (round >= 20) hinges.set(m, hit.hinge);
      m.snap = t;
      m.cutAt = { x: at.x, y: at.y, z: at.z };
      const piece = m.fabric && {
        organs: m.lobes.slice(cut),
        plate: m.fabric.slice(cut, length),
        fatigue: m.fatigue!.slice(cut),
        resin: m.resin!.slice(cut),
      };
      m.fatigue!.length = cut;
      if (m.resin) m.resin.length = cut;
      while (m.lobes.length > cut) m.sails -= m.lobes.pop()!;
      if (!energy) {
        if (m.fabric) m.fabric.length = cut;
        stats.failed++;
        hooks.cut?.(m, length, cut, t);
        for (let j = 0; j < mass; j++) emit(m, "waste");
        continue;
      }
      const probe =
        round === 21 &&
        cut > 0 &&
        firstWound === 0 &&
        t <= 12 * 960 &&
        instruction(m, cut) !== instruction(m, cut + 1);
      const study = round === 21 && (probe || !!m.wound);
      const redraw =
        mode === "redraw" && !transplant && round !== 21 && round !== 30;
      const base = genes(redraw ? ancestor : m);
      if (round === 37 && arm === "redraw" && n > 1) {
        const start = key(seed, t, m.id + 37598) % n;
        for (let k = 0; k < n; k++) {
          const q = movers[(k + start) % n];
          if (q !== m && q.mass) {
            base.gain = q.gain;
            break;
          }
        }
      }
      if (m.word && !redraw && !hooks.fullTemplate)
        base.word = m.repeat
          ? Array.from({ length: length - cut }, (_, j) =>
              instruction(m, cut + j),
            )
          : m.word.slice(cut, length);
      const all = study
        ? Array.from({ length }, (_, j) => instruction(m, j))
        : [];
      if (study) base.word = reflect(base.word!, all, hooks.assay ?? mode);
      const fixed =
        study ||
        !!transplant ||
        hooks.freeze ||
        !!hooks.frozenReading?.(m) ||
        (mode === "clone" && round !== 21);
      const g = fixed ? base : edit(base, key(seed, t, births + 780), round);
      if (g.word && !fixed)
        alter(g.word!, key(seed, t, births + 81923), hooks.fixedLength);
      if (g.word && !fixed && round >= 20)
        switchJoint(
          g.word!,
          key(seed, t, births + 121847),
          hooks.randomizeSites,
        );
      const child = newBody(at, g, m);
      child.mass = mass;
      child.energy = energy;
      if (identities) child.serials = identities;
      if (pockets) child.cargo = pockets;
      if (rays) child.rays = rays;
      if (piece) {
        m.fabric!.length = cut;
        Object.assign(child, {
          vx: m.vx,
          vy: m.vy,
          vz: m.vz,
          heading: m.heading,
          phase: m.vaned ? (m.phase - 30 * cut + 360) % 360 : m.phase,
          trace: m.trace,
          ...(m.pitch === undefined ? {} : { pitch: m.pitch }),
        });
        if (!hooks.molt) {
          child.lobes = piece.organs.slice();
          child.fabric = piece.plate.slice();
          child.sails = child.lobes.reduce((a, b) => a + b, 0);
          child.fatigue = piece.fatigue;
          child.resin = piece.resin;
          child.fatigue[0] = child.resin[0] = 0;
        }
        hooks.strip?.(m, child, t, piece.plate, piece.organs);
      }
      if (study) {
        if (mode === "clone") delete child.repeat;
        child.wound = (m.wound ?? 0) + 1;
        if (probe) {
          firstWound = child.id;
          hooks.wound?.(m, child, t, all.map((x) => x + 2).join(""), m.prior!);
        }
      }
      hooks.cut?.(m, length, cut, t, child);
      if (t > 6 * 960 && field.light[cell(m)] > 240 && stats.snaps.length < 5)
        stats.snaps.push([t, m.id, child.id, length, cut, mass, energy]);
      movers.push(child);
      births++;
      m.children++;
      hooks.birth?.(m, child);
    }
  }
  function step() {
    t++;
    if (round === 41 && arm !== "redraw" && t === 3841) hooks.freeze = true;
    if (round === 40 && arm === "redraw" && t === 12 * 960 + 1)
      hooks.freeze = true;
    if (round === 40 && !clear40) {
      if (t === 18 * 960 + 1)
        for (let i = 0; i < field.light.length; i++) field.light[i] >>= 2;
      if (t === 20 * 960 + 1 && finalLight) field.light.set(finalLight);
    }
    if (round >= 31 && round <= 33 && t === 3841) hooks.freeze = true;
    if (round === 30 && mode === "redraw" && t === 12 * 960 + 1)
      hooks.freeze = true;
    if ((round === 36 && arm !== "off") || round >= 37)
      for (const m of movers) {
        const prev = m.pitch ?? 0;
        incline(m, "live", t, seed);
        if (round >= 37 || arm !== "clone") {
          const work = (m.angularDebt ?? 0) + (m.pitch! - prev) ** 2;
          if (work >> 5 > m.energy) {
            m.pitch = prev;
            continue;
          }
          const paid = work >> 5;
          m.angularDebt = work % 32;
          m.energy -= paid;
          spent += paid;
          stats.rotation += paid;
        }
      }
    if (round === 35 && arm !== "off")
      for (const m of movers) incline(m, arm, t, seed);
    optics30?.locate(movers, locatePlate);
    cycle();
    scatter(movers, mobile);
    scatter(snow, drift);
    if (optics30) optics30.divide(movers, t, !!hooks.shuffleSun);
    else if (round >= 3) {
      absorb.fill(0);
      for (const m of movers) absorb[cell(m)] += area(m);
    }
    const n = movers.length;
    if (active(18)) {
      const offset =
        hooks.shuffleLift && n > 1 ? 1 + (key(seed, t, 607) % (n - 1)) : 0;
      for (let j = 0; j < n; j++) {
        const q = movers[(j + offset) % n];
        const target = hooks.neutral
          ? 0
          : clip(
              Math.round(((hooks.floatGain ?? q.b) * (700 - q.energy)) / 320),
              -8,
              8,
            );
        const m = movers[j];
        if (round >= 20 && !hooks.freeExpansion && target > m.lift!) {
          const units = Math.min(target - m.lift!, m.energy >> 1);
          m.energy -= 2 * units;
          spent += 2 * units;
          stats.expansion += 2 * units;
          m.lift = m.lift! + units;
        } else m.lift = target;
      }
    }
    for (let j = 0; j < n; j++) {
      const m = movers[(j + t) % n];
      if (active(8) && m.mass && m.parent) {
        const i = cell(m),
          site = byCell[i],
          a = lace[site - 1];
        if (a?.length) {
          const old = a.find((d) => d.t < m.born && !d.source.mass);
          hooks.visit?.(m, t, !!old);
          if (old && !stats.firstLegacy && t > 10500 && field.light[i] > 200) {
            stats.firstLegacy = t;
            stats.history = [old.source.id, old.id, site, m.id];
          }
        }
      }
      if (m.mass) {
        hooks.sample?.(m, t);
        motion(m, feed(m));
      }
    }
    if (round === 9 && active(9))
      network.step(
        t,
        movers,
        mobile,
        (p) =>
          !!hooks.sealed ||
          (p.start === hooks.sealStart && p.a.id === hooks.sealID),
      );
    const bills = active(28)
      ? movers.map((m) => {
          const units =
            hooks.gross || !m.lobes.length ? m.mass : 4 * m.lobes.length;
          return m.mass
            ? (units * (2 + +(field.heat[cell(m)] > 390)) +
                (key(seed, t, m.id + 23671) & 15)) >>
                4
            : 0;
        })
      : undefined;
    if (bills && hooks.permute && n > 1) {
      const offset = key(seed, t, 45117) % n;
      for (let j = 1; j < n; j += 2) {
        const p = (offset + j - 1) % n,
          q = (offset + j) % n;
        if (
          movers[p].mass &&
          movers[q].mass &&
          bills[p] !== bills[q] &&
          Math.min(movers[p].energy, movers[q].energy) >=
            Math.max(bills[p], bills[q])
        ) {
          stats.swaps++;
          [bills[p], bills[q]] = [bills[q], bills[p]];
        }
      }
    }
    for (let j = 0; j < n; j++) life(movers[j], bills?.[j]);
    if (active(25) && !hooks.sealedCargo)
      for (const m of movers)
        if (m.mass)
          stats.flux += exchange(
            m,
            t,
            seed,
            hooks.swapCargo,
            hooks.randomCargo,
          );
    if (active(15)) cleave(n);
    let k = 0;
    for (const m of movers) if (m.mass) movers[k++] = m;
    movers.length = k;
    if (round === 9 && active(9)) network.prune();
    if (round >= 4) for (const m of movers) develop(m);
    if (round === 29 && t === 15360) {
      const candidates = movers
        .filter((m) => m.lobes.length >= 2)
        .sort((a, b) => key(seed, t, a.id) - key(seed, t, b.id) || a.id - b.id);
      const target = candidates[hooks.secondSlot ? 1 : 0];
      if (target) {
        target.tag = 0;
        if (mode === "live" || mode === "clone") {
          target.lobes.fill(5 - resident);
          target.sails = target.lobes.length * (5 - resident);
        }
      }
    }
  }
  function matter() {
    return (
      sediment +
      lace.reduce((s, a) => s + a.length, 0) +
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
  if (round >= 4) for (const m of movers) develop(m);
  const initial = matter(),
    charge = energy();
  function check() {
    if (round >= 4)
      for (const m of movers)
        if (
          !accounted(m) ||
          (m.rays && m.rays.length !== m.lobes.length) ||
          (m.fabric && m.fabric.length !== m.lobes.length) ||
          m.lobes.length > Math.max(0, (m.mass - (m.fabric ? 0 : 8)) >> 2) ||
          (m.word &&
            (m.word.length < 1 ||
              m.word.length > 6 ||
              m.lobes.length > (m.repeat ? 6 : m.word.length))) ||
          m.sails !== m.lobes.reduce((a, b) => a + b, 0)
        )
          throw Error("Unpaid organ");
    for (const { a, b } of network.links)
      if (a.mate !== b.id || b.mate !== a.id || !a.mass || !b.mass)
        throw Error("Stale link");
    if (
      soil &&
      (soil.stock.some((x) => x < 0) ||
        soil.stock.reduce((a, b) => a + b, 0) !== sediment)
    )
      throw Error("Sediment imbalance");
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
    wakes,
    optical: optics30?.total,
    stats,
    transplant,
    hinges,
    soil,
    round,
    seed,
    mode: arm,
    network,
    sites,
    lace,
    snow,
    movers,
    field,
    step,
    matter,
    check,
    energy,
    sky: () => {
      const s = sky(t + 174, "ocean");
      if (dimmed()) s.sun >>= 2;
      return s;
    },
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
