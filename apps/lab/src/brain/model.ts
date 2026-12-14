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

export type BrainMode = "evolve" | "plasticity_off" | "reward_scrambled" | "reactive_linear";
export type MoteSource = "waste" | "carcass" | "feedA" | "feedB";
export type FoodOrigin = "photo" | "leaf" | "prey" | "detritus";

export const MIN_MASS = 1;
export const MAX_MASS = 24;
export const FLOOR_Y = 58;
export const BASAL_REFUGE = 12;
export const TISSUE_BUILD_COST = 12;
export const CATABOLISM_RETURN = 8;
export const DIV_ENERGY_COST = 6;
export const HANDLING_COOLDOWN = 4;
export const DIGESTION_PERIOD = 2;
export const Q_LIGHT = 115;
export const AVERSIVE_DAMAGE = 8;
export const BRAIN_INPUTS = 7;
export const BRAIN_HIDDEN = 2;
export const REWARD_HIST_LEN = 1024;

export interface BrainGenome extends MorphGenome {
  whiskerLen: number;
  eyeSize: number;
  w: number[];          // 14 direct reactive weights
  W: number[];          // 14 = 2 x 7 input->hidden weights (-15..15)
  V: number[];          // 4 = 2 x 2 hidden->(yaw, throttle) weights (-15..15)
  rho: [number, number]; // recurrent weights (-8..8)
  eta: [number, number]; // plasticity rates (0..15)
}

export interface GutItem {
  energy: number;
  refractory: number;
  origin: "leaf" | "prey" | "detritus";
  tp: number;
  aversive: boolean;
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

export interface BrainBody extends Point {
  id: number;
  parentId: number;
  founderId: number;
  generation: number;
  born: number;
  mass: number;
  energy: number;
  gut: GutItem[];
  genome: BrainGenome;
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
  // Neural state (within-lifetime fast weights, eligibility trace, recurrent hidden state, reward ledger)
  neuralActive: boolean;
  h: [number, number];
  F: Float64Array; // length 14 (2 x 7), clamped [-8, +8]
  e: Float64Array; // length 14 (2 x 7) eligibility traces
  gBar: number;
  tickGain: number;
  tickDamage: number;
  rHist: Float32Array; // 1024-tick circular reward ring buffer
  rPtr: number;
  scramLag: number;
  scramSign: number;
  lastPhotons: number;
  tp: number;
  cooldown: number;
  digestTick: number;
  lastMeal: number;
  lastFood: (Point & { id: number; origin: FoodOrigin }) | null;
  lastDivide: number;
  meals: number;
  nutritiousMeals: number;
  aversiveMeals: number;
  offspring: number;
}

export interface BrainOptions {
  mode?: BrainMode;
  noMutation?: boolean;
}

export interface ReversalAssayResult {
  tested: number;
  medLatencyExp: number;
  medLatencyNaive: number;
  medLatencySynReset: number;
  medLatencyLesion: number;
  meanAIPostExp: number;
  meanAIPostNaive: number;
  meanAIPostSynReset: number;
  meanAIPostLesion: number;
  meanAIPostNoFlip: number;
}

const round = Math.round;
const { cos, sin: msin, hypot, abs, max, min, PI, floor, exp, tanh } = Math;
const margin = round(W * 0.065);
const originTick = 174;

type TKey = keyof TissueMix;
const T_PAIRS: ReadonlyArray<readonly [TKey, TKey]> = [
  ["photo", "jaw"], ["photo", "gut"], ["photo", "fin"], ["photo", "vac"],
  ["jaw", "gut"], ["jaw", "fin"], ["jaw", "vac"],
  ["gut", "fin"], ["gut", "vac"], ["fin", "vac"],
];

export const FOUNDER_BRAIN_GENOME: BrainGenome = {
  budN: 2,
  angle: 4,
  aspect: 4,
  axialBias: 3,
  ax: { photo: 2, jaw: 1, gut: 2, fin: 2, vac: 1 },
  lat: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
  duty: 5,
  divMass: 10,
  whiskerLen: 2,
  eyeSize: 1,
  w: makeFounderPolicy(),
  W: [4, -4, 1, -1, 0, 0, 0, -4, 4, -1, 1, 0, 0, 0],
  V: [4, 2, -4, 2],
  rho: [2, 2],
  eta: [5, 5],
};

export function cloneBrainGenome(g: BrainGenome): BrainGenome {
  return {
    ...g,
    ax: { ...g.ax },
    lat: { ...g.lat },
    w: [...g.w],
    W: [...g.W],
    V: [...g.V],
    rho: [g.rho[0], g.rho[1]],
    eta: [g.eta[0], g.eta[1]],
  };
}

export function gutCapOf(mass: number, g: BrainGenome): number {
  if (mass < MIN_MASS) return 0;
  return 2 + floor((mass * (g.ax.gut + g.lat.gut)) / 8);
}

export function neuralUpkeepOf(g: BrainGenome, mode: BrainMode): number {
  if (mode === "reactive_linear") return 0;
  const rhoCount = (g.rho[0] !== 0 ? 1 : 0) + (g.rho[1] !== 0 ? 1 : 0);
  return 0.012 + 0.002 * rhoCount + 0.004 * ((g.eta[0] + g.eta[1]) / 15);
}

export function isFlavourNutritious(source: MoteSource, x: number, z: number, epochParity: number): boolean {
  if (source !== "feedA" && source !== "feedB") return true;
  const flavourBit = source === "feedA" ? 0 : 1;
  const patchParity = ((x >> 11) ^ (z >> 11)) & 1;
  return ((flavourBit ^ epochParity ^ patchParity) & 1) === 0;
}

export function validateBrainGenome(g: BrainGenome): boolean {
  const okMix = (m: TissueMix) =>
    Number.isInteger(m.photo) && Number.isInteger(m.jaw) && Number.isInteger(m.gut) &&
    Number.isInteger(m.fin) && Number.isInteger(m.vac) &&
    m.photo >= 0 && m.jaw >= 0 && m.gut >= 0 && m.fin >= 0 && m.vac >= 0 && mixSum(m) === 8;
  if (!okMix(g.ax) || !okMix(g.lat) || g.w.length !== POLICY_LEN || g.W.length !== 14 || g.V.length !== 4) return false;
  for (let i = 0; i < POLICY_LEN; i++) if (!Number.isInteger(g.w[i]) || g.w[i] < -15 || g.w[i] > 15) return false;
  for (let i = 0; i < 14; i++) if (!Number.isInteger(g.W[i]) || g.W[i] < -15 || g.W[i] > 15) return false;
  for (let i = 0; i < 4; i++) if (!Number.isInteger(g.V[i]) || g.V[i] < -15 || g.V[i] > 15) return false;
  for (let j = 0; j < 2; j++) {
    if (!Number.isInteger(g.rho[j]) || g.rho[j] < -8 || g.rho[j] > 8) return false;
    if (!Number.isInteger(g.eta[j]) || g.eta[j] < 0 || g.eta[j] > 15) return false;
  }
  return (
    Number.isInteger(g.budN) && g.budN >= 0 && g.budN <= 4 &&
    Number.isInteger(g.angle) && g.angle >= 1 && g.angle <= 7 &&
    Number.isInteger(g.aspect) && g.aspect >= 1 && g.aspect <= 8 &&
    Number.isInteger(g.axialBias) && g.axialBias >= 0 && g.axialBias <= 7 &&
    Number.isInteger(g.duty) && g.duty >= 1 && g.duty <= 8 &&
    Number.isInteger(g.divMass) && g.divMass >= 6 && g.divMass <= 18 && g.divMass % 2 === 0 &&
    Number.isInteger(g.whiskerLen) && g.whiskerLen >= 0 && g.whiskerLen <= 5 &&
    Number.isInteger(g.eyeSize) && g.eyeSize >= 0 && g.eyeSize <= 5
  );
}

/** Pure forward step of the 2-unit recurrent + fast-weight microcircuit. */
export function evalBrainForward(
  g: BrainGenome,
  h: [number, number],
  F: Float64Array,
  e: Float64Array,
  neuralActive: boolean,
  x: readonly [number, number, number, number, number, number, number],
  sens: SensorReading,
  eNorm: number,
  gNorm: number,
): { yawCmd: number; pitchCmd: number; throttle: number } {
  const direct = evalPlumePolicy(g.w, sens, eNorm, gNorm);
  if (!neuralActive) {
    h[0] = 0; h[1] = 0;
    return direct;
  }
  const prevH0 = h[0], prevH1 = h[1];
  for (let j = 0; j < BRAIN_HIDDEN; j++) {
    let acc = (g.rho[j] / 8) * (j === 0 ? prevH0 : prevH1);
    const off = j * BRAIN_INPUTS;
    for (let i = 0; i < BRAIN_INPUTS; i++) acc += (g.W[off + i] + F[off + i]) * x[i];
    h[j] = tanh(acc / 8);
    // Eligibility trace decay + pre*post accumulation
    for (let i = 0; i < BRAIN_INPUTS; i++) {
      e[off + i] = clip(0.875 * e[off + i] + x[i] * h[j], -4, 4);
    }
  }
  const yawRaw = Math.atanh(clip(direct.yawCmd, -0.9999, 0.9999)) + (g.V[0] * h[0] + g.V[2] * h[1]) / 10;
  const throtMod = 0.35 * tanh((g.V[1] * h[0] + g.V[3] * h[1]) / 10);
  return {
    yawCmd: tanh(yawRaw),
    pitchCmd: direct.pitchCmd,
    throttle: clip(direct.throttle + throtMod, 0.12, 1.0),
  };
}

/** Pure three-factor Hebbian fast-weight update (only runs when neuralActive && effEta > 0!). */
export function applyHebbianUpdate(
  F: Float64Array,
  e: Float64Array,
  eta: readonly [number, number],
  rEff: number,
  neuralActive: boolean,
  plasticityOff: boolean,
) {
  if (!neuralActive) return;
  for (let j = 0; j < BRAIN_HIDDEN; j++) {
    const off = j * BRAIN_INPUTS;
    const rate = plasticityOff ? 0 : (eta[j] / 15) * 0.08 * rEff;
    for (let i = 0; i < BRAIN_INPUTS; i++) {
      F[off + i] = clip(F[off + i] * (127 / 128) + rate * e[off + i], -8, 8);
    }
  }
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

/** Frozen counterbalanced within-lifetime reversal-learning assay (deterministic dish, zero oracle labels). */
export function assayReversalLearning(
  bodies: ReadonlyArray<BrainBody>,
  mode: BrainMode,
  seed: number,
): ReversalAssayResult {
  let pool = bodies.filter((b) => b.meals >= 4);
  if (pool.length === 0) pool = [...bodies];
  if (pool.length === 0) {
    return {
      tested: 0,
      medLatencyExp: 1200, medLatencyNaive: 1200, medLatencySynReset: 1200, medLatencyLesion: 1200,
      meanAIPostExp: 0, meanAIPostNaive: 0, meanAIPostSynReset: 0, meanAIPostLesion: 0, meanAIPostNoFlip: 0,
    };
  }
  const nTest = min(16, pool.length);
  const subjects: BrainBody[] = [];
  for (let i = 0; i < nTest; i++) subjects.push(pool[floor((i * pool.length) / nTest)]);

  const runVariant = (
    b: BrainBody,
    idx: number,
    variant: "exp" | "naive" | "synReset" | "lesion" | "noFlip",
  ) => {
    const mirror = (idx & 1) === 1;
    const srcAx = mirror ? 2450 : 1550;
    const srcBx = mirror ? 1550 : 2450;
    const cy = 800, cz = 1200;

    // Orthogonal initial heading (+z/-z counterbalanced independently of A/B mirror) removes directional bias!
    let x = 2000, z = cz, yaw = ((idx >>> 1) & 1) === 0 ? PI / 2 : -PI / 2;
    let vx = 0, vz = 0;
    const h: [number, number] = variant === "naive" ? [0, 0] : [b.h[0], b.h[1]];
    const F = new Float64Array(14);
    const e = new Float64Array(14);
    if (variant === "exp" || variant === "lesion" || variant === "noFlip") {
      F.set(b.F); e.set(b.e);
    }
    let gBar = variant === "naive" ? 0 : b.gBar;
    const rHist = new Float32Array(REWARD_HIST_LEN);
    let rPtr = 0, scramLag = 300 + ((idx * 53) % 600), scramSign = (idx & 1) === 0 ? 1 : -1;
    const g = b.genome;
    const neuralActive = mode !== "reactive_linear";
    const wl = 48 + g.whiskerLen * 34;

    const sampleDish = (px: number, pz: number, sx: number) => {
      const dx = px - sx, dz = pz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= R_CHEM_SQ) return 0;
      const u = 1 - d2 / R_CHEM_SQ;
      return 1.2 * u * u;
    };

    const binAI = new Float64Array(12); // 12 post-flip 100-tick bins (ticks 600..1799)
    const binCnt = new Int32Array(12);
    let postAISum = 0, postAICnt = 0;
    let cooldown = 0;

    for (let tk = 0; tk < 1800; tk++) {
      if (cooldown > 0) cooldown--;
      const cosY = cos(yaw), sinY = msin(yaw);
      const lx = -sinY, lz = cosY;
      const sat = (v: number) => v / (v + K_CHEM);
      const lxPos = x + cosY * (wl * 0.5) + lx * wl, lzPos = z + sinY * (wl * 0.5) + lz * wl;
      const rxPos = x + cosY * (wl * 0.5) - lx * wl, rzPos = z + sinY * (wl * 0.5) - lz * wl;

      const cAL = sat(sampleDish(lxPos, lzPos, srcAx));
      const cAR = sat(sampleDish(rxPos, rzPos, srcAx));
      const cBL = sat(sampleDish(lxPos, lzPos, srcBx));
      const cBR = sat(sampleDish(rxPos, rzPos, srcBx));
      const cALR = cAL - cAR, cBLR = cBL - cBR;
      const cASum = clip(0.5 * (cAL + cAR), 0, 1);
      const cBSum = clip(0.5 * (cBL + cBR), 0, 1);

      const sens: SensorReading = { chemoLR: cALR + cBLR, chemoUD: 0, chemoSum: clip(cASum + cBSum, 0, 1), lightLR: 0, lightUD: 0, lightSum: 0.5 };
      const inputs: [number, number, number, number, number, number, number] = [cALR, cBLR, cASum, cBSum, 0, 0.5, 1.0];
      const { yawCmd, throttle } = evalBrainForward(g, h, F, e, neuralActive, inputs, sens, 0.8, 0.2);

      yaw = wrapAngle(yaw + yawCmd * 0.14);
      const thrust = 12 * throttle;
      vx = (vx + cos(yaw) * thrust * 0.25) * 0.82;
      vz = (vz + msin(yaw) * thrust * 0.25) * 0.82;
      x = clip(x + vx, 1200, 2800);
      z = clip(z + vz, 800, 1600);

      // Dish eating outcome at A or B source (zero oracle labels!)
      let tickGain = 0, tickDamage = 0;
      const flipped = variant !== "noFlip" && tk >= 600;
      if (cooldown === 0) {
        const dA = hypot(x - srcAx, z - cz);
        const dB = hypot(x - srcBx, z - cz);
        if (dA < 130) {
          cooldown = 16;
          if (!flipped) tickGain = 10; else tickDamage = AVERSIVE_DAMAGE;
          x = 2000; z = cz; // recenter smoothly after meal for repeated choice trials!
        } else if (dB < 130) {
          cooldown = 16;
          if (flipped) tickGain = 10; else tickDamage = AVERSIVE_DAMAGE;
          x = 2000; z = cz;
        }
      }

      const gt = tickGain - tickDamage;
      const rt = clip(gt - gBar, -16, 16);
      gBar += (gt - gBar) / 64;
      rHist[rPtr] = rt;
      let rEff = rt;
      if (mode === "reward_scrambled") {
        if ((tk & 63) === 0) {
          const rs = key(seed, tk, idx * 101 + 3505);
          scramLag = 256 + (rs % 768);
          scramSign = ((rs >>> 10) & 1) === 0 ? 1 : -1;
        }
        rEff = rHist[(rPtr - scramLag + REWARD_HIST_LEN) & (REWARD_HIST_LEN - 1)] * scramSign;
      }
      rPtr = (rPtr + 1) & (REWARD_HIST_LEN - 1);

      const plastOff = mode === "plasticity_off" || (variant === "lesion" && tk >= 600);
      applyHebbianUpdate(F, e, g.eta, rEff, neuralActive, plastOff);

      if (tk >= 600) {
        const dA = max(1, hypot(srcAx - x, cz - z));
        const dB = max(1, hypot(srcBx - x, cz - z));
        const cosA = (cos(yaw) * (srcAx - x) + msin(yaw) * (cz - z)) / dA;
        const cosB = (cos(yaw) * (srcBx - x) + msin(yaw) * (cz - z)) / dB;
        const ai = 0.5 * (cosB - cosA);
        const bin = min(11, floor((tk - 600) / 100));
        binAI[bin] += ai; binCnt[bin]++;
        if (tk >= 1000) { postAISum += ai; postAICnt++; }
      }
    }

    let latency = 1200;
    for (let k = 0; k < 11; k++) {
      const m0 = binCnt[k] > 0 ? binAI[k] / binCnt[k] : 0;
      const m1 = binCnt[k + 1] > 0 ? binAI[k + 1] / binCnt[k + 1] : 0;
      if (m0 > 0 && m1 > 0) { latency = k * 100; break; }
    }
    return { latency, aiPost: postAICnt > 0 ? postAISum / postAICnt : 0 };
  };

  const median = (arr: number[]) => {
    const s = [...arr].sort((a, b) => a - b);
    return s.length === 0 ? 1200 : s[floor(s.length / 2)];
  };
  const mean = (arr: number[]) => arr.length === 0 ? 0 : arr.reduce((a, b) => a + b, 0) / arr.length;

  const latExp: number[] = [], latNaive: number[] = [], latSyn: number[] = [], latLes: number[] = [];
  const aiExp: number[] = [], aiNaive: number[] = [], aiSyn: number[] = [], aiLes: number[] = [], aiNoFlip: number[] = [];

  for (let i = 0; i < subjects.length; i++) {
    const b = subjects[i];
    const rExp = runVariant(b, i, "exp");
    const rNaive = runVariant(b, i, "naive");
    const rSyn = runVariant(b, i, "synReset");
    const rLes = runVariant(b, i, "lesion");
    const rNF = runVariant(b, i, "noFlip");
    latExp.push(rExp.latency); aiExp.push(rExp.aiPost);
    latNaive.push(rNaive.latency); aiNaive.push(rNaive.aiPost);
    latSyn.push(rSyn.latency); aiSyn.push(rSyn.aiPost);
    latLes.push(rLes.latency); aiLes.push(rLes.aiPost);
    aiNoFlip.push(rNF.aiPost);
  }

  return {
    tested: subjects.length,
    medLatencyExp: median(latExp),
    medLatencyNaive: median(latNaive),
    medLatencySynReset: median(latSyn),
    medLatencyLesion: median(latLes),
    meanAIPostExp: mean(aiExp),
    meanAIPostNaive: mean(aiNaive),
    meanAIPostSynReset: mean(aiSyn),
    meanAIPostLesion: mean(aiLes),
    meanAIPostNoFlip: mean(aiNoFlip),
  };
}

export function brain(seed: number, options: BrainOptions = {}) {
  const mode: BrainMode = options.mode ?? "evolve";
  const noMutation = options.noMutation ?? false;
  const plasticityOff = mode === "plasticity_off";
  const rewardScrambled = mode === "reward_scrambled";
  const reactiveLinear = mode === "reactive_linear";

  const field = water();
  const sites: Site[] = [];
  const bodies: BrainBody[] = [];
  const snow: Mote[] = [];

  let nutrient = new Int32Array(N);
  let nutrientNext = new Int32Array(N);
  const bedCols = X * Z;
  const bedSediment = new Int32Array(bedCols);

  let t = 0;
  let serial = 0;
  let births = 0;
  let deaths = 0;
  let totalMeals = 0;
  let nutritiousTotal = 0;
  let aversiveTotal = 0;
  let neuralDenied = 0;
  let neuralUpkeepDissipated = 0;
  let maxGeneration = 0;

  let epochParity = key(seed, 35001, 0) & 1;
  let nextFlipTick = 1800 + (key(seed, 35002, 1) % 1201);
  let epochFlips = 0;

  const cellHead = new Int32Array(N);
  let moteNext = new Int32Array(4096);

  // Separate A and B chemical plume hashes (zero-oracle local kernels, R_CHEM = 512u)
  const emHeadA = new Int32Array(N), emHeadB = new Int32Array(N);
  let emNextA = new Int32Array(4096), emNextB = new Int32Array(4096);
  let emXA = new Float32Array(4096), emYA = new Float32Array(4096), emZA = new Float32Array(4096), emQA = new Float32Array(4096);
  let emXB = new Float32Array(4096), emYB = new Float32Array(4096), emZB = new Float32Array(4096), emQB = new Float32Array(4096);
  let emCountA = 0, emCountB = 0;

  function ensureCapA(n: number) {
    if (n <= emNextA.length) return;
    const cap = n * 2;
    const grow = (a: Float32Array) => { const b = new Float32Array(cap); b.set(a); return b; };
    emXA = grow(emXA); emYA = grow(emYA); emZA = grow(emZA); emQA = grow(emQA);
    const ni = new Int32Array(cap); ni.set(emNextA); emNextA = ni;
  }
  function ensureCapB(n: number) {
    if (n <= emNextB.length) return;
    const cap = n * 2;
    const grow = (a: Float32Array) => { const b = new Float32Array(cap); b.set(a); return b; };
    emXB = grow(emXB); emYB = grow(emYB); emZB = grow(emZB); emQB = grow(emQB);
    const ni = new Int32Array(cap); ni.set(emNextB); emNextB = ni;
  }

  function addEmA(x: number, y: number, z: number, q: number) {
    ensureCapA(emCountA + 1);
    const eci = clip(floor(x / 512), 0, X - 1) + X * (clip(floor(z / 512), 0, Z - 1) + Z * clip(floor(y / 512), 0, Y - 1));
    const idx = emCountA++;
    emXA[idx] = x; emYA[idx] = y; emZA[idx] = z; emQA[idx] = q;
    emNextA[idx] = emHeadA[eci]; emHeadA[eci] = idx;
  }
  function addEmB(x: number, y: number, z: number, q: number) {
    ensureCapB(emCountB + 1);
    const eci = clip(floor(x / 512), 0, X - 1) + X * (clip(floor(z / 512), 0, Z - 1) + Z * clip(floor(y / 512), 0, Y - 1));
    const idx = emCountB++;
    emXB[idx] = x; emYB[idx] = y; emZB[idx] = z; emQB[idx] = q;
    emNextB[idx] = emHeadB[eci]; emHeadB[eci] = idx;
  }

  function rebuildEmitterFields() {
    emHeadA.fill(-1); emCountA = 0;
    emHeadB.fill(-1); emCountB = 0;
    for (let i = 0; i < snow.length; i++) {
      const p = snow[i];
      if (p.source === "feedA") addEmA(p.x, p.y, p.z, 1.0);
      else if (p.source === "feedB") addEmB(p.x, p.y, p.z, 1.0);
      else {
        const q = p.source === "carcass" ? 0.5 : 0.2;
        addEmA(p.x, p.y, p.z, q); addEmB(p.x, p.y, p.z, q);
      }
    }
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i], q = 0.35 * (s.mass / s.capacity);
      if ((s.id & 1) === 0) addEmA(s.x, s.y, s.z, q); else addEmB(s.x, s.y, s.z, q);
    }
  }

  function sampleChannel(px: number, py: number, pz: number, chan: "A" | "B"): number {
    const cx = clip(floor(px / 512), 0, X - 1), cy = clip(floor(py / 512), 0, Y - 1), cz = clip(floor(pz / 512), 0, Z - 1);
    const x0 = max(0, cx - 1), x1 = min(X - 1, cx + 1), y0 = max(0, cy - 1), y1 = min(Y - 1, cy + 1), z0 = max(0, cz - 1), z1 = min(Z - 1, cz + 1);
    const head = chan === "A" ? emHeadA : emHeadB;
    const next = chan === "A" ? emNextA : emNextB;
    const ex = chan === "A" ? emXA : emXB, ey = chan === "A" ? emYA : emYB, ez = chan === "A" ? emZA : emZB, eq = chan === "A" ? emQA : emQB;
    let sum = 0;
    for (let iy = y0; iy <= y1; iy++) {
      for (let iz = z0; iz <= z1; iz++) {
        for (let ix = x0; ix <= x1; ix++) {
          let idx = head[ix + X * (iz + Z * iy)];
          while (idx !== -1) {
            const dx = px - ex[idx], dy = py - ey[idx], dz = pz - ez[idx];
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 < R_CHEM_SQ) { const u = 1 - d2 / R_CHEM_SQ; sum += eq[idx] * u * u; }
            idx = next[idx];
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
  function gutTotal(g: BrainGenome): number { return g.ax.gut + g.lat.gut; }
  function jawTotal(g: BrainGenome): number { return g.ax.jaw + g.lat.jaw; }
  function maxEnergyOf(mass: number): number { return 64 + mass * 12; }

  function expelExcessGut(b: BrainBody) {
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
    const rb = key(seed, 3501, id * 67);
    const gCopy = cloneBrainGenome(FOUNDER_BRAIN_GENOME);
    gCopy.eta = [2 + (rb % 8), 2 + ((rb >>> 4) % 8)];
    const initMass = 6;
    bodies.push({
      id,
      x: clip(round(margin + ((r & 4095) * (W - 2 * margin)) / 4096), margin, W - margin),
      y: clip(round(FLOOR_Y + 60 + (((r >>> 12) & 1023) * (H - 360)) / 1024), FLOOR_Y, H - 160),
      z: clip(round(180 + (((r >>> 22) & 1023) * (L - 360)) / 1024), 140, L - 140),
      parentId: 0, founderId: id, generation: 0, born: 0,
      mass: initMass, energy: 75, gut: [], genome: gCopy, geom: buildBodyGeometry(gCopy, initMass),
      vx: 0, vy: 0, vz: 0, yaw: ((r & 1023) / 1024) * 2 * PI - PI, pitch: 0, vyaw: 0, vpitch: 0,
      cycleTick: (r >>> 10) & 7, stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
      neuralActive: !reactiveLinear,
      h: [0, 0], F: new Float64Array(14), e: new Float64Array(14),
      gBar: 0, tickGain: 0, tickDamage: 0,
      rHist: new Float32Array(REWARD_HIST_LEN), rPtr: 0,
      scramLag: 256 + (rb % 768), scramSign: ((rb >>> 10) & 1) === 0 ? 1 : -1,
      lastPhotons: 0, tp: 1.5, cooldown: 0, digestTick: (r >>> 14) % DIGESTION_PERIOD,
      lastMeal: -1, lastFood: null, lastDivide: -1, meals: 0, nutritiousMeals: 0, aversiveMeals: 0, offspring: 0,
    });
  }
  for (let j = 0; j < 76; j++) {
    const r = key(seed, 11, serial + 1);
    const src: MoteSource = j < 24 ? "feedA" : j < 48 ? "feedB" : "waste";
    emit(src, ((r & 4095) * W) / 4096, (((r >>> 12) & 1023) * 600) / 1024, (((r >>> 22) & 1023) * L) / 1024, src === "waste" ? 10 : 16, src === "waste" ? 8 : 2, 1.2);
  }

  const TOTAL_MATTER = matter();

  function mutateMix(m: TissueMix, r: number) {
    const pair = T_PAIRS[(r >>> 2) % T_PAIRS.length];
    const fwd = ((r >>> 6) & 1) === 0;
    const d = fwd ? pair[0] : pair[1], rc = fwd ? pair[1] : pair[0];
    if (m[d] > 0 && m[rc] < 8) { m[d]--; m[rc]++; }
  }

  function mutateOne(g: BrainGenome, r1: number, r2: number, r3: number, r4: number, rBrain: number): BrainGenome {
    const out = cloneBrainGenome(g);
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
    if (((r3 >>> 12) & 7) === 0) { const c = out.divMass + (((r3 >>> 15) & 1) === 0 ? 2 : -2); if (c >= 6 && c <= 18) out.divMass = c; }
    if ((r4 & 3) === 0) { const c = out.whiskerLen + (((r4 >>> 2) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 5) out.whiskerLen = c; }
    if (((r4 >>> 3) & 3) === 0) { const c = out.eyeSize + (((r4 >>> 5) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 5) out.eyeSize = c; }
    const i1 = (r4 >>> 13) % POLICY_LEN;
    out.w[i1] = clip(out.w[i1] + ((((r4 >>> 19) & 1) === 0 ? 1 : -1) * 2), -15, 15);

    // Brain weights, recurrence, and plasticity rates
    const wi = rBrain % 14;
    out.W[wi] = clip(out.W[wi] + ((((rBrain >>> 4) & 1) === 0 ? 1 : -1) * 2), -15, 15);
    const vi = (rBrain >>> 6) & 3;
    out.V[vi] = clip(out.V[vi] + ((((rBrain >>> 8) & 1) === 0 ? 1 : -1) * 2), -15, 15);
    if (((rBrain >>> 10) & 3) === 0) {
      const j = (rBrain >>> 12) & 1;
      out.rho[j] = clip(out.rho[j] + (((rBrain >>> 13) & 1) === 0 ? 1 : -1), -8, 8);
    }
    if (((rBrain >>> 14) & 3) === 0) {
      const j = (rBrain >>> 16) & 1;
      out.eta[j] = clip(out.eta[j] + (((rBrain >>> 17) & 1) === 0 ? 1 : -1), 0, 15);
    }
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
      emit((k & 1) === 0 ? "feedA" : "feedB", clip(x + ((r & 255) - 128), 64, W - 64), clip(y + (((r >>> 8) & 127) - 64), 120, H - 120), clip(z + (((r >>> 16) & 255) - 128), 96, L - 96), 16, 2, 1.0);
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

  /** Step 0: Pre-perception neural & plasticity upkeep payment BEFORE any sensing, recurrence, or learning! */
  function resolveNeuralUpkeep() {
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      b.tickGain = 0;
      b.tickDamage = 0;
      if (reactiveLinear) {
        b.neuralActive = false;
        b.h[0] = 0; b.h[1] = 0;
        continue;
      }
      const cost = neuralUpkeepOf(b.genome, mode);
      if (b.energy >= cost) {
        b.energy -= cost;
        neuralUpkeepDissipated += cost;
        b.neuralActive = true;
      } else {
        b.neuralActive = false;
        b.h[0] = 0; b.h[1] = 0;
        neuralDenied++;
      }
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
    const cellBodies: BrainBody[][] = Array.from({ length: N }, () => []);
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
            const gain = ph * 0.86;
            b.energy = min(maxEnergyOf(b.mass), b.energy + gain);
            const alpha = clip(gain / (gain + 35), 0.004, 0.10);
            b.tp = b.tp * (1 - alpha) + 1.0 * alpha;
          }
          for (let k = 0; k < ss.length; k++) {
            const ph = shares[siteOffset + k];
            if (ph > 0) {
              const st = ss[k]; st.energy = min(130, st.energy + ph * 0.72);
              if (st.mass > BASAL_REFUGE + 16 && st.energy >= 46 && (key(seed, t, st.id * 89) & 31) === 0) {
                st.mass--; st.energy -= 18; tip(st);
                const fl: MoteSource = ((key(seed, t, st.id * 137) & 1) === 0) ? "feedA" : "feedB";
                emit(fl, st.x, min(H - 120, st.y + 40), st.z, 17, 2, 1.0);
              }
            }
          }
        }
      }
    }

    for (let ci = 0; ci < N; ci++) {
      let avail = nutrient[ci]; if (avail <= 0) continue;
      const reqs: Array<{ kind: "body"; b: BrainBody } | { kind: "site"; s: Site }> = [];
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
      const sink = p.source === "carcass" ? 8 : (p.source === "feedA" || p.source === "feedB") ? 4 : 9;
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
  }

  function tryMouthContactFeed(b: BrainBody, mx: number, my: number, mz: number): boolean {
    const cap = gutCapOf(b.mass, b.genome);
    if (b.cooldown > 0 || b.gut.length >= cap) return false;
    const reach = 74 + b.geom.reach * 1.1;
    const reach2 = reach * reach;
    const jTot = jawTotal(b.genome);
    const jawForce = jTot * jTot * b.geom.jawCrushFactor;
    const mouthCell = clip(mx >> 9, 0, X - 1) + X * (clip(mz >> 9, 0, Z - 1) + Z * clip(my >> 9, 0, Y - 1));

    let mi = cellHead[mouthCell];
    while (mi !== -1) {
      const m = snow[mi];
      if (m.energy >= 0 && dist2({ x: mx, y: my, z: mz }, m) <= reach2) {
        const pCatch = clip(0.32 + gutTotal(b.genome) * 0.06 + jTot * 0.03, 0.28, 0.92);
        b.cooldown = HANDLING_COOLDOWN - 2;
        if ((key(seed, t, b.id * 53 + m.id) & 1023) < pCatch * 1024) {
          const nutritious = isFlavourNutritious(m.source, m.x, m.z, epochParity);
          b.gut.push({ energy: m.energy, refractory: m.refractory, origin: "detritus", tp: m.tp, aversive: !nutritious });
          b.lastMeal = t; b.lastFood = { id: m.id, x: m.x, y: m.y, z: m.z, origin: "detritus" };
          b.meals++; totalMeals++;
          if (m.source === "feedA" || m.source === "feedB") {
            if (nutritious) { b.nutritiousMeals++; nutritiousTotal++; }
            else { b.aversiveMeals++; aversiveTotal++; }
          }
          m.energy = -1;
          return true;
        }
        return false;
      }
      mi = moteNext[mi];
    }

    if (jawForce >= 6) {
      for (let i = 0; i < sites.length; i++) {
        const s = sites[i];
        if (s.mass > BASAL_REFUGE && dist2({ x: mx, y: my, z: mz }, s) <= reach2) {
          const pShear = clip(jawForce / (jawForce + 18), 0.12, 0.85);
          b.cooldown = HANDLING_COOLDOWN;
          if ((key(seed, t, b.id * 71 + s.id) & 1023) < pShear * 1024) {
            s.mass--; tip(s);
            b.gut.push({ energy: 15, refractory: 5, origin: "leaf", tp: 1.0, aversive: false });
            b.lastMeal = t; b.lastFood = { id: s.id, x: s.x, y: s.y, z: s.z, origin: "leaf" };
            b.meals++; totalMeals++;
            return true;
          }
          return false;
        }
      }
    }
    return false;
  }

  function digest(b: BrainBody) {
    if (b.gut.length === 0) return;
    b.digestTick++;
    if (b.digestTick < DIGESTION_PERIOD) return;
    b.digestTick = 0;
    const item = b.gut.shift()!;
    if (item.aversive) {
      const dmg = min(max(0, b.energy), AVERSIVE_DAMAGE);
      b.energy -= dmg;
      b.tickDamage += dmg;
      nutrient[cell(b)]++; // conserved matter returned!
      return;
    }
    const eff = clip(0.34 + gutTotal(b.genome) * 0.06 - item.refractory * 0.032, 0.14, 0.90);
    const gain = item.energy * eff;
    const eBefore = b.energy;
    b.energy = min(maxEnergyOf(b.mass), b.energy + gain);
    b.tickGain += max(0, b.energy - eBefore);
    const alpha = clip(gain / (gain + 26), 0.04, 0.30);
    b.tp = b.tp * (1 - alpha) + (item.tp + 1.0) * alpha;
    if (b.mass < MAX_MASS && gain >= 4 && b.energy >= TISSUE_BUILD_COST + 10) {
      b.mass++; b.energy -= TISSUE_BUILD_COST; b.geom = buildBodyGeometry(b.genome, b.mass);
    } else nutrient[cell(b)]++;
  }

  function step() {
    t++;
    if (t >= nextFlipTick) {
      epochParity ^= 1;
      epochFlips++;
      nextFlipTick = t + 1800 + (key(seed, 35002, epochFlips + 1) % 1201);
    }
    if ((t & 7) === 0) refreshWater();
    const sSky = sky(t + originTick, "ocean");
    const sunBase = max(0, round(sSky.sun * 0.45));
    const { shafts, meanRaw } = computeShaftNormalization(t);

    // Step 0: Pre-perception neural & plasticity upkeep payment BEFORE sensing/steering/learning!
    resolveNeuralUpkeep();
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
      const lpx = b.x + fx * (wl * 0.5) + lx * wl, lpy = b.y + fy * (wl * 0.5), lpz = b.z + fz * (wl * 0.5) + lz * wl;
      const rpx = b.x + fx * (wl * 0.5) - lx * wl, rpy = b.y + fy * (wl * 0.5), rpz = b.z + fz * (wl * 0.5) - lz * wl;

      const cAL = satC(sampleChannel(lpx, lpy, lpz, "A")) + receptorNoise(seed, t, b.id * 19 + 1, cSigma);
      const cAR = satC(sampleChannel(rpx, rpy, rpz, "A")) + receptorNoise(seed, t, b.id * 19 + 2, cSigma);
      const cBL = satC(sampleChannel(lpx, lpy, lpz, "B")) + receptorNoise(seed, t, b.id * 19 + 3, cSigma);
      const cBR = satC(sampleChannel(rpx, rpy, rpz, "B")) + receptorNoise(seed, t, b.id * 19 + 4, cSigma);

      const cALR = cAL - cAR, cBLR = cBL - cBR;
      const cASum = clip(0.5 * (cAL + cAR), 0, 1);
      const cBSum = clip(0.5 * (cBL + cBR), 0, 1);

      const satL = (v: number) => v / (v + K_LIGHT);
      const lN = satL(sampleIrradiance(b.x + fx * es, b.y + fy * es, b.z + fz * es, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 19 + 6, lSigma);
      const lL = satL(sampleIrradiance(b.x + lx * es, b.y, b.z + lz * es, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 19 + 7, lSigma);
      const lR = satL(sampleIrradiance(b.x - lx * es, b.y, b.z - lz * es, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 19 + 8, lSigma);
      const lU = satL(sampleIrradiance(b.x, clip(b.y + es, 0, H - 1), b.z, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 19 + 9, lSigma);
      const lD = satL(sampleIrradiance(b.x, clip(b.y - es, 0, H - 1), b.z, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 19 + 10, lSigma);

      const sens: SensorReading = {
        chemoLR: cALR + cBLR, chemoUD: 0, chemoSum: clip(cASum + cBSum, 0, 1),
        lightLR: lL - lR, lightUD: lU - lD, lightSum: clip(lN, 0, 1),
      };
      const inputs: [number, number, number, number, number, number, number] = [
        cALR, cBLR, cASum, cBSum, lL - lR, clip(lN, 0, 1), 1.0,
      ];
      const eNorm = clip(b.energy / maxEnergyOf(b.mass), 0, 1);
      const gCap = max(1, gutCapOf(b.mass, b.genome));
      const gNorm = clip(b.gut.length / gCap, 0, 1);
      const { yawCmd, pitchCmd, throttle } = evalBrainForward(b.genome, b.h, b.F, b.e, b.neuralActive, inputs, sens, eNorm, gNorm);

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
        const mx = clip(round(b.x + ax * (38 + geom.reach * 0.5)), 0, W - 1);
        const my = clip(round(b.y + ay * (38 + geom.reach * 0.5)), 0, H - 1);
        const mz = clip(round(b.z + az * (38 + geom.reach * 0.5)), 0, L - 1);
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

    const alive: BrainBody[] = [];
    const newborns: BrainBody[] = [];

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

      // Update internal energy-ledger reinforcement & three-factor Hebbian plasticity!
      const gt = b.tickGain - b.tickDamage;
      const rt = clip(gt - b.gBar, -16, 16);
      b.gBar += (gt - b.gBar) / 64;
      b.rHist[b.rPtr] = rt;
      let rEff = rt;
      if (rewardScrambled) {
        if ((t & 63) === 0) {
          const rs = key(seed, t, b.id * 101 + 3505);
          b.scramLag = 256 + (rs % 768);
          b.scramSign = ((rs >>> 10) & 1) === 0 ? 1 : -1;
        }
        rEff = b.rHist[(b.rPtr - b.scramLag + REWARD_HIST_LEN) & (REWARD_HIST_LEN - 1)] * b.scramSign;
      }
      b.rPtr = (b.rPtr + 1) & (REWARD_HIST_LEN - 1);
      applyHebbianUpdate(b.F, b.e, b.genome.eta, rEff, b.neuralActive, plasticityOff);

      const ci = cell(b);
      const age = t - b.born;
      const wear = age > 1800 ? (age - 1800) / 2600 : 0;
      const baseMaint = (b.mass * (5.2 + field.heat[ci] / 95)) / 720;
      const segMaint = b.geom.segCount * 0.012;
      const burn = max(0.055, baseMaint + segMaint + st.locoBurn + wear);
      b.energy -= burn;

      let massChanged = false;
      while (b.energy <= 0 && b.mass >= MIN_MASS) {
        b.mass--; b.energy += CATABOLISM_RETURN; nutrient[ci]++; massChanged = true;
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
          const rBrain = key(seed, t, b.id * 3539 + births);
          const childGenome = mutateOne(b.genome, r1, r2, r3, r4, rBrain);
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
            mass: dMass, energy: min(maxEnergyOf(dMass), dE), gut: childGut,
            genome: childGenome, geom: buildBodyGeometry(childGenome, dMass),
            vx: b.vx, vy: b.vy, vz: b.vz, yaw: wrapAngle(b.yaw + 0.5), pitch: b.pitch,
            vyaw: 0, vpitch: 0, cycleTick: r2 & 7,
            stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
            neuralActive: !reactiveLinear,
            h: [0, 0], F: new Float64Array(14), e: new Float64Array(14), // Naive newborn (no Lamarckian F inheritance!)
            gBar: 0, tickGain: 0, tickDamage: 0,
            rHist: new Float32Array(REWARD_HIST_LEN), rPtr: 0,
            scramLag: 256 + (rBrain % 768), scramSign: ((rBrain >>> 10) & 1) === 0 ? 1 : -1,
            lastPhotons: 0, tp: b.tp, cooldown: HANDLING_COOLDOWN, digestTick: r2 % DIGESTION_PERIOD,
            lastMeal: -1, lastFood: null, lastDivide: t, meals: 0, nutritiousMeals: 0, aversiveMeals: 0, offspring: 0,
          });
        }
      }
      alive.push(b);
    }

    bodies.length = 0;
    for (let i = 0; i < alive.length; i++) bodies.push(alive[i]);
    for (let i = 0; i < newborns.length; i++) bodies.push(newborns[i]);
  }

  function summarizePop() {
    const n = bodies.length;
    if (n === 0) return { meanEta: 0, meanAbsRho: 0, meanAbsF: 0, nutritiousFrac: 0.5 };
    let sumEta = 0, sumRho = 0, sumAbsF = 0;
    for (const b of bodies) {
      sumEta += 0.5 * (b.genome.eta[0] + b.genome.eta[1]);
      sumRho += 0.5 * (abs(b.genome.rho[0]) + abs(b.genome.rho[1]));
      let fMag = 0;
      for (let i = 0; i < 14; i++) fMag += abs(b.F[i]);
      sumAbsF += fMag / 14;
    }
    const totF = nutritiousTotal + aversiveTotal;
    return {
      meanEta: sumEta / n,
      meanAbsRho: sumRho / n,
      meanAbsF: sumAbsF / n,
      nutritiousFrac: totF > 0 ? nutritiousTotal / totF : 0.5,
    };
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
      if (!Number.isInteger(b.mass) || b.mass < MIN_MASS || b.mass > MAX_MASS || !validateBrainGenome(b.genome)) {
        throw Error(`Invalid BrainBody ${b.id} at t=${t}`);
      }
      if (b.gut.length > gutCapOf(b.mass, b.genome)) throw Error(`Gut overflow on body ${b.id} at t=${t}`);
    }
  }

  return {
    step, scatter, check, matter, resolveNeuralUpkeep, summarizePop,
    runReversalAssay: () => assayReversalLearning(bodies, mode, seed),
    getShafts: () => getLightShafts(t),
    field, get nutrient() { return nutrient; },
    sites, bodies, snow, mode,
    sky: () => sky(t + originTick, "ocean"),
    get t() { return t; },
    get births() { return births; },
    get deaths() { return deaths; },
    get epochFlips() { return epochFlips; },
    get epochParity() { return epochParity; },
    get neuralDenied() { return neuralDenied; },
    get neuralUpkeepDissipated() { return neuralUpkeepDissipated; },
    get nutritiousTotal() { return nutritiousTotal; },
    get aversiveTotal() { return aversiveTotal; },
    get totalMeals() { return totalMeals; },
    get maxGeneration() { return maxGeneration; },
    get totalMatter() { return TOTAL_MATTER; },
  };
}

export type BrainWorld = ReturnType<typeof brain>;
export { DAY, H, L, W };
