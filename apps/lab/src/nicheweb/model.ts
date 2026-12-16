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

export type NicheWebMode = "evolve" | "stasis" | "constant_env" | "chem_flat";
export type MoteSource = "waste" | "carcass" | "feed";
export type FoodOrigin = "photo" | "leaf" | "prey" | "detritus";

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
export const STASIS_FREEZE_TICK = 8 * DAY; // 7,680 ticks
export const CHEM_POTENTIAL: readonly [number, number, number, number] = [0, 2, 4, 7];

// 6 exergonic enzyme pathways (rxIn > rxOut): 0:(3->2), 1:(3->1), 2:(3->0), 3:(2->1), 4:(2->0), 5:(1->0)
export const EXERGONIC_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [3, 2], [3, 1], [3, 0], [2, 1], [2, 0], [1, 0],
];

export function popcount8(x: number): number {
  let v = x & 255, c = 0;
  while (v) { v &= v - 1; c++; }
  return c;
}

export function bodyRadius(mass: number): number {
  return 44 * Math.cbrt(Math.max(1, mass));
}

export function predatorGape(mass: number, g: { ax: TissueMix; lat: TissueMix }): number {
  return bodyRadius(mass) * (1.25 + 0.25 * (g.ax.jaw + g.lat.jaw));
}

export function chemicalDose(preyToxinKey: number, predDetoxKey: number, activeToxin: number, activeDetox: number): number {
  if (activeToxin <= 0) return 0;
  const h = popcount8(preyToxinKey ^ predDetoxKey);
  return Math.max(0, 8 * activeToxin - activeDetox * (8 - h));
}

/** Frozen 112-guild taxonomy (zero arm/time/lineage labels!): (sizeBin 0..3, chemRole 0..6, keyClass 0..3). */
export function guildOf(mass: number, rxPath: number, rxRate: number, toxinKey: number): number {
  const sizeBin = Math.min(3, Math.floor(Math.log2(Math.max(1, mass))) >> 1);
  const chemRole = rxRate === 0 ? 0 : (rxPath % 6) + 1; // 0..6
  const keyClass = (toxinKey >>> 6) & 3; // 0..3
  return sizeBin * 28 + chemRole * 4 + keyClass; // 0..111
}

/** Exact matched integer sunBase schedule over 30 days: evolve/stasis/chem_flat have wave forcing; constant_env has exact same 30-day integer sum! */
export function buildMatchedSunSchedule(totalTicks: number, constantMode: boolean): Int32Array {
  const raw = new Int32Array(totalTicks);
  const varArr = new Int32Array(totalTicks);
  let sumVar = 0;
  for (let tk = 1; tk <= totalTicks; tk++) {
    const sSky = sky(tk + 174, "ocean");
    const base = Math.max(0, Math.round(sSky.sun * 0.48));
    raw[tk - 1] = base;
    // Multi-timescale forcing modulation (±28% across 6-day and 15-day waves)
    const mod = 1 + 0.22 * Math.sin((2 * Math.PI * tk) / (6 * DAY)) + 0.14 * Math.cos((2 * Math.PI * tk) / (15 * DAY));
    const v = Math.max(0, Math.round(base * mod));
    varArr[tk - 1] = v;
    sumVar += v;
  }
  if (!constantMode) return varArr;
  // Re-scale raw diurnal cycle to match sumVar EXACTLY in integers!
  let sumRaw = 0;
  for (let i = 0; i < totalTicks; i++) sumRaw += raw[i];
  const out = new Int32Array(totalTicks);
  if (sumRaw <= 0) return out;
  let used = 0;
  const rem = new Float64Array(totalTicks);
  for (let i = 0; i < totalTicks; i++) {
    const exact = (raw[i] * sumVar) / sumRaw;
    const fl = Math.floor(exact);
    out[i] = fl; rem[i] = exact - fl; used += fl;
  }
  let left = sumVar - used;
  // Deterministic largest-remainder distribution across daylight ticks
  const order = Array.from({ length: totalTicks }, (_, i) => i).filter((i) => raw[i] > 0);
  order.sort((a, b) => rem[b] - rem[a] || a - b);
  for (let k = 0; k < left; k++) out[order[k % order.length]]++;
  return out;
}

export interface ShadowTraits {
  rxPath: number; // 0..5
  rxRate: number; // 0..3
  toxinKey: number; // 0..255
  detoxKey: number; // 0..255
  divMass: number; // 4..32 even
}

export interface NicheWebGenome extends MorphGenome {
  rxPath: number; // 0..5
  rxRate: number; // 0..3
  toxinKey: number; // 0..255
  detoxKey: number; // 0..255
  toxinLoad: number; // 0..7
  detoxLoad: number; // 0..7
  whiskerLen: number;
  eyeSize: number;
  w: number[];
  shadow: ShadowTraits; // Strictly unexpressed realized-pedigree shadow!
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

export interface NicheWebBody extends Point {
  id: number;
  parentId: number;
  founderId: number;
  generation: number;
  born: number;
  cohortTag: number; // Used strictly in E1-Direct tournament (never read by physics!)
  mass: number;
  energy: number;
  gut: GutItem[];
  genome: NicheWebGenome;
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
  activeToxin: number;
  activeDetox: number;
  activeRxRate: number;
  lastPhotons: number;
  tp: number;
  cooldown: number;
  digestTick: number;
  lastMeal: number;
  lastFood: (Point & { id: number; origin: FoodOrigin }) | null;
  lastReject: number;
  lastDivide: number;
  meals: number;
  offspring: number;
}

export interface EnvSnapshot {
  chem: Int32Array;
  bedSediment: Int32Array;
  sites: Site[];
  snow: Mote[];
  t: number;
}

export interface NicheWebOptions {
  mode?: NicheWebMode;
  totalTicks?: number;
  noMutation?: boolean;
  shadowSalt?: number;
  envSnapshot?: EnvSnapshot;
  customFounders?: Array<{ genome: NicheWebGenome; mass: number; cohortTag: number; slotIdx: number }>;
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

export const FOUNDER_NICHEWEB_GENOME: NicheWebGenome = {
  budN: 2,
  angle: 4,
  aspect: 4,
  axialBias: 3,
  ax: { photo: 2, jaw: 2, gut: 1, fin: 2, vac: 1 },
  lat: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
  duty: 5,
  divMass: 10,
  rxPath: 0,
  rxRate: 1,
  toxinKey: 0,
  detoxKey: 0,
  toxinLoad: 2,
  detoxLoad: 2,
  whiskerLen: 2,
  eyeSize: 1,
  w: makeFounderPolicy(),
  shadow: { rxPath: 0, rxRate: 1, toxinKey: 0, detoxKey: 0, divMass: 10 },
};

export function cloneNicheWebGenome(g: NicheWebGenome): NicheWebGenome {
  return { ...g, ax: { ...g.ax }, lat: { ...g.lat }, w: [...g.w], shadow: { ...g.shadow } };
}

export function gutCapOf(mass: number, g: NicheWebGenome): number {
  if (mass < MIN_MASS) return 0;
  return 2 + floor((mass * (g.ax.gut + g.lat.gut)) / 8);
}

export function validateNicheWebGenome(g: NicheWebGenome): boolean {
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
    Number.isInteger(g.divMass) && g.divMass >= 4 && g.divMass <= 32 && g.divMass % 2 === 0 &&
    Number.isInteger(g.rxPath) && g.rxPath >= 0 && g.rxPath <= 5 &&
    Number.isInteger(g.rxRate) && g.rxRate >= 0 && g.rxRate <= 3 &&
    Number.isInteger(g.toxinKey) && g.toxinKey >= 0 && g.toxinKey <= 255 &&
    Number.isInteger(g.detoxKey) && g.detoxKey >= 0 && g.detoxKey <= 255 &&
    Number.isInteger(g.toxinLoad) && g.toxinLoad >= 0 && g.toxinLoad <= 7 &&
    Number.isInteger(g.detoxLoad) && g.detoxLoad >= 0 && g.detoxLoad <= 7 &&
    Number.isInteger(g.whiskerLen) && g.whiskerLen >= 0 && g.whiskerLen <= 5 &&
    Number.isInteger(g.eyeSize) && g.eyeSize >= 0 && g.eyeSize <= 5
  );
}

/** Deterministic Newman Q modularity on weighted undirected guild graph + degree-preserving edge-swap null! */
export function computeModularity(edgeWeights: Map<number, number>, seed: number): { q: number; qNull: number } {
  // Collapse directed (u,v) into undirected weighted adjacency over active guilds
  const adj = new Map<number, Map<number, number>>();
  let twoM = 0;
  const edgeList: Array<[number, number, number]> = [];
  for (const [packed, w] of edgeWeights.entries()) {
    if (w <= 0) continue;
    const u = packed >> 7, v = packed & 127;
    const a = u <= v ? u : v, b = u <= v ? v : u;
    if (!adj.has(a)) adj.set(a, new Map());
    if (!adj.has(b)) adj.set(b, new Map());
    adj.get(a)!.set(b, (adj.get(a)!.get(b) ?? 0) + w);
    if (a !== b) adj.get(b)!.set(a, (adj.get(b)!.get(a) ?? 0) + w);
    twoM += 2 * w;
    edgeList.push([a, b, w]);
  }
  const nodes = Array.from(adj.keys()).sort((a, b) => a - b);
  if (nodes.length < 2 || twoM <= 0) return { q: 0, qNull: 0 };

  const calcQ = (graph: Map<number, Map<number, number>>, total2M: number) => {
    const nList = Array.from(graph.keys()).sort((a, b) => a - b);
    const deg = new Map<number, number>();
    const comm = new Map<number, number>();
    for (const u of nList) {
      let d = 0;
      for (const [v, w] of graph.get(u)!.entries()) d += u === v ? 2 * w : w;
      deg.set(u, d);
      comm.set(u, u);
    }
    // Deterministic greedy label/merge passes (lowest-index tie breaking)
    for (let pass = 0; pass < 8; pass++) {
      let moved = false;
      for (const u of nList) {
        const curC = comm.get(u)!;
        const ki = deg.get(u)!;
        const candW = new Map<number, number>();
        for (const [v, w] of graph.get(u)!.entries()) {
          if (v === u) continue;
          const cv = comm.get(v)!;
          candW.set(cv, (candW.get(cv) ?? 0) + w);
        }
        const commDeg = new Map<number, number>();
        for (const x of nList) {
          const cx = comm.get(x)!;
          commDeg.set(cx, (commDeg.get(cx) ?? 0) + deg.get(x)!);
        }
        const curSumTot = (commDeg.get(curC) ?? 0) - ki;
        const curKin = candW.get(curC) ?? 0;
        let bestC = curC, bestGain = 0;
        const cands = Array.from(candW.keys()).sort((a, b) => a - b);
        for (const c of cands) {
          if (c === curC) continue;
          const gain = (candW.get(c)! - curKin) - (ki * ((commDeg.get(c) ?? 0) - curSumTot)) / total2M;
          if (gain > bestGain + 1e-12) { bestGain = gain; bestC = c; }
        }
        if (bestC !== curC) { comm.set(u, bestC); moved = true; }
      }
      if (!moved) break;
    }
    let qSum = 0;
    for (const u of nList) {
      const cu = comm.get(u)!;
      const du = deg.get(u)!;
      for (const v of nList) {
        if (comm.get(v) !== cu) continue;
        const auv = graph.get(u)!.get(v) ?? 0;
        qSum += (u === v ? 2 * auv : auv) - (du * deg.get(v)!) / total2M;
      }
    }
    return qSum / total2M;
  };

  const q = calcQ(adj, twoM);

  // Degree-preserving edge-swap null (average of 4 seeded rewired graphs)
  let qNullSum = 0;
  const nNull = 4;
  for (let rep = 0; rep < nNull; rep++) {
    const stubs: number[] = [];
    for (const [a, b, w] of edgeList) {
      const c = Math.min(20, Math.max(1, Math.round(w / 4)));
      for (let k = 0; k < c; k++) { stubs.push(a); stubs.push(b); }
    }
    // Seeded Fisher-Yates shuffle of stubs -> exact degree-preserving configuration model!
    for (let i = stubs.length - 1; i > 0; i--) {
      const j = key(seed, 36800 + rep, i) % (i + 1);
      const tmp = stubs[i]; stubs[i] = stubs[j]; stubs[j] = tmp;
    }
    const nullAdj = new Map<number, Map<number, number>>();
    let null2M = 0;
    for (let i = 0; i + 1 < stubs.length; i += 2) {
      const u = stubs[i], v = stubs[i + 1];
      if (!nullAdj.has(u)) nullAdj.set(u, new Map());
      if (!nullAdj.has(v)) nullAdj.set(v, new Map());
      nullAdj.get(u)!.set(v, (nullAdj.get(u)!.get(v) ?? 0) + 1);
      if (u !== v) nullAdj.get(v)!.set(u, (nullAdj.get(v)!.get(u) ?? 0) + 1);
      null2M += 2;
    }
    qNullSum += null2M > 0 ? calcQ(nullAdj, null2M) : 0;
  }
  return { q, qNull: qNullSum / nNull };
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

export function nicheweb(seed: number, options: NicheWebOptions = {}) {
  const mode: NicheWebMode = options.mode ?? "evolve";
  const totalTicks = options.totalTicks ?? 30 * DAY;
  const noMutationOpt = options.noMutation ?? false;
  const shadowSalt = options.shadowSalt ?? 0x36a077;
  const isStasis = mode === "stasis";
  const isConstant = mode === "constant_env";
  const isChemFlat = mode === "chem_flat";

  const sunSchedule = buildMatchedSunSchedule(totalTicks, isConstant);
  const field = water();
  const sites: Site[] = [];
  const bodies: NicheWebBody[] = [];
  const snow: Mote[] = [];

  let chem = new Int32Array(4 * N);
  let chemNext = new Int32Array(4 * N);
  const lastProducerGuild = new Int16Array(4 * N).fill(-1);
  const lastProducerShadowGuild = new Int16Array(4 * N).fill(-1);
  const bedCols = X * Z;
  const bedSediment = new Int32Array(bedCols);

  let t = 0;
  let serial = 0;
  let births = 0;
  let deaths = 0;
  let totalIncidentPhotons = 0;
  let totalReactions = 0;
  let totalEngulfs = 0;
  let totalNips = 0;
  let totalRejects = 0;
  let totalCrossFeed = 0;
  let maxGeneration = 0;

  // E2-Web window trackers (30 windows of 960 ticks each)
  const winReal: Array<Map<number, number>> = [];
  const winShadow: Array<Map<number, number>> = [];
  const winEventsReal: Array<number[]> = []; // capped event reservoir for exact matched-count rarefaction!
  let curWinReal = new Map<number, number>();
  let curWinShadow = new Map<number, number>();
  let curWinEvReal: number[] = [];
  let curWinEvSeen = 0;

  function recordInteraction(aG: number, tG: number, aSG: number, tSG: number, eType: 0 | 1 | 2 | 3) {
    const mReal = (eType << 14) | (aG << 7) | tG;
    const mShad = (eType << 14) | (aSG << 7) | tSG;
    curWinReal.set(mReal, (curWinReal.get(mReal) ?? 0) + 1);
    curWinShadow.set(mShad, (curWinShadow.get(mShad) ?? 0) + 1);
    // Reservoir sample up to 600 events per window for matched-count rarefaction (M=200)
    curWinEvSeen++;
    if (curWinEvReal.length < 600) {
      curWinEvReal.push(mReal);
    } else {
      const j = key(seed, t, curWinEvSeen * 37 + 36111) % curWinEvSeen;
      if (j < 600) curWinEvReal[j] = mReal;
    }
  }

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
  function gutTotal(g: NicheWebGenome): number { return g.ax.gut + g.lat.gut; }
  function jawTotal(g: NicheWebGenome): number { return g.ax.jaw + g.lat.jaw; }
  function maxEnergyOf(mass: number): number { return 64 + mass * 12; }

  function expelExcessGut(b: NicheWebBody) {
    const cap = gutCapOf(b.mass, b.genome);
    while (b.gut.length > cap) {
      const drop = b.gut.pop()!;
      snow.push({
        id: ++serial, source: "waste", born: t, settled: -1,
        x: b.x, y: b.y, z: b.z,
        energy: max(1, round(drop.energy * 0.5)), refractory: drop.refractory, tp: drop.tp,
      });
    }
  }

  function emit(source: MoteSource, x: number, y: number, z: number, energy: number, refractory: number, tp = 1.0) {
    snow.push({
      id: ++serial, source, born: t, settled: -1,
      x: clip(round(x), 0, W - 1), y: clip(round(y), 0, H - 1), z: clip(round(z), 0, L - 1),
      energy: max(0, round(energy)), refractory: clip(round(refractory), 0, 10), tp,
    });
  }

  // Initialize environment from snapshot (E1-Direct tournament) or fresh seeded world
  if (options.envSnapshot) {
    chem.set(options.envSnapshot.chem);
    bedSediment.set(options.envSnapshot.bedSediment);
    for (const s of options.envSnapshot.sites) sites.push({ ...s });
    for (const m of options.envSnapshot.snow) snow.push({ ...m });
  } else {
    for (let c = 0; c < bedCols; c++) bedSediment[c] = 8;
    for (let y = 0; y < Y; y++) {
      const perCell = y === 0 ? 4 : y === 1 ? 2 : y === 2 ? 2 : 1;
      for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) {
        const ci = x + X * (z + Z * y);
        chem[ci] = perCell; // C0
        if (y === 0) {
          if (isChemFlat) {
            chem[ci] += 2; // Conserve exact initial TOTAL_MATTER across all 4 arms!
          } else {
            chem[N + ci] = 1; // C1
            chem[2 * N + ci] = 1; // C2
          }
        }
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
        const s: Site = { id, col, x, y: 0, z, height: round(H * min(0.62, height)), capacity: 90, mass: 58 + ((r >>> 20) % 14), energy: 40 };
        tip(s); sites.push(s);
      }
    }
    for (let j = 0; j < 76; j++) {
      const r = key(seed, 11, serial + 1);
      emit(j < 24 ? "carcass" : "waste", ((r & 4095) * W) / 4096, (((r >>> 12) & 1023) * 600) / 1024, (((r >>> 22) & 1023) * L) / 1024, j < 24 ? 14 : 10, j < 24 ? 4 : 8, 1.5);
    }
  }

  if (options.customFounders) {
    // Deterministic checkerboard slots with slot-assigned IDs so swapping identical cohorts is BIT-FOR-BIT symmetric!
    const nF = options.customFounders.length;
    const sorted = [...options.customFounders].sort((a, b) => a.slotIdx - b.slotIdx);
    for (let k = 0; k < nF; k++) {
      const cf = sorted[k];
      const slot = cf.slotIdx;
      const id = 10000 + slot;
      serial = max(serial, id);
      const col = slot % 8, row = floor(slot / 8);
      const x = clip(round(margin + ((col + 0.5) / 8) * (W - 2 * margin)), margin, W - margin);
      const z = clip(round(200 + ((row + 0.5) / Math.max(1, Math.ceil(nF / 8))) * (L - 400)), 140, L - 140);
      const y = clip(FLOOR_Y + 200 + ((slot * 173) % (H - 520)), FLOOR_Y, H - 160);
      const gCopy = cloneNicheWebGenome(cf.genome);
      bodies.push({
        id, x, y, z,
        parentId: 0, founderId: id, generation: 0, born: 0, cohortTag: cf.cohortTag,
        mass: cf.mass, energy: 75, gut: [], genome: gCopy, geom: buildBodyGeometry(gCopy, cf.mass),
        vx: 0, vy: 0, vz: 0, yaw: ((slot % 8) / 8) * 2 * PI - PI, pitch: 0, vyaw: 0, vpitch: 0,
        cycleTick: slot & 7, stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
        activeToxin: 0, activeDetox: 0, activeRxRate: 0,
        lastPhotons: 0, tp: 1.5, cooldown: 0, digestTick: slot % DIGESTION_PERIOD,
        lastMeal: -1, lastFood: null, lastReject: -1, lastDivide: -1, meals: 0, offspring: 0,
      });
    }
  } else {
    for (let k = 0; k < 64; k++) {
      const id = ++serial, r = key(seed, 29, id * 43);
      const rk = key(seed, 3601, id * 71);
      const rSh = key(seed ^ shadowSalt, 3601, id * 71);
      const gCopy = cloneNicheWebGenome(FOUNDER_NICHEWEB_GENOME);
      gCopy.rxPath = rk % 6;
      gCopy.rxRate = 1 + ((rk >>> 3) & 1);
      gCopy.toxinKey = (rk >>> 5) & 255;
      gCopy.detoxKey = (rk >>> 13) & 255;
      gCopy.divMass = 6 + ((r >>> 16) % 8) * 2;
      if (shadowSalt === 0x36a077) {
        gCopy.shadow = {
          rxPath: gCopy.rxPath, rxRate: gCopy.rxRate,
          toxinKey: gCopy.toxinKey, detoxKey: gCopy.detoxKey, divMass: gCopy.divMass,
        };
      } else {
        gCopy.shadow = {
          rxPath: rSh % 6, rxRate: (rSh >>> 3) & 3,
          toxinKey: (rSh >>> 5) & 255, detoxKey: (rSh >>> 13) & 255,
          divMass: 4 + ((rSh >>> 21) % 15) * 2,
        };
      }
      const initMass = min(gCopy.divMass - 1, 3 + ((r >>> 20) % 5));
      bodies.push({
        id,
        x: clip(round(margin + ((r & 4095) * (W - 2 * margin)) / 4096), margin, W - margin),
        y: clip(round(FLOOR_Y + 60 + (((r >>> 12) & 1023) * (H - 360)) / 1024), FLOOR_Y, H - 160),
        z: clip(round(180 + (((r >>> 22) & 1023) * (L - 360)) / 1024), 140, L - 140),
        parentId: 0, founderId: id, generation: 0, born: 0, cohortTag: 0,
        mass: initMass, energy: 75, gut: [], genome: gCopy, geom: buildBodyGeometry(gCopy, initMass),
        vx: 0, vy: 0, vz: 0, yaw: ((r & 1023) / 1024) * 2 * PI - PI, pitch: 0, vyaw: 0, vpitch: 0,
        cycleTick: (r >>> 10) & 7, stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
        activeToxin: 0, activeDetox: 0, activeRxRate: 0,
        lastPhotons: 0, tp: 1.5, cooldown: 0, digestTick: (r >>> 14) % DIGESTION_PERIOD,
        lastMeal: -1, lastFood: null, lastReject: -1, lastDivide: -1, meals: 0, offspring: 0,
      });
    }
  }

  const TOTAL_MATTER = matter();

  function mutateMix(m: TissueMix, r: number) {
    const pair = T_PAIRS[(r >>> 2) % T_PAIRS.length];
    const fwd = ((r >>> 6) & 1) === 0;
    const d = fwd ? pair[0] : pair[1], rc = fwd ? pair[1] : pair[0];
    if (m[d] > 0 && m[rc] < 8) { m[d]--; m[rc]++; }
  }

  function mutateOne(g: NicheWebGenome, r1: number, r2: number, r3: number, r4: number, rChem: number, rShad: number): NicheWebGenome {
    const out = cloneNicheWebGenome(g);
    const frozen = noMutationOpt || (isStasis && t >= STASIS_FREEZE_TICK);
    if (frozen) return out;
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

    // Strictly domain-separated shadow mutations matching exact functional rates!
    if ((rShad & 7) === 0) out.shadow.toxinKey ^= 1 << ((rShad >>> 3) & 7);
    if (((rShad >>> 6) & 7) === 0) out.shadow.detoxKey ^= 1 << ((rShad >>> 9) & 7);
    if (((rShad >>> 12) & 7) === 0) out.shadow.divMass = clip(out.shadow.divMass + (((rShad >>> 15) & 1) === 0 ? 2 : -2), 4, 32);
    if (((rShad >>> 20) & 7) === 0) out.shadow.rxPath = (out.shadow.rxPath + (((rShad >>> 23) & 1) === 0 ? 1 : 5)) % 6;
    if (((rShad >>> 24) & 7) === 0) out.shadow.rxRate = clip(out.shadow.rxRate + (((rShad >>> 27) & 1) === 0 ? 1 : -1), 0, 3);
    return out;
  }

  function sedimentTotal(): number { let s = 0; for (let i = 0; i < bedCols; i++) s += bedSediment[i]; return s; }
  function chemTotal(): number { let s = 0; for (let i = 0; i < 4 * N; i++) s += chem[i]; return s; }

  function scatter(x: number, y: number, z: number) {
    const col = clip(x >> 9, 0, X - 1) + X * clip(z >> 9, 0, Z - 1);
    let lifted = 0;
    const avail = min(8, bedSediment[col]);
    for (let k = 0; k < avail; k++) {
      bedSediment[col]--;
      const r = key(seed, t, serial + k * 23);
      emit("feed", clip(x + ((r & 255) - 128), 64, W - 64), clip(y + (((r >>> 8) & 127) - 64), 120, H - 120), clip(z + (((r >>> 16) & 255) - 128), 96, L - 96), 16, 2, 1.0);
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

  function resolvePreContactUpkeep() {
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const costT = C_VENOM_UPKEEP * b.genome.toxinLoad;
      if (costT <= 0) b.activeToxin = 0;
      else if (b.energy >= costT) { b.energy -= costT; b.activeToxin = b.genome.toxinLoad; }
      else b.activeToxin = 0;

      const costD = C_VENOM_UPKEEP * b.genome.detoxLoad;
      if (costD <= 0) b.activeDetox = 0;
      else if (b.energy >= costD) { b.energy -= costD; b.activeDetox = b.genome.detoxLoad; }
      else b.activeDetox = 0;

      const costR = C_ENZYME_UPKEEP * b.genome.rxRate;
      if (costR <= 0) b.activeRxRate = 0;
      else if (b.energy >= costR) { b.energy -= costR; b.activeRxRate = b.genome.rxRate; }
      else b.activeRxRate = 0;
    }
  }

  function stepChemistryTransportAndCatalysis() {
    // Bed sediment mineralizes into C0
    for (let c = 0; c < bedCols; c++) {
      if (bedSediment[c] <= 0) continue;
      if ((key(seed, t, 4099 + c) & 31) < 4) { bedSediment[c]--; chem[c]++; }
    }

    // Conserved biological catalysis (C3->C2->C1->C0) in non-chem_flat modes
    if (!isChemFlat) {
      const nB = bodies.length;
      const off = nB > 0 ? key(seed, t, 36221) % nB : 0;
      for (let idx = 0; idx < nB; idx++) {
        const b = bodies[(idx + off) % nB];
        if (b.activeRxRate <= 0) continue;
        const [srcSp, dstSp] = EXERGONIC_PAIRS[b.genome.rxPath];
        const ci = cell(b);
        const sIdx = srcSp * N + ci, dIdx = dstSp * N + ci;
        const q = min(b.activeRxRate, chem[sIdx]);
        if (q <= 0) continue;
        chem[sIdx] -= q;
        chem[dIdx] += q;
        const dG = (CHEM_POTENTIAL[srcSp] - CHEM_POTENTIAL[dstSp]) * q;
        b.energy = min(maxEnergyOf(b.mass), b.energy + dG);
        totalReactions += q;
        const gSelf = guildOf(b.mass, b.genome.rxPath, b.genome.rxRate, b.genome.toxinKey);
        const gShad = guildOf(b.mass, b.genome.shadow.rxPath, b.genome.shadow.rxRate, b.genome.shadow.toxinKey);
        const prodG = lastProducerGuild[sIdx];
        const prodSG = lastProducerShadowGuild[sIdx];
        if (prodG >= 0 && prodG !== gSelf) {
          totalCrossFeed += q;
          recordInteraction(gSelf, prodG, gShad, prodSG >= 0 ? prodSG : gShad, 3);
        }
        lastProducerGuild[dIdx] = gSelf;
        lastProducerShadowGuild[dIdx] = gShad;
      }
    }

    // Advection + diffusion of each conserved chemical species
    chemNext.fill(0);
    const Q = 256, dstIdx = [0, 0, 0, 0, 0, 0, 0], wts = [0, 0, 0, 0, 0, 0, 0], alloc = [0, 0, 0, 0, 0, 0, 0];
    const maxSp = isChemFlat ? 1 : 4;
    for (let sp = 0; sp < maxSp; sp++) {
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
              apportionIntegers(amt, sliceW, sliceOut, (t + i + sp) % m);
              for (let k = 0; k < m; k++) chemNext[dstIdx[k]] += sliceOut[k];
            }
          }
        }
      }
    }
    const tmp = chem; chem = chemNext; chemNext = tmp;
  }

  function stepPhotonsAndAutotrophy(sunBase: number, shafts: Array<{ x: number; z: number; sigma: number }>, meanRaw: number) {
    const cellBodies: NicheWebBody[][] = Array.from({ length: N }, () => []);
    for (const b of bodies) { b.lastPhotons = 0; cellBodies[cell(b)].push(b); }
    const cellSites: Site[][] = Array.from({ length: N }, () => []);
    for (const st of sites) cellSites[cell(st)].push(st);

    // Exact column-apportioned incident photons matching sunBase * X * Z identically across evolve & constant_env!
    const colWeights = new Array<number>(X * Z);
    for (let z = 0; z < Z; z++) {
      const cz = (z + 0.5) * 512;
      for (let x = 0; x < X; x++) {
        const cx = (x + 0.5) * 512;
        colWeights[x + X * z] = max(1, round(evalShaftMultiplier(cx, cz, shafts, meanRaw) * 1000));
      }
    }
    const colPhotons = new Array<number>(X * Z).fill(0);
    const totalColPhotons = sunBase * X * Z;
    apportionIntegers(totalColPhotons, colWeights, colPhotons, t % (X * Z));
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
          apportionIntegers(absorbed, weights, shares, (t + ci) % weights.length);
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
                emit("feed", st.x, min(H - 120, st.y + 40), st.z, 16, 2, 1.0);
              }
            }
          }
        }
      }
    }

    // Phototroph & site uptake from C0 ONLY!
    for (let ci = 0; ci < N; ci++) {
      let avail = chem[ci]; if (avail <= 0) continue;
      const reqs: Array<{ kind: "body"; b: NicheWebBody } | { kind: "site"; s: Site }> = [];
      for (const b of cellBodies[ci]) if (b.mass < MAX_MASS && b.energy >= TISSUE_BUILD_COST + 10 && b.geom.photoAreaTop >= 1.5) reqs.push({ kind: "body", b });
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
      chem[ci] = avail;
    }
  }

  function stepSnow() {
    let kept = 0;
    for (let i = 0; i < snow.length; i++) {
      const p = snow[i], ci = cell(p), driftOn = p.y > 0 ? 1 : 0;
      p.x = clip(p.x + (driftOn ? field.u[ci] >> 1 : 0), 0, W - 1);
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

  function tryMouthContactFeed(b: NicheWebBody, mx: number, my: number, mz: number): boolean {
    const cap = gutCapOf(b.mass, b.genome);
    if (b.cooldown > 0 || b.gut.length >= cap) return false;
    const reach = bodyRadius(b.mass) + 46 + b.geom.reach * 0.9;
    const reach2 = reach * reach;
    const jTot = jawTotal(b.genome);
    const jawForce = jTot * jTot * b.geom.jawCrushFactor * (0.6 + 0.4 * Math.cbrt(b.mass));
    const mouthCell = clip(mx >> 9, 0, X - 1) + X * (clip(mz >> 9, 0, Z - 1) + Z * clip(my >> 9, 0, Y - 1));

    if (jawForce >= 7) {
      const gPred = predatorGape(b.mass, b.genome);
      let bi = bodyHead[mouthCell];
      while (bi !== -1) {
        const prey = bodies[bi];
        if (prey.id !== b.id && prey.mass >= MIN_MASS && dist2({ x: mx, y: my, z: mz }, prey) <= reach2) {
          const wPrey = 2 * bodyRadius(prey.mass);
          const pTough = prey.geom.toughness * (1 + prey.mass * 0.04);
          const pBase = clip((jawForce - pTough * 0.32) / (jawForce + pTough * 0.50), 0.16, 0.92);
          const room = cap - b.gut.length;
          const canEngulf = wPrey <= gPred && room >= prey.mass;
          const roll = (key(seed, t, b.id * 97 + prey.id) & 1023) / 1024;
          const swallow = canEngulf ? 1.0 : clip(gPred / max(1, wPrey), 0.12, 1.0);
          b.cooldown = HANDLING_COOLDOWN + (canEngulf ? prey.mass >> 1 : 1);

          if (roll < pBase * swallow) {
            const pG = guildOf(b.mass, b.genome.rxPath, b.genome.rxRate, b.genome.toxinKey);
            const vG = guildOf(prey.mass, prey.genome.rxPath, prey.genome.rxRate, prey.genome.toxinKey);
            const pSG = guildOf(b.mass, b.genome.shadow.rxPath, b.genome.shadow.rxRate, b.genome.shadow.toxinKey);
            const vSG = guildOf(prey.mass, prey.genome.shadow.rxPath, prey.genome.shadow.rxRate, prey.genome.shadow.toxinKey);

            const dose = isChemFlat ? 0 : chemicalDose(prey.genome.toxinKey, b.genome.detoxKey, prey.activeToxin, b.activeDetox);
            if (!isChemFlat && dose > 0) {
              const rejRoll = key(seed, t, b.id * 193 + prey.id * 7) & 63;
              if (rejRoll < dose) {
                const loss = min(max(0, b.energy), dose >> 2);
                b.energy -= loss; b.cooldown += 4; b.lastReject = t; totalRejects++;
                recordInteraction(pG, vG, pSG, vSG, 2);
                return false;
              }
            }
            const itemE = isChemFlat ? 17 : floor((17 * (64 - dose)) / 64);
            const itemRef = isChemFlat ? 3 : min(10, 3 + (dose >> 3));

            if (canEngulf) {
              const preyMassOrig = prey.mass;
              for (let u = 0; u < preyMassOrig; u++) b.gut.push({ energy: itemE, refractory: itemRef, origin: "prey", tp: prey.tp });
              while (prey.gut.length > 0) {
                const gi = prey.gut.pop()!;
                if (b.gut.length < cap) b.gut.push(gi);
                else snow.push({ id: ++serial, source: "waste", born: t, settled: -1, x: prey.x, y: prey.y, z: prey.z, energy: max(1, round(gi.energy * 0.5)), refractory: gi.refractory, tp: gi.tp });
              }
              prey.mass = 0; prey.energy = 0; prey.gut.length = 0;
              totalEngulfs++;
              recordInteraction(pG, vG, pSG, vSG, 0);
              b.lastMeal = t; b.lastFood = { id: prey.id, x: prey.x, y: prey.y, z: prey.z, origin: "prey" };
              b.meals++;
              return true;
            } else {
              prey.mass--;
              if (prey.mass >= MIN_MASS) {
                prey.geom = buildBodyGeometry(prey.genome, prey.mass);
                expelExcessGut(prey);
              } else {
                while (prey.gut.length > 0) {
                  const gi = prey.gut.pop()!;
                  snow.push({ id: ++serial, source: "carcass", born: t, settled: -1, x: prey.x, y: prey.y, z: prey.z, energy: gi.energy, refractory: gi.refractory, tp: gi.tp });
                }
                prey.mass = 0; prey.energy = 0;
              }
              b.gut.push({ energy: itemE, refractory: itemRef, origin: "prey", tp: prey.tp });
              totalNips++;
              recordInteraction(pG, vG, pSG, vSG, 1);
              b.lastMeal = t; b.lastFood = { id: prey.id, x: prey.x, y: prey.y, z: prey.z, origin: "prey" };
              b.meals++;
              return true;
            }
          }
          return false;
        }
        bi = bodyNext[bi];
      }
    }

    if (jawForce >= 6) {
      for (let i = 0; i < sites.length; i++) {
        const s = sites[i];
        if (s.mass > BASAL_REFUGE && dist2({ x: mx, y: my, z: mz }, s) <= reach2) {
          const pShear = clip(jawForce / (jawForce + 18), 0.12, 0.85);
          b.cooldown = HANDLING_COOLDOWN;
          if ((key(seed, t, b.id * 71 + s.id) & 1023) < pShear * 1024) {
            s.mass--; tip(s);
            b.gut.push({ energy: 15, refractory: 5, origin: "leaf", tp: 1.0 });
            b.lastMeal = t; b.lastFood = { id: s.id, x: s.x, y: s.y, z: s.z, origin: "leaf" };
            b.meals++;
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
          b.meals++; m.energy = -1;
          return true;
        }
        return false;
      }
      mi = moteNext[mi];
    }
    return false;
  }

  function digest(b: NicheWebBody) {
    if (b.gut.length === 0) return;
    b.digestTick++;
    if (b.digestTick < DIGESTION_PERIOD) return;
    b.digestTick = 0;
    const item = b.gut.shift()!;
    const eff = clip(0.32 + gutTotal(b.genome) * 0.06 - item.refractory * 0.032, 0.14, 0.90);
    const gain = item.energy * eff;
    b.energy = min(maxEnergyOf(b.mass), b.energy + gain);
    const alpha = clip(gain / (gain + 26), 0.04, 0.30);
    b.tp = b.tp * (1 - alpha) + (item.tp + 1.0) * alpha;
    if (b.mass < MAX_MASS && gain >= 4 && b.energy >= TISSUE_BUILD_COST + 10) {
      b.mass++; b.energy -= TISSUE_BUILD_COST; b.geom = buildBodyGeometry(b.genome, b.mass);
    } else {
      const sp = isChemFlat ? 0 : 3;
      const idx = sp * N + cell(b);
      chem[idx]++;
      lastProducerGuild[idx] = guildOf(b.mass, b.genome.rxPath, b.genome.rxRate, b.genome.toxinKey);
      lastProducerShadowGuild[idx] = guildOf(b.mass, b.genome.shadow.rxPath, b.genome.shadow.rxRate, b.genome.shadow.toxinKey);
    }
  }

  function step() {
    t++;
    if ((t & 7) === 0) refreshWater();
    const sunBase = sunSchedule[(t - 1) % sunSchedule.length];
    const { shafts, meanRaw } = computeShaftNormalization(t);

    resolvePreContactUpkeep();
    stepChemistryTransportAndCatalysis();
    stepPhotonsAndAutotrophy(sunBase, shafts, meanRaw);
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
      if (b.mass < MIN_MASS) continue;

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
      const eNorm = clip(b.energy / maxEnergyOf(b.mass), 0, 1);
      const gCap = max(1, gutCapOf(b.mass, b.genome));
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
      if (b.mass >= MIN_MASS) {
        const mx = clip(round(b.x + ax * (bodyRadius(b.mass) * 0.75 + geom.reach * 0.45)), 0, W - 1);
        const my = clip(round(b.y + ay * (bodyRadius(b.mass) * 0.75 + geom.reach * 0.45)), 0, H - 1);
        const mz = clip(round(b.z + az * (bodyRadius(b.mass) * 0.75 + geom.reach * 0.45)), 0, L - 1);
        tryMouthContactFeed(b, mx, my, mz);
      }

      const ci = cell(b);
      const uCell = field.u[ci] / 5, vCell = field.v[ci] / 5, wCell = field.w[ci] / 5;
      const mEff = max(1, b.mass + b.gut.length * 0.5);
      const stroking = b.cycleTick < b.genome.duty;
      const Tcycle = (26 + geom.thrustLever * 20) * Math.cbrt(max(1, b.mass) / 8) * throttle;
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

    const alive: NicheWebBody[] = [];
    const newborns: NicheWebBody[] = [];

    for (let i = 0; i < nBodies; i++) {
      const b = bodies[i], st = nextState[i];
      if (!st || b.mass < MIN_MASS) continue;

      b.x = st.x; b.y = st.y; b.z = st.z;
      b.vx = st.vx; b.vy = st.vy; b.vz = st.vz;
      b.yaw = st.yaw; b.pitch = st.pitch; b.vyaw = st.vyaw; b.vpitch = st.vpitch;
      b.cycleTick = (b.cycleTick + 1) & 7;
      b.stroking = st.stroking; b.strokeForce = st.strokeForce;
      b.normalLoad = st.normalLoad; b.tractionForce = st.tractionForce;

      digest(b);

      const ci = cell(b);
      const age = t - b.born;
      const wear = age > 1400 ? (age - 1400) / 2100 : 0;
      const baseMaint = (b.mass * (5.2 + field.heat[ci] / 95)) / 720;
      const segMaint = b.geom.segCount * 0.012;
      const burn = max(0.055, baseMaint + segMaint + st.locoBurn + wear);
      b.energy -= burn;

      let massChanged = false;
      while (b.energy <= 0 && b.mass >= MIN_MASS) {
        b.mass--; b.energy += CATABOLISM_RETURN;
        const sp = isChemFlat ? 0 : 3;
        chem[sp * N + ci]++;
        massChanged = true;
        if (b.mass >= MIN_MASS) expelExcessGut(b);
      }

      if (b.mass < MIN_MASS) {
        deaths++;
        for (let u = 0; u < b.gut.length; u++) {
          const item = b.gut[u], r = key(seed, t, b.id * 173 + u);
          emit("carcass", b.x + (r & 63) - 32, b.y + ((r >>> 6) & 63) - 32, b.z + ((r >>> 12) & 63) - 32, item.energy, item.refractory, item.tp);
        }
        b.mass = 0; b.energy = 0; b.gut.length = 0;
        continue;
      }
      if (massChanged) b.geom = buildBodyGeometry(b.genome, b.mass);

      if (b.mass >= b.genome.divMass && b.energy >= 18 + b.genome.divMass * 1.5 && alive.length + newborns.length < 560) {
        const dMass = floor(b.mass / 2), pMass = b.mass - dMass;
        if (dMass >= MIN_MASS && pMass >= MIN_MASS) {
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
          const childGut: GutItem[] = [];
          const pCap = gutCapOf(b.mass, b.genome);
          const cCap = gutCapOf(dMass, childGenome);
          while (b.gut.length > pCap) {
            const gItem = b.gut.pop()!;
            if (childGut.length < cCap) childGut.push(gItem);
            else snow.push({ id: ++serial, source: "waste", born: t, settled: -1, x: b.x, y: b.y, z: b.z, energy: max(1, round(gItem.energy * 0.5)), refractory: gItem.refractory, tp: gItem.tp });
          }
          births++;
          const nextGen = b.generation + 1;
          if (nextGen > maxGeneration) maxGeneration = nextGen;

          const childId = ++serial;
          const ang = ((r1 & 63) / 64) * 2 * PI;
          newborns.push({
            id: childId,
            x: clip(round(b.x + cos(ang) * 52), margin, W - margin),
            y: clip(round(b.y + ((r2 & 31) - 15)), FLOOR_Y, H - 160),
            z: clip(round(b.z + msin(ang) * 42), 140, L - 140),
            parentId: b.id, founderId: b.founderId, generation: nextGen, born: t, cohortTag: b.cohortTag,
            mass: dMass, energy: min(maxEnergyOf(dMass), dE), gut: childGut,
            genome: childGenome, geom: buildBodyGeometry(childGenome, dMass),
            vx: b.vx, vy: b.vy, vz: b.vz, yaw: wrapAngle(b.yaw + 0.5), pitch: b.pitch,
            vyaw: 0, vpitch: 0, cycleTick: r2 & 7,
            stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
            activeToxin: 0, activeDetox: 0, activeRxRate: 0,
            lastPhotons: 0, tp: b.tp, cooldown: HANDLING_COOLDOWN, digestTick: r2 % DIGESTION_PERIOD,
            lastMeal: -1, lastFood: null, lastReject: -1, lastDivide: t, meals: 0, offspring: 0,
          });
        }
      }
      alive.push(b);
    }

    bodies.length = 0;
    for (let i = 0; i < alive.length; i++) bodies.push(alive[i]);
    for (let i = 0; i < newborns.length; i++) bodies.push(newborns[i]);

    // Close 960-tick E2-Web window
    if (t > 0 && t % DAY === 0) {
      winReal.push(curWinReal);
      winShadow.push(curWinShadow);
      winEventsReal.push(curWinEvReal);
      curWinReal = new Map();
      curWinShadow = new Map();
      curWinEvReal = [];
      curWinEvSeen = 0;
    }
  }

  /** Export clean environmental snapshot for E1-Direct arena restoration (residents converted to conserved C3). */
  function takeEnvSnapshot(): EnvSnapshot {
    const snapChem = new Int32Array(chem);
    const sp = isChemFlat ? 0 : 3;
    for (const b of bodies) {
      snapChem[sp * N + cell(b)] += b.mass + b.gut.length;
    }
    return {
      chem: snapChem,
      bedSediment: new Int32Array(bedSediment),
      sites: sites.map((s) => ({ ...s })),
      snow: snow.map((m) => ({ ...m })),
      t,
    };
  }

  /** Compute E2-Web interaction-graph novelty, persistent & rarefied richness, and modularity vs degree-preserving null! */
  function evaluateE2Web() {
    const Wlen = winReal.length;
    const analyzeStream = (wins: Array<Map<number, number>>) => {
      const seenPre = new Set<number>();
      for (let w = 0; w < min(8, wins.length); w++) {
        for (const [m, c] of wins[w].entries()) if (c >= 8) seenPre.add(m);
      }
      const novelOnset = new Map<number, number>();
      let activity = 0;
      for (let w = 8; w < wins.length; w++) {
        for (const [m, c] of wins[w].entries()) {
          if (c < 8 || seenPre.has(m) || novelOnset.has(m)) continue;
          // Persist >= 8 in at least 3 of next 5 windows (or >= 2 if near end)
          let pers = 0;
          const endW = min(wins.length, w + 6);
          for (let w2 = w + 1; w2 < endW; w2++) if ((wins[w2].get(m) ?? 0) >= 8) pers++;
          const need = endW - (w + 1) >= 5 ? 3 : max(1, floor((endW - (w + 1)) / 2));
          if (pers >= need) novelOnset.set(m, w);
        }
      }
      for (const [m, onset] of novelOnset.entries()) {
        for (let w = onset; w < wins.length; w++) activity += wins[w].get(m) ?? 0;
      }
      return { novelCount: novelOnset.size, activity };
    };

    const realNov = analyzeStream(winReal);
    const shadNov = analyzeStream(winShadow);

    // Days 20..30 (windows 19..29) persistent richness, matched-count rarefied richness (M=200), and Newman Q
    const startW = max(0, Wlen - 10);
    let persSum = 0, rareSum = 0, winCnt = 0;
    const lateGraph = new Map<number, number>();
    for (let w = startW; w < Wlen; w++) {
      winCnt++;
      let rCnt = 0;
      for (const [m, c] of winReal[w].entries()) {
        if (c >= 8) rCnt++;
        const aG = (m >>> 7) & 127, tG = m & 127;
        const pairKey = (aG << 7) | tG;
        lateGraph.set(pairKey, (lateGraph.get(pairKey) ?? 0) + c);
      }
      persSum += rCnt;

      // Exact unbiased matched-count rarefaction (Fisher-Yates partial shuffle without replacement to M = 200)
      const evs = winEventsReal[w];
      if (evs.length > 0) {
        const take = min(200, evs.length);
        const pool = evs.slice();
        const uniq = new Set<number>();
        for (let k = 0; k < take; k++) {
          const j = k + (key(seed, 36977 + w * 31, k) % (pool.length - k));
          const tmp = pool[k]; pool[k] = pool[j]; pool[j] = tmp;
          uniq.add(pool[k]);
        }
        rareSum += uniq.size;
      }
    }
    const { q, qNull } = computeModularity(lateGraph, seed);
    return {
      novelMotifsReal: realNov.novelCount,
      novelMotifsShadow: shadNov.novelCount,
      novelMotifsExcess: realNov.novelCount - shadNov.novelCount,
      activityReal: realNov.activity,
      activityShadow: shadNov.activity,
      activityExcess: realNov.activity - shadNov.activity,
      persistentRichness: winCnt > 0 ? persSum / winCnt : 0,
      rarefiedRichness: winCnt > 0 ? rareSum / winCnt : 0,
      modularityQ: q,
      modularityNullQ: qNull,
      modularityExcess: q - qNull,
    };
  }

  function matter() {
    let sum = sedimentTotal() + chemTotal() + snow.length;
    for (let i = 0; i < sites.length; i++) sum += sites[i].mass;
    for (let i = 0; i < bodies.length; i++) sum += bodies[i].mass + bodies[i].gut.length;
    return sum;
  }

  function check() {
    for (let i = 0; i < 4 * N; i++) if (!Number.isInteger(chem[i]) || chem[i] < 0) throw Error(`Invalid chem at ${i}`);
    for (let c = 0; c < bedCols; c++) if (!Number.isInteger(bedSediment[c]) || bedSediment[c] < 0) throw Error(`Invalid sed at ${c}`);
    if (matter() !== TOTAL_MATTER) throw Error(`Matter imbalance at t=${t}: got ${matter()}, expected ${TOTAL_MATTER}`);
    const liveIds = new Set<number>();
    for (const b of bodies) {
      if (liveIds.has(b.id)) throw Error(`Duplicate body ID ${b.id} at t=${t}`);
      liveIds.add(b.id);
      if (!Number.isFinite(b.energy) || b.energy < 0) throw Error(`Invalid energy ${b.energy} on ${b.id} at t=${t}`);
      if (!Number.isInteger(b.mass) || b.mass < MIN_MASS || b.mass > MAX_MASS || !validateNicheWebGenome(b.genome)) {
        throw Error(`Invalid NicheWebBody ${b.id} at t=${t}`);
      }
      if (b.gut.length > gutCapOf(b.mass, b.genome)) throw Error(`Gut overflow on body ${b.id} at t=${t}`);
    }
  }

  return {
    step, scatter, check, matter, takeEnvSnapshot, evaluateE2Web,
    getShafts: () => getLightShafts(t),
    field, get chem() { return chem; },
    sites, bodies, snow, mode,
    sky: () => sky(t + originTick, "ocean"),
    get t() { return t; },
    get births() { return births; },
    get deaths() { return deaths; },
    get totalIncidentPhotons() { return totalIncidentPhotons; },
    get totalReactions() { return totalReactions; },
    get totalEngulfs() { return totalEngulfs; },
    get totalNips() { return totalNips; },
    get totalRejects() { return totalRejects; },
    get totalCrossFeed() { return totalCrossFeed; },
    get maxGeneration() { return maxGeneration; },
    get totalMatter() { return TOTAL_MATTER; },
  };
}

/** E1-Direct Head-to-Head Slot-Swapped Paired-RNG Tournament between Cohort A and Cohort B on a given Arena Snapshot! */
export function runDirectTournament(
  cohortA: ReadonlyArray<NicheWebBody>,
  cohortB: ReadonlyArray<NicheWebBody>,
  arenaSeed: number,
  envSnapshot?: EnvSnapshot,
  ticks = 5 * DAY,
): { shareA: number; shareAB: number; shareBA: number } {
  const rankPick = (arr: ReadonlyArray<NicheWebBody>, salt: number) =>
    [...arr]
      .sort((x, y) => (key(arenaSeed, salt, x.id) >>> 0) - (key(arenaSeed, salt, y.id) >>> 0))
      .slice(0, 32);

  const pickA = rankPick(cohortA, 36901);
  const pickB = rankPick(cohortB, 36901);
  const nPair = min(pickA.length, pickB.length);
  if (nPair === 0) return { shareA: 0.5, shareAB: 0.5, shareBA: 0.5 };

  // Matched pair masses per index so both cohorts start with EXACTLY equal initial matter & size distribution!
  const runOne = (swap: boolean) => {
    const founders: Array<{ genome: NicheWebGenome; mass: number; cohortTag: number; slotIdx: number }> = [];
    for (let i = 0; i < nPair; i++) {
      const m = max(MIN_MASS, min(16, round(0.5 * (pickA[i].mass + pickB[i].mass))));
      const slot0 = i * 2;
      const slot1 = i * 2 + 1;
      if (!swap) {
        founders.push({ genome: cloneNicheWebGenome(pickA[i].genome), mass: m, cohortTag: 1, slotIdx: slot0 });
        founders.push({ genome: cloneNicheWebGenome(pickB[i].genome), mass: m, cohortTag: 2, slotIdx: slot1 });
      } else {
        founders.push({ genome: cloneNicheWebGenome(pickB[i].genome), mass: m, cohortTag: 2, slotIdx: slot0 });
        founders.push({ genome: cloneNicheWebGenome(pickA[i].genome), mass: m, cohortTag: 1, slotIdx: slot1 });
      }
    }
    const arena = nicheweb(arenaSeed, { mode: "evolve", totalTicks: ticks, noMutation: true, envSnapshot, customFounders: founders });
    for (let k = 0; k < ticks; k++) arena.step();
    let mA = 0, mB = 0;
    for (const b of arena.bodies) {
      if (b.cohortTag === 1) mA += b.mass + b.gut.length;
      else if (b.cohortTag === 2) mB += b.mass + b.gut.length;
    }
    if (mA + mB === 0) return 0.5;
    return mA / (mA + mB);
  };

  const shareAB = runOne(false);
  const shareBA = runOne(true);
  return { shareA: 0.5 * (shareAB + shareBA), shareAB, shareBA };
}

export type NicheWebWorld = ReturnType<typeof nicheweb>;
export { DAY, H, L, W };
