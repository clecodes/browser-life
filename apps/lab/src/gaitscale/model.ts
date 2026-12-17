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
  computeShaftNormalization,
  evalShaftMultiplier,
  evalPlumePolicy,
  getLightShafts,
  makeFounderPolicy,
  type SensorReading,
} from "../plume/model.ts";
import {
  M0_REF,
  S0_REF,
  divMassFromK,
  dragCoeffsForMode,
  solveReynoldsDrag,
} from "../reynolds/model.ts";

export type GaitscaleMode = "evolve" | "scale_flat_actuators" | "mass_capped" | "single_actuator";
export type MoteSource = "waste" | "carcass" | "feed";
export type FoodOrigin = "photo" | "leaf" | "prey" | "detritus";

export const MIN_MASS = 1;
export const MAX_MASS_FULL = 128;
export const MAX_MASS_CAPPED = 24;
export const ACTUATOR_BUDGET = 8;
export const F_UNIT = 10.5;
export const K_SLIP = 4200;

export const FLOOR_Y = 58;
export const BASAL_REFUGE = 12;
export const TISSUE_BUILD_COST = 14;
export const CATABOLISM_RETURN = 9;
export const CARCASS_ENERGY = 9;
export const DIV_ENERGY_COST = 8;
export const HANDLING_COOLDOWN = 6;
export const DIGESTION_PERIOD = 3;
export const Q_LIGHT = 115;

export interface ActuatorMix {
  cilia: number;
  fin: number;
  jet: number;
  leg: number;
}

export function actuatorSum(a: ActuatorMix): number {
  return a.cilia + a.fin + a.jet + a.leg;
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

export interface GaitscaleGenome extends MorphGenome {
  divK: number; // 4..28 -> divMass 2..128
  prop: number;
  act: ActuatorMix; // cilia + fin + jet + leg === 8 (equal density & upkeep!)
  whiskerLen: number;
  eyeSize: number;
  w: number[];
}

export interface GaitscaleBody extends Point {
  id: number;
  parentId: number;
  founderId: number;
  generation: number;
  born: number;
  mass: number;
  energy: number;
  gut: GutItem[];
  genome: GaitscaleGenome;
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
  lastRelSpeed: number;
  lastRe: number;
  bedTicks: number;
  totalTicks: number;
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

export interface GaitscaleOptions {
  mode?: GaitscaleMode;
  noMutation?: boolean;
}

export function reynoldsNumberFor(mass: number, prevRelSpeed: number): number {
  const L = Math.cbrt(Math.max(1, mass) / M0_REF);
  return (L * Math.max(prevRelSpeed, S0_REF * L)) / S0_REF;
}

export function waterEfficiencies(re: number, scaleFlat: boolean): { etaCilia: number; etaFin: number; etaJet: number } {
  if (scaleFlat) return { etaCilia: 0.5, etaFin: 0.5, etaJet: 0.5 };
  const r2 = re * re;
  return {
    etaCilia: 1 / (1 + re),
    etaFin: re / (1 + re),
    etaJet: r2 / (1 + r2),
  };
}

/**
 * Single-tick pre-collision actuator propulsion + backward-Euler drag + unilateral leg traction substep.
 * Computes exact midpoint work W = max(0, J · [(v^- + v^+)/2 - u]) BEFORE clamps/wall reflections.
 */
export function stepActuatorPhysics(params: {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  uCell: number; vCell: number; wCell: number;
  ax: number; ay: number; az: number;
  mass: number; mEff: number;
  geom: BodyGeometry;
  act: ActuatorMix;
  duty: number; cycleTick: number;
  throttle: number;
  prevRelSpeed: number;
  fBuoy: number;
  organDrag: number;
  scaleFlat: boolean;
}) {
  const {
    y, vx, vy, vz, uCell, vCell, wCell, ax, ay, az,
    mass, mEff, geom, act, duty, cycleTick, throttle,
    prevRelSpeed, fBuoy, organDrag, scaleFlat,
  } = params;

  const L = Math.cbrt(Math.max(1, mass) / M0_REF);
  const allo = Math.pow(Math.max(1, mass) / M0_REF, 0.75);
  const re = reynoldsNumberFor(mass, prevRelSpeed);
  const { etaCilia, etaFin, etaJet } = waterEfficiencies(re, scaleFlat);

  const ciliaOn = act.cilia > 0;
  const finOn = act.fin > 0 && cycleTick < duty;
  const jetK = Math.min(2, duty);
  const jetOn = act.jet > 0 && cycleTick < jetK;

  const rawCilia = ciliaOn ? (throttle * F_UNIT * act.cilia * allo) / 8 : 0;
  const rawFin = finOn ? (throttle * F_UNIT * act.fin * allo) / duty : 0;
  const rawJet = jetOn ? (throttle * F_UNIT * act.jet * allo) / jetK : 0;

  const jWater = etaCilia * rawCilia + etaFin * rawFin + etaJet * rawJet;

  // Substep A: Water propulsion & exact midpoint mechanical work relative to uCell
  const v1x = vx + (jWater * ax) / mEff;
  const v1y = vy + (jWater * ay) / mEff;
  const v1z = vz + (jWater * az) / mEff;
  const vMidWaterDot = (0.5 * (vx + v1x) - uCell) * ax + (0.5 * (vy + v1y) - vCell) * ay + (0.5 * (vz + v1z) - wCell) * az;
  const waterWork = Math.max(0, jWater * vMidWaterDot) / 14000;

  const denomBase = K_SLIP * Math.max(0.2, L * L);
  const slipCilia = rawCilia > 0 ? ((1 - etaCilia) * rawCilia * rawCilia) / (denomBase * (act.cilia + 1)) : 0;
  const slipFin = rawFin > 0 ? ((1 - etaFin) * rawFin * rawFin) / (denomBase * (act.fin + 1)) : 0;
  const slipJet = rawJet > 0 ? ((1 - etaJet) * rawJet * rawJet) / (denomBase * (act.jet + 1)) : 0;
  const slipLoss = slipCilia + slipFin + slipJet;

  // Substep B: Buoyancy + exact backward-Euler Reynolds drag
  const stroking = finOn || jetOn;
  const activeMult = (stroking ? 1.85 : 1.0) * organDrag;
  const { ap, at, bp, bt } = dragCoeffsForMode("evolve", mass, geom.frontalDrag, geom.lateralDrag, activeMult);
  const [wx1, wy1, wz1] = solveReynoldsDrag(
    v1x - uCell, (v1y + fBuoy / mEff) - vCell, v1z - wCell,
    ax, ay, az, ap, at, bp, bt, mEff, 1,
  );
  const v2x = uCell + wx1;
  const v2y = vCell + wy1;
  const v2z = wCell + wz1;

  // Substep C: Unilateral floor contact & normal-load-limited leg traction (strictly 0 when off bed/unloaded/leg=0)
  let normalLoad = 0;
  let tractionForce = 0;
  let v3x = v2x, v3y = v2y, v3z = v2z;
  let legWork = 0;

  const yPred = y + v2y;
  if (yPred <= FLOOR_Y && v2y < 0) {
    normalLoad = mEff * (FLOOR_Y - yPred);
    v3y = FLOOR_Y - y;
  }
  if (normalLoad > 0 && act.leg > 0 && throttle > 0) {
    const hNorm = Math.hypot(ax, az);
    if (hNorm > 0.05) {
      const mu = 1.4 + Math.min(0.8, geom.bedContactArea * 0.15);
      const rawLeg = throttle * F_UNIT * act.leg * allo;
      tractionForce = Math.min(rawLeg, mu * normalLoad);
      const ux = ax / hNorm, uz = az / hNorm;
      v3x = v2x + (tractionForce * ux) / mEff;
      v3z = v2z + (tractionForce * uz) / mEff;
      // Midpoint leg work against stationary bed (u = 0), strictly zero water-slip loss
      const vMidGroundDot = 0.5 * (v2x + v3x) * ux + 0.5 * (v2z + v3z) * uz;
      legWork = Math.max(0, tractionForce * vMidGroundDot) / 14000;
    }
  }
  const legSwingCost = act.leg > 0 && normalLoad > 0 ? act.leg * throttle * 0.0025 : 0;
  // Post-contact, post-traction water-relative speed (pre-clamp) for next-tick Reynolds proxy
  const relSpeed = Math.hypot(v3x - uCell, v3y - vCell, v3z - wCell);

  return {
    vx: v3x, vy: v3y, vz: v3z,
    relSpeed, re, stroking, strokeForce: jWater + tractionForce,
    normalLoad, tractionForce,
    waterWork, slipLoss, legWork, legSwingCost,
  };
}

/** Static Cost-of-Transport (COT = total energy / distance traveled) assay across pure actuators x masses x {water, bed}. */
export function assayGaitscaleCOT() {
  const masses = [1, 2, 4, 8, 16, 32, 64, 128];
  const pureMixes: Record<string, ActuatorMix> = {
    cilia: { cilia: 8, fin: 0, jet: 0, leg: 0 },
    fin: { cilia: 0, fin: 8, jet: 0, leg: 0 },
    jet: { cilia: 0, fin: 0, jet: 8, leg: 0 },
    leg: { cilia: 0, fin: 0, jet: 0, leg: 8 },
  };
  const results: Array<{ habitat: "water" | "bed"; mass: number; best: string; cot: Record<string, number> }> = [];
  for (const habitat of ["water", "bed"] as const) {
    for (const mass of masses) {
      const cot: Record<string, number> = {};
      let best = "fin", bestVal = Infinity;
      const g = cloneGaitscaleGenome(FOUNDER_GAITSCALE_GENOME);
      const geom = buildBodyGeometry(g, mass);
      for (const [name, act] of Object.entries(pureMixes)) {
        let vx = 0, vy = 0, vz = 0, dist = 0, energy = 0, prevRel = S0_REF * Math.cbrt(mass / M0_REF);
        const fBuoy = habitat === "bed" ? -18 * (mass / M0_REF) : 0;
        const duty = name === "jet" ? 2 : 4;
        for (let step = 0; step < 64; step++) {
          const out = stepActuatorPhysics({
            x: 1000, y: habitat === "bed" ? FLOOR_Y : 1200, z: 1000,
            vx, vy, vz, uCell: 0, vCell: 0, wCell: 0,
            ax: 1, ay: 0, az: 0,
            mass, mEff: mass, geom, act, duty, cycleTick: step & 7,
            throttle: 1.0, prevRelSpeed: prevRel, fBuoy, organDrag: 1.0, scaleFlat: false,
          });
          vx = out.vx; vy = habitat === "bed" ? 0 : out.vy; vz = out.vz;
          prevRel = out.relSpeed;
          dist += Math.max(0, vx);
          energy += out.waterWork + out.slipLoss + out.legWork + out.legSwingCost + 0.02 * Math.pow(mass / M0_REF, 0.75);
        }
        const val = dist > 1e-4 ? energy / dist : Infinity;
        cot[name] = val;
        if (val < bestVal) { bestVal = val; best = name; }
      }
      results.push({ habitat, mass, best, cot });
    }
  }
  return results;
}

export function gutCapOf(mass: number, g: GaitscaleGenome): number {
  if (mass < MIN_MASS) return 0;
  return 1 + Math.floor((mass * (g.ax.gut + g.lat.gut)) / 10);
}

export const FOUNDER_GAITSCALE_GENOME: GaitscaleGenome = {
  budN: 2,
  angle: 4,
  aspect: 4,
  axialBias: 3,
  ax: { photo: 2, jaw: 2, gut: 1, fin: 2, vac: 1 },
  lat: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
  duty: 4,
  divMass: 12,
  divK: 14,
  prop: 4,
  act: { cilia: 2, fin: 2, jet: 2, leg: 2 },
  whiskerLen: 2,
  eyeSize: 1,
  w: makeFounderPolicy(),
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
type AKey = keyof ActuatorMix;
const A_PAIRS: ReadonlyArray<readonly [AKey, AKey]> = [
  ["cilia", "fin"], ["cilia", "jet"], ["cilia", "leg"],
  ["fin", "jet"], ["fin", "leg"], ["jet", "leg"],
];

export function cloneGaitscaleGenome(g: GaitscaleGenome): GaitscaleGenome {
  return { ...g, ax: { ...g.ax }, lat: { ...g.lat }, act: { ...g.act }, w: [...g.w] };
}

export function validateGaitscaleGenome(g: GaitscaleGenome, maxK: number, maxMass: number, singleAct: boolean): boolean {
  const okMix = (m: TissueMix) =>
    Number.isInteger(m.photo) && Number.isInteger(m.jaw) && Number.isInteger(m.gut) &&
    Number.isInteger(m.fin) && Number.isInteger(m.vac) &&
    m.photo >= 0 && m.jaw >= 0 && m.gut >= 0 && m.fin >= 0 && m.vac >= 0 && mixSum(m) === 8;
  const okAct = (a: ActuatorMix) =>
    Number.isInteger(a.cilia) && Number.isInteger(a.fin) && Number.isInteger(a.jet) && Number.isInteger(a.leg) &&
    a.cilia >= 0 && a.fin >= 0 && a.jet >= 0 && a.leg >= 0 && actuatorSum(a) === ACTUATOR_BUDGET;
  if (!okMix(g.ax) || !okMix(g.lat) || !okAct(g.act) || g.w.length !== POLICY_LEN) return false;
  if (singleAct && (g.act.fin !== ACTUATOR_BUDGET || g.act.cilia !== 0 || g.act.jet !== 0 || g.act.leg !== 0)) return false;
  for (let i = 0; i < POLICY_LEN; i++) if (!Number.isInteger(g.w[i]) || g.w[i] < -15 || g.w[i] > 15) return false;
  const expectedDiv = divMassFromK(g.divK, maxMass);
  return (
    Number.isInteger(g.budN) && g.budN >= 0 && g.budN <= 4 &&
    Number.isInteger(g.angle) && g.angle >= 1 && g.angle <= 7 &&
    Number.isInteger(g.aspect) && g.aspect >= 1 && g.aspect <= 8 &&
    Number.isInteger(g.axialBias) && g.axialBias >= 0 && g.axialBias <= 7 &&
    Number.isInteger(g.duty) && g.duty >= 1 && g.duty <= 8 &&
    Number.isInteger(g.divK) && g.divK >= 4 && g.divK <= maxK &&
    g.divMass === expectedDiv &&
    Number.isInteger(g.prop) && g.prop >= 1 && g.prop <= min(expectedDiv - 1, max(1, floor(expectedDiv / 2))) &&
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

export function gaitscale(seed: number, options: GaitscaleOptions = {}) {
  const mode: GaitscaleMode = options.mode ?? "evolve";
  const noMutation = options.noMutation ?? false;
  const scaleFlat = mode === "scale_flat_actuators";
  const singleAct = mode === "single_actuator";
  const maxMass = mode === "mass_capped" ? MAX_MASS_CAPPED : MAX_MASS_FULL;
  const maxK = mode === "mass_capped" ? 18 : 28;

  const field = water();
  const sites: Site[] = [];
  const bodies: GaitscaleBody[] = [];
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
  let totalMeals = 0;
  let maxGeneration = 0;
  let bodyTicksTotal = 0;
  let speedClampHits = 0;
  let reBelow1Ticks = 0;
  let reAbove1Ticks = 0;
  let maxMassObserved = 0;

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
  function gutTotal(g: GaitscaleGenome): number { return g.ax.gut + g.lat.gut; }
  function jawTotal(g: GaitscaleGenome): number { return g.ax.jaw + g.lat.jaw; }
  function maxEnergyOf(mass: number): number { return 12 + mass * 12; }

  function expelExcessGut(b: GaitscaleBody) {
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

  for (let k = 0; k < 56; k++) {
    const id = ++serial, r = key(seed, 29, id * 43);
    const gCopy = cloneGaitscaleGenome(FOUNDER_GAITSCALE_GENOME);
    gCopy.divK = 8 + ((r >>> 16) % 11); // 8..18 => divMass 4..23
    gCopy.divMass = divMassFromK(gCopy.divK, maxMass);
    gCopy.prop = clip(1 + ((r >>> 20) % max(1, floor(gCopy.divMass / 2))), 1, min(gCopy.divMass - 1, max(1, floor(gCopy.divMass / 2))));
    if (singleAct) gCopy.act = { cilia: 0, fin: ACTUATOR_BUDGET, jet: 0, leg: 0 };
    const initMass = min(gCopy.divMass - 1, max(1, floor(gCopy.divMass * 0.6)));
    if (initMass > maxMassObserved) maxMassObserved = initMass;
    bodies.push({
      id,
      x: clip(round(margin + ((r & 4095) * (W - 2 * margin)) / 4096), margin, W - margin),
      y: clip(round(FLOOR_Y + 60 + (((r >>> 12) & 1023) * (H - 360)) / 1024), FLOOR_Y, H - 160),
      z: clip(round(180 + (((r >>> 22) & 1023) * (L - 360)) / 1024), 140, L - 140),
      parentId: 0, founderId: id, generation: 0, born: 0,
      mass: initMass, energy: min(maxEnergyOf(initMass), 10 + initMass * 8), gut: [],
      genome: gCopy, geom: buildBodyGeometry(gCopy, initMass),
      vx: 0, vy: 0, vz: 0, yaw: ((r & 1023) / 1024) * 2 * PI - PI, pitch: 0, vyaw: 0, vpitch: 0,
      cycleTick: (r >>> 10) & 7, stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
      lastRelSpeed: S0_REF * Math.cbrt(initMass / M0_REF),
      lastRe: reynoldsNumberFor(initMass, S0_REF * Math.cbrt(initMass / M0_REF)),
      bedTicks: 0, totalTicks: 0,
      lastPhotons: 0, tp: 1.5, cooldown: 0,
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

  function mutateAct(a: ActuatorMix, r: number) {
    const pair = A_PAIRS[(r >>> 1) % A_PAIRS.length];
    const fwd = ((r >>> 5) & 1) === 0;
    const d = fwd ? pair[0] : pair[1], rc = fwd ? pair[1] : pair[0];
    if (a[d] > 0 && a[rc] < ACTUATOR_BUDGET) { a[d]--; a[rc]++; }
  }

  function mutateOne(g: GaitscaleGenome, r1: number, r2: number, r3: number, r4: number): GaitscaleGenome {
    const out = cloneGaitscaleGenome(g);
    if (noMutation) return out;
    if ((r1 & 1) === 0) mutateMix(out.ax, r1);
    if ((r2 & 1) === 0) mutateMix(out.lat, r2);
    if (!singleAct && ((r1 >>> 12) & 3) === 0) mutateAct(out.act, r1 >>> 14);
    if ((r3 & 1) === 0) {
      const which = (r3 >>> 2) & 3, stepDir = ((r3 >>> 4) & 1) === 0 ? 1 : -1;
      if (which === 0) { const c = out.budN + stepDir; if (c >= 0 && c <= 4) out.budN = c; }
      else if (which === 1) { const c = out.angle + stepDir; if (c >= 1 && c <= 7) out.angle = c; }
      else if (which === 2) { const c = out.aspect + stepDir; if (c >= 1 && c <= 8) out.aspect = c; }
      else { const c = out.axialBias + stepDir; if (c >= 0 && c <= 7) out.axialBias = c; }
    }
    if (((r3 >>> 8) & 7) === 0) { const c = out.duty + (((r3 >>> 11) & 1) === 0 ? 1 : -1); if (c >= 1 && c <= 8) out.duty = c; }
    if (((r3 >>> 12) & 3) === 0) {
      const stepK = ((r3 >>> 14) & 7) === 0 ? 2 : 1;
      const dir = ((r3 >>> 17) & 1) === 0 ? 1 : -1;
      out.divK = clip(out.divK + dir * stepK, 4, maxK);
      out.divMass = divMassFromK(out.divK, maxMass);
    }
    if (((r3 >>> 18) & 3) === 0) {
      const dir = ((r3 >>> 20) & 1) === 0 ? 1 : -1;
      out.prop = out.prop + dir;
    }
    out.prop = clip(out.prop, 1, min(out.divMass - 1, max(1, floor(out.divMass / 2))));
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
    const cellBodies: GaitscaleBody[][] = Array.from({ length: N }, () => []);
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
                emit("feed", st.x, min(H - 120, st.y + 40), st.z, 18, 2, 1.0);
              }
            }
          }
        }
      }
    }

    for (let ci = 0; ci < N; ci++) {
      let avail = nutrient[ci]; if (avail <= 0) continue;
      const reqs: Array<{ kind: "body"; b: GaitscaleBody } | { kind: "site"; s: Site }> = [];
      for (const b of cellBodies[ci]) {
        if (b.mass < maxMass && b.energy >= TISSUE_BUILD_COST + 10 && b.geom.photoAreaTop >= 1.2) reqs.push({ kind: "body", b });
      }
      for (const s of cellSites[ci]) if (s.mass < s.capacity && s.energy >= 12) reqs.push({ kind: "site", s });
      if (reqs.length === 0) continue;
      const off = (t + ci) % reqs.length;
      for (let k = 0; k < reqs.length && avail > 0; k++) {
        const r = reqs[(k + off) % reqs.length];
        if (r.kind === "body") {
          r.b.mass++; r.b.energy -= TISSUE_BUILD_COST; r.b.geom = buildBodyGeometry(r.b.genome, r.b.mass);
          if (r.b.mass > maxMassObserved) maxMassObserved = r.b.mass;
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

  function tryMouthContactFeed(b: GaitscaleBody, mx: number, my: number, mz: number): boolean {
    if (b.cooldown > 0 || b.gut.length >= gutCapOf(b.mass, b.genome)) return false;
    const reach = 52 * Math.cbrt(b.mass / M0_REF) + 34 + b.geom.reach * 0.9;
    const reach2 = reach * reach;
    const jTot = jawTotal(b.genome);
    const jawForce = jTot * jTot * b.geom.jawCrushFactor * Math.cbrt(b.mass / M0_REF);
    const mouthCell = clip(mx >> 9, 0, X - 1) + X * (clip(mz >> 9, 0, Z - 1) + Z * clip(my >> 9, 0, Y - 1));

    if (jawForce >= 8) {
      let bi = bodyHead[mouthCell];
      while (bi !== -1) {
        const prey = bodies[bi];
        if (prey.id !== b.id && prey.mass >= MIN_MASS && dist2({ x: mx, y: my, z: mz }, prey) <= reach2) {
          const pTough = prey.geom.toughness * (1 + prey.mass * 0.04);
          const pBite = clip((jawForce - pTough * 0.40) / (jawForce + pTough * 0.60), 0.10, 0.90);
          b.cooldown = HANDLING_COOLDOWN;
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

    if (jawForce >= 6) {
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

  function digest(b: GaitscaleBody) {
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
    if (b.mass < maxMass && gain >= 4 && b.energy >= TISSUE_BUILD_COST + 10) {
      b.mass++; b.energy -= TISSUE_BUILD_COST; b.geom = buildBodyGeometry(b.genome, b.mass);
      if (b.mass > maxMassObserved) maxMassObserved = b.mass;
    } else nutrient[cell(b)]++;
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
    const nextState = new Array<{
      x: number; y: number; z: number;
      vx: number; vy: number; vz: number;
      yaw: number; pitch: number; vyaw: number; vpitch: number;
      stroking: boolean; strokeForce: number; normalLoad: number; tractionForce: number;
      relSpeed: number; re: number; locoBurn: number;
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
      const Irot = max(0.3, (geom.rotInertia / 12) * organDrag);
      const newVyaw = (b.vyaw + yawTorque / Irot) * 0.65;
      const newVpitch = (b.vpitch + pitchTorque / Irot) * 0.65;
      const newYaw = wrapAngle(b.yaw + newVyaw);
      const newPitch = clip(b.pitch + newVpitch, -1.0, 1.0);

      const ax = cos(newPitch) * cos(newYaw), ay = msin(newPitch), az = cos(newPitch) * msin(newYaw);
      if (b.mass >= MIN_MASS) {
        const mx = clip(round(b.x + ax * (34 * Math.cbrt(b.mass / M0_REF) + geom.reach * 0.5)), 0, W - 1);
        const my = clip(round(b.y + ay * (34 * Math.cbrt(b.mass / M0_REF) + geom.reach * 0.5)), 0, H - 1);
        const mz = clip(round(b.z + az * (34 * Math.cbrt(b.mass / M0_REF) + geom.reach * 0.5)), 0, L - 1);
        tryMouthContactFeed(b, mx, my, mz);
      }

      const ci = cell(b);
      const uCell = field.u[ci] / 5, vCell = field.v[ci] / 5, wCell = field.w[ci] / 5;
      const mEff = max(1, b.mass + b.gut.length * 0.5);
      const waterDensity = 222 - round((b.y / H) * 78) - round((field.heat[ci] - 180) * 0.14);
      const fBuoy = clip((waterDensity - (geom.netDensity + 3 * b.gut.length)) * 0.65 * (b.mass / M0_REF), -160, 160);

      const phys = stepActuatorPhysics({
        x: b.x, y: b.y, z: b.z,
        vx: b.vx, vy: b.vy, vz: b.vz,
        uCell, vCell, wCell, ax, ay, az,
        mass: b.mass, mEff, geom,
        act: b.genome.act, duty: b.genome.duty, cycleTick: b.cycleTick,
        throttle, prevRelSpeed: b.lastRelSpeed, fBuoy, organDrag, scaleFlat,
      });

      bodyTicksTotal++;
      if (phys.re < 1) reBelow1Ticks++; else reAbove1Ticks++;

      const turnWork = (abs(yawTorque) + abs(pitchTorque)) * Irot * 0.015;
      // Actuator work computed strictly BEFORE speed clamps & tank wall reflections!
      const locoBurn = phys.waterWork + phys.slipLoss + phys.legWork + phys.legSwingCost + turnWork + organMaint;

      let nvx = phys.vx, nvy = phys.vy, nvz = phys.vz;
      const speed = hypot(nvx, nvy, nvz);
      if (speed > 62) { const sc = 62 / speed; nvx *= sc; nvy *= sc; nvz *= sc; speedClampHits++; }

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
        stroking: phys.stroking, strokeForce: phys.strokeForce,
        normalLoad: phys.normalLoad, tractionForce: phys.tractionForce,
        relSpeed: phys.relSpeed, re: phys.re, locoBurn,
      };
    }

    let keptMotes = 0;
    for (let i = 0; i < snow.length; i++) if (snow[i].energy >= 0) snow[keptMotes++] = snow[i];
    snow.length = keptMotes;

    const alive: GaitscaleBody[] = [];
    const newborns: GaitscaleBody[] = [];

    for (let i = 0; i < nBodies; i++) {
      const b = bodies[i], st = nextState[i];
      if (!st || b.mass < MIN_MASS) continue;

      b.x = st.x; b.y = st.y; b.z = st.z;
      b.vx = st.vx; b.vy = st.vy; b.vz = st.vz;
      b.yaw = st.yaw; b.pitch = st.pitch; b.vyaw = st.vyaw; b.vpitch = st.vpitch;
      b.cycleTick = (b.cycleTick + 1) & 7;
      b.stroking = st.stroking; b.strokeForce = st.strokeForce;
      b.normalLoad = st.normalLoad; b.tractionForce = st.tractionForce;
      b.lastRelSpeed = st.relSpeed; b.lastRe = st.re;
      b.totalTicks++;
      if (b.y <= FLOOR_Y + 24) b.bedTicks++;

      digest(b);

      const ci = cell(b);
      const age = t - b.born;
      const wear = age > 2000 ? (age - 2000) / 2600 : 0;
      const allo = Math.pow(b.mass / M0_REF, 0.75);
      const baseMaint = (M0_REF * allo * (5.6 + field.heat[ci] / 95)) / 720;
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
      if (massChanged) b.geom = buildBodyGeometry(b.genome, b.mass);

      if (b.mass >= b.genome.divMass && b.energy >= DIV_ENERGY_COST + 8 + b.genome.prop * 2 && alive.length + newborns.length < 560) {
        const dMass = clip(b.genome.prop, MIN_MASS, b.mass - MIN_MASS);
        const pMass = b.mass - dMass;
        if (dMass >= MIN_MASS && pMass >= MIN_MASS) {
          const eAvail = b.energy - DIV_ENERGY_COST;
          const dE = floor((eAvail * dMass) / (pMass + dMass));
          b.mass = pMass; b.energy = min(maxEnergyOf(pMass), eAvail - dE);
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
            else snow.push({ id: ++serial, source: "waste", born: t, settled: -1, x: b.x, y: b.y, z: b.z, energy: max(1, round(gItem.energy * 0.5)), refractory: gItem.refractory, tp: gItem.tp });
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
            mass: dMass, energy: min(maxEnergyOf(dMass), dE), gut: childGut,
            genome: childGenome, geom: buildBodyGeometry(childGenome, dMass),
            vx: b.vx, vy: b.vy, vz: b.vz, yaw: wrapAngle(b.yaw + 0.5), pitch: b.pitch,
            vyaw: 0, vpitch: 0, cycleTick: r2 & 7,
            stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
            lastRelSpeed: b.lastRelSpeed, lastRe: b.lastRe,
            bedTicks: 0, totalTicks: 0,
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
      if (!Number.isInteger(b.mass) || b.mass < MIN_MASS || b.mass > maxMass || !validateGaitscaleGenome(b.genome, maxK, maxMass, singleAct)) {
        throw Error(`Invalid GaitscaleBody ${b.id} (mass=${b.mass}) at t=${t}`);
      }
      if (b.gut.length > gutCapOf(b.mass, b.genome)) {
        throw Error(`Gut overflow on body ${b.id} at t=${t}`);
      }
      if (b.normalLoad === 0 && b.tractionForce !== 0) {
        throw Error(`Airborne traction violation on body ${b.id} at t=${t}`);
      }
    }
  }

  function pearson(xs: number[], ys: number[]): number {
    if (xs.length < 3) return 0;
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    let num = 0, dx2 = 0, dy2 = 0;
    for (let i = 0; i < xs.length; i++) {
      const dx = xs[i] - mx, dy = ys[i] - my;
      num += dx * dy; dx2 += dx * dx; dy2 += dy * dy;
    }
    return dx2 > 1e-12 && dy2 > 1e-12 ? num / Math.sqrt(dx2 * dy2) : 0;
  }

  function actuatorCorrelations() {
    const sustained = bodies.filter((b) => b.totalTicks >= 40);
    const logM = sustained.map((b) => log2(b.mass));
    const bedF = sustained.map((b) => b.bedTicks / b.totalTicks);
    return {
      nSustained: sustained.length,
      corrCiliaLogMass: pearson(sustained.map((b) => b.genome.act.cilia / ACTUATOR_BUDGET), logM),
      corrJetLogMass: pearson(sustained.map((b) => b.genome.act.jet / ACTUATOR_BUDGET), logM),
      corrLegBed: pearson(sustained.map((b) => b.genome.act.leg / ACTUATOR_BUDGET), bedF),
    };
  }

  return {
    step, scatter, check, matter, actuatorCorrelations,
    getShafts: () => getLightShafts(t),
    field, get nutrient() { return nutrient; },
    sites, bodies, snow, mode, maxMass,
    sky: () => sky(t + originTick, "ocean"),
    get t() { return t; },
    get births() { return births; },
    get deaths() { return deaths; },
    get predationDeaths() { return predationDeaths; },
    get totalMeals() { return totalMeals; },
    get maxGeneration() { return maxGeneration; },
    get maxMassObserved() { return maxMassObserved; },
    get speedClampFrac() { return bodyTicksTotal > 0 ? speedClampHits / bodyTicksTotal : 0; },
    get reBelow1Frac() { return bodyTicksTotal > 0 ? reBelow1Ticks / bodyTicksTotal : 0; },
    get reAbove1Frac() { return bodyTicksTotal > 0 ? reAbove1Ticks / bodyTicksTotal : 0; },
    get totalMatter() { return TOTAL_MATTER; },
  };
}

export type Gaitscale = ReturnType<typeof gaitscale>;
export { DAY, H, L, W };
