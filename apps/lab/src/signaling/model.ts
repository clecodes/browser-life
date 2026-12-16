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
  computeShaftNormalization,
  evalShaftMultiplier,
  evalPlumePolicy,
  getLightShafts,
  makeFounderPolicy,
  type SensorReading,
} from "../plume/model.ts";

export type SignalingMode = "evolve" | "signal_off" | "deception_blocked" | "predator_blind";
export type MoteSource = "waste" | "carcass" | "feed";
export type FoodOrigin = "photo" | "leaf" | "prey" | "detritus";

export const MIN_MASS = 1;
export const MAX_MASS = 32;
export const FLOOR_Y = 58;
export const BASAL_REFUGE = 12;
export const TISSUE_BUILD_COST = 12;
export const CATABOLISM_RETURN = 8;
export const DIV_ENERGY_COST = 6;
export const HANDLING_COOLDOWN = 4;
export const DIGESTION_PERIOD = 2;
export const Q_LIGHT = 115;
export const C_VENOM_UPKEEP = 0.004;
export const C_SIG_UPKEEP = 0.003;
export const R_SIG = 384;
export const R_SIG_SQ = R_SIG * R_SIG;
export const K_SIG = 0.35;
export const POLICY_SIG_LEN = 18;

export function popcount8(x: number): number {
  let v = x & 255, c = 0;
  while (v) { v &= v - 1; c++; }
  return c;
}

export function hueDist(a: number, b: number): number {
  const d = Math.abs((a & 7) - (b & 7));
  return d <= 4 ? d : 8 - d;
}

export function hueTune(eHue: number, rHue: number): number {
  const d = hueDist(eHue, rHue);
  return d === 0 ? 1.0 : d === 1 ? 0.5 : 0.0;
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

export function evalSignalingPolicy(
  w: ReadonlyArray<number>,
  sens: SensorReading,
  sigLR: number,
  sigSum: number,
  eNorm: number,
  gNorm: number,
): { yawCmd: number; pitchCmd: number; throttle: number } {
  const base = evalPlumePolicy(w as number[], sens, eNorm, gNorm);
  const yawRaw = Math.atanh(clip(base.yawCmd, -0.9999, 0.9999)) + (w[14] / 8) * sigLR;
  const yawCmd = Math.tanh(yawRaw);
  const throtDelta = (w[15] / 12) * sigSum;
  const throttle = clip(base.throttle + throtDelta * 0.35, 0.12, 1.0);
  return { yawCmd, pitchCmd: base.pitchCmd, throttle };
}

/** Pure zero-oracle pre-contact mouth bite gate: true = attempt bite, false = abstain. */
export function evalBiteGate(w: ReadonlyArray<number>, sigMouth: number): boolean {
  return w[16] * sigMouth + 0.22 * w[17] >= 0;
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

export interface SignalingGenome extends MorphGenome {
  toxinKey: number;
  detoxKey: number;
  toxinLoad: number;
  detoxLoad: number;
  sigAmp: number; // 0..5
  sigHue: number; // 0..7
  rHue: number;   // 0..7
  whiskerLen: number;
  eyeSize: number;
  w: number[]; // length 18
}

export interface SignalingBody extends Point {
  id: number;
  parentId: number;
  founderId: number;
  generation: number;
  born: number;
  mass: number;
  energy: number;
  gut: GutItem[];
  genome: SignalingGenome;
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
  paidSig: number;
  activeSig: number;
  lastSigMouth: number;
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
  contactsAsPrey: number;
  bitesAsPrey: number;
  lureCaptures: number;
}

export interface EnergyLedger {
  photonIn: number;
  metabolicBurn: number;
  upkeepDissipated: number;
  sigDissipated: number;
  venomDissipated: number;
  divEnergyLost: number;
  deathEnergyLost: number;
  overflowDissipated: number;
}

export interface SignalingOptions {
  mode?: SignalingMode;
  noMutation?: boolean;
}

export function makeSignalingFounderPolicy(): number[] {
  const base = makeFounderPolicy();
  return [...base, 0, 0, 0, 5]; // w14=sigLR(0), w15=sigSum(0), w16=sigMouth(0), w17=biteBias(+5)
}

export const FOUNDER_SIGNALING_GENOME: SignalingGenome = {
  budN: 2,
  angle: 4,
  aspect: 4,
  axialBias: 3,
  ax: { photo: 2, jaw: 2, gut: 1, fin: 2, vac: 1 },
  lat: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
  duty: 5,
  divMass: 8,
  toxinKey: 0,
  detoxKey: 0,
  toxinLoad: 2,
  detoxLoad: 2,
  sigAmp: 1,
  sigHue: 0,
  rHue: 0,
  whiskerLen: 2,
  eyeSize: 1,
  w: makeSignalingFounderPolicy(),
};

const round = Math.round;
const { cos, sin: msin, hypot, abs, max, min, PI, floor, exp, log2 } = Math;
const margin = round(W * 0.065);
const originTick = 174;

type TKey = keyof TissueMix;
const T_PAIRS: ReadonlyArray<readonly [TKey, TKey]> = [
  ["photo", "jaw"], ["photo", "gut"], ["photo", "fin"], ["photo", "vac"],
  ["jaw", "gut"], ["jaw", "fin"], ["jaw", "vac"],
  ["gut", "fin"], ["gut", "vac"], ["fin", "vac"],
];

export function cloneSignalingGenome(g: SignalingGenome): SignalingGenome {
  return { ...g, ax: { ...g.ax }, lat: { ...g.lat }, w: [...g.w] };
}

export function gutCapOf(mass: number, g: SignalingGenome): number {
  if (mass < MIN_MASS) return 0;
  return 2 + floor((mass * (g.ax.gut + g.lat.gut)) / 8);
}

export function jawForceOf(b: { mass: number; genome: SignalingGenome; geom: BodyGeometry }): number {
  const jTot = b.genome.ax.jaw + b.genome.lat.jaw;
  return jTot * jTot * b.geom.jawCrushFactor * (0.6 + 0.4 * Math.cbrt(b.mass));
}

export function validateSignalingGenome(g: SignalingGenome): boolean {
  const okMix = (m: TissueMix) =>
    Number.isInteger(m.photo) && Number.isInteger(m.jaw) && Number.isInteger(m.gut) &&
    Number.isInteger(m.fin) && Number.isInteger(m.vac) &&
    m.photo >= 0 && m.jaw >= 0 && m.gut >= 0 && m.fin >= 0 && m.vac >= 0 && mixSum(m) === 8;
  if (!okMix(g.ax) || !okMix(g.lat) || g.w.length !== POLICY_SIG_LEN) return false;
  for (let i = 0; i < POLICY_SIG_LEN; i++) if (!Number.isInteger(g.w[i]) || g.w[i] < -15 || g.w[i] > 15) return false;
  return (
    Number.isInteger(g.budN) && g.budN >= 0 && g.budN <= 4 &&
    Number.isInteger(g.angle) && g.angle >= 1 && g.angle <= 7 &&
    Number.isInteger(g.aspect) && g.aspect >= 1 && g.aspect <= 8 &&
    Number.isInteger(g.axialBias) && g.axialBias >= 0 && g.axialBias <= 7 &&
    Number.isInteger(g.duty) && g.duty >= 1 && g.duty <= 8 &&
    Number.isInteger(g.divMass) && g.divMass >= 4 && g.divMass <= 16 && g.divMass % 2 === 0 &&
    Number.isInteger(g.toxinKey) && g.toxinKey >= 0 && g.toxinKey <= 255 &&
    Number.isInteger(g.detoxKey) && g.detoxKey >= 0 && g.detoxKey <= 255 &&
    Number.isInteger(g.toxinLoad) && g.toxinLoad >= 0 && g.toxinLoad <= 7 &&
    Number.isInteger(g.detoxLoad) && g.detoxLoad >= 0 && g.detoxLoad <= 7 &&
    Number.isInteger(g.sigAmp) && g.sigAmp >= 0 && g.sigAmp <= 5 &&
    Number.isInteger(g.sigHue) && g.sigHue >= 0 && g.sigHue <= 7 &&
    Number.isInteger(g.rHue) && g.rHue >= 0 && g.rHue <= 7 &&
    Number.isInteger(g.whiskerLen) && g.whiskerLen >= 0 && g.whiskerLen <= 5 &&
    Number.isInteger(g.eyeSize) && g.eyeSize >= 0 && g.eyeSize <= 5
  );
}

/** Spearman rank correlation between two equal-length arrays (handles ties via average ranks). */
export function spearmanRho(xs: ReadonlyArray<number>, ys: ReadonlyArray<number>): number {
  const n = xs.length;
  if (n < 3) return 0;
  const rank = (arr: ReadonlyArray<number>) => {
    const idx = arr.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
    const r = new Float64Array(n);
    let i = 0;
    while (i < n) {
      let j = i;
      while (j + 1 < n && idx[j + 1].v === idx[i].v) j++;
      const avg = 0.5 * (i + j) + 1;
      for (let k = i; k <= j; k++) r[idx[k].i] = avg;
      i = j + 1;
    }
    return r;
  };
  const rx = rank(xs), ry = rank(ys);
  let mx = 0, my = 0;
  for (let i = 0; i < n; i++) { mx += rx[i]; my += ry[i]; }
  mx /= n; my /= n;
  let num = 0, dx2 = 0, dy2 = 0;
  for (let i = 0; i < n; i++) {
    const a = rx[i] - mx, b = ry[i] - my;
    num += a * b; dx2 += a * a; dy2 += b * b;
  }
  return dx2 > 1e-12 && dy2 > 1e-12 ? num / Math.sqrt(dx2 * dy2) : 0;
}

/** Frozen-policy matched-state cue-swap assay on functional predators (jawForce >= 7). */
export function assaySignalCueSwap(bodies: ReadonlyArray<SignalingBody>, receiverAblated = false) {
  let predCount = 0;
  let biteAtZero = 0, biteAtHigh = 0;
  let w16Sum = 0, w17Sum = 0;
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (jawForceOf(b) < 7) continue;
    predCount++;
    w16Sum += b.genome.w[16];
    w17Sum += b.genome.w[17];
    const sig0 = 0;
    const sigHi = receiverAblated ? 0 : 0.60;
    if (evalBiteGate(b.genome.w, sig0)) biteAtZero++;
    if (evalBiteGate(b.genome.w, sigHi)) biteAtHigh++;
  }
  const pZero = predCount > 0 ? biteAtZero / predCount : 1;
  const pHigh = predCount > 0 ? biteAtHigh / predCount : 1;
  return {
    predCount,
    pBiteZeroSig: pZero,
    pBiteHighSig: pHigh,
    deltaBiteRate: pHigh - pZero, // negative = receiver-mediated bite suppression!
    meanW16: predCount > 0 ? w16Sum / predCount : 0,
    meanW17: predCount > 0 ? w17Sum / predCount : 0,
  };
}

/** Offline census summary for aposematism, Batesian mimicry, Müllerian convergence, and lures. */
export function summarizeSignalingPop(bodies: ReadonlyArray<SignalingBody>) {
  const n = bodies.length;
  if (n === 0) {
    return {
      spearmanSigToxin: 0, meanSigAmp: 0, meanToxinLoad: 0, meanDetoxLoad: 0,
      defendedHueEntropy: 0, modalDefendedHue: 0, defendedCount: 0,
      batesianMimicCount: 0, batesianMimicFrac: 0,
      mimicBitePerContact: 0, undefSilentBitePerContact: 0,
      lurePredCount: 0, lurePredFrac: 0,
    };
  }
  const amps: number[] = [];
  const tox: number[] = [];
  let sumAmp = 0, sumT = 0, sumD = 0;
  const defHueCounts = new Int32Array(8);
  let defN = 0;
  for (const b of bodies) {
    amps.push(b.genome.sigAmp);
    tox.push(b.genome.toxinLoad);
    sumAmp += b.genome.sigAmp;
    sumT += b.genome.toxinLoad;
    sumD += b.genome.detoxLoad;
    if (b.genome.toxinLoad >= 4 && b.genome.sigAmp >= 2) {
      defHueCounts[b.genome.sigHue]++;
      defN++;
    }
  }
  let modalHue = 0, bestC = -1;
  let hueH = 0;
  if (defN > 0) {
    for (let h = 0; h < 8; h++) {
      if (defHueCounts[h] > bestC) { bestC = defHueCounts[h]; modalHue = h; }
      if (defHueCounts[h] > 0) {
        const p = defHueCounts[h] / defN;
        hueH -= p * log2(p);
      }
    }
  }
  let mimicCount = 0, mimicContacts = 0, mimicBites = 0;
  let silentUndefContacts = 0, silentUndefBites = 0;
  let predN = 0, lureN = 0;
  for (const b of bodies) {
    const isPred = jawForceOf(b) >= 7;
    if (isPred) {
      predN++;
      if (b.genome.sigAmp >= 2 && hueDist(b.genome.sigHue, 0) <= 1) lureN++;
    }
    if (b.genome.toxinLoad <= 1) {
      if (defN > 0 && b.genome.sigAmp >= 3 && hueDist(b.genome.sigHue, modalHue) <= 1) {
        mimicCount++;
        mimicContacts += b.contactsAsPrey;
        mimicBites += b.bitesAsPrey;
      } else if (b.genome.sigAmp === 0) {
        silentUndefContacts += b.contactsAsPrey;
        silentUndefBites += b.bitesAsPrey;
      }
    }
  }
  return {
    spearmanSigToxin: spearmanRho(amps, tox),
    meanSigAmp: sumAmp / n,
    meanToxinLoad: sumT / n,
    meanDetoxLoad: sumD / n,
    defendedHueEntropy: hueH,
    modalDefendedHue: modalHue,
    defendedCount: defN,
    batesianMimicCount: mimicCount,
    batesianMimicFrac: mimicCount / n,
    mimicBitePerContact: mimicContacts > 0 ? mimicBites / mimicContacts : 0,
    undefSilentBitePerContact: silentUndefContacts > 0 ? silentUndefBites / silentUndefContacts : 0,
    lurePredCount: lureN,
    lurePredFrac: predN > 0 ? lureN / predN : 0,
  };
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

export function signaling(seed: number, options: SignalingOptions = {}) {
  const mode: SignalingMode = options.mode ?? "evolve";
  const noMutation = options.noMutation ?? false;
  const signalOff = mode === "signal_off";
  const deceptionBlocked = mode === "deception_blocked";
  const predatorBlind = mode === "predator_blind";

  const field = water();
  const sites: Site[] = [];
  const bodies: SignalingBody[] = [];
  const snow: Mote[] = [];

  let nutrient = new Int32Array(N);
  let nutrientNext = new Int32Array(N);
  const bedCols = X * Z;
  const bedSediment = new Int32Array(bedCols);

  let t = 0;
  let serial = 0;
  let births = 0;
  let deaths = 0;
  let predationDeaths = 0;
  let engulfments = 0;
  let nips = 0;
  let venomRejects = 0;
  let biteGateAbstentions = 0;
  let biteGateAttempts = 0;
  let toxinDenied = 0;
  let detoxDenied = 0;
  let sigDenied = 0;
  let totalMeals = 0;
  let maxGeneration = 0;

  const ledger: EnergyLedger = {
    photonIn: 0,
    metabolicBurn: 0,
    upkeepDissipated: 0,
    sigDissipated: 0,
    venomDissipated: 0,
    divEnergyLost: 0,
    deathEnergyLost: 0,
    overflowDissipated: 0,
  };

  const cellHead = new Int32Array(N);
  let moteNext = new Int32Array(4096);
  const bodyHead = new Int32Array(N);
  let bodyNext = new Int32Array(1024);

  // Chemical emitter hash (R_CHEM = 512u)
  const emHead = new Int32Array(N);
  let emNext = new Int32Array(4096);
  let emX = new Float32Array(4096), emY = new Float32Array(4096), emZ = new Float32Array(4096), emQ = new Float32Array(4096);
  let emCount = 0;

  // Signal emitter hash (R_SIG = 384u, zero-oracle local kernel!)
  const sigHead = new Int32Array(N);
  let sigNext = new Int32Array(4096);
  let sigX = new Float32Array(4096), sigY = new Float32Array(4096), sigZ = new Float32Array(4096);
  let sigQ = new Float32Array(4096);
  let sigHueArr = new Uint8Array(4096);
  let sigOwner = new Int32Array(4096);
  let sigCount = 0;

  function ensureEmCap(n: number) {
    if (n <= emNext.length) return;
    const cap = n * 2;
    const grow = (arr: Float32Array) => { const a = new Float32Array(cap); a.set(arr); return a; };
    emX = grow(emX); emY = grow(emY); emZ = grow(emZ); emQ = grow(emQ);
    const ni = new Int32Array(cap); ni.set(emNext); emNext = ni;
  }

  function ensureSigCap(n: number) {
    if (n <= sigNext.length) return;
    const cap = n * 2;
    const growF = (arr: Float32Array) => { const a = new Float32Array(cap); a.set(arr); return a; };
    sigX = growF(sigX); sigY = growF(sigY); sigZ = growF(sigZ); sigQ = growF(sigQ);
    const nh = new Uint8Array(cap); nh.set(sigHueArr); sigHueArr = nh;
    const no = new Int32Array(cap); no.set(sigOwner); sigOwner = no;
    const ni = new Int32Array(cap); ni.set(sigNext); sigNext = ni;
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

  function addSignalEmitter(x: number, y: number, z: number, q: number, hue: number, ownerId: number) {
    if (q <= 0) return;
    ensureSigCap(sigCount + 1);
    const cx = clip(floor(x / 512), 0, X - 1), cy = clip(floor(y / 512), 0, Y - 1), cz = clip(floor(z / 512), 0, Z - 1);
    const ci = cx + X * (cz + Z * cy);
    const ex = clip(x + field.u[ci] * 3, 0, W - 1), ey = clip(y + field.v[ci] * 1.5, 0, H - 1), ez = clip(z + field.w[ci] * 3, 0, L - 1);
    const eci = clip(floor(ex / 512), 0, X - 1) + X * (clip(floor(ez / 512), 0, Z - 1) + Z * clip(floor(ey / 512), 0, Y - 1));
    const idx = sigCount++;
    sigX[idx] = ex; sigY[idx] = ey; sigZ[idx] = ez; sigQ[idx] = q;
    sigHueArr[idx] = hue & 7; sigOwner[idx] = ownerId;
    sigNext[idx] = sigHead[eci]; sigHead[eci] = idx;
  }

  function rebuildEmitterFields() {
    emHead.fill(-1); emCount = 0;
    sigHead.fill(-1); sigCount = 0;
    for (let i = 0; i < snow.length; i++) {
      const p = snow[i];
      addEmitter(p.x, p.y, p.z, p.source === "carcass" || p.source === "feed" ? 1.0 : p.energy > 0 ? 0.45 : 0.22);
      if (p.source === "carcass" || p.source === "feed") {
        // Food scent emits on fixed hue 0 (physical lure target)
        addSignalEmitter(p.x, p.y, p.z, 0.30, 0, -1);
      }
    }
    for (let i = 0; i < sites.length; i++) addEmitter(sites[i].x, sites[i].y, sites[i].z, 0.75 * (sites[i].mass / sites[i].capacity));
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      addEmitter(b.x, b.y, b.z, 0.14 * (b.mass / 10));
      if (b.activeSig > 0) {
        addSignalEmitter(b.x, b.y, b.z, 0.12 * b.activeSig, b.genome.sigHue, b.id);
      }
    }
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

  function sampleSignal(px: number, py: number, pz: number, rHue: number, selfId: number): number {
    const cx = clip(floor(px / 512), 0, X - 1), cy = clip(floor(py / 512), 0, Y - 1), cz = clip(floor(pz / 512), 0, Z - 1);
    const x0 = max(0, cx - 1), x1 = min(X - 1, cx + 1), y0 = max(0, cy - 1), y1 = min(Y - 1, cy + 1), z0 = max(0, cz - 1), z1 = min(Z - 1, cz + 1);
    let sum = 0;
    for (let iy = y0; iy <= y1; iy++) {
      for (let iz = z0; iz <= z1; iz++) {
        for (let ix = x0; ix <= x1; ix++) {
          let idx = sigHead[ix + X * (iz + Z * iy)];
          while (idx !== -1) {
            if (sigOwner[idx] !== selfId) {
              const dx = px - sigX[idx], dy = py - sigY[idx], dz = pz - sigZ[idx];
              const d2 = dx * dx + dy * dy + dz * dz;
              if (d2 < R_SIG_SQ) {
                const tune = hueTune(sigHueArr[idx], rHue);
                if (tune > 0) {
                  const u = 1 - d2 / R_SIG_SQ;
                  sum += sigQ[idx] * u * u * tune;
                }
              }
            }
            idx = sigNext[idx];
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
  function gutTotal(g: SignalingGenome): number { return g.ax.gut + g.lat.gut; }
  function jawTotal(g: SignalingGenome): number { return g.ax.jaw + g.lat.jaw; }
  function maxEnergyOf(mass: number): number { return 64 + mass * 12; }

  function expelExcessGut(b: SignalingBody) {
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

  for (let k = 0; k < 64; k++) {
    const id = ++serial, r = key(seed, 29, id * 43);
    const rk = key(seed, 3301, id * 71);
    const rs = key(seed, 3302, id * 97);
    const gCopy = cloneSignalingGenome(FOUNDER_SIGNALING_GENOME);
    gCopy.toxinKey = rk & 255;
    gCopy.detoxKey = (rk >>> 8) & 255;
    gCopy.sigAmp = rs % 3; // uniform 0..2
    gCopy.sigHue = (rs >>> 3) & 7;
    gCopy.rHue = (rs >>> 6) & 7;
    gCopy.divMass = 4 + ((r >>> 16) % 7) * 2;
    const initMass = min(gCopy.divMass - 1, 2 + ((r >>> 20) % 5));
    bodies.push({
      id,
      x: clip(round(margin + ((r & 4095) * (W - 2 * margin)) / 4096), margin, W - margin),
      y: clip(round(FLOOR_Y + 60 + (((r >>> 12) & 1023) * (H - 360)) / 1024), FLOOR_Y, H - 160),
      z: clip(round(180 + (((r >>> 22) & 1023) * (L - 360)) / 1024), 140, L - 140),
      parentId: 0, founderId: id, generation: 0, born: 0,
      mass: initMass, energy: 75, gut: [], genome: gCopy, geom: buildBodyGeometry(gCopy, initMass),
      vx: 0, vy: 0, vz: 0, yaw: ((r & 1023) / 1024) * 2 * PI - PI, pitch: 0, vyaw: 0, vpitch: 0,
      cycleTick: (r >>> 10) & 7, stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
      activeToxin: 0, activeDetox: 0, paidSig: 0, activeSig: 0, lastSigMouth: 0,
      lastPhotons: 0, tp: 1.5, cooldown: 0, digestTick: (r >>> 14) % DIGESTION_PERIOD,
      lastMeal: -1, lastFood: null, lastReject: -1, lastDivide: -1, meals: 0, offspring: 0,
      contactsAsPrey: 0, bitesAsPrey: 0, lureCaptures: 0,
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

  function mutateOne(g: SignalingGenome, r1: number, r2: number, r3: number, r4: number, rChem: number, rSig: number): SignalingGenome {
    const out = cloneSignalingGenome(g);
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
    if (((r3 >>> 12) & 7) === 0) { const c = out.divMass + (((r3 >>> 15) & 1) === 0 ? 2 : -2); if (c >= 4 && c <= 16) out.divMass = c; }
    if ((r4 & 3) === 0) { const c = out.whiskerLen + (((r4 >>> 2) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 5) out.whiskerLen = c; }
    if (((r4 >>> 3) & 3) === 0) { const c = out.eyeSize + (((r4 >>> 5) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 5) out.eyeSize = c; }
    const i1 = (r4 >>> 13) % POLICY_SIG_LEN;
    const d1 = ((r4 >>> 19) & 1) === 0 ? 1 : -1;
    out.w[i1] = clip(out.w[i1] + d1 * 2, -15, 15);
    // Secondary bite-gate weight mutation opportunity so bite-gate evolution isn't starved by 18-weight dilution
    if (((rSig >>> 18) & 3) === 0) {
      const idx = 14 + ((rSig >>> 20) & 3);
      const ds = ((rSig >>> 22) & 1) === 0 ? 1 : -1;
      out.w[idx] = clip(out.w[idx] + ds * 2, -15, 15);
    }

    if ((rChem & 7) === 0) out.toxinKey ^= 1 << ((rChem >>> 3) & 7);
    if (((rChem >>> 6) & 7) === 0) out.detoxKey ^= 1 << ((rChem >>> 9) & 7);
    if (((rChem >>> 12) & 7) === 0) out.toxinLoad = clip(out.toxinLoad + (((rChem >>> 15) & 1) === 0 ? 1 : -1), 0, 7);
    if (((rChem >>> 16) & 7) === 0) out.detoxLoad = clip(out.detoxLoad + (((rChem >>> 19) & 1) === 0 ? 1 : -1), 0, 7);

    if ((rSig & 7) === 0) out.sigAmp = clip(out.sigAmp + (((rSig >>> 3) & 1) === 0 ? 1 : -1), 0, 5);
    if (((rSig >>> 4) & 7) === 0) out.sigHue = (out.sigHue + (((rSig >>> 7) & 1) === 0 ? 1 : 7)) & 7;
    if (((rSig >>> 8) & 7) === 0) out.rHue = (out.rHue + (((rSig >>> 11) & 1) === 0 ? 1 : 7)) & 7;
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

  /** Step 0: Sequential pre-field, pre-contact upkeep payment (toxin -> detox -> signal). Matched across ALL 4 arms! */
  function resolveChemicalAndSignalUpkeep() {
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      // Priority 1: Toxin defense (exact nano-unit affordability avoids IEEE-754 0.043 sequential subtraction drift)
      const costT = C_VENOM_UPKEEP * b.genome.toxinLoad;
      if (costT <= 0) b.activeToxin = 0;
      else if (round(b.energy * 1e9) >= round(costT * 1e9)) { b.energy = max(0, b.energy - costT); ledger.upkeepDissipated += costT; b.activeToxin = b.genome.toxinLoad; }
      else { b.activeToxin = 0; toxinDenied++; }

      // Priority 2: Detox capacity
      const costD = C_VENOM_UPKEEP * b.genome.detoxLoad;
      if (costD <= 0) b.activeDetox = 0;
      else if (round(b.energy * 1e9) >= round(costD * 1e9)) { b.energy = max(0, b.energy - costD); ledger.upkeepDissipated += costD; b.activeDetox = b.genome.detoxLoad; }
      else { b.activeDetox = 0; detoxDenied++; }

      // Priority 3: Signal handicap upkeep (matched across ALL 4 modes!)
      const costS = C_SIG_UPKEEP * b.genome.sigAmp;
      if (costS <= 0) b.paidSig = 0;
      else if (round(b.energy * 1e9) >= round(costS * 1e9)) { b.energy = max(0, b.energy - costS); ledger.sigDissipated += costS; b.paidSig = b.genome.sigAmp; }
      else { b.paidSig = 0; sigDenied++; }

      // Mode emission mapping (strictly after identical payment!)
      if (signalOff) b.activeSig = 0;
      else if (deceptionBlocked) b.activeSig = min(b.paidSig, b.activeToxin);
      else b.activeSig = b.paidSig;
    }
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
  }

  function stepPhotonsAndAutotrophy(sunBase: number, shafts: Array<{ x: number; z: number; sigma: number }>, meanRaw: number) {
    const cellBodies: SignalingBody[][] = Array.from({ length: N }, () => []);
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
            ledger.photonIn += gain;
            const capE = maxEnergyOf(b.mass);
            const nextE = b.energy + gain;
            if (nextE > capE) { ledger.overflowDissipated += nextE - capE; b.energy = capE; }
            else b.energy = nextE;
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

    for (let ci = 0; ci < N; ci++) {
      let avail = nutrient[ci]; if (avail <= 0) continue;
      const reqs: Array<{ kind: "body"; b: SignalingBody } | { kind: "site"; s: Site }> = [];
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
      nutrient[ci] = avail;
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

  function tryMouthContactFeed(b: SignalingBody, mx: number, my: number, mz: number, sigMouth: number): boolean {
    const cap = gutCapOf(b.mass, b.genome);
    if (b.cooldown > 0 || b.gut.length >= cap) return false;
    const reach = bodyRadius(b.mass) + 46 + b.geom.reach * 0.9;
    const reach2 = reach * reach;
    const jTot = jawTotal(b.genome);
    const jawForce = jawForceOf(b);
    const mouthCell = clip(mx >> 9, 0, X - 1) + X * (clip(mz >> 9, 0, Z - 1) + Z * clip(my >> 9, 0, Y - 1));

    if (jawForce >= 7) {
      const gPred = predatorGape(b.mass, b.genome);
      let bi = bodyHead[mouthCell];
      while (bi !== -1) {
        const prey = bodies[bi];
        if (prey.id !== b.id && prey.mass >= MIN_MASS && dist2({ x: mx, y: my, z: mz }, prey) <= reach2) {
          prey.contactsAsPrey++;
          biteGateAttempts++;
          // Pure zero-oracle pre-contact mouth bite gate (never reads prey.toxinLoad or toxinKey!)
          if (!evalBiteGate(b.genome.w, sigMouth)) {
            biteGateAbstentions++;
            b.cooldown = 2;
            return false;
          }

          const wPrey = 2 * bodyRadius(prey.mass);
          const pTough = prey.geom.toughness * (1 + prey.mass * 0.04);
          const pBase = clip((jawForce - pTough * 0.32) / (jawForce + pTough * 0.50), 0.16, 0.92);
          const room = cap - b.gut.length;
          const canEngulf = wPrey <= gPred && room >= prey.mass;
          const roll = (key(seed, t, b.id * 97 + prey.id) & 1023) / 1024;
          const swallow = canEngulf ? 1.0 : clip(gPred / max(1, wPrey), 0.12, 1.0);
          b.cooldown = HANDLING_COOLDOWN + (canEngulf ? prey.mass >> 1 : 1);

          if (roll < pBase * swallow) {
            prey.bitesAsPrey++;
            const dose = chemicalDose(prey.genome.toxinKey, b.genome.detoxKey, prey.activeToxin, b.activeDetox);
            if (dose > 0) {
              const rejRoll = key(seed, t, b.id * 193 + prey.id * 7) & 63;
              if (rejRoll < dose) {
                const loss = min(max(0, b.energy), dose >> 2);
                b.energy -= loss;
                ledger.venomDissipated += loss;
                b.cooldown += 4;
                b.lastReject = t;
                venomRejects++;
                return false;
              }
            }

            const itemE = floor((17 * (64 - dose)) / 64);
            const itemRef = min(10, 3 + (dose >> 3));
            if (b.activeSig >= 2 && hueDist(b.genome.sigHue, 0) <= 1) b.lureCaptures++;

            if (canEngulf) {
              const preyMassOrig = prey.mass;
              for (let u = 0; u < preyMassOrig; u++) b.gut.push({ energy: itemE, refractory: itemRef, origin: "prey", tp: prey.tp });
              while (prey.gut.length > 0) {
                const gi = prey.gut.pop()!;
                if (b.gut.length < cap) b.gut.push(gi);
                else snow.push({ id: ++serial, source: "waste", born: t, settled: -1, x: prey.x, y: prey.y, z: prey.z, energy: max(1, round(gi.energy * 0.5)), refractory: gi.refractory, tp: gi.tp });
              }
              ledger.deathEnergyLost += max(0, prey.energy);
              prey.mass = 0; prey.energy = 0; prey.gut.length = 0;
              predationDeaths++; engulfments++;
              b.lastMeal = t; b.lastFood = { id: prey.id, x: prey.x, y: prey.y, z: prey.z, origin: "prey" };
              b.meals++; totalMeals++;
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
                ledger.deathEnergyLost += max(0, prey.energy);
                prey.mass = 0; prey.energy = 0; predationDeaths++;
              }
              b.gut.push({ energy: itemE, refractory: itemRef, origin: "prey", tp: prey.tp });
              b.lastMeal = t; b.lastFood = { id: prey.id, x: prey.x, y: prey.y, z: prey.z, origin: "prey" };
              b.meals++; totalMeals++; nips++;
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

  function digest(b: SignalingBody) {
    if (b.gut.length === 0) return;
    b.digestTick++;
    if (b.digestTick < DIGESTION_PERIOD) return;
    b.digestTick = 0;
    const item = b.gut.shift()!;
    const eff = clip(0.32 + gutTotal(b.genome) * 0.06 - item.refractory * 0.032, 0.14, 0.90);
    const gain = item.energy * eff;
    const capE = maxEnergyOf(b.mass);
    const nextE = b.energy + gain;
    if (nextE > capE) { ledger.overflowDissipated += nextE - capE; b.energy = capE; }
    else b.energy = nextE;
    const alpha = clip(gain / (gain + 26), 0.04, 0.30);
    b.tp = b.tp * (1 - alpha) + (item.tp + 1.0) * alpha;
    if (b.mass < MAX_MASS && gain >= 4 && b.energy >= TISSUE_BUILD_COST + 10) {
      b.mass++; b.energy -= TISSUE_BUILD_COST; b.geom = buildBodyGeometry(b.genome, b.mass);
    } else nutrient[cell(b)]++;
  }

  function step() {
    t++;
    if ((t & 7) === 0) refreshWater();
    const sSky = sky(t + originTick, "ocean");
    const sunBase = max(0, round(sSky.sun * 0.45));
    const { shafts, meanRaw } = computeShaftNormalization(t);

    // Step 0: Sequential pre-field, pre-contact upkeep payment BEFORE signal field rebuild!
    resolveChemicalAndSignalUpkeep();
    stepNutrients();
    stepPhotonsAndAutotrophy(sunBase, shafts, meanRaw);
    stepSnow();
    rebuildSpatialHashes();
    rebuildEmitterFields();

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
      const cN = satC(sampleChem(b.x + fx * wl, b.y + fy * wl, b.z + fz * wl)) + receptorNoise(seed, t, b.id * 17 + 1, cSigma);
      const cL = satC(sampleChem(b.x + fx * (wl * 0.5) + lx * wl, b.y + fy * (wl * 0.5), b.z + fz * (wl * 0.5) + lz * wl)) + receptorNoise(seed, t, b.id * 17 + 2, cSigma);
      const cR = satC(sampleChem(b.x + fx * (wl * 0.5) - lx * wl, b.y + fy * (wl * 0.5), b.z + fz * (wl * 0.5) - lz * wl)) + receptorNoise(seed, t, b.id * 17 + 3, cSigma);
      const cU = satC(sampleChem(b.x + fx * (wl * 0.5), clip(b.y + wl, 0, H - 1), b.z + fz * (wl * 0.5))) + receptorNoise(seed, t, b.id * 17 + 4, cSigma);
      const cD = satC(sampleChem(b.x + fx * (wl * 0.5), clip(b.y - wl, 0, H - 1), b.z + fz * (wl * 0.5))) + receptorNoise(seed, t, b.id * 17 + 5, cSigma);

      const satL = (v: number) => v / (v + K_LIGHT);
      const lN = satL(sampleIrradiance(b.x + fx * es, b.y + fy * es, b.z + fz * es, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 17 + 6, lSigma);
      const lL = satL(sampleIrradiance(b.x + lx * es, b.y, b.z + lz * es, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 17 + 7, lSigma);
      const lR = satL(sampleIrradiance(b.x - lx * es, b.y, b.z - lz * es, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 17 + 8, lSigma);
      const lU = satL(sampleIrradiance(b.x, clip(b.y + es, 0, H - 1), b.z, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 17 + 9, lSigma);
      const lD = satL(sampleIrradiance(b.x, clip(b.y - es, 0, H - 1), b.z, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 17 + 10, lSigma);

      // Zero-oracle local signal perception (blinded strictly for jawForce >= 7 in predator_blind!)
      const isPred = jawForceOf(b) >= 7;
      let sigLR = 0, sigSum = 0, sigMouth = 0;
      if (!(predatorBlind && isPred)) {
        const satS = (v: number) => v / (v + K_SIG);
        const sL = satS(sampleSignal(b.x + fx * (wl * 0.5) + lx * wl, b.y + fy * (wl * 0.5), b.z + fz * (wl * 0.5) + lz * wl, b.genome.rHue, b.id)) + receptorNoise(seed, t, b.id * 17 + 11, cSigma);
        const sR = satS(sampleSignal(b.x + fx * (wl * 0.5) - lx * wl, b.y + fy * (wl * 0.5), b.z + fz * (wl * 0.5) - lz * wl, b.genome.rHue, b.id)) + receptorNoise(seed, t, b.id * 17 + 12, cSigma);
        sigLR = sL - sR;
        sigSum = clip(0.5 * (sL + sR), 0, 1);
        const mDist = bodyRadius(b.mass) * 0.75 + geom.reach * 0.45;
        sigMouth = clip(satS(sampleSignal(b.x + fx * mDist, b.y + fy * mDist, b.z + fz * mDist, b.genome.rHue, b.id)) + receptorNoise(seed, t, b.id * 17 + 13, cSigma), 0, 1);
      }
      b.lastSigMouth = sigMouth;

      const sens: SensorReading = { chemoLR: cL - cR, chemoUD: cU - cD, chemoSum: clip(cN, 0, 1), lightLR: lL - lR, lightUD: lU - lD, lightSum: clip(lN, 0, 1) };
      const eNorm = clip(b.energy / maxEnergyOf(b.mass), 0, 1);
      const gCap = max(1, gutCapOf(b.mass, b.genome));
      const gNorm = clip(b.gut.length / gCap, 0, 1);
      const { yawCmd, pitchCmd, throttle } = evalSignalingPolicy(b.genome.w, sens, sigLR, sigSum, eNorm, gNorm);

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
        tryMouthContactFeed(b, mx, my, mz, sigMouth);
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

    const alive: SignalingBody[] = [];
    const newborns: SignalingBody[] = [];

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
      const wear = age > 1200 ? (age - 1200) / 1800 : 0;
      const baseMaint = (b.mass * (5.2 + field.heat[ci] / 95)) / 720;
      const segMaint = b.geom.segCount * 0.012;
      const burn = max(0.055, baseMaint + segMaint + st.locoBurn + wear);
      b.energy -= burn;
      ledger.metabolicBurn += burn;

      let massChanged = false;
      while (b.energy <= 0 && b.mass >= MIN_MASS) {
        b.mass--; b.energy += CATABOLISM_RETURN; nutrient[ci]++; massChanged = true;
        if (b.mass >= MIN_MASS) expelExcessGut(b);
      }

      if (b.mass < MIN_MASS) {
        deaths++;
        ledger.deathEnergyLost += max(0, b.energy);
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
          ledger.divEnergyLost += DIV_ENERGY_COST;
          const dE = floor(eAvail / 2);
          const pE = eAvail - dE;
          const pCapE = maxEnergyOf(pMass), cCapE = maxEnergyOf(dMass);
          if (pE > pCapE) ledger.overflowDissipated += pE - pCapE;
          if (dE > cCapE) ledger.overflowDissipated += dE - cCapE;
          b.mass = pMass; b.energy = min(pCapE, pE);
          b.lastDivide = t; b.offspring++; b.geom = buildBodyGeometry(b.genome, b.mass);

          const r1 = key(seed, t, b.id * 257 + births);
          const r2 = key(seed, t, b.id * 521 + births);
          const r3 = key(seed, t, b.id * 773 + births);
          const r4 = key(seed, t, b.id * 1031 + births);
          const rChem = key(seed, t, b.id * 2063 + births);
          const rSig = key(seed, t, b.id * 3079 + births);
          const childGenome = mutateOne(b.genome, r1, r2, r3, r4, rChem, rSig);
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
            parentId: b.id, founderId: b.founderId, generation: nextGen, born: t,
            mass: dMass, energy: min(cCapE, dE), gut: childGut,
            genome: childGenome, geom: buildBodyGeometry(childGenome, dMass),
            vx: b.vx, vy: b.vy, vz: b.vz, yaw: wrapAngle(b.yaw + 0.5), pitch: b.pitch,
            vyaw: 0, vpitch: 0, cycleTick: r2 & 7,
            stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
            activeToxin: 0, activeDetox: 0, paidSig: 0, activeSig: 0, lastSigMouth: 0,
            lastPhotons: 0, tp: b.tp, cooldown: HANDLING_COOLDOWN, digestTick: r2 % DIGESTION_PERIOD,
            lastMeal: -1, lastFood: null, lastReject: -1, lastDivide: t, meals: 0, offspring: 0,
            contactsAsPrey: 0, bitesAsPrey: 0, lureCaptures: 0,
          });
        }
      }
      alive.push(b);
    }

    bodies.length = 0;
    for (let i = 0; i < alive.length; i++) bodies.push(alive[i]);
    for (let i = 0; i < newborns.length; i++) bodies.push(newborns[i]);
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
    for (const b of bodies) {
      if (liveIds.has(b.id)) throw Error(`Duplicate body ID ${b.id} at t=${t}`);
      liveIds.add(b.id);
      if (!Number.isFinite(b.energy) || b.energy < 0) throw Error(`Invalid energy ${b.energy} on ${b.id} at t=${t}`);
      if (!Number.isInteger(b.mass) || b.mass < MIN_MASS || b.mass > MAX_MASS || !validateSignalingGenome(b.genome)) {
        throw Error(`Invalid SignalingBody ${b.id} at t=${t}`);
      }
      if (b.gut.length > gutCapOf(b.mass, b.genome)) {
        throw Error(`Gut overflow on body ${b.id} at t=${t}`);
      }
    }
  }

  return {
    step, scatter, check, matter,
    resolveChemicalAndSignalUpkeep,
    rebuildEmitterFields,
    sampleSignal,
    getCueSwapAssay: () => assaySignalCueSwap(bodies, predatorBlind),
    getCueSwapAblated: () => assaySignalCueSwap(bodies, true),
    getPopSummary: () => summarizeSignalingPop(bodies),
    getShafts: () => getLightShafts(t),
    field, get nutrient() { return nutrient; },
    sites, bodies, snow, mode, ledger,
    sky: () => sky(t + originTick, "ocean"),
    get t() { return t; },
    get births() { return births; },
    get deaths() { return deaths; },
    get predationDeaths() { return predationDeaths; },
    get engulfments() { return engulfments; },
    get nips() { return nips; },
    get venomRejects() { return venomRejects; },
    get biteGateAbstentions() { return biteGateAbstentions; },
    get biteGateAttempts() { return biteGateAttempts; },
    get toxinDenied() { return toxinDenied; },
    get detoxDenied() { return detoxDenied; },
    get sigDenied() { return sigDenied; },
    get totalMeals() { return totalMeals; },
    get maxGeneration() { return maxGeneration; },
    get totalMatter() { return TOTAL_MATTER; },
  };
}

export type SignalingWorld = ReturnType<typeof signaling>;
export { DAY, H, L, W };
