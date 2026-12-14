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
  type WaterField,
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

export type ArchipelagoMode = "evolve_connected" | "isolated_basins" | "well_mixed_panmictic" | "uniform_archipelago";
export type MoteSource = "waste" | "carcass" | "feed";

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

export interface BasinProfile {
  name: string;
  lightWeight: number;
  tempOffset: number;
  turbidity: number;
  mineralRate: number; // out of 32
}

export const HETERO_PROFILES: readonly [BasinProfile, BasinProfile, BasinProfile] = [
  { name: "Sunlit Reef", lightWeight: 46, tempOffset: -35, turbidity: 0.90, mineralRate: 3 },
  { name: "Warm Lagoon", lightWeight: 34, tempOffset: +45, turbidity: 1.15, mineralRate: 4 },
  { name: "Deep Basin", lightWeight: 20, tempOffset: -10, turbidity: 1.40, mineralRate: 6 },
];

export const UNIFORM_PROFILES: readonly [BasinProfile, BasinProfile, BasinProfile] = [
  { name: "Uniform 0", lightWeight: 100, tempOffset: 0, turbidity: 1.15, mineralRate: 4 },
  { name: "Uniform 1", lightWeight: 100, tempOffset: 0, turbidity: 1.15, mineralRate: 4 },
  { name: "Uniform 2", lightWeight: 100, tempOffset: 0, turbidity: 1.15, mineralRate: 4 },
];

export interface ArchGenome extends MorphGenome {
  whiskerLen: number;
  eyeSize: number;
  w: number[];
}

export interface GutItem { energy: number; refractory: number; origin: "leaf" | "prey" | "detritus"; tp: number; }
export interface Site extends Point { id: number; col: number; mass: number; capacity: number; height: number; energy: number; }
export interface Mote extends Point { id: number; source: MoteSource; born: number; settled: number; energy: number; refractory: number; tp: number; }

export interface ArchBody extends Point {
  id: number;
  parentId: number;
  founderId: number;
  generation: number;
  born: number;
  birthBasin: number; // observer-only position record, NEVER read by physics!
  isMigrant: boolean;
  establishedMigrant: boolean;
  mass: number;
  energy: number;
  gut: GutItem[];
  genome: ArchGenome;
  geom: BodyGeometry;
  vx: number; vy: number; vz: number;
  yaw: number; pitch: number; vyaw: number; vpitch: number;
  cycleTick: number;
  lastPhotons: number;
  tp: number;
  cooldown: number;
  digestTick: number;
  meals: number;
  offspring: number;
}

export interface BasinState {
  idx: number;
  profile: BasinProfile;
  field: WaterField;
  nutrient: Int32Array;
  nutrientNext: Int32Array;
  bedSediment: Int32Array;
  sites: Site[];
  bodies: ArchBody[];
  snow: Mote[];
}

export interface ArchipelagoOptions {
  mode?: ArchipelagoMode;
  noMutation?: boolean;
  labelSalt?: number; // For testing observer-label independence of physical migration!
  profilesOverride?: readonly [BasinProfile, BasinProfile, BasinProfile];
}

const round = Math.round;
const { cos, sin: msin, hypot, abs, max, min, PI, floor, exp } = Math;
const margin = round(W * 0.065);
const originTick = 174;
const BED_COLS = X * Z;

type TKey = keyof TissueMix;
const T_PAIRS: ReadonlyArray<readonly [TKey, TKey]> = [
  ["photo", "jaw"], ["photo", "gut"], ["photo", "fin"], ["photo", "vac"],
  ["jaw", "gut"], ["jaw", "fin"], ["jaw", "vac"],
  ["gut", "fin"], ["gut", "vac"], ["fin", "vac"],
];

export const FOUNDER_ARCH_GENOME: ArchGenome = {
  budN: 2, angle: 4, aspect: 4, axialBias: 3,
  ax: { photo: 3, jaw: 1, gut: 1, fin: 2, vac: 1 },
  lat: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
  duty: 5, divMass: 10, whiskerLen: 2, eyeSize: 1, w: makeFounderPolicy(),
};

export function cloneArchGenome(g: ArchGenome): ArchGenome {
  return { ...g, ax: { ...g.ax }, lat: { ...g.lat }, w: [...g.w] };
}

export function gutCapOf(mass: number, g: ArchGenome): number {
  if (mass < MIN_MASS) return 0;
  return 2 + floor((mass * (g.ax.gut + g.lat.gut)) / 8);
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

/** Exact per-tick summed photon split across 3 basins: Σ_b P_b(t) === 3 * sunBase * BED_COLS identically across ALL 4 arms! */
export function apportionBasinPhotons(sunBase: number, profiles: readonly [BasinProfile, BasinProfile, BasinProfile], tick: number): [number, number, number] {
  const total = 3 * sunBase * BED_COLS;
  const out = [0, 0, 0];
  apportionIntegers(total, [profiles[0].lightWeight, profiles[1].lightWeight, profiles[2].lightWeight], out, tick % 3);
  return [out[0], out[1], out[2]];
}

export function apertureConfig(mode: ArchipelagoMode) {
  if (mode === "isolated_basins") return { open: false, yMin: 0, yMax: -1, zMin: 0, zMax: -1, driftU: 0, nutRateQ16: 0 };
  if (mode === "well_mixed_panmictic") return { open: true, yMin: FLOOR_Y, yMax: H - 150, zMin: 140, zMax: L - 140, driftU: 14.0, nutRateQ16: 16384 };
  return { open: true, yMin: 320, yMax: 1080, zMin: 640, zMax: 1760, driftU: 2.5, nutRateQ16: 2048 };
}

export function archipelago(seed: number, options: ArchipelagoOptions = {}) {
  const mode: ArchipelagoMode = options.mode ?? "evolve_connected";
  const noMutation = options.noMutation ?? false;
  const labelSalt = options.labelSalt ?? 0;
  const profiles = options.profilesOverride ?? (mode === "uniform_archipelago" ? UNIFORM_PROFILES : HETERO_PROFILES);
  const ap = apertureConfig(mode);

  let t = 0;
  let globalSerial = 0;
  let totalIncidentPhotons = 0;
  let migrantArrivals = 0;
  let migrantEstablished = 0;
  let moteCrossings = 0;
  let nutrientFluxTotal = 0;
  let maxGeneration = 0;

  const basins: [BasinState, BasinState, BasinState] = [0, 1, 2].map((bIdx) => {
    const field = water();
    const nutrient = new Int32Array(N);
    const nutrientNext = new Int32Array(N);
    const bedSediment = new Int32Array(BED_COLS);
    const sites: Site[] = [];
    const bodies: ArchBody[] = [];
    const snow: Mote[] = [];

    for (let c = 0; c < BED_COLS; c++) bedSediment[c] = 8;
    for (let y = 0; y < Y; y++) {
      const perCell = y === 0 ? 4 : y === 1 ? 2 : y === 2 ? 2 : 1;
      for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) nutrient[x + X * (z + Z * y)] = perCell;
    }

    const occupiedCols = new Set<number>();
    for (let row = 0; row < 3 && sites.length < 12; row++) {
      for (let j = 0; j < 8 && sites.length < 12; j++) {
        if (j === 3 || j === 5) continue;
        const id = ++globalSerial;
        const r = key(seed, bIdx * 1000, id);
        const f = 0.08 + (j + 0.5) * 0.105 + ((r & 31) - 15) / 900;
        const height = 0.16 + (2 - row) * 0.08 + ((r >>> 5) & 31) / 140;
        const x = round(f * W);
        const z = clip(round((0.15 + row * 0.34) * L) + ((r >>> 10) & 511) - 256, 128, L - 128);
        const col = clip(x >> 9, 0, X - 1) + X * clip(z >> 9, 0, Z - 1);
        if (occupiedCols.has(col)) continue;
        occupiedCols.add(col);
        const cap = 84, mass = 52 + ((r >>> 20) % 12), hh = round(H * min(0.60, height));
        sites.push({ id, col, x, y: round((hh * (mass + 20)) / (cap + 20)), z, height: hh, capacity: cap, mass, energy: 40 });
      }
    }

    // Seed 36 identical-law founders per basin (108 total across archipelago)
    for (let k = 0; k < 36; k++) {
      const id = ++globalSerial;
      const r = key(seed, 29 + bIdx * 7, k * 43 + 17);
      const gCopy = cloneArchGenome(FOUNDER_ARCH_GENOME);
      const initMass = 6;
      bodies.push({
        id,
        parentId: 0,
        founderId: labelSalt === 0 ? id : (id ^ labelSalt),
        generation: 0, born: 0, birthBasin: labelSalt === 0 ? bIdx : ((bIdx + labelSalt) % 3),
        isMigrant: false, establishedMigrant: false,
        x: clip(round(margin + ((r & 4095) * (W - 2 * margin)) / 4096), margin, W - margin),
        y: clip(round(FLOOR_Y + 60 + (((r >>> 12) & 1023) * (H - 360)) / 1024), FLOOR_Y, H - 160),
        z: clip(round(180 + (((r >>> 22) & 1023) * (L - 360)) / 1024), 140, L - 140),
        mass: initMass, energy: 75, gut: [], genome: gCopy, geom: buildBodyGeometry(gCopy, initMass),
        vx: 0, vy: 0, vz: 0, yaw: ((r & 1023) / 1024) * 2 * PI - PI, pitch: 0, vyaw: 0, vpitch: 0,
        cycleTick: (r >>> 10) & 7, lastPhotons: 0, tp: 1.5, cooldown: 0, digestTick: (r >>> 14) % DIGESTION_PERIOD,
        meals: 0, offspring: 0,
      });
    }
    for (let j = 0; j < 48; j++) {
      const id = ++globalSerial;
      const r = key(seed, 11 + bIdx * 3, j * 19 + 5);
      snow.push({
        id, source: j < 16 ? "carcass" : "waste", born: 0, settled: -1,
        x: clip(round(((r & 4095) * W) / 4096), 0, W - 1),
        y: clip(round((((r >>> 12) & 1023) * 600) / 1024), 0, H - 1),
        z: clip(round((((r >>> 22) & 1023) * L) / 1024), 0, L - 1),
        energy: j < 16 ? 14 : 10, refractory: j < 16 ? 4 : 8, tp: 1.5,
      });
    }
    return { idx: bIdx, profile: profiles[bIdx], field, nutrient, nutrientNext, bedSediment, sites, bodies, snow };
  }) as [BasinState, BasinState, BasinState];

  function refreshBasinWater(B: BasinState) {
    B.field.drag.fill(0); B.field.shade.fill(0);
    for (const s of B.sites) { const ci = cell(s); B.field.shade[ci] += s.mass; B.field.drag[ci] += s.mass >> 1; }
    for (const b of B.bodies) { const sh = round(b.geom.photoAreaTop * 0.4 + b.geom.armorShadeArea * 0.5); if (sh > 0) B.field.shade[cell(b)] += sh; }
    currents(B.field, originTick + t + B.idx * 37, "ocean");
  }
  for (const B of basins) refreshBasinWater(B);

  function basinMatter(B: BasinState): number {
    let s = B.snow.length;
    for (let i = 0; i < BED_COLS; i++) s += B.bedSediment[i];
    for (let i = 0; i < N; i++) s += B.nutrient[i];
    for (let i = 0; i < B.sites.length; i++) s += B.sites[i].mass;
    for (let i = 0; i < B.bodies.length; i++) s += B.bodies[i].mass + B.bodies[i].gut.length;
    return s;
  }
  function matter(): number { return basinMatter(basins[0]) + basinMatter(basins[1]) + basinMatter(basins[2]); }
  const TOTAL_MATTER = matter();

  function maxEnergyOf(mass: number) { return 64 + mass * 12; }
  function tip(s: Site) { s.y = round((s.height * (s.mass + 20)) / (s.capacity + 20)); }
  function expelExcessGut(B: BasinState, b: ArchBody) {
    const cap = gutCapOf(b.mass, b.genome);
    while (b.gut.length > cap) {
      const drop = b.gut.pop()!;
      B.snow.push({ id: ++globalSerial, source: "waste", born: t, settled: -1, x: b.x, y: b.y, z: b.z, energy: max(1, round(drop.energy * 0.5)), refractory: drop.refractory, tp: drop.tp });
    }
  }

  function mutateMix(m: TissueMix, r: number) {
    const pair = T_PAIRS[(r >>> 2) % T_PAIRS.length];
    const fwd = ((r >>> 6) & 1) === 0;
    const d = fwd ? pair[0] : pair[1], rc = fwd ? pair[1] : pair[0];
    if (m[d] > 0 && m[rc] < 8) { m[d]--; m[rc]++; }
  }

  function mutateOne(g: ArchGenome, r1: number, r2: number, r3: number, r4: number): ArchGenome {
    const out = cloneArchGenome(g);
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
    return out;
  }

  // Persistent census accumulators (Days 20..30)
  let latePstSum = 0, lateAlphaSum = 0, lateGammaSum = 0, lateBetaSum = 0, lateCensusCount = 0;

  function computeSpatialMetrics() {
    const allBodies: Array<{ bIdx: number; b: ArchBody }> = [];
    for (const B of basins) for (const b of B.bodies) allBodies.push({ bIdx: B.idx, b });
    if (allBodies.length < 6) return { pst: 0, alpha: 0, gamma: 0, beta: 1 };

    const traitFns: Array<(b: ArchBody) => number> = [
      (b) => (b.genome.ax.photo + b.genome.lat.photo) / 16,
      (b) => (b.genome.ax.jaw + b.genome.lat.jaw) / 16,
      (b) => b.genome.divMass / 18,
      (b) => b.genome.duty / 8,
    ];
    let pstSum = 0;
    for (const fn of traitFns) {
      let grandM = 0;
      const bSums = [0, 0, 0], bCnts = [0, 0, 0];
      for (const { bIdx, b } of allBodies) { const v = fn(b); grandM += v; bSums[bIdx] += v; bCnts[bIdx]++; }
      grandM /= allBodies.length;
      const bMeans = bSums.map((s, i) => bCnts[i] > 0 ? s / bCnts[i] : grandM);
      let vBetween = 0, vWithin = 0;
      for (const { bIdx, b } of allBodies) {
        const v = fn(b);
        vBetween += (bMeans[bIdx] - grandM) ** 2;
        vWithin += (v - bMeans[bIdx]) ** 2;
      }
      const tot = vBetween + vWithin;
      if (tot > 1e-12) pstSum += vBetween / tot;
    }
    const pst = pstSum / traitFns.length;

    // Phenotype bins (4 traits x 4 fixed bins = 256 bins; counted if >= 2 bodies)
    const binOf = (b: ArchBody) => {
      const b0 = min(3, floor((b.genome.ax.photo + b.genome.lat.photo) / 4));
      const b1 = min(3, floor((b.genome.ax.jaw + b.genome.lat.jaw) / 4));
      const b2 = min(3, floor((b.genome.divMass - 6) / 4));
      const b3 = min(3, floor((b.genome.duty - 1) / 2));
      return ((b0 << 6) | (b1 << 4) | (b2 << 2) | b3);
    };
    const regCounts = new Map<number, number>();
    let alphaSum = 0;
    for (const B of basins) {
      const locCounts = new Map<number, number>();
      for (const b of B.bodies) {
        const bin = binOf(b);
        locCounts.set(bin, (locCounts.get(bin) ?? 0) + 1);
        regCounts.set(bin, (regCounts.get(bin) ?? 0) + 1);
      }
      alphaSum += Array.from(locCounts.values()).filter((c) => c >= 2).length;
    }
    const alpha = alphaSum / 3;
    const gamma = Array.from(regCounts.values()).filter((c) => c >= 2).length;
    const beta = alpha > 0 ? gamma / alpha : 1;
    return { pst, alpha, gamma, beta };
  }

  function step() {
    t++;
    if ((t & 7) === 0) for (const B of basins) refreshBasinWater(B);
    const sSky = sky(t + originTick, "ocean");
    const sunBase = max(0, round(sSky.sun * 0.45));
    const basinPhotons = apportionBasinPhotons(sunBase, profiles, t);
    totalIncidentPhotons += basinPhotons[0] + basinPhotons[1] + basinPhotons[2];
    const { shafts, meanRaw } = computeShaftNormalization(t);

    // Phase A: Snapshot-based conserved dissolved nutrient ring exchange across aperture boundary cells!
    if (ap.open && ap.nutRateQ16 > 0) {
      const xfer: Array<Array<{ y: number; z: number; k: number }>> = [[], [], []];
      for (let bIdx = 0; bIdx < 3; bIdx++) {
        const B = basins[bIdx];
        for (let y = 0; y < Y; y++) {
          const cy = (y + 0.5) * 512;
          if (cy < ap.yMin - 256 || cy > ap.yMax + 256) continue;
          for (let z = 0; z < Z; z++) {
            const cz = (z + 0.5) * 512;
            if (cz < ap.zMin - 256 || cz > ap.zMax + 256) continue;
            const ci = (X - 1) + X * (z + Z * y);
            const avail = B.nutrient[ci];
            if (avail <= 0) continue;
            const r = key(seed, t, bIdx * 10007 + ci) & 0xFFFF;
            const k = (avail * ap.nutRateQ16 + r) >> 16;
            if (k > 0) xfer[bIdx].push({ y, z, k: min(avail, k) });
          }
        }
      }
      for (let bIdx = 0; bIdx < 3; bIdx++) {
        const srcB = basins[bIdx], dstB = basins[(bIdx + 1) % 3];
        for (const tr of xfer[bIdx]) {
          const srcCi = (X - 1) + X * (tr.z + Z * tr.y);
          const dstCi = 0 + X * (tr.z + Z * tr.y);
          srcB.nutrient[srcCi] -= tr.k;
          dstB.nutrient[dstCi] += tr.k;
          nutrientFluxTotal += tr.k;
        }
      }
    }

    // Queues for end-of-tick atomic body & mote transfers (strictly one move per entity per tick!)
    const bodyMigrations: Array<{ dstBasin: number; body: ArchBody }> = [];
    const moteMigrations: Array<{ dstBasin: number; mote: Mote }> = [];

    // Phase B: Step each basin independently
    for (let bIdx = 0; bIdx < 3; bIdx++) {
      const B = basins[bIdx];
      const prof = B.profile;

      // Nutrients: bed mineralization + advection/diffusion
      for (let c = 0; c < BED_COLS; c++) {
        if (B.bedSediment[c] <= 0) continue;
        if ((key(seed, t, bIdx * 8191 + 4099 + c) & 31) < prof.mineralRate) { B.bedSediment[c]--; B.nutrient[c]++; }
      }
      B.nutrientNext.fill(0);
      const Q = 256, dstIdx = [0, 0, 0, 0, 0, 0, 0], wts = [0, 0, 0, 0, 0, 0, 0], alloc = [0, 0, 0, 0, 0, 0, 0];
      for (let y = 0; y < Y; y++) {
        for (let z = 0; z < Z; z++) {
          for (let x = 0; x < X; x++) {
            const i = x + X * (z + Z * y), amt = B.nutrient[i];
            if (amt <= 0) continue;
            let m = 0, outSum = 0;
            const addNbr = (nx: number, ny: number, nz: number, adv: number, diff: number) => {
              if (nx < 0 || nx >= X || ny < 0 || ny >= Y || nz < 0 || nz >= Z) return;
              const w = diff + max(0, adv); if (w <= 0) return;
              dstIdx[m] = nx + X * (nz + Z * ny); wts[m] = w; outSum += w; m++;
            };
            const u = B.field.u[i], v = B.field.v[i], wv = B.field.w[i];
            addNbr(x + 1, y, z, u >> 2, 7); addNbr(x - 1, y, z, -u >> 2, 7);
            addNbr(x, y, z + 1, wv >> 2, 7); addNbr(x, y, z - 1, -wv >> 2, 7);
            addNbr(x, y + 1, z, (v >> 2) + 8, 7); addNbr(x, y - 1, z, -v >> 2, 5);
            dstIdx[m] = i; wts[m] = max(32, Q - outSum); m++;
            const sliceW = wts.slice(0, m);
            if (amt <= 6) {
              let wSum = 0; for (let k = 0; k < m; k++) wSum += sliceW[k];
              for (let uIdx = 0; uIdx < amt; uIdx++) {
                const roll = key(seed, t, bIdx * 99991 + i * 31 + uIdx) % wSum;
                let acc = 0, pick = m - 1;
                for (let k = 0; k < m; k++) { acc += sliceW[k]; if (roll < acc) { pick = k; break; } }
                B.nutrientNext[dstIdx[pick]]++;
              }
            } else {
              const sliceOut = alloc.slice(0, m);
              apportionIntegers(amt, sliceW, sliceOut, (t + i) % m);
              for (let k = 0; k < m; k++) B.nutrientNext[dstIdx[k]] += sliceOut[k];
            }
          }
        }
      }
      const tmpN = B.nutrient; B.nutrient = B.nutrientNext; B.nutrientNext = tmpN;

      // Photons & autotrophy (exact basinPhotons[bIdx] apportioned across columns!)
      const cellBodies: ArchBody[][] = Array.from({ length: N }, () => []);
      for (const b of B.bodies) { b.lastPhotons = 0; cellBodies[cell(b)].push(b); }
      const cellSites: Site[][] = Array.from({ length: N }, () => []);
      for (const st of B.sites) cellSites[cell(st)].push(st);

      const colW = new Array<number>(BED_COLS);
      for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) colW[x + X * z] = max(1, round(evalShaftMultiplier((x + 0.5) * 512, (z + 0.5) * 512, shafts, meanRaw) * 1000));
      const colP = new Array<number>(BED_COLS).fill(0);
      apportionIntegers(basinPhotons[bIdx], colW, colP, (t + bIdx) % BED_COLS);
      const qTurb = round(Q_LIGHT * prof.turbidity);

      for (let z = 0; z < Z; z++) {
        for (let x = 0; x < X; x++) {
          let I = colP[x + X * z];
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
            const absorbed = floor((I * A) / (qTurb + A));
            I -= absorbed;
            if (absorbed <= 0) continue;
            const shares = new Array<number>(weights.length).fill(0);
            apportionIntegers(absorbed, weights, shares, (t + ci) % weights.length);
            for (let k = 0; k < bs.length; k++) {
              const ph = shares[1 + k]; if (ph <= 0) continue;
              const b = bs[k]; b.lastPhotons = ph;
              b.energy = min(maxEnergyOf(b.mass), b.energy + ph * 0.90);
              const alpha = clip((ph * 0.90) / (ph * 0.90 + 35), 0.004, 0.10);
              b.tp = b.tp * (1 - alpha) + 1.0 * alpha;
            }
            for (let k = 0; k < ss.length; k++) {
              const ph = shares[siteOffset + k];
              if (ph > 0) {
                const st = ss[k]; st.energy = min(130, st.energy + ph * 0.72);
                if (st.mass > BASAL_REFUGE + 16 && st.energy >= 52 && (key(seed, t, st.id * 89) & 63) === 0) {
                  st.mass--; st.energy -= 20; tip(st);
                  B.snow.push({ id: ++globalSerial, source: "feed", born: t, settled: -1, x: st.x, y: min(H - 120, st.y + 40), z: st.z, energy: 16, refractory: 2, tp: 1.0 });
                }
              }
            }
          }
        }
      }

      for (let ci = 0; ci < N; ci++) {
        let avail = B.nutrient[ci]; if (avail <= 0) continue;
        const reqs: Array<{ kind: "body"; b: ArchBody } | { kind: "site"; s: Site }> = [];
        for (const b of cellBodies[ci]) if (b.mass < MAX_MASS && b.energy >= TISSUE_BUILD_COST + 10 && b.geom.photoAreaTop >= 1.5) reqs.push({ kind: "body", b });
        for (const s of cellSites[ci]) if (s.mass < s.capacity && s.energy >= 12) reqs.push({ kind: "site", s });
        if (reqs.length === 0) continue;
        const off = (t + ci) % reqs.length;
        for (let k = 0; k < reqs.length && avail > 0; k++) {
          const r = reqs[(k + off) % reqs.length];
          if (r.kind === "body") { r.b.mass++; r.b.energy -= TISSUE_BUILD_COST; r.b.geom = buildBodyGeometry(r.b.genome, r.b.mass); avail--; }
          else { r.s.mass++; r.s.energy -= 10; tip(r.s); avail--; }
        }
        B.nutrient[ci] = avail;
      }

      // Snow advection + physical aperture crossing
      let keptS = 0;
      for (let i = 0; i < B.snow.length; i++) {
        const p = B.snow[i], ci = cell(p), driftOn = p.y > 0 ? 1 : 0;
        const inAp = ap.open && p.y >= ap.yMin && p.y <= ap.yMax && p.z >= ap.zMin && p.z <= ap.zMax;
        const rawX = p.x + (driftOn ? (B.field.u[ci] >> 1) + (inAp ? round(ap.driftU) : 0) : 0);
        p.z = clip(p.z + (driftOn ? B.field.w[ci] >> 1 : 0), 0, L - 1);
        const sink = p.source === "carcass" ? 8 : p.source === "feed" ? 4 : 9;
        p.y = clip(p.y + (driftOn ? round(B.field.v[ci] / 5) : 0) - sink, 0, H - 1);
        if (inAp && rawX >= W - 1) {
          p.x = 8; moteMigrations.push({ dstBasin: (bIdx + 1) % 3, mote: p }); moteCrossings++; continue;
        }
        p.x = clip(rawX, 0, W - 1);
        if (p.y === 0) {
          if (p.settled < 0) p.settled = t;
          else if (t - p.settled >= 96) { B.bedSediment[clip(p.x >> 9, 0, X - 1) + X * clip(p.z >> 9, 0, Z - 1)]++; continue; }
        } else p.settled = -1;
        B.snow[keptS++] = p;
      }
      B.snow.length = keptS;

      // Local spatial hashes & emitter field
      const cellHead = new Int32Array(N).fill(-1), moteNext = new Int32Array(max(1, B.snow.length));
      for (let i = 0; i < B.snow.length; i++) { const ci = cell(B.snow[i]); moteNext[i] = cellHead[ci]; cellHead[ci] = i; }
      const bodyHead = new Int32Array(N).fill(-1), bodyNext = new Int32Array(max(1, B.bodies.length));
      for (let i = 0; i < B.bodies.length; i++) { const ci = cell(B.bodies[i]); bodyNext[i] = bodyHead[ci]; bodyHead[ci] = i; }

      const emHead = new Int32Array(N).fill(-1);
      const maxEm = B.snow.length + B.sites.length + B.bodies.length + 1;
      const emNext = new Int32Array(maxEm), emX = new Float32Array(maxEm), emY = new Float32Array(maxEm), emZ = new Float32Array(maxEm), emQ = new Float32Array(maxEm);
      let emCount = 0;
      const addEm = (x: number, y: number, z: number, q: number) => {
        const eci = clip(floor(x / 512), 0, X - 1) + X * (clip(floor(z / 512), 0, Z - 1) + Z * clip(floor(y / 512), 0, Y - 1));
        const idx = emCount++; emX[idx] = x; emY[idx] = y; emZ[idx] = z; emQ[idx] = q; emNext[idx] = emHead[eci]; emHead[eci] = idx;
      };
      for (const p of B.snow) addEm(p.x, p.y, p.z, p.source === "carcass" || p.source === "feed" ? 1.0 : 0.35);
      for (const s of B.sites) addEm(s.x, s.y, s.z, 0.75 * (s.mass / s.capacity));
      for (const b of B.bodies) addEm(b.x, b.y, b.z, 0.14 * (b.mass / 10));

      const sampleChem = (px: number, py: number, pz: number) => {
        const cx = clip(floor(px / 512), 0, X - 1), cy = clip(floor(py / 512), 0, Y - 1), cz = clip(floor(pz / 512), 0, Z - 1);
        const x0 = max(0, cx - 1), x1 = min(X - 1, cx + 1), y0 = max(0, cy - 1), y1 = min(Y - 1, cy + 1), z0 = max(0, cz - 1), z1 = min(Z - 1, cz + 1);
        let sum = 0;
        for (let iy = y0; iy <= y1; iy++) for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) {
          let idx = emHead[ix + X * (iz + Z * iy)];
          while (idx !== -1) {
            const dx = px - emX[idx], dy = py - emY[idx], dz = pz - emZ[idx], d2 = dx * dx + dy * dy + dz * dz;
            if (d2 < R_CHEM_SQ) { const u = 1 - d2 / R_CHEM_SQ; sum += emQ[idx] * u * u; }
            idx = emNext[idx];
          }
        }
        return sum;
      };
      const basinSunEff = basinPhotons[bIdx] / BED_COLS;
      const sampleIrr = (px: number, py: number, pz: number) => {
        if (basinSunEff <= 0) return 0;
        const mult = evalShaftMultiplier(px, pz, shafts, meanRaw);
        const depthFrac = clip((H - py) / H, 0, 1);
        return basinSunEff * mult * exp(-depthFrac * 1.15 * prof.turbidity);
      };

      const nB = B.bodies.length;
      const nextSt = new Array<{ x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; pitch: number; vyaw: number; vpitch: number; locoBurn: number; migrateDst: number }>(nB);

      for (let i = 0; i < nB; i++) {
        const b = B.bodies[i];
        if (b.cooldown > 0) b.cooldown--;
        if (b.mass < MIN_MASS) continue;

        const geom = b.geom;
        const cosY = cos(b.yaw), sinY = msin(b.yaw), cosP = cos(b.pitch), sinP = msin(b.pitch);
        const fx = cosP * cosY, fy = sinP, fz = cosP * sinY, lx = -sinY, lz = cosY;
        const wl = 48 + b.genome.whiskerLen * 34, es = 42 + b.genome.eyeSize * 30;
        const cSig = NOISE_SIGMA / (1 + b.genome.whiskerLen * 0.12), lSig = NOISE_SIGMA / (1 + b.genome.eyeSize * 0.20);
        const satC = (v: number) => v / (v + K_CHEM), satL = (v: number) => v / (v + K_LIGHT);
        const cN = satC(sampleChem(b.x + fx * wl, b.y + fy * wl, b.z + fz * wl)) + receptorNoise(seed, t, b.id * 11 + 1, cSig);
        const cL = satC(sampleChem(b.x + fx * (wl * 0.5) + lx * wl, b.y + fy * (wl * 0.5), b.z + fz * (wl * 0.5) + lz * wl)) + receptorNoise(seed, t, b.id * 11 + 2, cSig);
        const cR = satC(sampleChem(b.x + fx * (wl * 0.5) - lx * wl, b.y + fy * (wl * 0.5), b.z + fz * (wl * 0.5) - lz * wl)) + receptorNoise(seed, t, b.id * 11 + 3, cSig);
        const lN = satL(sampleIrr(b.x + fx * es, b.y + fy * es, b.z + fz * es)) + receptorNoise(seed, t, b.id * 11 + 6, lSig);
        const lL = satL(sampleIrr(b.x + lx * es, b.y, b.z + lz * es)) + receptorNoise(seed, t, b.id * 11 + 7, lSig);
        const lR = satL(sampleIrr(b.x - lx * es, b.y, b.z - lz * es)) + receptorNoise(seed, t, b.id * 11 + 8, lSig);
        const lU = satL(sampleIrr(b.x, clip(b.y + es, 0, H - 1), b.z)) + receptorNoise(seed, t, b.id * 11 + 9, lSig);
        const lD = satL(sampleIrr(b.x, clip(b.y - es, 0, H - 1), b.z)) + receptorNoise(seed, t, b.id * 11 + 10, lSig);

        const sens: SensorReading = { chemoLR: cL - cR, chemoUD: 0, chemoSum: clip(cN, 0, 1), lightLR: lL - lR, lightUD: lU - lD, lightSum: clip(lN, 0, 1) };
        const eNorm = clip(b.energy / maxEnergyOf(b.mass), 0, 1);
        const gCap = max(1, gutCapOf(b.mass, b.genome));
        const { yawCmd, pitchCmd, throttle } = evalPlumePolicy(b.genome.w, sens, eNorm, clip(b.gut.length / gCap, 0, 1));

        const organDrag = 1 + b.genome.whiskerLen * 0.025 + b.genome.eyeSize * 0.015;
        const organMaint = b.genome.whiskerLen * 0.004 + b.genome.eyeSize * 0.004;
        const torqueMax = 0.14 + geom.turnLever * 0.03;
        const yawTorque = yawCmd * torqueMax, pitchTorque = pitchCmd * torqueMax * 0.85;
        const Irot = max(0.5, (geom.rotInertia / 12) * organDrag);
        const newVyaw = (b.vyaw + yawTorque / Irot) * 0.65, newVpitch = (b.vpitch + pitchTorque / Irot) * 0.65;
        const newYaw = wrapAngle(b.yaw + newVyaw), newPitch = clip(b.pitch + newVpitch, -1.0, 1.0);
        const ax = cos(newPitch) * cos(newYaw), ay = msin(newPitch), az = cos(newPitch) * msin(newYaw);

        // Mouth contact feed
        const cap = gutCapOf(b.mass, b.genome);
        if (b.cooldown === 0 && b.gut.length < cap) {
          const mx = clip(round(b.x + ax * (38 + geom.reach * 0.5)), 0, W - 1);
          const my = clip(round(b.y + ay * (38 + geom.reach * 0.5)), 0, H - 1);
          const mz = clip(round(b.z + az * (38 + geom.reach * 0.5)), 0, L - 1);
          const reach = 74 + geom.reach * 1.1, reach2 = reach * reach;
          const jTot = b.genome.ax.jaw + b.genome.lat.jaw;
          const jawForce = jTot * jTot * geom.jawCrushFactor;
          const mCell = clip(mx >> 9, 0, X - 1) + X * (clip(mz >> 9, 0, Z - 1) + Z * clip(my >> 9, 0, Y - 1));
          let fed = false;
          if (jawForce >= 7) {
            let bi = bodyHead[mCell];
            while (bi !== -1) {
              const prey = B.bodies[bi];
              if (prey.id !== b.id && prey.mass >= MIN_MASS && dist2({ x: mx, y: my, z: mz }, prey) <= reach2) {
                const pTough = prey.geom.toughness * (1 + prey.mass * 0.04);
                const pBite = clip((jawForce - pTough * 0.35) / (jawForce + pTough * 0.55), 0.14, 0.88);
                b.cooldown = HANDLING_COOLDOWN + 1;
                if ((key(seed, t, b.id * 97 + prey.id) & 1023) < pBite * 1024) {
                  prey.mass--;
                  if (prey.mass >= MIN_MASS) { prey.geom = buildBodyGeometry(prey.genome, prey.mass); expelExcessGut(B, prey); }
                  else {
                    while (prey.gut.length > 0) { const gi = prey.gut.pop()!; B.snow.push({ id: ++globalSerial, source: "carcass", born: t, settled: -1, x: prey.x, y: prey.y, z: prey.z, energy: gi.energy, refractory: gi.refractory, tp: gi.tp }); }
                    prey.mass = 0;
                  }
                  b.gut.push({ energy: 17, refractory: 3, origin: "prey", tp: prey.tp }); b.meals++;
                }
                fed = true; break;
              }
              bi = bodyNext[bi];
            }
          }
          if (!fed && jawForce >= 6) {
            for (const s of B.sites) {
              if (s.mass > BASAL_REFUGE && dist2({ x: mx, y: my, z: mz }, s) <= reach2) {
                b.cooldown = HANDLING_COOLDOWN;
                if ((key(seed, t, b.id * 71 + s.id) & 1023) < clip(jawForce / (jawForce + 18), 0.12, 0.85) * 1024) {
                  s.mass--; tip(s); b.gut.push({ energy: 15, refractory: 5, origin: "leaf", tp: 1.0 }); b.meals++;
                }
                fed = true; break;
              }
            }
          }
          if (!fed) {
            let mi = cellHead[mCell];
            while (mi !== -1) {
              const m = B.snow[mi];
              if (m.energy >= 0 && dist2({ x: mx, y: my, z: mz }, m) <= reach2) {
                b.cooldown = HANDLING_COOLDOWN - 2;
                if ((key(seed, t, b.id * 53 + m.id) & 1023) < clip(0.28 + (b.genome.ax.gut + b.genome.lat.gut) * 0.06 + jTot * 0.03, 0.25, 0.9) * 1024) {
                  b.gut.push({ energy: m.energy, refractory: m.refractory, origin: "detritus", tp: m.tp }); b.meals++; m.energy = -1;
                }
                break;
              }
              mi = moteNext[mi];
            }
          }
        }

        const ci = cell(b);
        const inAp = ap.open && b.y >= ap.yMin && b.y <= ap.yMax && b.z >= ap.zMin && b.z <= ap.zMax;
        const uCell = B.field.u[ci] / 5 + (inAp ? ap.driftU : 0);
        const vCell = B.field.v[ci] / 5, wCell = B.field.w[ci] / 5;
        const mEff = max(1, b.mass + b.gut.length * 0.5);
        const stroking = b.cycleTick < b.genome.duty;
        const rawT = stroking ? ((26 + geom.thrustLever * 20) * Math.cbrt(max(1, b.mass) / 8) * throttle) / b.genome.duty : 0;
        const waterDensity = 222 - round((b.y / H) * 78) - round((B.field.heat[ci] + prof.tempOffset - 180) * 0.14);
        const fBuoy = clip((waterDensity - (geom.netDensity + 3 * b.gut.length)) * 0.72, -58, 58);

        const vxPre = b.vx + (rawT * ax) / mEff, vyPre = b.vy + (rawT * ay + fBuoy) / mEff, vzPre = b.vz + (rawT * az) / mEff;
        const activeDragMult = (stroking ? 2.0 : 1.0) * organDrag;
        const [wx1, wy1, wz1] = applyImplicitQuadDrag(vxPre - uCell, vyPre - vCell, vzPre - wCell, ax, ay, az, 0.0024 * activeDragMult * geom.frontalDrag, 0.0032 * activeDragMult * geom.lateralDrag, mEff);
        let nvx = uCell + wx1, nvy = vCell + wy1, nvz = wCell + wz1;
        const speed = hypot(nvx, nvy, nvz);
        if (speed > 62) { const sc = 62 / speed; nvx *= sc; nvy *= sc; nvz *= sc; }

        let nx = b.x + nvx, ny = b.y + nvy, nz = b.z + nvz, finalYaw = newYaw;
        let migrateDst = -1;
        const crossAp = ap.open && ny >= ap.yMin && ny <= ap.yMax && nz >= ap.zMin && nz <= ap.zMax;
        if (nx > W - margin) {
          if (crossAp) { migrateDst = (bIdx + 1) % 3; nx = margin + 12; }
          else { nx = W - margin; if (nvx > 0) { nvx = -nvx * 0.6; finalYaw = wrapAngle(PI - finalYaw); } }
        } else if (nx < margin) {
          if (crossAp) { migrateDst = (bIdx + 2) % 3; nx = W - margin - 12; }
          else { nx = margin; if (nvx < 0) { nvx = -nvx * 0.6; finalYaw = wrapAngle(PI - finalYaw); } }
        }
        if (ny < FLOOR_Y) { ny = FLOOR_Y; nvy = max(0, nvy); }
        else if (ny > H - 150) { ny = H - 150; nvy = -abs(nvy) * 0.25; }
        if (nz < 140) { nz = 140; if (nvz < 0) { nvz = -nvz * 0.6; finalYaw = wrapAngle(-finalYaw); } }
        else if (nz > L - 140) { nz = L - 140; if (nvz > 0) { nvz = -nvz * 0.6; finalYaw = wrapAngle(-finalYaw); } }

        const relDot = (nvx - uCell) * ax + (nvy - vCell) * ay + (nvz - wCell) * az;
        const locoBurn = max(0, rawT * relDot) / 14000 + (rawT * rawT) / (26000 * (geom.thrustLever * 0.35 + 1.5)) + (abs(yawTorque) + abs(pitchTorque)) * Irot * 0.015 + organMaint;
        nextSt[i] = { x: round(nx), y: round(ny), z: round(nz), vx: nvx, vy: nvy, vz: nvz, yaw: finalYaw, pitch: newPitch, vyaw: newVyaw, vpitch: newVpitch, locoBurn, migrateDst };
      }

      let keptM = 0;
      for (let i = 0; i < B.snow.length; i++) if (B.snow[i].energy >= 0) B.snow[keptM++] = B.snow[i];
      B.snow.length = keptM;

      const alive: ArchBody[] = [], newborns: ArchBody[] = [];
      for (let i = 0; i < nB; i++) {
        const b = B.bodies[i], st = nextSt[i];
        if (!st || b.mass < MIN_MASS) continue;
        b.x = st.x; b.y = st.y; b.z = st.z; b.vx = st.vx; b.vy = st.vy; b.vz = st.vz;
        b.yaw = st.yaw; b.pitch = st.pitch; b.vyaw = st.vyaw; b.vpitch = st.vpitch;
        b.cycleTick = (b.cycleTick + 1) & 7;

        if (b.gut.length > 0) {
          b.digestTick++;
          if (b.digestTick >= DIGESTION_PERIOD) {
            b.digestTick = 0;
            const item = b.gut.shift()!;
            const gain = item.energy * clip(0.32 + (b.genome.ax.gut + b.genome.lat.gut) * 0.06 - item.refractory * 0.032, 0.14, 0.90);
            b.energy = min(maxEnergyOf(b.mass), b.energy + gain);
            if (b.mass < MAX_MASS && gain >= 4 && b.energy >= TISSUE_BUILD_COST + 10) {
              b.mass++; b.energy -= TISSUE_BUILD_COST; b.geom = buildBodyGeometry(b.genome, b.mass);
            } else B.nutrient[cell(b)]++;
          }
        }

        const ci = cell(b);
        const age = t - b.born;
        const wear = age > 1800 ? (age - 1800) / 2600 : 0;
        const baseMaint = (b.mass * (5.2 + max(40, B.field.heat[ci] + prof.tempOffset) / 95)) / 720;
        b.energy -= max(0.055, baseMaint + b.geom.segCount * 0.012 + st.locoBurn + wear);

        let massChanged = false;
        while (b.energy <= 0 && b.mass >= MIN_MASS) {
          b.mass--; b.energy += CATABOLISM_RETURN; B.nutrient[ci]++; massChanged = true;
          if (b.mass >= MIN_MASS) expelExcessGut(B, b);
        }
        if (b.mass < MIN_MASS) {
          for (let u = 0; u < b.gut.length; u++) {
            const item = b.gut[u], r = key(seed, t, b.id * 173 + u);
            B.snow.push({ id: ++globalSerial, source: "carcass", born: t, settled: -1, x: clip(b.x + (r & 63) - 32, 0, W - 1), y: clip(b.y + ((r >>> 6) & 63) - 32, 0, H - 1), z: clip(b.z + ((r >>> 12) & 63) - 32, 0, L - 1), energy: item.energy, refractory: item.refractory, tp: item.tp });
          }
          b.mass = 0; b.gut.length = 0; continue;
        }
        if (massChanged) b.geom = buildBodyGeometry(b.genome, b.mass);

        // If crossing aperture this tick, queue for atomic transfer after all 3 basins finish stepping!
        if (st.migrateDst >= 0) {
          b.isMigrant = true;
          bodyMigrations.push({ dstBasin: st.migrateDst, body: b });
          migrantArrivals++;
          continue;
        }

        if (b.mass >= b.genome.divMass && b.energy >= 18 + b.genome.divMass * 1.5 && alive.length + newborns.length < 220) {
          const dMass = floor(b.mass / 2), pMass = b.mass - dMass;
          if (dMass >= MIN_MASS && pMass >= MIN_MASS) {
            const eAvail = b.energy - DIV_ENERGY_COST, dE = floor(eAvail / 2);
            b.mass = pMass; b.energy = min(maxEnergyOf(pMass), eAvail - dE); b.offspring++; b.geom = buildBodyGeometry(b.genome, b.mass);
            if (b.isMigrant && !b.establishedMigrant) { b.establishedMigrant = true; migrantEstablished++; }

            const r1 = key(seed, t, b.id * 257 + b.offspring);
            const r2 = key(seed, t, b.id * 521 + b.offspring);
            const r3 = key(seed, t, b.id * 773 + b.offspring);
            const r4 = key(seed, t, b.id * 1031 + b.offspring);
            const childGenome = mutateOne(b.genome, r1, r2, r3, r4);
            const childGut: GutItem[] = [];
            const pCap = gutCapOf(b.mass, b.genome), cCap = gutCapOf(dMass, childGenome);
            while (b.gut.length > pCap) {
              const gi = b.gut.pop()!;
              if (childGut.length < cCap) childGut.push(gi);
              else B.snow.push({ id: ++globalSerial, source: "waste", born: t, settled: -1, x: b.x, y: b.y, z: b.z, energy: max(1, round(gi.energy * 0.5)), refractory: gi.refractory, tp: gi.tp });
            }
            const nextGen = b.generation + 1;
            if (nextGen > maxGeneration) maxGeneration = nextGen;
            const childId = ++globalSerial;
            const ang = ((r1 & 63) / 64) * 2 * PI;
            newborns.push({
              id: childId, parentId: b.id, founderId: b.founderId, generation: nextGen, born: t,
              birthBasin: labelSalt === 0 ? bIdx : ((bIdx + labelSalt) % 3),
              isMigrant: false, establishedMigrant: false,
              x: clip(round(b.x + cos(ang) * 52), margin, W - margin),
              y: clip(round(b.y + ((r2 & 31) - 15)), FLOOR_Y, H - 160),
              z: clip(round(b.z + msin(ang) * 42), 140, L - 140),
              mass: dMass, energy: min(maxEnergyOf(dMass), dE), gut: childGut,
              genome: childGenome, geom: buildBodyGeometry(childGenome, dMass),
              vx: b.vx, vy: b.vy, vz: b.vz, yaw: wrapAngle(b.yaw + 0.5), pitch: b.pitch,
              vyaw: 0, vpitch: 0, cycleTick: r2 & 7, lastPhotons: 0, tp: b.tp,
              cooldown: HANDLING_COOLDOWN, digestTick: r2 % DIGESTION_PERIOD, meals: 0, offspring: 0,
            });
          }
        }
        alive.push(b);
      }
      B.bodies.length = 0;
      for (const b of alive) B.bodies.push(b);
      for (const b of newborns) B.bodies.push(b);
    }

    // Phase C: Apply atomic end-of-tick body & mote transfers (ordered deterministically!)
    for (const tr of bodyMigrations) basins[tr.dstBasin].bodies.push(tr.body);
    for (const tr of moteMigrations) basins[tr.dstBasin].snow.push(tr.mote);

    if (t >= 20 * DAY && t % DAY === 0) {
      const m = computeSpatialMetrics();
      latePstSum += m.pst; lateAlphaSum += m.alpha; lateGammaSum += m.gamma; lateBetaSum += m.beta; lateCensusCount++;
    }
  }

  /** Day-30 Reciprocal Transplant Local-Adaptation Assay: LA = mean_d [ W(d, d) - mean_{s != d} W(s, d) ]! */
  function assayReciprocalTransplant(): { la: number; matrix: number[][] } {
    const mat = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let s = 0; s < 3; s++) {
      const srcBodies = basins[s].bodies;
      if (srcBodies.length === 0) continue;
      const nPick = min(24, srcBodies.length);
      const picks: ArchGenome[] = [];
      for (let i = 0; i < nPick; i++) picks.push(cloneArchGenome(srcBodies[floor((i * srcBodies.length) / nPick)].genome));

      for (let d = 0; d < 3; d++) {
        // Run isolated test basin with matched destination seed (independent of source s!) and full intended profile array!
        const testArch = archipelago(seed ^ (0x3900 + d), { mode: "isolated_basins", noMutation: true, profilesOverride: profiles });
        const dstBasin = testArch.basins[d];
        dstBasin.bodies.length = 0;
        for (let k = 0; k < picks.length; k++) {
          const r = key(seed, 39777, k * 43 + d);
          const g = cloneArchGenome(picks[k]);
          dstBasin.bodies.push({
            id: 90000 + k, parentId: 0, founderId: 90000 + k, generation: 0, born: 0, birthBasin: s,
            isMigrant: false, establishedMigrant: false,
            x: clip(round(margin + ((r & 4095) * (W - 2 * margin)) / 4096), margin, W - margin),
            y: clip(round(FLOOR_Y + 60 + (((r >>> 12) & 1023) * (H - 360)) / 1024), FLOOR_Y, H - 160),
            z: clip(round(180 + (((r >>> 22) & 1023) * (L - 360)) / 1024), 140, L - 140),
            mass: 6, energy: 75, gut: [], genome: g, geom: buildBodyGeometry(g, 6),
            vx: 0, vy: 0, vz: 0, yaw: ((r & 1023) / 1024) * 2 * PI - PI, pitch: 0, vyaw: 0, vpitch: 0,
            cycleTick: k & 7, lastPhotons: 0, tp: 1.5, cooldown: 0, digestTick: k % DIGESTION_PERIOD,
            meals: 0, offspring: 0,
          });
        }
        // Step just this isolated archipelago for 2 days (1,920 ticks) and measure descendant biomass in basin d!
        for (let tk = 0; tk < 2 * DAY; tk++) testArch.step();
        let bio = 0;
        for (const b of testArch.basins[d].bodies) bio += b.mass + b.gut.length;
        mat[s][d] = bio;
      }
    }
    let laSum = 0;
    for (let d = 0; d < 3; d++) {
      const home = mat[d][d];
      const away = 0.5 * (mat[(d + 1) % 3][d] + mat[(d + 2) % 3][d]);
      laSum += home - away;
    }
    return { la: laSum / 3, matrix: mat };
  }

  function check() {
    if (matter() !== TOTAL_MATTER) throw new Error(`Archipelago global matter mismatch at t=${t}: ${matter()} != ${TOTAL_MATTER}`);
    const seenIds = new Set<number>();
    for (const B of basins) {
      for (let i = 0; i < N; i++) if (!Number.isInteger(B.nutrient[i]) || B.nutrient[i] < 0) throw new Error(`Invalid N in basin ${B.idx}`);
      for (let c = 0; c < BED_COLS; c++) if (!Number.isInteger(B.bedSediment[c]) || B.bedSediment[c] < 0) throw new Error(`Invalid sed in basin ${B.idx}`);
      for (const b of B.bodies) {
        if (seenIds.has(b.id)) throw new Error(`Duplicate body ID ${b.id} across archipelago at t=${t}`);
        seenIds.add(b.id);
        if (!Number.isFinite(b.energy) || b.energy < 0) throw new Error(`Invalid energy on ${b.id}`);
        if (b.gut.length > gutCapOf(b.mass, b.genome)) throw new Error(`Gut overflow on ${b.id}`);
      }
    }
  }

  return {
    step, check, matter, basinMatter, computeSpatialMetrics, assayReciprocalTransplant,
    basins, mode,
    sky: () => sky(t + originTick, "ocean"),
    get t() { return t; },
    get totalPop() { return basins[0].bodies.length + basins[1].bodies.length + basins[2].bodies.length; },
    get totalMatter() { return TOTAL_MATTER; },
    get totalIncidentPhotons() { return totalIncidentPhotons; },
    get migrantArrivals() { return migrantArrivals; },
    get migrantEstablished() { return migrantEstablished; },
    get moteCrossings() { return moteCrossings; },
    get nutrientFluxTotal() { return nutrientFluxTotal; },
    get maxGeneration() { return maxGeneration; },
    get meanLatePst() { return lateCensusCount > 0 ? latePstSum / lateCensusCount : computeSpatialMetrics().pst; },
    get meanLateAlpha() { return lateCensusCount > 0 ? lateAlphaSum / lateCensusCount : computeSpatialMetrics().alpha; },
    get meanLateGamma() { return lateCensusCount > 0 ? lateGammaSum / lateCensusCount : computeSpatialMetrics().gamma; },
    get meanLateBeta() { return lateCensusCount > 0 ? lateBetaSum / lateCensusCount : computeSpatialMetrics().beta; },
  };
}

export type ArchipelagoWorld = ReturnType<typeof archipelago>;
export { DAY, H, L, W };
