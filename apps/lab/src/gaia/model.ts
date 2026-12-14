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
import {
  buildBodyGeometry,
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
  makeFounderPolicy,
} from "../plume/model.ts";
import { EXERGONIC_PAIRS, CHEM_POTENTIAL, C_ENZYME_UPKEEP, C_VENOM_UPKEEP } from "../accelerator/model.ts";
import { chemicalDose } from "../armsrace/model.ts";

export type GaiaMode = "gaia_evolve" | "gaia_stasis" | "constant_single_basin";

export const MIN_MASS = 1;
export const MAX_MASS = 128;
export const FLOOR_Y = 58;
export const BASAL_REFUGE = 12;
export const TISSUE_BUILD_COST = 16;
export const CATABOLISM_RETURN = 7;
export const DIV_ENERGY_COST = 8;
export const HANDLING_COOLDOWN = 4;
export const DIGESTION_PERIOD = 2;
export const Q_LIGHT = 115;
export const GAIA_TOTAL_DAYS = 300;
export const GAIA_TOTAL_TICKS = GAIA_TOTAL_DAYS * DAY; // 288,000
export const GAIA_FORK_TICK = 30 * DAY; // 28,800

const BED_COLS = X * Z;
const MAX_SITES = 48;
const MAX_GUT_PER_BODY = 256;
const GUT_MASK = MAX_GUT_PER_BODY - 1;
const MAX_EMITTERS = 8192;
const MAX_BODIES_BASIN = 768;
const MAX_SNOW_BASIN = 4096;
const POP_CAP_3B = 220; // per basin (660 total across 3 basins)
const POP_CAP_1B = 660; // matched total pop cap in 1-basin control

const round = Math.round;
const { cos, sin: msin, hypot, abs, max, min, PI, floor, exp, tanh, cbrt, log2 } = Math;
const margin = round(W * 0.065);
const originTick = 174;

export interface GaiaBasinProfile {
  name: string;
  lightWeight: number;
  tempOffset: number;
  turbidity: number;
  mineralRate: number;
}

export const GAIA_HETERO_PROFILES: readonly [GaiaBasinProfile, GaiaBasinProfile, GaiaBasinProfile] = [
  { name: "Sunlit Reef", lightWeight: 46, tempOffset: -30, turbidity: 0.90, mineralRate: 3 },
  { name: "Warm Lagoon", lightWeight: 34, tempOffset: +40, turbidity: 1.15, mineralRate: 4 },
  { name: "Deep Basin", lightWeight: 20, tempOffset: -10, turbidity: 1.40, mineralRate: 6 },
];

export const GAIA_SINGLE_PROFILE: GaiaBasinProfile = {
  name: "Homogeneous Ocean",
  lightWeight: 100,
  tempOffset: 0,
  turbidity: 1.15,
  mineralRate: 4,
};

const T_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [0, 2], [0, 3], [0, 4],
  [1, 2], [1, 3], [1, 4],
  [2, 3], [2, 4], [3, 4],
];

export interface GaiaGenome extends MorphGenome {
  whiskerLen: number;
  eyeSize: number;
  w: number[];
  rxPath: number;
  rxRate: number;
  toxinKey: number;
  detoxKey: number;
  toxinLoad: number;
  detoxLoad: number;
  // Full-schema realized-pedigree shadow copy (isolated from physics!)
  shRxPath: number;
  shRxRate: number;
  shToxinKey: number;
  shDetoxKey: number;
  shToxinLoad: number;
  shDetoxLoad: number;
  shDivMass: number;
}

export interface GaiaBodyView {
  id: number;
  basin: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  mass: number;
  energy: number;
  tp: number;
  generation: number;
  founderId: number;
  cohortTag: number;
  toxinLoad: number;
  detoxLoad: number;
  toxinKey: number;
  detoxKey: number;
  rxPath: number;
  rxRate: number;
  photo: number;
  jaw: number;
}

export interface GaiaCohortSample {
  mass: number;
  genome: GaiaGenome;
}

export interface GaiaArenaSnapshot {
  chem: Int32Array;
  bedSediment: Int32Array;
  sites: Array<{ id: number; col: number; x: number; y: number; z: number; height: number; capacity: number; mass: number; energy: number }>;
  snow: Array<{ id: number; src: number; born: number; settled: number; x: number; y: number; z: number; e: number; ref: number; tp: number }>;
}

export interface GaiaForkState {
  t: number;
  serial: number;
  births: number;
  deaths: number;
  maxGeneration: number;
  totalIncidentPhotons: bigint;
  totalMigrations: number;
  seenRealMotifs: number[];
  seenShadowMotifs: number[];
  basins: Array<{
    fieldU: Int16Array; fieldV: Int16Array; fieldW: Int16Array;
    fieldHeat: Uint16Array; fieldShade: Uint16Array; fieldDrag: Uint16Array;
    lastProdGuild: Int16Array; lastProdShGuild: Int16Array;
    chem: Int32Array;
    bedSediment: Int32Array;
    siteCount: number;
    siteId: Int32Array; siteCol: Int32Array; siteX: Int32Array; siteY: Int32Array; siteZ: Int32Array;
    siteHeight: Int32Array; siteCap: Int32Array; siteMass: Int32Array; siteEnergy: Float64Array;
    snowCount: number;
    mId: Int32Array; mSrc: Uint8Array; mBorn: Int32Array; mSettled: Int32Array;
    mX: Int32Array; mY: Int32Array; mZ: Int32Array; mE: Int32Array; mRef: Int32Array; mTp: Float64Array;
    bodyCount: number;
    bId: Int32Array; bParent: Int32Array; bFounder: Int32Array; bGen: Int32Array; bBorn: Int32Array;
    bMass: Int32Array; bCohort: Int8Array; bBirthBasin: Int8Array; bMigrated: Uint8Array;
    bX: Int32Array; bY: Int32Array; bZ: Int32Array;
    bVx: Float64Array; bVy: Float64Array; bVz: Float64Array;
    bYaw: Float64Array; bPitch: Float64Array; bVyaw: Float64Array; bVpitch: Float64Array;
    bE: Float64Array; bTp: Float64Array;
    bCool: Int32Array; bDig: Int32Array; bCyc: Int32Array;
    bActTox: Uint8Array; bActDet: Uint8Array; bActRx: Uint8Array;
    bLastPh: Int32Array; bLastRej: Int32Array; bLastDiv: Int32Array; bMeals: Int32Array; bOff: Int32Array;
    gBudN: Uint8Array; gAngle: Uint8Array; gAspect: Uint8Array; gAxBias: Uint8Array;
    gDuty: Uint8Array; gDivM: Uint8Array; gWhisk: Uint8Array; gEye: Uint8Array;
    gAx: Uint8Array; gLat: Uint8Array; gW: Int8Array;
    gRxPath: Uint8Array; gRxRate: Uint8Array; gToxKey: Uint8Array; gDetKey: Uint8Array;
    gToxLoad: Uint8Array; gDetLoad: Uint8Array;
    shRxPath: Uint8Array; shRxRate: Uint8Array; shToxKey: Uint8Array; shDetKey: Uint8Array;
    shToxLoad: Uint8Array; shDetLoad: Uint8Array; shDivM: Uint8Array;
    gutHead: Int32Array; gutLen: Int32Array;
    gutE: Int32Array; gutRef: Int32Array; gutOrig: Uint8Array; gutTp: Float64Array;
  }>;
}

export interface GaiaOptions {
  mode?: GaiaMode;
  totalTicks?: number;
  shadowSalt?: number;
  forkFrom?: GaiaForkState;
  noMutation?: boolean;
  /** Tournament arena overrides (single basin, exact slot-swapped pairing) */
  arenaSnapshot?: GaiaArenaSnapshot;
  customFounders?: Array<{ slotIdx: number; cohortTag: number; mass: number; genome: GaiaGenome }>;
}

export function bodyRadius(mass: number): number {
  return round(42 * cbrt(max(1, mass)));
}

export function maxEnergyOf(mass: number): number {
  return 26 + mass * 12;
}

export function gutCapOfRaw(mass: number, gutSum: number): number {
  if (mass < MIN_MASS) return 0;
  return min(MAX_GUT_PER_BODY, 2 + floor((mass * gutSum) / 8));
}

function cellOf(x: number, y: number, z: number): number {
  return clip(x >> 9, 0, X - 1) + X * (clip(z >> 9, 0, Z - 1) + Z * clip(y >> 9, 0, Y - 1));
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

function apportionNoAlloc(total: number, weights: Int32Array, n: number, out: Int32Array, rem: Float64Array, tieOffset: number) {
  let wSum = 0;
  for (let i = 0; i < n; i++) wSum += weights[i];
  if (total <= 0 || wSum <= 0) {
    for (let i = 0; i < n; i++) out[i] = 0;
    return;
  }
  let used = 0;
  for (let i = 0; i < n; i++) {
    const exact = (total * weights[i]) / wSum;
    const fl = floor(exact);
    out[i] = fl;
    rem[i] = exact - fl;
    used += fl;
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

/**
 * Exact integer total-photon schedule for all `totalTicks` ticks across the ENTIRE world (all basins combined).
 * Variable forcing combines multi-timescale sinusoidal waves + conserved mild dimming pulses (never dark!).
 * Constant schedule distributes the EXACT SAME BigInt total integer photons evenly across all `totalTicks` ticks!
 */
export function buildGaiaPhotonSchedule(totalTicks: number, isConstant: boolean): { schedule: Int32Array; exactTotal: bigint } {
  const varSched = new Int32Array(totalTicks);
  let totalSum = 0n;
  for (let tk = 1; tk <= totalTicks; tk++) {
    const sSky = sky(tk + originTick, "ocean");
    const base = round(sSky.sun * 0.48);
    // Multi-timescale wave + periodic dimming troughs (e.g., Days 110..118 and 210..218 at 60%, zero oracle kills!)
    const day = (tk - 1) / DAY;
    const wave = 1.0 + 0.14 * msin((2 * PI * tk) / (25 * DAY)) + 0.08 * cos((2 * PI * tk) / (70 * DAY));
    const dimPulse = (day >= 110 && day < 118) || (day >= 210 && day < 218) ? 0.62 : 1.0;
    // Scale by 3*BED_COLS directly so integer photon parity across 3-basin and 1-basin is EXACT!
    const perTick = max(0, round(base * wave * dimPulse)) * 3 * BED_COLS;
    varSched[tk - 1] = perTick;
    totalSum += BigInt(perTick);
  }
  if (!isConstant) return { schedule: varSched, exactTotal: totalSum };
  const constSched = new Int32Array(totalTicks);
  const q = Number(totalSum / BigInt(totalTicks));
  const r = Number(totalSum % BigInt(totalTicks));
  for (let i = 0; i < totalTicks; i++) constSched[i] = q + (i < r ? 1 : 0);
  let verify = 0n;
  for (let i = 0; i < totalTicks; i++) verify += BigInt(constSched[i]);
  if (verify !== totalSum) throw new Error(`Photon parity mismatch: ${verify} !== ${totalSum}`);
  return { schedule: constSched, exactTotal: totalSum };
}

/** 112-guild ecological interaction detector (4 mass bins × 7 chemistry/catalysis classes × 4 toxin-key quartiles). */
export function gaiaGuildOf(mass: number, rxPath: number, rxRate: number, toxinKey: number): number {
  const mBin = mass <= 4 ? 0 : mass <= 10 ? 1 : mass <= 22 ? 2 : 3;
  const chemClass = rxRate === 0 ? 0 : 1 + (rxPath % 6);
  const kBin = (toxinKey >>> 6) & 3;
  return (mBin * 7 + chemClass) * 4 + kBin;
}

export function cloneGaiaGenome(g: GaiaGenome): GaiaGenome {
  return { ...g, ax: { ...g.ax }, lat: { ...g.lat }, w: [...g.w] };
}

export function computeNewmanModularity(edgeCounts: Map<number, number>, seed: number): { q: number; qNull: number } {
  const adj = new Map<number, Map<number, number>>();
  const nodes = new Set<number>();
  let total2M = 0;
  for (const [enc, w] of edgeCounts.entries()) {
    if (w <= 0) continue;
    const u = Math.floor(enc / 112), v = enc % 112;
    nodes.add(u); nodes.add(v);
    if (!adj.has(u)) adj.set(u, new Map());
    if (!adj.has(v)) adj.set(v, new Map());
    adj.get(u)!.set(v, (adj.get(u)!.get(v) ?? 0) + w);
    if (u !== v) adj.get(v)!.set(u, (adj.get(v)!.get(u) ?? 0) + w);
    total2M += 2 * w;
  }
  const nList = Array.from(nodes).sort((a, b) => a - b);
  if (nList.length < 2 || total2M <= 0) return { q: 0, qNull: 0 };

  function greedyQ(graph: Map<number, Map<number, number>>): number {
    const deg = new Map<number, number>();
    const comm = new Map<number, number>();
    let g2M = 0;
    for (const u of nList) {
      let d = 0;
      for (const [v, w] of graph.get(u)!.entries()) d += u === v ? 2 * w : w;
      deg.set(u, d); comm.set(u, u); g2M += d;
    }
    if (g2M <= 0) return 0;
    for (let pass = 0; pass < 8; pass++) {
      let moved = false;
      for (const u of nList) {
        const curC = comm.get(u)!, ki = deg.get(u)!;
        const candW = new Map<number, number>();
        for (const [v, w] of graph.get(u)!.entries()) {
          if (v === u) continue;
          const cv = comm.get(v)!;
          candW.set(cv, (candW.get(cv) ?? 0) + w);
        }
        const commDeg = new Map<number, number>();
        for (const x of nList) { const cx = comm.get(x)!; commDeg.set(cx, (commDeg.get(cx) ?? 0) + deg.get(x)!); }
        const curSumTot = (commDeg.get(curC) ?? 0) - ki;
        const curKin = candW.get(curC) ?? 0;
        let bestC = curC, bestGain = 0;
        const cands = Array.from(candW.keys()).sort((a, b) => a - b);
        for (const c of cands) {
          if (c === curC) continue;
          const gain = (candW.get(c)! - curKin) - (ki * ((commDeg.get(c) ?? 0) - curSumTot)) / g2M;
          if (gain > bestGain + 1e-12) { bestGain = gain; bestC = c; }
        }
        if (bestC !== curC) { comm.set(u, bestC); moved = true; }
      }
      if (!moved) break;
    }
    let qSum = 0;
    for (const u of nList) {
      const cu = comm.get(u)!, du = deg.get(u)!;
      for (const v of nList) {
        if (comm.get(v) !== cu) continue;
        const auv = graph.get(u)!.get(v) ?? 0;
        qSum += (u === v ? 2 * auv : auv) - (du * deg.get(v)!) / g2M;
      }
    }
    return qSum / g2M;
  }

  const q = greedyQ(adj);
  const stubs: number[] = [];
  for (const [enc, w] of edgeCounts.entries()) {
    const u = Math.floor(enc / 112), v = enc % 112;
    const capW = min(w, 60);
    for (let k = 0; k < capW; k++) { stubs.push(u); stubs.push(v); }
  }
  let qNullSum = 0;
  const nNull = 6;
  for (let rep = 0; rep < nNull; rep++) {
    const perm = [...stubs];
    for (let i = perm.length - 1; i > 0; i--) {
      const j = key(seed, 4088 + rep, i) % (i + 1);
      const tmp = perm[i]; perm[i] = perm[j]; perm[j] = tmp;
    }
    const gNull = new Map<number, Map<number, number>>();
    for (const u of nList) gNull.set(u, new Map());
    for (let k = 0; k + 1 < perm.length; k += 2) {
      const u = perm[k], v = perm[k + 1];
      gNull.get(u)!.set(v, (gNull.get(u)!.get(v) ?? 0) + 1);
      if (u !== v) gNull.get(v)!.set(u, (gNull.get(v)!.get(u) ?? 0) + 1);
    }
    qNullSum += greedyQ(gNull);
  }
  return { q, qNull: qNullSum / nNull };
}

function makeBasinStorage(profile: GaiaBasinProfile, idx: number, maxBodies: number, maxSnow: number) {
  const CAP2 = maxBodies * 2;
  return {
    idx,
    profile,
    field: water(),
    chem: new Int32Array(4 * N),
    chemNext: new Int32Array(4 * N),
    lastProdGuild: new Int16Array(4 * N).fill(-1),
    lastProdShGuild: new Int16Array(4 * N).fill(-1),
    bedSediment: new Int32Array(BED_COLS),
    siteId: new Int32Array(MAX_SITES), siteCol: new Int32Array(MAX_SITES),
    siteX: new Int32Array(MAX_SITES), siteY: new Int32Array(MAX_SITES), siteZ: new Int32Array(MAX_SITES),
    siteHeight: new Int32Array(MAX_SITES), siteCap: new Int32Array(MAX_SITES), siteMass: new Int32Array(MAX_SITES),
    siteEnergy: new Float64Array(MAX_SITES),
    siteCount: 0,
    mId: new Int32Array(maxSnow), mSrc: new Uint8Array(maxSnow), mBorn: new Int32Array(maxSnow), mSettled: new Int32Array(maxSnow),
    mX: new Int32Array(maxSnow), mY: new Int32Array(maxSnow), mZ: new Int32Array(maxSnow),
    mE: new Int32Array(maxSnow), mRef: new Int32Array(maxSnow), mTp: new Float64Array(maxSnow),
    snowCount: 0,
    bodyCount: 0,
    maxBodies,
    maxSnow,
    bId: new Int32Array(CAP2), bParent: new Int32Array(CAP2), bFounder: new Int32Array(CAP2),
    bGen: new Int32Array(CAP2), bBorn: new Int32Array(CAP2), bMass: new Int32Array(CAP2),
    bCohort: new Int8Array(CAP2), bBirthBasin: new Int8Array(CAP2), bMigrated: new Uint8Array(CAP2),
    bX: new Int32Array(CAP2), bY: new Int32Array(CAP2), bZ: new Int32Array(CAP2),
    bVx: new Float64Array(CAP2), bVy: new Float64Array(CAP2), bVz: new Float64Array(CAP2),
    bYaw: new Float64Array(CAP2), bPitch: new Float64Array(CAP2), bVyaw: new Float64Array(CAP2), bVpitch: new Float64Array(CAP2),
    bE: new Float64Array(CAP2), bTp: new Float64Array(CAP2),
    bCool: new Int32Array(CAP2), bDig: new Int32Array(CAP2), bCyc: new Int32Array(CAP2),
    bActTox: new Uint8Array(CAP2), bActDet: new Uint8Array(CAP2), bActRx: new Uint8Array(CAP2),
    bLastPh: new Int32Array(CAP2), bLastRej: new Int32Array(CAP2), bLastDiv: new Int32Array(CAP2),
    bMeals: new Int32Array(CAP2), bOff: new Int32Array(CAP2),
    gBudN: new Uint8Array(CAP2), gAngle: new Uint8Array(CAP2), gAspect: new Uint8Array(CAP2), gAxBias: new Uint8Array(CAP2),
    gDuty: new Uint8Array(CAP2), gDivM: new Uint8Array(CAP2), gWhisk: new Uint8Array(CAP2), gEye: new Uint8Array(CAP2),
    gAx: new Uint8Array(CAP2 * 5), gLat: new Uint8Array(CAP2 * 5),
    gW: new Int8Array(CAP2 * POLICY_LEN),
    gRxPath: new Uint8Array(CAP2), gRxRate: new Uint8Array(CAP2),
    gToxKey: new Uint8Array(CAP2), gDetKey: new Uint8Array(CAP2),
    gToxLoad: new Uint8Array(CAP2), gDetLoad: new Uint8Array(CAP2),
    shRxPath: new Uint8Array(CAP2), shRxRate: new Uint8Array(CAP2),
    shToxKey: new Uint8Array(CAP2), shDetKey: new Uint8Array(CAP2),
    shToxLoad: new Uint8Array(CAP2), shDetLoad: new Uint8Array(CAP2),
    shDivM: new Uint8Array(CAP2),
    gmPhotoTop: new Float64Array(CAP2), gmArmorShade: new Float64Array(CAP2), gmReach: new Float64Array(CAP2),
    gmJawCrush: new Float64Array(CAP2), gmTough: new Float64Array(CAP2), gmTurnLev: new Float64Array(CAP2),
    gmRotI: new Float64Array(CAP2), gmThrustLev: new Float64Array(CAP2), gmNetDens: new Float64Array(CAP2),
    gmFrontDrag: new Float64Array(CAP2), gmLatDrag: new Float64Array(CAP2), gmBedArea: new Float64Array(CAP2),
    gmSegCount: new Int32Array(CAP2),
    gutHead: new Int32Array(CAP2), gutLen: new Int32Array(CAP2),
    gutE: new Int32Array(CAP2 * MAX_GUT_PER_BODY), gutRef: new Int32Array(CAP2 * MAX_GUT_PER_BODY),
    gutOrig: new Uint8Array(CAP2 * MAX_GUT_PER_BODY), gutTp: new Float64Array(CAP2 * MAX_GUT_PER_BODY),
    migDir: new Int8Array(maxBodies),
  };
}

type GaiaBasin = ReturnType<typeof makeBasinStorage>;

export function gaia(seed: number, options: GaiaOptions = {}) {
  const mode: GaiaMode = options.mode ?? "gaia_evolve";
  const totalTicks = options.totalTicks ?? GAIA_TOTAL_TICKS;
  const shadowSalt = options.shadowSalt ?? 0x40a077;
  const isSingleBasin = mode === "constant_single_basin" || Boolean(options.arenaSnapshot);
  const isConstantEnv = mode === "constant_single_basin";
  const isStasisMode = mode === "gaia_stasis";
  const noMutationOpt = options.noMutation ?? false;
  const numBasins = isSingleBasin ? 1 : 3;
  const popCapPerBasin = isSingleBasin ? POP_CAP_1B : POP_CAP_3B;
  const maxBodiesBasin = isSingleBasin ? 1536 : MAX_BODIES_BASIN;
  const maxSnowBasin = isSingleBasin ? 8192 : MAX_SNOW_BASIN;

  const { schedule: photonSchedule, exactTotal: expectedTotalPhotons } = buildGaiaPhotonSchedule(totalTicks, isConstantEnv);
  const profiles: GaiaBasinProfile[] = isSingleBasin ? [GAIA_SINGLE_PROFILE] : [...GAIA_HETERO_PROFILES];
  const basins: GaiaBasin[] = profiles.map((p, i) => makeBasinStorage(p, i, maxBodiesBasin, maxSnowBasin));

  // Shared zero-allocation scratch buffers across basins
  const cellMoteHead = new Int32Array(N), moteNext = new Int32Array(maxSnowBasin);
  const cellBodyHead = new Int32Array(N), bodyNext = new Int32Array(maxBodiesBasin);
  const cellBodyAscHead = new Int32Array(N), bodyAscNext = new Int32Array(maxBodiesBasin);
  const cellSiteAscHead = new Int32Array(N), siteAscNext = new Int32Array(MAX_SITES);
  const emHead = new Int32Array(N), emNext = new Int32Array(MAX_EMITTERS);
  const emX = new Float32Array(MAX_EMITTERS), emY = new Float32Array(MAX_EMITTERS), emZ = new Float32Array(MAX_EMITTERS), emQ = new Float32Array(MAX_EMITTERS);
  let emCount = 0;

  const nsValid = new Uint8Array(maxBodiesBasin);
  const nsX = new Int32Array(maxBodiesBasin), nsY = new Int32Array(maxBodiesBasin), nsZ = new Int32Array(maxBodiesBasin);
  const nsVx = new Float64Array(maxBodiesBasin), nsVy = new Float64Array(maxBodiesBasin), nsVz = new Float64Array(maxBodiesBasin);
  const nsYaw = new Float64Array(maxBodiesBasin), nsPitch = new Float64Array(maxBodiesBasin), nsVyaw = new Float64Array(maxBodiesBasin), nsVpitch = new Float64Array(maxBodiesBasin);
  const nsBurn = new Float64Array(maxBodiesBasin);
  const nsMigrateDir = new Int8Array(maxBodiesBasin); // -1 left, 0 stay, +1 right

  const scDst = new Int32Array(8), scWts = new Int32Array(8), scOut = new Int32Array(8);
  const scRem8 = new Float64Array(8);
  const basinWts = new Int32Array(3), basinPh = new Int32Array(3);
  const basinRem = new Float64Array(3);
  const colWts = new Int32Array(BED_COLS), colPh = new Int32Array(BED_COLS);
  const colRem = new Float64Array(BED_COLS);
  const phWts = new Int32Array(maxBodiesBasin * 2 + MAX_SITES + 4);
  const phShares = new Int32Array(maxBodiesBasin * 2 + MAX_SITES + 4);
  const phRem = new Float64Array(maxBodiesBasin * 2 + MAX_SITES + 4);
  const cellBsIdx = new Int32Array(maxBodiesBasin), cellSsIdx = new Int32Array(MAX_SITES);
  const reqKind = new Uint8Array(maxBodiesBasin + MAX_SITES), reqIdx = new Int32Array(maxBodiesBasin + MAX_SITES);

  const tmpAx: TissueMix = { photo: 0, jaw: 0, gut: 0, fin: 0, vac: 0 };
  const tmpLat: TissueMix = { photo: 0, jaw: 0, gut: 0, fin: 0, vac: 0 };
  const tmpMorph: MorphGenome = { budN: 0, angle: 1, aspect: 1, axialBias: 0, ax: tmpAx, lat: tmpLat, duty: 1, divMass: 4 };

  let t = 0;
  let serial = 0;
  let births = 0;
  let deaths = 0;
  let maxGeneration = 0;
  let totalIncidentPhotons = 0n;
  let totalMigrations = 0;
  let totalReactions = 0;
  let totalEngulfs = 0;
  let totalNips = 0;
  let totalRejects = 0;

  // E2-Web interaction-graph & Red Queen 5-epoch logs (Days 30..300)
  const seenRealMotifs = new Set<number>();
  const seenShadowMotifs = new Set<number>();
  let novelRealAfterFork = 0;
  let novelShadowAfterFork = 0;
  const realEdgeCounts = new Map<number, number>();
  const shadowEdgeCounts = new Map<number, number>();
  const realEventSeq: number[] = [];
  const shadowEventSeq: number[] = [];
  const epochChemSnapshots: Array<{
    day: number;
    pop: number;
    tKeys: number[]; dKeys: number[]; tLoads: number[]; dLoads: number[];
    shTKeys: number[]; shDKeys: number[]; shTLoads: number[]; shDLoads: number[];
  }> = [];
  const epochFounders: Array<{ day: number; founders: Set<number> }> = [];
  const epochRichness: Array<{ day: number; rarefiedReal: number; rarefiedShadow: number }> = [];

  function recordInteraction(gA: number, gB: number, sgA: number, sgB: number, kind: number) {
    const rCode = (gA * 112 + gB) * 3 + kind;
    const sCode = (sgA * 112 + sgB) * 3 + kind;
    if (!seenRealMotifs.has(rCode)) { seenRealMotifs.add(rCode); if (t > GAIA_FORK_TICK) novelRealAfterFork++; }
    if (!seenShadowMotifs.has(sCode)) { seenShadowMotifs.add(sCode); if (t > GAIA_FORK_TICK) novelShadowAfterFork++; }
    const u = min(gA, gB), v = max(gA, gB);
    const enc = u * 112 + v;
    realEdgeCounts.set(enc, (realEdgeCounts.get(enc) ?? 0) + 1);
    const su = min(sgA, sgB), sv = max(sgA, sgB);
    const senc = su * 112 + sv;
    shadowEdgeCounts.set(senc, (shadowEdgeCounts.get(senc) ?? 0) + 1);
    if (realEventSeq.length < 40000) realEventSeq.push(rCode);
    if (shadowEventSeq.length < 40000) shadowEventSeq.push(sCode);
  }

  function cacheGeom(bs: GaiaBasin, idx: number) {
    const aOff = idx * 5;
    tmpAx.photo = bs.gAx[aOff]; tmpAx.jaw = bs.gAx[aOff + 1]; tmpAx.gut = bs.gAx[aOff + 2]; tmpAx.fin = bs.gAx[aOff + 3]; tmpAx.vac = bs.gAx[aOff + 4];
    tmpLat.photo = bs.gLat[aOff]; tmpLat.jaw = bs.gLat[aOff + 1]; tmpLat.gut = bs.gLat[aOff + 2]; tmpLat.fin = bs.gLat[aOff + 3]; tmpLat.vac = bs.gLat[aOff + 4];
    tmpMorph.budN = bs.gBudN[idx]; tmpMorph.angle = bs.gAngle[idx]; tmpMorph.aspect = bs.gAspect[idx]; tmpMorph.axialBias = bs.gAxBias[idx];
    tmpMorph.duty = bs.gDuty[idx]; tmpMorph.divMass = bs.gDivM[idx];
    const gm = buildBodyGeometry(tmpMorph, bs.bMass[idx]);
    bs.gmPhotoTop[idx] = gm.photoAreaTop; bs.gmArmorShade[idx] = gm.armorShadeArea; bs.gmReach[idx] = gm.reach;
    bs.gmJawCrush[idx] = gm.jawCrushFactor; bs.gmTough[idx] = gm.toughness; bs.gmTurnLev[idx] = gm.turnLever;
    bs.gmRotI[idx] = gm.rotInertia; bs.gmThrustLev[idx] = gm.thrustLever; bs.gmNetDens[idx] = gm.netDensity;
    bs.gmFrontDrag[idx] = gm.frontalDrag; bs.gmLatDrag[idx] = gm.lateralDrag; bs.gmBedArea[idx] = gm.bedContactArea;
    bs.gmSegCount[idx] = gm.segCount;
  }

  function gutPush(bs: GaiaBasin, idx: number, e: number, ref: number, orig: number, tp: number) {
    const len = bs.gutLen[idx];
    if (len >= MAX_GUT_PER_BODY) throw new Error(`Gut ring overflow on body ${bs.bId[idx]}`);
    const slot = idx * MAX_GUT_PER_BODY + ((bs.gutHead[idx] + len) & GUT_MASK);
    bs.gutE[slot] = e; bs.gutRef[slot] = ref; bs.gutOrig[slot] = orig; bs.gutTp[slot] = tp;
    bs.gutLen[idx] = len + 1;
  }

  let popE = 0, popRef = 0, popOrig = 0, popTp = 0;
  function gutPop(bs: GaiaBasin, idx: number) {
    const len = bs.gutLen[idx] - 1;
    bs.gutLen[idx] = len;
    const slot = idx * MAX_GUT_PER_BODY + ((bs.gutHead[idx] + len) & GUT_MASK);
    popE = bs.gutE[slot]; popRef = bs.gutRef[slot]; popOrig = bs.gutOrig[slot]; popTp = bs.gutTp[slot];
  }
  function gutShift(bs: GaiaBasin, idx: number) {
    const h = bs.gutHead[idx];
    const slot = idx * MAX_GUT_PER_BODY + h;
    popE = bs.gutE[slot]; popRef = bs.gutRef[slot]; popOrig = bs.gutOrig[slot]; popTp = bs.gutTp[slot];
    bs.gutHead[idx] = (h + 1) & GUT_MASK;
    bs.gutLen[idx]--;
  }

  function copyBodySlot(srcB: GaiaBasin, src: number, dstB: GaiaBasin, dst: number) {
    if (srcB === dstB && src === dst) return;
    dstB.bId[dst] = srcB.bId[src]; dstB.bParent[dst] = srcB.bParent[src]; dstB.bFounder[dst] = srcB.bFounder[src];
    dstB.bGen[dst] = srcB.bGen[src]; dstB.bBorn[dst] = srcB.bBorn[src]; dstB.bMass[dst] = srcB.bMass[src];
    dstB.bCohort[dst] = srcB.bCohort[src]; dstB.bBirthBasin[dst] = srcB.bBirthBasin[src]; dstB.bMigrated[dst] = srcB.bMigrated[src];
    dstB.bX[dst] = srcB.bX[src]; dstB.bY[dst] = srcB.bY[src]; dstB.bZ[dst] = srcB.bZ[src];
    dstB.bVx[dst] = srcB.bVx[src]; dstB.bVy[dst] = srcB.bVy[src]; dstB.bVz[dst] = srcB.bVz[src];
    dstB.bYaw[dst] = srcB.bYaw[src]; dstB.bPitch[dst] = srcB.bPitch[src]; dstB.bVyaw[dst] = srcB.bVyaw[src]; dstB.bVpitch[dst] = srcB.bVpitch[src];
    dstB.bE[dst] = srcB.bE[src]; dstB.bTp[dst] = srcB.bTp[src];
    dstB.bCool[dst] = srcB.bCool[src]; dstB.bDig[dst] = srcB.bDig[src]; dstB.bCyc[dst] = srcB.bCyc[src];
    dstB.bActTox[dst] = srcB.bActTox[src]; dstB.bActDet[dst] = srcB.bActDet[src]; dstB.bActRx[dst] = srcB.bActRx[src];
    dstB.bLastPh[dst] = srcB.bLastPh[src]; dstB.bLastRej[dst] = srcB.bLastRej[src]; dstB.bLastDiv[dst] = srcB.bLastDiv[src];
    dstB.bMeals[dst] = srcB.bMeals[src]; dstB.bOff[dst] = srcB.bOff[src];
    dstB.gBudN[dst] = srcB.gBudN[src]; dstB.gAngle[dst] = srcB.gAngle[src]; dstB.gAspect[dst] = srcB.gAspect[src]; dstB.gAxBias[dst] = srcB.gAxBias[src];
    dstB.gDuty[dst] = srcB.gDuty[src]; dstB.gDivM[dst] = srcB.gDivM[src]; dstB.gWhisk[dst] = srcB.gWhisk[src]; dstB.gEye[dst] = srcB.gEye[src];
    const sa = src * 5, da = dst * 5;
    for (let k = 0; k < 5; k++) { dstB.gAx[da + k] = srcB.gAx[sa + k]; dstB.gLat[da + k] = srcB.gLat[sa + k]; }
    const sw = src * POLICY_LEN, dw = dst * POLICY_LEN;
    for (let k = 0; k < POLICY_LEN; k++) dstB.gW[dw + k] = srcB.gW[sw + k];
    dstB.gRxPath[dst] = srcB.gRxPath[src]; dstB.gRxRate[dst] = srcB.gRxRate[src];
    dstB.gToxKey[dst] = srcB.gToxKey[src]; dstB.gDetKey[dst] = srcB.gDetKey[src];
    dstB.gToxLoad[dst] = srcB.gToxLoad[src]; dstB.gDetLoad[dst] = srcB.gDetLoad[src];
    dstB.shRxPath[dst] = srcB.shRxPath[src]; dstB.shRxRate[dst] = srcB.shRxRate[src];
    dstB.shToxKey[dst] = srcB.shToxKey[src]; dstB.shDetKey[dst] = srcB.shDetKey[src];
    dstB.shToxLoad[dst] = srcB.shToxLoad[src]; dstB.shDetLoad[dst] = srcB.shDetLoad[src];
    dstB.shDivM[dst] = srcB.shDivM[src];
    dstB.gmPhotoTop[dst] = srcB.gmPhotoTop[src]; dstB.gmArmorShade[dst] = srcB.gmArmorShade[src]; dstB.gmReach[dst] = srcB.gmReach[src];
    dstB.gmJawCrush[dst] = srcB.gmJawCrush[src]; dstB.gmTough[dst] = srcB.gmTough[src]; dstB.gmTurnLev[dst] = srcB.gmTurnLev[src];
    dstB.gmRotI[dst] = srcB.gmRotI[src]; dstB.gmThrustLev[dst] = srcB.gmThrustLev[src]; dstB.gmNetDens[dst] = srcB.gmNetDens[src];
    dstB.gmFrontDrag[dst] = srcB.gmFrontDrag[src]; dstB.gmLatDrag[dst] = srcB.gmLatDrag[src]; dstB.gmBedArea[dst] = srcB.gmBedArea[src];
    dstB.gmSegCount[dst] = srcB.gmSegCount[src];
    const len = srcB.gutLen[src], sh = srcB.gutHead[src];
    dstB.gutHead[dst] = 0; dstB.gutLen[dst] = len;
    const sBase = src * MAX_GUT_PER_BODY, dBase = dst * MAX_GUT_PER_BODY;
    for (let k = 0; k < len; k++) {
      const sl = sBase + ((sh + k) & GUT_MASK);
      dstB.gutE[dBase + k] = srcB.gutE[sl]; dstB.gutRef[dBase + k] = srcB.gutRef[sl];
      dstB.gutOrig[dBase + k] = srcB.gutOrig[sl]; dstB.gutTp[dBase + k] = srcB.gutTp[sl];
    }
  }

  function emitSnow(bs: GaiaBasin, src: number, x: number, y: number, z: number, e: number, ref: number, tp: number) {
    if (bs.snowCount >= bs.maxSnow) throw new Error(`Snow capacity exceeded in basin ${bs.idx}`);
    const idx = bs.snowCount++;
    bs.mId[idx] = ++serial; bs.mSrc[idx] = src; bs.mBorn[idx] = t; bs.mSettled[idx] = -1;
    bs.mX[idx] = clip(round(x), 0, W - 1); bs.mY[idx] = clip(round(y), 0, H - 1); bs.mZ[idx] = clip(round(z), 0, L - 1);
    bs.mE[idx] = e; bs.mRef[idx] = ref; bs.mTp[idx] = tp;
  }

  function expelExcessGut(bs: GaiaBasin, idx: number) {
    const cap = gutCapOfRaw(bs.bMass[idx], bs.gAx[idx * 5 + 2] + bs.gLat[idx * 5 + 2]);
    while (bs.gutLen[idx] > cap) {
      gutPop(bs, idx);
      emitSnow(bs, 0, bs.bX[idx], bs.bY[idx], bs.bZ[idx], max(1, round(popE * 0.5)), popRef, popTp);
    }
  }

  function addEmitter(bs: GaiaBasin, x: number, y: number, z: number, q: number) {
    if (q <= 0 || emCount >= MAX_EMITTERS) return;
    const ci = clip(floor(x / 512), 0, X - 1) + X * (clip(floor(z / 512), 0, Z - 1) + Z * clip(floor(y / 512), 0, Y - 1));
    const ex = clip(x + bs.field.u[ci] * 4, 0, W - 1), ey = clip(y + bs.field.v[ci] * 2, 0, H - 1), ez = clip(z + bs.field.w[ci] * 4, 0, L - 1);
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

  function sampleIrradiance(bs: GaiaBasin, px: number, py: number, pz: number, sunSurf: number, shafts: Array<{ x: number; z: number; sigma: number }>, meanRaw: number): number {
    if (sunSurf <= 0) return 0;
    const mult = evalShaftMultiplier(px, pz, shafts, meanRaw);
    const depthFrac = clip((H - py) / H, 0, 1);
    const ci = clip(floor(px / 512), 0, X - 1) + X * (clip(floor(pz / 512), 0, Z - 1) + Z * clip(floor(py / 512), 0, Y - 1));
    return sunSurf * mult * exp(-depthFrac * 1.15 * bs.profile.turbidity - bs.field.shade[ci] * 0.003);
  }

  function writeBodyFromGenome(bs: GaiaBasin, idx: number, g: GaiaGenome, mass: number, id: number, x: number, y: number, z: number, yaw: number, cohortTag: number, energy: number, birthBasin: number) {
    bs.bId[idx] = id; bs.bParent[idx] = 0; bs.bFounder[idx] = id; bs.bGen[idx] = 0; bs.bBorn[idx] = t;
    bs.bMass[idx] = mass; bs.bCohort[idx] = cohortTag; bs.bBirthBasin[idx] = birthBasin; bs.bMigrated[idx] = 0;
    bs.bX[idx] = x; bs.bY[idx] = y; bs.bZ[idx] = z;
    bs.bVx[idx] = 0; bs.bVy[idx] = 0; bs.bVz[idx] = 0;
    bs.bYaw[idx] = yaw; bs.bPitch[idx] = 0; bs.bVyaw[idx] = 0; bs.bVpitch[idx] = 0;
    bs.bE[idx] = energy; bs.bTp[idx] = 1.5; bs.bCool[idx] = 0; bs.bDig[idx] = idx % DIGESTION_PERIOD; bs.bCyc[idx] = idx & 7;
    bs.bActTox[idx] = 0; bs.bActDet[idx] = 0; bs.bActRx[idx] = 0;
    bs.bLastPh[idx] = 0; bs.bLastRej[idx] = -1; bs.bLastDiv[idx] = -1; bs.bMeals[idx] = 0; bs.bOff[idx] = 0;
    bs.gBudN[idx] = g.budN; bs.gAngle[idx] = g.angle; bs.gAspect[idx] = g.aspect; bs.gAxBias[idx] = g.axialBias;
    bs.gDuty[idx] = g.duty; bs.gDivM[idx] = g.divMass; bs.gWhisk[idx] = g.whiskerLen; bs.gEye[idx] = g.eyeSize;
    const aO = idx * 5;
    bs.gAx[aO] = g.ax.photo; bs.gAx[aO + 1] = g.ax.jaw; bs.gAx[aO + 2] = g.ax.gut; bs.gAx[aO + 3] = g.ax.fin; bs.gAx[aO + 4] = g.ax.vac;
    bs.gLat[aO] = g.lat.photo; bs.gLat[aO + 1] = g.lat.jaw; bs.gLat[aO + 2] = g.lat.gut; bs.gLat[aO + 3] = g.lat.fin; bs.gLat[aO + 4] = g.lat.vac;
    const wO = idx * POLICY_LEN;
    for (let j = 0; j < POLICY_LEN; j++) bs.gW[wO + j] = g.w[j];
    bs.gRxPath[idx] = g.rxPath; bs.gRxRate[idx] = g.rxRate;
    bs.gToxKey[idx] = g.toxinKey; bs.gDetKey[idx] = g.detoxKey;
    bs.gToxLoad[idx] = g.toxinLoad; bs.gDetLoad[idx] = g.detoxLoad;
    bs.shRxPath[idx] = g.shRxPath; bs.shRxRate[idx] = g.shRxRate;
    bs.shToxKey[idx] = g.shToxinKey; bs.shDetKey[idx] = g.shDetoxKey;
    bs.shToxLoad[idx] = g.shToxinLoad; bs.shDetLoad[idx] = g.shDetoxLoad;
    bs.shDivM[idx] = g.shDivMass;
    bs.gutHead[idx] = 0; bs.gutLen[idx] = 0;
    cacheGeom(bs, idx);
  }

  function extractGenome(bs: GaiaBasin, idx: number): GaiaGenome {
    const aO = idx * 5, wO = idx * POLICY_LEN;
    const w: number[] = new Array(POLICY_LEN);
    for (let j = 0; j < POLICY_LEN; j++) w[j] = bs.gW[wO + j];
    return {
      budN: bs.gBudN[idx], angle: bs.gAngle[idx], aspect: bs.gAspect[idx], axialBias: bs.gAxBias[idx],
      ax: { photo: bs.gAx[aO], jaw: bs.gAx[aO + 1], gut: bs.gAx[aO + 2], fin: bs.gAx[aO + 3], vac: bs.gAx[aO + 4] },
      lat: { photo: bs.gLat[aO], jaw: bs.gLat[aO + 1], gut: bs.gLat[aO + 2], fin: bs.gLat[aO + 3], vac: bs.gLat[aO + 4] },
      duty: bs.gDuty[idx], divMass: bs.gDivM[idx], whiskerLen: bs.gWhisk[idx], eyeSize: bs.gEye[idx], w,
      rxPath: bs.gRxPath[idx], rxRate: bs.gRxRate[idx], toxinKey: bs.gToxKey[idx], detoxKey: bs.gDetKey[idx],
      toxinLoad: bs.gToxLoad[idx], detoxLoad: bs.gDetLoad[idx],
      shRxPath: bs.shRxPath[idx], shRxRate: bs.shRxRate[idx], shToxinKey: bs.shToxKey[idx], shDetoxKey: bs.shDetKey[idx],
      shToxinLoad: bs.shToxLoad[idx], shDetoxLoad: bs.shDetLoad[idx], shDivMass: bs.shDivM[idx],
    };
  }

  // Initialization: either exact bit-for-bit fork, tournament arena, or fresh seeded world
  if (options.forkFrom) {
    const fk = options.forkFrom;
    t = fk.t; serial = fk.serial; births = fk.births; deaths = fk.deaths;
    maxGeneration = fk.maxGeneration; totalIncidentPhotons = fk.totalIncidentPhotons; totalMigrations = fk.totalMigrations;
    for (const m of fk.seenRealMotifs) seenRealMotifs.add(m);
    for (const m of fk.seenShadowMotifs) seenShadowMotifs.add(m);
    for (let bIdx = 0; bIdx < numBasins; bIdx++) {
      const src = fk.basins[bIdx], dst = basins[bIdx];
      dst.field.u.set(src.fieldU); dst.field.v.set(src.fieldV); dst.field.w.set(src.fieldW);
      dst.field.heat.set(src.fieldHeat); dst.field.shade.set(src.fieldShade); dst.field.drag.set(src.fieldDrag);
      dst.lastProdGuild.set(src.lastProdGuild); dst.lastProdShGuild.set(src.lastProdShGuild);
      dst.chem.set(src.chem); dst.bedSediment.set(src.bedSediment);
      dst.siteCount = src.siteCount;
      dst.siteId.set(src.siteId); dst.siteCol.set(src.siteCol); dst.siteX.set(src.siteX); dst.siteY.set(src.siteY); dst.siteZ.set(src.siteZ);
      dst.siteHeight.set(src.siteHeight); dst.siteCap.set(src.siteCap); dst.siteMass.set(src.siteMass); dst.siteEnergy.set(src.siteEnergy);
      dst.snowCount = src.snowCount;
      dst.mId.set(src.mId); dst.mSrc.set(src.mSrc); dst.mBorn.set(src.mBorn); dst.mSettled.set(src.mSettled);
      dst.mX.set(src.mX); dst.mY.set(src.mY); dst.mZ.set(src.mZ); dst.mE.set(src.mE); dst.mRef.set(src.mRef); dst.mTp.set(src.mTp);
      dst.bodyCount = src.bodyCount;
      dst.bId.set(src.bId); dst.bParent.set(src.bParent); dst.bFounder.set(src.bFounder); dst.bGen.set(src.bGen); dst.bBorn.set(src.bBorn);
      dst.bMass.set(src.bMass); dst.bCohort.set(src.bCohort); dst.bBirthBasin.set(src.bBirthBasin); dst.bMigrated.set(src.bMigrated);
      dst.bX.set(src.bX); dst.bY.set(src.bY); dst.bZ.set(src.bZ);
      dst.bVx.set(src.bVx); dst.bVy.set(src.bVy); dst.bVz.set(src.bVz);
      dst.bYaw.set(src.bYaw); dst.bPitch.set(src.bPitch); dst.bVyaw.set(src.bVyaw); dst.bVpitch.set(src.bVpitch);
      dst.bE.set(src.bE); dst.bTp.set(src.bTp);
      dst.bCool.set(src.bCool); dst.bDig.set(src.bDig); dst.bCyc.set(src.bCyc);
      dst.bActTox.set(src.bActTox); dst.bActDet.set(src.bActDet); dst.bActRx.set(src.bActRx);
      dst.bLastPh.set(src.bLastPh); dst.bLastRej.set(src.bLastRej); dst.bLastDiv.set(src.bLastDiv); dst.bMeals.set(src.bMeals); dst.bOff.set(src.bOff);
      dst.gBudN.set(src.gBudN); dst.gAngle.set(src.gAngle); dst.gAspect.set(src.gAspect); dst.gAxBias.set(src.gAxBias);
      dst.gDuty.set(src.gDuty); dst.gDivM.set(src.gDivM); dst.gWhisk.set(src.gWhisk); dst.gEye.set(src.gEye);
      dst.gAx.set(src.gAx); dst.gLat.set(src.gLat); dst.gW.set(src.gW);
      dst.gRxPath.set(src.gRxPath); dst.gRxRate.set(src.gRxRate); dst.gToxKey.set(src.gToxKey); dst.gDetKey.set(src.gDetKey);
      dst.gToxLoad.set(src.gToxLoad); dst.gDetLoad.set(src.gDetLoad);
      dst.shRxPath.set(src.shRxPath); dst.shRxRate.set(src.shRxRate); dst.shToxKey.set(src.shToxKey); dst.shDetKey.set(src.shDetKey);
      dst.shToxLoad.set(src.shToxLoad); dst.shDetLoad.set(src.shDetLoad); dst.shDivM.set(src.shDivM);
      dst.gutHead.set(src.gutHead); dst.gutLen.set(src.gutLen);
      dst.gutE.set(src.gutE); dst.gutRef.set(src.gutRef); dst.gutOrig.set(src.gutOrig); dst.gutTp.set(src.gutTp);
      for (let i = 0; i < dst.bodyCount; i++) cacheGeom(dst, i);
    }
  } else if (options.arenaSnapshot && options.customFounders) {
    const bs = basins[0];
    bs.chem.set(options.arenaSnapshot.chem);
    bs.bedSediment.set(options.arenaSnapshot.bedSediment);
    for (const s of options.arenaSnapshot.sites) {
      const si = bs.siteCount++;
      bs.siteId[si] = s.id; bs.siteCol[si] = s.col; bs.siteX[si] = s.x; bs.siteY[si] = s.y; bs.siteZ[si] = s.z;
      bs.siteHeight[si] = s.height; bs.siteCap[si] = s.capacity; bs.siteMass[si] = s.mass; bs.siteEnergy[si] = s.energy;
      serial = max(serial, s.id);
    }
    for (const m of options.arenaSnapshot.snow) {
      const mi = bs.snowCount++;
      bs.mId[mi] = m.id; bs.mSrc[mi] = m.src; bs.mBorn[mi] = m.born; bs.mSettled[mi] = m.settled;
      bs.mX[mi] = m.x; bs.mY[mi] = m.y; bs.mZ[mi] = m.z; bs.mE[mi] = m.e; bs.mRef[mi] = m.ref; bs.mTp[mi] = m.tp;
      serial = max(serial, m.id);
    }
    // Exact deterministic slot placement with slot-derived IDs for BIT-FOR-BIT 50.0% self-play symmetry!
    const sorted = [...options.customFounders].sort((a, b) => a.slotIdx - b.slotIdx);
    const nF = sorted.length;
    for (let k = 0; k < nF; k++) {
      const cf = sorted[k];
      const slot = cf.slotIdx;
      const id = 20000 + slot;
      serial = max(serial, id);
      const col = slot % 8, row = floor(slot / 8);
      const x = clip(round(margin + ((col + 0.5) / 8) * (W - 2 * margin)), margin, W - margin);
      const z = clip(round(200 + ((row + 0.5) / max(1, Math.ceil(nF / 8))) * (L - 400)), 140, L - 140);
      const y = clip(FLOOR_Y + 200 + ((slot * 173) % (H - 520)), FLOOR_Y, H - 160);
      const yaw = ((slot % 8) / 8) * 2 * PI - PI;
      writeBodyFromGenome(bs, bs.bodyCount++, cf.genome, cf.mass, id, x, y, z, yaw, cf.cohortTag, 75, 0);
    }
  } else {
    // Initialize exact TOTAL_MATTER identical between 3-basin and 1-basin arms!
    // Per logical third (k = 0..2): 24 bodies, 12 plant sites, 20 snow motes, bed sediment + C0..C3.
    const basePolicy = makeFounderPolicy();
    for (let third = 0; third < 3; third++) {
      const bs = isSingleBasin ? basins[0] : basins[third];
      for (let i = 0; i < N; i++) {
        const y = floor(i / (X * Z));
        const r = key(seed + third * 1009, 3, i);
        bs.chem[i] += (y === 0 ? 1 : 0) + ((r & 15) === 0 ? 1 : 0);
        if ((r & 31) === 0) bs.chem[3 * N + i] += 1;
      }
      for (let c = 0; c < BED_COLS; c++) bs.bedSediment[c] += 4 + (key(seed + third * 1009, 5, c) % 3);
      for (let s = 0; s < 10; s++) {
        const id = ++serial;
        const r = key(seed + third * 1009, 7, id * 23);
        const x = clip(round(((s + 0.5) / 10) * W + ((r & 255) - 128)), 128, W - 128);
        const z = clip(round((0.18 + ((s % 3) * 0.30)) * L + (((r >>> 8) & 255) - 128)), 128, L - 128);
        const col = clip(x >> 9, 0, X - 1) + X * clip(z >> 9, 0, Z - 1);
        const si = bs.siteCount++;
        const mass = 56 + ((r >>> 16) % 14);
        const height = round(H * min(0.60, 0.18 + ((r >>> 5) & 31) / 140));
        bs.siteId[si] = id; bs.siteCol[si] = col; bs.siteX[si] = x; bs.siteZ[si] = z;
        bs.siteHeight[si] = height; bs.siteCap[si] = 90; bs.siteMass[si] = mass; bs.siteEnergy[si] = 40;
        bs.siteY[si] = round((height * (mass + 20)) / 110);
      }
      for (let j = 0; j < 20; j++) {
        const r = key(seed + third * 1009, 11, serial + 1);
        const isCarc = j < 8;
        emitSnow(bs, isCarc ? 1 : 0, ((r & 4095) * W) / 4096, (((r >>> 12) & 1023) * 600) / 1024, (((r >>> 22) & 1023) * L) / 1024, isCarc ? 14 : 10, isCarc ? 4 : 8, 1.5);
      }
      for (let k = 0; k < 24; k++) {
        const id = ++serial;
        const r = key(seed + third * 1009, 29, id * 43);
        const rk = key(seed + third * 1009, 4001, id * 71);
        const rSh = key((seed ^ shadowSalt) + third * 1009, 4001, id * 71);
        const divMass = 6 + ((r >>> 16) % 8) * 2;
        const rxPath = rk % 6, rxRate = 1 + ((rk >>> 3) & 1);
        const toxinKey = (rk >>> 5) & 255, detoxKey = (rk >>> 13) & 255;
        const toxinLoad = 2, detoxLoad = 2;
        const useCleanShadow = shadowSalt === 0x40a077;
        const g: GaiaGenome = {
          budN: 2, angle: 4, aspect: 4, axialBias: 3,
          ax: { photo: 2, jaw: 2, gut: 1, fin: 2, vac: 1 },
          lat: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
          duty: 5, divMass, whiskerLen: 2, eyeSize: 2, w: [...basePolicy],
          rxPath, rxRate, toxinKey, detoxKey, toxinLoad, detoxLoad,
          shRxPath: useCleanShadow ? rxPath : (rSh % 6),
          shRxRate: useCleanShadow ? rxRate : ((rSh >>> 3) & 3),
          shToxinKey: useCleanShadow ? toxinKey : ((rSh >>> 5) & 255),
          shDetoxKey: useCleanShadow ? detoxKey : ((rSh >>> 13) & 255),
          shToxinLoad: useCleanShadow ? toxinLoad : ((rSh >>> 21) & 7),
          shDetoxLoad: useCleanShadow ? detoxLoad : ((rSh >>> 24) & 7),
          shDivMass: useCleanShadow ? divMass : (4 + ((rSh >>> 27) % 15) * 2),
        };
        const mass = min(divMass - 1, 3 + ((r >>> 20) % 5));
        const x = clip(round(((r & 1023) / 1024) * (W - 2 * margin) + margin), margin, W - margin);
        const y = clip(FLOOR_Y + 180 + (((r >>> 10) & 511) % (H - 520)), FLOOR_Y, H - 160);
        const z = clip(round((((r >>> 18) & 1023) / 1024) * (L - 320) + 160), 140, L - 140);
        const yaw = (((r >>> 24) & 255) / 255) * 2 * PI - PI;
        writeBodyFromGenome(bs, bs.bodyCount++, g, mass, id, x, y, z, yaw, 0, 72 + ((r >>> 26) & 31), bs.idx);
      }
    }
  }

  function refreshWater(bs: GaiaBasin) {
    bs.field.drag.fill(0); bs.field.shade.fill(0);
    for (let i = 0; i < bs.siteCount; i++) { const ci = cellOf(bs.siteX[i], bs.siteY[i], bs.siteZ[i]); bs.field.shade[ci] += bs.siteMass[i]; bs.field.drag[ci] += bs.siteMass[i] >> 1; }
    for (let i = 0; i < bs.bodyCount; i++) { const sh = round(bs.gmPhotoTop[i] * 0.4 + bs.gmArmorShade[i] * 0.5); if (sh > 0) bs.field.shade[cellOf(bs.bX[i], bs.bY[i], bs.bZ[i])] += sh; }
    currents(bs.field, originTick + t, "ocean");
    const off = bs.profile.tempOffset;
    if (off !== 0) { for (let i = 0; i < N; i++) bs.field.heat[i] = clip(bs.field.heat[i] + off, 40, 320); }
  }
  if (!options.forkFrom) {
    for (const bs of basins) refreshWater(bs);
  }

  function globalMatter(): number {
    let s = 0;
    for (const bs of basins) {
      s += bs.snowCount;
      for (let i = 0; i < BED_COLS; i++) s += bs.bedSediment[i];
      for (let i = 0; i < 4 * N; i++) s += bs.chem[i];
      for (let i = 0; i < bs.siteCount; i++) s += bs.siteMass[i];
      for (let i = 0; i < bs.bodyCount; i++) s += bs.bMass[i] + bs.gutLen[i];
    }
    return s;
  }
  const TOTAL_MATTER = globalMatter();

  function mutateMixSlot(arr: Uint8Array, base: number, r: number) {
    const pair = T_PAIRS[(r >>> 2) % T_PAIRS.length];
    const fwd = ((r >>> 6) & 1) === 0;
    const d = fwd ? pair[0] : pair[1], rc = fwd ? pair[1] : pair[0];
    if (arr[base + d] > 0 && arr[base + rc] < 8) { arr[base + d]--; arr[base + rc]++; }
  }

  function mutateChildSlot(bs: GaiaBasin, src: number, dst: number, r1: number, r2: number, r3: number, r4: number, rChem: number, rShad: number) {
    const freezeLive = noMutationOpt || (isStasisMode && t >= GAIA_FORK_TICK);
    bs.gBudN[dst] = bs.gBudN[src]; bs.gAngle[dst] = bs.gAngle[src]; bs.gAspect[dst] = bs.gAspect[src]; bs.gAxBias[dst] = bs.gAxBias[src];
    bs.gDuty[dst] = bs.gDuty[src]; bs.gDivM[dst] = bs.gDivM[src]; bs.gWhisk[dst] = bs.gWhisk[src]; bs.gEye[dst] = bs.gEye[src];
    const sa = src * 5, da = dst * 5;
    for (let k = 0; k < 5; k++) { bs.gAx[da + k] = bs.gAx[sa + k]; bs.gLat[da + k] = bs.gLat[sa + k]; }
    const sw = src * POLICY_LEN, dw = dst * POLICY_LEN;
    for (let k = 0; k < POLICY_LEN; k++) bs.gW[dw + k] = bs.gW[sw + k];
    bs.gRxPath[dst] = bs.gRxPath[src]; bs.gRxRate[dst] = bs.gRxRate[src];
    bs.gToxKey[dst] = bs.gToxKey[src]; bs.gDetKey[dst] = bs.gDetKey[src];
    bs.gToxLoad[dst] = bs.gToxLoad[src]; bs.gDetLoad[dst] = bs.gDetLoad[src];

    // Shadow ALWAYS mutates from dedicated stream (even during stasis), NEVER touches physics!
    bs.shRxPath[dst] = ((rShad >>> 16) & 7) === 0 ? (bs.shRxPath[src] + (((rShad >>> 19) & 1) === 0 ? 1 : 5)) % 6 : bs.shRxPath[src];
    bs.shRxRate[dst] = ((rShad >>> 20) & 7) === 0 ? clip(bs.shRxRate[src] + (((rShad >>> 23) & 1) === 0 ? 1 : -1), 0, 3) : bs.shRxRate[src];
    bs.shToxKey[dst] = (rShad & 7) === 0 ? (bs.shToxKey[src] ^ (1 << ((rShad >>> 3) & 7))) : bs.shToxKey[src];
    bs.shDetKey[dst] = ((rShad >>> 6) & 7) === 0 ? (bs.shDetKey[src] ^ (1 << ((rShad >>> 9) & 7))) : bs.shDetKey[src];
    bs.shToxLoad[dst] = ((rShad >>> 24) & 7) === 0 ? clip(bs.shToxLoad[src] + (((rShad >>> 27) & 1) === 0 ? 1 : -1), 0, 7) : bs.shToxLoad[src];
    bs.shDetLoad[dst] = ((rShad >>> 28) & 7) === 0 ? clip(bs.shDetLoad[src] + (((rShad >>> 31) & 1) === 0 ? 1 : -1), 0, 7) : bs.shDetLoad[src];
    bs.shDivM[dst] = ((rShad >>> 12) & 7) === 0 ? clip(bs.shDivM[src] + (((rShad >>> 15) & 1) === 0 ? 2 : -2), 4, 32) : bs.shDivM[src];

    if (freezeLive) return;
    if ((r1 & 1) === 0) mutateMixSlot(bs.gAx, da, r1);
    if ((r2 & 1) === 0) mutateMixSlot(bs.gLat, da, r2);
    if ((r3 & 1) === 0) {
      const which = (r3 >>> 2) & 3, stepDir = ((r3 >>> 4) & 1) === 0 ? 1 : -1;
      if (which === 0) { const c = bs.gBudN[dst] + stepDir; if (c >= 0 && c <= 4) bs.gBudN[dst] = c; }
      else if (which === 1) { const c = bs.gAngle[dst] + stepDir; if (c >= 1 && c <= 7) bs.gAngle[dst] = c; }
      else if (which === 2) { const c = bs.gAspect[dst] + stepDir; if (c >= 1 && c <= 8) bs.gAspect[dst] = c; }
      else { const c = bs.gAxBias[dst] + stepDir; if (c >= 0 && c <= 7) bs.gAxBias[dst] = c; }
    }
    if (((r3 >>> 8) & 7) === 0) { const c = bs.gDuty[dst] + (((r3 >>> 11) & 1) === 0 ? 1 : -1); if (c >= 1 && c <= 8) bs.gDuty[dst] = c; }
    if (((r3 >>> 12) & 7) === 0) { const c = bs.gDivM[dst] + (((r3 >>> 15) & 1) === 0 ? 2 : -2); if (c >= 4 && c <= 32) bs.gDivM[dst] = c; }
    if ((r4 & 3) === 0) { const c = bs.gWhisk[dst] + (((r4 >>> 2) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 5) bs.gWhisk[dst] = c; }
    if (((r4 >>> 3) & 3) === 0) { const c = bs.gEye[dst] + (((r4 >>> 5) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 5) bs.gEye[dst] = c; }
    const i1 = (r4 >>> 13) % POLICY_LEN;
    bs.gW[dw + i1] = clip(bs.gW[dw + i1] + ((((r4 >>> 19) & 1) === 0 ? 1 : -1) * 2), -15, 15);
    if ((rChem & 7) === 0) bs.gToxKey[dst] ^= 1 << ((rChem >>> 3) & 7);
    if (((rChem >>> 6) & 7) === 0) bs.gDetKey[dst] ^= 1 << ((rChem >>> 9) & 7);
    if (((rChem >>> 12) & 7) === 0) bs.gToxLoad[dst] = clip(bs.gToxLoad[dst] + (((rChem >>> 15) & 1) === 0 ? 1 : -1), 0, 7);
    if (((rChem >>> 16) & 7) === 0) bs.gDetLoad[dst] = clip(bs.gDetLoad[dst] + (((rChem >>> 19) & 1) === 0 ? 1 : -1), 0, 7);
    if (((rChem >>> 20) & 7) === 0) bs.gRxPath[dst] = (bs.gRxPath[dst] + (((rChem >>> 23) & 1) === 0 ? 1 : 5)) % 6;
    if (((rChem >>> 24) & 7) === 0) bs.gRxRate[dst] = clip(bs.gRxRate[dst] + (((rChem >>> 27) & 1) === 0 ? 1 : -1), 0, 3);
  }

  function stepBasin(bs: GaiaBasin, basinTotalPhotons: number, shafts: Array<{ x: number; z: number; sigma: number }>, meanRaw: number) {
    if ((t & 7) === 0) refreshWater(bs);
    const bSeed = seed + bs.idx * 7919;

    // 1. Pre-contact upkeep
    for (let i = 0; i < bs.bodyCount; i++) {
      const costT = C_VENOM_UPKEEP * bs.gToxLoad[i];
      if (costT <= 0) bs.bActTox[i] = 0; else if (bs.bE[i] >= costT) { bs.bE[i] -= costT; bs.bActTox[i] = bs.gToxLoad[i]; } else bs.bActTox[i] = 0;
      const costD = C_VENOM_UPKEEP * bs.gDetLoad[i];
      if (costD <= 0) bs.bActDet[i] = 0; else if (bs.bE[i] >= costD) { bs.bE[i] -= costD; bs.bActDet[i] = bs.gDetLoad[i]; } else bs.bActDet[i] = 0;
      const costR = C_ENZYME_UPKEEP * bs.gRxRate[i];
      if (costR <= 0) bs.bActRx[i] = 0; else if (bs.bE[i] >= costR) { bs.bE[i] -= costR; bs.bActRx[i] = bs.gRxRate[i]; } else bs.bActRx[i] = 0;
    }

    // 2. Sediment -> C0, catalysis, and C0..C3 transport
    const minRate = bs.profile.mineralRate;
    for (let c = 0; c < BED_COLS; c++) {
      if (bs.bedSediment[c] <= 0) continue;
      if ((key(bSeed, t, 4099 + c) & 31) < minRate) { bs.bedSediment[c]--; bs.chem[c]++; }
    }
    const nB0 = bs.bodyCount;
    if (nB0 > 0) {
      const off = key(bSeed, t, 37221) % nB0;
      for (let idx = 0; idx < nB0; idx++) {
        const i = (idx + off) % nB0;
        const rate = bs.bActRx[i];
        if (rate <= 0) continue;
        const pair = EXERGONIC_PAIRS[bs.gRxPath[i]];
        const ci = cellOf(bs.bX[i], bs.bY[i], bs.bZ[i]);
        const sIdx = pair[0] * N + ci, dIdx = pair[1] * N + ci;
        const q = min(rate, bs.chem[sIdx]);
        if (q <= 0) continue;
        const prevG = bs.lastProdGuild[sIdx], prevSG = bs.lastProdShGuild[sIdx];
        const myG = gaiaGuildOf(bs.bMass[i], bs.gRxPath[i], bs.gRxRate[i], bs.gToxKey[i]);
        const mySG = gaiaGuildOf(bs.bMass[i], bs.shRxPath[i], bs.shRxRate[i], bs.shToxKey[i]);
        if (prevG >= 0 && prevG !== myG) recordInteraction(myG, prevG, mySG, prevSG >= 0 ? prevSG : mySG, 2);
        bs.chem[sIdx] -= q; bs.chem[dIdx] += q;
        bs.lastProdGuild[dIdx] = myG; bs.lastProdShGuild[dIdx] = mySG;
        const dG = (CHEM_POTENTIAL[pair[0]] - CHEM_POTENTIAL[pair[1]]) * q;
        bs.bE[i] = min(maxEnergyOf(bs.bMass[i]), bs.bE[i] + dG);
        totalReactions += q;
      }
    }
    bs.chemNext.fill(0);
    const Q = 256;
    for (let sp = 0; sp < 4; sp++) {
      const baseOff = sp * N;
      for (let y = 0; y < Y; y++) {
        for (let z = 0; z < Z; z++) {
          for (let x = 0; x < X; x++) {
            const i = x + X * (z + Z * y), amt = bs.chem[baseOff + i];
            if (amt <= 0) continue;
            let m = 0, outSum = 0;
            const u = bs.field.u[i], v = bs.field.v[i], wv = bs.field.w[i];
            if (x + 1 < X) { const w = 7 + max(0, u >> 2); scDst[m] = baseOff + i + 1; scWts[m++] = w; outSum += w; }
            if (x - 1 >= 0) { const w = 7 + max(0, -u >> 2); scDst[m] = baseOff + i - 1; scWts[m++] = w; outSum += w; }
            if (z + 1 < Z) { const w = 7 + max(0, wv >> 2); scDst[m] = baseOff + i + X; scWts[m++] = w; outSum += w; }
            if (z - 1 >= 0) { const w = 7 + max(0, -wv >> 2); scDst[m] = baseOff + i - X; scWts[m++] = w; outSum += w; }
            if (y + 1 < Y) { const w = 7 + max(0, (v >> 2) + 8); scDst[m] = baseOff + i + X * Z; scWts[m++] = w; outSum += w; }
            if (y - 1 >= 0) { const w = 5 + max(0, -v >> 2); scDst[m] = baseOff + i - X * Z; scWts[m++] = w; outSum += w; }
            scDst[m] = baseOff + i; scWts[m++] = max(32, Q - outSum);
            if (amt <= 6) {
              let wSum = 0; for (let k = 0; k < m; k++) wSum += scWts[k];
              for (let uIdx = 0; uIdx < amt; uIdx++) {
                const roll = key(bSeed, t, (sp << 24) ^ (i * 31 + uIdx)) % wSum;
                let acc = 0, pick = m - 1;
                for (let k = 0; k < m; k++) { acc += scWts[k]; if (roll < acc) { pick = k; break; } }
                bs.chemNext[scDst[pick]]++;
              }
            } else {
              apportionNoAlloc(amt, scWts, m, scOut, scRem8, (t + i + sp) % m);
              for (let k = 0; k < m; k++) bs.chemNext[scDst[k]] += scOut[k];
            }
          }
        }
      }
    }
    const tmpC = bs.chem; bs.chem = bs.chemNext; bs.chemNext = tmpC;

    // 3. Exact conserved photons & C0 autotrophy
    cellBodyAscHead.fill(-1);
    for (let i = bs.bodyCount - 1; i >= 0; i--) {
      bs.bLastPh[i] = 0;
      const ci = cellOf(bs.bX[i], bs.bY[i], bs.bZ[i]);
      bodyAscNext[i] = cellBodyAscHead[ci]; cellBodyAscHead[ci] = i;
    }
    cellSiteAscHead.fill(-1);
    for (let i = bs.siteCount - 1; i >= 0; i--) {
      const ci = cellOf(bs.siteX[i], bs.siteY[i], bs.siteZ[i]);
      siteAscNext[i] = cellSiteAscHead[ci]; cellSiteAscHead[ci] = i;
    }
    for (let z = 0; z < Z; z++) {
      const cz = (z + 0.5) * 512;
      for (let x = 0; x < X; x++) colWts[x + X * z] = max(1, round(evalShaftMultiplier((x + 0.5) * 512, cz, shafts, meanRaw) * 1000));
    }
    apportionNoAlloc(basinTotalPhotons, colWts, BED_COLS, colPh, colRem, t % BED_COLS);
    const sunSurfApprox = basinTotalPhotons / BED_COLS;

    for (let z = 0; z < Z; z++) {
      for (let x = 0; x < X; x++) {
        let I = colPh[x + X * z];
        for (let y = Y - 1; y >= 0; y--) {
          const ci = x + X * (z + Z * y);
          if (I <= 0) continue;
          let nb = 0; for (let bi = cellBodyAscHead[ci]; bi !== -1; bi = bodyAscNext[bi]) cellBsIdx[nb++] = bi;
          let ns = 0; for (let si = cellSiteAscHead[ci]; si !== -1; si = siteAscNext[si]) cellSsIdx[ns++] = si;
          let wl = 0;
          phWts[wl++] = round(8 * bs.profile.turbidity);
          for (let k = 0; k < nb; k++) phWts[wl++] = max(0, round(bs.gmPhotoTop[cellBsIdx[k]] * 2.2));
          for (let k = 0; k < nb; k++) phWts[wl++] = max(0, round(bs.gmArmorShade[cellBsIdx[k]] * 1.4));
          const siteOff = wl;
          for (let k = 0; k < ns; k++) phWts[wl++] = max(1, round(bs.siteMass[cellSsIdx[k]] * 0.48));
          let A = 0; for (let k = 0; k < wl; k++) A += phWts[k];
          const absorbed = floor((I * A) / (Q_LIGHT + A));
          I -= absorbed;
          if (absorbed <= 0) continue;
          apportionNoAlloc(absorbed, phWts, wl, phShares, phRem, (t + ci) % wl);
          for (let k = 0; k < nb; k++) {
            const ph = phShares[1 + k]; if (ph <= 0) continue;
            const bi = cellBsIdx[k];
            const eGain = ph * 0.28 * (1 + bs.gmPhotoTop[bi] * 0.04);
            bs.bE[bi] = min(maxEnergyOf(bs.bMass[bi]), bs.bE[bi] + eGain);
            bs.bLastPh[bi] += ph;
            bs.bTp[bi] = bs.bTp[bi] * 0.96 + 1.0 * 0.04;
          }
          for (let k = 0; k < ns; k++) {
            const ph = phShares[siteOff + k];
            if (ph > 0) { const si = cellSsIdx[k]; bs.siteEnergy[si] = min(200, bs.siteEnergy[si] + ph * 0.35); }
          }
        }
      }
    }
    for (let ci = 0; ci < N; ci++) {
      let avail = bs.chem[ci]; if (avail <= 0) continue;
      let rn = 0;
      for (let bi = cellBodyAscHead[ci]; bi !== -1; bi = bodyAscNext[bi]) {
        if (bs.bMass[bi] < MAX_MASS && bs.gmPhotoTop[bi] >= 0.4 && bs.bE[bi] >= TISSUE_BUILD_COST + 12) { reqKind[rn] = 0; reqIdx[rn++] = bi; }
      }
      for (let si = cellSiteAscHead[ci]; si !== -1; si = siteAscNext[si]) {
        if (bs.siteMass[si] < bs.siteCap[si] && bs.siteEnergy[si] >= 12) { reqKind[rn] = 1; reqIdx[rn++] = si; }
      }
      if (rn === 0) continue;
      const off = key(bSeed, t, 8191 + ci) % rn;
      for (let k = 0; k < rn && avail > 0; k++) {
        const rk = (k + off) % rn;
        if (reqKind[rk] === 0) {
          const bi = reqIdx[rk]; bs.bMass[bi]++; bs.bE[bi] -= TISSUE_BUILD_COST; cacheGeom(bs, bi);
          bs.bTp[bi] = bs.bTp[bi] * 0.88 + 1.0 * 0.12; avail--;
        } else {
          const si = reqIdx[rk]; bs.siteMass[si]++; bs.siteEnergy[si] -= 10;
          bs.siteY[si] = round((bs.siteHeight[si] * (bs.siteMass[si] + 20)) / (bs.siteCap[si] + 20)); avail--;
        }
      }
      bs.chem[ci] = avail;
    }

    // 4. Snow advection & settling
    let keptM = 0;
    for (let i = 0; i < bs.snowCount; i++) {
      const ci = cellOf(bs.mX[i], bs.mY[i], bs.mZ[i]), driftOn = bs.mY[i] > 0 ? 1 : 0;
      const nx = clip(bs.mX[i] + (driftOn ? bs.field.u[ci] >> 1 : 0), 0, W - 1);
      const nz = clip(bs.mZ[i] + (driftOn ? bs.field.w[ci] >> 1 : 0), 0, L - 1);
      const src = bs.mSrc[i];
      const sink = src === 1 ? 8 : src === 2 ? 4 : 9;
      const ny = clip(bs.mY[i] + (driftOn ? round(bs.field.v[ci] / 5) : 0) - sink, 0, H - 1);
      let settled = bs.mSettled[i];
      if (ny === 0) {
        if (settled < 0) settled = t;
        else if (t - settled >= 96) { bs.bedSediment[clip(nx >> 9, 0, X - 1) + X * clip(nz >> 9, 0, Z - 1)]++; continue; }
      } else settled = -1;
      if (keptM !== i) {
        bs.mId[keptM] = bs.mId[i]; bs.mSrc[keptM] = src; bs.mBorn[keptM] = bs.mBorn[i];
        bs.mE[keptM] = bs.mE[i]; bs.mRef[keptM] = bs.mRef[i]; bs.mTp[keptM] = bs.mTp[i];
      }
      bs.mX[keptM] = nx; bs.mY[keptM] = ny; bs.mZ[keptM] = nz; bs.mSettled[keptM] = settled;
      keptM++;
    }
    bs.snowCount = keptM;

    // 5. Spatial hashes & emitters
    cellMoteHead.fill(-1);
    for (let i = 0; i < bs.snowCount; i++) { const ci = cellOf(bs.mX[i], bs.mY[i], bs.mZ[i]); moteNext[i] = cellMoteHead[ci]; cellMoteHead[ci] = i; }
    cellBodyHead.fill(-1);
    for (let i = 0; i < bs.bodyCount; i++) { const ci = cellOf(bs.bX[i], bs.bY[i], bs.bZ[i]); bodyNext[i] = cellBodyHead[ci]; cellBodyHead[ci] = i; }
    emHead.fill(-1); emCount = 0;
    for (let i = 0; i < bs.snowCount; i++) addEmitter(bs, bs.mX[i], bs.mY[i], bs.mZ[i], bs.mSrc[i] === 1 || bs.mSrc[i] === 2 ? 1.0 : bs.mE[i] > 0 ? 0.45 : 0.22);
    for (let i = 0; i < bs.siteCount; i++) addEmitter(bs, bs.siteX[i], bs.siteY[i], bs.siteZ[i], 0.75 * (bs.siteMass[i] / bs.siteCap[i]));
    for (let i = 0; i < bs.bodyCount; i++) addEmitter(bs, bs.bX[i], bs.bY[i], bs.bZ[i], 0.14 * (bs.bMass[i] / 10));

    // 6. Sensing, policy, mouth-contact feeding, hydrodynamics, and aperture check
    const nBodies = bs.bodyCount;
    for (let i = 0; i < nBodies; i++) {
      if (bs.bCool[i] > 0) bs.bCool[i]--;
      if (bs.bMass[i] < MIN_MASS) { nsValid[i] = 0; continue; }
      nsValid[i] = 1; nsMigrateDir[i] = 0;

      const bx = bs.bX[i], by = bs.bY[i], bz = bs.bZ[i], id = bs.bId[i];
      const cosY = cos(bs.bYaw[i]), sinY = msin(bs.bYaw[i]), cosP = cos(bs.bPitch[i]), sinP = msin(bs.bPitch[i]);
      const fx = cosP * cosY, fy = sinP, fz = cosP * sinY, lx = -sinY, lz = cosY;
      const wl = 48 + bs.gWhisk[i] * 34, es = 42 + bs.gEye[i] * 30;
      const cSigma = NOISE_SIGMA / (1 + bs.gWhisk[i] * 0.12), lSigma = NOISE_SIGMA / (1 + bs.gEye[i] * 0.20);
      const vCN = sampleChem(bx + fx * wl, by + fy * wl, bz + fz * wl);
      const cN = vCN / (vCN + K_CHEM) + receptorNoise(bSeed, t, id * 11 + 1, cSigma);
      const vCL = sampleChem(bx + fx * (wl * 0.5) + lx * wl, by + fy * (wl * 0.5), bz + fz * (wl * 0.5) + lz * wl);
      const cL = vCL / (vCL + K_CHEM) + receptorNoise(bSeed, t, id * 11 + 2, cSigma);
      const vCR = sampleChem(bx + fx * (wl * 0.5) - lx * wl, by + fy * (wl * 0.5), bz + fz * (wl * 0.5) - lz * wl);
      const cR = vCR / (vCR + K_CHEM) + receptorNoise(bSeed, t, id * 11 + 3, cSigma);
      const vCU = sampleChem(bx + fx * (wl * 0.5), clip(by + wl, 0, H - 1), bz + fz * (wl * 0.5));
      const cU = vCU / (vCU + K_CHEM) + receptorNoise(bSeed, t, id * 11 + 4, cSigma);
      const vCD = sampleChem(bx + fx * (wl * 0.5), clip(by - wl, 0, H - 1), bz + fz * (wl * 0.5));
      const cD = vCD / (vCD + K_CHEM) + receptorNoise(bSeed, t, id * 11 + 5, cSigma);

      const vLN = sampleIrradiance(bs, bx + fx * es, by + fy * es, bz + fz * es, sunSurfApprox, shafts, meanRaw);
      const lN = vLN / (vLN + K_LIGHT) + receptorNoise(bSeed, t, id * 11 + 6, lSigma);
      const vLL = sampleIrradiance(bs, bx + lx * es, by, bz + lz * es, sunSurfApprox, shafts, meanRaw);
      const lL = vLL / (vLL + K_LIGHT) + receptorNoise(bSeed, t, id * 11 + 7, lSigma);
      const vLR = sampleIrradiance(bs, bx - lx * es, by, bz - lz * es, sunSurfApprox, shafts, meanRaw);
      const lR = vLR / (vLR + K_LIGHT) + receptorNoise(bSeed, t, id * 11 + 8, lSigma);
      const vLU = sampleIrradiance(bs, bx, clip(by + es, 0, H - 1), bz, sunSurfApprox, shafts, meanRaw);
      const lU = vLU / (vLU + K_LIGHT) + receptorNoise(bSeed, t, id * 11 + 9, lSigma);
      const vLD = sampleIrradiance(bs, bx, clip(by - es, 0, H - 1), bz, sunSurfApprox, shafts, meanRaw);
      const lD = vLD / (vLD + K_LIGHT) + receptorNoise(bSeed, t, id * 11 + 10, lSigma);

      const chemoLR = cL - cR, chemoUD = cU - cD, chemoSum = clip(cN, 0, 1);
      const lightLR = lL - lR, lightUD = lU - lD, lightSum = clip(lN, 0, 1);
      const eNorm = clip(bs.bE[i] / maxEnergyOf(bs.bMass[i]), 0, 1);
      const gutSum = bs.gAx[i * 5 + 2] + bs.gLat[i * 5 + 2];
      const gCap = max(1, gutCapOfRaw(bs.bMass[i], gutSum));
      const gNorm = clip(bs.gutLen[i] / gCap, 0, 1);
      const wO = i * POLICY_LEN;
      const yawRaw = (bs.gW[wO] * chemoLR * 4.0 + bs.gW[wO + 1] * lightLR * 4.0 + bs.gW[wO + 2] * chemoSum + bs.gW[wO + 3] * 0.22) / 10;
      const pitchRaw = (bs.gW[wO + 4] * chemoUD * 4.0 + bs.gW[wO + 5] * lightUD * 4.0 + bs.gW[wO + 6] * (eNorm - 0.5) + bs.gW[wO + 7] * 0.22) / 10;
      const thrRaw = (bs.gW[wO + 8] * chemoSum * 2.0 + bs.gW[wO + 9] * lightSum * 2.0 + bs.gW[wO + 10] * (eNorm - 0.5) + bs.gW[wO + 11] * (gNorm - 0.5) + bs.gW[wO + 12] * 0.45 + bs.gW[wO + 13] * abs(chemoLR) * 3.0) / 10;
      const yawCmd = tanh(yawRaw), pitchCmd = tanh(pitchRaw), throttle = clip(0.5 + 0.5 * tanh(thrRaw), 0.12, 1.0);

      const organDrag = 1 + bs.gWhisk[i] * 0.025 + bs.gEye[i] * 0.015;
      const organMaint = bs.gWhisk[i] * 0.004 + bs.gEye[i] * 0.004;
      const torqueMax = 0.14 + bs.gmTurnLev[i] * 0.03;
      const yawTorque = yawCmd * torqueMax, pitchTorque = pitchCmd * torqueMax * 0.85;
      const Irot = max(0.5, (bs.gmRotI[i] / 12) * organDrag);
      const newVyaw = (bs.bVyaw[i] + yawTorque / Irot) * 0.65;
      const newVpitch = (bs.bVpitch[i] + pitchTorque / Irot) * 0.65;
      const newYaw = wrapAngle(bs.bYaw[i] + newVyaw);
      const newPitch = clip(bs.bPitch[i] + newVpitch, -1.0, 1.0);
      const ax = cos(newPitch) * cos(newYaw), ay = msin(newPitch), az = cos(newPitch) * msin(newYaw);

      const cap = gutCapOfRaw(bs.bMass[i], gutSum);
      if (bs.bCool[i] === 0 && bs.gutLen[i] < cap) {
        const mDist = bodyRadius(bs.bMass[i]) * 0.75 + bs.gmReach[i] * 0.45;
        const mx = clip(round(bx + ax * mDist), 0, W - 1), my = clip(round(by + ay * mDist), 0, H - 1), mz = clip(round(bz + az * mDist), 0, L - 1);
        const reach = bodyRadius(bs.bMass[i]) + 46 + bs.gmReach[i] * 0.9, reach2 = reach * reach;
        const jTot = bs.gAx[i * 5 + 1] + bs.gLat[i * 5 + 1];
        const jawForce = jTot * jTot * bs.gmJawCrush[i] * (0.6 + 0.4 * cbrt(bs.bMass[i]));
        const mouthCell = cellOf(mx, my, mz);
        let fed = false;

        if (jawForce >= 7) {
          const gPred = bodyRadius(bs.bMass[i]) * (1.25 + 0.25 * jTot);
          let bi = cellBodyHead[mouthCell];
          while (bi !== -1) {
            const dx = mx - bs.bX[bi], dy = my - bs.bY[bi], dz = mz - bs.bZ[bi];
            if (bs.bId[bi] !== id && bs.bMass[bi] >= MIN_MASS && dx * dx + dy * dy + dz * dz <= reach2) {
              const wPrey = 2 * bodyRadius(bs.bMass[bi]);
              const pTough = bs.gmTough[bi] * (1 + bs.bMass[bi] * 0.04);
              const pBase = clip((jawForce - pTough * 0.32) / (jawForce + pTough * 0.50), 0.16, 0.92);
              const room = cap - bs.gutLen[i];
              const canEngulf = wPrey <= gPred && room >= bs.bMass[bi];
              const roll = (key(bSeed, t, id * 97 + bs.bId[bi]) & 1023) / 1024;
              const swallow = canEngulf ? 1.0 : clip(gPred / max(1, wPrey), 0.12, 1.0);
              bs.bCool[i] = HANDLING_COOLDOWN + (canEngulf ? bs.bMass[bi] >> 1 : 1);
              if (roll < pBase * swallow) {
                const dose = chemicalDose(bs.gToxKey[bi], bs.gDetKey[i], bs.bActTox[bi], bs.bActDet[i]);
                if (dose > 0 && (key(bSeed, t, id * 193 + bs.bId[bi] * 7) & 63) < dose) {
                  const loss = min(max(0, bs.bE[i]), dose >> 2);
                  bs.bE[i] -= loss; bs.bCool[i] += 4; bs.bLastRej[i] = t; totalRejects++;
                  fed = true; break;
                }
                const pG = gaiaGuildOf(bs.bMass[i], bs.gRxPath[i], bs.gRxRate[i], bs.gToxKey[i]);
                const vG = gaiaGuildOf(bs.bMass[bi], bs.gRxPath[bi], bs.gRxRate[bi], bs.gToxKey[bi]);
                const pSG = gaiaGuildOf(bs.bMass[i], bs.shRxPath[i], bs.shRxRate[i], bs.shToxKey[i]);
                const vSG = gaiaGuildOf(bs.bMass[bi], bs.shRxPath[bi], bs.shRxRate[bi], bs.shToxKey[bi]);
                const itemE = floor((17 * (64 - dose)) / 64);
                const itemRef = min(10, 3 + (dose >> 3));
                if (canEngulf) {
                  const pmOrig = bs.bMass[bi];
                  for (let u = 0; u < pmOrig; u++) gutPush(bs, i, itemE, itemRef, 1, bs.bTp[bi]);
                  while (bs.gutLen[bi] > 0) {
                    gutPop(bs, bi);
                    if (bs.gutLen[i] < cap) gutPush(bs, i, popE, popRef, popOrig, popTp);
                    else emitSnow(bs, 0, bs.bX[bi], bs.bY[bi], bs.bZ[bi], max(1, round(popE * 0.5)), popRef, popTp);
                  }
                  bs.bMass[bi] = 0; bs.bE[bi] = 0; bs.gutLen[bi] = 0;
                  totalEngulfs++; bs.bMeals[i]++; recordInteraction(pG, vG, pSG, vSG, 0);
                  fed = true; break;
                } else {
                  bs.bMass[bi]--;
                  if (bs.bMass[bi] >= MIN_MASS) { cacheGeom(bs, bi); expelExcessGut(bs, bi); }
                  else {
                    while (bs.gutLen[bi] > 0) { gutPop(bs, bi); emitSnow(bs, 1, bs.bX[bi], bs.bY[bi], bs.bZ[bi], popE, popRef, popTp); }
                    bs.bMass[bi] = 0; bs.bE[bi] = 0;
                  }
                  gutPush(bs, i, itemE, itemRef, 1, bs.bTp[bi]);
                  totalNips++; bs.bMeals[i]++; recordInteraction(pG, vG, pSG, vSG, 1);
                  fed = true; break;
                }
              }
              fed = true; break;
            }
            bi = bodyNext[bi];
          }
        }
        if (!fed && jawForce >= 6) {
          for (let si = 0; si < bs.siteCount; si++) {
            const dx = mx - bs.siteX[si], dy = my - bs.siteY[si], dz = mz - bs.siteZ[si];
            if (bs.siteMass[si] > BASAL_REFUGE && dx * dx + dy * dy + dz * dz <= reach2) {
              const pShear = clip(jawForce / (jawForce + 18), 0.12, 0.85);
              bs.bCool[i] = HANDLING_COOLDOWN;
              if ((key(bSeed, t, id * 71 + bs.siteId[si]) & 1023) < pShear * 1024) {
                bs.siteMass[si]--; bs.siteY[si] = round((bs.siteHeight[si] * (bs.siteMass[si] + 20)) / (bs.siteCap[si] + 20));
                gutPush(bs, i, 15, 5, 0, 1.0); bs.bMeals[i]++;
              }
              fed = true; break;
            }
          }
        }
        if (!fed) {
          let mi = cellMoteHead[mouthCell];
          while (mi !== -1) {
            const dx = mx - bs.mX[mi], dy = my - bs.mY[mi], dz = mz - bs.mZ[mi];
            if (bs.mE[mi] >= 0 && dx * dx + dy * dy + dz * dz <= reach2) {
              const pCatch = clip(0.28 + gutSum * 0.06 + jTot * 0.03, 0.25, 0.9);
              bs.bCool[i] = HANDLING_COOLDOWN - 2;
              if ((key(bSeed, t, id * 53 + bs.mId[mi]) & 1023) < pCatch * 1024) {
                gutPush(bs, i, bs.mE[mi], bs.mRef[mi], 2, bs.mTp[mi]);
                bs.bMeals[i]++; bs.mE[mi] = -1;
              }
              break;
            }
            mi = moteNext[mi];
          }
        }
      }

      const ci = cellOf(bx, by, bz);
      const uCell = bs.field.u[ci] / 5, vCell = bs.field.v[ci] / 5, wCell = bs.field.w[ci] / 5;
      const mEff = max(1, bs.bMass[i] + bs.gutLen[i] * 0.5);
      const stroking = bs.bCyc[i] < bs.gDuty[i];
      const Tcycle = (26 + bs.gmThrustLev[i] * 20) * cbrt(max(1, bs.bMass[i]) / 8) * throttle;
      const rawT = stroking ? Tcycle / bs.gDuty[i] : 0;
      const waterDensity = 222 - round((by / H) * 78) - round((bs.field.heat[ci] - 180) * 0.14);
      const fBuoy = clip((waterDensity - (bs.gmNetDens[i] + 3 * bs.gutLen[i])) * 0.72, -58, 58);
      const onBed = by <= FLOOR_Y + 6;
      const chi = onBed && fBuoy < 0 ? clip(-fBuoy / 36, 0, 1) : 0;
      const tWater = (1 - chi) * rawT;

      const vxPre = bs.bVx[i] + (tWater * ax) / mEff, vyPre = bs.bVy[i] + (tWater * ay + fBuoy) / mEff, vzPre = bs.bVz[i] + (tWater * az) / mEff;
      const activeDragMult = (stroking ? 2.0 : 1.0) * organDrag;
      const ca = 0.0024 * activeDragMult * bs.gmFrontDrag[i], cl = 0.0032 * activeDragMult * bs.gmLatDrag[i];
      const wx0 = vxPre - uCell, wy0 = vyPre - vCell, wz0 = vzPre - wCell;
      const sp0 = hypot(wx0, wy0, wz0), par = wx0 * ax + wy0 * ay + wz0 * az;
      const px0 = par * ax, py0 = par * ay, pz0 = par * az;
      const tx0 = wx0 - px0, ty0 = wy0 - py0, tz0 = wz0 - pz0;
      const dPar = 1 / (1 + (ca * sp0) / mEff), dPerp = 1 / (1 + (cl * sp0) / mEff);
      let nvx = uCell + (px0 * dPar + tx0 * dPerp);
      let nvy = vCell + (py0 * dPar + ty0 * dPerp);
      let nvz = wCell + (pz0 * dPar + tz0 * dPerp);

      if (by + nvy <= FLOOR_Y) {
        let normalLoad = 0;
        if (nvy < 0) { normalLoad = mEff * (FLOOR_Y - (by + nvy)); nvy = FLOOR_Y - by; }
        if (normalLoad > 0 && chi > 0) {
          const hNorm = hypot(ax, az);
          if (hNorm > 0.05) {
            const mu = 1.3 + min(0.8, bs.gmBedArea[i] * 0.15);
            const fTrac = min(chi * rawT, mu * normalLoad);
            nvx += (fTrac * (ax / hNorm)) / mEff; nvz += (fTrac * (az / hNorm)) / mEff;
          }
        }
      }
      const speed = hypot(nvx, nvy, nvz);
      if (speed > 62) { const sc = 62 / speed; nvx *= sc; nvy *= sc; nvz *= sc; }

      let nx = bx + nvx, ny = by + nvy, nz = bz + nvz, finalYaw = newYaw;
      // Physical aperture ring migration when numBasins === 3 (middle y×z window, purely geometric, identity-free!)
      const inAperture = numBasins === 3 && ny >= H * 0.30 && ny <= H * 0.70 && nz >= L * 0.25 && nz <= L * 0.75;
      if (nx < margin) {
        if (inAperture && nvx < -2.0) { nsMigrateDir[i] = -1; nx = W - margin - 48; }
        else { nx = margin; if (nvx < 0) { nvx = -nvx * 0.6; finalYaw = wrapAngle(PI - finalYaw); } }
      } else if (nx > W - margin) {
        if (inAperture && nvx > 2.0) { nsMigrateDir[i] = +1; nx = margin + 48; }
        else { nx = W - margin; if (nvx > 0) { nvx = -nvx * 0.6; finalYaw = wrapAngle(PI - finalYaw); } }
      }
      if (ny < FLOOR_Y) { ny = FLOOR_Y; nvy = max(0, nvy); }
      else if (ny > H - 150) { ny = H - 150; nvy = -abs(nvy) * 0.25; }
      if (nz < 140) { nz = 140; if (nvz < 0) { nvz = -nvz * 0.6; finalYaw = wrapAngle(-finalYaw); } }
      else if (nz > L - 140) { nz = L - 140; if (nvz > 0) { nvz = -nvz * 0.6; finalYaw = wrapAngle(-finalYaw); } }

      const relDot = (nvx - uCell) * ax + (nvy - vCell) * ay + (nvz - wCell) * az;
      const waterWork = max(0, tWater * relDot) / 14000;
      const slipLoss = (tWater * tWater) / (26000 * (bs.gmThrustLev[i] * 0.35 + 1.5));
      const turnWork = (abs(yawTorque) + abs(pitchTorque)) * Irot * 0.015;
      nsX[i] = round(nx); nsY[i] = round(ny); nsZ[i] = round(nz);
      nsVx[i] = nvx; nsVy[i] = nvy; nsVz[i] = nvz;
      nsYaw[i] = finalYaw; nsPitch[i] = newPitch; nsVyaw[i] = newVyaw; nsVpitch[i] = newVpitch;
      nsBurn[i] = waterWork + slipLoss + turnWork + organMaint;
    }

    // Compact eaten snow
    let keptM2 = 0;
    for (let i = 0; i < bs.snowCount; i++) {
      if (bs.mE[i] >= 0) {
        if (keptM2 !== i) {
          bs.mId[keptM2] = bs.mId[i]; bs.mSrc[keptM2] = bs.mSrc[i]; bs.mBorn[keptM2] = bs.mBorn[i]; bs.mSettled[keptM2] = bs.mSettled[i];
          bs.mX[keptM2] = bs.mX[i]; bs.mY[keptM2] = bs.mY[i]; bs.mZ[keptM2] = bs.mZ[i];
          bs.mE[keptM2] = bs.mE[i]; bs.mRef[keptM2] = bs.mRef[i]; bs.mTp[keptM2] = bs.mTp[i];
        }
        keptM2++;
      }
    }
    bs.snowCount = keptM2;

    // 7. Commit movement, digestion, catabolism, death, division (stage newborns in [maxBodies..2*maxBodies))
    let aliveCount = 0;
    let newbornCount = 0;
    for (let i = 0; i < nBodies; i++) {
      if (nsValid[i] === 0 || bs.bMass[i] < MIN_MASS) continue;
      bs.bX[i] = nsX[i]; bs.bY[i] = nsY[i]; bs.bZ[i] = nsZ[i];
      bs.bVx[i] = nsVx[i]; bs.bVy[i] = nsVy[i]; bs.bVz[i] = nsVz[i];
      bs.bYaw[i] = nsYaw[i]; bs.bPitch[i] = nsPitch[i]; bs.bVyaw[i] = nsVyaw[i]; bs.bVpitch[i] = nsVpitch[i];
      bs.bCyc[i] = (bs.bCyc[i] + 1) & 7;

      if (bs.gutLen[i] > 0) {
        bs.bDig[i]++;
        if (bs.bDig[i] >= DIGESTION_PERIOD) {
          bs.bDig[i] = 0;
          gutShift(bs, i);
          const gutSum = bs.gAx[i * 5 + 2] + bs.gLat[i * 5 + 2];
          const eff = clip(0.32 + gutSum * 0.06 - popRef * 0.032, 0.14, 0.90);
          const gain = popE * eff;
          bs.bE[i] = min(maxEnergyOf(bs.bMass[i]), bs.bE[i] + gain);
          const alpha = clip(gain / (gain + 26), 0.04, 0.30);
          bs.bTp[i] = bs.bTp[i] * (1 - alpha) + (popTp + 1.0) * alpha;
          if (bs.bMass[i] < MAX_MASS && gain >= 4 && bs.bE[i] >= TISSUE_BUILD_COST + 10) {
            bs.bMass[i]++; bs.bE[i] -= TISSUE_BUILD_COST; cacheGeom(bs, i);
          } else {
            const idx3 = 3 * N + cellOf(bs.bX[i], bs.bY[i], bs.bZ[i]);
            bs.chem[idx3]++;
            bs.lastProdGuild[idx3] = gaiaGuildOf(bs.bMass[i], bs.gRxPath[i], bs.gRxRate[i], bs.gToxKey[i]);
            bs.lastProdShGuild[idx3] = gaiaGuildOf(bs.bMass[i], bs.shRxPath[i], bs.shRxRate[i], bs.shToxKey[i]);
          }
        }
      }

      const ci = cellOf(bs.bX[i], bs.bY[i], bs.bZ[i]);
      const age = t - bs.bBorn[i];
      const wear = age > 1400 ? (age - 1400) / 2100 : 0;
      const baseMaint = (bs.bMass[i] * (5.2 + bs.field.heat[ci] / 95)) / 720;
      const segMaint = bs.gmSegCount[i] * 0.012;
      bs.bE[i] -= max(0.035, baseMaint + segMaint + wear * 0.065 + nsBurn[i]);

      let massChanged = false;
      while (bs.bE[i] <= 0 && bs.bMass[i] >= MIN_MASS) {
        bs.bMass[i]--; bs.bE[i] += CATABOLISM_RETURN;
        const idx3 = 3 * N + ci;
        bs.chem[idx3]++;
        bs.lastProdGuild[idx3] = gaiaGuildOf(bs.bMass[i] + 1, bs.gRxPath[i], bs.gRxRate[i], bs.gToxKey[i]);
        bs.lastProdShGuild[idx3] = gaiaGuildOf(bs.bMass[i] + 1, bs.shRxPath[i], bs.shRxRate[i], bs.shToxKey[i]);
        massChanged = true;
        if (bs.bMass[i] >= MIN_MASS) expelExcessGut(bs, i);
      }
      if (bs.bMass[i] < MIN_MASS) {
        deaths++;
        let u = 0;
        while (bs.gutLen[i] > 0) {
          gutShift(bs, i);
          const r = key(bSeed, t, bs.bId[i] * 173 + u++);
          emitSnow(bs, 1, bs.bX[i] + (r & 63) - 32, bs.bY[i] + ((r >>> 6) & 63) - 32, bs.bZ[i] + ((r >>> 12) & 63) - 32, popE, popRef, popTp);
        }
        bs.bMass[i] = 0; bs.bE[i] = 0; continue;
      }
      if (massChanged) cacheGeom(bs, i);

      if (bs.bMass[i] >= bs.gDivM[i] && bs.bE[i] >= 18 + bs.gDivM[i] * 1.5 && aliveCount + newbornCount < popCapPerBasin) {
        const dMass = floor(bs.bMass[i] / 2), pMass = bs.bMass[i] - dMass;
        if (dMass >= MIN_MASS && pMass >= MIN_MASS && aliveCount + newbornCount + 1 < bs.maxBodies) {
          const eAvail = bs.bE[i] - DIV_ENERGY_COST;
          const dE = floor(eAvail / 2);
          bs.bMass[i] = pMass; bs.bE[i] = min(maxEnergyOf(pMass), eAvail - dE);
          bs.bLastDiv[i] = t; bs.bOff[i]++; cacheGeom(bs, i);

          const dst = bs.maxBodies + newbornCount;
          const id = bs.bId[i];
          const r1 = key(bSeed, t, id * 257 + births);
          const r2 = key(bSeed, t, id * 521 + births);
          const r3 = key(bSeed, t, id * 773 + births);
          const r4 = key(bSeed, t, id * 1031 + births);
          const rChem = key(bSeed, t, id * 2063 + births);
          const rShad = key(bSeed ^ shadowSalt, t, id * 4099 + births);
          mutateChildSlot(bs, i, dst, r1, r2, r3, r4, rChem, rShad);

          bs.gutHead[dst] = 0; bs.gutLen[dst] = 0;
          const pCap = gutCapOfRaw(bs.bMass[i], bs.gAx[i * 5 + 2] + bs.gLat[i * 5 + 2]);
          const cCap = gutCapOfRaw(dMass, bs.gAx[dst * 5 + 2] + bs.gLat[dst * 5 + 2]);
          while (bs.gutLen[i] > pCap) {
            gutPop(bs, i);
            if (bs.gutLen[dst] < cCap) gutPush(bs, dst, popE, popRef, popOrig, popTp);
            else emitSnow(bs, 0, bs.bX[i], bs.bY[i], bs.bZ[i], max(1, round(popE * 0.5)), popRef, popTp);
          }
          births++;
          const nextGen = bs.bGen[i] + 1;
          if (nextGen > maxGeneration) maxGeneration = nextGen;
          const childId = ++serial;
          const ang = ((r1 & 63) / 64) * 2 * PI;
          bs.bId[dst] = childId; bs.bParent[dst] = id; bs.bFounder[dst] = bs.bFounder[i];
          bs.bGen[dst] = nextGen; bs.bBorn[dst] = t; bs.bMass[dst] = dMass;
          bs.bCohort[dst] = bs.bCohort[i]; bs.bBirthBasin[dst] = bs.idx; bs.bMigrated[dst] = 0;
          bs.bX[dst] = clip(round(bs.bX[i] + cos(ang) * 52), margin, W - margin);
          bs.bY[dst] = clip(round(bs.bY[i] + ((r2 & 31) - 15)), FLOOR_Y, H - 160);
          bs.bZ[dst] = clip(round(bs.bZ[i] + msin(ang) * 42), 140, L - 140);
          bs.bVx[dst] = bs.bVx[i]; bs.bVy[dst] = bs.bVy[i]; bs.bVz[dst] = bs.bVz[i];
          bs.bYaw[dst] = wrapAngle(bs.bYaw[i] + 0.5); bs.bPitch[dst] = bs.bPitch[i]; bs.bVyaw[dst] = 0; bs.bVpitch[dst] = 0;
          bs.bE[dst] = min(maxEnergyOf(dMass), dE); bs.bTp[dst] = bs.bTp[i]; bs.bCool[dst] = HANDLING_COOLDOWN;
          bs.bDig[dst] = r2 % DIGESTION_PERIOD; bs.bCyc[dst] = r2 & 7;
          bs.bActTox[dst] = 0; bs.bActDet[dst] = 0; bs.bActRx[dst] = 0;
          bs.bLastPh[dst] = 0; bs.bLastRej[dst] = -1; bs.bLastDiv[dst] = t; bs.bMeals[dst] = 0; bs.bOff[dst] = 0;
          cacheGeom(bs, dst);
          newbornCount++;
        }
      }

      // Preserve migration flag on compacted alive index (stored per-basin so all 3 basins step before atomic transfer!)
      const mDir = nsMigrateDir[i];
      if (aliveCount !== i) copyBodySlot(bs, i, bs, aliveCount);
      bs.migDir[aliveCount] = mDir;
      aliveCount++;
    }
    for (let k = 0; k < newbornCount; k++) {
      copyBodySlot(bs, bs.maxBodies + k, bs, aliveCount);
      bs.migDir[aliveCount] = 0;
      aliveCount++;
    }
    bs.bodyCount = aliveCount;
  }

  function transferMigrants() {
    if (numBasins !== 3) return;
    // Stage migrants atomically out of each basin into target basins' staging tail [maxBodies..2*maxBodies)
    const incomingCounts = [0, 0, 0];
    // Collect per-basin migration directions? Wait: nsMigrateDir was overwritten per basin!
    // So instead we collect migrants right after each basin step! (See step() below.)
    void incomingCounts;
  }
  void transferMigrants;

  function capturePeriodicMetrics() {
    const day = round(t / DAY);
    // 5-epoch Red Queen snapshots at Days 60, 120, 180, 240, 300
    if (day === 60 || day === 120 || day === 180 || day === 240 || day === 300) {
      const tKeys: number[] = [], dKeys: number[] = [], tLoads: number[] = [], dLoads: number[] = [];
      const shTKeys: number[] = [], shDKeys: number[] = [], shTLoads: number[] = [], shDLoads: number[] = [];
      const fSet = new Set<number>();
      let pop = 0;
      for (const bs of basins) {
        pop += bs.bodyCount;
        for (let i = 0; i < bs.bodyCount; i++) {
          fSet.add(bs.bFounder[i]);
          if (tKeys.length < 160) {
            tKeys.push(bs.gToxKey[i]); dKeys.push(bs.gDetKey[i]); tLoads.push(bs.gToxLoad[i]); dLoads.push(bs.gDetLoad[i]);
            shTKeys.push(bs.shToxKey[i]); shDKeys.push(bs.shDetKey[i]); shTLoads.push(bs.shToxLoad[i]); shDLoads.push(bs.shDetLoad[i]);
          }
        }
      }
      epochChemSnapshots.push({ day, pop, tKeys, dKeys, tLoads, dLoads, shTKeys, shDKeys, shTLoads, shDLoads });
      epochFounders.push({ day, founders: fSet });
      // Matched-count rarefied richness (M = 200)
      const rarefy = (seq: number[], salt: number): number => {
        if (seq.length === 0) return 0;
        const M = min(200, seq.length);
        const s = new Set<number>();
        for (let k = 0; k < M; k++) s.add(seq[key(seed, salt + day, k) % seq.length]);
        return s.size;
      };
      epochRichness.push({ day, rarefiedReal: rarefy(realEventSeq, 4011), rarefiedShadow: rarefy(shadowEventSeq, 4011) });
    }
  }

  function step() {
    t++;
    const totalPh = photonSchedule[(t - 1) % photonSchedule.length];
    totalIncidentPhotons += BigInt(totalPh);
    const { shafts, meanRaw } = computeShaftNormalization(t);

    if (numBasins === 1) {
      stepBasin(basins[0], totalPh, shafts, meanRaw);
    } else {
      for (let b = 0; b < 3; b++) basinWts[b] = basins[b].profile.lightWeight;
      apportionNoAlloc(totalPh, basinWts, 3, basinPh, basinRem, t % 3);
      // Step all 3 basins FIRST (staging newborns cleanly inside each basin's [maxBodies..2*maxBodies) tail)
      for (let b = 0; b < 3; b++) {
        stepBasin(basins[b], basinPh[b], shafts, meanRaw);
      }
      // Now stage all aperture crossers atomically into destination basins' staging tails (ZERO overlap with newborns!)
      const incoming = [0, 0, 0];
      for (let b = 0; b < 3; b++) {
        const bs = basins[b];
        let kept = 0;
        for (let i = 0; i < bs.bodyCount; i++) {
          const dir = bs.migDir[i];
          if (dir !== 0) {
            const targetIdx = (b + (dir > 0 ? 1 : 2)) % 3;
            const dstB = basins[targetIdx];
            if (dstB.bodyCount + incoming[targetIdx] < dstB.maxBodies) {
              const dstSlot = dstB.maxBodies + incoming[targetIdx]++;
              copyBodySlot(bs, i, dstB, dstSlot);
              dstB.bMigrated[dstSlot] = 1;
              totalMigrations++;
              continue;
            }
          }
          if (kept !== i) copyBodySlot(bs, i, bs, kept);
          kept++;
        }
        bs.bodyCount = kept;
      }
      // Commit incoming migrants atomically into each destination basin (zero double-stepping!)
      for (let b = 0; b < 3; b++) {
        const bs = basins[b];
        for (let k = 0; k < incoming[b]; k++) {
          copyBodySlot(bs, bs.maxBodies + k, bs, bs.bodyCount++);
        }
      }
    }

    if (t % (60 * DAY) === 0) capturePeriodicMetrics();
  }

  function check() {
    const m = globalMatter();
    if (m !== TOTAL_MATTER) throw new Error(`Gaia matter mismatch at t=${t}: ${m} != ${TOTAL_MATTER}`);
    const ids = new Set<number>();
    for (const bs of basins) {
      for (let i = 0; i < 4 * N; i++) if (bs.chem[i] < 0) throw new Error(`Negative chem in basin ${bs.idx}`);
      for (let i = 0; i < BED_COLS; i++) if (bs.bedSediment[i] < 0) throw new Error(`Negative sediment in basin ${bs.idx}`);
      for (let i = 0; i < bs.bodyCount; i++) {
        if (ids.has(bs.bId[i])) throw new Error(`Duplicate body ID ${bs.bId[i]} at t=${t}`);
        ids.add(bs.bId[i]);
        if (!Number.isFinite(bs.bE[i]) || bs.bE[i] < 0) throw new Error(`Invalid energy at t=${t}`);
        const cap = gutCapOfRaw(bs.bMass[i], bs.gAx[i * 5 + 2] + bs.gLat[i * 5 + 2]);
        if (bs.gutLen[i] > cap) throw new Error(`Gut overflow (${bs.gutLen[i]} > ${cap}) at t=${t}`);
      }
    }
  }

  function exportForkState(): GaiaForkState {
    return {
      t, serial, births, deaths, maxGeneration, totalIncidentPhotons, totalMigrations,
      seenRealMotifs: Array.from(seenRealMotifs),
      seenShadowMotifs: Array.from(seenShadowMotifs),
      basins: basins.map((bs) => ({
        fieldU: new Int16Array(bs.field.u), fieldV: new Int16Array(bs.field.v), fieldW: new Int16Array(bs.field.w),
        fieldHeat: new Uint16Array(bs.field.heat), fieldShade: new Uint16Array(bs.field.shade), fieldDrag: new Uint16Array(bs.field.drag),
        lastProdGuild: new Int16Array(bs.lastProdGuild), lastProdShGuild: new Int16Array(bs.lastProdShGuild),
        chem: new Int32Array(bs.chem), bedSediment: new Int32Array(bs.bedSediment),
        siteCount: bs.siteCount,
        siteId: new Int32Array(bs.siteId), siteCol: new Int32Array(bs.siteCol), siteX: new Int32Array(bs.siteX), siteY: new Int32Array(bs.siteY), siteZ: new Int32Array(bs.siteZ),
        siteHeight: new Int32Array(bs.siteHeight), siteCap: new Int32Array(bs.siteCap), siteMass: new Int32Array(bs.siteMass), siteEnergy: new Float64Array(bs.siteEnergy),
        snowCount: bs.snowCount,
        mId: new Int32Array(bs.mId), mSrc: new Uint8Array(bs.mSrc), mBorn: new Int32Array(bs.mBorn), mSettled: new Int32Array(bs.mSettled),
        mX: new Int32Array(bs.mX), mY: new Int32Array(bs.mY), mZ: new Int32Array(bs.mZ), mE: new Int32Array(bs.mE), mRef: new Int32Array(bs.mRef), mTp: new Float64Array(bs.mTp),
        bodyCount: bs.bodyCount,
        bId: new Int32Array(bs.bId), bParent: new Int32Array(bs.bParent), bFounder: new Int32Array(bs.bFounder), bGen: new Int32Array(bs.bGen), bBorn: new Int32Array(bs.bBorn),
        bMass: new Int32Array(bs.bMass), bCohort: new Int8Array(bs.bCohort), bBirthBasin: new Int8Array(bs.bBirthBasin), bMigrated: new Uint8Array(bs.bMigrated),
        bX: new Int32Array(bs.bX), bY: new Int32Array(bs.bY), bZ: new Int32Array(bs.bZ),
        bVx: new Float64Array(bs.bVx), bVy: new Float64Array(bs.bVy), bVz: new Float64Array(bs.bVz),
        bYaw: new Float64Array(bs.bYaw), bPitch: new Float64Array(bs.bPitch), bVyaw: new Float64Array(bs.bVyaw), bVpitch: new Float64Array(bs.bVpitch),
        bE: new Float64Array(bs.bE), bTp: new Float64Array(bs.bTp),
        bCool: new Int32Array(bs.bCool), bDig: new Int32Array(bs.bDig), bCyc: new Int32Array(bs.bCyc),
        bActTox: new Uint8Array(bs.bActTox), bActDet: new Uint8Array(bs.bActDet), bActRx: new Uint8Array(bs.bActRx),
        bLastPh: new Int32Array(bs.bLastPh), bLastRej: new Int32Array(bs.bLastRej), bLastDiv: new Int32Array(bs.bLastDiv), bMeals: new Int32Array(bs.bMeals), bOff: new Int32Array(bs.bOff),
        gBudN: new Uint8Array(bs.gBudN), gAngle: new Uint8Array(bs.gAngle), gAspect: new Uint8Array(bs.gAspect), gAxBias: new Uint8Array(bs.gAxBias),
        gDuty: new Uint8Array(bs.gDuty), gDivM: new Uint8Array(bs.gDivM), gWhisk: new Uint8Array(bs.gWhisk), gEye: new Uint8Array(bs.gEye),
        gAx: new Uint8Array(bs.gAx), gLat: new Uint8Array(bs.gLat), gW: new Int8Array(bs.gW),
        gRxPath: new Uint8Array(bs.gRxPath), gRxRate: new Uint8Array(bs.gRxRate), gToxKey: new Uint8Array(bs.gToxKey), gDetKey: new Uint8Array(bs.gDetKey),
        gToxLoad: new Uint8Array(bs.gToxLoad), gDetLoad: new Uint8Array(bs.gDetLoad),
        shRxPath: new Uint8Array(bs.shRxPath), shRxRate: new Uint8Array(bs.shRxRate), shToxKey: new Uint8Array(bs.shToxKey), shDetKey: new Uint8Array(bs.shDetKey),
        shToxLoad: new Uint8Array(bs.shToxLoad), shDetLoad: new Uint8Array(bs.shDetLoad), shDivM: new Uint8Array(bs.shDivM),
        gutHead: new Int32Array(bs.gutHead), gutLen: new Int32Array(bs.gutLen),
        gutE: new Int32Array(bs.gutE), gutRef: new Int32Array(bs.gutRef), gutOrig: new Uint8Array(bs.gutOrig), gutTp: new Float64Array(bs.gutTp),
      })),
    };
  }

  /** Deterministic FNV-1a 64-bit hash of all physical state (EXCLUDES shadow columns for shadow-isolation tests!). */
  function physicalStateHash(): string {
    let h = 14695981039346656037n;
    const mix = (v: bigint) => { h ^= v; h = (h * 1099511628211n) & 0xffffffffffffffffn; };
    const fBuf = new ArrayBuffer(8), f64 = new Float64Array(fBuf), u64 = new BigUint64Array(fBuf);
    const mixF = (x: number) => { f64[0] = x === 0 ? 0 : x; mix(u64[0]); };
    mix(BigInt(t)); mix(BigInt(serial)); mix(BigInt(births)); mix(BigInt(deaths)); mix(totalIncidentPhotons); mix(BigInt(totalMigrations));
    for (const bs of basins) {
      for (let i = 0; i < N; i++) {
        mix(BigInt(bs.field.u[i] & 0xffff)); mix(BigInt(bs.field.v[i] & 0xffff)); mix(BigInt(bs.field.w[i] & 0xffff));
        mix(BigInt(bs.field.heat[i])); mix(BigInt(bs.field.shade[i])); mix(BigInt(bs.field.drag[i]));
      }
      for (let i = 0; i < 4 * N; i++) mix(BigInt(bs.chem[i] & 0xffffffff));
      for (let i = 0; i < BED_COLS; i++) mix(BigInt(bs.bedSediment[i] & 0xffffffff));
      mix(BigInt(bs.siteCount));
      for (let i = 0; i < bs.siteCount; i++) { mix(BigInt(bs.siteMass[i])); mixF(bs.siteEnergy[i]); }
      mix(BigInt(bs.snowCount));
      for (let i = 0; i < bs.snowCount; i++) { mix(BigInt(bs.mId[i])); mix(BigInt(bs.mX[i])); mix(BigInt(bs.mY[i])); mix(BigInt(bs.mZ[i])); mix(BigInt(bs.mE[i])); }
      mix(BigInt(bs.bodyCount));
      for (let i = 0; i < bs.bodyCount; i++) {
        mix(BigInt(bs.bId[i])); mix(BigInt(bs.bMass[i])); mix(BigInt(bs.bBorn[i])); mix(BigInt(bs.bCool[i])); mix(BigInt(bs.bDig[i])); mix(BigInt(bs.bCyc[i]));
        mix(BigInt(bs.bX[i])); mix(BigInt(bs.bY[i])); mix(BigInt(bs.bZ[i]));
        mixF(bs.bVx[i]); mixF(bs.bVy[i]); mixF(bs.bVz[i]); mixF(bs.bYaw[i]); mixF(bs.bPitch[i]); mixF(bs.bE[i]);
        mix(BigInt(bs.gutLen[i]));
        const gBase = i * MAX_GUT_PER_BODY, gh = bs.gutHead[i];
        for (let g = 0; g < bs.gutLen[i]; g++) {
          const sl = gBase + ((gh + g) & GUT_MASK);
          mix(BigInt(bs.gutE[sl])); mix(BigInt(bs.gutRef[sl])); mix(BigInt(bs.gutOrig[sl]));
        }
        const aO = i * 5, wO = i * POLICY_LEN;
        for (let k = 0; k < 5; k++) { mix(BigInt(bs.gAx[aO + k])); mix(BigInt(bs.gLat[aO + k])); }
        for (let k = 0; k < POLICY_LEN; k++) mix(BigInt(bs.gW[wO + k] & 0xff));
        mix(BigInt(bs.gBudN[i])); mix(BigInt(bs.gAngle[i])); mix(BigInt(bs.gAspect[i])); mix(BigInt(bs.gAxBias[i]));
        mix(BigInt(bs.gDuty[i])); mix(BigInt(bs.gWhisk[i])); mix(BigInt(bs.gEye[i]));
        mix(BigInt(bs.gDivM[i])); mix(BigInt(bs.gRxPath[i])); mix(BigInt(bs.gRxRate[i]));
        mix(BigInt(bs.gToxKey[i])); mix(BigInt(bs.gDetKey[i])); mix(BigInt(bs.gToxLoad[i])); mix(BigInt(bs.gDetLoad[i]));
      }
    }
    return h.toString(16).padStart(16, "0");
  }

  function exportArenaSnapshot(basinIdx = 0): GaiaArenaSnapshot {
    const bs = basins[min(basinIdx, basins.length - 1)];
    const sites: GaiaArenaSnapshot["sites"] = [];
    for (let i = 0; i < bs.siteCount; i++) sites.push({ id: bs.siteId[i], col: bs.siteCol[i], x: bs.siteX[i], y: bs.siteY[i], z: bs.siteZ[i], height: bs.siteHeight[i], capacity: bs.siteCap[i], mass: bs.siteMass[i], energy: bs.siteEnergy[i] });
    const snow: GaiaArenaSnapshot["snow"] = [];
    for (let i = 0; i < bs.snowCount; i++) snow.push({ id: bs.mId[i], src: bs.mSrc[i], born: bs.mBorn[i], settled: bs.mSettled[i], x: bs.mX[i], y: bs.mY[i], z: bs.mZ[i], e: bs.mE[i], ref: bs.mRef[i], tp: bs.mTp[i] });
    return { chem: new Int32Array(bs.chem), bedSediment: new Int32Array(bs.bedSediment), sites, snow };
  }

  function sampleCohort(n: number, salt: number): GaiaCohortSample[] {
    const all: Array<{ bs: GaiaBasin; idx: number }> = [];
    for (const bs of basins) for (let i = 0; i < bs.bodyCount; i++) all.push({ bs, idx: i });
    if (all.length === 0) return [];
    const out: GaiaCohortSample[] = [];
    for (let k = 0; k < n; k++) {
      const pick = all[key(seed, salt, k) % all.length];
      out.push({ mass: pick.bs.bMass[pick.idx], genome: extractGenome(pick.bs, pick.idx) });
    }
    return out;
  }

  function computeRedQueenTimeShift(): { sShiftFunc: number; sShiftShadow: number; sShiftExcess: number; sShiftCommonExcess: number } {
    if (epochChemSnapshots.length < 2) return { sShiftFunc: 0, sShiftShadow: 0, sShiftExcess: 0, sShiftCommonExcess: 0 };
    const E = epochChemSnapshots.length;
    const scorePair = (epP: typeof epochChemSnapshots[0], epQ: typeof epochChemSnapshots[0], shadow: boolean, commonLoad: boolean): number => {
      const nP = epP.dKeys.length, nQ = epQ.tKeys.length;
      if (nP === 0 || nQ === 0) return 0;
      let s = 0, cnt = 0;
      const stepP = max(1, floor(nP / 32)), stepQ = max(1, floor(nQ / 32));
      for (let i = 0; i < nP; i += stepP) {
        const dk = shadow ? epP.shDKeys[i] : epP.dKeys[i];
        const dl = commonLoad ? 4 : (shadow ? epP.shDLoads[i] : epP.dLoads[i]);
        for (let j = 0; j < nQ; j += stepQ) {
          const tk = shadow ? epQ.shTKeys[j] : epQ.tKeys[j];
          const tl = commonLoad ? 4 : (shadow ? epQ.shTLoads[j] : epQ.tLoads[j]);
          const dose = chemicalDose(tk, dk, tl, dl);
          s += 1 - dose / 64;
          cnt++;
        }
      }
      return cnt > 0 ? s / cnt : 0;
    };
    let pastF = 0, futF = 0, pastS = 0, futS = 0, pastFC = 0, futFC = 0, pastSC = 0, futSC = 0, nPairs = 0;
    for (let p = 0; p < E; p++) {
      for (let q = 0; q < E; q++) {
        if (p === q) continue;
        if (p > q) {
          pastF += scorePair(epochChemSnapshots[p], epochChemSnapshots[q], false, false);
          pastS += scorePair(epochChemSnapshots[p], epochChemSnapshots[q], true, false);
          pastFC += scorePair(epochChemSnapshots[p], epochChemSnapshots[q], false, true);
          pastSC += scorePair(epochChemSnapshots[p], epochChemSnapshots[q], true, true);
          nPairs++;
        } else {
          futF += scorePair(epochChemSnapshots[p], epochChemSnapshots[q], false, false);
          futS += scorePair(epochChemSnapshots[p], epochChemSnapshots[q], true, false);
          futFC += scorePair(epochChemSnapshots[p], epochChemSnapshots[q], false, true);
          futSC += scorePair(epochChemSnapshots[p], epochChemSnapshots[q], true, true);
        }
      }
    }
    const sShiftFunc = nPairs > 0 ? (pastF - futF) / nPairs : 0;
    const sShiftShadow = nPairs > 0 ? (pastS - futS) / nPairs : 0;
    const sShiftCommonFunc = nPairs > 0 ? (pastFC - futFC) / nPairs : 0;
    const sShiftCommonShadow = nPairs > 0 ? (pastSC - futSC) / nPairs : 0;
    return { sShiftFunc, sShiftShadow, sShiftExcess: sShiftFunc - sShiftShadow, sShiftCommonExcess: sShiftCommonFunc - sShiftCommonShadow };
  }

  function metrics() {
    let totalPop = 0, totalBiomass = 0, mSum = 0, gSum = 0, toxSum = 0, detSum = 0, rxSum = 0, migCount = 0;
    const perBasinPop: number[] = [];
    const guildCounts = new Map<number, number>();
    for (const bs of basins) {
      perBasinPop.push(bs.bodyCount);
      totalPop += bs.bodyCount;
      for (let i = 0; i < bs.bodyCount; i++) {
        totalBiomass += bs.bMass[i]; mSum += bs.bMass[i]; gSum += bs.bGen[i];
        toxSum += bs.gToxLoad[i]; detSum += bs.gDetLoad[i]; rxSum += bs.gRxRate[i];
        if (bs.bMigrated[i]) migCount++;
        const g = gaiaGuildOf(bs.bMass[i], bs.gRxPath[i], bs.gRxRate[i], bs.gToxKey[i]);
        guildCounts.set(g, (guildCounts.get(g) ?? 0) + 1);
      }
    }
    let guildH = 0;
    for (const c of guildCounts.values()) { const p = c / max(1, totalPop); guildH -= p * log2(p); }
    const { q, qNull } = computeNewmanModularity(realEdgeCounts, seed);
    const rq = computeRedQueenTimeShift();
    // Lineage turnover per 60 days (mean 1 - Jaccard across consecutive 60-day founder sets)
    let turnSum = 0, turnN = 0;
    for (let k = 1; k < epochFounders.length; k++) {
      const a = epochFounders[k - 1].founders, b = epochFounders[k].founders;
      let inter = 0;
      for (const x of a) if (b.has(x)) inter++;
      const uni = a.size + b.size - inter;
      turnSum += uni > 0 ? 1 - inter / uni : 0;
      turnN++;
    }
    const lastRich = epochRichness.length > 0 ? epochRichness[epochRichness.length - 1] : { rarefiedReal: 0, rarefiedShadow: 0 };
    return {
      t, day: t / DAY, totalPop, totalBiomass, perBasinPop,
      meanMass: totalPop > 0 ? mSum / totalPop : 0,
      meanGen: totalPop > 0 ? gSum / totalPop : 0,
      maxGeneration,
      meanToxinLoad: totalPop > 0 ? toxSum / totalPop : 0,
      meanDetoxLoad: totalPop > 0 ? detSum / totalPop : 0,
      meanRxRate: totalPop > 0 ? rxSum / totalPop : 0,
      guildEntropy: guildH,
      totalMigrations, migrantShare: totalPop > 0 ? migCount / totalPop : 0,
      totalReactions, totalEngulfs, totalNips, totalRejects,
      novelRealAfterFork, novelShadowAfterFork,
      rarefiedReal: lastRich.rarefiedReal, rarefiedShadow: lastRich.rarefiedShadow,
      modularityQ: q, modularityQNull: qNull, modularityExcess: q - qNull,
      ...rq,
      lineageTurnover60d: turnN > 0 ? turnSum / turnN : 0,
      totalIncidentPhotons: totalIncidentPhotons.toString(),
      expectedTotalPhotons: expectedTotalPhotons.toString(),
      births, deaths, totalMatter: TOTAL_MATTER,
    };
  }

  function bodyViews(): GaiaBodyView[] {
    const out: GaiaBodyView[] = [];
    for (const bs of basins) {
      for (let i = 0; i < bs.bodyCount; i++) {
        out.push({
          id: bs.bId[i], basin: bs.idx, x: bs.bX[i], y: bs.bY[i], z: bs.bZ[i],
          vx: bs.bVx[i], vy: bs.bVy[i], vz: bs.bVz[i], yaw: bs.bYaw[i], pitch: bs.bPitch[i],
          mass: bs.bMass[i], energy: bs.bE[i], tp: bs.bTp[i], generation: bs.bGen[i],
          founderId: bs.bFounder[i], cohortTag: bs.bCohort[i],
          toxinLoad: bs.gToxLoad[i], detoxLoad: bs.gDetLoad[i], toxinKey: bs.gToxKey[i], detoxKey: bs.gDetKey[i],
          rxPath: bs.gRxPath[i], rxRate: bs.gRxRate[i],
          photo: bs.gAx[i * 5] + bs.gLat[i * 5], jaw: bs.gAx[i * 5 + 1] + bs.gLat[i * 5 + 1],
        });
      }
    }
    return out;
  }

  function cohortBiomass(tag: number): number {
    let s = 0;
    for (const bs of basins) for (let i = 0; i < bs.bodyCount; i++) if (bs.bCohort[i] === tag) s += bs.bMass[i];
    return s;
  }

  return {
    step, check, matter: globalMatter, metrics, bodyViews, basins,
    exportForkState, physicalStateHash, exportArenaSnapshot, sampleCohort, cohortBiomass,
    get t() { return t; },
    get totalPop() { let s = 0; for (const bs of basins) s += bs.bodyCount; return s; },
    get totalIncidentPhotons() { return totalIncidentPhotons; },
    get expectedTotalPhotons() { return expectedTotalPhotons; },
    get totalMatter() { return TOTAL_MATTER; },
    get mode() { return mode; },
    get numBasins() { return numBasins; },
  };
}

/** Paired RNG slot-swapped 4,800-tick tournament between cohort A (tag +1) and cohort B (tag -1). */
export function runGaiaTournament(
  seed: number,
  arena: GaiaArenaSnapshot,
  cohortA: GaiaCohortSample[],
  cohortB: GaiaCohortSample[],
  ticks = 5 * DAY,
): { shareA: number; massA: number; massB: number; shareSwap1: number; shareSwap2: number } {
  if (cohortA.length === 0 && cohortB.length === 0) return { shareA: 0.5, massA: 0, massB: 0, shareSwap1: 0.5, shareSwap2: 0.5 };
  if (cohortA.length === 0) return { shareA: 0.0, massA: 0, massB: 1, shareSwap1: 0.0, shareSwap2: 0.0 };
  if (cohortB.length === 0) return { shareA: 1.0, massA: 1, massB: 0, shareSwap1: 1.0, shareSwap2: 1.0 };
  const nEach = min(32, cohortA.length, cohortB.length);
  function runHalf(swapped: boolean) {
    const founders: Array<{ slotIdx: number; cohortTag: number; mass: number; genome: GaiaGenome }> = [];
    for (let k = 0; k < nEach; k++) {
      const slotA = swapped ? k * 2 + 1 : k * 2;
      const slotB = swapped ? k * 2 : k * 2 + 1;
      founders.push({ slotIdx: slotA, cohortTag: +1, mass: cohortA[k].mass, genome: cloneGaiaGenome(cohortA[k].genome) });
      founders.push({ slotIdx: slotB, cohortTag: -1, mass: cohortB[k].mass, genome: cloneGaiaGenome(cohortB[k].genome) });
    }
    const w = gaia(seed, { mode: "constant_single_basin", totalTicks: ticks, noMutation: true, arenaSnapshot: arena, customFounders: founders });
    for (let s = 0; s < ticks; s++) w.step();
    w.check();
    const mA = w.cohortBiomass(+1), mB = w.cohortBiomass(-1);
    const sh = mA + mB > 0 ? mA / (mA + mB) : 0.5;
    return { sh, mA, mB };
  }
  const h1 = runHalf(false);
  const h2 = runHalf(true);
  return {
    shareA: 0.5 * (h1.sh + h2.sh),
    massA: h1.mA + h2.mA,
    massB: h1.mB + h2.mB,
    shareSwap1: h1.sh,
    shareSwap2: h2.sh,
  };
}
