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

export type PlumeMode = "evolve" | "blind_random" | "replay_shuffled" | "uniform_world";
export type MoteSource = "waste" | "carcass" | "feed";
export type FoodOrigin = "photo" | "leaf" | "prey" | "detritus";

export const POLICY_LEN = 14;
export const R_CHEM = 512;
export const R_CHEM_SQ = R_CHEM * R_CHEM;
export const K_CHEM = 0.35;
export const K_LIGHT = 140;
export const NOISE_SIGMA = 0.014;
export const SHAFT_SIGMA = 620;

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

export interface PlumeGenome extends MorphGenome {
  whiskerLen: number; // 0..5 -> reach 48..218u
  eyeSize: number; // 0..5 -> eye separation & SNR gain
  w: number[]; // 14 integer weights in -15..15
}

export interface SensorReading {
  chemoLR: number;
  chemoUD: number;
  chemoSum: number;
  lightLR: number;
  lightUD: number;
  lightSum: number;
}

export interface PlumeBody extends Point {
  id: number;
  parentId: number;
  founderId: number;
  generation: number;
  born: number;
  mass: number;
  energy: number;
  gut: GutItem[];
  genome: PlumeGenome;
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
  lastPhotons: number;
  lastSensor: SensorReading;
  tp: number;
  cooldown: number;
  digestTick: number;
  lastMeal: number;
  lastFood: (Point & { id: number; origin: FoodOrigin }) | null;
  lastDivide: number;
  meals: number;
  offspring: number;
}

export interface PlumeOptions {
  mode?: PlumeMode;
  noMutation?: boolean;
  founderGenome?: PlumeGenome;
}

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

export function makeFounderPolicy(): number[] {
  const w = new Array<number>(POLICY_LEN).fill(0);
  w[12] = 4; // gentle forward cruise bias; ALL external sensory weights start strictly at 0
  return w;
}

export const FOUNDER_GENOME: PlumeGenome = {
  budN: 2,
  angle: 4,
  aspect: 4,
  axialBias: 3,
  ax: { photo: 2, jaw: 2, gut: 1, fin: 2, vac: 1 },
  lat: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
  duty: 5,
  divMass: 14,
  whiskerLen: 2,
  eyeSize: 2,
  w: makeFounderPolicy(),
};

/** Hand-coded zero-oracle gradient follower using identical noisy receptors (for calibration headroom check only). */
export function makeGradientFollowerGenome(): PlumeGenome {
  const g = clonePlumeGenome(FOUNDER_GENOME);
  g.whiskerLen = 3;
  g.eyeSize = 3;
  g.w[0] = 12; // turn toward chemoLR
  g.w[1] = 10; // turn horizontally toward sunlit shaft lightLR
  g.w[4] = 10; // pitch toward chemoUD (follows 3D food plumes!)
  g.w[5] = 0; // don't pin to ceiling
  g.w[8] = 6; // accelerate in chemo plume
  g.w[9] = 4; // cruise in light
  g.w[12] = 5;
  return g;
}

const round = Math.round;
const { cos, sin: msin, hypot, abs, max, min, PI, floor, exp, tanh } = Math;
const margin = round(W * 0.065);
const originTick = 174;

type TKey = keyof TissueMix;
const T_PAIRS: ReadonlyArray<readonly [TKey, TKey]> = [
  ["photo", "jaw"],
  ["photo", "gut"],
  ["photo", "fin"],
  ["photo", "vac"],
  ["jaw", "gut"],
  ["jaw", "fin"],
  ["jaw", "vac"],
  ["gut", "fin"],
  ["gut", "vac"],
  ["fin", "vac"],
];

export function clonePlumeGenome(g: PlumeGenome): PlumeGenome {
  return { ...g, ax: { ...g.ax }, lat: { ...g.lat }, w: [...g.w] };
}

export function validatePlumeGenome(g: PlumeGenome): boolean {
  const okMix = (m: TissueMix) =>
    Number.isInteger(m.photo) &&
    Number.isInteger(m.jaw) &&
    Number.isInteger(m.gut) &&
    Number.isInteger(m.fin) &&
    Number.isInteger(m.vac) &&
    m.photo >= 0 &&
    m.jaw >= 0 &&
    m.gut >= 0 &&
    m.fin >= 0 &&
    m.vac >= 0 &&
    mixSum(m) === 8;
  if (!okMix(g.ax) || !okMix(g.lat) || g.w.length !== POLICY_LEN) return false;
  for (let i = 0; i < POLICY_LEN; i++) {
    if (!Number.isInteger(g.w[i]) || g.w[i] < -15 || g.w[i] > 15) return false;
  }
  return (
    Number.isInteger(g.budN) &&
    g.budN >= 0 &&
    g.budN <= 4 &&
    Number.isInteger(g.angle) &&
    g.angle >= 1 &&
    g.angle <= 7 &&
    Number.isInteger(g.aspect) &&
    g.aspect >= 1 &&
    g.aspect <= 8 &&
    Number.isInteger(g.axialBias) &&
    g.axialBias >= 0 &&
    g.axialBias <= 7 &&
    Number.isInteger(g.duty) &&
    g.duty >= 1 &&
    g.duty <= 8 &&
    Number.isInteger(g.divMass) &&
    g.divMass >= 12 &&
    g.divMass <= 22 &&
    g.divMass % 2 === 0 &&
    Number.isInteger(g.whiskerLen) &&
    g.whiskerLen >= 0 &&
    g.whiskerLen <= 5 &&
    Number.isInteger(g.eyeSize) &&
    g.eyeSize >= 0 &&
    g.eyeSize <= 5
  );
}

/** Deterministic 3 shifting oasis light-shaft centers at tick t. */
export function getLightShafts(t: number): Array<{ x: number; z: number; sigma: number }> {
  const w1 = (t * 2 * PI) / 1400;
  const w2 = (t * 2 * PI) / 1950;
  const w3 = (t * 2 * PI) / 2300;
  return [
    { x: W * (0.24 + 0.16 * msin(w1)), z: L * (0.35 + 0.25 * cos(w1 * 1.3)), sigma: SHAFT_SIGMA },
    { x: W * (0.52 + 0.20 * cos(w2 + 1.1)), z: L * (0.58 + 0.26 * msin(w2 * 0.9)), sigma: SHAFT_SIGMA },
    { x: W * (0.78 + 0.15 * msin(w3 + 2.4)), z: L * (0.42 + 0.25 * cos(w3 * 1.1)), sigma: SHAFT_SIGMA },
  ];
}

/** Compute exact normalized surface irradiance multiplier at continuous (x, z) so column mean === 1.0! */
export function computeShaftNormalization(t: number): {
  shafts: Array<{ x: number; z: number; sigma: number }>;
  meanRaw: number;
} {
  const shafts = getLightShafts(t);
  const inv2s2 = 1 / (2 * SHAFT_SIGMA * SHAFT_SIGMA);
  let sum = 0;
  for (let z = 0; z < Z; z++) {
    const cz = (z + 0.5) * 512;
    for (let x = 0; x < X; x++) {
      const cx = (x + 0.5) * 512;
      let v = 0.22;
      for (let k = 0; k < shafts.length; k++) {
        const dx = cx - shafts[k].x;
        const dz = cz - shafts[k].z;
        v += exp(-(dx * dx + dz * dz) * inv2s2);
      }
      sum += v;
    }
  }
  return { shafts, meanRaw: sum / (X * Z) };
}

export function evalShaftMultiplier(
  x: number,
  z: number,
  shafts: Array<{ x: number; z: number; sigma: number }>,
  meanRaw: number,
): number {
  const inv2s2 = 1 / (2 * SHAFT_SIGMA * SHAFT_SIGMA);
  let v = 0.22;
  for (let k = 0; k < shafts.length; k++) {
    const dx = x - shafts[k].x;
    const dz = z - shafts[k].z;
    v += exp(-(dx * dx + dz * dz) * inv2s2);
  }
  return v / meanRaw;
}

/** Evaluate compact 14-weight local policy purely from body-frame sensor readings & internal state. */
export function evalPlumePolicy(
  w: number[],
  s: SensorReading,
  energyNorm: number,
  gutNorm: number,
): { yawCmd: number; pitchCmd: number; throttle: number } {
  const yawRaw =
    (w[0] * s.chemoLR * 4.0 +
      w[1] * s.lightLR * 4.0 +
      w[2] * s.chemoSum +
      w[3] * 0.22) /
    10;
  const pitchRaw =
    (w[4] * s.chemoUD * 4.0 +
      w[5] * s.lightUD * 4.0 +
      w[6] * (energyNorm - 0.5) +
      w[7] * 0.22) /
    10;
  const thrRaw =
    (w[8] * s.chemoSum * 2.0 +
      w[9] * s.lightSum * 2.0 +
      w[10] * (energyNorm - 0.5) +
      w[11] * (gutNorm - 0.5) +
      w[12] * 0.45 +
      w[13] * abs(s.chemoLR) * 3.0) /
    10;
  return {
    yawCmd: tanh(yawRaw),
    pitchCmd: tanh(pitchRaw),
    throttle: clip(0.5 + 0.5 * tanh(thrRaw), 0.12, 1.0),
  };
}

function wrapAngle(a: number): number {
  while (a > PI) a -= 2 * PI;
  while (a < -PI) a += 2 * PI;
  return a;
}

/** Zero-mean bounded deterministic pseudo-Gaussian receptor noise in ~[-3*sigma, +3*sigma]. */
function receptorNoise(seed: number, tick: number, salt: number, sigma: number): number {
  const r = key(seed ^ 0x9e3779b9, tick, salt);
  // Sum of 3 centered uniform 8-bit draws -> Irwin-Hall approximate Gaussian (std = sqrt(3/12) = 0.5)
  const u1 = ((r & 255) / 255) - 0.5;
  const u2 = (((r >>> 8) & 255) / 255) - 0.5;
  const u3 = (((r >>> 16) & 255) / 255) - 0.5;
  return (u1 + u2 + u3) * 2.0 * sigma;
}

function apportionIntegers(total: number, weights: number[], out: number[], tieOffset: number) {
  const n = weights.length;
  let wSum = 0;
  for (let i = 0; i < n; i++) wSum += weights[i];
  if (total <= 0 || wSum <= 0) {
    for (let i = 0; i < n; i++) out[i] = 0;
    return;
  }
  let used = 0;
  const rem = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const exact = (total * weights[i]) / wSum;
    const fl = floor(exact);
    out[i] = fl;
    rem[i] = exact - fl;
    used += fl;
  }
  let left = total - used;
  while (left > 0) {
    let best = 0;
    let bestRem = -1;
    for (let k = 0; k < n; k++) {
      const i = (k + tieOffset) % n;
      if (rem[i] > bestRem) {
        bestRem = rem[i];
        best = i;
      }
    }
    out[best]++;
    rem[best] = -1;
    left--;
  }
}

export function plume(seed: number, options: PlumeOptions = {}) {
  const mode: PlumeMode = options.mode ?? "evolve";
  const noMutation = options.noMutation ?? false;
  const patchy = mode !== "uniform_world";

  const field = water();
  const sites: Site[] = [];
  const bodies: PlumeBody[] = [];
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

  // Spatial hashes for mouth-contact collision AND sub-cell continuous chemical emitters
  const cellHead = new Int32Array(N);
  let moteNext = new Int32Array(4096);
  const bodyHead = new Int32Array(N);
  let bodyNext = new Int32Array(1024);

  const emHead = new Int32Array(N);
  let emNext = new Int32Array(4096);
  let emX = new Float32Array(4096);
  let emY = new Float32Array(4096);
  let emZ = new Float32Array(4096);
  let emQ = new Float32Array(4096);
  let emCount = 0;

  function ensureEmCap(n: number) {
    if (n <= emNext.length) return;
    const cap = n * 2;
    const grow = (arr: Float32Array) => {
      const a = new Float32Array(cap);
      a.set(arr);
      return a;
    };
    emX = grow(emX);
    emY = grow(emY);
    emZ = grow(emZ);
    emQ = grow(emQ);
    const ni = new Int32Array(cap);
    ni.set(emNext);
    emNext = ni;
  }

  function addEmitter(x: number, y: number, z: number, q: number) {
    if (q <= 0) return;
    ensureEmCap(emCount + 1);
    const cx = clip(floor(x / 512), 0, X - 1);
    const cy = clip(floor(y / 512), 0, Y - 1);
    const cz = clip(floor(z / 512), 0, Z - 1);
    const ci = cx + X * (cz + Z * cy);
    // Downstream advection offset using local cell flow (plumes drift downstream)
    const ex = clip(x + field.u[ci] * 4, 0, W - 1);
    const ey = clip(y + field.v[ci] * 2, 0, H - 1);
    const ez = clip(z + field.w[ci] * 4, 0, L - 1);
    const eci =
      clip(floor(ex / 512), 0, X - 1) +
      X * (clip(floor(ez / 512), 0, Z - 1) + Z * clip(floor(ey / 512), 0, Y - 1));
    const idx = emCount++;
    emX[idx] = ex;
    emY[idx] = ey;
    emZ[idx] = ez;
    emQ[idx] = q;
    emNext[idx] = emHead[eci];
    emHead[eci] = idx;
  }

  function rebuildEmitterField() {
    emHead.fill(-1);
    emCount = 0;
    // Material emitters INCLUDING misleading/inedible sources (spent zero-energy waste & armored living bodies!)
    for (let i = 0; i < snow.length; i++) {
      const p = snow[i];
      const q =
        p.source === "carcass" || p.source === "feed"
          ? 1.0
          : p.energy > 0
            ? 0.45
            : 0.22; // spent zero-energy waste still emits chemical signal (misleading cue)
      addEmitter(p.x, p.y, p.z, q);
    }
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      addEmitter(s.x, s.y, s.z, 0.75 * (s.mass / s.capacity));
    }
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      addEmitter(b.x, b.y, b.z, 0.08 * (b.mass / 10));
    }
  }

  /** Exact additive biweight kernel sum over ALL emitters within R_CHEM (guaranteed 100% inclusion via 3×3×3 512u cells). */
  function sampleChem(px: number, py: number, pz: number): number {
    const cx = clip(floor(px / 512), 0, X - 1);
    const cy = clip(floor(py / 512), 0, Y - 1);
    const cz = clip(floor(pz / 512), 0, Z - 1);
    const x0 = max(0, cx - 1), x1 = min(X - 1, cx + 1);
    const y0 = max(0, cy - 1), y1 = min(Y - 1, cy + 1);
    const z0 = max(0, cz - 1), z1 = min(Z - 1, cz + 1);
    let sum = 0;
    for (let iy = y0; iy <= y1; iy++) {
      for (let iz = z0; iz <= z1; iz++) {
        for (let ix = x0; ix <= x1; ix++) {
          let idx = emHead[ix + X * (iz + Z * iy)];
          while (idx !== -1) {
            const dx = px - emX[idx];
            const dy = py - emY[idx];
            const dz = pz - emZ[idx];
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 < R_CHEM_SQ) {
              const u = 1 - d2 / R_CHEM_SQ;
              sum += emQ[idx] * u * u;
            }
            idx = emNext[idx];
          }
        }
      }
    }
    return sum;
  }

  /** Continuous local irradiance at (px, py, pz) using the EXACT same shaft & shade physics that drives photosynthesis. */
  function sampleIrradiance(
    px: number,
    py: number,
    pz: number,
    sunSurf: number,
    shafts: Array<{ x: number; z: number; sigma: number }>,
    meanRaw: number,
  ): number {
    if (sunSurf <= 0) return 0;
    const mult = patchy ? evalShaftMultiplier(px, pz, shafts, meanRaw) : 1.0;
    const depthFrac = clip((H - py) / H, 0, 1);
    const cx = clip(floor(px / 512), 0, X - 1);
    const cy = clip(floor(py / 512), 0, Y - 1);
    const cz = clip(floor(pz / 512), 0, Z - 1);
    const localShade = field.shade[cx + X * (cz + Z * cy)];
    return sunSurf * mult * exp(-depthFrac * 1.15 - localShade * 0.003);
  }

  function tip(s: Site) {
    s.y = round((s.height * (s.mass + 20)) / (s.capacity + 20));
  }

  // Initialize exact conserved matter pools
  for (let c = 0; c < bedCols; c++) bedSediment[c] = 8;
  for (let y = 0; y < Y; y++) {
    const perCell = y === 0 ? 4 : y === 1 ? 2 : y === 2 ? 2 : 1;
    for (let z = 0; z < Z; z++) {
      for (let x = 0; x < X; x++) nutrient[x + X * (z + Z * y)] = perCell;
    }
  }

  // Patchy benthic gardens (clustered in 3 oasis zones in patchy mode; evenly spread in uniform_world)
  const occupiedCols = new Set<number>();
  for (let row = 0; row < 3 && sites.length < 18; row++) {
    for (let j = 0; j < 10 && sites.length < 18; j++) {
      if (patchy && (j === 3 || j === 4 || j === 7)) continue;
      if (!patchy && (row + j) % 5 === 4) continue;
      const id = ++serial;
      const r = key(seed, 0, id);
      const f = 0.06 + (j + 0.5) * 0.088 + ((r & 31) - 15) / 900;
      const height = (0.16 + (2 - row) * 0.08 + ((r >>> 5) & 31) / 140);
      const x = round(f * W);
      const z = clip(round((0.15 + row * 0.34) * L) + ((r >>> 10) & 511) - 256, 128, L - 128);
      const col = clip(x >> 9, 0, X - 1) + X * clip(z >> 9, 0, Z - 1);
      if (occupiedCols.has(col)) continue;
      occupiedCols.add(col);
      const s: Site = {
        id,
        col,
        x,
        y: 0,
        z,
        height: round(H * min(0.62, height)),
        capacity: 90,
        mass: 58 + ((r >>> 20) % 14),
        energy: 40,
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
    tp = 1.0,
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
      tp,
    });
  }

  const startGenome = options.founderGenome ? clonePlumeGenome(options.founderGenome) : FOUNDER_GENOME;
  for (let k = 0; k < 56; k++) {
    const id = ++serial;
    const r = key(seed, 29, id * 43);
    const gCopy = clonePlumeGenome(startGenome);
    bodies.push({
      id,
      x: clip(round(margin + ((r & 4095) * (W - 2 * margin)) / 4096), margin, W - margin),
      y: clip(round(FLOOR_Y + 60 + (((r >>> 12) & 1023) * (H - 360)) / 1024), FLOOR_Y, H - 160),
      z: clip(round(180 + (((r >>> 22) & 1023) * (L - 360)) / 1024), 140, L - 140),
      parentId: 0,
      founderId: id,
      generation: 0,
      born: 0,
      mass: 8,
      energy: 95,
      gut: [],
      genome: gCopy,
      geom: buildBodyGeometry(gCopy, 8),
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: ((r & 1023) / 1024) * 2 * PI - PI,
      pitch: 0,
      vyaw: 0,
      vpitch: 0,
      cycleTick: (r >>> 10) & 7,
      stroking: false,
      strokeForce: 0,
      normalLoad: 0,
      tractionForce: 0,
      lastPhotons: 0,
      lastSensor: { chemoLR: 0, chemoUD: 0, chemoSum: 0, lightLR: 0, lightUD: 0, lightSum: 0 },
      tp: 1.5,
      cooldown: 0,
      digestTick: (r >>> 14) % DIGESTION_PERIOD,
      lastMeal: -1,
      lastFood: null,
      lastDivide: -1,
      meals: 0,
      offspring: 0,
    });
  }

  for (let j = 0; j < 76; j++) {
    const r = key(seed, 11, serial + 1);
    emit(
      j < 24 ? "carcass" : "waste",
      ((r & 4095) * W) / 4096,
      (((r >>> 12) & 1023) * 600) / 1024,
      (((r >>> 22) & 1023) * L) / 1024,
      j < 24 ? 14 : 10,
      j < 24 ? 4 : 8,
      1.5,
    );
  }

  const TOTAL_MATTER = matter();

  function mutateMix(m: TissueMix, r: number) {
    const pair = T_PAIRS[(r >>> 2) % T_PAIRS.length];
    const fwd = ((r >>> 6) & 1) === 0;
    const d = fwd ? pair[0] : pair[1];
    const rc = fwd ? pair[1] : pair[0];
    if (m[d] > 0 && m[rc] < 8) {
      m[d]--;
      m[rc]++;
    }
  }

  function mutateOne(g: PlumeGenome, r1: number, r2: number, r3: number, r4: number): PlumeGenome {
    const out = clonePlumeGenome(g);
    if (noMutation) return out;
    if ((r1 & 1) === 0) mutateMix(out.ax, r1);
    if ((r2 & 1) === 0) mutateMix(out.lat, r2);
    if ((r3 & 1) === 0) {
      const which = (r3 >>> 2) & 3;
      const stepDir = ((r3 >>> 4) & 1) === 0 ? 1 : -1;
      if (which === 0) { const c = out.budN + stepDir; if (c >= 0 && c <= 4) out.budN = c; }
      else if (which === 1) { const c = out.angle + stepDir; if (c >= 1 && c <= 7) out.angle = c; }
      else if (which === 2) { const c = out.aspect + stepDir; if (c >= 1 && c <= 8) out.aspect = c; }
      else { const c = out.axialBias + stepDir; if (c >= 0 && c <= 7) out.axialBias = c; }
    }
    if (((r3 >>> 8) & 7) === 0) {
      const c = out.duty + (((r3 >>> 11) & 1) === 0 ? 1 : -1);
      if (c >= 1 && c <= 8) out.duty = c;
    }
    if (((r3 >>> 12) & 7) === 0) {
      const c = out.divMass + (((r3 >>> 15) & 1) === 0 ? 2 : -2);
      if (c >= 12 && c <= 22) out.divMass = c;
    }
    if ((r4 & 3) === 0) {
      const c = out.whiskerLen + (((r4 >>> 2) & 1) === 0 ? 1 : -1);
      if (c >= 0 && c <= 5) out.whiskerLen = c;
    }
    if (((r4 >>> 3) & 3) === 0) {
      const c = out.eyeSize + (((r4 >>> 5) & 1) === 0 ? 1 : -1);
      if (c >= 0 && c <= 5) out.eyeSize = c;
    }
    // Mutate 2 policy weights cleanly per birth for crisp sensory selection
    const i1 = (r4 >>> 8) % POLICY_LEN;
    const d1 = ((r4 >>> 14) & 1) === 0 ? 1 : -1;
    out.w[i1] = clip(out.w[i1] + d1 * 2, -15, 15);
    const i2 = (r4 >>> 16) % POLICY_LEN;
    const d2 = ((r4 >>> 22) & 1) === 0 ? 1 : -1;
    out.w[i2] = clip(out.w[i2] + d2, -15, 15);
    return out;
  }

  function sedimentTotal(): number {
    let s = 0;
    for (let i = 0; i < bedCols; i++) s += bedSediment[i];
    return s;
  }
  function nutrientTotal(): number {
    let s = 0;
    for (let i = 0; i < N; i++) s += nutrient[i];
    return s;
  }

  function scatter(x: number, y: number, z: number) {
    const col = clip(x >> 9, 0, X - 1) + X * clip(z >> 9, 0, Z - 1);
    let lifted = 0;
    const avail = min(8, bedSediment[col]);
    for (let k = 0; k < avail; k++) {
      bedSediment[col]--;
      const r = key(seed, t, serial + k * 23);
      emit(
        "feed",
        clip(x + ((r & 255) - 128), 64, W - 64),
        clip(y + (((r >>> 8) & 127) - 64), 120, H - 120),
        clip(z + (((r >>> 16) & 255) - 128), 96, L - 96),
        18,
        2,
        1.0,
      );
      lifted++;
    }
    return lifted;
  }

  function refreshWater() {
    field.drag.fill(0);
    field.shade.fill(0);
    for (const s of sites) {
      const i = cell(s);
      field.shade[i] += s.mass;
      field.drag[i] += s.mass >> 1;
    }
    for (const b of bodies) {
      const shade = round(b.geom.photoAreaTop * 0.4 + b.geom.armorShadeArea * 0.5);
      if (shade > 0) field.shade[cell(b)] += shade;
    }
    currents(field, originTick + t, "ocean");
  }
  refreshWater();

  function stepNutrients() {
    for (let c = 0; c < bedCols; c++) {
      if (bedSediment[c] <= 0) continue;
      if ((key(seed, t, 4099 + c) & 31) < 4) {
        bedSediment[c]--;
        nutrient[c]++;
      }
    }
    nutrientNext.fill(0);
    const Q = 256;
    const dstIdx = [0, 0, 0, 0, 0, 0, 0];
    const wts = [0, 0, 0, 0, 0, 0, 0];
    const alloc = [0, 0, 0, 0, 0, 0, 0];
    for (let y = 0; y < Y; y++) {
      for (let z = 0; z < Z; z++) {
        for (let x = 0; x < X; x++) {
          const i = x + X * (z + Z * y);
          const amt = nutrient[i];
          if (amt <= 0) continue;
          let m = 0, outSum = 0;
          const addNbr = (nx: number, ny: number, nz: number, adv: number, diff: number) => {
            if (nx < 0 || nx >= X || ny < 0 || ny >= Y || nz < 0 || nz >= Z) return;
            const w = diff + max(0, adv);
            if (w <= 0) return;
            dstIdx[m] = nx + X * (nz + Z * ny);
            wts[m] = w;
            outSum += w;
            m++;
          };
          const u = field.u[i], v = field.v[i], wv = field.w[i];
          addNbr(x + 1, y, z, u >> 2, 7);
          addNbr(x - 1, y, z, -u >> 2, 7);
          addNbr(x, y, z + 1, wv >> 2, 7);
          addNbr(x, y, z - 1, -wv >> 2, 7);
          addNbr(x, y + 1, z, (v >> 2) + 8, 7);
          addNbr(x, y - 1, z, -v >> 2, 5);
          dstIdx[m] = i;
          wts[m] = max(32, Q - outSum);
          m++;
          const sliceW = wts.slice(0, m);
          if (amt <= 6) {
            let wSum = 0;
            for (let k = 0; k < m; k++) wSum += sliceW[k];
            for (let uIdx = 0; uIdx < amt; uIdx++) {
              const roll = key(seed, t, i * 31 + uIdx) % wSum;
              let acc = 0, pick = m - 1;
              for (let k = 0; k < m; k++) {
                acc += sliceW[k];
                if (roll < acc) { pick = k; break; }
              }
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

  function stepPhotonsAndAutotrophy(
    sunBase: number,
    shafts: Array<{ x: number; z: number; sigma: number }>,
    meanRaw: number,
  ) {
    const cellBodies: PlumeBody[][] = Array.from({ length: N }, () => []);
    for (const b of bodies) {
      b.lastPhotons = 0;
      cellBodies[cell(b)].push(b);
    }
    const cellSites: Site[][] = Array.from({ length: N }, () => []);
    for (const st of sites) cellSites[cell(st)].push(st);

    for (let z = 0; z < Z; z++) {
      const cz = (z + 0.5) * 512;
      for (let x = 0; x < X; x++) {
        const cx = (x + 0.5) * 512;
        const mult = patchy ? evalShaftMultiplier(cx, cz, shafts, meanRaw) : 1.0;
        let I = max(0, round(sunBase * mult));
        for (let y = Y - 1; y >= 0; y--) {
          const ci = x + X * (z + Z * y);
          if (I <= 0) continue;
          const bs = cellBodies[ci];
          const ss = cellSites[ci];
          const weights: number[] = [8];
          const siteOffset = 1 + bs.length * 2;
          for (let k = 0; k < bs.length; k++) weights.push(max(0, round(bs[k].geom.photoAreaTop * 2.2)));
          for (let k = 0; k < bs.length; k++) weights.push(max(0, round(bs[k].geom.armorShadeArea * 1.4)));
          for (let k = 0; k < ss.length; k++) weights.push(max(1, round(ss[k].mass * 0.48)));

          let A = 0;
          for (let k = 0; k < weights.length; k++) A += weights[k];
          const absorbed = floor((I * A) / (Q_LIGHT + A));
          I -= absorbed;
          if (absorbed <= 0) continue;
          const shares = new Array<number>(weights.length).fill(0);
          apportionIntegers(absorbed, weights, shares, (t + ci) % weights.length);

          for (let k = 0; k < bs.length; k++) {
            const ph = shares[1 + k];
            if (ph <= 0) continue;
            const b = bs[k];
            b.lastPhotons = ph;
            const gain = ph * 0.96; // blind founders survive cleanly while shaft/plume tracking yields big headroom!
            b.energy = min(78 + b.mass * 10, b.energy + gain);
            const alpha = clip(gain / (gain + 35), 0.004, 0.10);
            b.tp = b.tp * (1 - alpha) + 1.0 * alpha;
          }
          for (let k = 0; k < ss.length; k++) {
            const ph = shares[siteOffset + k];
            if (ph > 0) {
              const st = ss[k];
              st.energy = min(130, st.energy + ph * 0.72);
              // Lit plants shed conserved nutritious bloom/feed motes into the plume!
              if (st.mass > BASAL_REFUGE + 18 && st.energy >= 52 && (key(seed, t, st.id * 89) & 63) === 0) {
                st.mass--;
                st.energy -= 20;
                tip(st);
                emit("feed", st.x, min(H - 120, st.y + 40), st.z, 18, 2, 1.0);
              }
            }
          }
        }
      }
    }

    // Shared local dissolved-nutrient uptake (exact conservation)
    for (let ci = 0; ci < N; ci++) {
      let avail = nutrient[ci];
      if (avail <= 0) continue;
      const reqs: Array<{ kind: "body"; b: PlumeBody } | { kind: "site"; s: Site }> = [];
      for (const b of cellBodies[ci]) {
        if (b.mass < 24 && b.energy >= TISSUE_BUILD_COST + 16 && b.geom.photoAreaTop >= 2.2) {
          reqs.push({ kind: "body", b });
        }
      }
      for (const s of cellSites[ci]) {
        if (s.mass < s.capacity && s.energy >= 12) reqs.push({ kind: "site", s });
      }
      if (reqs.length === 0) continue;
      const off = (t + ci) % reqs.length;
      for (let k = 0; k < reqs.length && avail > 0; k++) {
        const r = reqs[(k + off) % reqs.length];
        if (r.kind === "body") {
          r.b.mass++;
          r.b.energy -= TISSUE_BUILD_COST;
          r.b.geom = buildBodyGeometry(r.b.genome, r.b.mass);
          r.b.tp = r.b.tp * 0.88 + 1.0 * 0.12;
          avail--;
        } else {
          r.s.mass++;
          r.s.energy -= 10;
          tip(r.s);
          avail--;
        }
      }
      nutrient[ci] = avail;
    }
  }

  function stepSnow() {
    let kept = 0;
    for (let i = 0; i < snow.length; i++) {
      const p = snow[i];
      const ci = cell(p);
      const drift = p.y > 0 ? 1 : 0;
      p.x = clip(p.x + (drift ? field.u[ci] >> 1 : 0), 0, W - 1);
      p.z = clip(p.z + (drift ? field.w[ci] >> 1 : 0), 0, L - 1);
      const sink = p.source === "carcass" ? 8 : p.source === "feed" ? 4 : 9;
      p.y = clip(p.y + (drift ? round(field.v[ci] / 5) : 0) - sink, 0, H - 1);
      if (p.y === 0) {
        if (p.settled < 0) p.settled = t;
        else if (t - p.settled >= 96) {
          bedSediment[clip(p.x >> 9, 0, X - 1) + X * clip(p.z >> 9, 0, Z - 1)]++;
          continue;
        }
      } else {
        p.settled = -1;
      }
      snow[kept++] = p;
    }
    snow.length = kept;
  }

  function rebuildSpatialHashes() {
    cellHead.fill(-1);
    if (snow.length > moteNext.length) moteNext = new Int32Array(snow.length * 2);
    for (let i = 0; i < snow.length; i++) {
      const ci = cell(snow[i]);
      moteNext[i] = cellHead[ci];
      cellHead[ci] = i;
    }
    bodyHead.fill(-1);
    if (bodies.length > bodyNext.length) bodyNext = new Int32Array(bodies.length * 2);
    for (let i = 0; i < bodies.length; i++) {
      const ci = cell(bodies[i]);
      bodyNext[i] = bodyHead[ci];
      bodyHead[ci] = i;
    }
  }

  function gutTotal(g: PlumeGenome): number { return g.ax.gut + g.lat.gut; }
  function jawTotal(g: PlumeGenome): number { return g.ax.jaw + g.lat.jaw; }
  function gutCapOf(mass: number, g: PlumeGenome): number { return 2 + floor((mass * gutTotal(g)) / 24); }

  /** Strict local mouth-contact feeding (zero target scanning or sensor guidance). */
  function tryMouthContactFeed(b: PlumeBody, mx: number, my: number, mz: number): boolean {
    if (b.cooldown > 0) return false;
    if (b.gut.length >= gutCapOf(b.mass, b.genome)) return false;
    const reach = 74 + b.geom.reach * 1.15;
    const reach2 = reach * reach;
    const jTot = jawTotal(b.genome);
    const jawForce = jTot * jTot * b.geom.jawCrushFactor;
    const mcx = clip(mx >> 9, 0, X - 1);
    const mcy = clip(my >> 9, 0, Y - 1);
    const mcz = clip(mz >> 9, 0, Z - 1);
    const mouthCell = mcx + X * (mcz + Z * mcy);

    // 1. Living body in mouth contact
    if (jawForce >= 12) {
      let bi = bodyHead[mouthCell];
      while (bi !== -1) {
        const prey = bodies[bi];
        if (prey.id !== b.id && prey.mass >= MIN_MASS + 1) {
          const d2 = dist2({ x: mx, y: my, z: mz }, prey);
          if (d2 <= reach2) {
            const pTough = prey.geom.toughness * (1 + prey.mass * 0.08);
            const pBite = clip((jawForce - pTough * 0.48) / (jawForce + pTough * 0.72), 0.06, 0.88);
            b.cooldown = HANDLING_COOLDOWN + 2;
            if ((key(seed, t, b.id * 97 + prey.id) & 1023) < pBite * 1024) {
              prey.mass--;
              prey.geom = buildBodyGeometry(prey.genome, prey.mass);
              b.gut.push({ energy: 15, refractory: 3, origin: "prey", tp: prey.tp });
              b.lastMeal = t;
              b.lastFood = { id: prey.id, x: prey.x, y: prey.y, z: prey.z, origin: "prey" };
              b.meals++;
              totalMeals++;
              predationBites++;
              return true;
            }
            return false;
          }
        }
        bi = bodyNext[bi];
      }
    }

    // 2. Plant canopy tip in mouth contact
    if (jawForce >= 7) {
      for (let i = 0; i < sites.length; i++) {
        const s = sites[i];
        if (s.mass <= BASAL_REFUGE) continue;
        if (dist2({ x: mx, y: my, z: mz }, s) <= reach2) {
          const pShear = clip(jawForce / (jawForce + 18), 0.12, 0.85);
          b.cooldown = HANDLING_COOLDOWN;
          if ((key(seed, t, b.id * 71 + s.id) & 1023) < pShear * 1024) {
            s.mass--;
            tip(s);
            b.gut.push({ energy: 16, refractory: 5, origin: "leaf", tp: 1.0 });
            b.lastMeal = t;
            b.lastFood = { id: s.id, x: s.x, y: s.y, z: s.z, origin: "leaf" };
            b.meals++;
            totalMeals++;
            return true;
          }
          return false;
        }
      }
    }

    // 3. Marine snow / carcass in mouth contact
    let mi = cellHead[mouthCell];
    while (mi !== -1) {
      const m = snow[mi];
      if (m.energy >= 0 && dist2({ x: mx, y: my, z: mz }, m) <= reach2) {
        const pCatch = clip(0.28 + gutTotal(b.genome) * 0.06 + jTot * 0.03, 0.25, 0.9);
        b.cooldown = HANDLING_COOLDOWN - 2;
        if ((key(seed, t, b.id * 53 + m.id) & 1023) < pCatch * 1024) {
          b.gut.push({ energy: m.energy, refractory: m.refractory, origin: "detritus", tp: m.tp });
          b.lastMeal = t;
          b.lastFood = { id: m.id, x: m.x, y: m.y, z: m.z, origin: "detritus" };
          b.meals++;
          totalMeals++;
          m.energy = -1;
          return true;
        }
        return false;
      }
      mi = moteNext[mi];
    }
    return false;
  }

  function digest(b: PlumeBody) {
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
      b.mass++;
      b.energy -= TISSUE_BUILD_COST;
      b.geom = buildBodyGeometry(b.genome, b.mass);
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

    stepNutrients();
    stepPhotonsAndAutotrophy(sunBase, shafts, meanRaw);
    stepSnow();
    rebuildSpatialHashes();
    rebuildEmitterField();

    const nBodies = bodies.length;
    // 1. Sample true body-frame continuous sensors for every body first
    const rawSensors: SensorReading[] = new Array(nBodies);
    for (let i = 0; i < nBodies; i++) {
      const b = bodies[i];
      const cosY = cos(b.yaw), sinY = msin(b.yaw);
      const cosP = cos(b.pitch), sinP = msin(b.pitch);
      const fx = cosP * cosY, fy = sinP, fz = cosP * sinY;
      // Left unit vector in horizontal plane (+yaw direction): (-sinY, cosY)
      const lx = -sinY, lz = cosY;
      const wl = 48 + b.genome.whiskerLen * 34; // 48..218u physical whisker span
      const es = 42 + b.genome.eyeSize * 30; // 42..192u physical eye span
      const cSigma = NOISE_SIGMA / (1 + b.genome.whiskerLen * 0.12);
      const lSigma = NOISE_SIGMA / (1 + b.genome.eyeSize * 0.20);

      // Chemical receptor tips: saturation AFTER superposition, noise BEFORE differencing!
      const satC = (v: number) => v / (v + K_CHEM);
      const cN = satC(sampleChem(b.x + fx * wl, b.y + fy * wl, b.z + fz * wl)) + receptorNoise(seed, t, b.id * 11 + 1, cSigma);
      const cL = satC(sampleChem(b.x + fx * (wl * 0.5) + lx * wl, b.y + fy * (wl * 0.5), b.z + fz * (wl * 0.5) + lz * wl)) + receptorNoise(seed, t, b.id * 11 + 2, cSigma);
      const cR = satC(sampleChem(b.x + fx * (wl * 0.5) - lx * wl, b.y + fy * (wl * 0.5), b.z + fz * (wl * 0.5) - lz * wl)) + receptorNoise(seed, t, b.id * 11 + 3, cSigma);
      const cU = satC(sampleChem(b.x + fx * (wl * 0.5), clip(b.y + wl, 0, H - 1), b.z + fz * (wl * 0.5))) + receptorNoise(seed, t, b.id * 11 + 4, cSigma);
      const cD = satC(sampleChem(b.x + fx * (wl * 0.5), clip(b.y - wl, 0, H - 1), b.z + fz * (wl * 0.5))) + receptorNoise(seed, t, b.id * 11 + 5, cSigma);

      // Continuous irradiance eye tips (same physical field driving photosynthesis!)
      const satL = (v: number) => v / (v + K_LIGHT);
      const lN = satL(sampleIrradiance(b.x + fx * es, b.y + fy * es, b.z + fz * es, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 11 + 6, lSigma);
      const lL = satL(sampleIrradiance(b.x + lx * es, b.y, b.z + lz * es, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 11 + 7, lSigma);
      const lR = satL(sampleIrradiance(b.x - lx * es, b.y, b.z - lz * es, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 11 + 8, lSigma);
      const lU = satL(sampleIrradiance(b.x, clip(b.y + es, 0, H - 1), b.z, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 11 + 9, lSigma);
      const lD = satL(sampleIrradiance(b.x, clip(b.y - es, 0, H - 1), b.z, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 11 + 10, lSigma);

      rawSensors[i] = {
        chemoLR: cL - cR,
        chemoUD: cU - cD,
        chemoSum: clip(cN, 0, 1),
        lightLR: lL - lR,
        lightUD: lU - lD,
        lightSum: clip(lN, 0, 1),
      };
    }

    // 2. Evaluate policy & embodied propulsion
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
      const geom = b.geom;

      // Condition-specific sensor delivery (organ costs/drag are IDENTICAL across all modes!)
      let sens: SensorReading;
      if (mode === "blind_random") {
        sens = { chemoLR: 0, chemoUD: 0, chemoSum: 0, lightLR: 0, lightUD: 0, lightSum: 0 };
      } else if (mode === "replay_shuffled" && nBodies > 1) {
        // Intact multichannel stream from a fixed-stride donor (preserves covariance, marginals & temporal autocorrelation!)
        sens = rawSensors[(i + 13) % nBodies];
      } else {
        sens = rawSensors[i];
      }
      b.lastSensor = sens;

      const eNorm = clip(b.energy / (78 + b.mass * 10), 0, 1);
      const gCap = max(1, gutCapOf(b.mass, b.genome));
      const gNorm = clip(b.gut.length / gCap, 0, 1);
      const { yawCmd, pitchCmd, throttle } = evalPlumePolicy(b.genome.w, sens, eNorm, gNorm);

      // Paid sensory organ upkeep & drag
      const organDrag = 1 + b.genome.whiskerLen * 0.025 + b.genome.eyeSize * 0.015;
      const organMaint = b.genome.whiskerLen * 0.004 + b.genome.eyeSize * 0.004;

      const torqueMax = 0.14 + geom.turnLever * 0.03;
      const yawTorque = yawCmd * torqueMax;
      const pitchTorque = pitchCmd * torqueMax * 0.85;
      const Irot = max(0.8, (geom.rotInertia / 12) * organDrag);
      const newVyaw = (b.vyaw + yawTorque / Irot) * 0.65;
      const newVpitch = (b.vpitch + pitchTorque / Irot) * 0.65;
      const newYaw = wrapAngle(b.yaw + newVyaw);
      const newPitch = clip(b.pitch + newVpitch, -1.0, 1.0);

      const ax = cos(newPitch) * cos(newYaw);
      const ay = msin(newPitch);
      const az = cos(newPitch) * msin(newYaw);

      const mx = clip(round(b.x + ax * (34 + geom.reach * 0.55)), 0, W - 1);
      const my = clip(round(b.y + ay * (34 + geom.reach * 0.55)), 0, H - 1);
      const mz = clip(round(b.z + az * (34 + geom.reach * 0.55)), 0, L - 1);
      tryMouthContactFeed(b, mx, my, mz);

      const ci = cell(b);
      const uCell = field.u[ci] / 5;
      const vCell = field.v[ci] / 5;
      const wCell = field.w[ci] / 5;

      const mEff = max(4, b.mass + b.gut.length * 0.5);
      const stroking = b.cycleTick < b.genome.duty;
      const Tcycle = (38 + geom.thrustLever * 26) * throttle;
      const rawT = stroking ? Tcycle / b.genome.duty : 0;

      const waterDensity = 222 - round((b.y / H) * 78) - round((field.heat[ci] - 180) * 0.14);
      const fBuoy = clip((waterDensity - (geom.netDensity + 3 * b.gut.length)) * 0.78, -58, 58);

      const onBed = b.y <= FLOOR_Y + 6;
      const chi = onBed && fBuoy < 0 ? clip(-fBuoy / 36, 0, 1) : 0;
      const tWater = (1 - chi) * rawT;

      const vxPre = b.vx + (tWater * ax) / mEff;
      const vyPre = b.vy + (tWater * ay + fBuoy) / mEff;
      const vzPre = b.vz + (tWater * az) / mEff;

      const activeDragMult = (stroking ? 2.0 : 1.0) * organDrag;
      const ca = 0.0024 * activeDragMult * geom.frontalDrag;
      const cl = 0.0032 * activeDragMult * geom.lateralDrag;
      const [wx1, wy1, wz1] = applyImplicitQuadDrag(
        vxPre - uCell, vyPre - vCell, vzPre - wCell,
        ax, ay, az,
        ca, cl, mEff,
      );
      let nvx = uCell + wx1;
      let nvy = vCell + wy1;
      let nvz = wCell + wz1;

      let normalLoad = 0;
      let tractionForce = 0;
      if (b.y + nvy <= FLOOR_Y) {
        if (nvy < 0) {
          normalLoad = mEff * (FLOOR_Y - (b.y + nvy));
          nvy = FLOOR_Y - b.y;
        }
        if (normalLoad > 0 && chi > 0) {
          const hNorm = hypot(ax, az);
          if (hNorm > 0.05) {
            const mu = 1.3 + min(0.8, geom.bedContactArea * 0.15);
            const fTrac = min(chi * rawT, mu * normalLoad);
            tractionForce = fTrac;
            nvx += (fTrac * (ax / hNorm)) / mEff;
            nvz += (fTrac * (az / hNorm)) / mEff;
          }
        }
      }

      const speed = hypot(nvx, nvy, nvz);
      if (speed > 62) {
        const sc = 62 / speed;
        nvx *= sc; nvy *= sc; nvz *= sc;
      }

      let nx = b.x + nvx;
      let ny = b.y + nvy;
      let nz = b.z + nvz;
      let finalYaw = newYaw;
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

    const alive: PlumeBody[] = [];
    const newborns: PlumeBody[] = [];

    for (let i = 0; i < nBodies; i++) {
      const b = bodies[i];
      const st = nextState[i];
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
        b.mass--;
        b.energy += CATABOLISM_RETURN;
        nutrient[ci]++;
        massChanged = true;
      }

      if (b.mass < MIN_MASS) {
        deaths++;
        for (let u = 0; u < b.mass; u++) {
          const r = key(seed, t, b.id * 131 + u);
          emit("carcass", b.x + (r & 63) - 32, b.y + ((r >>> 6) & 63) - 32, b.z + ((r >>> 12) & 63) - 32, CARCASS_ENERGY, 5, b.tp);
        }
        for (let u = 0; u < b.gut.length; u++) {
          const item = b.gut[u];
          const r = key(seed, t, b.id * 173 + u);
          emit("carcass", b.x + (r & 63) - 32, b.y + ((r >>> 6) & 63) - 32, b.z + ((r >>> 12) & 63) - 32, item.energy, item.refractory, item.tp);
        }
        b.mass = 0;
        b.gut.length = 0;
        continue;
      }
      if (massChanged) b.geom = buildBodyGeometry(b.genome, b.mass);

      // Conserved clonal split
      if (b.mass >= b.genome.divMass && b.energy >= 26 + b.genome.divMass * 2) {
        const dMass = floor(b.mass / 2);
        const pMass = b.mass - dMass;
        if (dMass >= MIN_MASS && pMass >= MIN_MASS) {
          const eAvail = b.energy - DIV_ENERGY_COST;
          const dE = floor(eAvail / 2);
          b.mass = pMass;
          b.energy = min(78 + pMass * 10, eAvail - dE);
          b.lastDivide = t;
          b.offspring++;
          b.geom = buildBodyGeometry(b.genome, b.mass);

          const r1 = key(seed, t, b.id * 257 + births);
          const r2 = key(seed, t, b.id * 521 + births);
          const r3 = key(seed, t, b.id * 773 + births);
          const r4 = key(seed, t, b.id * 1031 + births);
          const childGenome = mutateOne(b.genome, r1, r2, r3, r4);
          births++;
          const nextGen = b.generation + 1;
          if (nextGen > maxGeneration) maxGeneration = nextGen;
          const ang = ((r1 & 63) / 64) * 2 * PI;
          newborns.push({
            id: ++serial,
            x: clip(round(b.x + cos(ang) * 56), margin, W - margin),
            y: clip(round(b.y + ((r2 & 31) - 15)), FLOOR_Y, H - 160),
            z: clip(round(b.z + msin(ang) * 44), 140, L - 140),
            parentId: b.id,
            founderId: b.founderId,
            generation: nextGen,
            born: t,
            mass: dMass,
            energy: min(78 + dMass * 10, dE),
            gut: [],
            genome: childGenome,
            geom: buildBodyGeometry(childGenome, dMass),
            vx: b.vx, vy: b.vy, vz: b.vz,
            yaw: wrapAngle(b.yaw + 0.5), pitch: b.pitch,
            vyaw: 0, vpitch: 0, cycleTick: r2 & 7,
            stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
            lastPhotons: 0,
            lastSensor: { chemoLR: 0, chemoUD: 0, chemoSum: 0, lightLR: 0, lightUD: 0, lightSum: 0 },
            tp: b.tp,
            cooldown: HANDLING_COOLDOWN, digestTick: r2 % DIGESTION_PERIOD,
            lastMeal: -1, lastFood: null, lastDivide: t, meals: 0, offspring: 0,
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
    for (let i = 0; i < N; i++) {
      if (!Number.isInteger(nutrient[i]) || nutrient[i] < 0) throw Error(`Invalid N at ${i}`);
    }
    if (matter() !== TOTAL_MATTER) {
      throw Error(`Matter imbalance at t=${t}: got ${matter()}, expected ${TOTAL_MATTER}`);
    }
    for (const b of bodies) {
      if (!Number.isInteger(b.mass) || b.mass < MIN_MASS || !validatePlumeGenome(b.genome)) {
        throw Error(`Invalid PlumeBody ${b.id} at t=${t}`);
      }
    }
  }

  return {
    step,
    scatter,
    check,
    matter,
    nutrientTotal,
    sedimentTotal,
    getShafts: () => getLightShafts(t),
    patchy,
    field,
    get nutrient() { return nutrient; },
    sites,
    bodies,
    snow,
    mode,
    sky: () => sky(t + originTick, "ocean"),
    get t() { return t; },
    get births() { return births; },
    get deaths() { return deaths; },
    get predationBites() { return predationBites; },
    get totalMeals() { return totalMeals; },
    get maxGeneration() { return maxGeneration; },
    get totalMatter() { return TOTAL_MATTER; },
  };
}

/**
 * Isolated signed chemotaxis & phototaxis common-garden assay (8 headings × real vs sham + crossed L↔R check).
 * Runs one frozen genome with exact body-frame receptors, noise, embodied torque/drag, zero oracle!
 */
export function assaySignedOrientation(
  genome: PlumeGenome,
  kind: "chemo" | "light",
  crossedLR: boolean,
  assaySeed: number,
): { approach: number; contactRate: number } {
  const geom = buildBodyGeometry(genome, 10);
  const organDrag = 1 + genome.whiskerLen * 0.04 + genome.eyeSize * 0.02;
  const wl = 48 + genome.whiskerLen * 34;
  const es = 42 + genome.eyeSize * 30;
  const cSigma = NOISE_SIGMA / (1 + genome.whiskerLen * 0.12);
  const lSigma = NOISE_SIGMA / (1 + genome.eyeSize * 0.20);
  const targetX = W * 0.5;
  const targetY = H * 0.5;
  const targetZ = L * 0.5;
  const startDist = kind === "chemo" ? 310 : 520;
  const steps = 110;
  const reach = 74 + geom.reach * 1.15;

  function runOne(headingIdx: number, realEmitter: boolean): { fracClose: number; contacted: boolean } {
    const startAng = (2 * PI * headingIdx) / 8;
    // Place organism at startDist from target, facing tangent/away/toward across 8 headings
    let x = targetX + cos(startAng) * startDist;
    let y = targetY;
    let z = targetZ + msin(startAng) * startDist;
    let yaw = wrapAngle(startAng + (headingIdx % 2 === 0 ? 0.0 : PI * 0.5)); // half facing away, half perpendicular
    let pitch = 0, vx = 0, vy = 0, vz = 0, vyaw = 0, vpitch = 0;
    let minD = startDist;
    let contacted = false;
    const inv2s2 = 1 / (2 * SHAFT_SIGMA * SHAFT_SIGMA);

    const evalC = (px: number, py: number, pz: number) => {
      if (!realEmitter || kind !== "chemo") return 0;
      const dx = px - targetX, dy = py - targetY, dz = pz - targetZ;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= R_CHEM_SQ) return 0;
      const u = 1 - d2 / R_CHEM_SQ;
      return 1.2 * u * u;
    };
    const evalL = (px: number, pz: number) => {
      if (kind !== "light") return 110;
      if (!realEmitter) return 110;
      const dx = px - targetX, dz = pz - targetZ;
      return 50 + 240 * exp(-(dx * dx + dz * dz) * inv2s2);
    };

    for (let tk = 0; tk < steps; tk++) {
      const cosY = cos(yaw), sinY = msin(yaw);
      const cosP = cos(pitch), sinP = msin(pitch);
      const fx = cosP * cosY, fy = sinP, fz = cosP * sinY;
      const lx = -sinY, lz = cosY;

      const satC = (v: number) => v / (v + K_CHEM);
      const satL = (v: number) => v / (v + K_LIGHT);
      const salt = headingIdx * 997 + (realEmitter ? 17 : 53);

      const cN = satC(evalC(x + fx * wl, y + fy * wl, z + fz * wl)) + receptorNoise(assaySeed, tk, salt + 1, cSigma);
      const cL = satC(evalC(x + fx * (wl * 0.5) + lx * wl, y + fy * (wl * 0.5), z + fz * (wl * 0.5) + lz * wl)) + receptorNoise(assaySeed, tk, salt + 2, cSigma);
      const cR = satC(evalC(x + fx * (wl * 0.5) - lx * wl, y + fy * (wl * 0.5), z + fz * (wl * 0.5) - lz * wl)) + receptorNoise(assaySeed, tk, salt + 3, cSigma);
      const cU = satC(evalC(x + fx * (wl * 0.5), y + wl, z + fz * (wl * 0.5))) + receptorNoise(assaySeed, tk, salt + 4, cSigma);
      const cD = satC(evalC(x + fx * (wl * 0.5), y - wl, z + fz * (wl * 0.5))) + receptorNoise(assaySeed, tk, salt + 5, cSigma);

      const lN = satL(evalL(x + fx * es, z + fz * es)) + receptorNoise(assaySeed, tk, salt + 6, lSigma);
      const lL = satL(evalL(x + lx * es, z + lz * es)) + receptorNoise(assaySeed, tk, salt + 7, lSigma);
      const lR = satL(evalL(x - lx * es, z - lz * es)) + receptorNoise(assaySeed, tk, salt + 8, lSigma);

      const signLR = crossedLR ? -1 : 1;
      const sens: SensorReading = {
        chemoLR: (cL - cR) * signLR,
        chemoUD: cU - cD,
        chemoSum: clip(cN, 0, 1),
        lightLR: (lL - lR) * signLR,
        lightUD: 0,
        lightSum: clip(lN, 0, 1),
      };
      const { yawCmd, pitchCmd, throttle } = evalPlumePolicy(genome.w, sens, 0.5, 0.25);

      const torqueMax = 0.14 + geom.turnLever * 0.03;
      const Irot = max(0.8, (geom.rotInertia / 12) * organDrag);
      vyaw = (vyaw + (yawCmd * torqueMax) / Irot) * 0.65;
      vpitch = (vpitch + (pitchCmd * torqueMax * 0.85) / Irot) * 0.65;
      yaw = wrapAngle(yaw + vyaw);
      pitch = clip(pitch + vpitch, -1.0, 1.0);

      const ax = cos(pitch) * cos(yaw), ay = msin(pitch), az = cos(pitch) * msin(yaw);
      const mEff = 10;
      const stroking = (tk & 7) < genome.duty;
      const rawT = stroking ? ((38 + geom.thrustLever * 26) * throttle) / genome.duty : 0;
      const activeDragMult = (stroking ? 2.0 : 1.0) * organDrag;
      const [dvx, dvy, dvz] = applyImplicitQuadDrag(
        vx + (rawT * ax) / mEff,
        vy + (rawT * ay) / mEff,
        vz + (rawT * az) / mEff,
        ax, ay, az,
        0.0024 * activeDragMult * geom.frontalDrag,
        0.0032 * activeDragMult * geom.lateralDrag,
        mEff,
      );
      vx = dvx; vy = dvy; vz = dvz;
      x += vx; y += vy; z += vz;
      const d = kind === "chemo" ? hypot(x - targetX, y - targetY, z - targetZ) : hypot(x - targetX, z - targetZ);
      if (d < minD) minD = d;
      if (d <= reach) contacted = true;
    }
    const endD = kind === "chemo" ? hypot(x - targetX, y - targetY, z - targetZ) : hypot(x - targetX, z - targetZ);
    return { fracClose: (startDist - endD) / startDist, contacted };
  }

  let diffSum = 0;
  let contacts = 0;
  for (let hIdx = 0; hIdx < 8; hIdx++) {
    const rReal = runOne(hIdx, true);
    const rSham = runOne(hIdx, false);
    diffSum += rReal.fracClose - rSham.fracClose;
    if (rReal.contacted) contacts++;
  }
  return { approach: diffSum / 8, contactRate: contacts / 8 };
}

export type Plume = ReturnType<typeof plume>;
export { DAY, H, L, W };
