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
  getLightShafts,
  makeFounderPolicy,
  type SensorReading,
} from "../plume/model.ts";

export type CiliaMode = "evolve" | "suction_off" | "solitary_only" | "unaligned_cancel";
export type MoteSource = "waste" | "carcass" | "feed";
export type FoodOrigin = "photo" | "leaf" | "prey" | "detritus";
export type ZooidContext = "solo" | "tip" | "interior";

export const MIN_MASS = 3;
export const FLOOR_Y = 58;
export const BASAL_REFUGE = 12;
export const TISSUE_BUILD_COST = 14;
export const CATABOLISM_RETURN = 9;
export const CARCASS_ENERGY = 9;
export const DIV_ENERGY_COST = 10;
export const LINK_ENERGY_COST = 4;
export const HANDLING_COOLDOWN = 6;
export const DIGESTION_PERIOD = 3;
export const Q_LIGHT = 115;

export const C_PUMP = 0.018;
export const SUCTION_THRESHOLD = 80;

export interface StolonLink {
  aId: number;
  bId: number;
  stretchTicks: number;
  lastFlux: number;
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
  lastSuctionTick: number;
}

export interface CiliaGenome extends MorphGenome {
  whiskerLen: number; // 0..5
  eyeSize: number; // 0..5
  stickProb: number; // 0..15 probability s/16 daughter stays tethered
  maxChain: number; // 3..10 colony size at which division releases a detached single-cell spore
  cilia: number; // 0..7 ciliary pumping intensity
  w: number[]; // 14 weights
}

export interface CiliaBody extends Point {
  id: number;
  parentId: number;
  founderId: number;
  generation: number;
  born: number;
  mass: number;
  energy: number;
  gut: GutItem[];
  genome: CiliaGenome;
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
  pumpedThisTick: boolean;
  context: ZooidContext;
  compId: number;
  compSize: number;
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

export interface CiliaOptions {
  mode?: CiliaMode;
  noMutation?: boolean;
  suctionThreshold?: number;
}

export function zooidRadius(mass: number): number {
  return 44 + 6 * mass;
}

export function predatorGape(g: CiliaGenome, geom: BodyGeometry): number {
  const jTot = g.ax.jaw + g.lat.jaw;
  return 145 + 28 * jTot * (0.65 + 0.75 * Math.sqrt(geom.jawCrushFactor));
}

export const FOUNDER_CILIA_GENOME: CiliaGenome = {
  budN: 2,
  angle: 4,
  aspect: 4,
  axialBias: 3,
  ax: { photo: 2, jaw: 2, gut: 1, fin: 2, vac: 1 },
  lat: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
  duty: 5,
  divMass: 14,
  whiskerLen: 2,
  eyeSize: 1,
  stickProb: 0, // Strictly solitary clonal founder
  maxChain: 6,
  cilia: 2,
  w: makeFounderPolicy(),
};

const round = Math.round;
const { cos, sin: msin, hypot, abs, max, min, PI, floor, exp, ceil } = Math;
const margin = round(W * 0.065);
const originTick = 174;

type TKey = keyof TissueMix;
const T_PAIRS: ReadonlyArray<readonly [TKey, TKey]> = [
  ["photo", "jaw"], ["photo", "gut"], ["photo", "fin"], ["photo", "vac"],
  ["jaw", "gut"], ["jaw", "fin"], ["jaw", "vac"],
  ["gut", "fin"], ["gut", "vac"], ["fin", "vac"],
];

export function cloneCiliaGenome(g: CiliaGenome): CiliaGenome {
  return { ...g, ax: { ...g.ax }, lat: { ...g.lat }, w: [...g.w] };
}

export function validateCiliaGenome(g: CiliaGenome): boolean {
  const okMix = (m: TissueMix) =>
    Number.isInteger(m.photo) && Number.isInteger(m.jaw) && Number.isInteger(m.gut) &&
    Number.isInteger(m.fin) && Number.isInteger(m.vac) &&
    m.photo >= 0 && m.jaw >= 0 && m.gut >= 0 && m.fin >= 0 && m.vac >= 0 && mixSum(m) === 8;
  if (!okMix(g.ax) || !okMix(g.lat) || g.w.length !== POLICY_LEN) return false;
  for (let i = 0; i < POLICY_LEN; i++) if (!Number.isInteger(g.w[i]) || g.w[i] < -15 || g.w[i] > 15) return false;
  return (
    Number.isInteger(g.budN) && g.budN >= 0 && g.budN <= 4 &&
    Number.isInteger(g.angle) && g.angle >= 1 && g.angle <= 7 &&
    Number.isInteger(g.aspect) && g.aspect >= 1 && g.aspect <= 8 &&
    Number.isInteger(g.axialBias) && g.axialBias >= 0 && g.axialBias <= 7 &&
    Number.isInteger(g.duty) && g.duty >= 1 && g.duty <= 8 &&
    Number.isInteger(g.divMass) && g.divMass >= 12 && g.divMass <= 22 && g.divMass % 2 === 0 &&
    Number.isInteger(g.whiskerLen) && g.whiskerLen >= 0 && g.whiskerLen <= 5 &&
    Number.isInteger(g.eyeSize) && g.eyeSize >= 0 && g.eyeSize <= 5 &&
    Number.isInteger(g.stickProb) && g.stickProb >= 0 && g.stickProb <= 15 &&
    Number.isInteger(g.maxChain) && g.maxChain >= 3 && g.maxChain <= 10 &&
    Number.isInteger(g.cilia) && g.cilia >= 0 && g.cilia <= 7
  );
}

/** Pure isotropic dead-zone helper: sums signed vectors first, then subtracts viscous threshold T on magnitude. */
export function computeSuctionExcess(
  sU: Float64Array,
  sV: Float64Array,
  sW: Float64Array,
  exU: Float64Array,
  exV: Float64Array,
  exW: Float64Array,
  threshold: number,
): number {
  let activeCells = 0;
  for (let i = 0; i < sU.length; i++) {
    const u = sU[i], v = sV[i], w = sW[i];
    const mag = hypot(u, v, w);
    if (mag > threshold && mag > 1e-9) {
      const sc = (mag - threshold) / mag;
      exU[i] = u * sc;
      exV[i] = v * sc;
      exW[i] = w * sc;
      activeCells++;
    } else {
      exU[i] = 0;
      exV[i] = 0;
      exW[i] = 0;
    }
  }
  return activeCells;
}

/**
 * Pure single-withdrawal conservative nutrient draw from upstream neighbors along -dominantAxis(ex).
 * Freezes source quantities before transport; resolves competing outgoing draws against one shared budget
 * so total withdrawals from any cell never exceed its frozen snapshot and incoming quanta cannot cascade.
 */
export function applySingleWithdrawalNutrientDraw(
  nutrient: Int32Array,
  exU: Float64Array,
  exV: Float64Array,
  exW: Float64Array,
  seed: number,
  t: number,
): number {
  const srcSnap = new Int32Array(nutrient);
  const reqBySrc = new Map<number, Array<{ dst: number; req: number }>>();

  for (let y = 0; y < Y; y++) {
    for (let z = 0; z < Z; z++) {
      for (let x = 0; x < X; x++) {
        const dst = x + X * (z + Z * y);
        const eu = exU[dst], ev = exV[dst], ew = exW[dst];
        const au = abs(eu), av = abs(ev), aw = abs(ew);
        const dom = max(au, av, aw);
        if (dom <= 0) continue;

        let sx = x, sy = y, sz = z;
        if (au >= av && au >= aw) sx = x + (eu > 0 ? -1 : 1);
        else if (av >= au && av >= aw) sy = y + (ev > 0 ? -1 : 1);
        else sz = z + (ew > 0 ? -1 : 1);

        if (sx < 0 || sx >= X || sy < 0 || sy >= Y || sz < 0 || sz >= Z) continue;
        const src = sx + X * (sz + Z * sy);
        const avail = srcSnap[src];
        if (avail <= 0) continue;

        const exact = (dom * avail) / 512;
        const base = floor(exact);
        const rem = exact - base;
        const roll = (key(seed, t, dst * 37 + src * 13 + 7) & 1023) / 1024;
        const req = min(avail, base + (roll < rem ? 1 : 0));
        if (req <= 0) continue;

        let list = reqBySrc.get(src);
        if (!list) { list = []; reqBySrc.set(src, list); }
        list.push({ dst, req });
      }
    }
  }

  let movedTotal = 0;
  for (const [src, list] of reqBySrc) {
    const avail = srcSnap[src];
    let sumReq = 0;
    for (let k = 0; k < list.length; k++) sumReq += list[k].req;
    if (sumReq <= avail) {
      for (let k = 0; k < list.length; k++) {
        const { dst, req } = list[k];
        nutrient[src] -= req;
        nutrient[dst] += req;
        movedTotal += req;
      }
    } else {
      // Competing draws resolved strictly against one shared frozen source budget
      const weights = list.map((it) => it.req);
      const alloc = new Array<number>(list.length).fill(0);
      apportionIntegers(avail, weights, alloc, key(seed, t, src * 53 + 19) % list.length);
      for (let k = 0; k < list.length; k++) {
        const amt = alloc[k];
        if (amt <= 0) continue;
        nutrient[src] -= amt;
        nutrient[list[k].dst] += amt;
        movedTotal += amt;
      }
    }
  }
  return movedTotal;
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

export function cilia(seed: number, options: CiliaOptions = {}) {
  const mode: CiliaMode = options.mode ?? "evolve";
  const noMutation = options.noMutation ?? false;
  const threshold = options.suctionThreshold ?? SUCTION_THRESHOLD;
  const allowAdhesion = mode !== "solitary_only";
  const applySuction = mode !== "suction_off";
  const unaligned = mode === "unaligned_cancel";

  const field = water();
  const sites: Site[] = [];
  const bodies: CiliaBody[] = [];
  const links: StolonLink[] = [];
  const snow: Mote[] = [];

  let nutrient = new Int32Array(N);
  let nutrientNext = new Int32Array(N);
  const bedCols = X * Z;
  const bedSediment = new Int32Array(bedCols);

  const sU = new Float64Array(N);
  const sV = new Float64Array(N);
  const sW = new Float64Array(N);
  const exU = new Float64Array(N);
  const exV = new Float64Array(N);
  const exW = new Float64Array(N);

  let t = 0;
  let serial = 0;
  let births = 0;
  let attachedBirths = 0;
  let colonySpores = 0;
  let deaths = 0;
  let predationDeaths = 0;
  let predationBites = 0;
  let energySharedTotal = 0;
  let matterSharedTotal = 0;
  let totalMeals = 0;
  let maxGeneration = 0;
  let col2BodyTicks = 0;
  let col3BodyTicks = 0;
  let lateBodyTicks = 0;
  let componentCount = 0;

  let nutrientDrawnTotal = 0;
  let motesDisplacedTotal = 0;
  let activeSuctionCellTicks = 0;
  let suctionCapturesSolo = 0;
  let suctionCapturesCol = 0;
  let pumpBeatsPaid = 0;
  let pumpBeatsDenied = 0;

  const compMembers = new Map<number, CiliaBody[]>();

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
    for (let i = 0; i < bodies.length; i++) addEmitter(bodies[i].x, bodies[i].y, bodies[i].z, 0.14 * (bodies[i].mass / 10));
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

  function gutTotal(g: CiliaGenome): number { return g.ax.gut + g.lat.gut; }
  function jawTotal(g: CiliaGenome): number { return g.ax.jaw + g.lat.jaw; }
  function gutCapOf(mass: number, g: CiliaGenome): number { return mass < MIN_MASS ? 0 : 2 + floor((mass * gutTotal(g)) / 24); }

  function expelExcessGut(b: CiliaBody) {
    const cap = gutCapOf(b.mass, b.genome);
    while (b.gut.length > cap) {
      const drop = b.gut.pop()!;
      snow.push({
        id: ++serial, source: "waste", born: t, settled: -1,
        x: b.x, y: b.y, z: b.z,
        energy: max(1, round(drop.energy * 0.5)),
        refractory: drop.refractory, tp: drop.tp, lastSuctionTick: -999,
      });
    }
  }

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
      energy: max(0, round(energy)), refractory: clip(round(refractory), 0, 10), tp, lastSuctionTick: -999,
    });
  }

  for (let k = 0; k < 56; k++) {
    const id = ++serial, r = key(seed, 29, id * 43);
    const gCopy = cloneCiliaGenome(FOUNDER_CILIA_GENOME);
    gCopy.cilia = (r >>> 16) & 3; // uniform 0..3 founder cilia, identical across all 4 arms
    bodies.push({
      id,
      x: clip(round(margin + ((r & 4095) * (W - 2 * margin)) / 4096), margin, W - margin),
      y: clip(round(FLOOR_Y + 60 + (((r >>> 12) & 1023) * (H - 360)) / 1024), FLOOR_Y, H - 160),
      z: clip(round(180 + (((r >>> 22) & 1023) * (L - 360)) / 1024), 140, L - 140),
      parentId: 0, founderId: id, generation: 0, born: 0,
      mass: 8, energy: 95, gut: [], genome: gCopy, geom: buildBodyGeometry(gCopy, 8),
      vx: 0, vy: 0, vz: 0, yaw: ((r & 1023) / 1024) * 2 * PI - PI, pitch: 0, vyaw: 0, vpitch: 0,
      cycleTick: (r >>> 10) & 7, stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
      pumpedThisTick: false,
      context: "solo", compId: id, compSize: 1, lastPhotons: 0, tp: 1.5, cooldown: 0,
      digestTick: (r >>> 14) % DIGESTION_PERIOD, lastMeal: -1, lastFood: null, lastDivide: -1, meals: 0, offspring: 0,
    });
  }
  for (let j = 0; j < 76; j++) {
    const r = key(seed, 11, serial + 1);
    emit(j < 24 ? "carcass" : "waste", ((r & 4095) * W) / 4096, (((r >>> 12) & 1023) * 600) / 1024, (((r >>> 22) & 1023) * L) / 1024, j < 24 ? 14 : 10, j < 24 ? 4 : 8, 1.5);
  }

  const TOTAL_MATTER = matter();

  function mutateMix(m: TissueMix, r: number) {
    const pair = T_PAIRS[(r >>> 2) % T_PAIRS.length];
    const fwd = ((r >>> 6) & 1) === 0;
    const d = fwd ? pair[0] : pair[1], rc = fwd ? pair[1] : pair[0];
    if (m[d] > 0 && m[rc] < 8) { m[d]--; m[rc]++; }
  }

  function mutateOne(g: CiliaGenome, r1: number, r2: number, r3: number, r4: number): CiliaGenome {
    const out = cloneCiliaGenome(g);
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
    if (((r3 >>> 12) & 7) === 0) { const c = out.divMass + (((r3 >>> 15) & 1) === 0 ? 2 : -2); if (c >= 12 && c <= 22) out.divMass = c; }
    if ((r4 & 3) === 0) { const c = out.whiskerLen + (((r4 >>> 2) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 5) out.whiskerLen = c; }
    if (((r4 >>> 3) & 3) === 0) { const c = out.eyeSize + (((r4 >>> 5) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 5) out.eyeSize = c; }
    if (((r4 >>> 6) & 3) === 0) { const c = out.stickProb + (((r4 >>> 8) & 1) === 0 ? 2 : -2); out.stickProb = clip(c, 0, 15); }
    if (((r4 >>> 9) & 3) === 0) { const c = out.maxChain + (((r4 >>> 11) & 1) === 0 ? 1 : -1); if (c >= 3 && c <= 10) out.maxChain = c; }
    if (((r4 >>> 20) & 3) === 0) { const c = out.cilia + (((r4 >>> 22) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 7) out.cilia = c; }
    const i1 = (r4 >>> 13) % POLICY_LEN;
    const d1 = ((r4 >>> 19) & 1) === 0 ? 1 : -1;
    out.w[i1] = clip(out.w[i1] + d1 * 2, -15, 15);
    return out;
  }

  function sedimentTotal(): number { let s = 0; for (let i = 0; i < bedCols; i++) s += bedSediment[i]; return s; }
  function nutrientTotal(): number { let s = 0; for (let i = 0; i < N; i++) s += nutrient[i]; return s; }

  function scatter(x: number, y: number, z: number) {
    const col = clip(x >> 9, 0, X - 1) + X * clip(z >> 9, 0, Z - 1);
    let lifted = 0;
    const avail = min(8, bedSediment[col]);
    for (let k = 0; k < avail; k++) {
      bedSediment[col]--;
      const r = key(seed, t, serial + k * 23);
      emit("feed", clip(x + ((r & 255) - 128), 64, W - 64), clip(y + (((r >>> 8) & 127) - 64), 120, H - 120), clip(z + (((r >>> 16) & 255) - 128), 96, L - 96), 18, 2, 1.0);
      lifted++;
    }
    return lifted;
  }

  function refreshWater() {
    field.drag.fill(0); field.shade.fill(0);
    for (const s of sites) { const i = cell(s); field.shade[i] += s.mass; field.drag[i] += s.mass >> 1; }
    for (const b of bodies) { const sh = round(b.geom.photoAreaTop * 0.4 + b.geom.armorShadeArea * 0.5); if (sh > 0) field.shade[cell(b)] += sh; }
    currents(field, originTick + t, "ocean");
  }
  refreshWater();

  function rebuildLiveComponents() {
    const aliveMap = new Map<number, CiliaBody>();
    const uf = new Map<number, number>();
    const deg = new Map<number, number>();
    for (const b of bodies) {
      if (b.mass >= MIN_MASS) { aliveMap.set(b.id, b); uf.set(b.id, b.id); deg.set(b.id, 0); }
    }
    let kept = 0;
    for (let i = 0; i < links.length; i++) {
      const lk = links[i];
      if (aliveMap.has(lk.aId) && aliveMap.has(lk.bId)) {
        links[kept++] = lk;
        deg.set(lk.aId, deg.get(lk.aId)! + 1);
        deg.set(lk.bId, deg.get(lk.bId)! + 1);
      }
    }
    links.length = kept;
    const find = (x: number): number => {
      let r = x;
      while (uf.get(r)! !== r) r = uf.get(r)!;
      let cur = x;
      while (cur !== r) { const nx = uf.get(cur)!; uf.set(cur, r); cur = nx; }
      return r;
    };
    for (const lk of links) {
      const ra = find(lk.aId), rb = find(lk.bId);
      if (ra !== rb) uf.set(ra, rb);
    }
    compMembers.clear();
    for (const b of aliveMap.values()) {
      const root = find(b.id);
      b.compId = root;
      let arr = compMembers.get(root);
      if (!arr) { arr = []; compMembers.set(root, arr); }
      arr.push(b);
    }
    for (const arr of compMembers.values()) {
      const sz = arr.length;
      for (const b of arr) {
        b.compSize = sz;
        const d = deg.get(b.id)!;
        b.context = d === 0 ? "solo" : d === 1 ? "tip" : "interior";
      }
    }
    componentCount = compMembers.size;
  }

  function stepColonyGraphAndSharing() {
    const byId = new Map<number, CiliaBody>();
    for (const b of bodies) byId.set(b.id, b);

    let kept = 0;
    for (let i = 0; i < links.length; i++) {
      const lk = links[i];
      const a = byId.get(lk.aId), b = byId.get(lk.bId);
      if (!a || !b) continue;
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      const dist = hypot(dx, dy, dz);
      if (dist > 260) {
        lk.stretchTicks++;
        if (lk.stretchTicks >= 8) continue;
      } else lk.stretchTicks = 0;
      if (dist > 95) {
        const imp = min(16, (dist - 95) * 0.16);
        const nx = dx / dist, ny = dy / dist, nz = dz / dist;
        const mA = max(4, a.mass + a.gut.length * 0.5), mB = max(4, b.mass + b.gut.length * 0.5);
        a.vx += (nx * imp) / mA; a.vy += (ny * imp) / mA; a.vz += (nz * imp) / mA;
        b.vx -= (nx * imp) / mB; b.vy -= (ny * imp) / mB; b.vz -= (nz * imp) / mB;
      }
      lk.lastFlux = 0;
      links[kept++] = lk;
    }
    links.length = kept;

    rebuildLiveComponents();

    if (links.length > 0 && (t & 3) === 0) {
      const snapE = new Map<number, number>();
      const outBudget = new Map<number, number>();
      const inRoom = new Map<number, number>();
      for (const b of bodies) {
        snapE.set(b.id, b.energy);
        outBudget.set(b.id, max(0, floor(b.energy - 18)));
        inRoom.set(b.id, max(0, floor(78 + b.mass * 10 - b.energy)));
      }
      for (const lk of links) {
        const a = byId.get(lk.aId)!, b = byId.get(lk.bId)!;
        const diff = snapE.get(a.id)! - snapE.get(b.id)!;
        const raw = floor(abs(diff) / 8);
        if (raw <= 0) continue;
        if (diff > 0) {
          const flux = min(raw, outBudget.get(a.id)!, inRoom.get(b.id)!);
          if (flux > 0) {
            a.energy -= flux; b.energy += flux;
            outBudget.set(a.id, outBudget.get(a.id)! - flux); inRoom.set(b.id, inRoom.get(b.id)! - flux);
            lk.lastFlux = flux; energySharedTotal += flux;
          }
        } else {
          const flux = min(raw, outBudget.get(b.id)!, inRoom.get(a.id)!);
          if (flux > 0) {
            b.energy -= flux; a.energy += flux;
            outBudget.set(b.id, outBudget.get(b.id)! - flux); inRoom.set(a.id, inRoom.get(a.id)! - flux);
            lk.lastFlux = -flux; energySharedTotal += flux;
          }
        }
      }
    }
    if (links.length > 0 && (t & 7) === 0) {
      const usedM = new Set<number>();
      for (const lk of links) {
        const a = byId.get(lk.aId)!, b = byId.get(lk.bId)!;
        if (usedM.has(a.id) || usedM.has(b.id)) continue;
        if (a.mass >= a.genome.divMass - 1 && b.mass < b.genome.divMass - 2 && a.mass > MIN_MASS + 2) {
          a.mass--; b.mass++;
          a.geom = buildBodyGeometry(a.genome, a.mass); b.geom = buildBodyGeometry(b.genome, b.mass);
          expelExcessGut(a);
          usedM.add(a.id); usedM.add(b.id); matterSharedTotal++;
        } else if (b.mass >= b.genome.divMass - 1 && a.mass < a.genome.divMass - 2 && b.mass > MIN_MASS + 2) {
          b.mass--; a.mass++;
          a.geom = buildBodyGeometry(a.genome, a.mass); b.geom = buildBodyGeometry(b.genome, b.mass);
          expelExcessGut(b);
          usedM.add(a.id); usedM.add(b.id); matterSharedTotal++;
        }
      }
    }
  }

  /** Frozen-step paid ciliary beating + signed vector superposition + isotropic dead-zone. */
  function buildSuctionField() {
    sU.fill(0); sV.fill(0); sW.fill(0);
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      b.pumpedThisTick = false;
      const c = b.genome.cilia;
      if (c <= 0) continue;
      const cost = c * C_PUMP;
      if (b.energy < cost) {
        pumpBeatsDenied++;
        continue;
      }
      b.energy -= cost;
      b.pumpedThisTick = true;
      pumpBeatsPaid++;

      let ix: number, iy: number, iz: number;
      if (unaligned) {
        const r = key(seed, t, b.id * 9973 + 31);
        const az = ((r & 1023) / 1024) * 2 * PI;
        const zU = (((r >>> 10) & 1023) / 1024) * 2 - 1;
        const rXY = Math.sqrt(max(0, 1 - zU * zU));
        ix = rXY * cos(az);
        iy = zU;
        iz = rXY * msin(az);
      } else {
        const cosP = cos(b.pitch);
        ix = -(cosP * cos(b.yaw));
        iy = -msin(b.pitch);
        iz = -(cosP * msin(b.yaw));
      }

      const ci = cell(b);
      const amp = c * 16;
      sU[ci] += ix * amp;
      sV[ci] += iy * amp;
      sW[ci] += iz * amp;
    }

    const active = computeSuctionExcess(sU, sV, sW, exU, exV, exW, threshold);
    if (applySuction) activeSuctionCellTicks += active;
  }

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

    if (applySuction) {
      nutrientDrawnTotal += applySingleWithdrawalNutrientDraw(nutrient, exU, exV, exW, seed, t);
    }
  }

  function stepPhotonsAndAutotrophy(sunBase: number, shafts: Array<{ x: number; z: number; sigma: number }>, meanRaw: number) {
    const cellBodies: CiliaBody[][] = Array.from({ length: N }, () => []);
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
          for (let k = 0; k < bs.length; k++) weights.push(max(0, round(bs[k].geom.photoAreaTop * 2.2)));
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
            const gain = ph * 0.90;
            b.energy = min(78 + b.mass * 10, b.energy + gain);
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
      const reqs: Array<{ kind: "body"; b: CiliaBody } | { kind: "site"; s: Site }> = [];
      for (const b of cellBodies[ci]) if (b.mass < 24 && b.energy >= TISSUE_BUILD_COST + 16 && b.geom.photoAreaTop >= 2.2) reqs.push({ kind: "body", b });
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
  }

  function stepSnow() {
    let kept = 0;
    for (let i = 0; i < snow.length; i++) {
      const p = snow[i], ci = cell(p), driftOn = p.y > 0 ? 1 : 0;
      let su = 0, sv = 0, sw = 0;
      if (applySuction && driftOn) {
        su = round(exU[ci] / 8);
        sv = round(exV[ci] / 8);
        sw = round(exW[ci] / 8);
        if (su !== 0 || sv !== 0 || sw !== 0) {
          motesDisplacedTotal++;
          p.lastSuctionTick = t;
        }
      }
      p.x = clip(p.x + (driftOn ? (field.u[ci] >> 1) + su : 0), 0, W - 1);
      p.z = clip(p.z + (driftOn ? (field.w[ci] >> 1) + sw : 0), 0, L - 1);
      const sink = p.source === "carcass" ? 8 : p.source === "feed" ? 4 : 9;
      p.y = clip(p.y + (driftOn ? round(field.v[ci] / 5) + sv : 0) - sink, 0, H - 1);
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

  function projectedColonyWidth(prey: CiliaBody, atkX: number, atkZ: number): number {
    const r0 = zooidRadius(prey.mass);
    if (prey.compSize <= 1) return 2 * r0;
    const members = compMembers.get(prey.compId);
    if (!members || members.length <= 1) return 2 * r0;
    const norm = hypot(atkX, atkZ);
    const px = norm > 1e-4 ? -atkZ / norm : 0;
    const pz = norm > 1e-4 ? atkX / norm : 1;
    let minP = -r0, maxP = r0;
    for (const m of members) {
      if (m.id === prey.id || m.mass < MIN_MASS) continue;
      const dx = m.x - prey.x, dy = m.y - prey.y, dz = m.z - prey.z;
      if (dx * dx + dy * dy + dz * dz > 260 * 260) continue;
      const proj = dx * px + dz * pz;
      const rm = zooidRadius(m.mass);
      if (proj - rm < minP) minP = proj - rm;
      if (proj + rm > maxP) maxP = proj + rm;
    }
    return maxP - minP;
  }

  function tryMouthContactFeed(b: CiliaBody, mx: number, my: number, mz: number, ax: number, az: number): boolean {
    if (b.cooldown > 0 || b.gut.length >= gutCapOf(b.mass, b.genome)) return false;
    const reach = 74 + b.geom.reach * 1.15;
    const reach2 = reach * reach;
    const jTot = jawTotal(b.genome);
    const jawForce = jTot * jTot * b.geom.jawCrushFactor;
    const mouthCell = clip(mx >> 9, 0, X - 1) + X * (clip(mz >> 9, 0, Z - 1) + Z * clip(my >> 9, 0, Y - 1));

    if (jawForce >= 10) {
      const gPred = predatorGape(b.genome, b.geom);
      let bi = bodyHead[mouthCell];
      while (bi !== -1) {
        const prey = bodies[bi];
        if (prey.id !== b.id && prey.compId !== b.compId && prey.mass >= MIN_MASS && dist2({ x: mx, y: my, z: mz }, prey) <= reach2) {
          const wProj = projectedColonyWidth(prey, ax, az);
          const swallow = clip((gPred - wProj + 40) / 80, 0.08, 1.0);
          const pTough = prey.geom.toughness * (1 + prey.mass * 0.07);
          const pBase = clip((jawForce - pTough * 0.42) / (jawForce + pTough * 0.65), 0.08, 0.90);
          const pBite = pBase * swallow;
          b.cooldown = HANDLING_COOLDOWN + ceil((2 * wProj) / max(60, gPred));
          const roll = (key(seed, t, b.id * 97 + prey.id) & 1023) / 1024;
          if (roll < pBite) {
            prey.mass--;
            if (prey.mass >= MIN_MASS) {
              prey.geom = buildBodyGeometry(prey.genome, prey.mass);
              expelExcessGut(prey);
            } else {
              predationDeaths++;
              rebuildLiveComponents();
            }
            b.gut.push({ energy: 17, refractory: 3, origin: "prey", tp: prey.tp });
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
        const pCatch = clip(0.28 + gutTotal(b.genome) * 0.06 + jTot * 0.03, 0.25, 0.9);
        b.cooldown = HANDLING_COOLDOWN - 2;
        if ((key(seed, t, b.id * 53 + m.id) & 1023) < pCatch * 1024) {
          b.gut.push({ energy: m.energy, refractory: m.refractory, origin: "detritus", tp: m.tp });
          b.lastMeal = t; b.lastFood = { id: m.id, x: m.x, y: m.y, z: m.z, origin: "detritus" };
          b.meals++; totalMeals++;
          if (t - m.lastSuctionTick <= 8) {
            if (b.compSize >= 2) suctionCapturesCol++;
            else suctionCapturesSolo++;
          }
          m.energy = -1;
          return true;
        }
        return false;
      }
      mi = moteNext[mi];
    }
    return false;
  }

  function digest(b: CiliaBody) {
    if (b.gut.length === 0) return;
    b.digestTick++;
    if (b.digestTick < DIGESTION_PERIOD) return;
    b.digestTick = 0;
    const item = b.gut.shift()!;
    const eff = clip(0.32 + gutTotal(b.genome) * 0.06 - item.refractory * 0.032, 0.14, 0.90);
    const gain = item.energy * eff;
    b.energy = min(78 + b.mass * 10, b.energy + gain);
    const alpha = clip(gain / (gain + 26), 0.04, 0.30);
    b.tp = b.tp * (1 - alpha) + (item.tp + 1.0) * alpha;
    if (b.mass < 24 && gain >= 4 && b.energy >= TISSUE_BUILD_COST + 14) {
      b.mass++; b.energy -= TISSUE_BUILD_COST; b.geom = buildBodyGeometry(b.genome, b.mass);
    } else nutrient[cell(b)]++;
  }

  function step() {
    t++;
    if ((t & 7) === 0) refreshWater();
    const sSky = sky(t + originTick, "ocean");
    const sunBase = max(0, round(sSky.sun * 0.45));
    const { shafts, meanRaw } = computeShaftNormalization(t);

    // Order: colony graph -> frozen paid suction -> nutrients + single-withdrawal draw -> photons -> snow advection -> hashes
    stepColonyGraphAndSharing();
    buildSuctionField();
    stepNutrients();
    stepPhotonsAndAutotrophy(sunBase, shafts, meanRaw);
    stepSnow();
    rebuildSpatialHashes();
    rebuildEmitterField();

    const nBodies = bodies.length;
    const degLive = new Map<number, number>();
    for (const b of bodies) degLive.set(b.id, 0);
    for (const lk of links) {
      degLive.set(lk.aId, (degLive.get(lk.aId) ?? 0) + 1);
      degLive.set(lk.bId, (degLive.get(lk.bId) ?? 0) + 1);
    }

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
        if (b.compSize >= 2) col2BodyTicks++;
        if (b.compSize >= 3) col3BodyTicks++;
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
      const eNorm = clip(b.energy / (78 + b.mass * 10), 0, 1);
      const gCap = max(1, gutCapOf(b.mass, b.genome));
      const gNorm = clip(b.gut.length / gCap, 0, 1);
      const { yawCmd, pitchCmd, throttle } = evalPlumePolicy(b.genome.w, sens, eNorm, gNorm);

      const organDrag = 1 + b.genome.whiskerLen * 0.025 + b.genome.eyeSize * 0.015 + b.genome.cilia * 0.02;
      const organMaint = b.genome.whiskerLen * 0.004 + b.genome.eyeSize * 0.004;

      const torqueMax = 0.14 + geom.turnLever * 0.03;
      const yawTorque = yawCmd * torqueMax, pitchTorque = pitchCmd * torqueMax * 0.85;
      const Irot = max(0.8, (geom.rotInertia / 12) * organDrag);
      const newVyaw = (b.vyaw + yawTorque / Irot) * 0.65;
      const newVpitch = (b.vpitch + pitchTorque / Irot) * 0.65;
      const newYaw = wrapAngle(b.yaw + newVyaw);
      const newPitch = clip(b.pitch + newVpitch, -1.0, 1.0);

      const ax = cos(newPitch) * cos(newYaw), ay = msin(newPitch), az = cos(newPitch) * msin(newYaw);
      if (b.mass >= MIN_MASS) {
        const mx = clip(round(b.x + ax * (34 + geom.reach * 0.55)), 0, W - 1);
        const my = clip(round(b.y + ay * (34 + geom.reach * 0.55)), 0, H - 1);
        const mz = clip(round(b.z + az * (34 + geom.reach * 0.55)), 0, L - 1);
        tryMouthContactFeed(b, mx, my, mz, ax, az);
      }

      const ci = cell(b);
      const uCell = field.u[ci] / 5, vCell = field.v[ci] / 5, wCell = field.w[ci] / 5;
      const mEff = max(4, b.mass + b.gut.length * 0.5);
      const stroking = b.cycleTick < b.genome.duty;
      const Tcycle = (38 + geom.thrustLever * 26) * throttle;
      const rawT = stroking ? Tcycle / b.genome.duty : 0;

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

      let normalLoad = 0, tractionForce = 0;
      if (b.y + nvy <= FLOOR_Y) {
        if (nvy < 0) { normalLoad = mEff * (FLOOR_Y - (b.y + nvy)); nvy = FLOOR_Y - b.y; }
        if (normalLoad > 0 && chi > 0) {
          const hNorm = hypot(ax, az);
          if (hNorm > 0.05) {
            const mu = 1.3 + min(0.8, geom.bedContactArea * 0.15);
            const fTrac = min(chi * rawT, mu * normalLoad);
            tractionForce = fTrac;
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
      const locoBurn = waterWork + slipLoss + turnWork + organMaint;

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

    const alive: CiliaBody[] = [];
    const newborns: CiliaBody[] = [];
    const liveCompSize = new Map<number, number>();
    for (const [root, arr] of compMembers) liveCompSize.set(root, arr.length);

    for (let i = 0; i < nBodies; i++) {
      const b = bodies[i], st = nextState[i];
      b.x = st.x; b.y = st.y; b.z = st.z;
      b.vx = st.vx; b.vy = st.vy; b.vz = st.vz;
      b.yaw = st.yaw; b.pitch = st.pitch; b.vyaw = st.vyaw; b.vpitch = st.vpitch;
      b.cycleTick = (b.cycleTick + 1) & 7;
      b.stroking = st.stroking; b.strokeForce = st.strokeForce;
      b.normalLoad = st.normalLoad; b.tractionForce = st.tractionForce;

      if (b.mass >= MIN_MASS) digest(b);

      const ci = cell(b);
      const age = t - b.born;
      const wear = age > 2000 ? (age - 2000) / 2600 : 0;
      const baseMaint = (b.mass * (6.0 + field.heat[ci] / 95)) / 720;
      const segMaint = b.geom.segCount * 0.015;
      const burn = max(0.085, baseMaint + segMaint + st.locoBurn + wear);
      b.energy -= burn;

      let massChanged = false;
      while (b.energy <= 0 && b.mass >= MIN_MASS) {
        b.mass--; b.energy += CATABOLISM_RETURN; nutrient[ci]++; massChanged = true;
        if (b.mass >= MIN_MASS) expelExcessGut(b);
      }

      if (b.mass < MIN_MASS) {
        deaths++;
        for (let u = 0; u < b.mass; u++) {
          const r = key(seed, t, b.id * 131 + u);
          emit("carcass", b.x + (r & 63) - 32, b.y + ((r >>> 6) & 63) - 32, b.z + ((r >>> 12) & 63) - 32, CARCASS_ENERGY, 5, b.tp);
        }
        for (let u = 0; u < b.gut.length; u++) {
          const item = b.gut[u], r = key(seed, t, b.id * 173 + u);
          emit("carcass", b.x + (r & 63) - 32, b.y + ((r >>> 6) & 63) - 32, b.z + ((r >>> 12) & 63) - 32, item.energy, item.refractory, item.tp);
        }
        b.mass = 0; b.gut.length = 0; continue;
      }
      if (massChanged) b.geom = buildBodyGeometry(b.genome, b.mass);

      if (b.mass >= b.genome.divMass && b.energy >= 26 + b.genome.divMass * 2) {
        const dMass = floor(b.mass / 2), pMass = b.mass - dMass;
        if (dMass >= MIN_MASS && pMass >= MIN_MASS) {
          const curCompSz = liveCompSize.get(b.compId) ?? 1;
          const curDeg = degLive.get(b.id) ?? 0;
          const rStick = key(seed, t, b.id * 613 + births);
          const atMaxChain = curCompSz >= b.genome.maxChain;
          const wantStick =
            allowAdhesion &&
            !atMaxChain &&
            curDeg < 3 &&
            links.length < 360 &&
            (rStick & 15) < b.genome.stickProb &&
            b.energy >= DIV_ENERGY_COST + LINK_ENERGY_COST + 16;

          const eAvail = b.energy - DIV_ENERGY_COST - (wantStick ? LINK_ENERGY_COST : 0);
          const dE = floor(eAvail / 2);
          b.mass = pMass; b.energy = min(78 + pMass * 10, eAvail - dE);
          b.lastDivide = t; b.offspring++; b.geom = buildBodyGeometry(b.genome, b.mass);

          const r1 = key(seed, t, b.id * 257 + births);
          const r2 = key(seed, t, b.id * 521 + births);
          const r3 = key(seed, t, b.id * 773 + births);
          const r4 = key(seed, t, b.id * 1031 + births);
          const childGenome = mutateOne(b.genome, r1, r2, r3, r4);
          const childGut: GutItem[] = [];
          const pCap = gutCapOf(b.mass, b.genome);
          const cCap = gutCapOf(dMass, childGenome);
          while (b.gut.length > pCap) {
            const gItem = b.gut.pop()!;
            if (childGut.length < cCap) childGut.push(gItem);
            else snow.push({ id: ++serial, source: "waste", born: t, settled: -1, x: b.x, y: b.y, z: b.z, energy: max(1, round(gItem.energy * 0.5)), refractory: gItem.refractory, tp: gItem.tp, lastSuctionTick: -999 });
          }
          births++;
          const nextGen = b.generation + 1;
          if (nextGen > maxGeneration) maxGeneration = nextGen;

          const childId = ++serial;
          const ang = ((r1 & 63) / 64) * 2 * PI;
          newborns.push({
            id: childId,
            x: clip(round(b.x + cos(ang) * 58), margin, W - margin),
            y: clip(round(b.y + ((r2 & 31) - 15)), FLOOR_Y, H - 160),
            z: clip(round(b.z + msin(ang) * 46), 140, L - 140),
            parentId: b.id, founderId: b.founderId, generation: nextGen, born: t,
            mass: dMass, energy: min(78 + dMass * 10, dE), gut: childGut,
            genome: childGenome, geom: buildBodyGeometry(childGenome, dMass),
            vx: b.vx, vy: b.vy, vz: b.vz, yaw: wrapAngle(b.yaw + (wantStick ? 0.12 : 0.5)), pitch: b.pitch,
            vyaw: 0, vpitch: 0, cycleTick: r2 & 7,
            stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
            pumpedThisTick: false,
            context: wantStick ? "tip" : "solo",
            compId: wantStick ? b.compId : childId,
            compSize: wantStick ? curCompSz + 1 : 1,
            lastPhotons: 0, tp: b.tp, cooldown: HANDLING_COOLDOWN, digestTick: r2 % DIGESTION_PERIOD,
            lastMeal: -1, lastFood: null, lastDivide: t, meals: 0, offspring: 0,
          });
          if (wantStick) {
            links.push({ aId: b.id, bId: childId, stretchTicks: 0, lastFlux: 0 });
            degLive.set(b.id, curDeg + 1);
            degLive.set(childId, 1);
            liveCompSize.set(b.compId, curCompSz + 1);
            attachedBirths++;
          } else if (atMaxChain && b.compSize >= 3) {
            colonySpores++;
          }
        }
      }
      alive.push(b);
    }

    bodies.length = 0;
    for (let i = 0; i < alive.length; i++) bodies.push(alive[i]);
    for (let i = 0; i < newborns.length; i++) bodies.push(newborns[i]);

    // Final live-endpoint prune + fresh components, sizes, and degree contexts BEFORE returning!
    rebuildLiveComponents();
  }

  function matter() {
    let sum = sedimentTotal() + nutrientTotal() + snow.length;
    for (let i = 0; i < sites.length; i++) sum += sites[i].mass;
    for (let i = 0; i < bodies.length; i++) sum += bodies[i].mass + bodies[i].gut.length;
    return sum;
  }

  function check() {
    for (let i = 0; i < N; i++) if (!Number.isInteger(nutrient[i]) || nutrient[i] < 0) throw Error(`Invalid N at ${i}`);
    for (let c = 0; c < bedCols; c++) if (!Number.isInteger(bedSediment[c]) || bedSediment[c] < 0) throw Error(`Invalid sed at ${c}`);
    if (matter() !== TOTAL_MATTER) throw Error(`Matter imbalance at t=${t}: got ${matter()}, expected ${TOTAL_MATTER}`);
    const liveIds = new Set<number>();
    const deg = new Map<number, number>();
    for (const b of bodies) {
      if (liveIds.has(b.id)) throw Error(`Duplicate body ID ${b.id} at t=${t}`);
      liveIds.add(b.id); deg.set(b.id, 0);
      if (!Number.isInteger(b.mass) || b.mass < MIN_MASS || !validateCiliaGenome(b.genome)) {
        throw Error(`Invalid CiliaBody ${b.id} at t=${t}`);
      }
      if (b.gut.length > gutCapOf(b.mass, b.genome)) {
        throw Error(`Gut overflow on body ${b.id} at t=${t}: ${b.gut.length} > ${gutCapOf(b.mass, b.genome)}`);
      }
    }
    const edgeSet = new Set<string>();
    const uf = new Map<number, number>();
    for (const id of liveIds) uf.set(id, id);
    const find = (x: number): number => { let r = x; while (uf.get(r)! !== r) r = uf.get(r)!; return r; };
    for (const lk of links) {
      if (!liveIds.has(lk.aId) || !liveIds.has(lk.bId) || lk.aId === lk.bId) {
        throw Error(`Invalid/dangling link (${lk.aId},${lk.bId}) at t=${t}`);
      }
      const keyStr = lk.aId < lk.bId ? `${lk.aId}-${lk.bId}` : `${lk.bId}-${lk.aId}`;
      if (edgeSet.has(keyStr)) throw Error(`Duplicate link ${keyStr} at t=${t}`);
      edgeSet.add(keyStr);
      deg.set(lk.aId, deg.get(lk.aId)! + 1);
      deg.set(lk.bId, deg.get(lk.bId)! + 1);
      const ra = find(lk.aId), rb = find(lk.bId);
      if (ra === rb) throw Error(`Cycle in stolon graph at t=${t}`);
      uf.set(ra, rb);
    }
    for (const [id, d] of deg) if (d > 3) throw Error(`Degree > 3 (${d}) on body ${id} at t=${t}`);
    const rootCounts = new Map<number, number>();
    for (const id of liveIds) {
      const r = find(id);
      rootCounts.set(r, (rootCounts.get(r) ?? 0) + 1);
    }
    if (t > 0 && rootCounts.size !== componentCount) {
      throw Error(`Component count mismatch at t=${t}: tracked ${componentCount} vs union-find ${rootCounts.size}`);
    }
    if (t > 0) {
      for (const b of bodies) {
        const expectedSz = rootCounts.get(find(b.id)) ?? 0;
        if (b.compSize !== expectedSz) {
          throw Error(`Body ${b.id} compSize mismatch at t=${t}: ${b.compSize} vs ${expectedSz}`);
        }
        const d = deg.get(b.id)!;
        const expectedCtx: ZooidContext = d === 0 ? "solo" : d === 1 ? "tip" : "interior";
        if (b.context !== expectedCtx) {
          throw Error(`Body ${b.id} context mismatch at t=${t}: ${b.context} vs ${expectedCtx}`);
        }
      }
    }
  }

  return {
    step, scatter, check, matter,
    getShafts: () => getLightShafts(t),
    field, get nutrient() { return nutrient; },
    sU, sV, sW, exU, exV, exW,
    sites, bodies, links, snow, mode,
    sky: () => sky(t + originTick, "ocean"),
    get t() { return t; },
    get births() { return births; },
    get attachedBirths() { return attachedBirths; },
    get colonySpores() { return colonySpores; },
    get deaths() { return deaths; },
    get predationDeaths() { return predationDeaths; },
    get predationBites() { return predationBites; },
    get energySharedTotal() { return energySharedTotal; },
    get matterSharedTotal() { return matterSharedTotal; },
    get totalMeals() { return totalMeals; },
    get maxGeneration() { return maxGeneration; },
    get col2FracLate() { return lateBodyTicks > 0 ? col2BodyTicks / lateBodyTicks : 0; },
    get col3FracLate() { return lateBodyTicks > 0 ? col3BodyTicks / lateBodyTicks : 0; },
    get componentCount() { return componentCount; },
    get nutrientDrawnTotal() { return nutrientDrawnTotal; },
    get motesDisplacedTotal() { return motesDisplacedTotal; },
    get activeSuctionCellTicks() { return activeSuctionCellTicks; },
    get suctionCapturesSolo() { return suctionCapturesSolo; },
    get suctionCapturesCol() { return suctionCapturesCol; },
    get pumpBeatsPaid() { return pumpBeatsPaid; },
    get pumpBeatsDenied() { return pumpBeatsDenied; },
    get totalMatter() { return TOTAL_MATTER; },
  };
}

export type Cilia = ReturnType<typeof cilia>;
export { DAY, H, L, W };
