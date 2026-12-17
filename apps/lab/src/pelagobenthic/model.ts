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
  makeFounderPolicy,
  type SensorReading,
} from "../plume/model.ts";
import { solveReynoldsDrag } from "../reynolds/model.ts";

export type PelagoMode = "evolve" | "no_metamorphosis" | "continuous_reef" | "free_remodel";
export type LifeStage = "larva" | "remodeling" | "adult";
export type MoteSource = "waste" | "carcass" | "feed";
export type FoodOrigin = "photo" | "leaf" | "prey" | "detritus";

export const MIN_MASS = 1;
export const MAX_ADULT_MASS = 64;
export const FLOOR_Y = 58;
export const MESA_H = 420;
export const MESA_Y = FLOOR_Y + MESA_H; // 478u
export const STORM_PERIOD = 960;
export const BASAL_REFUGE = 12;
export const TISSUE_BUILD_COST = 14;
export const CATABOLISM_RETURN = 9;
export const CARCASS_ENERGY = 9;
export const DIV_ENERGY_COST = 10;
export const HANDLING_COOLDOWN = 6;
export const DIGESTION_PERIOD = 3;
export const Q_LIGHT = 115;

/** 3 discrete sunlit elevated mesas (grid columns 0..2, 5..7, 10..12 => 9 mesa cols, 4 dark trench cols 3..4, 8..9). */
export const MESA_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0, 3 * 512],        // cols 0,1,2 -> [0, 1536)
  [5 * 512, 8 * 512],  // cols 5,6,7 -> [2560, 4096)
  [10 * 512, 13 * 512], // cols 10,11,12 -> [5120, 6656)
];

export function mesaIndexOfX(x: number): number {
  for (let k = 0; k < MESA_RANGES.length; k++) {
    if (x >= MESA_RANGES[k][0] && x < MESA_RANGES[k][1]) return k;
  }
  return -1;
}

export function isMesaCol(colX: number): boolean {
  return (colX >= 0 && colX <= 2) || (colX >= 5 && colX <= 7) || (colX >= 10 && colX <= 12);
}

/** Unified terrain elevation function governing collision, contact, anchoring, feeding, sediment & rendering. */
export function bedY(x: number, mode: PelagoMode): number {
  if (mode === "continuous_reef") return MESA_Y;
  return mesaIndexOfX(x) >= 0 ? MESA_Y : FLOOR_Y;
}

export function isSunlitSubstrate(x: number, mode: PelagoMode): boolean {
  if (mode === "continuous_reef") return true;
  return mesaIndexOfX(x) >= 0;
}

/** Flood-fill connected components of sunlit substrate grid columns (returns 3 in 3-mesa modes, 1 in continuous_reef). */
export function countSunlitSubstrateComponents(mode: PelagoMode): number {
  const grid = new Uint8Array(X * Z);
  for (let z = 0; z < Z; z++) {
    for (let x = 0; x < X; x++) {
      if (mode === "continuous_reef" || isMesaCol(x)) grid[x + X * z] = 1;
    }
  }
  const seen = new Uint8Array(X * Z);
  let comps = 0;
  for (let i = 0; i < X * Z; i++) {
    if (!grid[i] || seen[i]) continue;
    comps++;
    const stack = [i];
    seen[i] = 1;
    while (stack.length > 0) {
      const cur = stack.pop()!;
      const cx = cur % X, cz = Math.floor(cur / X);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, nz = cz + dz;
        if (nx < 0 || nx >= X || nz < 0 || nz >= Z) continue;
        const ni = nx + X * nz;
        if (grid[ni] && !seen[ni]) { seen[ni] = 1; stack.push(ni); }
      }
    }
  }
  return comps;
}

export function metaDistance(g: { lax: TissueMix; llat: TissueMix; ax: TissueMix; lat: TissueMix }): number {
  return (
    Math.abs(g.lax.photo - g.ax.photo) + Math.abs(g.lax.jaw - g.ax.jaw) +
    Math.abs(g.lax.gut - g.ax.gut) + Math.abs(g.lax.fin - g.ax.fin) + Math.abs(g.lax.vac - g.ax.vac) +
    Math.abs(g.llat.photo - g.lat.photo) + Math.abs(g.llat.jaw - g.lat.jaw) +
    Math.abs(g.llat.gut - g.lat.gut) + Math.abs(g.llat.fin - g.lat.fin) + Math.abs(g.llat.vac - g.lat.vac)
  );
}

export function dispShiftOf(g: { lax: TissueMix; llat: TissueMix; ax: TissueMix; lat: TissueMix }): number {
  return (g.lax.vac + g.llat.vac + g.lax.fin + g.llat.fin) - (g.ax.vac + g.lat.vac + g.ax.fin + g.lat.fin);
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
  mesaIdx: number;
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

export interface PelagoGenome extends MorphGenome {
  lax: TissueMix;
  llat: TissueMix;
  larvaMass: number; // 1..4
  cueThr: number; // 0..6
  whiskerLen: number; // 0..5
  eyeSize: number; // 0..5
  w: number[]; // 14 weights
}

export interface PelagoBody extends Point {
  id: number;
  parentId: number;
  founderId: number;
  generation: number;
  born: number;
  birthMesa: number;
  crossedTrench: boolean;
  stage: LifeStage;
  remodelLeft: number;
  mass: number;
  energy: number;
  gut: GutItem[];
  genome: PelagoGenome;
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

export interface StormRecord {
  tick: number;
  targetMesa: number;
  victims: number;
  transferredMatter: number;
  preStormAdultMass: number;
  recoveredAt: number; // -1 until >= 50% pre-storm adult mass returns
}

export interface PelagoOptions {
  mode?: PelagoMode;
  noMutation?: boolean;
}

export const FOUNDER_PELAGO_GENOME: PelagoGenome = {
  budN: 2,
  angle: 4,
  aspect: 4,
  axialBias: 3,
  ax: { photo: 2, jaw: 2, gut: 1, fin: 2, vac: 1 },
  lat: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
  lax: { photo: 2, jaw: 2, gut: 1, fin: 2, vac: 1 },
  llat: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
  duty: 5,
  divMass: 16,
  larvaMass: 2,
  cueThr: 2,
  whiskerLen: 2,
  eyeSize: 1,
  w: makeFounderPolicy(),
};

const round = Math.round;
const { cos, sin: msin, hypot, abs, max, min, PI, floor, exp } = Math;
const margin = round(W * 0.03);
const originTick = 174;

type TKey = keyof TissueMix;
const T_PAIRS: ReadonlyArray<readonly [TKey, TKey]> = [
  ["photo", "jaw"], ["photo", "gut"], ["photo", "fin"], ["photo", "vac"],
  ["jaw", "gut"], ["jaw", "fin"], ["jaw", "vac"],
  ["gut", "fin"], ["gut", "vac"], ["fin", "vac"],
];

export function clonePelagoGenome(g: PelagoGenome): PelagoGenome {
  return { ...g, ax: { ...g.ax }, lat: { ...g.lat }, lax: { ...g.lax }, llat: { ...g.llat }, w: [...g.w] };
}

export function expressedMixOf(g: PelagoGenome, stage: LifeStage): { ax: TissueMix; lat: TissueMix } {
  return stage === "adult" ? { ax: g.ax, lat: g.lat } : { ax: g.lax, lat: g.llat };
}

export function buildStageGeometry(g: PelagoGenome, mass: number, stage: LifeStage): BodyGeometry {
  const { ax, lat } = expressedMixOf(g, stage);
  return buildBodyGeometry({ ...g, ax, lat }, mass);
}

export function gutCapOf(mass: number, g: PelagoGenome, stage: LifeStage): number {
  if (mass < MIN_MASS) return 0;
  const { ax, lat } = expressedMixOf(g, stage);
  return 1 + floor((mass * (ax.gut + lat.gut)) / 10);
}

export function validatePelagoGenome(g: PelagoGenome, mode: PelagoMode): boolean {
  const okMix = (m: TissueMix) =>
    Number.isInteger(m.photo) && Number.isInteger(m.jaw) && Number.isInteger(m.gut) &&
    Number.isInteger(m.fin) && Number.isInteger(m.vac) &&
    m.photo >= 0 && m.jaw >= 0 && m.gut >= 0 && m.fin >= 0 && m.vac >= 0 && mixSum(m) === 8;
  if (!okMix(g.ax) || !okMix(g.lat) || !okMix(g.lax) || !okMix(g.llat) || g.w.length !== POLICY_LEN) return false;
  if (mode === "no_metamorphosis" && metaDistance(g) !== 0) return false;
  for (let i = 0; i < POLICY_LEN; i++) if (!Number.isInteger(g.w[i]) || g.w[i] < -15 || g.w[i] > 15) return false;
  return (
    Number.isInteger(g.budN) && g.budN >= 0 && g.budN <= 4 &&
    Number.isInteger(g.angle) && g.angle >= 1 && g.angle <= 7 &&
    Number.isInteger(g.aspect) && g.aspect >= 1 && g.aspect <= 8 &&
    Number.isInteger(g.axialBias) && g.axialBias >= 0 && g.axialBias <= 7 &&
    Number.isInteger(g.duty) && g.duty >= 1 && g.duty <= 8 &&
    Number.isInteger(g.divMass) && g.divMass >= 8 && g.divMass <= 48 &&
    Number.isInteger(g.larvaMass) && g.larvaMass >= 1 && g.larvaMass <= 4 &&
    Number.isInteger(g.cueThr) && g.cueThr >= 0 && g.cueThr <= 6 &&
    Number.isInteger(g.whiskerLen) && g.whiskerLen >= 0 && g.whiskerLen <= 5 &&
    Number.isInteger(g.eyeSize) && g.eyeSize >= 0 && g.eyeSize <= 5
  );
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

/** Exact integer surface-photon column distribution matching identical total P_total across ALL 4 arms. */
export function apportionSurfacePhotons(sunBase: number, mode: PelagoMode, tick: number): Int32Array {
  const cols = X * Z;
  const out = new Int32Array(cols);
  const pTotal = max(0, sunBase) * cols;
  if (pTotal <= 0) return out;
  const wts = new Array<number>(cols).fill(0);
  for (let z = 0; z < Z; z++) {
    for (let x = 0; x < X; x++) {
      const c = x + X * z;
      wts[c] = mode === "continuous_reef" || isMesaCol(x) ? 1 : 0;
    }
  }
  const alloc = new Array<number>(cols).fill(0);
  apportionIntegers(pTotal, wts, alloc, tick % cols);
  for (let c = 0; c < cols; c++) out[c] = alloc[c];
  return out;
}

/** Swept horizontal wall collision: prevents tunneling into elevated mesas or snapping onto mesa tops from trenches. */
export function resolveMesaCollision(
  x0: number,
  y0: number,
  nx: number,
  ny: number,
  vx: number,
  vy: number,
  yaw: number,
  mode: PelagoMode,
): { x: number; y: number; vx: number; vy: number; yaw: number } {
  let fx = clip(nx, margin, W - margin);
  let fy = ny;
  let fvx = vx, fvy = vy, fyaw = yaw;

  if (fx === margin && fvx < 0) { fvx = -fvx * 0.6; fyaw = wrapAngle(PI - fyaw); }
  else if (fx === W - margin && fvx > 0) { fvx = -fvx * 0.6; fyaw = wrapAngle(PI - fyaw); }

  if (mode !== "continuous_reef" && y0 < MESA_Y) {
    // Check if horizontal sweep crossed into any mesa column while below mesa top
    const m0 = mesaIndexOfX(x0);
    const m1 = mesaIndexOfX(fx);
    if (m0 < 0 && m1 >= 0) {
      const [lo, hi] = MESA_RANGES[m1];
      if (x0 < lo) { fx = lo - 1; if (fvx > 0) { fvx = -fvx * 0.5; fyaw = wrapAngle(PI - fyaw); } }
      else if (x0 >= hi) { fx = hi; if (fvx < 0) { fvx = -fvx * 0.5; fyaw = wrapAngle(PI - fyaw); } }
    }
  }

  const floorHere = bedY(fx, mode);
  if (fy < floorHere) { fy = floorHere; fvy = max(0, fvy); }
  else if (fy > H - 150) { fy = H - 150; fvy = -abs(fvy) * 0.25; }

  return { x: fx, y: fy, vx: fvx, vy: fvy, yaw: fyaw };
}

export function pelagobenthic(seed: number, options: PelagoOptions = {}) {
  const mode: PelagoMode = options.mode ?? "evolve";
  const noMutation = options.noMutation ?? false;
  const freeRemodel = mode === "free_remodel";
  const noMeta = mode === "no_metamorphosis";

  const field = water();
  const sites: Site[] = [];
  const bodies: PelagoBody[] = [];
  const snow: Mote[] = [];
  const storms: StormRecord[] = [];

  let nutrient = new Int32Array(N);
  let nutrientNext = new Int32Array(N);
  const bedCols = X * Z;
  const bedSediment = new Int32Array(bedCols);
  const colLightSurf = new Int32Array(bedCols);

  let t = 0;
  let serial = 0;
  let births = 0;
  let deaths = 0;
  let predationDeaths = 0;
  let stormVictimsTotal = 0;
  let metamorphosesStarted = 0;
  let metamorphosesCompleted = 0;
  let trenchCrossings = 0;
  let totalIncidentPhotons = 0;
  let totalAbsorbedPhotons = 0;
  let totalMeals = 0;
  let maxGeneration = 0;
  let biomassAccum = 0;
  let maxAdultMassObserved = 0;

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

  function sampleIrradiance(px: number, py: number, pz: number): number {
    const cx = clip(floor(px / 512), 0, X - 1);
    const cz = clip(floor(pz / 512), 0, Z - 1);
    const cy = clip(floor(py / 512), 0, Y - 1);
    const surf = colLightSurf[cx + X * cz];
    if (surf <= 0) return 0;
    const depthFrac = clip((H - py) / H, 0, 1);
    const ci = cx + X * (cz + Z * cy);
    return surf * exp(-depthFrac * 1.15 - field.shade[ci] * 0.003);
  }

  function tip(s: Site) {
    const base = bedY(s.x, mode);
    s.y = min(H - 120, base + round((s.height * (s.mass + 20)) / (s.capacity + 20)));
  }

  function maxEnergyOf(mass: number): number { return 24 + mass * 12; }

  function expelExcessGut(b: PelagoBody) {
    const cap = gutCapOf(b.mass, b.genome, b.stage);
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

  // 18 flora sites evenly distributed across the 3 mesas (6 per mesa)
  for (let mk = 0; mk < 3; mk++) {
    const [lo, hi] = MESA_RANGES[mk];
    for (let j = 0; j < 6; j++) {
      const id = ++serial, r = key(seed, 0, id);
      const x = clip(round(lo + 160 + ((j % 3) + 0.5) * ((hi - lo - 320) / 3) + ((r & 63) - 32)), lo + 64, hi - 64);
      const z = clip(round((0.22 + floor(j / 3) * 0.52) * L + (((r >>> 6) & 255) - 128)), 140, L - 140);
      const col = clip(x >> 9, 0, X - 1) + X * clip(z >> 9, 0, Z - 1);
      const s: Site = { id, col, mesaIdx: mk, x, y: 0, z, height: round(H * (0.20 + ((r >>> 12) & 15) / 80)), capacity: 88, mass: 56 + ((r >>> 20) % 14), energy: 40 };
      tip(s); sites.push(s);
    }
  }

  function emit(source: MoteSource, x: number, y: number, z: number, energy: number, refractory: number, tp = 1.0) {
    snow.push({
      id: ++serial, source, born: t, settled: -1,
      x: clip(round(x), 0, W - 1), y: clip(round(y), bedY(x, mode), H - 1), z: clip(round(z), 0, L - 1),
      energy: max(0, round(energy)), refractory: clip(round(refractory), 0, 10), tp,
    });
  }

  // Seed 54 founders evenly across the 3 mesas (18 per mesa: 12 adults + 6 pelagic larvae) so no island starts empty!
  for (let k = 0; k < 54; k++) {
    const mk = k % 3;
    const [lo, hi] = MESA_RANGES[mk];
    const id = ++serial, r = key(seed, 29, id * 43);
    const gCopy = clonePelagoGenome(FOUNDER_PELAGO_GENOME);
    gCopy.larvaMass = 1 + ((r >>> 16) & 3); // uniform 1..4
    gCopy.cueThr = (r >>> 18) & 3; // uniform 0..3
    const isAdult = k < 36;
    const stage: LifeStage = isAdult ? "adult" : "larva";
    const initMass = isAdult ? 12 : gCopy.larvaMass;
    if (isAdult && initMass > maxAdultMassObserved) maxAdultMassObserved = initMass;
    const bx = clip(round(lo + 128 + (((r & 1023) / 1024) * (hi - lo - 256))), lo + 64, hi - 64);
    const by = isAdult ? MESA_Y : clip(round(MESA_Y + 120 + (((r >>> 12) & 511) / 512) * (H - MESA_Y - 320)), MESA_Y + 40, H - 160);
    const bz = clip(round(180 + (((r >>> 22) & 1023) * (L - 360)) / 1024), 140, L - 140);
    bodies.push({
      id, x: bx, y: by, z: bz,
      parentId: 0, founderId: id, generation: 0, born: 0,
      birthMesa: mk, crossedTrench: false,
      stage, remodelLeft: 0,
      mass: initMass, energy: min(maxEnergyOf(initMass), 18 + initMass * 8), gut: [],
      genome: gCopy, geom: buildStageGeometry(gCopy, initMass, stage),
      vx: 0, vy: 0, vz: 0, yaw: ((r & 1023) / 1024) * 2 * PI - PI, pitch: 0, vyaw: 0, vpitch: 0,
      cycleTick: (r >>> 10) & 7, stroking: false, strokeForce: 0,
      lastPhotons: 0, tp: 1.4, cooldown: 0, digestTick: (r >>> 14) % DIGESTION_PERIOD,
      lastMeal: -1, lastFood: null, lastDivide: -1, meals: 0, offspring: 0,
    });
  }
  for (let j = 0; j < 76; j++) {
    const r = key(seed, 11, serial + 1);
    const mx = ((r & 4095) * W) / 4096;
    emit(j < 24 ? "carcass" : "waste", mx, MESA_Y + (((r >>> 12) & 1023) * 600) / 1024, (((r >>> 22) & 1023) * L) / 1024, j < 24 ? 14 : 10, j < 24 ? 4 : 8, 1.5);
  }

  const TOTAL_MATTER = matter();

  function mutateMix(m: TissueMix, r: number) {
    const pair = T_PAIRS[(r >>> 2) % T_PAIRS.length];
    const fwd = ((r >>> 6) & 1) === 0;
    const d = fwd ? pair[0] : pair[1], rc = fwd ? pair[1] : pair[0];
    if (m[d] > 0 && m[rc] < 8) { m[d]--; m[rc]++; }
  }

  function mutateOne(g: PelagoGenome, r1: number, r2: number, r3: number, r4: number): PelagoGenome {
    const out = clonePelagoGenome(g);
    if (noMutation) return out;
    if ((r1 & 1) === 0) mutateMix(out.ax, r1);
    if ((r2 & 1) === 0) mutateMix(out.lat, r2);
    if (noMeta) {
      out.lax = { ...out.ax };
      out.llat = { ...out.lat };
    } else {
      if (((r1 >>> 8) & 1) === 0) mutateMix(out.lax, r1 >>> 9);
      if (((r2 >>> 8) & 1) === 0) mutateMix(out.llat, r2 >>> 9);
    }
    if ((r3 & 1) === 0) {
      const which = (r3 >>> 2) & 3, stepDir = ((r3 >>> 4) & 1) === 0 ? 1 : -1;
      if (which === 0) { const c = out.budN + stepDir; if (c >= 0 && c <= 4) out.budN = c; }
      else if (which === 1) { const c = out.angle + stepDir; if (c >= 1 && c <= 7) out.angle = c; }
      else if (which === 2) { const c = out.aspect + stepDir; if (c >= 1 && c <= 8) out.aspect = c; }
      else { const c = out.axialBias + stepDir; if (c >= 0 && c <= 7) out.axialBias = c; }
    }
    if (((r3 >>> 8) & 7) === 0) { const c = out.duty + (((r3 >>> 11) & 1) === 0 ? 1 : -1); if (c >= 1 && c <= 8) out.duty = c; }
    if (((r3 >>> 12) & 3) === 0) { const c = out.divMass + (((r3 >>> 14) & 1) === 0 ? 2 : -2); out.divMass = clip(c, 8, 48); }
    if (((r3 >>> 16) & 3) === 0) { const c = out.larvaMass + (((r3 >>> 18) & 1) === 0 ? 1 : -1); out.larvaMass = clip(c, 1, 4); }
    if (((r3 >>> 20) & 3) === 0) { const c = out.cueThr + (((r3 >>> 22) & 1) === 0 ? 1 : -1); out.cueThr = clip(c, 0, 6); }
    if ((r4 & 3) === 0) { const c = out.whiskerLen + (((r4 >>> 2) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 5) out.whiskerLen = c; }
    if (((r4 >>> 3) & 3) === 0) { const c = out.eyeSize + (((r4 >>> 5) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 5) out.eyeSize = c; }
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
      const sx = clip(x + ((r & 255) - 128), 64, W - 64);
      emit("feed", sx, max(bedY(sx, mode) + 60, clip(y + (((r >>> 8) & 127) - 64), 120, H - 120)), clip(z + (((r >>> 16) & 255) - 128), 96, L - 96), 18, 2, 1.0);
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

  function stormFootprintIdx(x: number): number {
    if (mode === "continuous_reef") return min(2, floor((x * 3) / W));
    return mesaIndexOfX(x);
  }

  /** Deterministic single-mesa conserved storm every STORM_PERIOD ticks. */
  function runSingleMesaStorm() {
    const targetMesa = key(seed, t, 8801) % 3;
    let preAdultMass = 0;
    for (const b of bodies) {
      if (b.stage === "adult" && stormFootprintIdx(b.x) === targetMesa && b.y <= bedY(b.x, mode) + 64) preAdultMass += b.mass;
    }

    let victims = 0;
    let transferredMatter = 0;
    const kept: PelagoBody[] = [];
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const onTarget = stormFootprintIdx(b.x) === targetMesa;
      const onBed = b.y <= bedY(b.x, mode) + 64;
      if (onTarget && onBed && (b.stage === "adult" || b.stage === "remodeling")) {
        victims++;
        stormVictimsTotal++;
        deaths++;
        transferredMatter += b.mass + b.gut.length;
        for (let u = 0; u < b.mass; u++) {
          const r = key(seed, t, b.id * 131 + u);
          emit("carcass", b.x + (r & 63) - 32, b.y + 24 + ((r >>> 6) & 63), b.z + ((r >>> 12) & 63) - 32, CARCASS_ENERGY, 5, b.tp);
        }
        for (let u = 0; u < b.gut.length; u++) {
          const item = b.gut[u], r = key(seed, t, b.id * 173 + u);
          emit("waste", b.x + (r & 63) - 32, b.y + 24 + ((r >>> 6) & 63), b.z + ((r >>> 12) & 63) - 32, max(1, round(item.energy * 0.5)), item.refractory, item.tp);
        }
        b.mass = 0; b.gut.length = 0;
      } else {
        kept.push(b);
      }
    }
    bodies.length = 0;
    for (let i = 0; i < kept.length; i++) bodies.push(kept[i]);

    storms.push({
      tick: t, targetMesa, victims, transferredMatter,
      preStormAdultMass: preAdultMass,
      recoveredAt: preAdultMass <= 0 ? t : -1,
    });
  }

  function updateStormRecoveries() {
    for (let s = 0; s < storms.length; s++) {
      const rec = storms[s];
      if (rec.recoveredAt >= 0) continue;
      let curMass = 0;
      for (const b of bodies) {
        if (b.stage === "adult" && stormFootprintIdx(b.x) === rec.targetMesa && b.y <= bedY(b.x, mode) + 64) curMass += b.mass;
      }
      if (curMass >= rec.preStormAdultMass * 0.5) rec.recoveredAt = t;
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

  function stepPhotonsAndAutotrophy(sunBase: number) {
    const surf = apportionSurfacePhotons(sunBase, mode, t);
    colLightSurf.set(surf);
    const cellBodies: PelagoBody[][] = Array.from({ length: N }, () => []);
    for (const b of bodies) { b.lastPhotons = 0; cellBodies[cell(b)].push(b); }
    const cellSites: Site[][] = Array.from({ length: N }, () => []);
    for (const st of sites) cellSites[cell(st)].push(st);

    for (let z = 0; z < Z; z++) {
      for (let x = 0; x < X; x++) {
        let I = surf[x + X * z];
        totalIncidentPhotons += I;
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
            totalAbsorbedPhotons += ph;
            const gain = ph * 0.92;
            b.energy = min(maxEnergyOf(b.mass), b.energy + gain);
            const alpha = clip(gain / (gain + 35), 0.004, 0.10);
            b.tp = b.tp * (1 - alpha) + 1.0 * alpha;
          }
          for (let k = 0; k < ss.length; k++) {
            const ph = shares[siteOffset + k];
            if (ph > 0) {
              totalAbsorbedPhotons += ph;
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
      const reqs: Array<{ kind: "body"; b: PelagoBody } | { kind: "site"; s: Site }> = [];
      for (const b of cellBodies[ci]) {
        const capMass = b.stage === "adult" ? MAX_ADULT_MASS : max(b.mass, b.genome.larvaMass + 2);
        if (b.stage !== "remodeling" && b.mass < capMass && b.energy >= TISSUE_BUILD_COST + 12 && b.geom.photoAreaTop >= 1.2) {
          reqs.push({ kind: "body", b });
        }
      }
      for (const s of cellSites[ci]) if (s.mass < s.capacity && s.energy >= 12) reqs.push({ kind: "site", s });
      if (reqs.length === 0) continue;
      const off = (t + ci) % reqs.length;
      for (let k = 0; k < reqs.length && avail > 0; k++) {
        const r = reqs[(k + off) % reqs.length];
        if (r.kind === "body") {
          r.b.mass++; r.b.energy -= TISSUE_BUILD_COST;
          r.b.geom = buildStageGeometry(r.b.genome, r.b.mass, r.b.stage);
          if (r.b.stage === "adult" && r.b.mass > maxAdultMassObserved) maxAdultMassObserved = r.b.mass;
          r.b.tp = r.b.tp * 0.88 + 1.0 * 0.12; avail--;
        } else { r.s.mass++; r.s.energy -= 10; tip(r.s); avail--; }
      }
      nutrient[ci] = avail;
    }
  }

  function stepSnow() {
    let kept = 0;
    for (let i = 0; i < snow.length; i++) {
      const p = snow[i], ci = cell(p);
      const bFloor = bedY(p.x, mode);
      const driftOn = p.y > bFloor ? 1 : 0;
      p.x = clip(p.x + (driftOn ? field.u[ci] >> 1 : 0), 0, W - 1);
      p.z = clip(p.z + (driftOn ? field.w[ci] >> 1 : 0), 0, L - 1);
      const newFloor = bedY(p.x, mode);
      const sink = p.source === "carcass" ? 8 : p.source === "feed" ? 4 : 9;
      p.y = clip(p.y + (driftOn ? round(field.v[ci] / 5) : 0) - sink, newFloor, H - 1);
      if (p.y <= newFloor) {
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

  function tryMouthContactFeed(b: PelagoBody, mx: number, my: number, mz: number): boolean {
    if (b.stage === "remodeling") return false;
    if (b.cooldown > 0 || b.gut.length >= gutCapOf(b.mass, b.genome, b.stage)) return false;
    const { ax: mAx, lat: mLat } = expressedMixOf(b.genome, b.stage);
    const jTot = mAx.jaw + mLat.jaw;
    const gTot = mAx.gut + mLat.gut;
    const reach = 54 + b.geom.reach * 1.1;
    const reach2 = reach * reach;
    const jawForce = jTot * jTot * b.geom.jawCrushFactor;
    const mouthCell = clip(mx >> 9, 0, X - 1) + X * (clip(mz >> 9, 0, Z - 1) + Z * clip(my >> 9, 0, Y - 1));

    if (jawForce >= 10) {
      let bi = bodyHead[mouthCell];
      while (bi !== -1) {
        const prey = bodies[bi];
        if (prey.id !== b.id && prey.mass >= MIN_MASS && dist2({ x: mx, y: my, z: mz }, prey) <= reach2) {
          const pTough = prey.geom.toughness * (1 + prey.mass * 0.05);
          const pBite = clip((jawForce - pTough * 0.40) / (jawForce + pTough * 0.60), 0.10, 0.90);
          b.cooldown = HANDLING_COOLDOWN;
          if ((key(seed, t, b.id * 97 + prey.id) & 1023) < pBite * 1024) {
            prey.mass--;
            if (prey.mass >= MIN_MASS) {
              prey.geom = buildStageGeometry(prey.genome, prey.mass, prey.stage);
              expelExcessGut(prey);
            } else {
              while (prey.gut.length > 0) {
                const gi = prey.gut.pop()!;
                snow.push({ id: ++serial, source: "carcass", born: t, settled: -1, x: prey.x, y: prey.y, z: prey.z, energy: gi.energy, refractory: gi.refractory, tp: gi.tp });
              }
              prey.mass = 0;
              predationDeaths++;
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
        const pCatch = clip(0.28 + gTot * 0.06 + jTot * 0.03, 0.25, 0.9);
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

  function digest(b: PelagoBody) {
    if (b.gut.length === 0) return;
    b.digestTick++;
    if (b.digestTick < DIGESTION_PERIOD) return;
    b.digestTick = 0;
    const item = b.gut.shift()!;
    const { ax: mAx, lat: mLat } = expressedMixOf(b.genome, b.stage);
    const eff = clip(0.32 + (mAx.gut + mLat.gut) * 0.06 - item.refractory * 0.032, 0.14, 0.90);
    const gain = item.energy * eff;
    b.energy = min(maxEnergyOf(b.mass), b.energy + gain);
    const alpha = clip(gain / (gain + 26), 0.04, 0.30);
    b.tp = b.tp * (1 - alpha) + (item.tp + 1.0) * alpha;
    const capMass = b.stage === "adult" ? MAX_ADULT_MASS : max(b.mass, b.genome.larvaMass + 2);
    if (b.stage !== "remodeling" && b.mass < capMass && gain >= 4 && b.energy >= TISSUE_BUILD_COST + 12) {
      b.mass++; b.energy -= TISSUE_BUILD_COST;
      b.geom = buildStageGeometry(b.genome, b.mass, b.stage);
      if (b.stage === "adult" && b.mass > maxAdultMassObserved) maxAdultMassObserved = b.mass;
    } else nutrient[cell(b)]++;
  }

  function step() {
    t++;
    if ((t & 7) === 0) refreshWater();
    const sSky = sky(t + originTick, "ocean");
    const sunBase = max(0, round(sSky.sun * 0.45));

    if (t > 0 && t % STORM_PERIOD === 0) runSingleMesaStorm();

    stepNutrients();
    stepPhotonsAndAutotrophy(sunBase);
    stepSnow();
    rebuildSpatialHashes();
    rebuildEmitterField();

    const nBodies = bodies.length;
    const nextState = new Array<{
      x: number; y: number; z: number;
      vx: number; vy: number; vz: number;
      yaw: number; pitch: number; vyaw: number; vpitch: number;
      stroking: boolean; strokeForce: number; locoBurn: number;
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
      const lN = satL(sampleIrradiance(b.x + fx * es, b.y + fy * es, b.z + fz * es)) + receptorNoise(seed, t, b.id * 11 + 6, lSigma);
      const lL = satL(sampleIrradiance(b.x + lx * es, b.y, b.z + lz * es)) + receptorNoise(seed, t, b.id * 11 + 7, lSigma);
      const lR = satL(sampleIrradiance(b.x - lx * es, b.y, b.z - lz * es)) + receptorNoise(seed, t, b.id * 11 + 8, lSigma);
      const lU = satL(sampleIrradiance(b.x, clip(b.y + es, 0, H - 1), b.z)) + receptorNoise(seed, t, b.id * 11 + 9, lSigma);
      const lD = satL(sampleIrradiance(b.x, clip(b.y - es, 0, H - 1), b.z)) + receptorNoise(seed, t, b.id * 11 + 10, lSigma);

      const sens: SensorReading = { chemoLR: cL - cR, chemoUD: cU - cD, chemoSum: clip(cN, 0, 1), lightLR: lL - lR, lightUD: lU - lD, lightSum: clip(lN, 0, 1) };
      const eNorm = clip(b.energy / maxEnergyOf(b.mass), 0, 1);
      const gCap = max(1, gutCapOf(b.mass, b.genome, b.stage));
      const gNorm = clip(b.gut.length / gCap, 0, 1);
      const { yawCmd, pitchCmd, throttle } = evalPlumePolicy(b.genome.w, sens, eNorm, gNorm);

      const organDrag = 1 + b.genome.whiskerLen * 0.025 + b.genome.eyeSize * 0.015;
      const organMaint = b.genome.whiskerLen * 0.004 + b.genome.eyeSize * 0.004;

      const torqueMax = 0.14 + geom.turnLever * 0.03;
      const yawTorque = yawCmd * torqueMax, pitchTorque = pitchCmd * torqueMax * 0.85;
      const Irot = max(0.4, (geom.rotInertia / 12) * organDrag);
      const newVyaw = (b.vyaw + yawTorque / Irot) * 0.65;
      const newVpitch = (b.vpitch + pitchTorque / Irot) * 0.65;
      const newYaw = wrapAngle(b.yaw + newVyaw);
      const newPitch = clip(b.pitch + newVpitch, -1.0, 1.0);

      const ax = cos(newPitch) * cos(newYaw), ay = msin(newPitch), az = cos(newPitch) * msin(newYaw);
      if (b.mass >= MIN_MASS && b.stage !== "remodeling") {
        const mx = clip(round(b.x + ax * (34 + geom.reach * 0.5)), 0, W - 1);
        const my = clip(round(b.y + ay * (34 + geom.reach * 0.5)), 0, H - 1);
        const mz = clip(round(b.z + az * (34 + geom.reach * 0.5)), 0, L - 1);
        tryMouthContactFeed(b, mx, my, mz);
      }

      const ci = cell(b);
      const uCell = field.u[ci] / 5, vCell = field.v[ci] / 5, wCell = field.w[ci] / 5;
      const mEff = max(1, b.mass + b.gut.length * 0.5);
      const stroking = b.stage !== "remodeling" && b.cycleTick < b.genome.duty;
      const Tcycle = (28 + geom.thrustLever * 20) * Math.pow(b.mass / 12, 0.75) * throttle;
      const rawT = stroking ? Tcycle / b.genome.duty : 0;

      const waterDensity = 222 - round((b.y / H) * 78) - round((field.heat[ci] - 180) * 0.14);
      const fBuoy = clip((waterDensity - (geom.netDensity + 3 * b.gut.length)) * 0.68 * (b.mass / 12), -90, 90);
      const vxPre = b.vx + (rawT * ax) / mEff, vyPre = b.vy + (rawT * ay + fBuoy) / mEff, vzPre = b.vz + (rawT * az) / mEff;
      const Lsc = Math.cbrt(b.mass / 12);
      const activeMult = (stroking ? 1.85 : 1.0) * organDrag;
      const ap = 0.015 * activeMult * Lsc;
      const at = 0.020 * activeMult * Lsc;
      const bp = 0.0024 * activeMult * geom.frontalDrag;
      const bt = 0.0032 * activeMult * geom.lateralDrag;
      const [wx1, wy1, wz1] = solveReynoldsDrag(vxPre - uCell, vyPre - vCell, vzPre - wCell, ax, ay, az, ap, at, bp, bt, mEff, 1);
      let nvx = uCell + wx1, nvy = vCell + wy1, nvz = wCell + wz1;
      if (b.stage === "remodeling") { nvx *= 0.25; nvz *= 0.25; nvy = min(0, nvy); }

      const speed = hypot(nvx, nvy, nvz);
      if (speed > 62) { const sc = 62 / speed; nvx *= sc; nvy *= sc; nvz *= sc; }

      const col = resolveMesaCollision(b.x, b.y, b.x + nvx, b.y + nvy, nvx, nvy, newYaw, mode);
      let nz = b.z + nvz;
      let fYaw = col.yaw;
      if (nz < 140) { nz = 140; if (nvz < 0) { nvz = -nvz * 0.6; fYaw = wrapAngle(-fYaw); } }
      else if (nz > L - 140) { nz = L - 140; if (nvz > 0) { nvz = -nvz * 0.6; fYaw = wrapAngle(-fYaw); } }

      const relDot = (col.vx - uCell) * ax + (col.vy - vCell) * ay + (nvz - wCell) * az;
      const waterWork = max(0, rawT * relDot) / 14000;
      const slipLoss = (rawT * rawT) / (26000 * max(0.3, Math.pow(b.mass / 12, 2 / 3)) * (geom.thrustLever * 0.35 + 1.5));
      const turnWork = (abs(yawTorque) + abs(pitchTorque)) * Irot * 0.015;
      const locoBurn = waterWork + slipLoss + turnWork + organMaint;

      nextState[i] = {
        x: round(col.x), y: round(col.y), z: round(nz),
        vx: col.vx, vy: col.vy, vz: nvz,
        yaw: fYaw, pitch: newPitch, vyaw: newVyaw, vpitch: newVpitch,
        stroking, strokeForce: rawT, locoBurn,
      };
    }

    let keptMotes = 0;
    for (let i = 0; i < snow.length; i++) if (snow[i].energy >= 0) snow[keptMotes++] = snow[i];
    snow.length = keptMotes;

    const alive: PelagoBody[] = [];
    const newborns: PelagoBody[] = [];

    for (let i = 0; i < nBodies; i++) {
      const b = bodies[i], st = nextState[i];
      if (!st || b.mass < MIN_MASS) continue;

      b.x = st.x; b.y = st.y; b.z = st.z;
      b.vx = st.vx; b.vy = st.vy; b.vz = st.vz;
      b.yaw = st.yaw; b.pitch = st.pitch; b.vyaw = st.vyaw; b.vpitch = st.vpitch;
      b.cycleTick = (b.cycleTick + 1) & 7;
      b.stroking = st.stroking; b.strokeForce = st.strokeForce;

      // Track trench crossing by larvae reaching a different mesa than their birthMesa
      if (b.stage === "larva" && !b.crossedTrench && mode !== "continuous_reef") {
        const curMesa = mesaIndexOfX(b.x);
        if (curMesa >= 0 && b.birthMesa >= 0 && curMesa !== b.birthMesa) {
          b.crossedTrench = true;
          trenchCrossings++;
        }
      }

      digest(b);

      // Irreversible metamorphosis state machine: larva -> remodeling -> adult (ZERO rollback!)
      if (b.stage === "remodeling") {
        b.remodelLeft--;
        if (b.remodelLeft <= 0) {
          b.remodelLeft = 0;
          b.stage = "adult";
          b.geom = buildStageGeometry(b.genome, b.mass, "adult");
          expelExcessGut(b); // immediate gut-capacity enforcement on anatomy completion!
          if (b.mass > maxAdultMassObserved) maxAdultMassObserved = b.mass;
          metamorphosesCompleted++;
        }
      } else if (b.stage === "larva") {
        const age = t - b.born;
        const onSunlit = isSunlitSubstrate(b.x, mode);
        const onBed = b.y <= bedY(b.x, mode) + 52;
        const localLight = sampleIrradiance(b.x, b.y, b.z);
        const dMeta = metaDistance(b.genome);
        const debit = freeRemodel || noMeta ? 0 : dMeta;
        if (age >= 24 && onSunlit && onBed && localLight >= b.genome.cueThr * 12 && b.energy >= debit + 18) {
          b.energy -= debit;
          b.stage = "remodeling";
          b.remodelLeft = 6 + (dMeta >> 1);
          metamorphosesStarted++;
        }
      }

      const ci = cell(b);
      const age = t - b.born;
      const wear = age > 2200 ? (age - 2200) / 2600 : 0;
      const allo = Math.pow(b.mass / 12, 0.75);
      const baseMaint = (12 * allo * (5.2 + field.heat[ci] / 95)) / 720;
      const segMaint = b.geom.segCount * 0.012 * min(1, allo);
      const burn = max(0.035 * min(1, allo), baseMaint + segMaint + st.locoBurn + wear);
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
        b.mass = 0; b.gut.length = 0;
        continue;
      }
      if (massChanged) b.geom = buildStageGeometry(b.genome, b.mass, b.stage);

      // Reproduction: only adults brood pelagic larvae of heritable larvaMass!
      if (b.stage === "adult" && b.mass >= b.genome.divMass && b.energy >= DIV_ENERGY_COST + 16 + b.genome.larvaMass * 3 && alive.length + newborns.length < 560) {
        const dMass = clip(b.genome.larvaMass, MIN_MASS, b.mass - MIN_MASS);
        const pMass = b.mass - dMass;
        if (dMass >= MIN_MASS && pMass >= MIN_MASS) {
          const eAvail = b.energy - DIV_ENERGY_COST;
          const dE = clip(floor((eAvail * dMass) / (pMass + dMass)) + 8, 12, max(12, eAvail - 12));
          b.mass = pMass; b.energy = min(maxEnergyOf(pMass), eAvail - dE);
          b.lastDivide = t; b.offspring++; b.geom = buildStageGeometry(b.genome, b.mass, "adult");

          const r1 = key(seed, t, b.id * 257 + births);
          const r2 = key(seed, t, b.id * 521 + births);
          const r3 = key(seed, t, b.id * 773 + births);
          const r4 = key(seed, t, b.id * 1031 + births);
          const childGenome = mutateOne(b.genome, r1, r2, r3, r4);
          const childGut: GutItem[] = [];
          const pCap = gutCapOf(b.mass, b.genome, "adult");
          const cCap = gutCapOf(dMass, childGenome, "larva");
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
          const cx = clip(round(b.x + cos(ang) * 48), margin, W - margin);
          const cy = clip(round(max(bedY(cx, mode) + 32, b.y + 44)), bedY(cx, mode) + 16, H - 160);
          newborns.push({
            id: childId, x: cx, y: cy, z: clip(round(b.z + msin(ang) * 40), 140, L - 140),
            parentId: b.id, founderId: b.founderId, generation: nextGen, born: t,
            birthMesa: stormFootprintIdx(b.x), crossedTrench: false,
            stage: "larva", remodelLeft: 0,
            mass: dMass, energy: min(maxEnergyOf(dMass), dE), gut: childGut,
            genome: childGenome, geom: buildStageGeometry(childGenome, dMass, "larva"),
            vx: b.vx, vy: max(2, b.vy + 2), vz: b.vz, yaw: wrapAngle(b.yaw + 0.5), pitch: 0.2,
            vyaw: 0, vpitch: 0, cycleTick: r2 & 7, stroking: false, strokeForce: 0,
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

    let livingMass = 0;
    for (let i = 0; i < bodies.length; i++) livingMass += bodies[i].mass;
    biomassAccum += livingMass;
    updateStormRecoveries();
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
      if (!Number.isInteger(b.mass) || b.mass < MIN_MASS || b.mass > MAX_ADULT_MASS || !validatePelagoGenome(b.genome, mode)) {
        throw Error(`Invalid PelagoBody ${b.id} (mass=${b.mass}) at t=${t}`);
      }
      if (b.remodelLeft < 0 || (b.stage === "remodeling" && b.remodelLeft === 0)) {
        throw Error(`Invalid remodelLeft ${b.remodelLeft} on stage ${b.stage} at t=${t}`);
      }
      if (b.gut.length > gutCapOf(b.mass, b.genome, b.stage)) {
        throw Error(`Gut overflow on body ${b.id} at t=${t}: ${b.gut.length} > ${gutCapOf(b.mass, b.genome, b.stage)}`);
      }
    }
  }

  function meanRecolonizationTicks(): number {
    const valid = storms.filter((s) => s.preStormAdultMass > 0 && s.victims > 0);
    if (valid.length === 0) return 0;
    let sum = 0;
    for (const s of valid) sum += (s.recoveredAt >= 0 ? s.recoveredAt : t) - s.tick;
    return sum / valid.length;
  }

  return {
    step, scatter, check, matter, meanRecolonizationTicks,
    field, get nutrient() { return nutrient; },
    sites, bodies, snow, storms, mode,
    sky: () => sky(t + originTick, "ocean"),
    get t() { return t; },
    get births() { return births; },
    get deaths() { return deaths; },
    get predationDeaths() { return predationDeaths; },
    get stormVictimsTotal() { return stormVictimsTotal; },
    get metamorphosesStarted() { return metamorphosesStarted; },
    get metamorphosesCompleted() { return metamorphosesCompleted; },
    get trenchCrossings() { return trenchCrossings; },
    get totalIncidentPhotons() { return totalIncidentPhotons; },
    get totalAbsorbedPhotons() { return totalAbsorbedPhotons; },
    get totalMeals() { return totalMeals; },
    get maxGeneration() { return maxGeneration; },
    get meanBiomass() { return t > 0 ? biomassAccum / t : 0; },
    get maxAdultMassObserved() { return maxAdultMassObserved; },
    get totalMatter() { return TOTAL_MATTER; },
  };
}

export type Pelagobenthic = ReturnType<typeof pelagobenthic>;
export { DAY, H, L, W };
