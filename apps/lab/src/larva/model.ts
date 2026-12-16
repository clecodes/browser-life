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
  sky,
  water,
  type Point,
} from "../tidepool/water.ts";
import { applyImplicitQuadDrag } from "../propel/model.ts";
import {
  buildBodyGeometry,
  mixSum,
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
  evalPlumePolicy,
  getLightShafts,
  makeFounderPolicy,
  type SensorReading,
} from "../plume/model.ts";

export interface LightShaft { x: number; z: number; sigma: number; }

export type LarvaMode = "evolve" | "uniform_world" | "no_ontogeny" | "age_only";
export type LifeStage = "larva" | "remodeling" | "adult";
export type MoteSource = "waste" | "carcass" | "feed";
export type FoodOrigin = "photo" | "leaf" | "prey" | "detritus";

export const MIN_MASS = 3;
export const FLOOR_Y = 58;
export const BASAL_REFUGE = 12;
export const TISSUE_BUILD_COST = 14;
export const CATABOLISM_RETURN = 9;
export const CARCASS_ENERGY = 9;
export const DIV_ENERGY_COST = 10;
export const HANDLING_COOLDOWN = 6;
export const DIGESTION_PERIOD = 3;
export const Q_LIGHT = 115;
export const MAX_LARVA_AGE = 1440; // 1.5 days pelagic settlement timeout
export const STORM_PERIOD = 960;   // 1 day between localized benthic disturbance discs
export const STORM_RADIUS = 680;

export interface GutItem {
  energy: number;
  refractory: number;
  origin: "leaf" | "prey" | "detritus";
  tp: number;
}

export interface Site extends Point {
  id: number;
  col: number;
  mass: number;
  capacity: number;
  height: number;
  energy: number;
}

export interface Mote extends Point {
  id: number;
  source: MoteSource;
  born: number;
  settled: number;
  energy: number;
  refractory: number;
  tp: number;
}

export interface LarvaGenome extends MorphGenome {
  jax: TissueMix;      // Larval axial tissue mix (sums to 8)
  jlat: TissueMix;     // Larval lateral tissue mix (sums to 8)
  cueThr: number;      // 0..7 local irradiance threshold (field.light[ci] >= cueThr * 24)
  minAge: number;      // 1..15 minimum pelagic age in 24-tick units
  whiskerLen: number;  // 0..5
  eyeSize: number;     // 0..5
  w: number[];         // 14 sensory-motor weights
}

export interface LarvaBody extends Point {
  id: number;
  parentId: number;
  founderId: number;
  generation: number;
  born: number;
  mass: number;
  energy: number;
  gut: GutItem[];
  genome: LarvaGenome;
  stage: LifeStage;
  remodelLeft: number;
  remodelTotal: number;
  settledAt: number;
  settledLight: number;
  geom: BodyGeometry;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  vyaw: number;
  vpitch: number;
  cycleTick: number;
  stroking: boolean;
  strokeForce: number;
  normalLoad: number;
  tractionForce: number;
  cooldown: number;
  digestTick: number;
  lastMeal: number;
  lastFood: { id: number; x: number; y: number; z: number; origin: FoodOrigin } | null;
  meals: number;
  tp: number;
  photoAcc: number;
  lastSensor: SensorReading;
}

export interface StormEvent {
  t: number;
  x: number;
  z: number;
  r: number;
  killed: number;
}

export interface LarvaOptions {
  mode?: LarvaMode;
  founderGenomes?: LarvaGenome[];
  mutationOff?: boolean;
  forcedPlan?: "normal" | "swapped" | "adult_only";
}

const round = Math.round;
const { cos, sin: msin, hypot, abs, max, min, PI, floor, exp } = Math;
const margin = round(W * 0.065);
const originTick = 174;

type TKey = keyof TissueMix;
const T_PAIRS: ReadonlyArray<readonly [TKey, TKey]> = [
  ["photo", "jaw"], ["photo", "gut"], ["photo", "fin"], ["photo", "vac"],
  ["jaw", "gut"], ["jaw", "fin"], ["jaw", "vac"],
  ["gut", "fin"], ["gut", "vac"], ["fin", "vac"],
];

export function metaDistance(g: LarvaGenome): number {
  const keys: TKey[] = ["photo", "jaw", "gut", "fin", "vac"];
  let d = 0;
  for (const k of keys) d += abs(g.jax[k] - g.ax[k]) + abs(g.jlat[k] - g.lat[k]);
  return d; // Always an even integer in 0..32
}

export function dispersalShift(g: LarvaGenome): number {
  return (g.jax.vac + g.jlat.vac + g.jax.fin + g.jlat.fin) - (g.ax.vac + g.lat.vac + g.ax.fin + g.lat.fin);
}

export function productionShift(g: LarvaGenome): number {
  return (g.ax.photo + g.lat.photo) - (g.jax.photo + g.jlat.photo);
}

export const FOUNDER_LARVA_GENOME: LarvaGenome = {
  budN: 2,
  angle: 4,
  aspect: 4,
  axialBias: 3,
  ax: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
  lat: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
  // Identical to adult at start -> initial Δ = 0!
  jax: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
  jlat: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
  cueThr: 2,
  minAge: 3,
  duty: 5,
  divMass: 14,
  whiskerLen: 2,
  eyeSize: 2,
  w: makeFounderPolicy(),
};

export function cloneLarvaGenome(g: LarvaGenome): LarvaGenome {
  return {
    ...g,
    ax: { ...g.ax }, lat: { ...g.lat },
    jax: { ...g.jax }, jlat: { ...g.jlat },
    w: [...g.w],
  };
}

export function validateLarvaGenome(g: LarvaGenome): boolean {
  return (
    Number.isInteger(g.budN) && g.budN >= 0 && g.budN <= 4 &&
    Number.isInteger(g.angle) && g.angle >= 0 && g.angle <= 7 &&
    Number.isInteger(g.aspect) && g.aspect >= 1 && g.aspect <= 8 &&
    Number.isInteger(g.axialBias) && g.axialBias >= 0 && g.axialBias <= 7 &&
    mixSum(g.ax) === 8 && mixSum(g.lat) === 8 &&
    mixSum(g.jax) === 8 && mixSum(g.jlat) === 8 &&
    Number.isInteger(g.cueThr) && g.cueThr >= 0 && g.cueThr <= 7 &&
    Number.isInteger(g.minAge) && g.minAge >= 1 && g.minAge <= 15 &&
    Number.isInteger(g.duty) && g.duty >= 1 && g.duty <= 8 &&
    Number.isInteger(g.divMass) && g.divMass >= 10 && g.divMass <= 20 &&
    Number.isInteger(g.whiskerLen) && g.whiskerLen >= 0 && g.whiskerLen <= 5 &&
    Number.isInteger(g.eyeSize) && g.eyeSize >= 0 && g.eyeSize <= 5 &&
    Array.isArray(g.w) && g.w.length === POLICY_LEN
  );
}

function activeMorphGenome(g: LarvaGenome, stage: LifeStage, mode: LarvaMode, forcedPlan?: "normal" | "swapped" | "adult_only"): MorphGenome {
  if (mode === "no_ontogeny" || forcedPlan === "adult_only") return g;
  const useLarval = forcedPlan === "swapped" ? stage === "adult" : stage !== "adult";
  if (!useLarval) return g;
  return { ...g, ax: g.jax, lat: g.jlat };
}

function mutateMix(m: TissueMix, draw: number): TissueMix {
  const out: TissueMix = { ...m };
  const pair = T_PAIRS[draw % T_PAIRS.length];
  const dir = ((draw >>> 4) & 1) ? 1 : -1;
  const src = dir > 0 ? pair[0] : pair[1];
  const dst = dir > 0 ? pair[1] : pair[0];
  if (out[src] > 0) { out[src]--; out[dst]++; }
  return out;
}

function mutateLarvaGenome(parent: LarvaGenome, seed: number, tick: number, childId: number, mutationOff: boolean): LarvaGenome {
  const g = cloneLarvaGenome(parent);
  if (mutationOff) return g;
  const r1 = key(seed, tick, childId * 131 + 7);
  const r2 = key(seed, tick, childId * 257 + 19);
  const r3 = key(seed, tick, childId * 521 + 43);
  const r4 = key(seed, tick, childId * 1031 + 71);
  if ((r1 & 7) < 3) g.ax = mutateMix(g.ax, r1 >>> 3);
  if ((r2 & 7) < 3) g.lat = mutateMix(g.lat, r2 >>> 3);
  if ((r4 & 7) < 3) g.jax = mutateMix(g.jax, r4 >>> 3);
  if (((r4 >>> 9) & 7) < 3) g.jlat = mutateMix(g.jlat, r4 >>> 12);
  if (((r1 >>> 12) & 7) < 2) g.budN = clip(g.budN + (((r1 >>> 15) & 1) ? 1 : -1), 0, 4);
  if (((r2 >>> 12) & 7) < 2) g.angle = clip(g.angle + (((r2 >>> 15) & 1) ? 1 : -1), 0, 7);
  if (((r1 >>> 18) & 7) < 2) g.aspect = clip(g.aspect + (((r1 >>> 21) & 1) ? 1 : -1), 1, 8);
  if (((r2 >>> 18) & 7) < 2) g.axialBias = clip(g.axialBias + (((r2 >>> 21) & 1) ? 1 : -1), 0, 7);
  if (((r3 & 7) < 2)) g.duty = clip(g.duty + (((r3 >>> 3) & 1) ? 1 : -1), 1, 8);
  if (((r3 >>> 6) & 7) < 2) g.divMass = clip(g.divMass + (((r3 >>> 9) & 1) ? 1 : -1), 10, 20);
  if (((r3 >>> 12) & 7) < 2) g.whiskerLen = clip(g.whiskerLen + (((r3 >>> 15) & 1) ? 1 : -1), 0, 5);
  if (((r3 >>> 18) & 7) < 2) g.eyeSize = clip(g.eyeSize + (((r3 >>> 21) & 1) ? 1 : -1), 0, 5);
  if (((r4 >>> 19) & 7) < 2) g.cueThr = clip(g.cueThr + (((r4 >>> 22) & 1) ? 1 : -1), 0, 7);
  if (((r4 >>> 24) & 7) < 2) g.minAge = clip(g.minAge + (((r4 >>> 27) & 1) ? 1 : -1), 1, 15);
  for (let i = 0; i < POLICY_LEN; i++) {
    const rw = key(seed, tick, childId * 719 + i * 37 + 11);
    if ((rw & 7) === 0) {
      const step = (((rw >>> 3) & 255) / 127.5 - 1) * 0.75;
      g.w[i] = clip(g.w[i] + step, -4, 4);
    }
  }
  return g;
}

function wrapAngle(a: number): number {
  let out = a;
  while (out > PI) out -= 2 * PI;
  while (out < -PI) out += 2 * PI;
  return out;
}

function receptorNoise(seed: number, t: number, salt: number, sigma: number): number {
  const u1 = ((key(seed, t, salt) & 1023) + 0.5) / 1024;
  const u2 = ((key(seed, t, salt + 7919) & 1023) + 0.5) / 1024;
  return (u1 + u2 - 1) * sigma * 2.45;
}

/**
 * Exact integer photon-budget column apportionment.
 * Guarantees Σ colPhotons[c] === sunBase * X * Z IDENTICALLY across patchy and uniform modes!
 */
export function apportionColumnPhotons(sunBase: number, shafts: LightShaft[], uniform: boolean, out: Int32Array): number {
  const totalPhotons = sunBase * X * Z;
  if (uniform || totalPhotons === 0) {
    out.fill(sunBase);
    return totalPhotons;
  }
  const nCols = X * Z;
  const raw = new Float64Array(nCols);
  let sumW = 0;
  for (let z = 0; z < Z; z++) {
    const pz = z * 512 + 256;
    for (let x = 0; x < X; x++) {
      const px = x * 512 + 256;
      // Sharp sunlit oasis patches on dark sediment background
      let w = 0.08;
      for (let k = 0; k < shafts.length; k++) {
        const s = shafts[k];
        const dx = px - s.x, dz = pz - s.z;
        const r2 = s.sigma * s.sigma * 0.72;
        w += 2.8 * exp(-(dx * dx + dz * dz) / (2 * r2));
      }
      const c = x + X * z;
      raw[c] = w;
      sumW += w;
    }
  }
  const rem = new Float64Array(nCols);
  let assigned = 0;
  for (let c = 0; c < nCols; c++) {
    const exact = (totalPhotons * raw[c]) / sumW;
    const fl = floor(exact);
    out[c] = fl;
    rem[c] = exact - fl;
    assigned += fl;
  }
  const leftover = totalPhotons - assigned;
  if (leftover > 0) {
    const order = new Int32Array(nCols);
    for (let c = 0; c < nCols; c++) order[c] = c;
    order.sort((a, b) => rem[b] - rem[a] || a - b);
    for (let i = 0; i < leftover; i++) out[order[i]]++;
  }
  return totalPhotons;
}

export function larva(seed: number, options: LarvaOptions = {}) {
  const mode: LarvaMode = options.mode ?? "evolve";
  const mutationOff = options.mutationOff ?? false;
  const forcedPlan = options.forcedPlan;
  const isUniform = mode === "uniform_world";

  let t = 0;
  let nextId = 1;
  const field = water();
  let nutrient = new Int32Array(N);
  let nutrientNext = new Int32Array(N);
  const bedSediment = new Int32Array(X * Z);
  const colPhotons = new Int32Array(X * Z);
  const siteMassGrid = new Int32Array(N);
  const sites: Site[] = [];
  const bodies: LarvaBody[] = [];
  const snow: Mote[] = [];
  const recentStorms: StormEvent[] = [];

  const cellHead = new Int32Array(N);
  let moteNext = new Int32Array(2048);
  const bodyHead = new Int32Array(N);
  let bodyNext = new Int32Array(1024);

  const emitHead = new Int32Array(N);
  let emitX = new Float32Array(2048);
  let emitY = new Float32Array(2048);
  let emitZ = new Float32Array(2048);
  let emitQ = new Float32Array(2048);
  let emitNext = new Int32Array(2048);
  let emitCount = 0;

  let births = 0;
  let deaths = 0;
  let larvaTimeoutDeaths = 0;
  let stormDeaths = 0;
  let predationBites = 0;
  let totalMeals = 0;
  let maxGeneration = 0;
  let metaStarted = 0;
  let metaCompleted = 0;
  let metaEnergySpent = 0;
  let settledLightSum = 0;
  let settledLightCount = 0;
  let lastTotalPhotons = 0;

  function tip(s: Site) { s.height = min(H - 220, round(150 + s.mass * 16)); }

  for (let i = 0; i < 24; i++) {
    const x = round(margin + ((i + 0.5) / 24) * (W - 2 * margin) + ((key(seed, 1, i) & 255) - 128) * 1.1);
    const z = round(260 + (((key(seed, 2, i) & 1023) / 1023) * (L - 520)));
    const sx = clip(x, margin, W - margin);
    const sz = clip(z, 220, L - 220);
    const col = clip(sx >> 9, 0, X - 1) + X * clip(sz >> 9, 0, Z - 1);
    const mass = 36 + (key(seed, 3, i) % 14);
    const s: Site = { id: nextId++, x: sx, y: FLOOR_Y, z: sz, col, mass, capacity: 72, height: 320, energy: 14 };
    tip(s);
    sites.push(s);
  }
  for (let c = 0; c < X * Z; c++) bedSediment[c] = 10;
  for (let i = 0; i < N; i++) nutrient[i] = 3;

  const initN = options.founderGenomes?.length ?? 64;
  for (let i = 0; i < initN; i++) {
    const g = options.founderGenomes ? cloneLarvaGenome(options.founderGenomes[i]) : cloneLarvaGenome(FOUNDER_LARVA_GENOME);
    const x = clip(round(margin + ((i + 0.5) / initN) * (W - 2 * margin)), margin, W - margin);
    const z = clip(round(320 + ((key(seed, 4, i) & 1023) / 1023) * (L - 640)), 220, L - 220);
    // Start half as settled adults on the bed (so day-1 reproduction seeds pelagic larvae immediately) and half as pelagic larvae!
    const startAdult = (i & 1) === 0;
    const stage: LifeStage = startAdult ? "adult" : "larva";
    const y = startAdult ? FLOOR_Y : clip(round(H * 0.42 + ((key(seed, 5, i) & 511) - 256)), FLOOR_Y + 80, H - 200);
    const yaw = (((key(seed, 6, i) & 1023) / 1023) * 2 - 1) * PI;
    const mass = startAdult ? 10 : 7;
    const id = nextId++;
    bodies.push({
      id, parentId: 0, founderId: id, generation: 0, born: 0,
      x, y, z, mass, energy: 92, gut: [],
      genome: g, stage, remodelLeft: 0, remodelTotal: 0,
      settledAt: startAdult ? 0 : -1, settledLight: 0,
      geom: buildBodyGeometry(activeMorphGenome(g, stage, mode, forcedPlan), mass),
      vx: 0, vy: 0, vz: 0, yaw, pitch: 0, vyaw: 0, vpitch: 0,
      cycleTick: i & 7, stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
      cooldown: 0, digestTick: 0, lastMeal: -1, lastFood: null, meals: 0,
      tp: 1.4, photoAcc: 0,
      lastSensor: { chemoLR: 0, chemoUD: 0, chemoSum: 0, lightLR: 0, lightUD: 0, lightSum: 0 },
    });
  }

  function matter(): number {
    let total = 0;
    for (let i = 0; i < N; i++) total += nutrient[i];
    for (let c = 0; c < X * Z; c++) total += bedSediment[c];
    for (let i = 0; i < sites.length; i++) total += sites[i].mass;
    total += snow.length;
    for (let i = 0; i < bodies.length; i++) total += bodies[i].mass + bodies[i].gut.length;
    return total;
  }
  const TOTAL_MATTER = matter();

  function refreshWater() {
    siteMassGrid.fill(0);
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      const topY = min(Y - 1, s.height >> 9);
      const sx = clip(s.x >> 9, 0, X - 1), sz = clip(s.z >> 9, 0, Z - 1);
      for (let y = 0; y <= topY; y++) siteMassGrid[sx + X * (sz + Z * y)] += round(s.mass / (topY + 1));
    }
    currents(field, t + originTick, "ocean");
  }
  refreshWater();

  function scatter(x: number, y: number, z: number, count: number, source: MoteSource, energy: number, refractory: number, tp: number) {
    for (let i = 0; i < count; i++) {
      const id = nextId++;
      const ox = ((key(seed, t, id * 7 + 1) & 127) - 64);
      const oy = ((key(seed, t, id * 7 + 2) & 63) - 32);
      const oz = ((key(seed, t, id * 7 + 3) & 127) - 64);
      snow.push({
        id, source, born: t, settled: -1,
        x: clip(round(x + ox), margin, W - margin),
        y: clip(round(y + oy), FLOOR_Y, H - 180),
        z: clip(round(z + oz), 140, L - 140),
        energy, refractory, tp,
      });
    }
  }

  function expelExcessGut(b: LarvaBody, newCap: number) {
    while (b.gut.length > newCap) {
      const item = b.gut.pop()!;
      scatter(b.x, b.y, b.z, 1, "waste", max(1, round(item.energy * 0.5)), item.refractory, item.tp);
    }
  }

  function stepDisturbanceStorms() {
    if (t === 0 || t % STORM_PERIOD !== 0) return;
    const pStorm = (PI * STORM_RADIUS * STORM_RADIUS) / (W * L);
    const sx = clip(round(margin + ((key(seed, t, 8801) & 1023) / 1023) * (W - 2 * margin)), margin, W - margin);
    const sz = clip(round(220 + ((key(seed, t, 8803) & 1023) / 1023) * (L - 440)), 220, L - 220);
    const r2 = STORM_RADIUS * STORM_RADIUS;
    let killed = 0;
    const survivors: LarvaBody[] = [];
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      let hit = false;
      if (b.stage !== "larva") {
        if (isUniform) {
          hit = ((key(seed, t, b.id * 911 + 17) & 4095) / 4096) < pStorm;
        } else {
          const dx = b.x - sx, dz = b.z - sz;
          hit = dx * dx + dz * dz <= r2;
        }
      }
      if (hit) {
        killed++;
        stormDeaths++;
        deaths++;
        if (b.mass > 0) scatter(b.x, b.y, b.z, b.mass, "carcass", CARCASS_ENERGY, 2, b.tp);
        for (const item of b.gut) scatter(b.x, b.y, b.z, 1, "waste", item.energy, item.refractory, item.tp);
      } else {
        survivors.push(b);
      }
    }
    bodies.length = 0;
    for (let i = 0; i < survivors.length; i++) bodies.push(survivors[i]);
    if (!isUniform) {
      recentStorms.push({ t, x: sx, z: sz, r: STORM_RADIUS, killed });
      if (recentStorms.length > 6) recentStorms.shift();
    }
  }

  function stepNutrients() {
    for (let c = 0; c < X * Z; c++) {
      const sed = bedSediment[c];
      if (sed > 0 && ((key(seed, t, 7001 + c) & 63) < min(16, sed))) {
        bedSediment[c]--;
        nutrient[c]++;
      }
    }
    nutrientNext.fill(0);
    for (let y = 0; y < Y; y++) {
      for (let z = 0; z < Z; z++) {
        for (let x = 0; x < X; x++) {
          const i = x + X * (z + Z * y);
          const n = nutrient[i];
          if (n <= 0) continue;
          const u = field.u[i], v = field.v[i], w = field.w[i];
          const wXp = x + 1 < X ? 6 + max(0, round(u * 0.45)) : 0;
          const wXm = x > 0 ? 6 + max(0, round(-u * 0.45)) : 0;
          const wYp = y + 1 < Y ? 5 + max(0, round(v * 0.45)) : 0;
          const wYm = y > 0 ? 5 + max(0, round(-v * 0.45)) : 0;
          const wZp = z + 1 < Z ? 6 + max(0, round(w * 0.45)) : 0;
          const wZm = z > 0 ? 6 + max(0, round(-w * 0.45)) : 0;
          const outSum = wXp + wXm + wYp + wYm + wZp + wZm;
          const Q = 128;
          const stay = max(16, Q - outSum);
          const tot = stay + outSum;
          const idxs = [i, i + 1, i - 1, i + X * Z, i - X * Z, i + X, i - X];
          const wts = [stay, wXp, wXm, wYp, wYm, wZp, wZm];
          let assigned = 0;
          let remNum = 0;
          const rems = [0, 0, 0, 0, 0, 0, 0];
          for (let k = 0; k < 7; k++) {
            const num = n * wts[k];
            const q = floor(num / tot);
            nutrientNext[idxs[k]] += q;
            assigned += q;
            rems[k] = num - q * tot;
            remNum += rems[k];
          }
          let left = n - assigned;
          for (let m = 0; m < left && remNum > 0; m++) {
            let pick = key(seed, t, i * 19 + m * 7 + 3) % remNum;
            for (let k = 0; k < 7; k++) {
              if (rems[k] <= 0) continue;
              if (pick < rems[k]) { nutrientNext[idxs[k]]++; break; }
              pick -= rems[k];
            }
          }
        }
      }
    }
    const tmp = nutrient; nutrient = nutrientNext; nutrientNext = tmp;
  }

  function stepPhotonsAndAutotrophy(sunBase: number, shafts: LightShaft[]) {
    lastTotalPhotons = apportionColumnPhotons(sunBase, shafts, isUniform, colPhotons);
    const cellSites: Site[][] = Array.from({ length: N }, () => []);
    const cellBodies: LarvaBody[][] = Array.from({ length: N }, () => []);
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      const topY = min(Y - 1, s.height >> 9);
      const sx = clip(s.x >> 9, 0, X - 1), sz = clip(s.z >> 9, 0, Z - 1);
      for (let y = 0; y <= topY; y++) cellSites[sx + X * (sz + Z * y)].push(s);
    }
    for (let i = 0; i < bodies.length; i++) cellBodies[cell(bodies[i])].push(bodies[i]);

    for (let z = 0; z < Z; z++) {
      for (let x = 0; x < X; x++) {
        let I = colPhotons[x + X * z];
        for (let y = Y - 1; y >= 0; y--) {
          const ci = x + X * (z + Z * y);
          field.light[ci] = clip(I, 0, 255);
          if (I <= 0) continue;
          const sList = cellSites[ci], bList = cellBodies[ci];
          let areaPhoto = 0, areaArmor = 0;
          for (let k = 0; k < sList.length; k++) areaPhoto += max(1, round(sList[k].mass * 0.45));
          for (let k = 0; k < bList.length; k++) {
            const b = bList[k];
            // Pelagic larvae get reduced diffuse light gain vs anchored benthic adults on sunlit oases
            const stageLightScale = b.stage === "adult" ? 1.15 : 0.42;
            areaPhoto += round(b.geom.photoAreaTop * 1.15 * stageLightScale);
            areaArmor += round(b.geom.frontalDrag * 0.45);
          }
          const areaTotal = areaPhoto + areaArmor;
          if (areaTotal <= 0) continue;
          const num = I * areaTotal;
          const den = areaTotal + Q_LIGHT;
          let absorbed = floor(num / den);
          if ((key(seed, t, ci * 31 + 11) % den) < (num % den)) absorbed++;
          I -= absorbed;
          if (absorbed <= 0 || areaPhoto <= 0) continue;
          const prodAbs = floor((absorbed * areaPhoto) / areaTotal);
          if (prodAbs <= 0) continue;
          for (let k = 0; k < sList.length; k++) {
            const s = sList[k];
            const share = (prodAbs * max(1, round(s.mass * 0.45))) / areaPhoto;
            s.energy = min(40, s.energy + share * 0.50);
          }
          for (let k = 0; k < bList.length; k++) {
            const b = bList[k];
            const stageLightScale = b.stage === "adult" ? 1.15 : 0.42;
            const a = round(b.geom.photoAreaTop * 1.15 * stageLightScale);
            if (a <= 0) continue;
            const share = (prodAbs * a) / areaPhoto;
            const gain = share * 0.96;
            b.energy = min(78 + b.mass * 10, b.energy + gain);
            b.photoAcc += gain;
            if (b.photoAcc >= 14) {
              b.photoAcc -= 14;
              const alpha = 0.08;
              b.tp = b.tp * (1 - alpha) + 1.0 * alpha;
              if (b.stage === "adult" && b.mass < 24 && nutrient[ci] > 0 && b.energy >= TISSUE_BUILD_COST + 10) {
                nutrient[ci]--; b.mass++; b.energy -= TISSUE_BUILD_COST;
                b.geom = buildBodyGeometry(activeMorphGenome(b.genome, b.stage, mode, forcedPlan), b.mass);
              }
            }
          }
        }
      }
    }

    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      if (s.mass < s.capacity && s.energy >= 11) {
        const ci = cell(s);
        if (nutrient[ci] > 0) { nutrient[ci]--; s.mass++; s.energy -= 11; tip(s); }
        else if (bedSediment[s.col] > 0) { bedSediment[s.col]--; s.mass++; s.energy -= 11; tip(s); }
      }
    }
  }

  function stepSnow() {
    let kept = 0;
    for (let i = 0; i < snow.length; i++) {
      const p = snow[i];
      const ci = cell(p);
      const sink = p.source === "carcass" ? 8 : 5;
      p.x = clip(round(p.x + field.u[ci] * 0.25), margin, W - margin);
      p.y = clip(round(p.y + field.v[ci] * 0.20 - sink), FLOOR_Y, H - 180);
      p.z = clip(round(p.z + field.w[ci] * 0.25), 140, L - 140);
      if (p.y <= FLOOR_Y) {
        if (p.settled < 0) p.settled = t;
        else if (t - p.settled >= 96) { bedSediment[clip(p.x >> 9, 0, X - 1) + X * clip(p.z >> 9, 0, Z - 1)]++; continue; }
      } else p.settled = -1;
      snow[kept++] = p;
    }
    snow.length = kept;
  }

  function rebuildSpatialHashes() {
    cellHead.fill(-1);
    if (snow.length > moteNext.length) moteNext = new Int32Array(snow.length * 2);
    for (let i = 0; i < snow.length; i++) { const ci = cell(snow[i]); moteNext[i] = cellHead[ci]; cellHead[ci] = i; }
    bodyHead.fill(-1);
    if (bodies.length > bodyNext.length) bodyNext = new Int32Array(bodies.length * 2);
    for (let i = 0; i < bodies.length; i++) { const ci = cell(bodies[i]); bodyNext[i] = bodyHead[ci]; bodyHead[ci] = i; }
  }

  function rebuildEmitterField() {
    emitHead.fill(-1);
    emitCount = 0;
    const needed = snow.length + sites.length + bodies.length + 16;
    if (needed > emitX.length) {
      const cap = needed * 2;
      emitX = new Float32Array(cap); emitY = new Float32Array(cap); emitZ = new Float32Array(cap);
      emitQ = new Float32Array(cap); emitNext = new Int32Array(cap);
    }
    const push = (x: number, y: number, z: number, q: number) => {
      const idx = emitCount++;
      emitX[idx] = x; emitY[idx] = y; emitZ[idx] = z; emitQ[idx] = q;
      const ci = clip(x >> 9, 0, X - 1) + X * (clip(z >> 9, 0, Z - 1) + Z * clip(y >> 9, 0, Y - 1));
      emitNext[idx] = emitHead[ci];
      emitHead[ci] = idx;
    };
    for (let i = 0; i < snow.length; i++) { const m = snow[i]; push(m.x, m.y, m.z, m.source === "carcass" ? 1.0 : 0.35); }
    for (let i = 0; i < sites.length; i++) { const s = sites[i]; if (s.mass > BASAL_REFUGE) push(s.x, s.y + s.height * 0.5, s.z, 0.55); }
    for (let i = 0; i < bodies.length; i++) { const b = bodies[i]; push(b.x, b.y, b.z, 0.45); }
  }

  function sampleChem(px: number, py: number, pz: number): number {
    const cx = clip(px >> 9, 0, X - 1), cy = clip(py >> 9, 0, Y - 1), cz = clip(pz >> 9, 0, Z - 1);
    const x0 = max(0, cx - 1), x1 = min(X - 1, cx + 1);
    const y0 = max(0, cy - 1), y1 = min(Y - 1, cy + 1);
    const z0 = max(0, cz - 1), z1 = min(Z - 1, cz + 1);
    let sum = 0;
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        const base = X * (z + Z * y);
        for (let x = x0; x <= x1; x++) {
          let ei = emitHead[x + base];
          while (ei !== -1) {
            const dx = px - emitX[ei], dy = py - emitY[ei], dz = pz - emitZ[ei];
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 < R_CHEM_SQ) { const u = 1 - d2 / R_CHEM_SQ; sum += emitQ[ei] * u * u; }
            ei = emitNext[ei];
          }
        }
      }
    }
    return sum;
  }

  function sampleLocalLight(px: number, py: number, pz: number): number {
    const cx = clip(px >> 9, 0, X - 1), cy = clip(py >> 9, 0, Y - 1), cz = clip(pz >> 9, 0, Z - 1);
    return field.light[cx + X * (cz + Z * cy)] / 100;
  }

  function gutTotalOf(g: MorphGenome): number { return g.ax.gut + g.lat.gut; }
  function jawTotalOf(g: MorphGenome): number { return g.ax.jaw + g.lat.jaw; }
  function gutCapOf(mass: number, g: MorphGenome): number { return 2 + floor((mass * gutTotalOf(g)) / 24); }

  function tryMouthContactFeed(b: LarvaBody, mg: MorphGenome, mx: number, my: number, mz: number): boolean {
    if (b.stage === "remodeling" || b.cooldown > 0 || b.gut.length >= gutCapOf(b.mass, mg)) return false;
    const reach = 74 + b.geom.reach * 1.15;
    const reach2 = reach * reach;
    const jTot = jawTotalOf(mg);
    const jawForce = jTot * jTot * b.geom.jawCrushFactor;
    const mouthCell = clip(mx >> 9, 0, X - 1) + X * (clip(mz >> 9, 0, Z - 1) + Z * clip(my >> 9, 0, Y - 1));

    if (jawForce >= 12) {
      let bi = bodyHead[mouthCell];
      while (bi !== -1) {
        const prey = bodies[bi];
        if (prey.id !== b.id && prey.mass >= MIN_MASS + 1 && dist2({ x: mx, y: my, z: mz }, prey) <= reach2) {
          const pTough = prey.geom.toughness * (1 + prey.mass * 0.08);
          const pBite = clip((jawForce - pTough * 0.48) / (jawForce + pTough * 0.72), 0.06, 0.85);
          b.cooldown = HANDLING_COOLDOWN + 2;
          if ((key(seed, t, b.id * 97 + prey.id) & 1023) < pBite * 1024) {
            prey.mass--;
            const preyMg = activeMorphGenome(prey.genome, prey.stage, mode, forcedPlan);
            prey.geom = buildBodyGeometry(preyMg, prey.mass);
            expelExcessGut(prey, gutCapOf(prey.mass, preyMg));
            b.gut.push({ energy: 15, refractory: 3, origin: "prey", tp: prey.tp });
            b.lastMeal = t; b.lastFood = { id: prey.id, x: prey.x, y: prey.y, z: prey.z, origin: "prey" };
            b.meals++; totalMeals++; predationBites++;
            return true;
          }
          return false;
        }
        bi = bodyNext[bi];
      }
    }

    if (jawForce >= 7) {
      for (let i = 0; i < sites.length; i++) {
        const s = sites[i];
        if (s.mass > BASAL_REFUGE && dist2({ x: mx, y: my, z: mz }, s) <= reach2) {
          const pShear = clip(jawForce / (jawForce + 18), 0.12, 0.85);
          b.cooldown = HANDLING_COOLDOWN;
          if ((key(seed, t, b.id * 71 + s.id) & 1023) < pShear * 1024) {
            s.mass--; tip(s);
            b.gut.push({ energy: 16, refractory: 5, origin: "leaf", tp: 1.0 });
            b.lastMeal = t; b.lastFood = { id: s.id, x: s.x, y: s.y, z: s.z, origin: "leaf" };
            b.meals++; totalMeals++;
            return true;
          }
          return false;
        }
      }
    }

    let mi = cellHead[mouthCell];
    while (mi !== -1) {
      const m = snow[mi];
      if (m.energy >= 0 && dist2({ x: mx, y: my, z: mz }, m) <= reach2) {
        const pCatch = clip(0.28 + gutTotalOf(mg) * 0.06 + jTot * 0.03, 0.25, 0.9);
        b.cooldown = HANDLING_COOLDOWN - 2;
        if ((key(seed, t, b.id * 53 + m.id) & 1023) < pCatch * 1024) {
          b.gut.push({ energy: m.energy, refractory: m.refractory, origin: "detritus", tp: m.tp });
          b.lastMeal = t; b.lastFood = { id: m.id, x: m.x, y: m.y, z: m.z, origin: "detritus" };
          b.meals++; totalMeals++; m.energy = -1;
          return true;
        }
        return false;
      }
      mi = moteNext[mi];
    }
    return false;
  }

  function digest(b: LarvaBody, mg: MorphGenome) {
    if (b.gut.length === 0) return;
    b.digestTick++;
    if (b.digestTick < DIGESTION_PERIOD) return;
    b.digestTick = 0;
    const item = b.gut.shift()!;
    const eff = clip(0.32 + gutTotalOf(mg) * 0.06 - item.refractory * 0.032, 0.14, 0.90);
    const gain = item.energy * eff;
    b.energy = min(78 + b.mass * 10, b.energy + gain);
    const alpha = clip(gain / (gain + 26), 0.04, 0.30);
    b.tp = b.tp * (1 - alpha) + (item.tp + 1.0) * alpha;
    if (b.stage === "adult" && b.mass < 24 && gain >= 4 && b.energy >= TISSUE_BUILD_COST + 14) {
      b.mass++; b.energy -= TISSUE_BUILD_COST;
      b.geom = buildBodyGeometry(mg, b.mass);
    } else {
      nutrient[cell(b)]++;
    }
  }

  function step() {
    t++;
    if ((t & 7) === 0) refreshWater();
    const sSky = sky(t + originTick, "ocean");
    const sunBase = max(0, round(sSky.sun * 0.50));
    const shafts = getLightShafts(t);

    stepDisturbanceStorms();
    stepNutrients();
    stepPhotonsAndAutotrophy(sunBase, shafts);
    stepSnow();
    rebuildSpatialHashes();
    rebuildEmitterField();

    const nBodies = bodies.length;
    const nextState = new Array<{
      x: number; y: number; z: number;
      vx: number; vy: number; vz: number;
      yaw: number; pitch: number; vyaw: number; vpitch: number;
      stroking: boolean; strokeForce: number; normalLoad: number; tractionForce: number;
      locoBurn: number;
    }>(nBodies);

    for (let i = 0; i < nBodies; i++) {
      const b = bodies[i];
      if (b.cooldown > 0) b.cooldown--;
      const mg = activeMorphGenome(b.genome, b.stage, mode, forcedPlan);
      const geom = b.geom;
      const ci = cell(b);

      // 1. Check zero-oracle settlement cue for pelagic larvae
      const age = t - b.born;
      if (b.stage === "larva" && age >= b.genome.minAge * 24 && b.y <= FLOOR_Y + 52) {
        const localLight = field.light[ci];
        const lightOk = mode === "age_only" ? true : localLight >= b.genome.cueThr * 24;
        const rCost = (mode === "no_ontogeny" || forcedPlan === "adult_only") ? 0 : metaDistance(b.genome);
        if (lightOk && b.energy >= rCost + 18) {
          b.energy -= rCost; // Upfront non-refundable integer debit!
          metaEnergySpent += rCost;
          metaStarted++;
          b.stage = "remodeling";
          b.remodelTotal = 6 + (rCost >> 1);
          b.remodelLeft = b.remodelTotal;
          b.settledAt = t;
          b.settledLight = localLight;
          settledLightSum += localLight;
          settledLightCount++;
        }
      } else if (b.stage === "remodeling") {
        b.remodelLeft--;
        if (b.remodelLeft <= 0) {
          b.stage = "adult";
          b.remodelLeft = 0;
          metaCompleted++;
          const adultMg = activeMorphGenome(b.genome, "adult", mode, forcedPlan);
          b.geom = buildBodyGeometry(adultMg, b.mass);
          expelExcessGut(b, gutCapOf(b.mass, adultMg));
        }
      }

      // 2. Settled adults & remodeling pupae are anchored benthic sessile bodies!
      if (b.stage !== "larva") {
        const cosY = cos(b.yaw), sinY = msin(b.yaw);
        const mx = b.x + cosY * (geom.reach * 0.72);
        const mz = b.z + sinY * (geom.reach * 0.72);
        const curMg = activeMorphGenome(b.genome, b.stage, mode, forcedPlan);
        if (b.stage === "adult") tryMouthContactFeed(b, curMg, mx, FLOOR_Y + 14, mz);
        const organMaint = (b.genome.whiskerLen * 0.008 + b.genome.eyeSize * 0.007) * 0.35;
        // Sessile adult pays modest holdfast drag penalty if it wastes mass on buoyant vac or big fin!
        const wasteFinVac = (curMg.ax.vac + curMg.lat.vac + curMg.ax.fin + curMg.lat.fin) * 0.012;
        nextState[i] = {
          x: b.x, y: FLOOR_Y, z: b.z,
          vx: 0, vy: 0, vz: 0,
          yaw: wrapAngle(b.yaw + 0.04), pitch: 0, vyaw: 0, vpitch: 0,
          stroking: false, strokeForce: 0, normalLoad: 12, tractionForce: 0,
          locoBurn: organMaint + wasteFinVac,
        };
        continue;
      }

      // 3. Pelagic larva: full zero-oracle sub-cell sensing & embodied propulsion
      const cosY = cos(b.yaw), sinY = msin(b.yaw);
      const cosP = cos(b.pitch), sinP = msin(b.pitch);
      const fx = cosP * cosY, fy = sinP, fz = cosP * sinY;
      const lx = -sinY, lz = cosY;
      const wl = 48 + b.genome.whiskerLen * 34;
      const es = 42 + b.genome.eyeSize * 30;
      const cSigma = NOISE_SIGMA / (1 + b.genome.whiskerLen * 0.12);
      const lSigma = NOISE_SIGMA / (1 + b.genome.eyeSize * 0.20);
      const satC = (v: number) => v / (v + K_CHEM);
      const satL = (v: number) => v / (v + K_LIGHT);

      const cN = satC(sampleChem(b.x + fx * wl, b.y + fy * wl, b.z + fz * wl)) + receptorNoise(seed, t, b.id * 11 + 1, cSigma);
      const cL = satC(sampleChem(b.x + lx * wl, b.y, b.z + lz * wl)) + receptorNoise(seed, t, b.id * 11 + 2, cSigma);
      const cR = satC(sampleChem(b.x - lx * wl, b.y, b.z - lz * wl)) + receptorNoise(seed, t, b.id * 11 + 3, cSigma);
      const cU = satC(sampleChem(b.x, b.y + wl, b.z)) + receptorNoise(seed, t, b.id * 11 + 4, cSigma);
      const cD = satC(sampleChem(b.x, b.y - wl, b.z)) + receptorNoise(seed, t, b.id * 11 + 5, cSigma);
      const lL = satL(sampleLocalLight(b.x + lx * es, b.y, b.z + lz * es)) + receptorNoise(seed, t, b.id * 11 + 6, lSigma);
      const lR = satL(sampleLocalLight(b.x - lx * es, b.y, b.z - lz * es)) + receptorNoise(seed, t, b.id * 11 + 7, lSigma);
      const lU = satL(sampleLocalLight(b.x, b.y + es, b.z)) + receptorNoise(seed, t, b.id * 11 + 8, lSigma);
      const lD = satL(sampleLocalLight(b.x, b.y - es, b.z)) + receptorNoise(seed, t, b.id * 11 + 9, lSigma);

      const lN = satL(sampleLocalLight(b.x + fx * es, b.y + fy * es, b.z + fz * es)) + receptorNoise(seed, t, b.id * 11 + 10, lSigma);

      const uCell = field.u[ci] * 0.24, vCell = field.v[ci] * 0.14, wCell = field.w[ci] * 0.24;
      const sensor: SensorReading = {
        chemoLR: cL - cR,
        chemoUD: cU - cD,
        chemoSum: clip(cN, 0, 1),
        lightLR: lL - lR,
        lightUD: lU - lD,
        lightSum: clip(lN, 0, 1),
      };
      b.lastSensor = sensor;

      const mx = b.x + fx * (geom.reach * 0.72), my = b.y + fy * (geom.reach * 0.72), mz = b.z + fz * (geom.reach * 0.72);
      tryMouthContactFeed(b, mg, mx, my, mz);

      const eNorm = clip(b.energy / (78 + b.mass * 10), 0, 1);
      const gNorm = clip(b.gut.length / max(1, gutCapOf(b.mass, mg)), 0, 1);
      const ctrl = evalPlumePolicy(b.genome.w, sensor, eNorm, gNorm);
      const organDrag = 1 + b.genome.whiskerLen * 0.05 + b.genome.eyeSize * 0.04;
      const organMaint = b.genome.whiskerLen * 0.008 + b.genome.eyeSize * 0.007;

      const mEff = b.mass * 1.1 + b.gut.length * 0.45 + 1.8;
      const Irot = max(0.8, geom.rotInertia * 0.9 * organDrag);
      const maxTorque = 0.065 + geom.thrustLever * 0.022;
      const yawTorque = clip(ctrl.yawCmd * maxTorque, -maxTorque, maxTorque);
      const pitchTorque = clip(ctrl.pitchCmd * maxTorque * 0.75, -maxTorque * 0.75, maxTorque * 0.75);
      const newVyaw = clip((b.vyaw + yawTorque / Irot) * 0.78, -0.34, 0.34);
      const newVpitch = clip((b.vpitch + pitchTorque / Irot) * 0.78, -0.24, 0.24);
      const newYaw = wrapAngle(b.yaw + newVyaw);
      const newPitch = clip(b.pitch + newVpitch, -0.82, 0.82);

      const ax = cos(newPitch) * cos(newYaw), ay = msin(newPitch), az = cos(newPitch) * msin(newYaw);
      const duty = b.genome.duty;
      const stroking = b.cycleTick < duty;
      const rawT = stroking ? (ctrl.throttle * (18 + geom.thrustLever * 20) * 8) / duty : 0;

      const waterDensity = 222 - round((b.y / H) * 78) - round((field.heat[ci] - 180) * 0.14);
      const fBuoy = clip((waterDensity - (geom.netDensity + 3 * b.gut.length)) * 0.78, -58, 58);
      const onBed = b.y <= FLOOR_Y + 6;
      const chi = onBed && fBuoy < 0 ? clip(-fBuoy / 36, 0, 1) : 0;
      const tWater = (1 - chi) * rawT;

      const vxPre = b.vx + (tWater * ax) / mEff, vyPre = b.vy + (tWater * ay + fBuoy) / mEff, vzPre = b.vz + (tWater * az) / mEff;
      const activeDragMult = (stroking ? 2.0 : 1.0) * organDrag;
      const ca = 0.0024 * activeDragMult * geom.frontalDrag;
      const cl = 0.0032 * activeDragMult * geom.lateralDrag;
      const [wx1, wy1, wz1] = applyImplicitQuadDrag(vxPre - uCell, vyPre - vCell, vzPre - wCell, ax, ay, az, ca, cl, mEff);
      let nvx = uCell + wx1, nvy = vCell + wy1, nvz = wCell + wz1;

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
      const locoBurn = waterWork + slipLoss + turnWork + organMaint;

      nextState[i] = {
        x: round(nx), y: round(ny), z: round(nz),
        vx: nvx, vy: nvy, vz: nvz,
        yaw: finalYaw, pitch: newPitch, vyaw: newVyaw, vpitch: newVpitch,
        stroking, strokeForce: rawT, normalLoad: 0, tractionForce: 0, locoBurn,
      };
    }

    let keptMotes = 0;
    for (let i = 0; i < snow.length; i++) if (snow[i].energy >= 0) snow[keptMotes++] = snow[i];
    snow.length = keptMotes;

    const alive: LarvaBody[] = [];
    const newborns: LarvaBody[] = [];
    for (let i = 0; i < nBodies; i++) {
      const b = bodies[i], st = nextState[i];
      b.x = st.x; b.y = st.y; b.z = st.z;
      b.vx = st.vx; b.vy = st.vy; b.vz = st.vz;
      b.yaw = st.yaw; b.pitch = st.pitch; b.vyaw = st.vyaw; b.vpitch = st.vpitch;
      b.cycleTick = (b.cycleTick + 1) & 7;
      b.stroking = st.stroking; b.strokeForce = st.strokeForce;
      b.normalLoad = st.normalLoad; b.tractionForce = st.tractionForce;

      const curMg = activeMorphGenome(b.genome, b.stage, mode, forcedPlan);
      if (b.mass >= MIN_MASS) digest(b, curMg);

      const ci = cell(b);
      const age = t - b.born;
      const wear = age > 2400 ? (age - 2400) / 2600 : 0;
      const baseMaint = (b.mass * (5.6 + field.heat[ci] / 98)) / 740;
      const segMaint = b.geom.segCount * 0.014;
      const burn = max(0.08, baseMaint + segMaint + st.locoBurn + wear);
      b.energy -= burn;

      let massChanged = false;
      while (b.energy <= 0 && b.mass >= MIN_MASS) {
        b.mass--; b.energy += CATABOLISM_RETURN; nutrient[ci]++; massChanged = true;
      }

      const timedOutLarva = b.stage === "larva" && age >= MAX_LARVA_AGE;
      if (b.mass < MIN_MASS || timedOutLarva) {
        deaths++;
        if (timedOutLarva) larvaTimeoutDeaths++;
        if (b.mass > 0) scatter(b.x, b.y, b.z, b.mass, "carcass", CARCASS_ENERGY, 2, b.tp);
        for (const item of b.gut) scatter(b.x, b.y, b.z, 1, "waste", item.energy, item.refractory, item.tp);
        continue;
      }
      if (massChanged) {
        b.geom = buildBodyGeometry(curMg, b.mass);
        expelExcessGut(b, gutCapOf(b.mass, curMg));
      }

      // Only settled adults can reproduce, releasing pelagic larvae into the water column!
      if (b.stage === "adult" && b.mass >= b.genome.divMass && b.energy >= 24 + b.genome.divMass * 1.8) {
        const childMass = floor(b.mass / 2);
        const parentRem = b.mass - childMass;
        if (childMass >= MIN_MASS && parentRem >= MIN_MASS) {
          const eAvail = b.energy - DIV_ENERGY_COST;
          if (eAvail >= 20) {
            const childEnergy = min(78 + childMass * 10, floor((eAvail * childMass) / b.mass));
            const parentEnergy = eAvail - childEnergy;
            b.mass = parentRem; b.energy = parentEnergy;
            const childId = nextId++;
            const childGenome = mutateLarvaGenome(b.genome, seed, t, childId, mutationOff);
            const childGut: GutItem[] = [];
            while (b.gut.length > gutCapOf(b.mass, curMg)) {
              const gItem = b.gut.pop()!;
              if (childGut.length < gutCapOf(childMass, activeMorphGenome(childGenome, "larva", mode, forcedPlan))) {
                childGut.push(gItem);
              } else {
                scatter(b.x, b.y, b.z, 1, "waste", max(1, round(gItem.energy * 0.5)), gItem.refractory, gItem.tp);
              }
            }
            b.geom = buildBodyGeometry(curMg, b.mass);
            const launchYaw = wrapAngle(b.yaw + (((key(seed, t, childId * 29) & 1023) / 1023) * 2 - 1) * PI);
            const child: LarvaBody = {
              id: childId, parentId: b.id, founderId: b.founderId, generation: b.generation + 1, born: t,
              x: clip(round(b.x + cos(launchYaw) * 60), margin, W - margin),
              y: clip(round(b.y + 160), FLOOR_Y + 120, H - 180),
              z: clip(round(b.z + msin(launchYaw) * 60), 140, L - 140),
              mass: childMass, energy: childEnergy, gut: childGut,
              genome: childGenome, stage: "larva", remodelLeft: 0, remodelTotal: 0,
              settledAt: -1, settledLight: 0,
              geom: buildBodyGeometry(activeMorphGenome(childGenome, "larva", mode, forcedPlan), childMass),
              vx: cos(launchYaw) * 4, vy: 6, vz: msin(launchYaw) * 4,
              yaw: launchYaw, pitch: 0.18, vyaw: 0, vpitch: 0,
              cycleTick: childId & 7, stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
              cooldown: 0, digestTick: 0, lastMeal: -1, lastFood: null, meals: 0,
              tp: b.tp, photoAcc: 0,
              lastSensor: { chemoLR: 0, chemoUD: 0, chemoSum: 0, lightLR: 0, lightUD: 0, lightSum: 0 },
            };
            newborns.push(child);
            births++;
            if (child.generation > maxGeneration) maxGeneration = child.generation;
          }
        }
      }
      alive.push(b);
    }
    bodies.length = 0;
    for (let i = 0; i < alive.length; i++) bodies.push(alive[i]);
    for (let i = 0; i < newborns.length; i++) bodies.push(newborns[i]);
  }

  function check() {
    const m = matter();
    if (m !== TOTAL_MATTER) throw Error(`Matter conservation violated at t=${t}: ${m} !== ${TOTAL_MATTER}`);
    for (let i = 0; i < N; i++) if (nutrient[i] < 0) throw Error(`Negative nutrient at cell ${i}`);
    for (let c = 0; c < X * Z; c++) if (bedSediment[c] < 0) throw Error(`Negative sediment at col ${c}`);
    for (const b of bodies) {
      if (!Number.isInteger(b.mass) || b.mass < MIN_MASS || !validateLarvaGenome(b.genome)) {
        throw Error(`Invalid LarvaBody ${b.id} at t=${t}`);
      }
      if (b.stage === "remodeling" && b.remodelLeft < 0) throw Error(`Negative remodelLeft on body ${b.id}`);
    }
  }

  return {
    step, scatter, check, matter,
    getShafts: () => getLightShafts(t),
    getStorms: () => recentStorms,
    field, get nutrient() { return nutrient; },
    sites, bodies, snow, mode,
    sky: () => sky(t + originTick, "ocean"),
    get t() { return t; },
    get births() { return births; },
    get deaths() { return deaths; },
    get larvaTimeoutDeaths() { return larvaTimeoutDeaths; },
    get stormDeaths() { return stormDeaths; },
    get predationBites() { return predationBites; },
    get totalMeals() { return totalMeals; },
    get maxGeneration() { return maxGeneration; },
    get metaStarted() { return metaStarted; },
    get metaCompleted() { return metaCompleted; },
    get metaEnergySpent() { return metaEnergySpent; },
    get meanSettledLight() { return settledLightCount > 0 ? settledLightSum / settledLightCount : 0; },
    get lastTotalPhotons() { return lastTotalPhotons; },
    get totalMatter() { return TOTAL_MATTER; },
  };
}

export type Larva = ReturnType<typeof larva>;
export { DAY, H, L, W };
