import {
  DAY,
  H,
  L,
  N,
  W,
  X,
  Y,
  Z,
  clip,
  currents,
  key,
  sky,
  water,
} from "../tidepool/water.ts";
import { applyImplicitQuadDrag } from "../propel/model.ts";
import {
  buildBodyGeometry,
  type BodyGeometry,
  type MorphGenome,
  type TissueMix,
} from "../morph/geometry.ts";
import {
  R_CHEM_SQ,
  K_CHEM,
  K_LIGHT,
  NOISE_SIGMA,
  POLICY_LEN,
  computeShaftNormalization,
  evalShaftMultiplier,
  evalPlumePolicy,
  getLightShafts,
  makeFounderPolicy,
  type SensorReading,
} from "../plume/model.ts";

export type AccelMode = "soa_evolve" | "aos_reference" | "soa_high_pop" | "soa_stasis";

export const MIN_MASS = 1;
export const MAX_MASS = 64;
export const FLOOR_Y = 58;
export const BASAL_REFUGE = 12;
export const TISSUE_BUILD_COST = 16;
export const CATABOLISM_RETURN = 7;
export const DIV_ENERGY_COST = 6;
export const HANDLING_COOLDOWN = 4;
export const DIGESTION_PERIOD = 2;
export const Q_LIGHT = 115;
export const C_ENZYME_UPKEEP = 0.004;
export const C_VENOM_UPKEEP = 0.004;
export const STASIS_FREEZE_TICK = 8 * DAY;
export const CHEM_POTENTIAL: readonly [number, number, number, number] = [0, 2, 4, 7];
export const EXERGONIC_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [3, 2], [3, 1], [3, 0], [2, 1], [2, 0], [1, 0],
];

// Hard fixed capacities (identical in both AoS reference and SoA engine; exceeding throws explicitly!)
export const MAX_BODIES_DEFAULT = 1024;
export const MAX_SNOW_DEFAULT = 8192;
export const MAX_GUT_PER_BODY = 132; // >= gutCapOf(64, maxGut=16) = 2 + 128 = 130!
export const MAX_SITES = 32;
export const MAX_EMITTERS = 16384;

const round = Math.round;
const { cos, sin: msin, hypot, abs, max, min, PI, floor, exp, cbrt, tanh } = Math;
const margin = round(W * 0.065);
const originTick = 174;
const BED_COLS = X * Z;

type TKey = keyof TissueMix;
const T_PAIRS: ReadonlyArray<readonly [TKey, TKey]> = [
  ["photo", "jaw"], ["photo", "gut"], ["photo", "fin"], ["photo", "vac"],
  ["jaw", "gut"], ["jaw", "fin"], ["jaw", "vac"],
  ["gut", "fin"], ["gut", "vac"], ["fin", "vac"],
];
const T_PAIR_IDX: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [0, 2], [0, 3], [0, 4],
  [1, 2], [1, 3], [1, 4],
  [2, 3], [2, 4], [3, 4],
];

export function popcount8(x: number): number {
  let v = x & 255, c = 0;
  while (v) { v &= v - 1; c++; }
  return c;
}

export function bodyRadius(mass: number): number {
  return 44 * cbrt(mass > 1 ? mass : 1);
}

export function gutCapOfRaw(mass: number, gutSum: number): number {
  if (mass < MIN_MASS) return 0;
  return 2 + floor((mass * gutSum) / 8);
}

export function chemicalDose(preyToxinKey: number, predDetoxKey: number, activeToxin: number, activeDetox: number): number {
  if (activeToxin <= 0) return 0;
  const h = popcount8(preyToxinKey ^ predDetoxKey);
  const d = 8 * activeToxin - activeDetox * (8 - h);
  return d > 0 ? d : 0;
}

function wrapAngle(a: number): number {
  while (a > PI) a -= 2 * PI;
  while (a < -PI) a += 2 * PI;
  return a;
}

function receptorNoise(seed: number, tick: number, salt: number, sigma: number): number {
  const r = key(seed ^ 0x9e3779b9, tick, salt);
  const u1 = ((r & 255) / 255) - 0.5;
  const u2 = (((r >>> 8) & 255) / 255) - 0.5;
  const u3 = (((r >>> 16) & 255) / 255) - 0.5;
  return (u1 + u2 + u3) * 2.0 * sigma;
}

export interface AccelOptions {
  mode?: AccelMode;
  highPop?: boolean;
  stasisAt?: number; // tick to freeze live mutation (0 = never)
  shadowSalt?: number;
  maxBodies?: number;
  maxSnow?: number;
  plantOrderBug?: boolean; // Optional planted-bug flag for parity-test validity check!
  sunPermilleFn?: (tick: number) => number; // Optional per-mille solar schedule (used by R38/R40!)
}

export interface SnapshotState {
  t: number;
  serial: number;
  births: number;
  deaths: number;
  totalMatter: number;
  chem: Int32Array;
  bedSediment: Int32Array;
  sites: Array<{ id: number; col: number; x: number; y: number; z: number; height: number; capacity: number; mass: number; energy: number }>;
  snow: Array<{ id: number; source: number; born: number; settled: number; x: number; y: number; z: number; energy: number; refractory: number; tp: number }>;
  bodies: Array<{
    id: number; parentId: number; founderId: number; generation: number; born: number;
    x: number; y: number; z: number; vx: number; vy: number; vz: number;
    yaw: number; pitch: number; vyaw: number; vpitch: number;
    mass: number; energy: number; tp: number; cooldown: number; digestTick: number; cycleTick: number;
    meals: number; offspring: number;
    rxPath: number; rxRate: number; toxinKey: number; detoxKey: number; toxinLoad: number; detoxLoad: number;
    shRxPath: number; shRxRate: number; shToxinKey: number; shDetoxKey: number; shDivMass: number;
    gut: Array<{ energy: number; refractory: number; origin: number; tp: number }>;
  }>;
}

// ==================== 1. FROZEN AoS REFERENCE ENGINE ====================

interface AosGutItem { energy: number; refractory: number; origin: number; tp: number; }
interface AosSite { id: number; col: number; x: number; y: number; z: number; height: number; capacity: number; mass: number; energy: number; }
interface AosMote { id: number; source: number; born: number; settled: number; x: number; y: number; z: number; energy: number; refractory: number; tp: number; }
interface AosGenome extends MorphGenome {
  rxPath: number; rxRate: number; toxinKey: number; detoxKey: number; toxinLoad: number; detoxLoad: number;
  whiskerLen: number; eyeSize: number; w: number[];
  shRxPath: number; shRxRate: number; shToxinKey: number; shDetoxKey: number; shDivMass: number;
}
interface AosBody {
  id: number; parentId: number; founderId: number; generation: number; born: number;
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  yaw: number; pitch: number; vyaw: number; vpitch: number;
  mass: number; energy: number; tp: number; cooldown: number; digestTick: number; cycleTick: number;
  activeToxin: number; activeDetox: number; activeRxRate: number; lastPhotons: number;
  lastReject: number; lastDivide: number; meals: number; offspring: number;
  gut: AosGutItem[]; genome: AosGenome; geom: BodyGeometry;
}

function apportionAos(total: number, weights: number[], out: number[], tieOffset: number) {
  const n = weights.length;
  let wSum = 0; for (let i = 0; i < n; i++) wSum += weights[i];
  if (total <= 0 || wSum <= 0) { for (let i = 0; i < n; i++) out[i] = 0; return; }
  let used = 0;
  const rem = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const exact = (total * weights[i]) / wSum;
    const fl = floor(exact);
    out[i] = fl; rem[i] = exact - fl; used += fl;
  }
  let left = total - used;
  while (left > 0) {
    let best = 0, bestRem = -1;
    for (let k = 0; k < n; k++) {
      const i = (k + tieOffset) % n;
      if (rem[i] > bestRem) { bestRem = rem[i]; best = i; }
    }
    out[best]++; rem[best] = -1; left--;
  }
}

export function aosReference(seed: number, options: AccelOptions = {}) {
  const highPop = options.highPop ?? (options.mode === "soa_high_pop");
  const stasisAt = options.stasisAt ?? (options.mode === "soa_stasis" ? STASIS_FREEZE_TICK : 0);
  const shadowSalt = options.shadowSalt ?? 0x37a077;
  const maxBodies = options.maxBodies ?? MAX_BODIES_DEFAULT;
  const maxSnow = options.maxSnow ?? MAX_SNOW_DEFAULT;
  if (!Number.isInteger(maxBodies) || maxBodies < 1) throw new Error(`Invalid capacity: maxBodies=${maxBodies}`);
  if (!Number.isInteger(maxSnow) || maxSnow < 1) throw new Error(`Invalid capacity: maxSnow=${maxSnow}`);
  const popCap = highPop ? 900 : 560;
  const sunPermilleFn = options.sunPermilleFn;

  const field = water();
  const sites: AosSite[] = [];
  const bodies: AosBody[] = [];
  const snow: AosMote[] = [];

  let chem = new Int32Array(4 * N);
  let chemNext = new Int32Array(4 * N);
  const bedSediment = new Int32Array(BED_COLS);

  let t = 0, serial = 0, births = 0, deaths = 0, totalReactions = 0, totalEngulfs = 0, totalNips = 0, totalRejects = 0, maxGeneration = 0, totalIncidentPhotons = 0;

  const cellHead = new Int32Array(N);
  const moteNext = new Int32Array(maxSnow);
  const bodyHead = new Int32Array(N);
  const bodyNext = new Int32Array(maxBodies);

  const emHead = new Int32Array(N);
  const emNext = new Int32Array(MAX_EMITTERS);
  const emX = new Float32Array(MAX_EMITTERS), emY = new Float32Array(MAX_EMITTERS), emZ = new Float32Array(MAX_EMITTERS), emQ = new Float32Array(MAX_EMITTERS);
  let emCount = 0;

  function cellOf(x: number, y: number, z: number) {
    return clip(x >> 9, 0, X - 1) + X * (clip(z >> 9, 0, Z - 1) + Z * clip(y >> 9, 0, Y - 1));
  }
  function tip(s: AosSite) { s.y = round((s.height * (s.mass + 20)) / (s.capacity + 20)); }
  function maxEnergyOf(mass: number) { return 64 + mass * 12; }

  function emit(source: number, x: number, y: number, z: number, energy: number, refractory: number, tp: number) {
    if (snow.length >= maxSnow) throw new Error(`Capacity exceeded: snow >= ${maxSnow}`);
    snow.push({
      id: ++serial, source, born: t, settled: -1,
      x: clip(round(x), 0, W - 1), y: clip(round(y), 0, H - 1), z: clip(round(z), 0, L - 1),
      energy: max(0, round(energy)), refractory: clip(round(refractory), 0, 10), tp,
    });
  }

  function expelExcessGut(b: AosBody) {
    const cap = gutCapOfRaw(b.mass, b.genome.ax.gut + b.genome.lat.gut);
    while (b.gut.length > cap) {
      const drop = b.gut.pop()!;
      if (snow.length >= maxSnow) throw new Error(`Capacity exceeded: snow >= ${maxSnow}`);
      snow.push({ id: ++serial, source: 0, born: t, settled: -1, x: b.x, y: b.y, z: b.z, energy: max(1, round(drop.energy * 0.5)), refractory: drop.refractory, tp: drop.tp });
    }
  }

  // Init sediment & C0..C3
  const sedInit = highPop ? 16 : 8;
  for (let c = 0; c < BED_COLS; c++) bedSediment[c] = sedInit;
  for (let y = 0; y < Y; y++) {
    const perCell = (y === 0 ? 4 : y === 1 ? 2 : y === 2 ? 2 : 1) * (highPop ? 2 : 1);
    for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) {
      const ci = x + X * (z + Z * y);
      chem[ci] = perCell;
      if (y === 0) { chem[N + ci] = 1; chem[2 * N + ci] = 1; }
    }
  }

  const occupiedCols = new Set<number>();
  for (let row = 0; row < 3 && sites.length < 18; row++) {
    for (let j = 0; j < 10 && sites.length < 18; j++) {
      if (j === 3 || j === 4 || j === 7) continue;
      const id = ++serial, r = key(seed, 0, id);
      const f = 0.06 + (j + 0.5) * 0.088 + ((r & 31) - 15) / 900;
      const height = 0.16 + (2 - row) * 0.08 + ((r >>> 5) & 31) / 140;
      const x = round(f * W);
      const z = clip(round((0.15 + row * 0.34) * L) + ((r >>> 10) & 511) - 256, 128, L - 128);
      const col = clip(x >> 9, 0, X - 1) + X * clip(z >> 9, 0, Z - 1);
      if (occupiedCols.has(col)) continue;
      occupiedCols.add(col);
      const s: AosSite = { id, col, x, y: 0, z, height: round(H * min(0.62, height)), capacity: 90, mass: 58 + ((r >>> 20) % 14), energy: 40 };
      tip(s); sites.push(s);
    }
  }

  const founderCount = highPop ? 128 : 64;
  if (founderCount > maxBodies) throw new Error(`Capacity exceeded: founders > ${maxBodies}`);
  const basePolicy = makeFounderPolicy();
  for (let k = 0; k < founderCount; k++) {
    const id = ++serial, r = key(seed, 29, id * 43);
    const rk = key(seed, 3701, id * 71);
    const rSh = key(seed ^ shadowSalt, 3701, id * 71);
    const rxPath = rk % 6, rxRate = 1 + ((rk >>> 3) & 1), toxinKey = (rk >>> 5) & 255, detoxKey = (rk >>> 13) & 255;
    const divMass = 6 + ((r >>> 16) % 8) * 2;
    const gCopy: AosGenome = {
      budN: 2, angle: 4, aspect: 4, axialBias: 3,
      ax: { photo: 2, jaw: 2, gut: 1, fin: 2, vac: 1 },
      lat: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
      duty: 5, divMass, rxPath, rxRate, toxinKey, detoxKey, toxinLoad: 2, detoxLoad: 2,
      whiskerLen: 2, eyeSize: 1, w: [...basePolicy],
      shRxPath: shadowSalt === 0x37a077 ? rxPath : rSh % 6,
      shRxRate: shadowSalt === 0x37a077 ? rxRate : (rSh >>> 3) & 3,
      shToxinKey: shadowSalt === 0x37a077 ? toxinKey : (rSh >>> 5) & 255,
      shDetoxKey: shadowSalt === 0x37a077 ? detoxKey : (rSh >>> 13) & 255,
      shDivMass: shadowSalt === 0x37a077 ? divMass : 4 + ((rSh >>> 21) % 15) * 2,
    };
    const initMass = min(gCopy.divMass - 1, 3 + ((r >>> 20) % 5));
    bodies.push({
      id, parentId: 0, founderId: id, generation: 0, born: 0,
      x: clip(round(margin + ((r & 4095) * (W - 2 * margin)) / 4096), margin, W - margin),
      y: clip(round(FLOOR_Y + 60 + (((r >>> 12) & 1023) * (H - 360)) / 1024), FLOOR_Y, H - 160),
      z: clip(round(180 + (((r >>> 22) & 1023) * (L - 360)) / 1024), 140, L - 140),
      vx: 0, vy: 0, vz: 0, yaw: ((r & 1023) / 1024) * 2 * PI - PI, pitch: 0, vyaw: 0, vpitch: 0,
      mass: initMass, energy: 75, tp: 1.5, cooldown: 0, digestTick: (r >>> 14) % DIGESTION_PERIOD, cycleTick: (r >>> 10) & 7,
      activeToxin: 0, activeDetox: 0, activeRxRate: 0, lastPhotons: 0, lastReject: -1, lastDivide: -1, meals: 0, offspring: 0,
      gut: [], genome: gCopy, geom: buildBodyGeometry(gCopy, initMass),
    });
  }
  const initSnow = highPop ? 140 : 76;
  for (let j = 0; j < initSnow; j++) {
    const r = key(seed, 11, serial + 1);
    const isCarc = j < (highPop ? 48 : 24);
    emit(isCarc ? 1 : 0, ((r & 4095) * W) / 4096, (((r >>> 12) & 1023) * 600) / 1024, (((r >>> 22) & 1023) * L) / 1024, isCarc ? 14 : 10, isCarc ? 4 : 8, 1.5);
  }
  const TOTAL_MATTER = matter();

  function refreshWater() {
    field.drag.fill(0); field.shade.fill(0);
    for (let i = 0; i < sites.length; i++) { const s = sites[i], ci = cellOf(s.x, s.y, s.z); field.shade[ci] += s.mass; field.drag[ci] += s.mass >> 1; }
    for (let i = 0; i < bodies.length; i++) { const b = bodies[i], sh = round(b.geom.photoAreaTop * 0.4 + b.geom.armorShadeArea * 0.5); if (sh > 0) field.shade[cellOf(b.x, b.y, b.z)] += sh; }
    currents(field, originTick + t, "ocean");
  }
  refreshWater();

  function addEmitter(x: number, y: number, z: number, q: number) {
    if (q <= 0) return;
    if (emCount >= MAX_EMITTERS) throw new Error(`Capacity exceeded: emitters >= ${MAX_EMITTERS}`);
    const ci = clip(floor(x / 512), 0, X - 1) + X * (clip(floor(z / 512), 0, Z - 1) + Z * clip(floor(y / 512), 0, Y - 1));
    const ex = clip(x + field.u[ci] * 4, 0, W - 1), ey = clip(y + field.v[ci] * 2, 0, H - 1), ez = clip(z + field.w[ci] * 4, 0, L - 1);
    const eci = clip(floor(ex / 512), 0, X - 1) + X * (clip(floor(ez / 512), 0, Z - 1) + Z * clip(floor(ey / 512), 0, Y - 1));
    const idx = emCount++;
    emX[idx] = ex; emY[idx] = ey; emZ[idx] = ez; emQ[idx] = q;
    emNext[idx] = emHead[eci]; emHead[eci] = idx;
  }

  function sampleChem(px: number, py: number, pz: number): number {
    const cx = clip(floor(px / 512), 0, X - 1), cy = clip(floor(py / 512), 0, Y - 1), cz = clip(floor(pz / 512), 0, Z - 1);
    const x0 = max(0, cx - 1), x1 = min(X - 1, cx + 1), y0 = max(0, cy - 1), y1 = min(Y - 1, cy + 1), z0 = max(0, cz - 1), z1 = min(Z - 1, cz + 1);
    let sum = 0;
    for (let iy = y0; iy <= y1; iy++) {
      for (let iz = z0; iz <= z1; iz++) {
        for (let ix = x0; ix <= x1; ix++) {
          let idx = emHead[ix + X * (iz + Z * iy)];
          while (idx !== -1) {
            const dx = px - emX[idx], dy = py - emY[idx], dz = pz - emZ[idx];
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 < R_CHEM_SQ) { const u = 1 - d2 / R_CHEM_SQ; sum += emQ[idx] * u * u; }
            idx = emNext[idx];
          }
        }
      }
    }
    return sum;
  }

  function sampleIrradiance(px: number, py: number, pz: number, sunSurf: number, shafts: Array<{ x: number; z: number; sigma: number }>, meanRaw: number): number {
    if (sunSurf <= 0) return 0;
    const mult = evalShaftMultiplier(px, pz, shafts, meanRaw);
    const depthFrac = clip((H - py) / H, 0, 1);
    const ci = clip(floor(px / 512), 0, X - 1) + X * (clip(floor(pz / 512), 0, Z - 1) + Z * clip(floor(py / 512), 0, Y - 1));
    return sunSurf * mult * exp(-depthFrac * 1.15 - field.shade[ci] * 0.003);
  }

  function mutateMix(m: TissueMix, r: number) {
    const pair = T_PAIRS[(r >>> 2) % T_PAIRS.length];
    const fwd = ((r >>> 6) & 1) === 0;
    const d = fwd ? pair[0] : pair[1], rc = fwd ? pair[1] : pair[0];
    if (m[d] > 0 && m[rc] < 8) { m[d]--; m[rc]++; }
  }

  function mutateOne(g: AosGenome, r1: number, r2: number, r3: number, r4: number, rChem: number, rShad: number): AosGenome {
    const out: AosGenome = { ...g, ax: { ...g.ax }, lat: { ...g.lat }, w: [...g.w] };
    // Shadow ALWAYS mutates from dedicated stream even under stasis!
    if ((rShad & 7) === 0) out.shToxinKey ^= 1 << ((rShad >>> 3) & 7);
    if (((rShad >>> 6) & 7) === 0) out.shDetoxKey ^= 1 << ((rShad >>> 9) & 7);
    if (((rShad >>> 12) & 7) === 0) out.shDivMass = clip(out.shDivMass + (((rShad >>> 15) & 1) === 0 ? 2 : -2), 4, 32);
    if (((rShad >>> 20) & 7) === 0) out.shRxPath = (out.shRxPath + (((rShad >>> 23) & 1) === 0 ? 1 : 5)) % 6;
    if (((rShad >>> 24) & 7) === 0) out.shRxRate = clip(out.shRxRate + (((rShad >>> 27) & 1) === 0 ? 1 : -1), 0, 3);

    if (stasisAt > 0 && t >= stasisAt) return out;
    if ((r1 & 1) === 0) mutateMix(out.ax, r1);
    if ((r2 & 1) === 0) mutateMix(out.lat, r2);
    if ((r3 & 1) === 0) {
      const which = (r3 >>> 2) & 3, stepDir = ((r3 >>> 4) & 1) === 0 ? 1 : -1;
      if (which === 0) { const c = out.budN + stepDir; if (c >= 0 && c <= 4) out.budN = c; }
      else if (which === 1) { const c = out.angle + stepDir; if (c >= 1 && c <= 7) out.angle = c; }
      else if (which === 2) { const c = out.aspect + stepDir; if (c >= 1 && c <= 8) out.aspect = c; }
      else { const c = out.axialBias + stepDir; if (c >= 0 && c <= 7) out.axialBias = c; }
    }
    if (((r3 >>> 8) & 7) === 0) { const c = out.duty + (((r3 >>> 11) & 1) === 0 ? 1 : -1); if (c >= 1 && c <= 8) out.duty = c; }
    if (((r3 >>> 12) & 7) === 0) { const c = out.divMass + (((r3 >>> 15) & 1) === 0 ? 2 : -2); if (c >= 4 && c <= 32) out.divMass = c; }
    if ((r4 & 3) === 0) { const c = out.whiskerLen + (((r4 >>> 2) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 5) out.whiskerLen = c; }
    if (((r4 >>> 3) & 3) === 0) { const c = out.eyeSize + (((r4 >>> 5) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 5) out.eyeSize = c; }
    const i1 = (r4 >>> 13) % POLICY_LEN;
    out.w[i1] = clip(out.w[i1] + ((((r4 >>> 19) & 1) === 0 ? 1 : -1) * 2), -15, 15);
    if ((rChem & 7) === 0) out.toxinKey ^= 1 << ((rChem >>> 3) & 7);
    if (((rChem >>> 6) & 7) === 0) out.detoxKey ^= 1 << ((rChem >>> 9) & 7);
    if (((rChem >>> 12) & 7) === 0) out.toxinLoad = clip(out.toxinLoad + (((rChem >>> 15) & 1) === 0 ? 1 : -1), 0, 7);
    if (((rChem >>> 16) & 7) === 0) out.detoxLoad = clip(out.detoxLoad + (((rChem >>> 19) & 1) === 0 ? 1 : -1), 0, 7);
    if (((rChem >>> 20) & 7) === 0) out.rxPath = (out.rxPath + (((rChem >>> 23) & 1) === 0 ? 1 : 5)) % 6;
    if (((rChem >>> 24) & 7) === 0) out.rxRate = clip(out.rxRate + (((rChem >>> 27) & 1) === 0 ? 1 : -1), 0, 3);
    return out;
  }

  function step() {
    t++;
    if ((t & 7) === 0) refreshWater();
    const sSky = sky(t + originTick, "ocean");
    const pm = sunPermilleFn ? sunPermilleFn(t) : 1000;
    const sunBase = max(0, floor((round(sSky.sun * 0.48) * pm) / 1000));
    const { shafts, meanRaw } = computeShaftNormalization(t);

    // 1. Pre-contact upkeep
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const costT = C_VENOM_UPKEEP * b.genome.toxinLoad;
      if (costT <= 0) b.activeToxin = 0; else if (b.energy >= costT) { b.energy -= costT; b.activeToxin = b.genome.toxinLoad; } else b.activeToxin = 0;
      const costD = C_VENOM_UPKEEP * b.genome.detoxLoad;
      if (costD <= 0) b.activeDetox = 0; else if (b.energy >= costD) { b.energy -= costD; b.activeDetox = b.genome.detoxLoad; } else b.activeDetox = 0;
      const costR = C_ENZYME_UPKEEP * b.genome.rxRate;
      if (costR <= 0) b.activeRxRate = 0; else if (b.energy >= costR) { b.energy -= costR; b.activeRxRate = b.genome.rxRate; } else b.activeRxRate = 0;
    }

    // 2. Sediment -> C0 & catalysis & C0..C3 transport
    for (let c = 0; c < BED_COLS; c++) {
      if (bedSediment[c] <= 0) continue;
      if ((key(seed, t, 4099 + c) & 31) < 4) { bedSediment[c]--; chem[c]++; }
    }
    const nB0 = bodies.length;
    if (nB0 > 0) {
      const off = key(seed, t, 37221) % nB0;
      for (let idx = 0; idx < nB0; idx++) {
        const b = bodies[(idx + off) % nB0];
        if (b.activeRxRate <= 0) continue;
        const pair = EXERGONIC_PAIRS[b.genome.rxPath];
        const ci = cellOf(b.x, b.y, b.z);
        const sIdx = pair[0] * N + ci, dIdx = pair[1] * N + ci;
        const q = min(b.activeRxRate, chem[sIdx]);
        if (q <= 0) continue;
        chem[sIdx] -= q; chem[dIdx] += q;
        const dG = (CHEM_POTENTIAL[pair[0]] - CHEM_POTENTIAL[pair[1]]) * q;
        b.energy = min(maxEnergyOf(b.mass), b.energy + dG);
        totalReactions += q;
      }
    }
    chemNext.fill(0);
    const Q = 256, dstIdx = [0, 0, 0, 0, 0, 0, 0], wts = [0, 0, 0, 0, 0, 0, 0], alloc = [0, 0, 0, 0, 0, 0, 0];
    for (let sp = 0; sp < 4; sp++) {
      const baseOff = sp * N;
      for (let y = 0; y < Y; y++) {
        for (let z = 0; z < Z; z++) {
          for (let x = 0; x < X; x++) {
            const i = x + X * (z + Z * y), amt = chem[baseOff + i];
            if (amt <= 0) continue;
            let m = 0, outSum = 0;
            const addNbr = (nx: number, ny: number, nz: number, adv: number, diff: number) => {
              if (nx < 0 || nx >= X || ny < 0 || ny >= Y || nz < 0 || nz >= Z) return;
              const w = diff + max(0, adv); if (w <= 0) return;
              dstIdx[m] = baseOff + nx + X * (nz + Z * ny); wts[m] = w; outSum += w; m++;
            };
            const u = field.u[i], v = field.v[i], wv = field.w[i];
            addNbr(x + 1, y, z, u >> 2, 7); addNbr(x - 1, y, z, -u >> 2, 7);
            addNbr(x, y, z + 1, wv >> 2, 7); addNbr(x, y, z - 1, -wv >> 2, 7);
            addNbr(x, y + 1, z, (v >> 2) + 8, 7); addNbr(x, y - 1, z, -v >> 2, 5);
            dstIdx[m] = baseOff + i; wts[m] = max(32, Q - outSum); m++;
            const sliceW = wts.slice(0, m);
            if (amt <= 6) {
              let wSum = 0; for (let k = 0; k < m; k++) wSum += sliceW[k];
              for (let uIdx = 0; uIdx < amt; uIdx++) {
                const roll = key(seed, t, (sp << 24) ^ (i * 31 + uIdx)) % wSum;
                let acc = 0, pick = m - 1;
                for (let k = 0; k < m; k++) { acc += sliceW[k]; if (roll < acc) { pick = k; break; } }
                chemNext[dstIdx[pick]]++;
              }
            } else {
              const sliceOut = alloc.slice(0, m);
              apportionAos(amt, sliceW, sliceOut, (t + i + sp) % m);
              for (let k = 0; k < m; k++) chemNext[dstIdx[k]] += sliceOut[k];
            }
          }
        }
      }
    }
    const tmpC = chem; chem = chemNext; chemNext = tmpC;

    // 3. Photons & C0 autotrophy
    const cellBodies: AosBody[][] = Array.from({ length: N }, () => []);
    for (let i = 0; i < bodies.length; i++) { bodies[i].lastPhotons = 0; cellBodies[cellOf(bodies[i].x, bodies[i].y, bodies[i].z)].push(bodies[i]); }
    const cellSites: AosSite[][] = Array.from({ length: N }, () => []);
    for (let i = 0; i < sites.length; i++) cellSites[cellOf(sites[i].x, sites[i].y, sites[i].z)].push(sites[i]);

    const colWeights = new Array<number>(BED_COLS);
    for (let z = 0; z < Z; z++) {
      const cz = (z + 0.5) * 512;
      for (let x = 0; x < X; x++) colWeights[x + X * z] = max(1, round(evalShaftMultiplier((x + 0.5) * 512, cz, shafts, meanRaw) * 1000));
    }
    const colPhotons = new Array<number>(BED_COLS).fill(0);
    const totalColPhotons = sunBase * BED_COLS;
    apportionAos(totalColPhotons, colWeights, colPhotons, t % BED_COLS);
    totalIncidentPhotons += totalColPhotons;

    for (let z = 0; z < Z; z++) {
      for (let x = 0; x < X; x++) {
        let I = colPhotons[x + X * z];
        for (let y = Y - 1; y >= 0; y--) {
          const ci = x + X * (z + Z * y);
          if (I <= 0) continue;
          const bs = cellBodies[ci], ss = cellSites[ci];
          const weights: number[] = [8];
          const siteOffset = 1 + bs.length * 2;
          for (let k = 0; k < bs.length; k++) weights.push(max(0, round(bs[k].geom.photoAreaTop * 2.2)));
          for (let k = 0; k < bs.length; k++) weights.push(max(0, round(bs[k].geom.armorShadeArea * 1.4)));
          for (let k = 0; k < ss.length; k++) weights.push(max(1, round(ss[k].mass * 0.48)));
          let A = 0; for (let k = 0; k < weights.length; k++) A += weights[k];
          const absorbed = floor((I * A) / (Q_LIGHT + A));
          I -= absorbed;
          if (absorbed <= 0) continue;
          const shares = new Array<number>(weights.length).fill(0);
          apportionAos(absorbed, weights, shares, (t + ci) % weights.length);
          for (let k = 0; k < bs.length; k++) {
            const ph = shares[1 + k]; if (ph <= 0) continue;
            const b = bs[k]; b.lastPhotons = ph;
            const gain = ph * 0.90;
            b.energy = min(maxEnergyOf(b.mass), b.energy + gain);
            const alpha = clip(gain / (gain + 35), 0.004, 0.10);
            b.tp = b.tp * (1 - alpha) + 1.0 * alpha;
          }
          for (let k = 0; k < ss.length; k++) {
            const ph = shares[siteOffset + k];
            if (ph > 0) {
              const st = ss[k]; st.energy = min(130, st.energy + ph * 0.72);
              if (st.mass > BASAL_REFUGE + 18 && st.energy >= 52 && (key(seed, t, st.id * 89) & 63) === 0) {
                st.mass--; st.energy -= 20; tip(st);
                emit(2, st.x, min(H - 120, st.y + 40), st.z, 16, 2, 1.0);
              }
            }
          }
        }
      }
    }

    for (let ci = 0; ci < N; ci++) {
      let avail = chem[ci]; if (avail <= 0) continue;
      const reqs: Array<{ kind: number; b?: AosBody; s?: AosSite }> = [];
      const bs = cellBodies[ci], ss = cellSites[ci];
      for (let k = 0; k < bs.length; k++) {
        const b = bs[k];
        if (b.mass < MAX_MASS && b.energy >= TISSUE_BUILD_COST + 10 && b.geom.photoAreaTop >= 1.5) reqs.push({ kind: 0, b });
      }
      for (let k = 0; k < ss.length; k++) {
        const s = ss[k];
        if (s.mass < s.capacity && s.energy >= 12) reqs.push({ kind: 1, s });
      }
      if (reqs.length === 0) continue;
      const off = (t + ci) % reqs.length;
      for (let k = 0; k < reqs.length && avail > 0; k++) {
        const r = reqs[(k + off) % reqs.length];
        if (r.kind === 0) {
          const b = r.b!; b.mass++; b.energy -= TISSUE_BUILD_COST; b.geom = buildBodyGeometry(b.genome, b.mass);
          b.tp = b.tp * 0.88 + 1.0 * 0.12; avail--;
        } else { const s = r.s!; s.mass++; s.energy -= 10; tip(s); avail--; }
      }
      chem[ci] = avail;
    }

    // 4. Snow advection & settling
    let keptM = 0;
    for (let i = 0; i < snow.length; i++) {
      const p = snow[i], ci = cellOf(p.x, p.y, p.z), driftOn = p.y > 0 ? 1 : 0;
      p.x = clip(p.x + (driftOn ? field.u[ci] >> 1 : 0), 0, W - 1);
      p.z = clip(p.z + (driftOn ? field.w[ci] >> 1 : 0), 0, L - 1);
      const sink = p.source === 1 ? 8 : p.source === 2 ? 4 : 9;
      p.y = clip(p.y + (driftOn ? round(field.v[ci] / 5) : 0) - sink, 0, H - 1);
      if (p.y === 0) {
        if (p.settled < 0) p.settled = t;
        else if (t - p.settled >= 96) { bedSediment[clip(p.x >> 9, 0, X - 1) + X * clip(p.z >> 9, 0, Z - 1)]++; continue; }
      } else p.settled = -1;
      snow[keptM++] = p;
    }
    snow.length = keptM;

    // 5. Spatial hashes & emitters
    cellHead.fill(-1);
    for (let i = 0; i < snow.length; i++) { const ci = cellOf(snow[i].x, snow[i].y, snow[i].z); moteNext[i] = cellHead[ci]; cellHead[ci] = i; }
    bodyHead.fill(-1);
    for (let i = 0; i < bodies.length; i++) { const ci = cellOf(bodies[i].x, bodies[i].y, bodies[i].z); bodyNext[i] = bodyHead[ci]; bodyHead[ci] = i; }
    emHead.fill(-1); emCount = 0;
    for (let i = 0; i < snow.length; i++) { const p = snow[i]; addEmitter(p.x, p.y, p.z, p.source === 1 || p.source === 2 ? 1.0 : p.energy > 0 ? 0.45 : 0.22); }
    for (let i = 0; i < sites.length; i++) addEmitter(sites[i].x, sites[i].y, sites[i].z, 0.75 * (sites[i].mass / sites[i].capacity));
    for (let i = 0; i < bodies.length; i++) addEmitter(bodies[i].x, bodies[i].y, bodies[i].z, 0.14 * (bodies[i].mass / 10));

    // 6. Sensing, steering, feeding, physics
    const nBodies = bodies.length;
    const nextState = new Array<{ x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; pitch: number; vyaw: number; vpitch: number; locoBurn: number }>(nBodies);
    for (let i = 0; i < nBodies; i++) {
      const b = bodies[i];
      if (b.cooldown > 0) b.cooldown--;
      if (b.mass < MIN_MASS) continue;

      const geom = b.geom;
      const cosY = cos(b.yaw), sinY = msin(b.yaw), cosP = cos(b.pitch), sinP = msin(b.pitch);
      const fx = cosP * cosY, fy = sinP, fz = cosP * sinY, lx = -sinY, lz = cosY;
      const wl = 48 + b.genome.whiskerLen * 34, es = 42 + b.genome.eyeSize * 30;
      const cSigma = NOISE_SIGMA / (1 + b.genome.whiskerLen * 0.12);
      const lSigma = NOISE_SIGMA / (1 + b.genome.eyeSize * 0.20);
      const satC = (v: number) => v / (v + K_CHEM);
      const cN = satC(sampleChem(b.x + fx * wl, b.y + fy * wl, b.z + fz * wl)) + receptorNoise(seed, t, b.id * 11 + 1, cSigma);
      const cL = satC(sampleChem(b.x + fx * (wl * 0.5) + lx * wl, b.y + fy * (wl * 0.5), b.z + fz * (wl * 0.5) + lz * wl)) + receptorNoise(seed, t, b.id * 11 + 2, cSigma);
      const cR = satC(sampleChem(b.x + fx * (wl * 0.5) - lx * wl, b.y + fy * (wl * 0.5), b.z + fz * (wl * 0.5) - lz * wl)) + receptorNoise(seed, t, b.id * 11 + 3, cSigma);
      const cU = satC(sampleChem(b.x + fx * (wl * 0.5), clip(b.y + wl, 0, H - 1), b.z + fz * (wl * 0.5))) + receptorNoise(seed, t, b.id * 11 + 4, cSigma);
      const cD = satC(sampleChem(b.x + fx * (wl * 0.5), clip(b.y - wl, 0, H - 1), b.z + fz * (wl * 0.5))) + receptorNoise(seed, t, b.id * 11 + 5, cSigma);

      const satL = (v: number) => v / (v + K_LIGHT);
      const lN = satL(sampleIrradiance(b.x + fx * es, b.y + fy * es, b.z + fz * es, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 11 + 6, lSigma);
      const lL = satL(sampleIrradiance(b.x + lx * es, b.y, b.z + lz * es, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 11 + 7, lSigma);
      const lR = satL(sampleIrradiance(b.x - lx * es, b.y, b.z - lz * es, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 11 + 8, lSigma);
      const lU = satL(sampleIrradiance(b.x, clip(b.y + es, 0, H - 1), b.z, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 11 + 9, lSigma);
      const lD = satL(sampleIrradiance(b.x, clip(b.y - es, 0, H - 1), b.z, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 11 + 10, lSigma);

      const sens: SensorReading = { chemoLR: cL - cR, chemoUD: cU - cD, chemoSum: clip(cN, 0, 1), lightLR: lL - lR, lightUD: lU - lD, lightSum: clip(lN, 0, 1) };
      const eNorm = clip(b.energy / maxEnergyOf(b.mass), 0, 1);
      const gCap = max(1, gutCapOfRaw(b.mass, b.genome.ax.gut + b.genome.lat.gut));
      const gNorm = clip(b.gut.length / gCap, 0, 1);
      const { yawCmd, pitchCmd, throttle } = evalPlumePolicy(b.genome.w, sens, eNorm, gNorm);

      const organDrag = 1 + b.genome.whiskerLen * 0.025 + b.genome.eyeSize * 0.015;
      const organMaint = b.genome.whiskerLen * 0.004 + b.genome.eyeSize * 0.004;
      const torqueMax = 0.14 + geom.turnLever * 0.03;
      const yawTorque = yawCmd * torqueMax, pitchTorque = pitchCmd * torqueMax * 0.85;
      const Irot = max(0.5, (geom.rotInertia / 12) * organDrag);
      const newVyaw = (b.vyaw + yawTorque / Irot) * 0.65;
      const newVpitch = (b.vpitch + pitchTorque / Irot) * 0.65;
      const newYaw = wrapAngle(b.yaw + newVyaw);
      const newPitch = clip(b.pitch + newVpitch, -1.0, 1.0);
      const ax = cos(newPitch) * cos(newYaw), ay = msin(newPitch), az = cos(newPitch) * msin(newYaw);

      // Mouth contact feed
      const cap = gutCapOfRaw(b.mass, b.genome.ax.gut + b.genome.lat.gut);
      if (b.cooldown === 0 && b.gut.length < cap) {
        const mDist = bodyRadius(b.mass) * 0.75 + geom.reach * 0.45;
        const mx = clip(round(b.x + ax * mDist), 0, W - 1);
        const my = clip(round(b.y + ay * mDist), 0, H - 1);
        const mz = clip(round(b.z + az * mDist), 0, L - 1);
        const reach = bodyRadius(b.mass) + 46 + geom.reach * 0.9;
        const reach2 = reach * reach;
        const jTot = b.genome.ax.jaw + b.genome.lat.jaw;
        const jawForce = jTot * jTot * geom.jawCrushFactor * (0.6 + 0.4 * cbrt(b.mass));
        const mouthCell = cellOf(mx, my, mz);
        let fed = false;

        if (jawForce >= 7) {
          const gPred = bodyRadius(b.mass) * (1.25 + 0.25 * jTot);
          let bi = bodyHead[mouthCell];
          while (bi !== -1) {
            const prey = bodies[bi];
            const dx = mx - prey.x, dy = my - prey.y, dz = mz - prey.z;
            if (prey.id !== b.id && prey.mass >= MIN_MASS && dx * dx + dy * dy + dz * dz <= reach2) {
              const wPrey = 2 * bodyRadius(prey.mass);
              const pTough = prey.geom.toughness * (1 + prey.mass * 0.04);
              const pBase = clip((jawForce - pTough * 0.32) / (jawForce + pTough * 0.50), 0.16, 0.92);
              const room = cap - b.gut.length;
              const canEngulf = wPrey <= gPred && room >= prey.mass;
              const roll = (key(seed, t, b.id * 97 + prey.id) & 1023) / 1024;
              const swallow = canEngulf ? 1.0 : clip(gPred / max(1, wPrey), 0.12, 1.0);
              b.cooldown = HANDLING_COOLDOWN + (canEngulf ? prey.mass >> 1 : 1);
              if (roll < pBase * swallow) {
                const dose = chemicalDose(prey.genome.toxinKey, b.genome.detoxKey, prey.activeToxin, b.activeDetox);
                if (dose > 0 && (key(seed, t, b.id * 193 + prey.id * 7) & 63) < dose) {
                  const loss = min(max(0, b.energy), dose >> 2);
                  b.energy -= loss; b.cooldown += 4; b.lastReject = t; totalRejects++;
                  fed = true; break;
                }
                const itemE = floor((17 * (64 - dose)) / 64);
                const itemRef = min(10, 3 + (dose >> 3));
                if (canEngulf) {
                  const pmOrig = prey.mass;
                  for (let u = 0; u < pmOrig; u++) b.gut.push({ energy: itemE, refractory: itemRef, origin: 1, tp: prey.tp });
                  while (prey.gut.length > 0) {
                    const gi = prey.gut.pop()!;
                    if (b.gut.length < cap) b.gut.push(gi);
                    else {
                      if (snow.length >= maxSnow) throw new Error(`Capacity exceeded: snow >= ${maxSnow}`);
                      snow.push({ id: ++serial, source: 0, born: t, settled: -1, x: prey.x, y: prey.y, z: prey.z, energy: max(1, round(gi.energy * 0.5)), refractory: gi.refractory, tp: gi.tp });
                    }
                  }
                  prey.mass = 0; prey.energy = 0; prey.gut.length = 0;
                  totalEngulfs++; b.meals++; fed = true; break;
                } else {
                  prey.mass--;
                  if (prey.mass >= MIN_MASS) { prey.geom = buildBodyGeometry(prey.genome, prey.mass); expelExcessGut(prey); }
                  else {
                    while (prey.gut.length > 0) {
                      const gi = prey.gut.pop()!;
                      if (snow.length >= maxSnow) throw new Error(`Capacity exceeded: snow >= ${maxSnow}`);
                      snow.push({ id: ++serial, source: 1, born: t, settled: -1, x: prey.x, y: prey.y, z: prey.z, energy: gi.energy, refractory: gi.refractory, tp: gi.tp });
                    }
                    prey.mass = 0; prey.energy = 0;
                  }
                  b.gut.push({ energy: itemE, refractory: itemRef, origin: 1, tp: prey.tp });
                  totalNips++; b.meals++; fed = true; break;
                }
              }
              fed = true; break;
            }
            bi = bodyNext[bi];
          }
        }
        if (!fed && jawForce >= 6) {
          for (let si = 0; si < sites.length; si++) {
            const s = sites[si];
            const dx = mx - s.x, dy = my - s.y, dz = mz - s.z;
            if (s.mass > BASAL_REFUGE && dx * dx + dy * dy + dz * dz <= reach2) {
              const pShear = clip(jawForce / (jawForce + 18), 0.12, 0.85);
              b.cooldown = HANDLING_COOLDOWN;
              if ((key(seed, t, b.id * 71 + s.id) & 1023) < pShear * 1024) {
                s.mass--; tip(s);
                b.gut.push({ energy: 15, refractory: 5, origin: 0, tp: 1.0 });
                b.meals++;
              }
              fed = true; break;
            }
          }
        }
        if (!fed) {
          let mi = cellHead[mouthCell];
          while (mi !== -1) {
            const m = snow[mi];
            const dx = mx - m.x, dy = my - m.y, dz = mz - m.z;
            if (m.energy >= 0 && dx * dx + dy * dy + dz * dz <= reach2) {
              const pCatch = clip(0.28 + (b.genome.ax.gut + b.genome.lat.gut) * 0.06 + jTot * 0.03, 0.25, 0.9);
              b.cooldown = HANDLING_COOLDOWN - 2;
              if ((key(seed, t, b.id * 53 + m.id) & 1023) < pCatch * 1024) {
                b.gut.push({ energy: m.energy, refractory: m.refractory, origin: 2, tp: m.tp });
                b.meals++; m.energy = -1;
              }
              break;
            }
            mi = moteNext[mi];
          }
        }
      }

      const ci = cellOf(b.x, b.y, b.z);
      const uCell = field.u[ci] / 5, vCell = field.v[ci] / 5, wCell = field.w[ci] / 5;
      const mEff = max(1, b.mass + b.gut.length * 0.5);
      const stroking = b.cycleTick < b.genome.duty;
      const Tcycle = (26 + geom.thrustLever * 20) * cbrt(max(1, b.mass) / 8) * throttle;
      const rawT = stroking ? Tcycle / b.genome.duty : 0;
      const waterDensity = 222 - round((b.y / H) * 78) - round((field.heat[ci] - 180) * 0.14);
      const fBuoy = clip((waterDensity - (geom.netDensity + 3 * b.gut.length)) * 0.72, -58, 58);
      const onBed = b.y <= FLOOR_Y + 6;
      const chi = onBed && fBuoy < 0 ? clip(-fBuoy / 36, 0, 1) : 0;
      const tWater = (1 - chi) * rawT;

      const vxPre = b.vx + (tWater * ax) / mEff, vyPre = b.vy + (tWater * ay + fBuoy) / mEff, vzPre = b.vz + (tWater * az) / mEff;
      const activeDragMult = (stroking ? 2.0 : 1.0) * organDrag;
      const ca = 0.0024 * activeDragMult * geom.frontalDrag;
      const cl = 0.0032 * activeDragMult * geom.lateralDrag;
      const [wx1, wy1, wz1] = applyImplicitQuadDrag(vxPre - uCell, vyPre - vCell, vzPre - wCell, ax, ay, az, ca, cl, mEff);
      let nvx = uCell + wx1, nvy = vCell + wy1, nvz = wCell + wz1;

      if (b.y + nvy <= FLOOR_Y) {
        let normalLoad = 0;
        if (nvy < 0) { normalLoad = mEff * (FLOOR_Y - (b.y + nvy)); nvy = FLOOR_Y - b.y; }
        if (normalLoad > 0 && chi > 0) {
          const hNorm = hypot(ax, az);
          if (hNorm > 0.05) {
            const mu = 1.3 + min(0.8, geom.bedContactArea * 0.15);
            const fTrac = min(chi * rawT, mu * normalLoad);
            nvx += (fTrac * (ax / hNorm)) / mEff; nvz += (fTrac * (az / hNorm)) / mEff;
          }
        }
      }
      const speed = hypot(nvx, nvy, nvz);
      if (speed > 62) { const sc = 62 / speed; nvx *= sc; nvy *= sc; nvz *= sc; }

      let nx = b.x + nvx, ny = b.y + nvy, nz = b.z + nvz, finalYaw = newYaw;
      if (nx < margin) { nx = margin; if (nvx < 0) { nvx = -nvx * 0.6; finalYaw = wrapAngle(PI - finalYaw); } }
      else if (nx > W - margin) { nx = W - margin; if (nvx > 0) { nvx = -nvx * 0.6; finalYaw = wrapAngle(PI - finalYaw); } }
      if (ny < FLOOR_Y) { ny = FLOOR_Y; nvy = max(0, nvy); }
      else if (ny > H - 150) { ny = H - 150; nvy = -abs(nvy) * 0.25; }
      if (nz < 140) { nz = 140; if (nvz < 0) { nvz = -nvz * 0.6; finalYaw = wrapAngle(-finalYaw); } }
      else if (nz > L - 140) { nz = L - 140; if (nvz > 0) { nvz = -nvz * 0.6; finalYaw = wrapAngle(-finalYaw); } }

      const relDot = (nvx - uCell) * ax + (nvy - vCell) * ay + (nvz - wCell) * az;
      const waterWork = max(0, tWater * relDot) / 14000;
      const slipLoss = (tWater * tWater) / (26000 * (geom.thrustLever * 0.35 + 1.5));
      const turnWork = (abs(yawTorque) + abs(pitchTorque)) * Irot * 0.015;
      nextState[i] = { x: round(nx), y: round(ny), z: round(nz), vx: nvx, vy: nvy, vz: nvz, yaw: finalYaw, pitch: newPitch, vyaw: newVyaw, vpitch: newVpitch, locoBurn: waterWork + slipLoss + turnWork + organMaint };
    }

    let keptM2 = 0;
    for (let i = 0; i < snow.length; i++) if (snow[i].energy >= 0) snow[keptM2++] = snow[i];
    snow.length = keptM2;

    const alive: AosBody[] = [];
    const newborns: AosBody[] = [];
    for (let i = 0; i < nBodies; i++) {
      const b = bodies[i], st = nextState[i];
      if (!st || b.mass < MIN_MASS) continue;
      b.x = st.x; b.y = st.y; b.z = st.z; b.vx = st.vx; b.vy = st.vy; b.vz = st.vz;
      b.yaw = st.yaw; b.pitch = st.pitch; b.vyaw = st.vyaw; b.vpitch = st.vpitch;
      b.cycleTick = (b.cycleTick + 1) & 7;

      // Digest
      if (b.gut.length > 0) {
        b.digestTick++;
        if (b.digestTick >= DIGESTION_PERIOD) {
          b.digestTick = 0;
          const item = b.gut.shift()!;
          const eff = clip(0.32 + (b.genome.ax.gut + b.genome.lat.gut) * 0.06 - item.refractory * 0.032, 0.14, 0.90);
          const gain = item.energy * eff;
          b.energy = min(maxEnergyOf(b.mass), b.energy + gain);
          const alpha = clip(gain / (gain + 26), 0.04, 0.30);
          b.tp = b.tp * (1 - alpha) + (item.tp + 1.0) * alpha;
          if (b.mass < MAX_MASS && gain >= 4 && b.energy >= TISSUE_BUILD_COST + 10) {
            b.mass++; b.energy -= TISSUE_BUILD_COST; b.geom = buildBodyGeometry(b.genome, b.mass);
          } else chem[3 * N + cellOf(b.x, b.y, b.z)]++;
        }
      }

      const ci = cellOf(b.x, b.y, b.z);
      const age = t - b.born;
      const wear = age > 1400 ? (age - 1400) / 2100 : 0;
      const baseMaint = (b.mass * (5.2 + field.heat[ci] / 95)) / 720;
      const segMaint = b.geom.segCount * 0.012;
      const burn = max(0.055, baseMaint + segMaint + st.locoBurn + wear);
      b.energy -= burn;

      let massChanged = false;
      while (b.energy <= 0 && b.mass >= MIN_MASS) {
        b.mass--; b.energy += CATABOLISM_RETURN; chem[3 * N + ci]++; massChanged = true;
        if (b.mass >= MIN_MASS) expelExcessGut(b);
      }
      if (b.mass < MIN_MASS) {
        deaths++;
        for (let u = 0; u < b.gut.length; u++) {
          const item = b.gut[u], r = key(seed, t, b.id * 173 + u);
          emit(1, b.x + (r & 63) - 32, b.y + ((r >>> 6) & 63) - 32, b.z + ((r >>> 12) & 63) - 32, item.energy, item.refractory, item.tp);
        }
        b.mass = 0; b.energy = 0; b.gut.length = 0; continue;
      }
      if (massChanged) b.geom = buildBodyGeometry(b.genome, b.mass);

      if (b.mass >= b.genome.divMass && b.energy >= 18 + b.genome.divMass * 1.5 && alive.length + newborns.length < popCap) {
        const dMass = floor(b.mass / 2), pMass = b.mass - dMass;
        if (dMass >= MIN_MASS && pMass >= MIN_MASS) {
          if (alive.length + newborns.length + 1 >= maxBodies) throw new Error(`Capacity exceeded: bodies >= ${maxBodies}`);
          const eAvail = b.energy - DIV_ENERGY_COST;
          const dE = floor(eAvail / 2);
          b.mass = pMass; b.energy = min(maxEnergyOf(pMass), eAvail - dE);
          b.lastDivide = t; b.offspring++; b.geom = buildBodyGeometry(b.genome, b.mass);

          const r1 = key(seed, t, b.id * 257 + births);
          const r2 = key(seed, t, b.id * 521 + births);
          const r3 = key(seed, t, b.id * 773 + births);
          const r4 = key(seed, t, b.id * 1031 + births);
          const rChem = key(seed, t, b.id * 2063 + births);
          const rShad = key(seed ^ shadowSalt, t, b.id * 4099 + births);
          const childGenome = mutateOne(b.genome, r1, r2, r3, r4, rChem, rShad);
          const childGut: AosGutItem[] = [];
          const pCap = gutCapOfRaw(b.mass, b.genome.ax.gut + b.genome.lat.gut);
          const cCap = gutCapOfRaw(dMass, childGenome.ax.gut + childGenome.lat.gut);
          while (b.gut.length > pCap) {
            const gItem = b.gut.pop()!;
            if (childGut.length < cCap) childGut.push(gItem);
            else {
              if (snow.length >= maxSnow) throw new Error(`Capacity exceeded: snow >= ${maxSnow}`);
              snow.push({ id: ++serial, source: 0, born: t, settled: -1, x: b.x, y: b.y, z: b.z, energy: max(1, round(gItem.energy * 0.5)), refractory: gItem.refractory, tp: gItem.tp });
            }
          }
          births++;
          const nextGen = b.generation + 1;
          if (nextGen > maxGeneration) maxGeneration = nextGen;
          const childId = ++serial;
          const ang = ((r1 & 63) / 64) * 2 * PI;
          newborns.push({
            id: childId, parentId: b.id, founderId: b.founderId, generation: nextGen, born: t,
            x: clip(round(b.x + cos(ang) * 52), margin, W - margin),
            y: clip(round(b.y + ((r2 & 31) - 15)), FLOOR_Y, H - 160),
            z: clip(round(b.z + msin(ang) * 42), 140, L - 140),
            vx: b.vx, vy: b.vy, vz: b.vz, yaw: wrapAngle(b.yaw + 0.5), pitch: b.pitch, vyaw: 0, vpitch: 0,
            mass: dMass, energy: min(maxEnergyOf(dMass), dE), tp: b.tp, cooldown: HANDLING_COOLDOWN,
            digestTick: r2 % DIGESTION_PERIOD, cycleTick: r2 & 7,
            activeToxin: 0, activeDetox: 0, activeRxRate: 0, lastPhotons: 0, lastReject: -1, lastDivide: t, meals: 0, offspring: 0,
            gut: childGut, genome: childGenome, geom: buildBodyGeometry(childGenome, dMass),
          });
        }
      }
      alive.push(b);
    }
    if (alive.length + newborns.length > maxBodies) throw new Error(`Capacity exceeded: bodies (${alive.length + newborns.length}) > ${maxBodies}`);
    bodies.length = 0;
    for (let i = 0; i < alive.length; i++) bodies.push(alive[i]);
    for (let i = 0; i < newborns.length; i++) bodies.push(newborns[i]);
  }

  function matter(): number {
    let s = snow.length;
    for (let i = 0; i < BED_COLS; i++) s += bedSediment[i];
    for (let i = 0; i < 4 * N; i++) s += chem[i];
    for (let i = 0; i < sites.length; i++) s += sites[i].mass;
    for (let i = 0; i < bodies.length; i++) s += bodies[i].mass + bodies[i].gut.length;
    return s;
  }

  function check() {
    if (matter() !== TOTAL_MATTER) throw new Error(`AoS matter mismatch at t=${t}: ${matter()} != ${TOTAL_MATTER}`);
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (!Number.isFinite(b.energy) || b.energy < 0) throw new Error(`AoS invalid energy at t=${t}`);
      if (b.gut.length > gutCapOfRaw(b.mass, b.genome.ax.gut + b.genome.lat.gut)) throw new Error(`AoS gut overflow at t=${t}`);
    }
  }

  function snapshot(): SnapshotState {
    return {
      t, serial, births, deaths, totalMatter: TOTAL_MATTER,
      chem: new Int32Array(chem), bedSediment: new Int32Array(bedSediment),
      sites: sites.map((s) => ({ ...s })),
      snow: snow.map((m) => ({ ...m })),
      bodies: bodies.map((b) => ({
        id: b.id, parentId: b.parentId, founderId: b.founderId, generation: b.generation, born: b.born,
        x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, yaw: b.yaw, pitch: b.pitch, vyaw: b.vyaw, vpitch: b.vpitch,
        mass: b.mass, energy: b.energy, tp: b.tp, cooldown: b.cooldown, digestTick: b.digestTick, cycleTick: b.cycleTick,
        meals: b.meals, offspring: b.offspring,
        rxPath: b.genome.rxPath, rxRate: b.genome.rxRate, toxinKey: b.genome.toxinKey, detoxKey: b.genome.detoxKey,
        toxinLoad: b.genome.toxinLoad, detoxLoad: b.genome.detoxLoad,
        shRxPath: b.genome.shRxPath, shRxRate: b.genome.shRxRate, shToxinKey: b.genome.shToxinKey,
        shDetoxKey: b.genome.shDetoxKey, shDivMass: b.genome.shDivMass,
        gut: b.gut.map((g) => ({ ...g })),
      })),
    };
  }

  return {
    step, check, matter, snapshot,
    get t() { return t; }, get bodyCount() { return bodies.length; }, get snowCount() { return snow.length; },
    get births() { return births; }, get deaths() { return deaths; },
    get totalReactions() { return totalReactions; }, get totalEngulfs() { return totalEngulfs; },
    get totalNips() { return totalNips; }, get totalRejects() { return totalRejects; },
    get maxGeneration() { return maxGeneration; }, get totalMatter() { return TOTAL_MATTER; },
    get totalIncidentPhotons() { return totalIncidentPhotons; },
  };
}

// ==================== 2. ZERO-ALLOCATION SoA TYPED-ARRAY ENGINE ====================

export function soaAccelerator(seed: number, options: AccelOptions = {}) {
  const highPop = options.highPop ?? (options.mode === "soa_high_pop");
  const stasisAt = options.stasisAt ?? (options.mode === "soa_stasis" ? STASIS_FREEZE_TICK : 0);
  const shadowSalt = options.shadowSalt ?? 0x37a077;
  const maxBodies = options.maxBodies ?? MAX_BODIES_DEFAULT;
  const maxSnow = options.maxSnow ?? MAX_SNOW_DEFAULT;
  if (!Number.isInteger(maxBodies) || maxBodies < 1) throw new Error(`Invalid capacity: maxBodies=${maxBodies}`);
  if (!Number.isInteger(maxSnow) || maxSnow < 1) throw new Error(`Invalid capacity: maxSnow=${maxSnow}`);
  const popCap = highPop ? 900 : 560;
  const plantOrderBug = options.plantOrderBug ?? false;
  const sunPermilleFn = options.sunPermilleFn;

  const field = water();
  let chem = new Int32Array(4 * N);
  let chemNext = new Int32Array(4 * N);
  const bedSediment = new Int32Array(BED_COLS);

  // Sites (flat SoA, cap MAX_SITES)
  const siteId = new Int32Array(MAX_SITES), siteCol = new Int32Array(MAX_SITES);
  const siteX = new Int32Array(MAX_SITES), siteY = new Int32Array(MAX_SITES), siteZ = new Int32Array(MAX_SITES);
  const siteHeight = new Int32Array(MAX_SITES), siteCap = new Int32Array(MAX_SITES), siteMass = new Int32Array(MAX_SITES);
  const siteEnergy = new Float64Array(MAX_SITES);
  let siteCount = 0;

  // Snow (flat SoA, cap maxSnow)
  const mId = new Int32Array(maxSnow), mSrc = new Uint8Array(maxSnow), mBorn = new Int32Array(maxSnow), mSettled = new Int32Array(maxSnow);
  const mX = new Int32Array(maxSnow), mY = new Int32Array(maxSnow), mZ = new Int32Array(maxSnow);
  const mE = new Int32Array(maxSnow), mRef = new Int32Array(maxSnow);
  const mTp = new Float64Array(maxSnow);
  let snowCount = 0;

  // Bodies (flat SoA, cap maxBodies + newborn staging tail = maxBodies * 2? No: stage newborns in second half [maxBodies..2*maxBodies)!)
  const CAP2 = maxBodies * 2;
  const bId = new Int32Array(CAP2), bParent = new Int32Array(CAP2), bFounder = new Int32Array(CAP2);
  const bGen = new Int32Array(CAP2), bBorn = new Int32Array(CAP2), bMass = new Int32Array(CAP2);
  const bX = new Int32Array(CAP2), bY = new Int32Array(CAP2), bZ = new Int32Array(CAP2);
  const bVx = new Float64Array(CAP2), bVy = new Float64Array(CAP2), bVz = new Float64Array(CAP2);
  const bYaw = new Float64Array(CAP2), bPitch = new Float64Array(CAP2), bVyaw = new Float64Array(CAP2), bVpitch = new Float64Array(CAP2);
  const bE = new Float64Array(CAP2), bTp = new Float64Array(CAP2);
  const bCool = new Int32Array(CAP2), bDig = new Int32Array(CAP2), bCyc = new Int32Array(CAP2);
  const bActTox = new Uint8Array(CAP2), bActDet = new Uint8Array(CAP2), bActRx = new Uint8Array(CAP2);
  const bLastPh = new Int32Array(CAP2), bLastRej = new Int32Array(CAP2), bLastDiv = new Int32Array(CAP2);
  const bMeals = new Int32Array(CAP2), bOff = new Int32Array(CAP2);

  // Flat genome columns per body
  const gBudN = new Uint8Array(CAP2), gAngle = new Uint8Array(CAP2), gAspect = new Uint8Array(CAP2), gAxBias = new Uint8Array(CAP2);
  const gDuty = new Uint8Array(CAP2), gDivM = new Uint8Array(CAP2), gWhisk = new Uint8Array(CAP2), gEye = new Uint8Array(CAP2);
  const gAx = new Uint8Array(CAP2 * 5), gLat = new Uint8Array(CAP2 * 5); // 0:photo,1:jaw,2:gut,3:fin,4:vac
  const gW = new Int8Array(CAP2 * POLICY_LEN);
  const gRxPath = new Uint8Array(CAP2), gRxRate = new Uint8Array(CAP2);
  const gToxKey = new Uint8Array(CAP2), gDetKey = new Uint8Array(CAP2);
  const gToxLoad = new Uint8Array(CAP2), gDetLoad = new Uint8Array(CAP2);
  // Realized-pedigree shadow columns
  const shRxPath = new Uint8Array(CAP2), shRxRate = new Uint8Array(CAP2);
  const shToxKey = new Uint8Array(CAP2), shDetKey = new Uint8Array(CAP2), shDivM = new Uint8Array(CAP2);

  // Cached geometry columns (computed via exact buildBodyGeometry only when genome/mass changes!)
  const gmPhotoTop = new Float64Array(CAP2), gmArmorShade = new Float64Array(CAP2), gmReach = new Float64Array(CAP2);
  const gmJawCrush = new Float64Array(CAP2), gmTough = new Float64Array(CAP2), gmTurnLev = new Float64Array(CAP2);
  const gmRotI = new Float64Array(CAP2), gmThrustLev = new Float64Array(CAP2), gmNetDens = new Float64Array(CAP2);
  const gmFrontDrag = new Float64Array(CAP2), gmLatDrag = new Float64Array(CAP2), gmBedArea = new Float64Array(CAP2);
  const gmSegCount = new Int32Array(CAP2);

  // Fixed-stride gut ring buffer per body (ZERO shift/pop allocations!)
  const gutHead = new Int32Array(CAP2), gutLen = new Int32Array(CAP2);
  const gutE = new Int32Array(CAP2 * MAX_GUT_PER_BODY);
  const gutRef = new Int32Array(CAP2 * MAX_GUT_PER_BODY);
  const gutOrig = new Uint8Array(CAP2 * MAX_GUT_PER_BODY);
  const gutTp = new Float64Array(CAP2 * MAX_GUT_PER_BODY);

  // Reusable scratch buffers (ZERO per-tick allocations!)
  const cellMoteHead = new Int32Array(N), moteNext = new Int32Array(maxSnow);
  const cellBodyHead = new Int32Array(N), bodyNext = new Int32Array(maxBodies);
  const cellBodyAscHead = new Int32Array(N), bodyAscNext = new Int32Array(maxBodies);
  const cellSiteAscHead = new Int32Array(N), siteAscNext = new Int32Array(MAX_SITES);
  const emHead = new Int32Array(N), emNext = new Int32Array(MAX_EMITTERS);
  const emX = new Float32Array(MAX_EMITTERS), emY = new Float32Array(MAX_EMITTERS), emZ = new Float32Array(MAX_EMITTERS), emQ = new Float32Array(MAX_EMITTERS);
  let emCount = 0;

  const nsValid = new Uint8Array(maxBodies);
  const nsX = new Int32Array(maxBodies), nsY = new Int32Array(maxBodies), nsZ = new Int32Array(maxBodies);
  const nsVx = new Float64Array(maxBodies), nsVy = new Float64Array(maxBodies), nsVz = new Float64Array(maxBodies);
  const nsYaw = new Float64Array(maxBodies), nsPitch = new Float64Array(maxBodies), nsVyaw = new Float64Array(maxBodies), nsVpitch = new Float64Array(maxBodies);
  const nsBurn = new Float64Array(maxBodies);

  const scDst = new Int32Array(8), scWts = new Int32Array(8), scOut = new Int32Array(8);
  const scRem8 = new Float64Array(8);
  const colWts = new Int32Array(BED_COLS), colPh = new Int32Array(BED_COLS);
  const colRem = new Float64Array(BED_COLS);
  const phWts = new Int32Array(maxBodies * 2 + MAX_SITES + 4);
  const phShares = new Int32Array(maxBodies * 2 + MAX_SITES + 4);
  const phRem = new Float64Array(maxBodies * 2 + MAX_SITES + 4);
  const cellBsIdx = new Int32Array(maxBodies), cellSsIdx = new Int32Array(MAX_SITES);
  const reqKind = new Uint8Array(maxBodies + MAX_SITES), reqIdx = new Int32Array(maxBodies + MAX_SITES);

  // Reusable MorphGenome scratch object for buildBodyGeometry (avoids heap allocations!)
  const tmpAx: TissueMix = { photo: 0, jaw: 0, gut: 0, fin: 0, vac: 0 };
  const tmpLat: TissueMix = { photo: 0, jaw: 0, gut: 0, fin: 0, vac: 0 };
  const tmpMorph: MorphGenome = { budN: 0, angle: 1, aspect: 1, axialBias: 0, ax: tmpAx, lat: tmpLat, duty: 1, divMass: 4 };

  function cacheGeom(idx: number) {
    const aOff = idx * 5;
    tmpAx.photo = gAx[aOff]; tmpAx.jaw = gAx[aOff + 1]; tmpAx.gut = gAx[aOff + 2]; tmpAx.fin = gAx[aOff + 3]; tmpAx.vac = gAx[aOff + 4];
    tmpLat.photo = gLat[aOff]; tmpLat.jaw = gLat[aOff + 1]; tmpLat.gut = gLat[aOff + 2]; tmpLat.fin = gLat[aOff + 3]; tmpLat.vac = gLat[aOff + 4];
    tmpMorph.budN = gBudN[idx]; tmpMorph.angle = gAngle[idx]; tmpMorph.aspect = gAspect[idx]; tmpMorph.axialBias = gAxBias[idx];
    tmpMorph.duty = gDuty[idx]; tmpMorph.divMass = gDivM[idx];
    const gm = buildBodyGeometry(tmpMorph, bMass[idx]);
    gmPhotoTop[idx] = gm.photoAreaTop; gmArmorShade[idx] = gm.armorShadeArea; gmReach[idx] = gm.reach;
    gmJawCrush[idx] = gm.jawCrushFactor; gmTough[idx] = gm.toughness; gmTurnLev[idx] = gm.turnLever;
    gmRotI[idx] = gm.rotInertia; gmThrustLev[idx] = gm.thrustLever; gmNetDens[idx] = gm.netDensity;
    gmFrontDrag[idx] = gm.frontalDrag; gmLatDrag[idx] = gm.lateralDrag; gmBedArea[idx] = gm.bedContactArea;
    gmSegCount[idx] = gm.segCount;
  }

  function gutPush(idx: number, eVal: number, refVal: number, origVal: number, tpVal: number) {
    const len = gutLen[idx];
    if (len >= MAX_GUT_PER_BODY) throw new Error(`Capacity exceeded: gut >= ${MAX_GUT_PER_BODY}`);
    const slot = (gutHead[idx] + len) % MAX_GUT_PER_BODY;
    const off = idx * MAX_GUT_PER_BODY + slot;
    gutE[off] = eVal; gutRef[off] = refVal; gutOrig[off] = origVal; gutTp[off] = tpVal;
    gutLen[idx] = len + 1;
  }

  let popE = 0, popRef = 0, popOrig = 0, popTp = 0;
  function gutPop(idx: number) {
    const len = gutLen[idx] - 1;
    gutLen[idx] = len;
    const slot = (gutHead[idx] + len) % MAX_GUT_PER_BODY;
    const off = idx * MAX_GUT_PER_BODY + slot;
    popE = gutE[off]; popRef = gutRef[off]; popOrig = gutOrig[off]; popTp = gutTp[off];
  }
  function gutShift(idx: number) {
    const head = gutHead[idx];
    const off = idx * MAX_GUT_PER_BODY + head;
    popE = gutE[off]; popRef = gutRef[off]; popOrig = gutOrig[off]; popTp = gutTp[off];
    gutHead[idx] = (head + 1) % MAX_GUT_PER_BODY;
    gutLen[idx]--;
  }

  function copyBodySlot(dst: number, src: number) {
    if (dst === src) return;
    bId[dst] = bId[src]; bParent[dst] = bParent[src]; bFounder[dst] = bFounder[src];
    bGen[dst] = bGen[src]; bBorn[dst] = bBorn[src]; bMass[dst] = bMass[src];
    bX[dst] = bX[src]; bY[dst] = bY[src]; bZ[dst] = bZ[src];
    bVx[dst] = bVx[src]; bVy[dst] = bVy[src]; bVz[dst] = bVz[src];
    bYaw[dst] = bYaw[src]; bPitch[dst] = bPitch[src]; bVyaw[dst] = bVyaw[src]; bVpitch[dst] = bVpitch[src];
    bE[dst] = bE[src]; bTp[dst] = bTp[src];
    bCool[dst] = bCool[src]; bDig[dst] = bDig[src]; bCyc[dst] = bCyc[src];
    bActTox[dst] = bActTox[src]; bActDet[dst] = bActDet[src]; bActRx[dst] = bActRx[src];
    bLastPh[dst] = bLastPh[src]; bLastRej[dst] = bLastRej[src]; bLastDiv[dst] = bLastDiv[src];
    bMeals[dst] = bMeals[src]; bOff[dst] = bOff[src];
    gBudN[dst] = gBudN[src]; gAngle[dst] = gAngle[src]; gAspect[dst] = gAspect[src]; gAxBias[dst] = gAxBias[src];
    gDuty[dst] = gDuty[src]; gDivM[dst] = gDivM[src]; gWhisk[dst] = gWhisk[src]; gEye[dst] = gEye[src];
    const d5 = dst * 5, s5 = src * 5;
    for (let k = 0; k < 5; k++) { gAx[d5 + k] = gAx[s5 + k]; gLat[d5 + k] = gLat[s5 + k]; }
    const dW = dst * POLICY_LEN, sW = src * POLICY_LEN;
    for (let k = 0; k < POLICY_LEN; k++) gW[dW + k] = gW[sW + k];
    gRxPath[dst] = gRxPath[src]; gRxRate[dst] = gRxRate[src];
    gToxKey[dst] = gToxKey[src]; gDetKey[dst] = gDetKey[src]; gToxLoad[dst] = gToxLoad[src]; gDetLoad[dst] = gDetLoad[src];
    shRxPath[dst] = shRxPath[src]; shRxRate[dst] = shRxRate[src]; shToxKey[dst] = shToxKey[src]; shDetKey[dst] = shDetKey[src]; shDivM[dst] = shDivM[src];
    gmPhotoTop[dst] = gmPhotoTop[src]; gmArmorShade[dst] = gmArmorShade[src]; gmReach[dst] = gmReach[src];
    gmJawCrush[dst] = gmJawCrush[src]; gmTough[dst] = gmTough[src]; gmTurnLev[dst] = gmTurnLev[src];
    gmRotI[dst] = gmRotI[src]; gmThrustLev[dst] = gmThrustLev[src]; gmNetDens[dst] = gmNetDens[src];
    gmFrontDrag[dst] = gmFrontDrag[src]; gmLatDrag[dst] = gmLatDrag[src]; gmBedArea[dst] = gmBedArea[src]; gmSegCount[dst] = gmSegCount[src];
    // Normalize gut ring to head=0 on copy
    const len = gutLen[src], head = gutHead[src];
    const dG = dst * MAX_GUT_PER_BODY, sG = src * MAX_GUT_PER_BODY;
    for (let k = 0; k < len; k++) {
      const slot = (head + k) % MAX_GUT_PER_BODY;
      gutE[dG + k] = gutE[sG + slot]; gutRef[dG + k] = gutRef[sG + slot];
      gutOrig[dG + k] = gutOrig[sG + slot]; gutTp[dG + k] = gutTp[sG + slot];
    }
    gutHead[dst] = 0; gutLen[dst] = len;
  }

  function apportionFlat(total: number, weights: Int32Array, n: number, out: Int32Array, rem: Float64Array, tieOffset: number) {
    let wSum = 0;
    for (let i = 0; i < n; i++) wSum += weights[i];
    if (total <= 0 || wSum <= 0) { for (let i = 0; i < n; i++) out[i] = 0; return; }
    let used = 0;
    for (let i = 0; i < n; i++) {
      const exact = (total * weights[i]) / wSum;
      const fl = floor(exact);
      out[i] = fl; rem[i] = exact - fl; used += fl;
    }
    let left = total - used;
    while (left > 0) {
      let best = 0, bestRem = -1;
      for (let k = 0; k < n; k++) {
        const i = (k + tieOffset) % n;
        if (rem[i] > bestRem) { bestRem = rem[i]; best = i; }
      }
      out[best]++; rem[best] = -1; left--;
    }
  }

  let t = 0, serial = 0, births = 0, deaths = 0, totalReactions = 0, totalEngulfs = 0, totalNips = 0, totalRejects = 0, maxGeneration = 0, totalIncidentPhotons = 0;
  let bodyCount = 0;

  function cellOf(x: number, y: number, z: number) {
    return clip(x >> 9, 0, X - 1) + X * (clip(z >> 9, 0, Z - 1) + Z * clip(y >> 9, 0, Y - 1));
  }
  function maxEnergyOf(mass: number) { return 64 + mass * 12; }

  function emitMote(source: number, x: number, y: number, z: number, energy: number, refractory: number, tp: number) {
    if (snowCount >= maxSnow) throw new Error(`Capacity exceeded: snow >= ${maxSnow}`);
    const idx = snowCount++;
    mId[idx] = ++serial; mSrc[idx] = source; mBorn[idx] = t; mSettled[idx] = -1;
    mX[idx] = clip(round(x), 0, W - 1); mY[idx] = clip(round(y), 0, H - 1); mZ[idx] = clip(round(z), 0, L - 1);
    mE[idx] = max(0, round(energy)); mRef[idx] = clip(round(refractory), 0, 10); mTp[idx] = tp;
  }

  function expelExcessGut(idx: number) {
    const cap = gutCapOfRaw(bMass[idx], gAx[idx * 5 + 2] + gLat[idx * 5 + 2]);
    while (gutLen[idx] > cap) {
      gutPop(idx);
      if (snowCount >= maxSnow) throw new Error(`Capacity exceeded: snow >= ${maxSnow}`);
      const mIdx = snowCount++;
      mId[mIdx] = ++serial; mSrc[mIdx] = 0; mBorn[mIdx] = t; mSettled[mIdx] = -1;
      mX[mIdx] = bX[idx]; mY[mIdx] = bY[idx]; mZ[mIdx] = bZ[idx];
      mE[mIdx] = max(1, round(popE * 0.5)); mRef[mIdx] = popRef; mTp[mIdx] = popTp;
    }
  }

  // Initialize identical state to AoS reference!
  const sedInit = highPop ? 16 : 8;
  for (let c = 0; c < BED_COLS; c++) bedSediment[c] = sedInit;
  for (let y = 0; y < Y; y++) {
    const perCell = (y === 0 ? 4 : y === 1 ? 2 : y === 2 ? 2 : 1) * (highPop ? 2 : 1);
    for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) {
      const ci = x + X * (z + Z * y);
      chem[ci] = perCell;
      if (y === 0) { chem[N + ci] = 1; chem[2 * N + ci] = 1; }
    }
  }
  const occupiedCols = new Uint8Array(BED_COLS);
  for (let row = 0; row < 3 && siteCount < 18; row++) {
    for (let j = 0; j < 10 && siteCount < 18; j++) {
      if (j === 3 || j === 4 || j === 7) continue;
      const id = ++serial, r = key(seed, 0, id);
      const f = 0.06 + (j + 0.5) * 0.088 + ((r & 31) - 15) / 900;
      const height = 0.16 + (2 - row) * 0.08 + ((r >>> 5) & 31) / 140;
      const x = round(f * W);
      const z = clip(round((0.15 + row * 0.34) * L) + ((r >>> 10) & 511) - 256, 128, L - 128);
      const col = clip(x >> 9, 0, X - 1) + X * clip(z >> 9, 0, Z - 1);
      if (occupiedCols[col]) continue;
      occupiedCols[col] = 1;
      const s = siteCount++;
      siteId[s] = id; siteCol[s] = col; siteX[s] = x; siteZ[s] = z;
      siteHeight[s] = round(H * min(0.62, height)); siteCap[s] = 90; siteMass[s] = 58 + ((r >>> 20) % 14); siteEnergy[s] = 40;
      siteY[s] = round((siteHeight[s] * (siteMass[s] + 20)) / (siteCap[s] + 20));
    }
  }

  const founderCount = highPop ? 128 : 64;
  if (founderCount > maxBodies) throw new Error(`Capacity exceeded: founders > ${maxBodies}`);
  const basePolicy = makeFounderPolicy();
  for (let k = 0; k < founderCount; k++) {
    const id = ++serial, r = key(seed, 29, id * 43);
    const rk = key(seed, 3701, id * 71);
    const rSh = key(seed ^ shadowSalt, 3701, id * 71);
    const idx = bodyCount++;
    const rxPath = rk % 6, rxRate = 1 + ((rk >>> 3) & 1), toxinKey = (rk >>> 5) & 255, detoxKey = (rk >>> 13) & 255;
    const divMass = 6 + ((r >>> 16) % 8) * 2;
    const initMass = min(divMass - 1, 3 + ((r >>> 20) % 5));
    bId[idx] = id; bParent[idx] = 0; bFounder[idx] = id; bGen[idx] = 0; bBorn[idx] = 0;
    bX[idx] = clip(round(margin + ((r & 4095) * (W - 2 * margin)) / 4096), margin, W - margin);
    bY[idx] = clip(round(FLOOR_Y + 60 + (((r >>> 12) & 1023) * (H - 360)) / 1024), FLOOR_Y, H - 160);
    bZ[idx] = clip(round(180 + (((r >>> 22) & 1023) * (L - 360)) / 1024), 140, L - 140);
    bVx[idx] = 0; bVy[idx] = 0; bVz[idx] = 0;
    bYaw[idx] = ((r & 1023) / 1024) * 2 * PI - PI; bPitch[idx] = 0; bVyaw[idx] = 0; bVpitch[idx] = 0;
    bMass[idx] = initMass; bE[idx] = 75; bTp[idx] = 1.5; bCool[idx] = 0;
    bDig[idx] = (r >>> 14) % DIGESTION_PERIOD; bCyc[idx] = (r >>> 10) & 7;
    bActTox[idx] = 0; bActDet[idx] = 0; bActRx[idx] = 0; bLastPh[idx] = 0; bLastRej[idx] = -1; bLastDiv[idx] = -1; bMeals[idx] = 0; bOff[idx] = 0;
    gBudN[idx] = 2; gAngle[idx] = 4; gAspect[idx] = 4; gAxBias[idx] = 3; gDuty[idx] = 5; gDivM[idx] = divMass; gWhisk[idx] = 2; gEye[idx] = 1;
    const a5 = idx * 5;
    gAx[a5] = 2; gAx[a5 + 1] = 2; gAx[a5 + 2] = 1; gAx[a5 + 3] = 2; gAx[a5 + 4] = 1;
    gLat[a5] = 2; gLat[a5 + 1] = 1; gLat[a5 + 2] = 1; gLat[a5 + 3] = 2; gLat[a5 + 4] = 2;
    const wOff = idx * POLICY_LEN;
    for (let wi = 0; wi < POLICY_LEN; wi++) gW[wOff + wi] = basePolicy[wi];
    gRxPath[idx] = rxPath; gRxRate[idx] = rxRate; gToxKey[idx] = toxinKey; gDetKey[idx] = detoxKey; gToxLoad[idx] = 2; gDetLoad[idx] = 2;
    shRxPath[idx] = shadowSalt === 0x37a077 ? rxPath : rSh % 6;
    shRxRate[idx] = shadowSalt === 0x37a077 ? rxRate : (rSh >>> 3) & 3;
    shToxKey[idx] = shadowSalt === 0x37a077 ? toxinKey : (rSh >>> 5) & 255;
    shDetKey[idx] = shadowSalt === 0x37a077 ? detoxKey : (rSh >>> 13) & 255;
    shDivM[idx] = shadowSalt === 0x37a077 ? divMass : 4 + ((rSh >>> 21) % 15) * 2;
    gutHead[idx] = 0; gutLen[idx] = 0;
    cacheGeom(idx);
  }
  const initSnow = highPop ? 140 : 76;
  for (let j = 0; j < initSnow; j++) {
    const r = key(seed, 11, serial + 1);
    const isCarc = j < (highPop ? 48 : 24);
    emitMote(isCarc ? 1 : 0, ((r & 4095) * W) / 4096, (((r >>> 12) & 1023) * 600) / 1024, (((r >>> 22) & 1023) * L) / 1024, isCarc ? 14 : 10, isCarc ? 4 : 8, 1.5);
  }
  const TOTAL_MATTER = matter();

  function refreshWater() {
    field.drag.fill(0); field.shade.fill(0);
    for (let i = 0; i < siteCount; i++) { const ci = cellOf(siteX[i], siteY[i], siteZ[i]); field.shade[ci] += siteMass[i]; field.drag[ci] += siteMass[i] >> 1; }
    for (let i = 0; i < bodyCount; i++) { const sh = round(gmPhotoTop[i] * 0.4 + gmArmorShade[i] * 0.5); if (sh > 0) field.shade[cellOf(bX[i], bY[i], bZ[i])] += sh; }
    currents(field, originTick + t, "ocean");
  }
  refreshWater();

  function addEmitter(x: number, y: number, z: number, q: number) {
    if (q <= 0) return;
    if (emCount >= MAX_EMITTERS) throw new Error(`Capacity exceeded: emitters >= ${MAX_EMITTERS}`);
    const ci = clip(floor(x / 512), 0, X - 1) + X * (clip(floor(z / 512), 0, Z - 1) + Z * clip(floor(y / 512), 0, Y - 1));
    const ex = clip(x + field.u[ci] * 4, 0, W - 1), ey = clip(y + field.v[ci] * 2, 0, H - 1), ez = clip(z + field.w[ci] * 4, 0, L - 1);
    const eci = clip(floor(ex / 512), 0, X - 1) + X * (clip(floor(ez / 512), 0, Z - 1) + Z * clip(floor(ey / 512), 0, Y - 1));
    const idx = emCount++;
    emX[idx] = ex; emY[idx] = ey; emZ[idx] = ez; emQ[idx] = q;
    emNext[idx] = emHead[eci]; emHead[eci] = idx;
  }

  function sampleChem(px: number, py: number, pz: number): number {
    const cx = clip(floor(px / 512), 0, X - 1), cy = clip(floor(py / 512), 0, Y - 1), cz = clip(floor(pz / 512), 0, Z - 1);
    const x0 = cx > 0 ? cx - 1 : 0, x1 = cx < X - 1 ? cx + 1 : X - 1;
    const y0 = cy > 0 ? cy - 1 : 0, y1 = cy < Y - 1 ? cy + 1 : Y - 1;
    const z0 = cz > 0 ? cz - 1 : 0, z1 = cz < Z - 1 ? cz + 1 : Z - 1;
    let sum = 0;
    for (let iy = y0; iy <= y1; iy++) {
      const yBase = Z * iy;
      for (let iz = z0; iz <= z1; iz++) {
        const zBase = X * (iz + yBase);
        for (let ix = x0; ix <= x1; ix++) {
          let idx = emHead[ix + zBase];
          while (idx !== -1) {
            const dx = px - emX[idx], dy = py - emY[idx], dz = pz - emZ[idx];
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 < R_CHEM_SQ) { const u = 1 - d2 / R_CHEM_SQ; sum += emQ[idx] * u * u; }
            idx = emNext[idx];
          }
        }
      }
    }
    return sum;
  }

  function sampleIrradiance(px: number, py: number, pz: number, sunSurf: number, shafts: Array<{ x: number; z: number; sigma: number }>, meanRaw: number): number {
    if (sunSurf <= 0) return 0;
    const mult = evalShaftMultiplier(px, pz, shafts, meanRaw);
    const depthFrac = clip((H - py) / H, 0, 1);
    const ci = clip(floor(px / 512), 0, X - 1) + X * (clip(floor(pz / 512), 0, Z - 1) + Z * clip(floor(py / 512), 0, Y - 1));
    return sunSurf * mult * exp(-depthFrac * 1.15 - field.shade[ci] * 0.003);
  }

  function mutateInto(dst: number, src: number, r1: number, r2: number, r3: number, r4: number, rChem: number, rShad: number) {
    gBudN[dst] = gBudN[src]; gAngle[dst] = gAngle[src]; gAspect[dst] = gAspect[src]; gAxBias[dst] = gAxBias[src];
    gDuty[dst] = gDuty[src]; gDivM[dst] = gDivM[src]; gWhisk[dst] = gWhisk[src]; gEye[dst] = gEye[src];
    const d5 = dst * 5, s5 = src * 5;
    for (let k = 0; k < 5; k++) { gAx[d5 + k] = gAx[s5 + k]; gLat[d5 + k] = gLat[s5 + k]; }
    const dW = dst * POLICY_LEN, sW = src * POLICY_LEN;
    for (let k = 0; k < POLICY_LEN; k++) gW[dW + k] = gW[sW + k];
    gRxPath[dst] = gRxPath[src]; gRxRate[dst] = gRxRate[src];
    gToxKey[dst] = gToxKey[src]; gDetKey[dst] = gDetKey[src]; gToxLoad[dst] = gToxLoad[src]; gDetLoad[dst] = gDetLoad[src];
    let sTk = shToxKey[src], sDk = shDetKey[src], sDm = shDivM[src], sRp = shRxPath[src], sRr = shRxRate[src];
    if ((rShad & 7) === 0) sTk ^= 1 << ((rShad >>> 3) & 7);
    if (((rShad >>> 6) & 7) === 0) sDk ^= 1 << ((rShad >>> 9) & 7);
    if (((rShad >>> 12) & 7) === 0) sDm = clip(sDm + (((rShad >>> 15) & 1) === 0 ? 2 : -2), 4, 32);
    if (((rShad >>> 20) & 7) === 0) sRp = (sRp + (((rShad >>> 23) & 1) === 0 ? 1 : 5)) % 6;
    if (((rShad >>> 24) & 7) === 0) sRr = clip(sRr + (((rShad >>> 27) & 1) === 0 ? 1 : -1), 0, 3);
    shToxKey[dst] = sTk; shDetKey[dst] = sDk; shDivM[dst] = sDm; shRxPath[dst] = sRp; shRxRate[dst] = sRr;

    if (stasisAt > 0 && t >= stasisAt) return;
    if ((r1 & 1) === 0) {
      const pair = T_PAIR_IDX[(r1 >>> 2) % 10], fwd = ((r1 >>> 6) & 1) === 0;
      const d = fwd ? pair[0] : pair[1], rc = fwd ? pair[1] : pair[0];
      if (gAx[d5 + d] > 0 && gAx[d5 + rc] < 8) { gAx[d5 + d]--; gAx[d5 + rc]++; }
    }
    if ((r2 & 1) === 0) {
      const pair = T_PAIR_IDX[(r2 >>> 2) % 10], fwd = ((r2 >>> 6) & 1) === 0;
      const d = fwd ? pair[0] : pair[1], rc = fwd ? pair[1] : pair[0];
      if (gLat[d5 + d] > 0 && gLat[d5 + rc] < 8) { gLat[d5 + d]--; gLat[d5 + rc]++; }
    }
    if ((r3 & 1) === 0) {
      const which = (r3 >>> 2) & 3, stepDir = ((r3 >>> 4) & 1) === 0 ? 1 : -1;
      if (which === 0) { const c = gBudN[dst] + stepDir; if (c >= 0 && c <= 4) gBudN[dst] = c; }
      else if (which === 1) { const c = gAngle[dst] + stepDir; if (c >= 1 && c <= 7) gAngle[dst] = c; }
      else if (which === 2) { const c = gAspect[dst] + stepDir; if (c >= 1 && c <= 8) gAspect[dst] = c; }
      else { const c = gAxBias[dst] + stepDir; if (c >= 0 && c <= 7) gAxBias[dst] = c; }
    }
    if (((r3 >>> 8) & 7) === 0) { const c = gDuty[dst] + (((r3 >>> 11) & 1) === 0 ? 1 : -1); if (c >= 1 && c <= 8) gDuty[dst] = c; }
    if (((r3 >>> 12) & 7) === 0) { const c = gDivM[dst] + (((r3 >>> 15) & 1) === 0 ? 2 : -2); if (c >= 4 && c <= 32) gDivM[dst] = c; }
    if ((r4 & 3) === 0) { const c = gWhisk[dst] + (((r4 >>> 2) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 5) gWhisk[dst] = c; }
    if (((r4 >>> 3) & 3) === 0) { const c = gEye[dst] + (((r4 >>> 5) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 5) gEye[dst] = c; }
    const i1 = (r4 >>> 13) % POLICY_LEN;
    gW[dW + i1] = clip(gW[dW + i1] + ((((r4 >>> 19) & 1) === 0 ? 1 : -1) * 2), -15, 15);
    if ((rChem & 7) === 0) gToxKey[dst] ^= 1 << ((rChem >>> 3) & 7);
    if (((rChem >>> 6) & 7) === 0) gDetKey[dst] ^= 1 << ((rChem >>> 9) & 7);
    if (((rChem >>> 12) & 7) === 0) gToxLoad[dst] = clip(gToxLoad[dst] + (((rChem >>> 15) & 1) === 0 ? 1 : -1), 0, 7);
    if (((rChem >>> 16) & 7) === 0) gDetLoad[dst] = clip(gDetLoad[dst] + (((rChem >>> 19) & 1) === 0 ? 1 : -1), 0, 7);
    if (((rChem >>> 20) & 7) === 0) gRxPath[dst] = (gRxPath[dst] + (((rChem >>> 23) & 1) === 0 ? 1 : 5)) % 6;
    if (((rChem >>> 24) & 7) === 0) gRxRate[dst] = clip(gRxRate[dst] + (((rChem >>> 27) & 1) === 0 ? 1 : -1), 0, 3);
  }

  function step() {
    t++;
    if ((t & 7) === 0) refreshWater();
    const sSky = sky(t + originTick, "ocean");
    const pm = sunPermilleFn ? sunPermilleFn(t) : 1000;
    const sunBase = max(0, floor((round(sSky.sun * 0.48) * pm) / 1000));
    const { shafts, meanRaw } = computeShaftNormalization(t);

    // 1. Pre-contact upkeep
    for (let i = 0; i < bodyCount; i++) {
      const costT = C_VENOM_UPKEEP * gToxLoad[i];
      if (costT <= 0) bActTox[i] = 0; else if (bE[i] >= costT) { bE[i] -= costT; bActTox[i] = gToxLoad[i]; } else bActTox[i] = 0;
      const costD = C_VENOM_UPKEEP * gDetLoad[i];
      if (costD <= 0) bActDet[i] = 0; else if (bE[i] >= costD) { bE[i] -= costD; bActDet[i] = gDetLoad[i]; } else bActDet[i] = 0;
      const costR = C_ENZYME_UPKEEP * gRxRate[i];
      if (costR <= 0) bActRx[i] = 0; else if (bE[i] >= costR) { bE[i] -= costR; bActRx[i] = gRxRate[i]; } else bActRx[i] = 0;
    }

    // 2. Sediment -> C0 & catalysis & C0..C3 transport (ZERO allocations!)
    for (let c = 0; c < BED_COLS; c++) {
      if (bedSediment[c] <= 0) continue;
      if ((key(seed, t, 4099 + c) & 31) < 4) { bedSediment[c]--; chem[c]++; }
    }
    if (bodyCount > 0) {
      const off = key(seed, t, 37221) % bodyCount;
      for (let idx = 0; idx < bodyCount; idx++) {
        const bi = (idx + off) % bodyCount;
        const rate = bActRx[bi];
        if (rate <= 0) continue;
        const pair = EXERGONIC_PAIRS[gRxPath[bi]];
        const ci = cellOf(bX[bi], bY[bi], bZ[bi]);
        const sIdx = pair[0] * N + ci, dIdx = pair[1] * N + ci;
        const avail = chem[sIdx];
        const q = rate < avail ? rate : avail;
        if (q <= 0) continue;
        chem[sIdx] -= q; chem[dIdx] += q;
        const dG = (CHEM_POTENTIAL[pair[0]] - CHEM_POTENTIAL[pair[1]]) * q;
        const nextE = bE[bi] + dG, capE = maxEnergyOf(bMass[bi]);
        bE[bi] = nextE < capE ? nextE : capE;
        totalReactions += q;
      }
    }
    chemNext.fill(0);
    const Q = 256;
    for (let sp = 0; sp < 4; sp++) {
      const baseOff = sp * N;
      const spShift = sp << 24;
      for (let y = 0; y < Y; y++) {
        for (let z = 0; z < Z; z++) {
          for (let x = 0; x < X; x++) {
            const i = x + X * (z + Z * y), amt = chem[baseOff + i];
            if (amt <= 0) continue;
            let m = 0, outSum = 0;
            const u = field.u[i], v = field.v[i], wv = field.w[i];
            if (x + 1 < X) { const w = 7 + (u >> 2 > 0 ? u >> 2 : 0); scDst[m] = baseOff + (x + 1) + X * (z + Z * y); scWts[m] = w; outSum += w; m++; }
            if (x - 1 >= 0) { const w = 7 + (-u >> 2 > 0 ? -u >> 2 : 0); scDst[m] = baseOff + (x - 1) + X * (z + Z * y); scWts[m] = w; outSum += w; m++; }
            if (z + 1 < Z) { const w = 7 + (wv >> 2 > 0 ? wv >> 2 : 0); scDst[m] = baseOff + x + X * ((z + 1) + Z * y); scWts[m] = w; outSum += w; m++; }
            if (z - 1 >= 0) { const w = 7 + (-wv >> 2 > 0 ? -wv >> 2 : 0); scDst[m] = baseOff + x + X * ((z - 1) + Z * y); scWts[m] = w; outSum += w; m++; }
            if (y + 1 < Y) { const a = (v >> 2) + 8; const w = 7 + (a > 0 ? a : 0); scDst[m] = baseOff + x + X * (z + Z * (y + 1)); scWts[m] = w; outSum += w; m++; }
            if (y - 1 >= 0) { const w = 5 + (-v >> 2 > 0 ? -v >> 2 : 0); scDst[m] = baseOff + x + X * (z + Z * (y - 1)); scWts[m] = w; outSum += w; m++; }
            scDst[m] = baseOff + i; scWts[m] = Q - outSum > 32 ? Q - outSum : 32; m++;
            if (amt <= 6) {
              let wSum = 0; for (let k = 0; k < m; k++) wSum += scWts[k];
              for (let uIdx = 0; uIdx < amt; uIdx++) {
                const roll = key(seed, t, spShift ^ (i * 31 + uIdx)) % wSum;
                let acc = 0, pick = m - 1;
                for (let k = 0; k < m; k++) { acc += scWts[k]; if (roll < acc) { pick = k; break; } }
                chemNext[scDst[pick]]++;
              }
            } else {
              apportionFlat(amt, scWts, m, scOut, scRem8, (t + i + sp) % m);
              for (let k = 0; k < m; k++) chemNext[scDst[k]] += scOut[k];
            }
          }
        }
      }
    }
    const tmpC = chem; chem = chemNext; chemNext = tmpC;

    // 3. Photons & C0 autotrophy (ascending linked lists, ZERO allocations!)
    cellBodyAscHead.fill(-1);
    if (plantOrderBug) {
      // Deliberate reversed order for planted-bug test!
      for (let i = 0; i < bodyCount; i++) { bLastPh[i] = 0; const ci = cellOf(bX[i], bY[i], bZ[i]); bodyAscNext[i] = cellBodyAscHead[ci]; cellBodyAscHead[ci] = i; }
    } else {
      for (let i = bodyCount - 1; i >= 0; i--) { bLastPh[i] = 0; const ci = cellOf(bX[i], bY[i], bZ[i]); bodyAscNext[i] = cellBodyAscHead[ci]; cellBodyAscHead[ci] = i; }
    }
    cellSiteAscHead.fill(-1);
    for (let i = siteCount - 1; i >= 0; i--) { const ci = cellOf(siteX[i], siteY[i], siteZ[i]); siteAscNext[i] = cellSiteAscHead[ci]; cellSiteAscHead[ci] = i; }

    for (let z = 0; z < Z; z++) {
      const cz = (z + 0.5) * 512;
      for (let x = 0; x < X; x++) colWts[x + X * z] = max(1, round(evalShaftMultiplier((x + 0.5) * 512, cz, shafts, meanRaw) * 1000));
    }
    const totalColPhotons = sunBase * BED_COLS;
    apportionFlat(totalColPhotons, colWts, BED_COLS, colPh, colRem, t % BED_COLS);
    totalIncidentPhotons += totalColPhotons;

    for (let z = 0; z < Z; z++) {
      for (let x = 0; x < X; x++) {
        let I = colPh[x + X * z];
        for (let y = Y - 1; y >= 0; y--) {
          const ci = x + X * (z + Z * y);
          if (I <= 0) continue;
          let bn = 0; for (let p = cellBodyAscHead[ci]; p !== -1; p = bodyAscNext[p]) cellBsIdx[bn++] = p;
          let sn = 0; for (let p = cellSiteAscHead[ci]; p !== -1; p = siteAscNext[p]) cellSsIdx[sn++] = p;
          let wn = 0;
          phWts[wn++] = 8;
          for (let k = 0; k < bn; k++) phWts[wn++] = max(0, round(gmPhotoTop[cellBsIdx[k]] * 2.2));
          for (let k = 0; k < bn; k++) phWts[wn++] = max(0, round(gmArmorShade[cellBsIdx[k]] * 1.4));
          const siteOffset = wn;
          for (let k = 0; k < sn; k++) phWts[wn++] = max(1, round(siteMass[cellSsIdx[k]] * 0.48));
          let A = 0; for (let k = 0; k < wn; k++) A += phWts[k];
          const absorbed = floor((I * A) / (Q_LIGHT + A));
          I -= absorbed;
          if (absorbed <= 0) continue;
          apportionFlat(absorbed, phWts, wn, phShares, phRem, (t + ci) % wn);
          for (let k = 0; k < bn; k++) {
            const ph = phShares[1 + k]; if (ph <= 0) continue;
            const bi = cellBsIdx[k]; bLastPh[bi] = ph;
            const gain = ph * 0.90;
            const nextE = bE[bi] + gain, capE = maxEnergyOf(bMass[bi]);
            bE[bi] = nextE < capE ? nextE : capE;
            const alpha = clip(gain / (gain + 35), 0.004, 0.10);
            bTp[bi] = bTp[bi] * (1 - alpha) + 1.0 * alpha;
          }
          for (let k = 0; k < sn; k++) {
            const ph = phShares[siteOffset + k];
            if (ph > 0) {
              const si = cellSsIdx[k];
              siteEnergy[si] = min(130, siteEnergy[si] + ph * 0.72);
              if (siteMass[si] > BASAL_REFUGE + 18 && siteEnergy[si] >= 52 && (key(seed, t, siteId[si] * 89) & 63) === 0) {
                siteMass[si]--; siteEnergy[si] -= 20;
                siteY[si] = round((siteHeight[si] * (siteMass[si] + 20)) / (siteCap[si] + 20));
                emitMote(2, siteX[si], min(H - 120, siteY[si] + 40), siteZ[si], 16, 2, 1.0);
              }
            }
          }
        }
      }
    }

    for (let ci = 0; ci < N; ci++) {
      let avail = chem[ci]; if (avail <= 0) continue;
      let rn = 0;
      for (let p = cellBodyAscHead[ci]; p !== -1; p = bodyAscNext[p]) {
        if (bMass[p] < MAX_MASS && bE[p] >= TISSUE_BUILD_COST + 10 && gmPhotoTop[p] >= 1.5) { reqKind[rn] = 0; reqIdx[rn] = p; rn++; }
      }
      for (let p = cellSiteAscHead[ci]; p !== -1; p = siteAscNext[p]) {
        if (siteMass[p] < siteCap[p] && siteEnergy[p] >= 12) { reqKind[rn] = 1; reqIdx[rn] = p; rn++; }
      }
      if (rn === 0) continue;
      const off = (t + ci) % rn;
      for (let k = 0; k < rn && avail > 0; k++) {
        const rk = (k + off) % rn;
        if (reqKind[rk] === 0) {
          const bi = reqIdx[rk]; bMass[bi]++; bE[bi] -= TISSUE_BUILD_COST; cacheGeom(bi);
          bTp[bi] = bTp[bi] * 0.88 + 1.0 * 0.12; avail--;
        } else {
          const si = reqIdx[rk]; siteMass[si]++; siteEnergy[si] -= 10;
          siteY[si] = round((siteHeight[si] * (siteMass[si] + 20)) / (siteCap[si] + 20)); avail--;
        }
      }
      chem[ci] = avail;
    }

    // 4. Snow advection & settling
    let keptM = 0;
    for (let i = 0; i < snowCount; i++) {
      const ci = cellOf(mX[i], mY[i], mZ[i]), driftOn = mY[i] > 0 ? 1 : 0;
      const nx = clip(mX[i] + (driftOn ? field.u[ci] >> 1 : 0), 0, W - 1);
      const nz = clip(mZ[i] + (driftOn ? field.w[ci] >> 1 : 0), 0, L - 1);
      const src = mSrc[i];
      const sink = src === 1 ? 8 : src === 2 ? 4 : 9;
      const ny = clip(mY[i] + (driftOn ? round(field.v[ci] / 5) : 0) - sink, 0, H - 1);
      let settled = mSettled[i];
      if (ny === 0) {
        if (settled < 0) settled = t;
        else if (t - settled >= 96) { bedSediment[clip(nx >> 9, 0, X - 1) + X * clip(nz >> 9, 0, Z - 1)]++; continue; }
      } else settled = -1;
      if (keptM !== i) {
        mId[keptM] = mId[i]; mSrc[keptM] = src; mBorn[keptM] = mBorn[i];
        mE[keptM] = mE[i]; mRef[keptM] = mRef[i]; mTp[keptM] = mTp[i];
      }
      mX[keptM] = nx; mY[keptM] = ny; mZ[keptM] = nz; mSettled[keptM] = settled;
      keptM++;
    }
    snowCount = keptM;

    // 5. Spatial hashes & emitters
    cellMoteHead.fill(-1);
    for (let i = 0; i < snowCount; i++) { const ci = cellOf(mX[i], mY[i], mZ[i]); moteNext[i] = cellMoteHead[ci]; cellMoteHead[ci] = i; }
    cellBodyHead.fill(-1);
    for (let i = 0; i < bodyCount; i++) { const ci = cellOf(bX[i], bY[i], bZ[i]); bodyNext[i] = cellBodyHead[ci]; cellBodyHead[ci] = i; }
    emHead.fill(-1); emCount = 0;
    for (let i = 0; i < snowCount; i++) addEmitter(mX[i], mY[i], mZ[i], mSrc[i] === 1 || mSrc[i] === 2 ? 1.0 : mE[i] > 0 ? 0.45 : 0.22);
    for (let i = 0; i < siteCount; i++) addEmitter(siteX[i], siteY[i], siteZ[i], 0.75 * (siteMass[i] / siteCap[i]));
    for (let i = 0; i < bodyCount; i++) addEmitter(bX[i], bY[i], bZ[i], 0.14 * (bMass[i] / 10));

    // 6. Sensing, inline policy, feeding, hydrodynamics (ZERO allocations!)
    const nBodies = bodyCount;
    for (let i = 0; i < nBodies; i++) {
      if (bCool[i] > 0) bCool[i]--;
      if (bMass[i] < MIN_MASS) { nsValid[i] = 0; continue; }
      nsValid[i] = 1;

      const bx = bX[i], by = bY[i], bz = bZ[i], id = bId[i];
      const cosY = cos(bYaw[i]), sinY = msin(bYaw[i]), cosP = cos(bPitch[i]), sinP = msin(bPitch[i]);
      const fx = cosP * cosY, fy = sinP, fz = cosP * sinY, lx = -sinY, lz = cosY;
      const wl = 48 + gWhisk[i] * 34, es = 42 + gEye[i] * 30;
      const cSigma = NOISE_SIGMA / (1 + gWhisk[i] * 0.12);
      const lSigma = NOISE_SIGMA / (1 + gEye[i] * 0.20);
      const vCN = sampleChem(bx + fx * wl, by + fy * wl, bz + fz * wl);
      const cN = vCN / (vCN + K_CHEM) + receptorNoise(seed, t, id * 11 + 1, cSigma);
      const vCL = sampleChem(bx + fx * (wl * 0.5) + lx * wl, by + fy * (wl * 0.5), bz + fz * (wl * 0.5) + lz * wl);
      const cL = vCL / (vCL + K_CHEM) + receptorNoise(seed, t, id * 11 + 2, cSigma);
      const vCR = sampleChem(bx + fx * (wl * 0.5) - lx * wl, by + fy * (wl * 0.5), bz + fz * (wl * 0.5) - lz * wl);
      const cR = vCR / (vCR + K_CHEM) + receptorNoise(seed, t, id * 11 + 3, cSigma);
      const vCU = sampleChem(bx + fx * (wl * 0.5), clip(by + wl, 0, H - 1), bz + fz * (wl * 0.5));
      const cU = vCU / (vCU + K_CHEM) + receptorNoise(seed, t, id * 11 + 4, cSigma);
      const vCD = sampleChem(bx + fx * (wl * 0.5), clip(by - wl, 0, H - 1), bz + fz * (wl * 0.5));
      const cD = vCD / (vCD + K_CHEM) + receptorNoise(seed, t, id * 11 + 5, cSigma);

      const vLN = sampleIrradiance(bx + fx * es, by + fy * es, bz + fz * es, sunBase, shafts, meanRaw);
      const lN = vLN / (vLN + K_LIGHT) + receptorNoise(seed, t, id * 11 + 6, lSigma);
      const vLL = sampleIrradiance(bx + lx * es, by, bz + lz * es, sunBase, shafts, meanRaw);
      const lL = vLL / (vLL + K_LIGHT) + receptorNoise(seed, t, id * 11 + 7, lSigma);
      const vLR = sampleIrradiance(bx - lx * es, by, bz - lz * es, sunBase, shafts, meanRaw);
      const lR = vLR / (vLR + K_LIGHT) + receptorNoise(seed, t, id * 11 + 8, lSigma);
      const vLU = sampleIrradiance(bx, clip(by + es, 0, H - 1), bz, sunBase, shafts, meanRaw);
      const lU = vLU / (vLU + K_LIGHT) + receptorNoise(seed, t, id * 11 + 9, lSigma);
      const vLD = sampleIrradiance(bx, clip(by - es, 0, H - 1), bz, sunBase, shafts, meanRaw);
      const lD = vLD / (vLD + K_LIGHT) + receptorNoise(seed, t, id * 11 + 10, lSigma);

      // Exact bit-for-bit inline evalPlumePolicy!
      const chemoLR = cL - cR, chemoUD = cU - cD, chemoSum = clip(cN, 0, 1);
      const lightLR = lL - lR, lightUD = lU - lD, lightSum = clip(lN, 0, 1);
      const eNorm = clip(bE[i] / maxEnergyOf(bMass[i]), 0, 1);
      const gutSum = gAx[i * 5 + 2] + gLat[i * 5 + 2];
      const gCap = max(1, gutCapOfRaw(bMass[i], gutSum));
      const gNorm = clip(gutLen[i] / gCap, 0, 1);
      const wO = i * POLICY_LEN;
      const yawRaw = (gW[wO] * chemoLR * 4.0 + gW[wO + 1] * lightLR * 4.0 + gW[wO + 2] * chemoSum + gW[wO + 3] * 0.22) / 10;
      const pitchRaw = (gW[wO + 4] * chemoUD * 4.0 + gW[wO + 5] * lightUD * 4.0 + gW[wO + 6] * (eNorm - 0.5) + gW[wO + 7] * 0.22) / 10;
      const thrRaw = (gW[wO + 8] * chemoSum * 2.0 + gW[wO + 9] * lightSum * 2.0 + gW[wO + 10] * (eNorm - 0.5) + gW[wO + 11] * (gNorm - 0.5) + gW[wO + 12] * 0.45 + gW[wO + 13] * abs(chemoLR) * 3.0) / 10;
      const yawCmd = tanh(yawRaw);
      const pitchCmd = tanh(pitchRaw);
      const throttle = clip(0.5 + 0.5 * tanh(thrRaw), 0.12, 1.0);

      const organDrag = 1 + gWhisk[i] * 0.025 + gEye[i] * 0.015;
      const organMaint = gWhisk[i] * 0.004 + gEye[i] * 0.004;
      const torqueMax = 0.14 + gmTurnLev[i] * 0.03;
      const yawTorque = yawCmd * torqueMax, pitchTorque = pitchCmd * torqueMax * 0.85;
      const Irot = max(0.5, (gmRotI[i] / 12) * organDrag);
      const newVyaw = (bVyaw[i] + yawTorque / Irot) * 0.65;
      const newVpitch = (bVpitch[i] + pitchTorque / Irot) * 0.65;
      const newYaw = wrapAngle(bYaw[i] + newVyaw);
      const newPitch = clip(bPitch[i] + newVpitch, -1.0, 1.0);
      const ax = cos(newPitch) * cos(newYaw), ay = msin(newPitch), az = cos(newPitch) * msin(newYaw);

      const cap = gutCapOfRaw(bMass[i], gutSum);
      if (bCool[i] === 0 && gutLen[i] < cap) {
        const mDist = bodyRadius(bMass[i]) * 0.75 + gmReach[i] * 0.45;
        const mx = clip(round(bx + ax * mDist), 0, W - 1);
        const my = clip(round(by + ay * mDist), 0, H - 1);
        const mz = clip(round(bz + az * mDist), 0, L - 1);
        const reach = bodyRadius(bMass[i]) + 46 + gmReach[i] * 0.9;
        const reach2 = reach * reach;
        const jTot = gAx[i * 5 + 1] + gLat[i * 5 + 1];
        const jawForce = jTot * jTot * gmJawCrush[i] * (0.6 + 0.4 * cbrt(bMass[i]));
        const mouthCell = cellOf(mx, my, mz);
        let fed = false;

        if (jawForce >= 7) {
          const gPred = bodyRadius(bMass[i]) * (1.25 + 0.25 * jTot);
          let bi = cellBodyHead[mouthCell];
          while (bi !== -1) {
            const dx = mx - bX[bi], dy = my - bY[bi], dz = mz - bZ[bi];
            if (bId[bi] !== id && bMass[bi] >= MIN_MASS && dx * dx + dy * dy + dz * dz <= reach2) {
              const wPrey = 2 * bodyRadius(bMass[bi]);
              const pTough = gmTough[bi] * (1 + bMass[bi] * 0.04);
              const pBase = clip((jawForce - pTough * 0.32) / (jawForce + pTough * 0.50), 0.16, 0.92);
              const room = cap - gutLen[i];
              const canEngulf = wPrey <= gPred && room >= bMass[bi];
              const roll = (key(seed, t, id * 97 + bId[bi]) & 1023) / 1024;
              const swallow = canEngulf ? 1.0 : clip(gPred / max(1, wPrey), 0.12, 1.0);
              bCool[i] = HANDLING_COOLDOWN + (canEngulf ? bMass[bi] >> 1 : 1);
              if (roll < pBase * swallow) {
                const dose = chemicalDose(gToxKey[bi], gDetKey[i], bActTox[bi], bActDet[i]);
                if (dose > 0 && (key(seed, t, id * 193 + bId[bi] * 7) & 63) < dose) {
                  const loss = min(max(0, bE[i]), dose >> 2);
                  bE[i] -= loss; bCool[i] += 4; bLastRej[i] = t; totalRejects++;
                  fed = true; break;
                }
                const itemE = floor((17 * (64 - dose)) / 64);
                const itemRef = min(10, 3 + (dose >> 3));
                if (canEngulf) {
                  const pmOrig = bMass[bi];
                  for (let u = 0; u < pmOrig; u++) gutPush(i, itemE, itemRef, 1, bTp[bi]);
                  while (gutLen[bi] > 0) {
                    gutPop(bi);
                    if (gutLen[i] < cap) gutPush(i, popE, popRef, popOrig, popTp);
                    else {
                      if (snowCount >= maxSnow) throw new Error(`Capacity exceeded: snow >= ${maxSnow}`);
                      const mIdx = snowCount++;
                      mId[mIdx] = ++serial; mSrc[mIdx] = 0; mBorn[mIdx] = t; mSettled[mIdx] = -1;
                      mX[mIdx] = bX[bi]; mY[mIdx] = bY[bi]; mZ[mIdx] = bZ[bi];
                      mE[mIdx] = max(1, round(popE * 0.5)); mRef[mIdx] = popRef; mTp[mIdx] = popTp;
                    }
                  }
                  bMass[bi] = 0; bE[bi] = 0; gutLen[bi] = 0;
                  totalEngulfs++; bMeals[i]++; fed = true; break;
                } else {
                  bMass[bi]--;
                  if (bMass[bi] >= MIN_MASS) { cacheGeom(bi); expelExcessGut(bi); }
                  else {
                    while (gutLen[bi] > 0) {
                      gutPop(bi);
                      if (snowCount >= maxSnow) throw new Error(`Capacity exceeded: snow >= ${maxSnow}`);
                      const mIdx = snowCount++;
                      mId[mIdx] = ++serial; mSrc[mIdx] = 1; mBorn[mIdx] = t; mSettled[mIdx] = -1;
                      mX[mIdx] = bX[bi]; mY[mIdx] = bY[bi]; mZ[mIdx] = bZ[bi];
                      mE[mIdx] = popE; mRef[mIdx] = popRef; mTp[mIdx] = popTp;
                    }
                    bMass[bi] = 0; bE[bi] = 0;
                  }
                  gutPush(i, itemE, itemRef, 1, bTp[bi]);
                  totalNips++; bMeals[i]++; fed = true; break;
                }
              }
              fed = true; break;
            }
            bi = bodyNext[bi];
          }
        }
        if (!fed && jawForce >= 6) {
          for (let si = 0; si < siteCount; si++) {
            const dx = mx - siteX[si], dy = my - siteY[si], dz = mz - siteZ[si];
            if (siteMass[si] > BASAL_REFUGE && dx * dx + dy * dy + dz * dz <= reach2) {
              const pShear = clip(jawForce / (jawForce + 18), 0.12, 0.85);
              bCool[i] = HANDLING_COOLDOWN;
              if ((key(seed, t, id * 71 + siteId[si]) & 1023) < pShear * 1024) {
                siteMass[si]--; siteY[si] = round((siteHeight[si] * (siteMass[si] + 20)) / (siteCap[si] + 20));
                gutPush(i, 15, 5, 0, 1.0); bMeals[i]++;
              }
              fed = true; break;
            }
          }
        }
        if (!fed) {
          let mi = cellMoteHead[mouthCell];
          while (mi !== -1) {
            const dx = mx - mX[mi], dy = my - mY[mi], dz = mz - mZ[mi];
            if (mE[mi] >= 0 && dx * dx + dy * dy + dz * dz <= reach2) {
              const pCatch = clip(0.28 + gutSum * 0.06 + jTot * 0.03, 0.25, 0.9);
              bCool[i] = HANDLING_COOLDOWN - 2;
              if ((key(seed, t, id * 53 + mId[mi]) & 1023) < pCatch * 1024) {
                gutPush(i, mE[mi], mRef[mi], 2, mTp[mi]);
                bMeals[i]++; mE[mi] = -1;
              }
              break;
            }
            mi = moteNext[mi];
          }
        }
      }

      const ci = cellOf(bx, by, bz);
      const uCell = field.u[ci] / 5, vCell = field.v[ci] / 5, wCell = field.w[ci] / 5;
      const mEff = max(1, bMass[i] + gutLen[i] * 0.5);
      const stroking = bCyc[i] < gDuty[i];
      const Tcycle = (26 + gmThrustLev[i] * 20) * cbrt(max(1, bMass[i]) / 8) * throttle;
      const rawT = stroking ? Tcycle / gDuty[i] : 0;
      const waterDensity = 222 - round((by / H) * 78) - round((field.heat[ci] - 180) * 0.14);
      const fBuoy = clip((waterDensity - (gmNetDens[i] + 3 * gutLen[i])) * 0.72, -58, 58);
      const onBed = by <= FLOOR_Y + 6;
      const chi = onBed && fBuoy < 0 ? clip(-fBuoy / 36, 0, 1) : 0;
      const tWater = (1 - chi) * rawT;

      const vxPre = bVx[i] + (tWater * ax) / mEff, vyPre = bVy[i] + (tWater * ay + fBuoy) / mEff, vzPre = bVz[i] + (tWater * az) / mEff;
      const activeDragMult = (stroking ? 2.0 : 1.0) * organDrag;
      const ca = 0.0024 * activeDragMult * gmFrontDrag[i];
      const cl = 0.0032 * activeDragMult * gmLatDrag[i];
      // Inline exact applyImplicitQuadDrag (zero tuple array allocation!)
      const wx0 = vxPre - uCell, wy0 = vyPre - vCell, wz0 = vzPre - wCell;
      const sp0 = hypot(wx0, wy0, wz0);
      const par = wx0 * ax + wy0 * ay + wz0 * az;
      const px0 = par * ax, py0 = par * ay, pz0 = par * az;
      const tx0 = wx0 - px0, ty0 = wy0 - py0, tz0 = wz0 - pz0;
      const dPar = 1 / (1 + (ca * sp0) / mEff);
      const dPerp = 1 / (1 + (cl * sp0) / mEff);
      let nvx = uCell + (px0 * dPar + tx0 * dPerp);
      let nvy = vCell + (py0 * dPar + ty0 * dPerp);
      let nvz = wCell + (pz0 * dPar + tz0 * dPerp);

      if (by + nvy <= FLOOR_Y) {
        let normalLoad = 0;
        if (nvy < 0) { normalLoad = mEff * (FLOOR_Y - (by + nvy)); nvy = FLOOR_Y - by; }
        if (normalLoad > 0 && chi > 0) {
          const hNorm = hypot(ax, az);
          if (hNorm > 0.05) {
            const mu = 1.3 + min(0.8, gmBedArea[i] * 0.15);
            const fTrac = min(chi * rawT, mu * normalLoad);
            nvx += (fTrac * (ax / hNorm)) / mEff; nvz += (fTrac * (az / hNorm)) / mEff;
          }
        }
      }
      const speed = hypot(nvx, nvy, nvz);
      if (speed > 62) { const sc = 62 / speed; nvx *= sc; nvy *= sc; nvz *= sc; }

      let nx = bx + nvx, ny = by + nvy, nz = bz + nvz, finalYaw = newYaw;
      if (nx < margin) { nx = margin; if (nvx < 0) { nvx = -nvx * 0.6; finalYaw = wrapAngle(PI - finalYaw); } }
      else if (nx > W - margin) { nx = W - margin; if (nvx > 0) { nvx = -nvx * 0.6; finalYaw = wrapAngle(PI - finalYaw); } }
      if (ny < FLOOR_Y) { ny = FLOOR_Y; nvy = max(0, nvy); }
      else if (ny > H - 150) { ny = H - 150; nvy = -abs(nvy) * 0.25; }
      if (nz < 140) { nz = 140; if (nvz < 0) { nvz = -nvz * 0.6; finalYaw = wrapAngle(-finalYaw); } }
      else if (nz > L - 140) { nz = L - 140; if (nvz > 0) { nvz = -nvz * 0.6; finalYaw = wrapAngle(-finalYaw); } }

      const relDot = (nvx - uCell) * ax + (nvy - vCell) * ay + (nvz - wCell) * az;
      const waterWork = max(0, tWater * relDot) / 14000;
      const slipLoss = (tWater * tWater) / (26000 * (gmThrustLev[i] * 0.35 + 1.5));
      const turnWork = (abs(yawTorque) + abs(pitchTorque)) * Irot * 0.015;

      nsX[i] = round(nx); nsY[i] = round(ny); nsZ[i] = round(nz);
      nsVx[i] = nvx; nsVy[i] = nvy; nsVz[i] = nvz;
      nsYaw[i] = finalYaw; nsPitch[i] = newPitch; nsVyaw[i] = newVyaw; nsVpitch[i] = newVpitch;
      nsBurn[i] = waterWork + slipLoss + turnWork + organMaint;
    }

    // Compact consumed snow motes
    let keptM2 = 0;
    for (let i = 0; i < snowCount; i++) {
      if (mE[i] >= 0) {
        if (keptM2 !== i) {
          mId[keptM2] = mId[i]; mSrc[keptM2] = mSrc[i]; mBorn[keptM2] = mBorn[i]; mSettled[keptM2] = mSettled[i];
          mX[keptM2] = mX[i]; mY[keptM2] = mY[i]; mZ[keptM2] = mZ[i]; mE[keptM2] = mE[i]; mRef[keptM2] = mRef[i]; mTp[keptM2] = mTp[i];
        }
        keptM2++;
      }
    }
    snowCount = keptM2;

    // 7. Digest, burn, catabolism, death, division (stable compaction + staging in [maxBodies..])
    let aliveCount = 0;
    let newbornCount = 0;
    for (let i = 0; i < nBodies; i++) {
      if (!nsValid[i] || bMass[i] < MIN_MASS) continue;
      bX[i] = nsX[i]; bY[i] = nsY[i]; bZ[i] = nsZ[i];
      bVx[i] = nsVx[i]; bVy[i] = nsVy[i]; bVz[i] = nsVz[i];
      bYaw[i] = nsYaw[i]; bPitch[i] = nsPitch[i]; bVyaw[i] = nsVyaw[i]; bVpitch[i] = nsVpitch[i];
      bCyc[i] = (bCyc[i] + 1) & 7;

      const gutSum = gAx[i * 5 + 2] + gLat[i * 5 + 2];
      if (gutLen[i] > 0) {
        bDig[i]++;
        if (bDig[i] >= DIGESTION_PERIOD) {
          bDig[i] = 0;
          gutShift(i);
          const eff = clip(0.32 + gutSum * 0.06 - popRef * 0.032, 0.14, 0.90);
          const gain = popE * eff;
          const nextE = bE[i] + gain, capE = maxEnergyOf(bMass[i]);
          bE[i] = nextE < capE ? nextE : capE;
          const alpha = clip(gain / (gain + 26), 0.04, 0.30);
          bTp[i] = bTp[i] * (1 - alpha) + (popTp + 1.0) * alpha;
          if (bMass[i] < MAX_MASS && gain >= 4 && bE[i] >= TISSUE_BUILD_COST + 10) {
            bMass[i]++; bE[i] -= TISSUE_BUILD_COST; cacheGeom(i);
          } else chem[3 * N + cellOf(bX[i], bY[i], bZ[i])]++;
        }
      }

      const ci = cellOf(bX[i], bY[i], bZ[i]);
      const age = t - bBorn[i];
      const wear = age > 1400 ? (age - 1400) / 2100 : 0;
      const baseMaint = (bMass[i] * (5.2 + field.heat[ci] / 95)) / 720;
      const segMaint = gmSegCount[i] * 0.012;
      const burn = max(0.055, baseMaint + segMaint + nsBurn[i] + wear);
      bE[i] -= burn;

      let massChanged = false;
      while (bE[i] <= 0 && bMass[i] >= MIN_MASS) {
        bMass[i]--; bE[i] += CATABOLISM_RETURN; chem[3 * N + ci]++; massChanged = true;
        if (bMass[i] >= MIN_MASS) expelExcessGut(i);
      }
      if (bMass[i] < MIN_MASS) {
        deaths++;
        const len = gutLen[i], head = gutHead[i], gOff = i * MAX_GUT_PER_BODY;
        for (let u = 0; u < len; u++) {
          const slot = (head + u) % MAX_GUT_PER_BODY;
          const r = key(seed, t, bId[i] * 173 + u);
          emitMote(1, bX[i] + (r & 63) - 32, bY[i] + ((r >>> 6) & 63) - 32, bZ[i] + ((r >>> 12) & 63) - 32, gutE[gOff + slot], gutRef[gOff + slot], gutTp[gOff + slot]);
        }
        bMass[i] = 0; bE[i] = 0; gutLen[i] = 0; continue;
      }
      if (massChanged) cacheGeom(i);

      if (bMass[i] >= gDivM[i] && bE[i] >= 18 + gDivM[i] * 1.5 && aliveCount + newbornCount < popCap) {
        const dMass = floor(bMass[i] / 2), pMass = bMass[i] - dMass;
        if (dMass >= MIN_MASS && pMass >= MIN_MASS) {
          if (aliveCount + newbornCount + 1 >= maxBodies) throw new Error(`Capacity exceeded: bodies >= ${maxBodies}`);
          const eAvail = bE[i] - DIV_ENERGY_COST;
          const dE = floor(eAvail / 2);
          bMass[i] = pMass; bE[i] = min(maxEnergyOf(pMass), eAvail - dE);
          bLastDiv[i] = t; bOff[i]++; cacheGeom(i);

          const cSlot = maxBodies + newbornCount;
          const r1 = key(seed, t, bId[i] * 257 + births);
          const r2 = key(seed, t, bId[i] * 521 + births);
          const r3 = key(seed, t, bId[i] * 773 + births);
          const r4 = key(seed, t, bId[i] * 1031 + births);
          const rChem = key(seed, t, bId[i] * 2063 + births);
          const rShad = key(seed ^ shadowSalt, t, bId[i] * 4099 + births);
          mutateInto(cSlot, i, r1, r2, r3, r4, rChem, rShad);

          gutHead[cSlot] = 0; gutLen[cSlot] = 0;
          const pCap = gutCapOfRaw(bMass[i], gAx[i * 5 + 2] + gLat[i * 5 + 2]);
          const cCap = gutCapOfRaw(dMass, gAx[cSlot * 5 + 2] + gLat[cSlot * 5 + 2]);
          while (gutLen[i] > pCap) {
            gutPop(i);
            if (gutLen[cSlot] < cCap) gutPush(cSlot, popE, popRef, popOrig, popTp);
            else {
              if (snowCount >= maxSnow) throw new Error(`Capacity exceeded: snow >= ${maxSnow}`);
              const mIdx = snowCount++;
              mId[mIdx] = ++serial; mSrc[mIdx] = 0; mBorn[mIdx] = t; mSettled[mIdx] = -1;
              mX[mIdx] = bX[i]; mY[mIdx] = bY[i]; mZ[mIdx] = bZ[i];
              mE[mIdx] = max(1, round(popE * 0.5)); mRef[mIdx] = popRef; mTp[mIdx] = popTp;
            }
          }
          births++;
          const nextGen = bGen[i] + 1;
          if (nextGen > maxGeneration) maxGeneration = nextGen;
          const childId = ++serial;
          const ang = ((r1 & 63) / 64) * 2 * PI;
          bId[cSlot] = childId; bParent[cSlot] = bId[i]; bFounder[cSlot] = bFounder[i]; bGen[cSlot] = nextGen; bBorn[cSlot] = t;
          bX[cSlot] = clip(round(bX[i] + cos(ang) * 52), margin, W - margin);
          bY[cSlot] = clip(round(bY[i] + ((r2 & 31) - 15)), FLOOR_Y, H - 160);
          bZ[cSlot] = clip(round(bZ[i] + msin(ang) * 42), 140, L - 140);
          bVx[cSlot] = bVx[i]; bVy[cSlot] = bVy[i]; bVz[cSlot] = bVz[i];
          bYaw[cSlot] = wrapAngle(bYaw[i] + 0.5); bPitch[cSlot] = bPitch[i]; bVyaw[cSlot] = 0; bVpitch[cSlot] = 0;
          bMass[cSlot] = dMass; bE[cSlot] = min(maxEnergyOf(dMass), dE); bTp[cSlot] = bTp[i];
          bCool[cSlot] = HANDLING_COOLDOWN; bDig[cSlot] = r2 % DIGESTION_PERIOD; bCyc[cSlot] = r2 & 7;
          bActTox[cSlot] = 0; bActDet[cSlot] = 0; bActRx[cSlot] = 0; bLastPh[cSlot] = 0; bLastRej[cSlot] = -1; bLastDiv[cSlot] = t;
          bMeals[cSlot] = 0; bOff[cSlot] = 0;
          cacheGeom(cSlot);
          newbornCount++;
        }
      }

      copyBodySlot(aliveCount, i);
      aliveCount++;
    }
    if (aliveCount + newbornCount > maxBodies) throw new Error(`Capacity exceeded: bodies (${aliveCount + newbornCount}) > ${maxBodies}`);
    for (let k = 0; k < newbornCount; k++) {
      copyBodySlot(aliveCount + k, maxBodies + k);
    }
    bodyCount = aliveCount + newbornCount;
  }

  function matter(): number {
    let s = snowCount;
    for (let i = 0; i < BED_COLS; i++) s += bedSediment[i];
    for (let i = 0; i < 4 * N; i++) s += chem[i];
    for (let i = 0; i < siteCount; i++) s += siteMass[i];
    for (let i = 0; i < bodyCount; i++) s += bMass[i] + gutLen[i];
    return s;
  }

  function check() {
    if (matter() !== TOTAL_MATTER) throw new Error(`SoA matter mismatch at t=${t}: ${matter()} != ${TOTAL_MATTER}`);
    for (let i = 0; i < bodyCount; i++) {
      if (!Number.isFinite(bE[i]) || bE[i] < 0) throw new Error(`SoA invalid energy at t=${t}`);
      if (gutLen[i] > gutCapOfRaw(bMass[i], gAx[i * 5 + 2] + gLat[i * 5 + 2])) throw new Error(`SoA gut overflow at t=${t}`);
    }
  }

  function snapshot(): SnapshotState {
    const outSites = [];
    for (let i = 0; i < siteCount; i++) outSites.push({ id: siteId[i], col: siteCol[i], x: siteX[i], y: siteY[i], z: siteZ[i], height: siteHeight[i], capacity: siteCap[i], mass: siteMass[i], energy: siteEnergy[i] });
    const outSnow = [];
    for (let i = 0; i < snowCount; i++) outSnow.push({ id: mId[i], source: mSrc[i], born: mBorn[i], settled: mSettled[i], x: mX[i], y: mY[i], z: mZ[i], energy: mE[i], refractory: mRef[i], tp: mTp[i] });
    const outBodies = [];
    for (let i = 0; i < bodyCount; i++) {
      const gut = [];
      const len = gutLen[i], head = gutHead[i], gOff = i * MAX_GUT_PER_BODY;
      for (let k = 0; k < len; k++) {
        const slot = (head + k) % MAX_GUT_PER_BODY;
        gut.push({ energy: gutE[gOff + slot], refractory: gutRef[gOff + slot], origin: gutOrig[gOff + slot], tp: gutTp[gOff + slot] });
      }
      outBodies.push({
        id: bId[i], parentId: bParent[i], founderId: bFounder[i], generation: bGen[i], born: bBorn[i],
        x: bX[i], y: bY[i], z: bZ[i], vx: bVx[i], vy: bVy[i], vz: bVz[i], yaw: bYaw[i], pitch: bPitch[i], vyaw: bVyaw[i], vpitch: bVpitch[i],
        mass: bMass[i], energy: bE[i], tp: bTp[i], cooldown: bCool[i], digestTick: bDig[i], cycleTick: bCyc[i],
        meals: bMeals[i], offspring: bOff[i],
        rxPath: gRxPath[i], rxRate: gRxRate[i], toxinKey: gToxKey[i], detoxKey: gDetKey[i],
        toxinLoad: gToxLoad[i], detoxLoad: gDetLoad[i],
        shRxPath: shRxPath[i], shRxRate: shRxRate[i], shToxinKey: shToxKey[i], shDetoxKey: shDetKey[i], shDivMass: shDivM[i],
        gut,
      });
    }
    return { t, serial, births, deaths, totalMatter: TOTAL_MATTER, chem: new Int32Array(chem), bedSediment: new Int32Array(bedSediment), sites: outSites, snow: outSnow, bodies: outBodies };
  }

  return {
    step, check, matter, snapshot,
    getShafts: () => getLightShafts(t),
    sky: () => sky(t + originTick, "ocean"),
    get t() { return t; }, get bodyCount() { return bodyCount; }, get snowCount() { return snowCount; },
    get siteCount() { return siteCount; },
    get births() { return births; }, get deaths() { return deaths; },
    get totalReactions() { return totalReactions; }, get totalEngulfs() { return totalEngulfs; },
    get totalNips() { return totalNips; }, get totalRejects() { return totalRejects; },
    get maxGeneration() { return maxGeneration; }, get totalMatter() { return TOTAL_MATTER; },
    get totalIncidentPhotons() { return totalIncidentPhotons; },
    // Read-only typed array accessors for zero-copy renderer & downstream R38/R40
    bId, bParent, bFounder, bGen, bMass, bX, bY, bZ, bYaw, bE, bLastRej, bActTox, bActRx,
    gRxPath, gRxRate, gToxKey, gDetKey, gToxLoad, gDetLoad, gAx, gLat,
    shRxPath, shRxRate, shToxKey, shDetKey, shDivM,
    siteX, siteY, siteZ, siteMass, mX, mY, mZ, mSrc,
  };
}

const f64View = new Float64Array(1);
const u64View = new BigUint64Array(f64View.buffer);
function f64Bits(x: number): bigint { f64View[0] = x; return u64View[0]; }

/** Exact bitwise BigUint64Array / Object.is parity comparator between AoS reference and SoA engine. Returns null on exact match, or first mismatch string! */
export function compareSnapshotsBitwise(a: SnapshotState, b: SnapshotState): string | null {
  if (a.t !== b.t) return `t: ${a.t} vs ${b.t}`;
  if (a.serial !== b.serial) return `serial: ${a.serial} vs ${b.serial}`;
  if (a.births !== b.births) return `births: ${a.births} vs ${b.births}`;
  if (a.deaths !== b.deaths) return `deaths: ${a.deaths} vs ${b.deaths}`;
  if (a.totalMatter !== b.totalMatter) return `totalMatter: ${a.totalMatter} vs ${b.totalMatter}`;
  if (a.chem.length !== b.chem.length) return `chem.len: ${a.chem.length} vs ${b.chem.length}`;
  for (let i = 0; i < a.chem.length; i++) if (a.chem[i] !== b.chem[i]) return `chem[${i}]: ${a.chem[i]} vs ${b.chem[i]}`;
  if (a.bedSediment.length !== b.bedSediment.length) return `sed.len: ${a.bedSediment.length} vs ${b.bedSediment.length}`;
  for (let i = 0; i < a.bedSediment.length; i++) if (a.bedSediment[i] !== b.bedSediment[i]) return `sed[${i}]: ${a.bedSediment[i]} vs ${b.bedSediment[i]}`;
  if (a.sites.length !== b.sites.length) return `sites.len: ${a.sites.length} vs ${b.sites.length}`;
  for (let i = 0; i < a.sites.length; i++) {
    const sa = a.sites[i], sb = b.sites[i];
    if (sa.id !== sb.id || sa.col !== sb.col || sa.x !== sb.x || sa.y !== sb.y || sa.z !== sb.z || sa.height !== sb.height || sa.capacity !== sb.capacity || sa.mass !== sb.mass || f64Bits(sa.energy) !== f64Bits(sb.energy)) return `site[${i}] mismatch`;
  }
  if (a.snow.length !== b.snow.length) return `snow.len: ${a.snow.length} vs ${b.snow.length}`;
  for (let i = 0; i < a.snow.length; i++) {
    const ma = a.snow[i], mb = b.snow[i];
    if (ma.id !== mb.id || ma.source !== mb.source || ma.born !== mb.born || ma.settled !== mb.settled || ma.x !== mb.x || ma.y !== mb.y || ma.z !== mb.z || ma.energy !== mb.energy || ma.refractory !== mb.refractory || f64Bits(ma.tp) !== f64Bits(mb.tp)) {
      return `snow[${i}] (id=${ma.id}) mismatch`;
    }
  }
  if (a.bodies.length !== b.bodies.length) return `bodies.len: ${a.bodies.length} vs ${b.bodies.length}`;
  for (let i = 0; i < a.bodies.length; i++) {
    const ba = a.bodies[i], bb = b.bodies[i];
    if (ba.id !== bb.id || ba.parentId !== bb.parentId || ba.founderId !== bb.founderId || ba.generation !== bb.generation || ba.born !== bb.born) return `body[${i}](id=${ba.id}) pedigree mismatch`;
    if (ba.x !== bb.x || ba.y !== bb.y || ba.z !== bb.z || ba.mass !== bb.mass) return `body[${i}](id=${ba.id}) pos/mass mismatch`;
    if (f64Bits(ba.vx) !== f64Bits(bb.vx) || f64Bits(ba.vy) !== f64Bits(bb.vy) || f64Bits(ba.vz) !== f64Bits(bb.vz)) return `body[${i}](id=${ba.id}) vel bits mismatch`;
    if (f64Bits(ba.yaw) !== f64Bits(bb.yaw) || f64Bits(ba.pitch) !== f64Bits(bb.pitch) || f64Bits(ba.vyaw) !== f64Bits(bb.vyaw) || f64Bits(ba.vpitch) !== f64Bits(bb.vpitch) || f64Bits(ba.energy) !== f64Bits(bb.energy) || f64Bits(ba.tp) !== f64Bits(bb.tp)) {
      return `body[${i}](id=${ba.id}) float bits mismatch (e=${ba.energy} vs ${bb.energy})`;
    }
    if (ba.cooldown !== bb.cooldown || ba.digestTick !== bb.digestTick || ba.cycleTick !== bb.cycleTick || ba.meals !== bb.meals || ba.offspring !== bb.offspring) {
      return `body[${i}](id=${ba.id}) timers/counters mismatch`;
    }
    if (ba.rxPath !== bb.rxPath || ba.rxRate !== bb.rxRate || ba.toxinKey !== bb.toxinKey || ba.detoxKey !== bb.detoxKey || ba.toxinLoad !== bb.toxinLoad || ba.detoxLoad !== bb.detoxLoad || ba.shRxPath !== bb.shRxPath || ba.shRxRate !== bb.shRxRate || ba.shToxinKey !== bb.shToxinKey || ba.shDetoxKey !== bb.shDetoxKey || ba.shDivMass !== bb.shDivMass) {
      return `body[${i}](id=${ba.id}) genome/shadow mismatch`;
    }
    if (ba.gut.length !== bb.gut.length) return `body[${i}](id=${ba.id}) gutLen: ${ba.gut.length} vs ${bb.gut.length}`;
    for (let g = 0; g < ba.gut.length; g++) {
      if (ba.gut[g].energy !== bb.gut[g].energy || ba.gut[g].refractory !== bb.gut[g].refractory || ba.gut[g].origin !== bb.gut[g].origin || f64Bits(ba.gut[g].tp) !== f64Bits(bb.gut[g].tp)) {
        return `body[${i}](id=${ba.id}) gut[${g}] mismatch`;
      }
    }
  }
  return null;
}

export type SoaWorld = ReturnType<typeof soaAccelerator>;
export { DAY, H, L, W };
