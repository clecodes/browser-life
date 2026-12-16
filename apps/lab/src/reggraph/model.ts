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

export type RegGraphMode = "evolve" | "cue_scrambled" | "constitutive_only" | "neutral_edges";
export type MoteSource = "waste" | "carcass" | "feed";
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
export const MAX_EDGES = 6;
export const C_EDGE_UPKEEP = 0.005;
export const EDGE_ENERGY_FLOOR = 8.0;

/** Cis-regulatory edge: maps local cue (0=light, 1=nutrient, 2=energy, 3=bed) -> zero-sum transfer on pair (0=PM, 1=PG, 2=MG). */
export interface RegEdge {
  cue: 0 | 1 | 2 | 3;
  thresh: number; // 1..7
  pair: 0 | 1 | 2; // 0: P<->M, 1: P<->G, 2: M<->G
  weight: -2 | -1 | 1 | 2;
}

export interface RegGraphGenome extends MorphGenome {
  baseShares: [number, number, number]; // [P, M, G], each 0..4, sum === 8
  edges: RegEdge[]; // length 0..6
  whiskerLen: number;
  eyeSize: number;
  w: number[];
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

export interface RegGraphBody extends Point {
  id: number;
  parentId: number;
  founderId: number;
  generation: number;
  born: number;
  groupTag: number; // 0 or 1 for frozen competition assay only (never read by physics!)
  mass: number;
  energy: number;
  gut: GutItem[];
  genome: RegGraphGenome;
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
  shares: [number, number, number]; // current expressed [P, M, G], sum === 8
  paidEdges: number;
  scrambleLag: number;
  edgeFireCount: number[]; // firing counts over recent window
  edgeEvalTicks: number;
  sumShareP: number;
  sumShareM: number;
  sumShareG: number;
  shareSamples: number;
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

export interface RegGraphOptions {
  mode?: RegGraphMode;
  noMutation?: boolean;
  neutralSalt?: number; // For testing bit-for-bit physical isolation of neutral_edges!
  customFounders?: Array<{ genome: RegGraphGenome; groupTag: number }>;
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
const EDGE_PAIRS: ReadonlyArray<readonly [0 | 1 | 2, 0 | 1 | 2]> = [
  [0, 1], // PM
  [0, 2], // PG
  [1, 2], // MG
];

export const FOUNDER_REGGRAPH_GENOME: RegGraphGenome = {
  budN: 2,
  angle: 4,
  aspect: 4,
  axialBias: 3,
  ax: { photo: 3, jaw: 1, gut: 1, fin: 2, vac: 1 },
  lat: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
  duty: 5,
  divMass: 10,
  baseShares: [3, 3, 2],
  edges: [],
  whiskerLen: 2,
  eyeSize: 1,
  w: makeFounderPolicy(),
};

export function cloneRegGraphGenome(g: RegGraphGenome): RegGraphGenome {
  return {
    ...g,
    ax: { ...g.ax },
    lat: { ...g.lat },
    baseShares: [g.baseShares[0], g.baseShares[1], g.baseShares[2]],
    edges: g.edges.map((e) => ({ ...e })),
    w: [...g.w],
  };
}

export function gutCapOf(mass: number, g: RegGraphGenome): number {
  if (mass < MIN_MASS) return 0;
  return 2 + floor((mass * (g.ax.gut + g.lat.gut)) / 8);
}

export function validateRegGraphGenome(g: RegGraphGenome): boolean {
  const okMix = (m: TissueMix) =>
    Number.isInteger(m.photo) && Number.isInteger(m.jaw) && Number.isInteger(m.gut) &&
    Number.isInteger(m.fin) && Number.isInteger(m.vac) &&
    m.photo >= 0 && m.jaw >= 0 && m.gut >= 0 && m.fin >= 0 && m.vac >= 0 && mixSum(m) === 8;
  if (!okMix(g.ax) || !okMix(g.lat) || g.w.length !== POLICY_LEN) return false;
  for (let i = 0; i < POLICY_LEN; i++) if (!Number.isInteger(g.w[i]) || g.w[i] < -15 || g.w[i] > 15) return false;
  const [bP, bM, bG] = g.baseShares;
  if (!Number.isInteger(bP) || !Number.isInteger(bM) || !Number.isInteger(bG)) return false;
  if (bP < 0 || bP > 4 || bM < 0 || bM > 4 || bG < 0 || bG > 4 || bP + bM + bG !== 8) return false;
  if (g.edges.length > MAX_EDGES) return false;
  for (const e of g.edges) {
    if (e.cue < 0 || e.cue > 3 || !Number.isInteger(e.cue)) return false;
    if (e.thresh < 1 || e.thresh > 7 || !Number.isInteger(e.thresh)) return false;
    if (e.pair < 0 || e.pair > 2 || !Number.isInteger(e.pair)) return false;
    if (e.weight !== -2 && e.weight !== -1 && e.weight !== 1 && e.weight !== 2) return false;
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

/** Pure zero-sum cis-regulatory evaluator. Preserves sP + sM + sG === 8 and 0 <= s_k <= 4 identically! */
export function evaluateRegNetwork(
  baseShares: readonly [number, number, number],
  edges: ReadonlyArray<RegEdge>,
  paidCount: number,
  cues: readonly [number, number, number, number],
): { shares: [number, number, number]; fired: boolean[] } {
  const s: [number, number, number] = [baseShares[0], baseShares[1], baseShares[2]];
  const fired: boolean[] = new Array(edges.length).fill(false);
  const n = min(paidCount, edges.length);
  for (let i = 0; i < n; i++) {
    const e = edges[i];
    if (cues[e.cue] >= e.thresh) {
      fired[i] = true;
      const [a, b] = EDGE_PAIRS[e.pair];
      if (e.weight > 0) {
        const delta = min(e.weight, 4 - s[a], s[b]);
        s[a] += delta; s[b] -= delta;
      } else {
        const delta = min(-e.weight, s[a], 4 - s[b]);
        s[a] -= delta; s[b] += delta;
      }
    }
  }
  return { shares: s, fired };
}

/** Fixed-probe plasticity Π = max(Δexpr_light, Δexpr_bed) and bright-light photosynthesis shift ΔP_light. */
export function probeGenomePlasticity(g: RegGraphGenome) {
  const n = g.edges.length;
  const dark = evaluateRegNetwork(g.baseShares, g.edges, n, [0, 3, 4, 0]).shares;
  const bright = evaluateRegNetwork(g.baseShares, g.edges, n, [7, 3, 4, 0]).shares;
  const waterMid = evaluateRegNetwork(g.baseShares, g.edges, n, [3, 3, 4, 0]).shares;
  const onBed = evaluateRegNetwork(g.baseShares, g.edges, n, [3, 3, 4, 7]).shares;
  const dLight = 0.5 * (abs(bright[0] - dark[0]) + abs(bright[1] - dark[1]) + abs(bright[2] - dark[2]));
  const dBed = 0.5 * (abs(onBed[0] - waterMid[0]) + abs(onBed[1] - waterMid[1]) + abs(onBed[2] - waterMid[2]));
  return {
    plasticityPi: max(dLight, dBed),
    deltaPLight: bright[0] - dark[0],
    deltaLight: dLight,
    deltaBed: dBed,
  };
}

/** Rounds a body's time-average shares to exact integer shares in 0..4 summing to 8. */
export function roundSharesToBudget(pAvg: number, mAvg: number, gAvg: number): [number, number, number] {
  const vals = [clip(pAvg, 0, 4), clip(mAvg, 0, 4), clip(gAvg, 0, 4)];
  const out: [number, number, number] = [floor(vals[0]), floor(vals[1]), floor(vals[2])];
  let sum = out[0] + out[1] + out[2];
  const rem = [vals[0] - out[0], vals[1] - out[1], vals[2] - out[2]];
  while (sum < 8) {
    let best = -1, bestR = -1;
    for (let k = 0; k < 3; k++) if (out[k] < 4 && rem[k] > bestR) { bestR = rem[k]; best = k; }
    if (best < 0) break;
    out[best]++; rem[best] = -1; sum++;
  }
  while (sum > 8) {
    let best = -1, bestR = 2;
    for (let k = 0; k < 3; k++) if (out[k] > 0 && rem[k] < bestR) { bestR = rem[k]; best = k; }
    if (best < 0) break;
    out[best]--; rem[best] = 2; sum--;
  }
  return out;
}

function makeRandomEdge(r: number, unitWeightOnly: boolean): RegEdge {
  const cue = (r & 3) as 0 | 1 | 2 | 3;
  const thresh = 1 + ((r >>> 2) % 7);
  const pair = ((r >>> 6) % 3) as 0 | 1 | 2;
  const sign = ((r >>> 8) & 1) === 0 ? 1 : -1;
  const mag = unitWeightOnly ? 1 : (((r >>> 9) & 1) === 0 ? 1 : 2);
  return { cue, thresh, pair, weight: (sign * mag) as -2 | -1 | 1 | 2 };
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

export function reggraph(seed: number, options: RegGraphOptions = {}) {
  const mode: RegGraphMode = options.mode ?? "evolve";
  const noMutation = options.noMutation ?? false;
  const neutralSalt = options.neutralSalt ?? 0x34a771;
  const cueScrambled = mode === "cue_scrambled";
  const constitutiveOnly = mode === "constitutive_only";
  const neutralEdges = mode === "neutral_edges";
  const regActive = mode === "evolve" || mode === "cue_scrambled";

  const field = water();
  const sites: Site[] = [];
  const bodies: RegGraphBody[] = [];
  const snow: Mote[] = [];

  let nutrient = new Int32Array(N);
  let nutrientNext = new Int32Array(N);
  const bedCols = X * Z;
  const bedSediment = new Int32Array(bedCols);

  // 960-tick whole-vector cue history ring buffer (one representative population sample per tick)
  const CUE_HIST_LEN = 960;
  const cueHist = new Uint8Array(CUE_HIST_LEN * 4);
  for (let i = 0; i < CUE_HIST_LEN; i++) {
    const r = key(seed, 34001, i);
    cueHist[i * 4 + 0] = r & 7;
    cueHist[i * 4 + 1] = (r >>> 3) & 7;
    cueHist[i * 4 + 2] = (r >>> 6) & 7;
    cueHist[i * 4 + 3] = ((r >>> 9) & 3) === 0 ? 7 : 0;
  }

  let t = 0;
  let serial = 0;
  let births = 0;
  let deaths = 0;
  let regUpkeepDissipated = 0;
  let regEdgesDenied = 0;
  let totalMeals = 0;
  let maxGeneration = 0;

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
  function gutTotal(g: RegGraphGenome): number { return g.ax.gut + g.lat.gut; }
  function jawTotal(g: RegGraphGenome): number { return g.ax.jaw + g.lat.jaw; }
  function maxEnergyOf(mass: number): number { return 64 + mass * 12; }

  function expelExcessGut(b: RegGraphBody) {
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
    const perCell = y === 0 ? 5 : y === 1 ? 2 : y === 2 ? 1 : 1; // strong benthic N vs surface light gradient!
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

  const nFounders = options.customFounders ? options.customFounders.length : 64;
  for (let k = 0; k < nFounders; k++) {
    const id = ++serial, r = key(seed, 29, id * 43);
    let gCopy: RegGraphGenome;
    let groupTag = 0;
    if (options.customFounders) {
      gCopy = cloneRegGraphGenome(options.customFounders[k].genome);
      groupTag = options.customFounders[k].groupTag;
    } else {
      gCopy = cloneRegGraphGenome(FOUNDER_REGGRAPH_GENOME);
      if (!constitutiveOnly) {
        const salt = neutralEdges ? seed ^ neutralSalt : seed;
        gCopy.edges = [
          makeRandomEdge(key(salt, 3401, id * 17), true),
          makeRandomEdge(key(salt, 3402, id * 31), true),
        ];
      }
    }
    const initMass = 6;
    bodies.push({
      id,
      x: clip(round(margin + ((r & 4095) * (W - 2 * margin)) / 4096), margin, W - margin),
      y: clip(round(FLOOR_Y + 60 + (((r >>> 12) & 1023) * (H - 360)) / 1024), FLOOR_Y, H - 160),
      z: clip(round(180 + (((r >>> 22) & 1023) * (L - 360)) / 1024), 140, L - 140),
      parentId: 0, founderId: id, generation: 0, born: 0, groupTag,
      mass: initMass, energy: 75, gut: [], genome: gCopy, geom: buildBodyGeometry(gCopy, initMass),
      vx: 0, vy: 0, vz: 0, yaw: ((r & 1023) / 1024) * 2 * PI - PI, pitch: 0, vyaw: 0, vpitch: 0,
      cycleTick: (r >>> 10) & 7, stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
      shares: [gCopy.baseShares[0], gCopy.baseShares[1], gCopy.baseShares[2]],
      paidEdges: 0,
      scrambleLag: 1 + (key(seed, 3499, id) % (CUE_HIST_LEN - 1)),
      edgeFireCount: new Array(gCopy.edges.length).fill(0),
      edgeEvalTicks: 0,
      sumShareP: 0, sumShareM: 0, sumShareG: 0, shareSamples: 0,
      lastPhotons: 0, tp: 1.5, cooldown: 0, digestTick: (r >>> 14) % DIGESTION_PERIOD,
      lastMeal: -1, lastFood: null, lastDivide: -1, meals: 0, offspring: 0,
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

  function mutateOne(g: RegGraphGenome, r1: number, r2: number, r3: number, r4: number, rReg: number): RegGraphGenome {
    const out = cloneRegGraphGenome(g);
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
    const d1 = ((r4 >>> 19) & 1) === 0 ? 1 : -1;
    out.w[i1] = clip(out.w[i1] + d1 * 2, -15, 15);

    // Constitutive baseShares zero-sum mutation (identical across all 4 arms!)
    if (((r4 >>> 21) & 3) === 0) {
      const pIdx = ((r4 >>> 23) % 3);
      const [a, b] = EDGE_PAIRS[pIdx];
      const fwd = ((r4 >>> 25) & 1) === 0;
      const src = fwd ? a : b, dst = fwd ? b : a;
      if (out.baseShares[src] > 0 && out.baseShares[dst] < 4) {
        out.baseShares[src]--;
        out.baseShares[dst]++;
      }
    }

    // Dedicated domain-separated regulatory edge mutation stream (never alters base-genome RNG!)
    if (!constitutiveOnly) {
      if ((rReg % 10) === 0 && out.edges.length < MAX_EDGES) {
        out.edges.push(makeRandomEdge(rReg >>> 4, false));
      } else if (((rReg >>> 10) % 10) === 0 && out.edges.length > 0) {
        const delIdx = (rReg >>> 14) % out.edges.length;
        out.edges.splice(delIdx, 1);
      }
      if (((rReg >>> 18) & 1) === 0 && out.edges.length > 0) {
        const idx = (rReg >>> 19) % out.edges.length;
        const e = out.edges[idx];
        const fieldPick = (rReg >>> 22) & 3;
        const dir = ((rReg >>> 24) & 1) === 0 ? 1 : -1;
        if (fieldPick === 0) {
          const weights: ReadonlyArray<-2 | -1 | 1 | 2> = [-2, -1, 1, 2];
          const cur = weights.indexOf(e.weight);
          e.weight = weights[clip(cur + dir, 0, 3)];
        } else if (fieldPick === 1) {
          e.thresh = clip(e.thresh + dir, 1, 7);
        } else if (fieldPick === 2) {
          e.cue = ((e.cue + (dir > 0 ? 1 : 3)) & 3) as 0 | 1 | 2 | 3;
        } else {
          e.pair = ((e.pair + (dir > 0 ? 1 : 2)) % 3) as 0 | 1 | 2;
        }
      }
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

  /** Step 0: Sequential pre-evaluation regulatory edge payment & expression update. */
  function resolveRegulation(sunBase: number, shafts: Array<{ x: number; z: number; sigma: number }>, meanRaw: number) {
    const satL = (v: number) => v / (v + K_LIGHT);
    const nB = bodies.length;
    // Record one whole-vector cue sample from a seeded living body into the 960-tick ring buffer
    if (nB > 0) {
      const donorIdx = key(seed, t, 34091) % nB;
      const d = bodies[donorIdx];
      const lSum = clip(satL(sampleIrradiance(d.x, d.y, d.z, sunBase, shafts, meanRaw)), 0, 1);
      const slot = (t % CUE_HIST_LEN) * 4;
      cueHist[slot + 0] = min(7, floor(8 * lSum));
      cueHist[slot + 1] = min(7, nutrient[cell(d)]);
      cueHist[slot + 2] = min(7, floor(8 * clip(d.energy / maxEnergyOf(d.mass), 0, 1)));
      cueHist[slot + 3] = d.y <= FLOOR_Y + 8 ? 7 : 0;
    }

    for (let i = 0; i < nB; i++) {
      const b = bodies[i];
      if (!regActive) {
        // constitutive_only & neutral_edges: zero regulatory upkeep, base shares always expressed!
        b.paidEdges = 0;
        b.shares = [b.genome.baseShares[0], b.genome.baseShares[1], b.genome.baseShares[2]];
        if (neutralEdges && b.genome.edges.length > 0) {
          // Offline diagnostic only (never affects physics or RNG!)
          const lSum = clip(satL(sampleIrradiance(b.x, b.y, b.z, sunBase, shafts, meanRaw)), 0, 1);
          const ownCues: [number, number, number, number] = [
            min(7, floor(8 * lSum)),
            min(7, nutrient[cell(b)]),
            min(7, floor(8 * clip(b.energy / maxEnergyOf(b.mass), 0, 1))),
            b.y <= FLOOR_Y + 8 ? 7 : 0,
          ];
          const res = evaluateRegNetwork(b.genome.baseShares, b.genome.edges, b.genome.edges.length, ownCues);
          for (let e = 0; e < res.fired.length; e++) if (res.fired[e]) b.edgeFireCount[e]++;
          b.edgeEvalTicks++;
        }
        b.sumShareP += b.shares[0]; b.sumShareM += b.shares[1]; b.sumShareG += b.shares[2]; b.shareSamples++;
        continue;
      }

      // Exact nano-unit pre-evaluation payment on recipient's OWN energy (avoids sequential IEEE-754 underpayment!)
      const maxAffordable = floor(max(0, round((b.energy - EDGE_ENERGY_FLOOR) * 1e9)) / round(C_EDGE_UPKEEP * 1e9));
      const paid = min(b.genome.edges.length, maxAffordable);
      if (paid > 0) {
        const totalCost = paid * C_EDGE_UPKEEP;
        b.energy = max(EDGE_ENERGY_FLOOR, b.energy - totalCost);
        regUpkeepDissipated += totalCost;
      }
      if (paid < b.genome.edges.length) {
        regEdgesDenied += b.genome.edges.length - paid;
      }
      b.paidEdges = paid;

      let cues: [number, number, number, number];
      if (cueScrambled) {
        if ((t % 48) === 0) b.scrambleLag = 1 + (key(seed, t, b.id * 97 + 3403) % (CUE_HIST_LEN - 1));
        const slot = ((t - b.scrambleLag + CUE_HIST_LEN * 10) % CUE_HIST_LEN) * 4;
        cues = [cueHist[slot], cueHist[slot + 1], cueHist[slot + 2], cueHist[slot + 3]];
      } else {
        const lSum = clip(satL(sampleIrradiance(b.x, b.y, b.z, sunBase, shafts, meanRaw)), 0, 1);
        cues = [
          min(7, floor(8 * lSum)),
          min(7, nutrient[cell(b)]),
          min(7, floor(8 * clip(b.energy / maxEnergyOf(b.mass), 0, 1))),
          b.y <= FLOOR_Y + 8 ? 7 : 0,
        ];
      }

      const res = evaluateRegNetwork(b.genome.baseShares, b.genome.edges, paid, cues);
      b.shares = res.shares;
      for (let e = 0; e < paid; e++) if (res.fired[e]) b.edgeFireCount[e]++;
      b.edgeEvalTicks++;
      b.sumShareP += b.shares[0]; b.sumShareM += b.shares[1]; b.sumShareG += b.shares[2]; b.shareSamples++;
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
    const cellBodies: RegGraphBody[][] = Array.from({ length: N }, () => []);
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
          // P-share scales exposed photosynthetic area (0..1 of built tissue; unabsorbed light continues downward!)
          for (let k = 0; k < bs.length; k++) weights.push(max(0, round(bs[k].geom.photoAreaTop * (bs[k].shares[0] / 4) * 2.2)));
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

    for (let ci = 0; ci < N; ci++) {
      let avail = nutrient[ci]; if (avail <= 0) continue;
      const reqs: Array<{ kind: "body"; b: RegGraphBody } | { kind: "site"; s: Site }> = [];
      for (const b of cellBodies[ci]) {
        // G-share gates somatic growth!
        const gGate = (key(seed, t, b.id * 59) & 3) < b.shares[2];
        if (gGate && b.mass < MAX_MASS && b.energy >= TISSUE_BUILD_COST + 10 && b.geom.photoAreaTop >= 1.5) reqs.push({ kind: "body", b });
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

  function tryMouthContactFeed(b: RegGraphBody, mx: number, my: number, mz: number): boolean {
    // M-share gates mouth foraging attempts!
    if ((key(seed, t, b.id * 41) & 3) >= b.shares[1]) return false;
    const cap = gutCapOf(b.mass, b.genome);
    if (b.cooldown > 0 || b.gut.length >= cap) return false;
    const reach = 74 + b.geom.reach * 1.1;
    const reach2 = reach * reach;
    const jTot = jawTotal(b.genome);
    const jawForce = jTot * jTot * b.geom.jawCrushFactor;
    const mouthCell = clip(mx >> 9, 0, X - 1) + X * (clip(mz >> 9, 0, Z - 1) + Z * clip(my >> 9, 0, Y - 1));

    if (jawForce >= 7) {
      let bi = bodyHead[mouthCell];
      while (bi !== -1) {
        const prey = bodies[bi];
        if (prey.id !== b.id && prey.mass >= MIN_MASS && dist2({ x: mx, y: my, z: mz }, prey) <= reach2) {
          const pTough = prey.geom.toughness * (1 + prey.mass * 0.04);
          const pBite = clip((jawForce - pTough * 0.35) / (jawForce + pTough * 0.55), 0.14, 0.88);
          b.cooldown = HANDLING_COOLDOWN + 1;
          if ((key(seed, t, b.id * 97 + prey.id) & 1023) < pBite * 1024) {
            prey.mass--;
            if (prey.mass >= MIN_MASS) {
              prey.geom = buildBodyGeometry(prey.genome, prey.mass);
              expelExcessGut(prey);
            } else {
              while (prey.gut.length > 0) {
                const gi = prey.gut.pop()!;
                snow.push({ id: ++serial, source: "carcass", born: t, settled: -1, x: prey.x, y: prey.y, z: prey.z, energy: gi.energy, refractory: gi.refractory, tp: gi.tp });
              }
              prey.mass = 0;
            }
            b.gut.push({ energy: 17, refractory: 3, origin: "prey", tp: prey.tp });
            b.lastMeal = t; b.lastFood = { id: prey.id, x: prey.x, y: prey.y, z: prey.z, origin: "prey" };
            b.meals++; totalMeals++;
            return true;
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

  function digest(b: RegGraphBody) {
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
    const gGate = (key(seed, t, b.id * 67) & 3) < b.shares[2];
    if (gGate && b.mass < MAX_MASS && gain >= 4 && b.energy >= TISSUE_BUILD_COST + 10) {
      b.mass++; b.energy -= TISSUE_BUILD_COST; b.geom = buildBodyGeometry(b.genome, b.mass);
    } else nutrient[cell(b)]++;
  }

  function step() {
    t++;
    if ((t & 7) === 0) refreshWater();
    const sSky = sky(t + originTick, "ocean");
    const sunBase = max(0, round(sSky.sun * 0.45));
    const { shafts, meanRaw } = computeShaftNormalization(t);

    // Step 0: Resolve regulatory edge upkeep & expressed (P, M, G) BEFORE photosynthesis/foraging/growth!
    resolveRegulation(sunBase, shafts, meanRaw);
    stepNutrients();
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

    const alive: RegGraphBody[] = [];
    const newborns: RegGraphBody[] = [];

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
          const regSeed = neutralEdges ? seed ^ neutralSalt : seed;
          const rReg = key(regSeed, t, b.id * 3467 + births);
          const childGenome = mutateOne(b.genome, r1, r2, r3, r4, rReg);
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
            parentId: b.id, founderId: b.founderId, generation: nextGen, born: t, groupTag: b.groupTag,
            mass: dMass, energy: min(maxEnergyOf(dMass), dE), gut: childGut,
            genome: childGenome, geom: buildBodyGeometry(childGenome, dMass),
            vx: b.vx, vy: b.vy, vz: b.vz, yaw: wrapAngle(b.yaw + 0.5), pitch: b.pitch,
            vyaw: 0, vpitch: 0, cycleTick: r2 & 7,
            stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
            shares: [childGenome.baseShares[0], childGenome.baseShares[1], childGenome.baseShares[2]],
            paidEdges: 0,
            scrambleLag: 1 + (key(seed, t, childId * 97 + 3403) % (CUE_HIST_LEN - 1)),
            edgeFireCount: new Array(childGenome.edges.length).fill(0),
            edgeEvalTicks: 0,
            sumShareP: 0, sumShareM: 0, sumShareG: 0, shareSamples: 0,
            lastPhotons: 0, tp: b.tp, cooldown: HANDLING_COOLDOWN, digestTick: r2 % DIGESTION_PERIOD,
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

  function summarizePop() {
    const n = bodies.length;
    if (n === 0) return { meanL: 0, meanA: 0, meanF: 0, meanPi: 0, meanDeltaPLight: 0, meanP: 0, meanM: 0, meanG: 0 };
    let sumL = 0, sumA = 0, sumF = 0, sumPi = 0, sumDPL = 0, sumP = 0, sumM = 0, sumG = 0;
    for (const b of bodies) {
      sumL += b.genome.edges.length;
      sumA += b.paidEdges;
      let fCount = 0;
      if (b.edgeEvalTicks >= 20) {
        for (let e = 0; e < b.edgeFireCount.length; e++) {
          const frac = b.edgeFireCount[e] / b.edgeEvalTicks;
          if (frac >= 0.05 && frac <= 0.95) fCount++;
        }
      }
      sumF += fCount;
      const pr = probeGenomePlasticity(b.genome);
      sumPi += pr.plasticityPi;
      sumDPL += pr.deltaPLight;
      sumP += b.shares[0]; sumM += b.shares[1]; sumG += b.shares[2];
    }
    return {
      meanL: sumL / n, meanA: sumA / n, meanF: sumF / n,
      meanPi: sumPi / n, meanDeltaPLight: sumDPL / n,
      meanP: sumP / n, meanM: sumM / n, meanG: sumG / n,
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
      if (!Number.isInteger(b.mass) || b.mass < MIN_MASS || b.mass > MAX_MASS || !validateRegGraphGenome(b.genome)) {
        throw Error(`Invalid RegGraphBody ${b.id} at t=${t}`);
      }
      const sSum = b.shares[0] + b.shares[1] + b.shares[2];
      if (sSum !== 8 || b.shares[0] < 0 || b.shares[0] > 4 || b.shares[1] < 0 || b.shares[1] > 4 || b.shares[2] < 0 || b.shares[2] > 4) {
        throw Error(`Invalid shares on ${b.id} at t=${t}`);
      }
      if (b.gut.length > gutCapOf(b.mass, b.genome)) throw Error(`Gut overflow on body ${b.id} at t=${t}`);
    }
  }

  return {
    step, scatter, check, matter, resolveRegulation, summarizePop,
    getShafts: () => getLightShafts(t),
    field, get nutrient() { return nutrient; },
    sites, bodies, snow, mode,
    sky: () => sky(t + originTick, "ocean"),
    get t() { return t; },
    get births() { return births; },
    get deaths() { return deaths; },
    get regUpkeepDissipated() { return regUpkeepDissipated; },
    get regEdgesDenied() { return regEdgesDenied; },
    get totalMeals() { return totalMeals; },
    get maxGeneration() { return maxGeneration; },
    get totalMatter() { return TOTAL_MATTER; },
  };
}

/** Frozen 5-day slot-swapped competition: Day-30 edged genomes vs edge-free mean-clamped constitutive clones! */
export function assayPlasticityPays(bodies: ReadonlyArray<RegGraphBody>, seed: number): { edgedWinShare: number; tested: number } {
  const edged = bodies.filter((b) => b.genome.edges.length > 0 && b.shareSamples >= 10);
  if (edged.length === 0) return { edgedWinShare: 0.5, tested: 0 };
  const sampleN = min(32, edged.length);
  const picks: RegGraphBody[] = [];
  for (let i = 0; i < sampleN; i++) picks.push(edged[floor((i * edged.length) / sampleN)]);

  const runTrial = (swap: boolean) => {
    const founders: Array<{ genome: RegGraphGenome; groupTag: number }> = [];
    for (let i = 0; i < sampleN; i++) {
      const b = picks[i];
      const gEdged = cloneRegGraphGenome(b.genome);
      const gConst = cloneRegGraphGenome(b.genome);
      gConst.edges = [];
      gConst.baseShares = roundSharesToBudget(
        b.sumShareP / b.shareSamples,
        b.sumShareM / b.shareSamples,
        b.sumShareG / b.shareSamples,
      );
      if (!swap) {
        founders.push({ genome: gEdged, groupTag: 1 });
        founders.push({ genome: gConst, groupTag: 0 });
      } else {
        founders.push({ genome: gConst, groupTag: 0 });
        founders.push({ genome: gEdged, groupTag: 1 });
      }
    }
    const arena = reggraph(seed ^ 0x55aa, { mode: "evolve", noMutation: true, customFounders: founders });
    for (let k = 0; k < 5 * DAY; k++) arena.step();
    const n1 = arena.bodies.filter((b) => b.groupTag === 1).length;
    const n0 = arena.bodies.filter((b) => b.groupTag === 0).length;
    return n1 + n0 > 0 ? n1 / (n1 + n0) : 0.5;
  };

  const sA = runTrial(false);
  const sB = runTrial(true);
  return { edgedWinShare: 0.5 * (sA + sB), tested: sampleN };
}

export type RegGraphWorld = ReturnType<typeof reggraph>;
export { DAY, H, L, W };
