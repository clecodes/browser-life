import { dist2 } from "../tidepool/matter.ts";
import {
  DAY,
  H,
  L,
  N,
  W,
  X,
  Y,
  Z,
  cell,
  clip,
  currents,
  key,
  sin,
  sky,
  water,
  type Point,
} from "../tidepool/water.ts";

export type PropelMode =
  | "evolve"
  | "free_thrust"
  | "no_support"
  | "constant_stroke"
  | "neutral_loco";

export type MoteSource = "bloom" | "waste" | "carcass" | "feed";
export type FoodOrigin = "bloom" | "leaf" | "detritus";

export interface PropelGenome {
  filter: number; // interception surface & hydrodynamic drag (0..16), ZERO buoyancy lift
  jaw: number; // leaf shearing fracture force & dense anterior structure (0..16)
  gut: number; // refractory digestion, benthic pickup & dense visceral mass (0..16)
  float: number; // buoyant lipid/swim bladder volume (0..16)
  fin: number; // propulsive muscle & turning torque, dense muscle tissue (0..16)
  duty: number; // active stroke ticks per 8-tick cycle (1..8)
  divMass: number; // division structural mass threshold (8..24, even)
}

export interface GutItem {
  energy: number;
  refractory: number;
  origin: FoodOrigin;
}

export interface Site extends Point {
  id: number;
  mass: number;
  capacity: number;
  height: number;
}

export interface Mote extends Point {
  id: number;
  source: MoteSource;
  born: number;
  settled: number;
  energy: number;
  refractory: number;
}

export interface SandPuff extends Point {
  t: number;
  strength: number;
}

export interface Swimmer extends Point {
  id: number;
  parentId: number;
  founderId: number;
  generation: number;
  born: number;
  mass: number;
  energy: number;
  gut: GutItem[];
  genome: PropelGenome;
  // Continuous kinematics & integrated orientation
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  vyaw: number;
  vpitch: number;
  cycleTick: number;
  // Instantaneous physical state (for honest animation & telemetry)
  stroking: boolean;
  strokeForce: number;
  normalLoad: number;
  tractionForce: number;
  gapeOpen: number;
  // Feeding & life history
  cooldown: number;
  digestTick: number;
  lastMeal: number;
  lastFood: (Point & { id: number; origin: FoodOrigin; source: MoteSource | "leaf" }) | null;
  lastDivide: number;
  meals: number;
  eatenBloom: number;
  eatenLeaf: number;
  eatenDetritus: number;
  offspring: number;
  // Rolling trajectory-only kinematic accumulators (resettable for census window)
  kTicks: number;
  kSpeedSum: number;
  kSpeedSqSum: number;
  kContactTicks: number;
  kBedGeoTicks: number;
  kHoverTicks: number;
  kTurnSum: number;
  kDistWater: number;
  kLocoEnergy: number;
  kTractionSum: number;
}

export interface PropelFounderSpec {
  genome: PropelGenome;
  count: number;
  mass?: number;
  energy?: number;
}

export interface PropelOptions {
  mode?: PropelMode;
  founders?: PropelFounderSpec[];
  noMutation?: boolean;
}

export const SIMPLEX_BUDGET = 16;
export const MIN_MASS = 3;
export const FLOOR_Y = 58;
export const ROOT_REFUGE = 35;
export const BLOOM_THRESHOLD = 32;
export const TISSUE_BUILD_COST = 14;
export const CATABOLISM_RETURN = 9;
export const CARCASS_ENERGY = 9;
export const DIV_ENERGY_COST = 10;
export const HANDLING_COOLDOWN = 6;
export const DIGESTION_PERIOD = 3;
export const SENSE_RADIUS = 768;
export const SENSE_RADIUS2 = SENSE_RADIUS * SENSE_RADIUS;

export const FOUNDER_GENOME: PropelGenome = {
  filter: 3,
  jaw: 3,
  gut: 3,
  float: 3,
  fin: 4,
  duty: 5,
  divMass: 12,
};

const round = Math.round;
const { cos, sin: msin, sqrt, atan2, hypot, abs, max, min, PI } = Math;
const margin = round(W * 0.065);
const originTick = 174;

type SimplexKey = "filter" | "jaw" | "gut" | "float" | "fin";
const SIMPLEX_PAIRS: ReadonlyArray<readonly [SimplexKey, SimplexKey]> = [
  ["filter", "jaw"],
  ["filter", "gut"],
  ["filter", "float"],
  ["filter", "fin"],
  ["jaw", "gut"],
  ["jaw", "float"],
  ["jaw", "fin"],
  ["gut", "float"],
  ["gut", "fin"],
  ["float", "fin"],
];

export function cloneGenome(g: PropelGenome): PropelGenome {
  return { ...g };
}

export function validateGenome(g: PropelGenome): boolean {
  return (
    Number.isInteger(g.filter) &&
    Number.isInteger(g.jaw) &&
    Number.isInteger(g.gut) &&
    Number.isInteger(g.float) &&
    Number.isInteger(g.fin) &&
    Number.isInteger(g.duty) &&
    Number.isInteger(g.divMass) &&
    g.filter >= 0 &&
    g.jaw >= 0 &&
    g.gut >= 0 &&
    g.float >= 0 &&
    g.fin >= 0 &&
    g.filter + g.jaw + g.gut + g.float + g.fin === SIMPLEX_BUDGET &&
    g.duty >= 1 &&
    g.duty <= 8 &&
    g.divMass >= 8 &&
    g.divMass <= 24 &&
    g.divMass % 2 === 0
  );
}

function wrapAngle(a: number): number {
  while (a > PI) a -= 2 * PI;
  while (a < -PI) a += 2 * PI;
  return a;
}

/**
 * Unconditionally stable implicit quadratic drag step on a single component vector.
 * Guaranteed: |w_new| <= |w| for all speeds, drag coefficients, and masses.
 */
export function applyImplicitQuadDrag(
  wx: number,
  wy: number,
  wz: number,
  ax: number,
  ay: number,
  az: number,
  ca: number,
  cl: number,
  mEff: number,
): [number, number, number] {
  const speed = hypot(wx, wy, wz);
  if (speed < 1e-9) return [0, 0, 0];
  const dotA = wx * ax + wy * ay + wz * az;
  const wax = dotA * ax;
  const way = dotA * ay;
  const waz = dotA * az;
  const wlx = wx - wax;
  const wly = wy - way;
  const wlz = wz - waz;
  const fa = 1 / (1 + (ca * speed) / mEff);
  const fl = 1 / (1 + (cl * speed) / mEff);
  return [wax * fa + wlx * fl, way * fa + wly * fl, waz * fa + wlz * fl];
}

function convexResp(v: number, base: number, span: number): number {
  const u = min(1, v / 12);
  return base + span * u * u;
}

export function propel(seed: number, options: PropelOptions = {}) {
  const mode: PropelMode = options.mode ?? "evolve";
  const noMutation = options.noMutation ?? false;

  const field = water();
  const sites: Site[] = [];
  const bodies: Swimmer[] = [];
  const snow: Mote[] = [];
  const puffs: SandPuff[] = [];

  let t = 0;
  let serial = 0;
  let sediment = 900;
  let growth = 0;
  let births = 0;
  let deaths = 0;
  let maxGeneration = 0;

  const cellHead = new Int32Array(N);
  let moteNext = new Int32Array(4096);
  const bodyHead = new Int32Array(N);
  let bodyNext = new Int32Array(1024);

  function tip(s: Site) {
    s.y = round((s.height * (s.mass + 24)) / (s.capacity + 24));
  }

  // 30 rooted ribbon-garden sites sized for 80-160 readable residents
  for (let row = 0; row < 3; row++) {
    for (let j = 0; j < 10; j++) {
      const id = ++serial;
      const r = key(seed, 0, id);
      const f = 0.06 + (j + 0.5) * 0.088 + ((r & 31) - 15) / 900;
      const bank = abs(f - 0.5) * 2;
      const height =
        (0.14 + (2 - row) * 0.075 + bank ** 2 * (0.52 - row * 0.1)) *
        (0.86 + ((r >>> 5) & 31) / 115);
      const s: Site = {
        id,
        x: round(f * W),
        y: 0,
        z: round((0.15 + row * 0.34) * L) + ((r >>> 10) & 511) - 256,
        height: round(H * min(0.68, height)),
        capacity: 100,
        mass: 72 + ((r >>> 20) % 18),
      };
      tip(s);
      sites.push(s);
    }
  }

  function emit(
    source: MoteSource,
    x: number,
    y: number,
    z: number,
    energy: number,
    refractory: number,
  ) {
    snow.push({
      id: ++serial,
      source,
      born: t,
      settled: -1,
      x: clip(round(x), 0, W - 1),
      y: clip(round(y), 0, H - 1),
      z: clip(round(z), 0, L - 1),
      energy: max(0, round(energy)),
      refractory: clip(round(refractory), 0, 10),
    });
  }

  function spawnBody(
    genome: PropelGenome,
    mass: number,
    energy: number,
    x: number,
    y: number,
    z: number,
    parentId: number,
    founderId: number,
    generation: number,
    gut: GutItem[] = [],
  ) {
    const id = ++serial;
    const r = key(seed, t, id);
    const yaw = ((r & 1023) / 1024) * 2 * PI - PI;
    bodies.push({
      id,
      x: clip(round(x), margin, W - margin),
      y: clip(round(y), FLOOR_Y, H - 180),
      z: clip(round(z), 140, L - 140),
      parentId,
      founderId: founderId || id,
      generation,
      born: t,
      mass,
      energy,
      gut,
      genome: cloneGenome(genome),
      vx: cos(yaw) * 8,
      vy: 0,
      vz: msin(yaw) * 8,
      yaw,
      pitch: 0,
      vyaw: 0,
      vpitch: 0,
      cycleTick: r & 7,
      stroking: false,
      strokeForce: 0,
      normalLoad: 0,
      tractionForce: 0,
      gapeOpen: 0,
      cooldown: 0,
      digestTick: r % DIGESTION_PERIOD,
      lastMeal: -1,
      lastFood: null,
      lastDivide: -1,
      meals: 0,
      eatenBloom: 0,
      eatenLeaf: 0,
      eatenDetritus: 0,
      offspring: 0,
      kTicks: 0,
      kSpeedSum: 0,
      kSpeedSqSum: 0,
      kContactTicks: 0,
      kBedGeoTicks: 0,
      kHoverTicks: 0,
      kTurnSum: 0,
      kDistWater: 0,
      kLocoEnergy: 0,
      kTractionSum: 0,
    });
  }

  const founderSpecs: PropelFounderSpec[] = options.founders ?? [
    { genome: FOUNDER_GENOME, count: 48, mass: 9, energy: 95 },
  ];
  for (const spec of founderSpecs) {
    for (let k = 0; k < spec.count; k++) {
      const r = key(seed, 19, serial + 1 + k * 37);
      const x = margin + (((r & 4095) * (W - 2 * margin)) / 4096);
      const y = FLOOR_Y + 40 + ((((r >>> 12) & 1023) * (H - 380)) / 1024);
      const z = 180 + ((((r >>> 22) & 1023) * (L - 360)) / 1024);
      spawnBody(spec.genome, spec.mass ?? 9, spec.energy ?? 95, x, y, z, 0, 0, 0);
    }
  }

  // Initial suspended bloom + ambient sinking detritus
  for (let j = 0; j < 110; j++) {
    const r = key(seed, 0, serial + 1);
    emit(
      "bloom",
      ((r & 4095) * W) / 4096,
      300 + ((((r >>> 12) & 1023) * (H - 500)) / 1024),
      (((r >>> 22) & 1023) * L) / 1024,
      28,
      0,
    );
  }
  for (let j = 0; j < 70; j++) {
    const r = key(seed, 5, serial + 1);
    emit(
      "waste",
      ((r & 4095) * W) / 4096,
      (((r >>> 12) & 1023) * 320) / 1024,
      (((r >>> 22) & 1023) * L) / 1024,
      12,
      8,
    );
  }

  const TOTAL_MATTER = matter();

  function mutateGenome(g: PropelGenome, r1: number, r2: number): PropelGenome {
    const out = cloneGenome(g);
    if (noMutation) return out;
    // Exact detailed-balance random walk on 5-tissue simplex (p = 0.50)
    if ((r1 & 1) === 0) {
      const pair = SIMPLEX_PAIRS[(r1 >>> 2) % SIMPLEX_PAIRS.length];
      const fwd = ((r1 >>> 6) & 1) === 0;
      const donor = fwd ? pair[0] : pair[1];
      const recv = fwd ? pair[1] : pair[0];
      if (out[donor] > 0 && out[recv] < SIMPLEX_BUDGET) {
        out[donor]--;
        out[recv]++;
      }
    }
    // Stroke duty random walk (p = 0.25)
    if ((r2 & 3) === 0) {
      const cand = out.duty + (((r2 >>> 2) & 1) === 0 ? 1 : -1);
      if (cand >= 1 && cand <= 8) out.duty = cand;
    }
    // Division mass random walk (p = 0.20)
    if (((r2 >>> 8) & 255) < 51) {
      const cand = out.divMass + (((r2 >>> 16) & 1) === 0 ? 2 : -2);
      if (cand >= 8 && cand <= 24) out.divMass = cand;
    }
    return out;
  }

  function scatter(x: number, y: number, z: number) {
    if (![x, y, z].every(Number.isFinite)) return 0;
    const amount = min(16, sediment);
    sediment -= amount;
    for (let j = 0; j < amount; j++) {
      const r = key(seed, t, serial + 1);
      emit(
        "feed",
        x + (r & 511) - 256,
        y + ((r >>> 9) & 255) - 128,
        z + ((r >>> 17) & 511) - 256,
        24,
        0,
      );
    }
    return amount;
  }

  function refresh() {
    field.drag.fill(0);
    field.shade.fill(0);
    for (const s of sites) {
      const i = cell(s);
      field.shade[i] += s.mass;
      field.drag[i] += s.mass >> 1;
    }
    currents(field, originTick + t, "ocean");
  }
  refresh();

  function grow() {
    for (const s of sites) {
      const r = key(seed, t, s.id);
      const lit = field.light[cell(s)];
      // Calibrated primary productivity for crisp 80-160 resident community
      if (sediment > 0 && s.mass < s.capacity && (r & 4095) < ((lit * 5) >> 2)) {
        s.mass++;
        sediment--;
        growth++;
      }
      if (
        s.mass >= BLOOM_THRESHOLD &&
        lit > 30 &&
        ((r >>> 16) & 2047) < max(12, s.mass - 18)
      ) {
        s.mass--;
        emit("bloom", s.x, s.y + 80, s.z, 28, 0);
      }
      tip(s);
    }
  }

  function drift() {
    let n = 0;
    for (let idx = 0; idx < snow.length; idx++) {
      const p = snow[idx];
      const i = cell(p);
      const r = key(seed, t, p.id);
      const age = t - p.born;

      if (p.source === "bloom" && age > 100 && (age - 100) % 12 === 0) {
        if (p.energy > 11) p.energy--;
        if (p.refractory < 8) p.refractory++;
      }
      if (p.settled >= 0 && (t - p.settled) % 18 === 0 && p.energy > 0) {
        p.energy--;
        if (p.refractory < 10) p.refractory++;
      }

      const floating = p.source === "bloom" && age < 100;
      const sink = floating
        ? -14
        : p.source === "waste"
          ? 12
          : p.source === "carcass"
            ? 10
            : 5;

      if (p.settled === -1) {
        p.x = clip(p.x + (field.u[i] >> 1) + (r & 7) - 3, 0, W - 1);
        p.z = clip(p.z + (field.w[i] >> 1) + ((r >>> 4) & 7) - 3, 0, L - 1);
        p.y = clip(p.y + round(field.v[i] / 5) - sink, 0, H - 1);
      } else {
        p.x = clip(p.x + (field.u[i] >> 4) + ((r & 3) - 1), 0, W - 1);
        p.z = clip(p.z + (field.w[i] >> 4) + (((r >>> 2) & 3) - 1), 0, L - 1);
      }

      if (p.y === 0 && p.settled === -1) p.settled = t;
      const settleLife = p.energy === 0 ? 32 : 165;
      if (p.settled >= 0 && t - p.settled >= settleLife) {
        sediment++;
      } else {
        snow[n++] = p;
      }
    }
    snow.length = n;
  }

  function rebuildGrids() {
    cellHead.fill(-1);
    if (moteNext.length < snow.length) {
      moteNext = new Int32Array(max(snow.length * 2, 4096));
    }
    for (let i = 0; i < snow.length; i++) {
      if (snow[i].energy <= 0) continue;
      const c = cell(snow[i]);
      moteNext[i] = cellHead[c];
      cellHead[c] = i;
    }

    bodyHead.fill(-1);
    if (bodyNext.length < bodies.length) {
      bodyNext = new Int32Array(max(bodies.length * 2, 1024));
    }
    for (let i = 0; i < bodies.length; i++) {
      const c = cell(bodies[i]);
      bodyNext[i] = bodyHead[c];
      bodyHead[c] = i;
    }
  }

  function gutCapacity(mass: number, g: PropelGenome): number {
    return 2 + (g.gut >> 2) + (mass >> 3);
  }

  function findNearestFood(b: Swimmer) {
    // 100% apparatus-blind local scan within SENSE_RADIUS (768u -> ±2 cells)
    const cx0 = b.x >> 9;
    const cy0 = b.y >> 9;
    const cz0 = b.z >> 9;
    const xLo = max(0, cx0 - 2);
    const xHi = min(X - 1, cx0 + 2);
    const yLo = max(0, cy0 - 2);
    const yHi = min(Y - 1, cy0 + 2);
    const zLo = max(0, cz0 - 2);
    const zHi = min(Z - 1, cz0 + 2);

    let bestD2 = SENSE_RADIUS2 + 1;
    let bestMoteIdx = -1;

    for (let cy = yLo; cy <= yHi; cy++) {
      const yOff = cy * Z;
      for (let cz = zLo; cz <= zHi; cz++) {
        const rowOff = (cz + yOff) * X;
        for (let cx = xLo; cx <= xHi; cx++) {
          let idx = cellHead[cx + rowOff];
          while (idx !== -1) {
            const m = snow[idx];
            if (m.energy > 0) {
              const d2 = dist2(b, m);
              if (d2 < bestD2) {
                bestD2 = d2;
                bestMoteIdx = idx;
              }
            }
            idx = moteNext[idx];
          }
        }
      }
    }

    let bestSite: Site | null = null;
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      if (s.mass <= ROOT_REFUGE || s.y < 220) continue;
      const bladeY = clip(b.y, round(s.y * 0.45), s.y);
      const dx = b.x - s.x;
      const dy = b.y - bladeY;
      const dz = b.z - s.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestSite = s;
        bestMoteIdx = -1;
      }
    }

    if (bestSite) return { kind: "site" as const, item: bestSite, d2: bestD2 };
    if (bestMoteIdx !== -1) {
      return { kind: "mote" as const, index: bestMoteIdx, item: snow[bestMoteIdx], d2: bestD2 };
    }
    return null;
  }

  function tryEat(
    b: Swimmer,
    target: ReturnType<typeof findNearestFood>,
  ): boolean {
    if (!target || b.cooldown > 0) return false;
    const g = b.genome;
    if (b.gut.length >= gutCapacity(b.mass, g)) return false;

    const reach = 145 + g.filter * 8 + b.mass * 3;
    if (target.d2 > reach * reach) return false;

    b.cooldown = HANDLING_COOLDOWN;
    const r = (key(seed, t, b.id * 97 + target.item.id) & 65535) / 65536;

    if (target.kind === "site") {
      const s = target.item;
      if (s.mass <= ROOT_REFUGE) return false;
      const pShear = convexResp(g.jaw, 0.06, 0.89);
      if (r >= pShear) return false;
      s.mass--;
      tip(s);
      b.gut.push({ energy: 32, refractory: 6, origin: "leaf" });
      b.lastMeal = t;
      b.lastFood = { id: s.id, x: s.x, y: s.y, z: s.z, origin: "leaf", source: "leaf" };
      b.meals++;
      b.eatenLeaf++;
      return true;
    } else {
      const m = target.item;
      if (m.energy <= 0) return false;
      const pCatch =
        m.settled >= 0
          ? convexResp(g.gut, 0.06, 0.89)
          : convexResp(g.filter, 0.06, 0.89);
      if (r >= pCatch) {
        const k = key(seed, t, m.id * 31 + b.id);
        m.x = clip(m.x + ((k & 63) - 32), 0, W - 1);
        m.y = clip(m.y + (((k >>> 6) & 63) - 32), 0, H - 1);
        return false;
      }
      const origin: FoodOrigin =
        m.source === "bloom" || m.source === "feed" ? "bloom" : "detritus";
      b.gut.push({ energy: m.energy, refractory: m.refractory, origin });
      b.lastMeal = t;
      b.lastFood = { id: m.id, x: m.x, y: m.y, z: m.z, origin, source: m.source };
      b.meals++;
      if (origin === "bloom") b.eatenBloom++;
      else b.eatenDetritus++;
      m.energy = -1;
      return true;
    }
  }

  function digest(b: Swimmer) {
    if (b.gut.length === 0) return;
    if ((t - b.digestTick) % DIGESTION_PERIOD !== 0) return;
    const item = b.gut.shift()!;
    const labile = (10 - item.refractory) / 10;
    const refEff = convexResp(b.genome.gut, 0.08, 0.86);
    const eff = clip(labile * 0.85 + (1 - labile) * refEff, 0.05, 0.94);
    const gained = min(item.energy, round(item.energy * eff));
    const maxEnergy = 72 + b.mass * 10;
    b.energy = min(maxEnergy, b.energy + gained);

    const growthThreshold = 34 + b.mass * 2;
    if (item.energy > 0 && b.energy >= growthThreshold && b.mass < b.genome.divMass + 3) {
      b.mass++;
      b.energy -= TISSUE_BUILD_COST;
    } else {
      const unextracted = max(0, item.energy - gained);
      const wasteEnergy =
        item.refractory >= 10 ? 0 : min(10, Math.floor(unextracted * 0.65));
      emit("waste", b.x, max(0, b.y - 50), b.z, wasteEnergy, 10);
    }
  }

  function resetKinematics() {
    for (const b of bodies) {
      b.kTicks = 0;
      b.kSpeedSum = 0;
      b.kSpeedSqSum = 0;
      b.kContactTicks = 0;
      b.kBedGeoTicks = 0;
      b.kHoverTicks = 0;
      b.kTurnSum = 0;
      b.kDistWater = 0;
      b.kLocoEnergy = 0;
      b.kTractionSum = 0;
    }
  }

  function step() {
    t++;
    refresh();
    grow();
    drift();
    rebuildGrids();

    const nBodies = bodies.length;
    const nextState = new Array<{
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      vz: number;
      yaw: number;
      pitch: number;
      vyaw: number;
      vpitch: number;
      stroking: boolean;
      strokeForce: number;
      normalLoad: number;
      tractionForce: number;
      locoBurn: number;
      relSpeed: number;
      turnDelta: number;
      gapeOpen: number;
    }>(nBodies);

    for (let j = 0; j < nBodies; j++) {
      const idx = (t + j) % nBodies;
      const b = bodies[idx];
      const g = b.genome;
      if (b.cooldown > 0) b.cooldown--;

      const target = b.gut.length < gutCapacity(b.mass, g) ? findNearestFood(b) : null;
      let chase = target;
      if (target && tryEat(b, target)) {
        chase = null;
      }

      // Effective locomotor genes (neutral_loco decouples propulsion force & duty from genome)
      const effFin = mode === "neutral_loco" ? FOUNDER_GENOME.fin : g.fin;
      const effDuty =
        mode === "constant_stroke"
          ? 8
          : mode === "neutral_loco"
            ? FOUNDER_GENOME.duty
            : g.duty;

      const ci = cell(b);
      const localHeat = field.heat[ci];
      // Archimedes buoyancy: ZERO fake lift on filter; muscle (fin) & gut & jaw are dense
      const waterDensity = 222 - round((b.y / H) * 78) - round((localHeat - 180) * 0.14);
      const bodyDensity =
        164 + 3 * g.jaw + 7 * g.gut + 4 * g.fin - 11 * g.float + 3 * b.gut.length;
      const fBuoy = clip((waterDensity - bodyDensity) * 0.72, -55, 55);

      const mEff = max(4, b.mass + b.gut.length * 0.5);
      // Near-bed boundary layer attenuates ambient current cleanly
      const flowScale = b.y < 140 ? 0.16 : 0.42;
      const ux = field.u[ci] * flowScale;
      const uy = field.v[ci] * flowScale;
      const uz = field.w[ci] * flowScale;

      // Soft local crowding repulsion (plus firm bed footprint spacing on floor)
      let pushX = 0,
        pushY = 0,
        pushZ = 0;
      const bx0 = b.x >> 9;
      const by0 = b.y >> 9;
      const bz0 = b.z >> 9;
      for (let cy = max(0, by0 - 1); cy <= min(Y - 1, by0 + 1); cy++) {
        const yOff = cy * Z;
        for (let cz = max(0, bz0 - 1); cz <= min(Z - 1, bz0 + 1); cz++) {
          const rowOff = (cz + yOff) * X;
          for (let cx = max(0, bx0 - 1); cx <= min(X - 1, bx0 + 1); cx++) {
            let q = bodyHead[cx + rowOff];
            while (q !== -1) {
              if (q !== idx) {
                const o = bodies[q];
                const dx = b.x - o.x;
                const dy = b.y - o.y;
                const dz = b.z - o.z;
                const d2 = dx * dx + dy * dy + dz * dz;
                const rad = b.y <= FLOOR_Y + 12 && o.y <= FLOOR_Y + 12 ? 250 : 210;
                if (d2 > 0 && d2 < rad * rad) {
                  const d = sqrt(d2);
                  const f = ((rad - d) / rad) * 26;
                  pushX += (dx / d) * f;
                  pushY += (dy / d) * f * 0.5;
                  pushZ += (dz / d) * f;
                }
              }
              q = bodyNext[q];
            }
          }
        }
      }

      // Desired aim direction from nearest local food (apparatus-blind) or gentle wall avoidance
      let desiredYaw = b.yaw;
      let desiredPitch = 0;
      let throttle = 0.32;

      if (chase) {
        const targetY =
          chase.kind === "site"
            ? clip(b.y, round(chase.item.y * 0.45), chase.item.y)
            : chase.item.y;
        const dx = chase.item.x - b.x;
        const dy = targetY - b.y;
        const dz = chase.item.z - b.z;
        const horiz = hypot(dx, dz);
        desiredYaw = atan2(dz, dx);
        desiredPitch = clip(atan2(dy, max(12, horiz)), -0.95, 0.95);
        throttle = 1.0;
      } else {
        // Gentle glass avoidance so organisms don't grind against tank walls
        let wx = cos(b.yaw);
        let wz = msin(b.yaw);
        if (b.x < margin + 320) wx += 1.4;
        if (b.x > W - margin - 320) wx -= 1.4;
        if (b.z < 260) wz += 1.2;
        if (b.z > L - 260) wz -= 1.2;
        desiredYaw = atan2(wz, wx);
        // Gentle wandering yaw wave
        desiredYaw = wrapAngle(desiredYaw + 0.08 * (sin(b.id * 17 + t * 2) / 1024));
        desiredPitch = 0;
        // Dense resting bodies idle cheaply when no food is within reach
        throttle = b.y <= FLOOR_Y + 4 && fBuoy < -12 ? 0.12 : 0.34;
      }

      // Integrated angular dynamics: torque bounded by fin muscle, inertia scaled by mass & filter
      const iRot = (mEff / 10) * (1 + g.filter * 0.18);
      const maxTorque = 0.14 + 0.065 * effFin;
      const yawErr = wrapAngle(desiredYaw - b.yaw);
      const pitchErr = clip(desiredPitch - b.pitch, -1.2, 1.2);

      // Modulate forward throttle by heading alignment so swimmers turn before bursting away from food
      if (chase && mode !== "free_thrust") {
        const align = max(0, cos(yawErr) * cos(pitchErr));
        throttle = 0.16 + 0.84 * align;
      }

      const yawTorque = clip(yawErr * 0.55 - b.vyaw * 0.45, -maxTorque, maxTorque);
      const pitchTorque = clip(pitchErr * 0.55 - b.vpitch * 0.45, -maxTorque * 0.9, maxTorque * 0.9);
      const newVyaw = (b.vyaw + yawTorque / iRot) * 0.65;
      const newVpitch = (b.vpitch + pitchTorque / iRot) * 0.65;
      let newYaw = wrapAngle(b.yaw + newVyaw);
      let newPitch = clip(b.pitch + newVpitch, -1.05, 1.05);
      let turnWork = (abs(yawTorque) + abs(pitchTorque)) * iRot * 0.018;

      // In free_thrust control, allow instant omnidirectional thrust direction (Round 1 ablation)
      let ax = cos(newPitch) * cos(newYaw);
      let ay = msin(newPitch);
      let az = cos(newPitch) * msin(newYaw);
      if (mode === "free_thrust") {
        ax = cos(desiredPitch) * cos(desiredYaw);
        ay = msin(desiredPitch);
        az = cos(desiredPitch) * msin(desiredYaw);
        newYaw = desiredYaw;
        newPitch = desiredPitch;
        turnWork = 0;
      }

      // Unified periodic stroke actuator (8-tick cycle)
      const cycleTick = (b.cycleTick + 1) & 7;
      const stroking = cycleTick < effDuty;
      const cycleImpulse = 64 + 54 * effFin;
      const rawT = stroking ? throttle * (cycleImpulse / effDuty) : 0;

      // Determine grounded traction partition BEFORE water thrust (unilateral contact)
      const onBed = b.y <= FLOOR_Y && fBuoy < 0;
      const passiveSupportAllowed = mode !== "no_support";
      const chi = onBed && passiveSupportAllowed ? clip(-fBuoy / 36, 0, 1) : 0;
      const waterT = (1 - chi) * rawT;

      // Unconstrained acceleration from water thrust + buoyancy + crowding
      let vx1 = b.vx + (waterT * ax + pushX) / mEff;
      let vy1 = b.vy + (waterT * ay + fBuoy + pushY) / mEff;
      let vz1 = b.vz + (waterT * az + pushZ) / mEff;

      // Implicit anisotropic quadratic drag (Lighthill-Weihs: active swimming has 2.2x coasting drag!)
      const activeDragMult = mode === "constant_stroke" ? 2.1 : stroking ? 2.2 : 1.0;
      const ca = 0.0058 * activeDragMult * (1 + 0.28 * g.filter + 0.035 * mEff);
      const cl = 4.0 * ca;
      const [wx1, wy1, wz1] = applyImplicitQuadDrag(
        vx1 - ux,
        vy1 - uy,
        vz1 - uz,
        ax,
        ay,
        az,
        ca,
        cl,
        mEff,
      );
      vx1 = ux + wx1;
      vy1 = uy + wy1;
      vz1 = uz + wz1;

      // Exact unilateral bed contact from unconstrained vertical velocity update
      let normalLoad = 0;
      let tractionForce = 0;
      let hoverTax = 0;
      let bedWork = 0;
      if (b.y <= FLOOR_Y && vy1 < 0) {
        const requiredN = -mEff * vy1;
        vy1 = 0;
        if (passiveSupportAllowed) {
          normalLoad = requiredN;
          // Horizontal substrate traction from the SAME actuator (bounded by mu * N)
          const horizAim = hypot(ax, az);
          if (chi * rawT > 0 && horizAim > 1e-4 && normalLoad > 0) {
            const mu = 1.65;
            tractionForce = min(chi * rawT, mu * normalLoad);
            const hx = ax / horizAim;
            const hz = az / horizAim;
            const vhBefore = vx1 * hx + vz1 * hz;
            const dv = tractionForce / mEff;
            vx1 += hx * dv;
            vz1 += hz * dv;
            // Exact discrete midpoint kinetic work on substrate
            bedWork = max(0, tractionForce * (vhBefore + 0.5 * dv)) / 12000;
            // Mild bed rolling resistance
            vx1 *= 0.88;
            vz1 *= 0.88;
            if (tractionForce > 6 && puffs.length < 96 && (t + b.id) % 4 === 0) {
              puffs.push({ t, x: b.x, y: FLOOR_Y - 12, z: b.z, strength: tractionForce });
            }
          } else {
            // Resting friction holds body steady on sand at zero cost
            vx1 *= 0.72;
            vz1 *= 0.72;
          }
        } else {
          // no_support ablation: floor clamp charges full active hover-actuator slip power!
          hoverTax = (requiredN * requiredN) / (9500 * (effFin + 1.5));
        }
      }

      // Actuator-disk power ledger (NO double-counting drag dissipation!)
      const relAlongA = (vx1 - ux) * ax + (vy1 - uy) * ay + (vz1 - uz) * az;
      const slipPower = (waterT * waterT) / (26000 * (effFin + 1.5));
      const mechWork = max(0, waterT * relAlongA) / 14000;
      const locoBurn = slipPower + mechWork + bedWork + turnWork + hoverTax;

      const nx = clip(round(b.x + vx1), margin, W - margin);
      const ny = clip(round(b.y + vy1), FLOOR_Y, H - 180);
      const nz = clip(round(b.z + vz1), 140, L - 140);
      if (nx <= margin || nx >= W - margin) vx1 = -vx1 * 0.5;
      if (ny >= H - 180) vy1 = min(0, vy1);
      if (nz <= 140 || nz >= L - 140) vz1 = -vz1 * 0.5;

      const relSpeed = hypot(vx1 - ux, vy1 - uy, vz1 - uz);
      // Honest visual filter gape: opens when filter tissue sweeps moving water
      const gapeOpen = g.filter >= 3 ? clip((relSpeed * g.filter) / 110, 0, 1) : 0;

      nextState[idx] = {
        x: nx,
        y: ny,
        z: nz,
        vx: vx1,
        vy: vy1,
        vz: vz1,
        yaw: newYaw,
        pitch: newPitch,
        vyaw: newVyaw,
        vpitch: newVpitch,
        stroking,
        strokeForce: rawT,
        normalLoad,
        tractionForce,
        locoBurn,
        relSpeed,
        turnDelta: abs(wrapAngle(newYaw - b.yaw)),
        gapeOpen,
      };
    }

    // Compact consumed motes
    let keptMotes = 0;
    for (let i = 0; i < snow.length; i++) {
      if (snow[i].energy >= 0) snow[keptMotes++] = snow[i];
    }
    snow.length = keptMotes;

    // Expire old sand puffs
    while (puffs.length > 0 && t - puffs[0].t > 24) puffs.shift();

    // Commit state, digestion, energy burn, catabolism, death, and division
    const alive: Swimmer[] = [];
    const newborns: Swimmer[] = [];

    for (let i = 0; i < nBodies; i++) {
      const b = bodies[i];
      const st = nextState[i];
      b.x = st.x;
      b.y = st.y;
      b.z = st.z;
      b.vx = st.vx;
      b.vy = st.vy;
      b.vz = st.vz;
      b.yaw = st.yaw;
      b.pitch = st.pitch;
      b.vyaw = st.vyaw;
      b.vpitch = st.vpitch;
      b.cycleTick = (b.cycleTick + 1) & 7;
      b.stroking = st.stroking;
      b.strokeForce = st.strokeForce;
      b.normalLoad = st.normalLoad;
      b.tractionForce = st.tractionForce;
      b.gapeOpen = b.gapeOpen * 0.7 + st.gapeOpen * 0.3;

      // Trajectory-only kinematic accumulators
      b.kTicks++;
      b.kSpeedSum += st.relSpeed;
      b.kSpeedSqSum += st.relSpeed * st.relSpeed;
      if (st.normalLoad > 0) b.kContactTicks++;
      if (b.y <= FLOOR_Y + 8) b.kBedGeoTicks++;
      if (b.y > FLOOR_Y + 8 && st.relSpeed < 3.5) b.kHoverTicks++;
      b.kTurnSum += st.turnDelta;
      b.kDistWater += st.relSpeed;
      b.kLocoEnergy += st.locoBurn;
      b.kTractionSum += st.tractionForce;

      digest(b);

      const ci = cell(b);
      const heat = field.heat[ci];
      const age = t - b.born;
      const wear = age > 1400 ? (age - 1400) / 2400 : 0;
      const baseMaint = (b.mass * (3.6 + heat / 100)) / 920;
      const tissueMaint = (b.genome.jaw * 1.2 + b.genome.gut * 0.9 + b.genome.filter * 0.9 + b.genome.fin * 1.1) / 520;
      const burn = max(0.06, baseMaint + tissueMaint + st.locoBurn + wear);
      b.energy -= burn;

      while (b.energy <= 0 && b.mass >= MIN_MASS) {
        b.mass--;
        b.energy += CATABOLISM_RETURN;
        emit("waste", b.x, max(0, b.y - 30), b.z, 0, 10);
      }

      if (b.mass < MIN_MASS) {
        deaths++;
        for (let u = 0; u < b.mass; u++) {
          const r = key(seed, t, b.id * 131 + u);
          emit(
            "carcass",
            b.x + (r & 63) - 32,
            b.y + ((r >>> 6) & 63) - 32,
            b.z + ((r >>> 12) & 63) - 32,
            CARCASS_ENERGY,
            5,
          );
        }
        for (let u = 0; u < b.gut.length; u++) {
          const item = b.gut[u];
          const r = key(seed, t, b.id * 173 + u);
          emit(
            item.origin === "bloom" ? "bloom" : "carcass",
            b.x + (r & 63) - 32,
            b.y + ((r >>> 6) & 63) - 32,
            b.z + ((r >>> 12) & 63) - 32,
            item.energy,
            item.refractory,
          );
        }
        b.mass = 0;
        b.gut.length = 0;
        continue;
      }

      const divThresholdEnergy = 26 + b.genome.divMass * 2;
      if (b.mass >= b.genome.divMass && b.energy >= divThresholdEnergy) {
        const childMass = Math.floor(b.mass / 2);
        const parentMass = b.mass - childMass;
        const childGut = b.gut.splice(0, Math.floor(b.gut.length / 2));
        const availEnergy = max(0, b.energy - DIV_ENERGY_COST);
        const childEnergy = availEnergy * 0.5;
        b.mass = parentMass;
        b.energy = availEnergy - childEnergy;
        b.lastDivide = t;
        b.offspring++;

        const r1 = key(seed, t, b.id * 257 + births);
        const r2 = key(seed, t, b.id * 521 + births);
        const childGenome = mutateGenome(b.genome, r1, r2);
        const nextGen = b.generation + 1;
        if (nextGen > maxGeneration) maxGeneration = nextGen;
        births++;

        const id = ++serial;
        const offX = ((r1 & 1) === 0 ? 1 : -1) * 56;
        const offZ = (((r1 >>> 1) & 1) === 0 ? 1 : -1) * 40;
        newborns.push({
          id,
          x: clip(b.x + offX, margin, W - margin),
          y: clip(b.y, FLOOR_Y, H - 180),
          z: clip(b.z + offZ, 140, L - 140),
          parentId: b.id,
          founderId: b.founderId,
          generation: nextGen,
          born: t,
          mass: childMass,
          energy: childEnergy,
          gut: childGut,
          genome: childGenome,
          vx: b.vx,
          vy: b.vy,
          vz: b.vz,
          yaw: wrapAngle(b.yaw + PI * 0.25 * (((r1 >>> 3) & 1) ? 1 : -1)),
          pitch: b.pitch,
          vyaw: 0,
          vpitch: 0,
          cycleTick: r2 & 7,
          stroking: false,
          strokeForce: 0,
          normalLoad: 0,
          tractionForce: 0,
          gapeOpen: 0,
          cooldown: HANDLING_COOLDOWN,
          digestTick: r2 % DIGESTION_PERIOD,
          lastMeal: -1,
          lastFood: null,
          lastDivide: t,
          meals: 0,
          eatenBloom: 0,
          eatenLeaf: 0,
          eatenDetritus: 0,
          offspring: 0,
          kTicks: 0,
          kSpeedSum: 0,
          kSpeedSqSum: 0,
          kContactTicks: 0,
          kBedGeoTicks: 0,
          kHoverTicks: 0,
          kTurnSum: 0,
          kDistWater: 0,
          kLocoEnergy: 0,
          kTractionSum: 0,
        });
      }

      alive.push(b);
    }

    bodies.length = 0;
    for (let i = 0; i < alive.length; i++) bodies.push(alive[i]);
    for (let i = 0; i < newborns.length; i++) bodies.push(newborns[i]);
  }

  function matter() {
    let sum = sediment + snow.length;
    for (let i = 0; i < sites.length; i++) sum += sites[i].mass;
    for (let i = 0; i < bodies.length; i++) sum += bodies[i].mass + bodies[i].gut.length;
    return sum;
  }

  function check() {
    if (sediment < 0 || !Number.isInteger(sediment) || matter() !== TOTAL_MATTER) {
      throw Error(`Matter imbalance at t=${t}: got ${matter()}, expected ${TOTAL_MATTER}`);
    }
    for (const s of sites) {
      if (!Number.isInteger(s.mass) || s.mass < 0 || s.mass > s.capacity) {
        throw Error(`Invalid site mass at t=${t}`);
      }
    }
    for (const b of bodies) {
      if (
        !Number.isInteger(b.mass) ||
        b.mass < MIN_MASS ||
        !Number.isFinite(b.energy) ||
        !Number.isFinite(b.vx) ||
        !Number.isFinite(b.yaw) ||
        !validateGenome(b.genome) ||
        b.y < FLOOR_Y ||
        b.y >= H
      ) {
        throw Error(`Invalid swimmer id=${b.id} at t=${t}`);
      }
    }
  }

  return {
    step,
    scatter,
    check,
    matter,
    resetKinematics,
    field,
    sites,
    bodies,
    snow,
    puffs,
    mode,
    sky: () => sky(t + originTick, "ocean"),
    get t() {
      return t;
    },
    get growth() {
      return growth;
    },
    get sediment() {
      return sediment;
    },
    get births() {
      return births;
    },
    get deaths() {
      return deaths;
    },
    get maxGeneration() {
      return maxGeneration;
    },
    get totalMatter() {
      return TOTAL_MATTER;
    },
  };
}

export type Propel = ReturnType<typeof propel>;
export { DAY, H, L, W };
