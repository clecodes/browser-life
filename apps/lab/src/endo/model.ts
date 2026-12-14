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
  computeShaftNormalization,
  evalShaftMultiplier,
  evalPlumePolicy,
  makeFounderPolicy,
  type SensorReading,
} from "../plume/model.ts";

export type EndoMode = "evolve" | "exchange_off" | "equal_mass_only" | "solitary_only";
export type MoteSource = "waste" | "carcass" | "feed";
export type FoodOrigin = "photo" | "leaf" | "prey" | "detritus";

export const MIN_MASS = 1;
export const MAX_MASS = 24;
export const FLOOR_Y = 58;
export const BASAL_REFUGE = 12;
export const TISSUE_BUILD_COST = 12;
export const CATABOLISM_RETURN = 8;
export const CARCASS_ENERGY = 9;
export const DIV_ENERGY_COST = 6;
export const DOCK_COST = 4;
export const HANDLING_COOLDOWN = 6;
export const DIGESTION_PERIOD = 3;
export const Q_LIGHT = 115;
export const INTERNAL_SHADE_MULT = 0.78;
export const MAX_POP = 520;

export function energyCap(mass: number): number {
  return 12 + 12 * mass;
}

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

export interface EndoGenome extends MorphGenome {
  prop: number; // 1..10 propagule mass (<= divMass - 1)
  whiskerLen: number; // 0..5
  eyeSize: number; // 0..5
  dockAff: number; // 0..7 anonymous surface/internal adsorption propensity
  exportE: number; // 0..4 photosynthate energy export to host
  exportN: number; // 0..1 digested nutrient unit export to resident
  w: number[]; // 14 policy weights
}

export interface EndoBody extends Point {
  id: number;
  parentId: number;
  founderId: number;
  generation: number;
  born: number;
  mass: number;
  energy: number;
  gut: GutItem[];
  genome: EndoGenome;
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
  hostId: number; // -1 if free, else host body id
  residents: number[]; // resident body ids carried by this host (empty if carried)
  sentEWin: number; // resident -> host E delivered in current 48-tick window
  recvNWin: number; // host -> resident N delivered in current 48-tick window
  lastFluxTick: number;
  lastPhotons: number;
  tp: number;
  cooldown: number;
  digestTick: number;
  lastMeal: number;
  lastFood: (Point & { id: number; origin: FoodOrigin }) | null;
  lastDivide: number;
  meals: number;
  offspring: number;
}

export interface EndoOptions {
  mode?: EndoMode;
  noMutation?: boolean;
}

export const BASE_ENDO_GENOME: EndoGenome = {
  budN: 2,
  angle: 4,
  aspect: 4,
  axialBias: 3,
  ax: { photo: 2, jaw: 2, gut: 1, fin: 2, vac: 1 },
  lat: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
  duty: 5,
  divMass: 12,
  prop: 4,
  whiskerLen: 2,
  eyeSize: 1,
  dockAff: 2,
  exportE: 1,
  exportN: 1,
  w: makeFounderPolicy(),
};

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

export function cloneEndoGenome(g: EndoGenome): EndoGenome {
  return { ...g, ax: { ...g.ax }, lat: { ...g.lat }, w: [...g.w] };
}

export function photoTotal(g: EndoGenome): number {
  return g.ax.photo + g.lat.photo;
}

export function gutTotal(g: EndoGenome): number {
  return g.ax.gut + g.lat.gut;
}

export function jawTotal(g: EndoGenome): number {
  return g.ax.jaw + g.lat.jaw;
}

export function gutCapOf(mass: number, g: EndoGenome): number {
  return max(1, 1 + floor((mass * gutTotal(g)) / 20));
}

export function hostCapOf(hostMass: number, mode: EndoMode): number {
  if (mode === "solitary_only") return 0;
  if (mode === "equal_mass_only") return 1;
  return min(4, floor(hostMass / 6));
}

export function pairEligible(hostMass: number, symMass: number, mode: EndoMode): boolean {
  if (mode === "solitary_only") return false;
  if (mode === "equal_mass_only") return abs(hostMass - symMass) <= 3 && hostMass >= symMass;
  return hostMass >= 3 * symMass && hostCapOf(hostMass, mode) >= 1;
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

function apportionIntegers(total: number, weights: number[], out: number[], tieOffset: number) {
  const n = weights.length;
  let wSum = 0;
  for (let i = 0; i < n; i++) wSum += weights[i];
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

export function endo(seed: number, options: EndoOptions = {}) {
  const mode: EndoMode = options.mode ?? "evolve";
  const noMutation = options.noMutation ?? false;
  const allowDocking = mode !== "solitary_only";
  const allowExchange = mode === "evolve" || mode === "equal_mass_only";

  const field = water();
  const sites: Site[] = [];
  const bodies: EndoBody[] = [];
  const snow: Mote[] = [];
  let nutrient = new Int32Array(N);
  let nutrientNext = new Int32Array(N);
  const bedCols = X * Z;
  const bedSediment = new Int32Array(bedCols);

  let t = 0;
  let serial = 0;
  let births = 0;
  let deaths = 0;
  let predationBites = 0;
  let totalMeals = 0;
  let maxGeneration = 0;
  let horizontalAcquisitions = 0;
  let verticalAcquisitions = 0;
  let ejections = 0;
  let attemptedE = 0;
  let energyExchanged = 0;
  let attemptedN = 0;
  let nutrientExchanged = 0;
  let recipWindowHits = 0;
  let recipWindowTotal = 0;
  let lateCarriedTicks = 0;
  let lateBodyTicks = 0;

  const cellHead = new Int32Array(N);
  let moteNext = new Int32Array(4096);
  const bodyHead = new Int32Array(N);
  let bodyNext = new Int32Array(1024);

  const emHead = new Int32Array(N);
  let emNext = new Int32Array(4096);
  let emX = new Float32Array(4096), emY = new Float32Array(4096), emZ = new Float32Array(4096), emQ = new Float32Array(4096);
  let emCount = 0;

  function ensureEmCap(n: number) {
    if (n <= emNext.length) return;
    const cap = n * 2;
    const grow = (arr: Float32Array) => { const a = new Float32Array(cap); a.set(arr); return a; };
    emX = grow(emX); emY = grow(emY); emZ = grow(emZ); emQ = grow(emQ);
    const ni = new Int32Array(cap); ni.set(emNext); emNext = ni;
  }

  function addEmitter(x: number, y: number, z: number, q: number) {
    if (q <= 0) return;
    ensureEmCap(emCount + 1);
    const cx = clip(floor(x / 512), 0, X - 1), cy = clip(floor(y / 512), 0, Y - 1), cz = clip(floor(z / 512), 0, Z - 1);
    const ci = cx + X * (cz + Z * cy);
    const ex = clip(x + field.u[ci] * 4, 0, W - 1), ey = clip(y + field.v[ci] * 2, 0, H - 1), ez = clip(z + field.w[ci] * 4, 0, L - 1);
    const eci = clip(floor(ex / 512), 0, X - 1) + X * (clip(floor(ez / 512), 0, Z - 1) + Z * clip(floor(ey / 512), 0, Y - 1));
    const idx = emCount++;
    emX[idx] = ex; emY[idx] = ey; emZ[idx] = ez; emQ[idx] = q;
    emNext[idx] = emHead[eci]; emHead[eci] = idx;
  }

  function rebuildEmitterField() {
    emHead.fill(-1); emCount = 0;
    for (let i = 0; i < snow.length; i++) {
      const p = snow[i];
      addEmitter(p.x, p.y, p.z, p.source === "carcass" || p.source === "feed" ? 1.0 : p.energy > 0 ? 0.45 : 0.22);
    }
    for (let i = 0; i < sites.length; i++) addEmitter(sites[i].x, sites[i].y, sites[i].z, 0.75 * (sites[i].mass / sites[i].capacity));
    for (let i = 0; i < bodies.length; i++) addEmitter(bodies[i].x, bodies[i].y, bodies[i].z, 0.08 * (bodies[i].mass / 10));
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

  function tip(s: Site) { s.y = round((s.height * (s.mass + 20)) / (s.capacity + 20)); }

  for (let c = 0; c < bedCols; c++) bedSediment[c] = 8;
  for (let y = 0; y < Y; y++) {
    const perCell = y === 0 ? 4 : y === 1 ? 2 : y === 2 ? 2 : 1;
    for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) nutrient[x + X * (z + Z * y)] = perCell;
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
      const s: Site = { id, col, x, y: 0, z, height: round(H * min(0.62, height)), capacity: 90, mass: 58 + ((r >>> 20) % 14), energy: 40 };
      tip(s); sites.push(s);
    }
  }

  function emit(source: MoteSource, x: number, y: number, z: number, energy: number, refractory: number, tp = 1.0) {
    snow.push({
      id: ++serial, source, born: t, settled: -1,
      x: clip(round(x), 0, W - 1), y: clip(round(y), 0, H - 1), z: clip(round(z), 0, L - 1),
      energy: max(0, round(energy)), refractory: clip(round(refractory), 0, 10), tp,
    });
  }

  // Uniform founder draw across valid divMass (2..24) and prop (1..min(10, divMass-1)): zero species presets!
  for (let k = 0; k < 64; k++) {
    const id = ++serial, r = key(seed, 29, id * 43), r2 = key(seed, 31, id * 67);
    const gCopy = cloneEndoGenome(BASE_ENDO_GENOME);
    gCopy.divMass = 2 + (r2 % 23); // uniform 2..24
    const maxProp = min(10, gCopy.divMass - 1);
    gCopy.prop = 1 + ((r2 >>> 8) % maxProp);
    const startMass = clip(round((gCopy.prop + gCopy.divMass) * 0.5), MIN_MASS, MAX_MASS);
    bodies.push({
      id,
      x: clip(round(margin + ((r & 4095) * (W - 2 * margin)) / 4096), margin, W - margin),
      y: clip(round(FLOOR_Y + 60 + (((r >>> 12) & 1023) * (H - 360)) / 1024), FLOOR_Y, H - 160),
      z: clip(round(180 + (((r >>> 22) & 1023) * (L - 360)) / 1024), 140, L - 140),
      parentId: 0, founderId: id, generation: 0, born: 0,
      mass: startMass, energy: round(energyCap(startMass) * 0.8), gut: [],
      genome: gCopy, geom: buildBodyGeometry(gCopy, startMass),
      vx: 0, vy: 0, vz: 0, yaw: ((r & 1023) / 1024) * 2 * PI - PI, pitch: 0, vyaw: 0, vpitch: 0,
      cycleTick: (r >>> 10) & 7, stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
      hostId: -1, residents: [], sentEWin: 0, recvNWin: 0, lastFluxTick: -1,
      lastPhotons: 0, tp: 1.5, cooldown: 0, digestTick: (r >>> 14) % DIGESTION_PERIOD,
      lastMeal: -1, lastFood: null, lastDivide: -1, meals: 0, offspring: 0,
    });
  }
  for (let j = 0; j < 84; j++) {
    const r = key(seed, 11, serial + 1);
    emit(j < 28 ? "carcass" : "waste", ((r & 4095) * W) / 4096, (((r >>> 12) & 1023) * 600) / 1024, (((r >>> 22) & 1023) * L) / 1024, j < 28 ? 14 : 10, j < 28 ? 4 : 8, 1.5);
  }

  function sedimentTotal(): number { let s = 0; for (let i = 0; i < bedCols; i++) s += bedSediment[i]; return s; }
  function nutrientTotal(): number { let s = 0; for (let i = 0; i < N; i++) s += nutrient[i]; return s; }

  function matter(): number {
    let total = sedimentTotal() + nutrientTotal() + snow.length;
    for (let i = 0; i < sites.length; i++) total += sites[i].mass;
    for (let i = 0; i < bodies.length; i++) total += bodies[i].mass + bodies[i].gut.length;
    return total;
  }

  const TOTAL_MATTER = matter();

  function expelExcessGut(b: EndoBody) {
    const cap = b.mass >= MIN_MASS ? gutCapOf(b.mass, b.genome) : 0;
    while (b.gut.length > cap) {
      const item = b.gut.pop()!;
      emit("waste", b.x, b.y, b.z, item.energy, item.refractory, item.tp);
    }
  }

  function mutateMix(m: TissueMix, r: number) {
    const pair = T_PAIRS[(r >>> 2) % T_PAIRS.length];
    const fwd = ((r >>> 6) & 1) === 0;
    const d = fwd ? pair[0] : pair[1], rc = fwd ? pair[1] : pair[0];
    if (m[d] > 0 && m[rc] < 8) { m[d]--; m[rc]++; }
  }

  function mutateOne(g: EndoGenome, r1: number, r2: number, r3: number, r4: number): EndoGenome {
    const out = cloneEndoGenome(g);
    if (noMutation) return out;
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
    // divMass (2..24) & prop (1..min(10, divMass-1)): +/-1 (p=1/4) or rare +/-4 jump (p=1/16)
    const dmRoll = (r3 >>> 12) & 15;
    if (dmRoll < 4) {
      const mag = dmRoll === 0 ? 4 : 1;
      const dir = ((r3 >>> 16) & 1) === 0 ? 1 : -1;
      out.divMass = clip(out.divMass + dir * mag, 2, MAX_MASS);
    }
    const prRoll = (r3 >>> 18) & 15;
    if (prRoll < 4) {
      const mag = prRoll === 0 ? 4 : 1;
      const dir = ((r3 >>> 22) & 1) === 0 ? 1 : -1;
      out.prop = clip(out.prop + dir * mag, 1, 10);
    }
    out.prop = min(out.prop, out.divMass - 1);

    if ((r4 & 3) === 0) { const c = out.whiskerLen + (((r4 >>> 2) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 5) out.whiskerLen = c; }
    if (((r4 >>> 3) & 3) === 0) { const c = out.eyeSize + (((r4 >>> 5) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 5) out.eyeSize = c; }
    if (((r4 >>> 6) & 3) === 0) { const c = out.dockAff + (((r4 >>> 8) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 7) out.dockAff = c; }
    if (((r4 >>> 17) & 3) === 0) { const c = out.exportE + (((r4 >>> 19) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 4) out.exportE = c; }
    if (((r4 >>> 20) & 3) === 0) { out.exportN = out.exportN ^ 1; }
    const i1 = (r4 >>> 10) % POLICY_LEN;
    const d1 = ((r4 >>> 16) & 1) === 0 ? 1 : -1;
    out.w[i1] = clip(out.w[i1] + d1 * 2, -15, 15);
    return out;
  }

  /** Enforce exact structural invariants: no nesting, unique ownership, live endpoints, K cap, and mass-ratio eligibility. */
  function reconcileCarrying(bodyById: Map<number, EndoBody>) {
    if (!allowDocking) {
      for (const b of bodies) { b.hostId = -1; b.residents.length = 0; }
      return;
    }
    // 1. Validate hosts and strip dead/ineligible/nested/excess residents
    const claimed = new Set<number>();
    for (const h of bodies) {
      if (h.mass < MIN_MASS || h.hostId !== -1) {
        for (const rid of h.residents) {
          const r = bodyById.get(rid);
          if (r && r.hostId === h.id) { r.hostId = -1; r.sentEWin = 0; r.recvNWin = 0; ejections++; }
        }
        h.residents.length = 0;
        continue;
      }
      const cap = hostCapOf(h.mass, mode);
      const kept: number[] = [];
      for (let i = 0; i < h.residents.length; i++) {
        const rid = h.residents[i];
        const r = bodyById.get(rid);
        if (
          !r || r.mass < MIN_MASS || r.id === h.id || r.residents.length > 0 ||
          claimed.has(rid) || kept.length >= cap || !pairEligible(h.mass, r.mass, mode)
        ) {
          if (r && r.hostId === h.id) { r.hostId = -1; r.sentEWin = 0; r.recvNWin = 0; ejections++; }
          continue;
        }
        r.hostId = h.id;
        claimed.add(rid);
        kept.push(rid);
      }
      h.residents = kept;
    }
    // 2. Clear any orphan hostId pointer whose host died or dropped it
    for (const b of bodies) {
      if (b.hostId !== -1 && !claimed.has(b.id)) {
        b.hostId = -1; b.sentEWin = 0; b.recvNWin = 0; ejections++;
      }
    }
  }

  function refreshWater() {
    field.drag.fill(0); field.shade.fill(0);
    for (const s of sites) { const i = cell(s); field.shade[i] += s.mass; field.drag[i] += s.mass >> 1; }
    for (const b of bodies) { const sh = round(b.geom.photoAreaTop * 0.4 + b.geom.armorShadeArea * 0.5); if (sh > 0) field.shade[cell(b)] += sh; }
    currents(field, originTick + t, "ocean");
  }
  refreshWater();

  function stepNutrients() {
    for (let c = 0; c < bedCols; c++) {
      if (bedSediment[c] <= 0) continue;
      if ((key(seed, t, 4099 + c) & 31) < 4) { bedSediment[c]--; nutrient[c]++; }
    }
    nutrientNext.fill(0);
    const Q = 256, dstIdx = [0, 0, 0, 0, 0, 0, 0], wts = [0, 0, 0, 0, 0, 0, 0], alloc = [0, 0, 0, 0, 0, 0, 0];
    for (let y = 0; y < Y; y++) {
      for (let z = 0; z < Z; z++) {
        for (let x = 0; x < X; x++) {
          const i = x + X * (z + Z * y), amt = nutrient[i];
          if (amt <= 0) continue;
          let m = 0, outSum = 0;
          const addNbr = (nx: number, ny: number, nz: number, adv: number, diff: number) => {
            if (nx < 0 || nx >= X || ny < 0 || ny >= Y || nz < 0 || nz >= Z) return;
            const w = diff + max(0, adv); if (w <= 0) return;
            dstIdx[m] = nx + X * (nz + Z * ny); wts[m] = w; outSum += w; m++;
          };
          const u = field.u[i], v = field.v[i], wv = field.w[i];
          addNbr(x + 1, y, z, u >> 2, 7); addNbr(x - 1, y, z, -u >> 2, 7);
          addNbr(x, y, z + 1, wv >> 2, 7); addNbr(x, y, z - 1, -wv >> 2, 7);
          addNbr(x, y + 1, z, (v >> 2) + 8, 7); addNbr(x, y - 1, z, -v >> 2, 5);
          dstIdx[m] = i; wts[m] = max(32, Q - outSum); m++;
          const sliceW = wts.slice(0, m);
          if (amt <= 6) {
            let wSum = 0; for (let k = 0; k < m; k++) wSum += sliceW[k];
            for (let uIdx = 0; uIdx < amt; uIdx++) {
              const roll = key(seed, t, i * 31 + uIdx) % wSum;
              let acc = 0, pick = m - 1;
              for (let k = 0; k < m; k++) { acc += sliceW[k]; if (roll < acc) { pick = k; break; } }
              nutrientNext[dstIdx[pick]]++;
            }
          } else {
            const sliceOut = alloc.slice(0, m);
            apportionIntegers(amt, sliceW, sliceOut, (t + i) % m);
            for (let k = 0; k < m; k++) nutrientNext[dstIdx[k]] += sliceOut[k];
          }
        }
      }
    }
    const tmp = nutrient; nutrient = nutrientNext; nutrientNext = tmp;
  }

  function stepPhotonsAndAutotrophy(sunBase: number, shafts: Array<{ x: number; z: number; sigma: number }>, meanRaw: number, bodyById: Map<number, EndoBody>) {
    const cellBodies: EndoBody[][] = Array.from({ length: N }, () => []);
    for (const b of bodies) { b.lastPhotons = 0; cellBodies[cell(b)].push(b); }
    const cellSites: Site[][] = Array.from({ length: N }, () => []);
    for (const st of sites) cellSites[cell(st)].push(st);

    for (let z = 0; z < Z; z++) {
      const cz = (z + 0.5) * 512;
      for (let x = 0; x < X; x++) {
        const cx = (x + 0.5) * 512;
        const mult = evalShaftMultiplier(cx, cz, shafts, meanRaw);
        let I = max(0, round(sunBase * mult));
        for (let y = Y - 1; y >= 0; y--) {
          const ci = x + X * (z + Z * y);
          if (I <= 0) continue;
          const bs = cellBodies[ci], ss = cellSites[ci];
          const weights: number[] = [8];
          const siteOffset = 1 + bs.length * 2;
          for (let k = 0; k < bs.length; k++) {
            const b = bs[k];
            // Carried symbionts share finite column photons with internal shading attenuation (0.78x)
            const shadeMult = b.hostId !== -1 ? INTERNAL_SHADE_MULT : 1.0;
            weights.push(max(0, round(b.geom.photoAreaTop * 2.2 * shadeMult)));
          }
          for (let k = 0; k < bs.length; k++) weights.push(max(0, round(bs[k].geom.armorShadeArea * 1.4)));
          for (let k = 0; k < ss.length; k++) weights.push(max(1, round(ss[k].mass * 0.48)));
          let A = 0; for (let k = 0; k < weights.length; k++) A += weights[k];
          const absorbed = floor((I * A) / (Q_LIGHT + A));
          I -= absorbed;
          if (absorbed <= 0) continue;
          const shares = new Array<number>(weights.length).fill(0);
          apportionIntegers(absorbed, weights, shares, (t + ci) % weights.length);
          for (let k = 0; k < bs.length; k++) {
            const ph = shares[1 + k]; if (ph <= 0) continue;
            const b = bs[k]; b.lastPhotons = ph;
            const gain = ph * 0.94;
            b.energy = min(energyCap(b.mass), b.energy + gain);
            const alpha = clip(gain / (gain + 35), 0.004, 0.10);
            b.tp = b.tp * (1 - alpha) + 1.0 * alpha;
          }
          for (let k = 0; k < ss.length; k++) {
            const ph = shares[siteOffset + k];
            if (ph > 0) {
              const st = ss[k]; st.energy = min(130, st.energy + ph * 0.72);
              if (st.mass > BASAL_REFUGE + 18 && st.energy >= 52 && (key(seed, t, st.id * 89) & 63) === 0) {
                st.mass--; st.energy -= 20; tip(st);
                emit("feed", st.x, min(H - 120, st.y + 40), st.z, 18, 2, 1.0);
              }
            }
          }
        }
      }
    }

    for (let ci = 0; ci < N; ci++) {
      let avail = nutrient[ci]; if (avail <= 0) continue;
      const reqs: Array<{ kind: "body"; b: EndoBody } | { kind: "site"; s: Site }> = [];
      for (const b of cellBodies[ci]) {
        if (b.mass < MAX_MASS && b.energy >= TISSUE_BUILD_COST + 6 && b.geom.photoAreaTop >= 1.4) reqs.push({ kind: "body", b });
      }
      for (const s of cellSites[ci]) if (s.mass < s.capacity && s.energy >= 12) reqs.push({ kind: "site", s });
      if (reqs.length === 0) continue;
      const off = (t + ci) % reqs.length;
      for (let k = 0; k < reqs.length && avail > 0; k++) {
        const r = reqs[(k + off) % reqs.length];
        if (r.kind === "body") {
          r.b.mass++; r.b.energy -= TISSUE_BUILD_COST; r.b.geom = buildBodyGeometry(r.b.genome, r.b.mass);
          r.b.tp = r.b.tp * 0.88 + 1.0 * 0.12; avail--;
        } else { r.s.mass++; r.s.energy -= 10; tip(r.s); avail--; }
      }
      nutrient[ci] = avail;
    }
    reconcileCarrying(bodyById);
  }

  function stepSnow() {
    let kept = 0;
    for (let i = 0; i < snow.length; i++) {
      const p = snow[i], ci = cell(p), driftOn = p.y > 0 ? 1 : 0;
      p.x = clip(p.x + (driftOn ? (field.u[ci] >> 1) : 0), 0, W - 1);
      p.z = clip(p.z + (driftOn ? field.w[ci] >> 1 : 0), 0, L - 1);
      const sink = p.source === "carcass" ? 8 : p.source === "feed" ? 4 : 9;
      p.y = clip(p.y + (driftOn ? round(field.v[ci] / 5) : 0) - sink, 0, H - 1);
      if (p.y === 0) {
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

  function stepAdsorptionAndExchange(bodyById: Map<number, EndoBody>) {
    if (!allowDocking) return;

    // 1. Conserved snapshot energy transfer (resident -> host) every 4 ticks
    if ((t & 3) === 0) {
      const snapE = new Map<number, number>();
      for (const b of bodies) snapE.set(b.id, b.energy);
      for (const h of bodies) {
        if (h.residents.length === 0) continue;
        const hCap = energyCap(h.mass);
        let hRoom = max(0, floor(hCap - (snapE.get(h.id) ?? h.energy)));
        for (let k = 0; k < h.residents.length; k++) {
          const s = bodyById.get(h.residents[k]);
          if (!s || s.genome.exportE === 0) continue;
          const sCap = energyCap(s.mass);
          const sE = snapE.get(s.id) ?? s.energy;
          const want = floor((max(0, sE - sCap * 0.45) * s.genome.exportE) / 12);
          const act = min(want, hRoom, max(0, floor(s.energy - 3)));
          if (act > 0) {
            s.energy -= act;
            hRoom -= act;
            attemptedE += act;
            if (allowExchange) {
              h.energy = min(hCap, h.energy + act);
              s.sentEWin += act;
              s.lastFluxTick = t;
              energyExchanged += act;
            }
          }
        }
      }

      // 2. Anonymous contact adsorption across 3x3x3 cells (zero lineage/guild checks)
      for (let i = 0; i < bodies.length; i++) {
        const h = bodies[i];
        if (h.hostId !== -1 || h.genome.dockAff === 0 || h.energy < DOCK_COST + 6) continue;
        const cap = hostCapOf(h.mass, mode);
        if (h.residents.length >= cap) continue;
        const ax0 = clip(h.x >> 9, 0, X - 1);
        const ay0 = clip(h.y >> 9, 0, Y - 1);
        const az0 = clip(h.z >> 9, 0, Z - 1);
        let docked = false;
        for (let dy = -1; dy <= 1 && !docked; dy++) {
          const cy = ay0 + dy; if (cy < 0 || cy >= Y) continue;
          for (let dz = -1; dz <= 1 && !docked; dz++) {
            const cz = az0 + dz; if (cz < 0 || cz >= Z) continue;
            for (let dx = -1; dx <= 1 && !docked; dx++) {
              const cx = ax0 + dx; if (cx < 0 || cx >= X) continue;
              let bi = bodyHead[cx + X * (cz + Z * cy)];
              while (bi !== -1) {
                const s = bodies[bi];
                if (
                  s.id !== h.id &&
                  s.hostId === -1 &&
                  s.residents.length === 0 &&
                  s.genome.dockAff > 0 &&
                  s.energy >= DOCK_COST + 4 &&
                  pairEligible(h.mass, s.mass, mode) &&
                  (mode !== "equal_mass_only" || h.mass > s.mass || h.id < s.id) &&
                  dist2(h, s) <= 110 * 110
                ) {
                  const prob = h.genome.dockAff * s.genome.dockAff; // 1..49 out of 64
                  if ((key(seed, t, h.id * 83 + s.id * 17) & 63) < prob) {
                    h.energy -= DOCK_COST;
                    s.energy -= DOCK_COST;
                    s.hostId = h.id;
                    s.sentEWin = 0;
                    s.recvNWin = 0;
                    h.residents.push(s.id);
                    horizontalAcquisitions++;
                    docked = true;
                    break;
                  }
                }
                bi = bodyNext[bi];
              }
            }
          }
        }
      }
    }

    // 3. 48-tick reciprocity census (no sanctions in any arm -> clean control parity!)
    if (t % 48 === 0) {
      for (const s of bodies) {
        if (s.hostId === -1) continue;
        if (t >= 20 * DAY) {
          recipWindowTotal++;
          if (s.sentEWin > 0 && s.recvNWin > 0) recipWindowHits++;
        }
        s.sentEWin = 0;
        s.recvNWin = 0;
      }
    }
  }

  function tryMouthContactFeed(b: EndoBody, mx: number, my: number, mz: number): boolean {
    if (b.cooldown > 0 || b.gut.length >= gutCapOf(b.mass, b.genome)) return false;
    const reach = 74 + b.geom.reach * 1.15;
    const reach2 = reach * reach;
    const jTot = jawTotal(b.genome);
    const jawForce = jTot * jTot * b.geom.jawCrushFactor;
    const mouthCell = clip(mx >> 9, 0, X - 1) + X * (clip(mz >> 9, 0, Z - 1) + Z * clip(my >> 9, 0, Y - 1));

    // Free predators bite free prey (carried symbionts are shielded and hosts cannot eat their own residents)
    if (b.hostId === -1 && jawForce >= 12) {
      let bi = bodyHead[mouthCell];
      while (bi !== -1) {
        const prey = bodies[bi];
        if (prey.id !== b.id && prey.mass >= MIN_MASS && prey.hostId === -1 && dist2({ x: mx, y: my, z: mz }, prey) <= reach2) {
          const pTough = prey.geom.toughness * (1 + prey.mass * 0.08);
          const pBite = clip((jawForce - pTough * 0.48) / (jawForce + pTough * 0.72), 0.08, 0.90);
          b.cooldown = HANDLING_COOLDOWN + 2;
          if ((key(seed, t, b.id * 97 + prey.id) & 1023) < pBite * 1024) {
            prey.mass--;
            if (prey.mass >= MIN_MASS) {
              prey.geom = buildBodyGeometry(prey.genome, prey.mass);
            }
            expelExcessGut(prey);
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

    if (b.hostId === -1 && jawForce >= 7) {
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
        const pCatch = clip(0.28 + gutTotal(b.genome) * 0.06 + jTot * 0.03, 0.25, 0.9);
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

  function digest(b: EndoBody, bodyById: Map<number, EndoBody>) {
    if (b.gut.length === 0) return;
    b.digestTick++;
    if (b.digestTick < DIGESTION_PERIOD) return;
    b.digestTick = 0;
    const item = b.gut.shift()!;
    const eff = clip(0.32 + gutTotal(b.genome) * 0.06 - item.refractory * 0.032, 0.14, 0.90);
    const gain = item.energy * eff;
    b.energy = min(energyCap(b.mass), b.energy + gain);
    const alpha = clip(gain / (gain + 26), 0.04, 0.30);
    b.tp = b.tp * (1 - alpha) + (item.tp + 1.0) * alpha;

    // 1. Direct N transfer from host to an eligible resident (when exportN === 1) or self-growth
    if (b.genome.exportN === 1 && b.residents.length > 0 && b.mass >= 6) {
      for (let k = 0; k < b.residents.length; k++) {
        const s = bodyById.get(b.residents[(k + t) % b.residents.length]);
        if (
          s && s.mass >= MIN_MASS && s.mass < s.genome.divMass &&
          s.energy >= TISSUE_BUILD_COST + 4 &&
          pairEligible(b.mass, s.mass + 1, mode)
        ) {
          attemptedN++;
          if (allowExchange) {
            s.mass++;
            s.energy -= TISSUE_BUILD_COST;
            s.geom = buildBodyGeometry(s.genome, s.mass);
            s.recvNWin++;
            s.lastFluxTick = t;
            nutrientExchanged++;
          } else {
            nutrient[cell(b)]++;
          }
          return;
        }
      }
    }

    if (b.mass < MAX_MASS && gain >= 4 && b.energy >= TISSUE_BUILD_COST + 8) {
      b.mass++; b.energy -= TISSUE_BUILD_COST; b.geom = buildBodyGeometry(b.genome, b.mass);
    } else {
      nutrient[cell(b)]++;
    }
  }

  function step() {
    t++;
    if ((t & 7) === 0) refreshWater();
    const sSky = sky(t + originTick, "ocean");
    const sunBase = max(0, round(sSky.sun * 0.45));
    const { shafts, meanRaw } = computeShaftNormalization(t);

    const bodyById = new Map<number, EndoBody>();
    for (const b of bodies) bodyById.set(b.id, b);

    stepNutrients();
    stepPhotonsAndAutotrophy(sunBase, shafts, meanRaw, bodyById);
    stepSnow();
    rebuildSpatialHashes();
    rebuildEmitterField();
    stepAdsorptionAndExchange(bodyById);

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
      if (t >= 20 * DAY) {
        lateBodyTicks++;
        if (b.hostId !== -1) lateCarriedTicks++;
      }

      // Carried symbionts skip independent propulsion/motion; host integrates aggregate mass/drag/buoyancy once
      if (b.hostId !== -1) {
        const organMaint = b.genome.whiskerLen * 0.004 + b.genome.eyeSize * 0.004;
        nextState[i] = {
          x: b.x, y: b.y, z: b.z,
          vx: b.vx, vy: b.vy, vz: b.vz,
          yaw: b.yaw, pitch: b.pitch, vyaw: 0, vpitch: 0,
          stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
          locoBurn: organMaint,
        };
        continue;
      }

      const geom = b.geom;
      const cosY = cos(b.yaw), sinY = msin(b.yaw);
      const cosP = cos(b.pitch), sinP = msin(b.pitch);
      const fx = cosP * cosY, fy = sinP, fz = cosP * sinY;
      const lx = -sinY, lz = cosY;

      const wl = 48 + b.genome.whiskerLen * 34;
      const es = 42 + b.genome.eyeSize * 30;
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
      const eNorm = clip(b.energy / energyCap(b.mass), 0, 1);
      const gCap = max(1, gutCapOf(b.mass, b.genome));
      const gNorm = clip(b.gut.length / gCap, 0, 1);
      const { yawCmd, pitchCmd, throttle } = evalPlumePolicy(b.genome.w, sens, eNorm, gNorm);

      const organDrag = 1 + b.genome.whiskerLen * 0.025 + b.genome.eyeSize * 0.015;
      const organMaint = b.genome.whiskerLen * 0.004 + b.genome.eyeSize * 0.004;

      // Aggregate host + carried residents mass, drag, and buoyancy (scale-honest mEff = max(1, ...))
      let aggMass = max(1, b.mass + b.gut.length * 0.5);
      let aggFrontal = geom.frontalDrag;
      let aggLateral = geom.lateralDrag;
      const ci = cell(b);
      const waterDensity = 222 - round((b.y / H) * 78) - round((field.heat[ci] - 180) * 0.14);
      let fBuoy = clip((waterDensity - (geom.netDensity + 3 * b.gut.length)) * 0.78, -58, 58);

      for (let k = 0; k < b.residents.length; k++) {
        const res = bodyById.get(b.residents[k]);
        if (!res) continue;
        aggMass += res.mass + res.gut.length * 0.5;
        aggFrontal += res.geom.frontalDrag * 0.7;
        aggLateral += res.geom.lateralDrag * 0.7;
        const rBuoy = clip((waterDensity - (res.geom.netDensity + 3 * res.gut.length)) * 0.78, -58, 58);
        fBuoy += rBuoy * (res.mass / max(1, b.mass));
      }
      fBuoy = clip(fBuoy, -68, 68);

      const torqueMax = 0.14 + geom.turnLever * 0.03;
      const yawTorque = yawCmd * torqueMax, pitchTorque = pitchCmd * torqueMax * 0.85;
      const Irot = max(0.5, (geom.rotInertia / 12) * organDrag * (aggMass / max(1, b.mass)));
      const newVyaw = (b.vyaw + yawTorque / Irot) * 0.65;
      const newVpitch = (b.vpitch + pitchTorque / Irot) * 0.65;
      const newYaw = wrapAngle(b.yaw + newVyaw);
      const newPitch = clip(b.pitch + newVpitch, -1.0, 1.0);

      const ax = cos(newPitch) * cos(newYaw), ay = msin(newPitch), az = cos(newPitch) * msin(newYaw);
      const mx = clip(round(b.x + ax * (34 + geom.reach * 0.55)), 0, W - 1);
      const my = clip(round(b.y + ay * (34 + geom.reach * 0.55)), 0, H - 1);
      const mz = clip(round(b.z + az * (34 + geom.reach * 0.55)), 0, L - 1);
      tryMouthContactFeed(b, mx, my, mz);

      const uCell = field.u[ci] / 5;
      const vCell = field.v[ci] / 5;
      const wCell = field.w[ci] / 5;

      const stroking = b.cycleTick < b.genome.duty;
      const Tcycle = (12 + geom.thrustLever * 20) * throttle * (0.45 + 0.07 * b.mass);
      const rawT = stroking ? Tcycle / b.genome.duty : 0;

      const onBed = b.y <= FLOOR_Y + 6;
      const chi = onBed && fBuoy < 0 ? clip(-fBuoy / 36, 0, 1) : 0;
      const tWater = (1 - chi) * rawT;

      const vxPre = b.vx + (tWater * ax) / aggMass;
      const vyPre = b.vy + (tWater * ay + fBuoy) / aggMass;
      const vzPre = b.vz + (tWater * az) / aggMass;

      const activeDragMult = (stroking ? 2.0 : 1.0) * organDrag;
      const ca = 0.0024 * activeDragMult * aggFrontal;
      const cl = 0.0032 * activeDragMult * aggLateral;
      const [wx1, wy1, wz1] = applyImplicitQuadDrag(vxPre - uCell, vyPre - vCell, vzPre - wCell, ax, ay, az, ca, cl, aggMass);
      let nvx = uCell + wx1, nvy = vCell + wy1, nvz = wCell + wz1;

      const vMidW = ((b.vx + nvx) * 0.5 - uCell) * ax + ((b.vy + nvy) * 0.5 - vCell) * ay + ((b.vz + nvz) * 0.5 - wCell) * az;
      const waterWork = max(0, tWater * vMidW) / 14000;
      const slipLoss = (tWater * tWater) / (26000 * (geom.thrustLever * 0.35 + 1.5));
      const turnWork = (abs(yawTorque) + abs(pitchTorque)) * Irot * 0.015;
      const locoBurn = waterWork + slipLoss + turnWork + organMaint;

      let normalLoad = 0, tractionForce = 0;
      if (b.y + nvy <= FLOOR_Y) {
        if (nvy < 0) { normalLoad = aggMass * (FLOOR_Y - (b.y + nvy)); nvy = FLOOR_Y - b.y; }
        if (normalLoad > 0 && chi > 0) {
          const hNorm = hypot(ax, az);
          if (hNorm > 0.05) {
            const mu = 1.3 + min(0.8, geom.bedContactArea * 0.15);
            const fTrac = min(chi * rawT, mu * normalLoad);
            tractionForce = fTrac;
            nvx += (fTrac * (ax / hNorm)) / aggMass;
            nvz += (fTrac * (az / hNorm)) / aggMass;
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

      nextState[i] = {
        x: round(nx), y: round(ny), z: round(nz),
        vx: nvx, vy: nvy, vz: nvz,
        yaw: finalYaw, pitch: newPitch, vyaw: newVyaw, vpitch: newVpitch,
        stroking, strokeForce: rawT, normalLoad, tractionForce, locoBurn,
      };
    }

    let keptMotes = 0;
    for (let i = 0; i < snow.length; i++) if (snow[i].energy >= 0) snow[keptMotes++] = snow[i];
    snow.length = keptMotes;

    // Apply free-body positions first, then sync carried residents to their host's slot & velocity
    for (let i = 0; i < nBodies; i++) {
      const b = bodies[i], st = nextState[i];
      if (b.hostId === -1) {
        b.x = st.x; b.y = st.y; b.z = st.z;
        b.vx = st.vx; b.vy = st.vy; b.vz = st.vz;
        b.yaw = st.yaw; b.pitch = st.pitch; b.vyaw = st.vyaw; b.vpitch = st.vpitch;
        b.cycleTick = (b.cycleTick + 1) & 7;
        b.stroking = st.stroking; b.strokeForce = st.strokeForce;
        b.normalLoad = st.normalLoad; b.tractionForce = st.tractionForce;
      }
    }
    for (const h of bodies) {
      if (h.residents.length === 0) continue;
      for (let k = 0; k < h.residents.length; k++) {
        const s = bodyById.get(h.residents[k]);
        if (!s) continue;
        const ang = h.yaw + ((k - (h.residents.length - 1) * 0.5) * 0.9) + PI * 0.5;
        const rad = 24 + h.mass * 1.4;
        s.x = clip(round(h.x + cos(ang) * rad), margin, W - margin);
        s.y = clip(round(h.y + 8), FLOOR_Y, H - 150);
        s.z = clip(round(h.z + msin(ang) * rad), 140, L - 140);
        s.vx = h.vx; s.vy = h.vy; s.vz = h.vz;
        s.yaw = h.yaw; s.pitch = h.pitch;
      }
    }

    const alive: EndoBody[] = [];
    const newborns: EndoBody[] = [];

    for (let i = 0; i < nBodies; i++) {
      const b = bodies[i], st = nextState[i];

      if (b.mass >= MIN_MASS) digest(b, bodyById);

      const ci = cell(b);
      const age = t - b.born;
      const wear = age > 2000 ? (age - 2000) / 2600 : 0;
      const baseMaint = (b.mass * (5.6 + field.heat[ci] / 95)) / 720;
      const segMaint = b.geom.segCount * 0.012;
      const burn = max(0.035, baseMaint + segMaint + st.locoBurn + wear);
      b.energy -= burn;

      let massChanged = false;
      while (b.energy <= 0 && b.mass >= MIN_MASS) {
        b.mass--; b.energy += CATABOLISM_RETURN; nutrient[ci]++; massChanged = true;
      }

      if (b.mass < MIN_MASS) {
        deaths++;
        // Host death releases surviving residents intact at host's velocity; only dead body's own mass/gut becomes carcass
        for (const rid of b.residents) {
          const r = bodyById.get(rid);
          if (r && r.hostId === b.id) {
            r.hostId = -1; r.sentEWin = 0; r.recvNWin = 0;
            r.vx = b.vx; r.vy = b.vy; r.vz = b.vz;
            ejections++;
          }
        }
        b.residents.length = 0;
        for (let u = 0; u < b.mass; u++) {
          const r = key(seed, t, b.id * 131 + u);
          emit("carcass", b.x + (r & 63) - 32, b.y + ((r >>> 6) & 63) - 32, b.z + ((r >>> 12) & 63) - 32, CARCASS_ENERGY, 5, b.tp);
        }
        for (let u = 0; u < b.gut.length; u++) {
          const item = b.gut[u], r = key(seed, t, b.id * 173 + u);
          emit("carcass", b.x + (r & 63) - 32, b.y + ((r >>> 6) & 63) - 32, b.z + ((r >>> 12) & 63) - 32, item.energy, item.refractory, item.tp);
        }
        continue;
      }
      if (massChanged) {
        b.geom = buildBodyGeometry(b.genome, b.mass);
        expelExcessGut(b);
      }

      // Division: child gets prop (clamped <= mass - 1), parent keeps mass - prop; hosts partition residents cleanly!
      if (
        nBodies + newborns.length < MAX_POP &&
        b.mass >= b.genome.divMass &&
        b.mass >= 2 &&
        b.energy >= DIV_ENERGY_COST + b.mass * 3.2
      ) {
        const childMass = clip(b.genome.prop, MIN_MASS, b.mass - MIN_MASS);
        const parentMass = b.mass - childMass;
        const availE = b.energy - DIV_ENERGY_COST;
        if (childMass >= MIN_MASS && parentMass >= MIN_MASS && availE >= 8) {
          const id = ++serial;
          const childG = mutateOne(
            b.genome,
            key(seed, t, id * 7 + 1),
            key(seed, t, id * 7 + 2),
            key(seed, t, id * 7 + 3),
            key(seed, t, id * 7 + 4),
          );
          const childE = min(energyCap(childMass), floor((availE * childMass) / b.mass));
          const parentE = min(energyCap(parentMass), availE - childE);
          b.mass = parentMass;
          b.energy = parentE;
          b.geom = buildBodyGeometry(b.genome, b.mass);

          const pCap = gutCapOf(b.mass, b.genome);
          const cCap = gutCapOf(childMass, childG);
          const childGut: GutItem[] = [];
          while (b.gut.length > pCap) {
            const item = b.gut.pop()!;
            if (childGut.length < cCap) childGut.push(item);
            else emit("waste", b.x, b.y, b.z, item.energy, item.refractory, item.tp);
          }

          const ang = ((key(seed, t, id * 19) & 1023) / 1024) * 2 * PI - PI;
          const child: EndoBody = {
            id,
            x: clip(round(b.x + cos(ang) * 44), margin, W - margin),
            y: clip(round(b.y + 18), FLOOR_Y, H - 160),
            z: clip(round(b.z + msin(ang) * 44), 140, L - 140),
            parentId: b.id, founderId: b.founderId, generation: b.generation + 1, born: t,
            mass: childMass, energy: childE, gut: childGut, genome: childG, geom: buildBodyGeometry(childG, childMass),
            vx: b.vx, vy: b.vy, vz: b.vz, yaw: ang, pitch: 0, vyaw: 0, vpitch: 0,
            cycleTick: id & 7, stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
            hostId: -1, residents: [], sentEWin: 0, recvNWin: 0, lastFluxTick: -1,
            lastPhotons: 0, tp: b.tp, cooldown: 0, digestTick: 0,
            lastMeal: -1, lastFood: null, lastDivide: -1, meals: 0, offspring: 0,
          };

          // Partition host residents cleanly without copying (vertical transmission when ratio & cap hold)
          if (b.residents.length > 0) {
            const parentKept: number[] = [];
            const pHostCap = hostCapOf(b.mass, mode);
            const cHostCap = hostCapOf(child.mass, mode);
            for (let k = 0; k < b.residents.length; k++) {
              const rid = b.residents[k];
              const res = bodyById.get(rid);
              if (!res || res.mass < MIN_MASS) continue;
              const tryChildFirst = (k & 1) === 1;
              if (tryChildFirst && child.residents.length < cHostCap && pairEligible(child.mass, res.mass, mode)) {
                res.hostId = child.id; res.sentEWin = 0; res.recvNWin = 0;
                child.residents.push(rid);
                verticalAcquisitions++;
              } else if (parentKept.length < pHostCap && pairEligible(b.mass, res.mass, mode)) {
                parentKept.push(rid);
              } else if (!tryChildFirst && child.residents.length < cHostCap && pairEligible(child.mass, res.mass, mode)) {
                res.hostId = child.id; res.sentEWin = 0; res.recvNWin = 0;
                child.residents.push(rid);
                verticalAcquisitions++;
              } else {
                res.hostId = -1; res.sentEWin = 0; res.recvNWin = 0; ejections++;
              }
            }
            b.residents = parentKept;
          } else if (b.hostId !== -1) {
            // Resident symbiont divides: keep daughter inside same host if K & ratio hold, else eject free!
            const host = bodyById.get(b.hostId);
            if (host && host.mass >= MIN_MASS && host.residents.length < hostCapOf(host.mass, mode) && pairEligible(host.mass, child.mass, mode)) {
              child.hostId = host.id;
              host.residents.push(child.id);
              verticalAcquisitions++;
            }
          }

          newborns.push(child);
          bodyById.set(child.id, child);
          b.offspring++; b.lastDivide = t; births++;
          if (b.generation + 1 > maxGeneration) maxGeneration = b.generation + 1;
        }
      }
      alive.push(b);
    }

    bodies.length = 0;
    for (let i = 0; i < alive.length; i++) bodies.push(alive[i]);
    for (let i = 0; i < newborns.length; i++) bodies.push(newborns[i]);

    const finalById = new Map<number, EndoBody>();
    for (const b of bodies) finalById.set(b.id, b);
    reconcileCarrying(finalById);
  }

  function check() {
    const m = matter();
    if (m !== TOTAL_MATTER) throw new Error(`endo matter mismatch at t=${t}: ${m} !== ${TOTAL_MATTER}`);
    const byId = new Map<number, EndoBody>();
    for (const b of bodies) byId.set(b.id, b);
    const seenRes = new Set<number>();
    for (const b of bodies) {
      if (!Number.isInteger(b.mass) || b.mass < MIN_MASS) throw new Error(`endo invalid mass ${b.mass}`);
      const gCap = gutCapOf(b.mass, b.genome);
      if (b.gut.length > gCap) throw new Error(`endo gut overflow body ${b.id}: ${b.gut.length} > ${gCap}`);
      if (b.hostId !== -1) {
        if (!allowDocking) throw new Error(`endo carried in solitary_only`);
        if (b.residents.length > 0) throw new Error(`endo nesting violation on body ${b.id}`);
        const h = byId.get(b.hostId);
        if (!h || !h.residents.includes(b.id)) throw new Error(`endo broken hostId ${b.hostId} for body ${b.id}`);
        if (!pairEligible(h.mass, b.mass, mode)) throw new Error(`endo ratio violation h=${h.mass}, s=${b.mass}`);
      }
      if (b.residents.length > hostCapOf(b.mass, mode)) {
        throw new Error(`endo host cap violation body ${b.id}: ${b.residents.length} > ${hostCapOf(b.mass, mode)}`);
      }
      for (const rid of b.residents) {
        if (seenRes.has(rid)) throw new Error(`endo duplicate resident ${rid}`);
        seenRes.add(rid);
        const r = byId.get(rid);
        if (!r || r.hostId !== b.id) throw new Error(`endo asymmetric resident ${rid} on host ${b.id}`);
      }
    }
  }

  return {
    get t() { return t; },
    get mode() { return mode; },
    get totalMatter() { return TOTAL_MATTER; },
    get field() { return field; },
    get nutrient() { return nutrient; },
    get bedSediment() { return bedSediment; },
    get sites() { return sites; },
    get bodies() { return bodies; },
    get snow() { return snow; },
    get births() { return births; },
    get deaths() { return deaths; },
    get predationBites() { return predationBites; },
    get totalMeals() { return totalMeals; },
    get maxGeneration() { return maxGeneration; },
    get horizontalAcquisitions() { return horizontalAcquisitions; },
    get verticalAcquisitions() { return verticalAcquisitions; },
    get ejections() { return ejections; },
    get attemptedE() { return attemptedE; },
    get energyExchanged() { return energyExchanged; },
    get attemptedN() { return attemptedN; },
    get nutrientExchanged() { return nutrientExchanged; },
    get recipWindowHits() { return recipWindowHits; },
    get recipWindowTotal() { return recipWindowTotal; },
    get lateCarriedTicks() { return lateCarriedTicks; },
    get lateBodyTicks() { return lateBodyTicks; },
    matter,
    step,
    check,
  };
}

export type EndoWorld = ReturnType<typeof endo>;
export { DAY };
