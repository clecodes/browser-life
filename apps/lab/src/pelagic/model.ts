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
import { evalWebPolicy, POLICY_LEN, type WebGenome } from "../web/model.ts";

export type PelagicMode = "evolve" | "steady_forcing" | "stasis";

export type MoteSource = "waste" | "carcass" | "feed";
export type FoodOrigin = "photo" | "leaf" | "prey" | "detritus";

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
  onReef: boolean;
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

export interface SeedMote extends Point {
  id: number;
  born: number;
  mass: number;
  energy: number;
}

export interface StolonLink {
  aId: number;
  bId: number;
  stretchTicks: number;
  lastFlux: number;
}

export interface PelagicGenome extends WebGenome {
  prop: number; // 3..10 propagule structural mass (R5)
  inv: number; // 2..7 reproductive investment eighths (R5)
  secrete: number; // 0..5 calcified reef secretion (R8)
  stickProb: number; // 0..15 colonial stolon adhesion probability (R9)
}

export interface PelagicBody extends Point {
  id: number;
  parentId: number;
  founderId: number;
  cohortTag: number; // used for common-garden competition (0=default, 1=day15, 2=day60)
  generation: number;
  born: number;
  mass: number;
  energy: number;
  gut: GutItem[];
  genome: PelagicGenome;
  shadow: PelagicGenome; // realized-pedigree neutral shadow genome (ZERO effect on physics!)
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
  lastExudate: number;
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

export interface PelagicOptions {
  mode?: PelagicMode;
  noMutation?: boolean;
  initialFounders?: Array<{ genome: PelagicGenome; cohortTag: number }>;
}

export const MIN_MASS = 3;
export const FLOOR_Y = 58;
export const BASAL_REFUGE = 10; // low basal root refuge allows lush dynamic turnover without total flora collapse
export const SEED_MASS = 6;
export const TISSUE_BUILD_COST = 14;
export const CATABOLISM_RETURN = 9;
export const CARCASS_ENERGY = 9;
export const DIV_ENERGY_COST = 10;
export const LINK_ENERGY_COST = 6;
export const HANDLING_COOLDOWN = 6;
export const DIGESTION_PERIOD = 3;
export const Q_LIGHT = 115;

function makeFounderPolicy(): number[] {
  const w = new Array<number>(POLICY_LEN).fill(0);
  w[13] = 3;
  return w;
}

export const FOUNDER_GENOME: PelagicGenome = {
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
  wakeSense: 2,
  w: makeFounderPolicy(),
  prop: 7,
  inv: 4,
  secrete: 1,
  stickProb: 1,
};

const round = Math.round;
const { cos, sin: msin, sqrt, hypot, abs, max, min, PI, floor, ceil } = Math;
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

export function clonePelagicGenome(g: PelagicGenome): PelagicGenome {
  return { ...g, ax: { ...g.ax }, lat: { ...g.lat }, w: [...g.w] };
}

/** Coarse heritable component key for Bedau-Packard activity (computed identically on genome & shadow!). */
export function componentKey(g: PelagicGenome): string {
  const dom = (m: TissueMix) => {
    const arr: [string, number][] = [
      ["P", m.photo],
      ["J", m.jaw],
      ["G", m.gut],
      ["F", m.fin],
      ["V", m.vac],
    ];
    arr.sort((a, b) => b[1] - a[1]);
    return `${arr[0][0]}${arr[0][1] >= 5 ? "H" : "M"}`;
  };
  const invBin = g.inv <= 3 ? "L" : g.inv <= 5 ? "M" : "H";
  const propBin = g.prop <= 5 ? "S" : g.prop <= 7 ? "M" : "L";
  const secBin = g.secrete === 0 ? "0" : g.secrete <= 2 ? "1" : "2";
  const stBin = g.stickProb <= 2 ? "S" : "C";
  const pol = `${g.w[0] > 2 ? "+" : g.w[0] < -2 ? "-" : "0"}${g.w[6] > 2 ? "+" : g.w[6] < -2 ? "-" : "0"}`;
  return `${dom(g.ax)}-${dom(g.lat)}-${invBin}${propBin}-${secBin}${stBin}-${pol}`;
}

export function validatePelagicGenome(g: PelagicGenome): boolean {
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
    Number.isInteger(g.prop) &&
    g.prop >= 3 &&
    g.prop <= 10 &&
    Number.isInteger(g.inv) &&
    g.inv >= 2 &&
    g.inv <= 7 &&
    Number.isInteger(g.secrete) &&
    g.secrete >= 0 &&
    g.secrete <= 5 &&
    Number.isInteger(g.stickProb) &&
    g.stickProb >= 0 &&
    g.stickProb <= 15
  );
}

function wrapAngle(a: number): number {
  while (a > PI) a -= 2 * PI;
  while (a < -PI) a += 2 * PI;
  return a;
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

function sampleField3D(arr: Float32Array | Int32Array, x: number, y: number, z: number): number {
  const gx = clip(x / 512 - 0.5, 0, X - 1.001);
  const gy = clip(y / 512 - 0.5, 0, Y - 1.001);
  const gz = clip(z / 512 - 0.5, 0, Z - 1.001);
  const x0 = floor(gx),
    y0 = floor(gy),
    z0 = floor(gz);
  const x1 = min(X - 1, x0 + 1),
    y1 = min(Y - 1, y0 + 1),
    z1 = min(Z - 1, z0 + 1);
  const fx = gx - x0,
    fy = gy - y0,
    fz = gz - z0;
  const at = (ix: number, iy: number, iz: number) => arr[ix + X * (iz + Z * iy)];
  const c00 = at(x0, y0, z0) * (1 - fx) + at(x1, y0, z0) * fx;
  const c10 = at(x0, y1, z0) * (1 - fx) + at(x1, y1, z0) * fx;
  const c01 = at(x0, y0, z1) * (1 - fx) + at(x1, y0, z1) * fx;
  const c11 = at(x0, y1, z1) * (1 - fx) + at(x1, y1, z1) * fx;
  const c0 = c00 * (1 - fy) + c10 * fy;
  const c1 = c01 * (1 - fy) + c11 * fy;
  return c0 * (1 - fz) + c1 * fz;
}

export function pelagic(seed: number, options: PelagicOptions = {}) {
  const mode: PelagicMode = options.mode ?? "evolve";
  const baseNoMutation = options.noMutation ?? false;

  const field = water();
  const sites: Site[] = [];
  const bodies: PelagicBody[] = [];
  const links: StolonLink[] = [];
  const snow: Mote[] = [];
  const seeds: SeedMote[] = [];

  let nutrient = new Int32Array(N);
  let nutrientNext = new Int32Array(N);
  let plume = new Float32Array(N);
  let plumeNext = new Float32Array(N);
  let wakeU = new Float32Array(N);
  let wakeV = new Float32Array(N);
  let wakeW = new Float32Array(N);
  let wakeUNext = new Float32Array(N);
  let wakeVNext = new Float32Array(N);
  let wakeWNext = new Float32Array(N);
  const exudate = new Float32Array(N);

  const bedCols = X * Z;
  const bedSediment = new Int32Array(bedCols);
  const reefMass = new Int32Array(bedCols);
  const reefCellFill = new Float32Array(N);

  let t = 0;
  let serial = 0;
  let growth = 0;
  let births = 0;
  let deaths = 0;
  let predationBites = 0;
  let exudateShared = 0;
  let energyShared = 0;
  let sitesBorn = 0;
  let maxGeneration = 0;

  const cellHead = new Int32Array(N);
  let moteNext = new Int32Array(4096);
  const bodyHead = new Int32Array(N);
  let bodyNext = new Int32Array(1024);

  function isStormActive(tick: number): boolean {
    if (mode === "steady_forcing") return false;
    // Every 10 tank days (9,600 ticks), a 2-day (1,920 tick) conserved upwelling & turbidity storm occurs
    const phase = tick % (10 * DAY);
    return tick >= 5 * DAY && phase >= 5 * DAY && phase < 7 * DAY;
  }

  function tip(s: Site) {
    s.y = round((s.height * (s.mass + 20)) / (s.capacity + 20));
  }

  for (let c = 0; c < bedCols; c++) bedSediment[c] = 8;
  for (let y = 0; y < Y; y++) {
    const perCell = y === 0 ? 4 : y === 1 ? 2 : y === 2 ? 2 : 1;
    for (let z = 0; z < Z; z++) {
      for (let x = 0; x < X; x++) {
        nutrient[x + X * (z + Z * y)] = perCell;
      }
    }
  }

  const occupiedCols = new Set<number>();
  for (let row = 0; row < 3 && sites.length < 22; row++) {
    for (let j = 0; j < 10 && sites.length < 22; j++) {
      if ((row + j) % 4 === 3) continue;
      const id = ++serial;
      const r = key(seed, 0, id);
      const f = 0.06 + (j + 0.5) * 0.088 + ((r & 31) - 15) / 900;
      const bank = abs(f - 0.5) * 2;
      const height =
        (0.14 + (2 - row) * 0.075 + bank ** 2 * (0.50 - row * 0.1)) *
        (0.86 + ((r >>> 5) & 31) / 115);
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
        height: round(H * min(0.65, height)),
        capacity: 90,
        mass: 56 + ((r >>> 20) % 16),
        energy: 40,
        onReef: false,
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

  function spawnBody(
    genome: PelagicGenome,
    shadow: PelagicGenome,
    mass: number,
    energy: number,
    x: number,
    y: number,
    z: number,
    parentId: number,
    founderId: number,
    generation: number,
    cohortTag = 0,
    tp = 1.5,
  ) {
    const id = ++serial;
    const fId = founderId || id;
    const r = key(seed, t, id * 97);
    const gCopy = clonePelagicGenome(genome);
    const sCopy = clonePelagicGenome(shadow);
    bodies.push({
      id,
      x: clip(round(x), margin, W - margin),
      y: clip(round(y), FLOOR_Y, H - 160),
      z: clip(round(z), 140, L - 140),
      parentId,
      founderId: fId,
      cohortTag,
      generation,
      born: t,
      mass,
      energy,
      gut: [],
      genome: gCopy,
      shadow: sCopy,
      geom: buildBodyGeometry(gCopy, mass),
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
      lastExudate: 0,
      lastPhotons: 0,
      tp,
      cooldown: 0,
      digestTick: (r >>> 14) % DIGESTION_PERIOD,
      lastMeal: -1,
      lastFood: null,
      lastDivide: -1,
      meals: 0,
      offspring: 0,
    });
  }

  if (options.initialFounders && options.initialFounders.length > 0) {
    for (let k = 0; k < options.initialFounders.length; k++) {
      const fSpec = options.initialFounders[k];
      const r = key(seed, 29, serial + 1 + k * 43);
      const x = margin + ((r & 4095) * (W - 2 * margin)) / 4096;
      const y = FLOOR_Y + 60 + (((r >>> 12) & 1023) * (H - 360)) / 1024;
      const z = 180 + (((r >>> 22) & 1023) * (L - 360)) / 1024;
      spawnBody(fSpec.genome, fSpec.genome, 8, 95, x, y, z, 0, 0, 0, fSpec.cohortTag);
    }
  } else {
    for (let k = 0; k < 56; k++) {
      const r = key(seed, 29, serial + 1 + k * 43);
      const x = margin + ((r & 4095) * (W - 2 * margin)) / 4096;
      const y = FLOOR_Y + 60 + (((r >>> 12) & 1023) * (H - 360)) / 1024;
      const z = 180 + (((r >>> 22) & 1023) * (L - 360)) / 1024;
      spawnBody(FOUNDER_GENOME, FOUNDER_GENOME, 8, 95, x, y, z, 0, 0, 0, 0);
    }
  }

  for (let j = 0; j < 70; j++) {
    const r = key(seed, 11, serial + 1);
    emit(
      "waste",
      ((r & 4095) * W) / 4096,
      (((r >>> 12) & 1023) * 420) / 1024,
      (((r >>> 22) & 1023) * L) / 1024,
      11,
      8,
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

  function mutateOne(
    g: PelagicGenome,
    r1: number,
    r2: number,
    r3: number,
    r4: number,
  ): PelagicGenome {
    const out = clonePelagicGenome(g);
    const frozen = baseNoMutation || (mode === "stasis" && t >= 15 * DAY);
    if (frozen) return out;
    if ((r1 & 1) === 0) mutateMix(out.ax, r1);
    if ((r2 & 1) === 0) mutateMix(out.lat, r2);
    if ((r3 & 1) === 0) {
      const which = (r3 >>> 2) & 3;
      const stepDir = ((r3 >>> 4) & 1) === 0 ? 1 : -1;
      if (which === 0) {
        const c = out.budN + stepDir;
        if (c >= 0 && c <= 4) out.budN = c;
      } else if (which === 1) {
        const c = out.angle + stepDir;
        if (c >= 1 && c <= 7) out.angle = c;
      } else if (which === 2) {
        const c = out.aspect + stepDir;
        if (c >= 1 && c <= 8) out.aspect = c;
      } else {
        const c = out.axialBias + stepDir;
        if (c >= 0 && c <= 7) out.axialBias = c;
      }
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
      const c = out.prop + (((r4 >>> 2) & 1) === 0 ? 1 : -1);
      if (c >= 3 && c <= 10) out.prop = c;
    }
    if (((r4 >>> 3) & 3) === 0) {
      const c = out.inv + (((r4 >>> 5) & 1) === 0 ? 1 : -1);
      if (c >= 2 && c <= 7) out.inv = c;
    }
    if (((r4 >>> 6) & 3) === 0) {
      const c = out.secrete + (((r4 >>> 8) & 1) === 0 ? 1 : -1);
      if (c >= 0 && c <= 5) out.secrete = c;
    }
    if (((r4 >>> 9) & 3) === 0) {
      const c = out.stickProb + (((r4 >>> 11) & 1) === 0 ? 1 : -1);
      if (c >= 0 && c <= 15) out.stickProb = c;
    }
    const i1 = (r4 >>> 13) % POLICY_LEN;
    const d1 = ((r4 >>> 19) & 1) === 0 ? 1 : -1;
    out.w[i1] = clip(out.w[i1] + d1, -15, 15);
    return out;
  }

  function sedimentTotal(): number {
    let s = 0;
    for (let i = 0; i < bedCols; i++) s += bedSediment[i];
    return s;
  }
  function reefTotal(): number {
    let s = 0;
    for (let i = 0; i < bedCols; i++) s += reefMass[i];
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
    reefCellFill.fill(0);
    for (const s of sites) {
      const i = cell(s);
      field.shade[i] += s.mass;
      field.drag[i] += s.mass >> 1;
    }
    for (const b of bodies) {
      const shade = round(b.geom.photoAreaTop * 0.4 + b.geom.armorShadeArea * 0.5);
      if (shade > 0) field.shade[cell(b)] += shade;
    }
    for (let z = 0; z < Z; z++) {
      for (let x = 0; x < X; x++) {
        const col = x + X * z;
        const rm = reefMass[col];
        if (rm <= 0) continue;
        const layers = min(3, ceil(rm / 14));
        for (let y = 0; y < layers; y++) {
          const ci = x + X * (z + Z * y);
          const lf = clip((rm - y * 14) / 14, 0.15, 1.0);
          reefCellFill[ci] = lf;
          field.drag[ci] += round(lf * 40);
          field.shade[ci] += round(lf * 48);
        }
      }
    }
    currents(field, originTick + t, "ocean");
  }
  refreshWater();

  function stepStolons() {
    if (links.length === 0) return;
    const byId = new Map<number, PelagicBody>();
    for (const b of bodies) byId.set(b.id, b);

    let kept = 0;
    for (let i = 0; i < links.length; i++) {
      const lk = links[i];
      const a = byId.get(lk.aId);
      const b = byId.get(lk.bId);
      if (!a || !b) continue;
      const dx = b.x - a.x,
        dy = b.y - a.y,
        dz = b.z - a.z;
      const dist = hypot(dx, dy, dz);
      if (dist > 260) {
        lk.stretchTicks++;
        if (lk.stretchTicks >= 8) continue;
      } else {
        lk.stretchTicks = 0;
      }
      if (dist > 110) {
        const imp = min(14, (dist - 110) * 0.14);
        const nx = dx / dist,
          ny = dy / dist,
          nz = dz / dist;
        const mA = max(4, a.mass + a.gut.length * 0.5);
        const mB = max(4, b.mass + b.gut.length * 0.5);
        a.vx += (nx * imp) / mA;
        a.vy += (ny * imp) / mA;
        a.vz += (nz * imp) / mA;
        b.vx -= (nx * imp) / mB;
        b.vy -= (ny * imp) / mB;
        b.vz -= (nz * imp) / mB;
      }
      lk.lastFlux = 0;
      links[kept++] = lk;
    }
    links.length = kept;

    if ((t & 3) === 0 && links.length > 0) {
      const snapE = new Map<number, number>();
      const outBudget = new Map<number, number>();
      const inRoom = new Map<number, number>();
      for (const b of bodies) {
        snapE.set(b.id, b.energy);
        outBudget.set(b.id, max(0, floor(b.energy - 18)));
        inRoom.set(b.id, max(0, floor(78 + b.mass * 10 - b.energy)));
      }
      for (const lk of links) {
        const a = byId.get(lk.aId)!;
        const b = byId.get(lk.bId)!;
        const diff = snapE.get(a.id)! - snapE.get(b.id)!;
        const raw = floor(abs(diff) / 8);
        if (raw <= 0) continue;
        if (diff > 0) {
          const flux = min(raw, outBudget.get(a.id)!, inRoom.get(b.id)!);
          if (flux > 0) {
            a.energy -= flux;
            b.energy += flux;
            outBudget.set(a.id, outBudget.get(a.id)! - flux);
            inRoom.set(b.id, inRoom.get(b.id)! - flux);
            lk.lastFlux = flux;
            energyShared += flux;
          }
        } else {
          const flux = min(raw, outBudget.get(b.id)!, inRoom.get(a.id)!);
          if (flux > 0) {
            b.energy -= flux;
            a.energy += flux;
            outBudget.set(b.id, outBudget.get(b.id)! - flux);
            inRoom.set(a.id, inRoom.get(a.id)! - flux);
            lk.lastFlux = -flux;
            energyShared += flux;
          }
        }
      }
    }
  }

  function stepReefAndFlora() {
    for (let c = 0; c < bedCols; c++) {
      const rm = reefMass[c];
      if (rm <= 0) continue;
      if ((key(seed, t, 8191 + c) & 255) < 1 + (rm >> 3)) {
        reefMass[c]--;
        bedSediment[c]++;
      }
    }
    const plantCols = new Set<number>();
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      plantCols.add(s.col);
      if (s.mass >= 64 && s.energy >= 26 && seeds.length < 40 && (key(seed, t, s.id * 67) & 127) === 0) {
        s.mass -= SEED_MASS;
        s.energy -= 16;
        tip(s);
        seeds.push({ id: ++serial, born: t, mass: SEED_MASS, energy: 14, x: s.x, y: max(90, s.y), z: s.z });
      }
    }
    let keptSeeds = 0;
    for (let i = 0; i < seeds.length; i++) {
      const sd = seeds[i];
      const ci = cell(sd);
      const r = key(seed, t, sd.id * 43);
      sd.x = clip(sd.x + (field.u[ci] >> 1) + (r & 15) - 7, 128, W - 128);
      sd.z = clip(sd.z + (field.w[ci] >> 1) + ((r >>> 4) & 15) - 7, 128, L - 128);
      sd.y = clip(sd.y + round(field.v[ci] / 5) - 6, 0, H - 1);
      const col = clip(sd.x >> 9, 0, X - 1) + X * clip(sd.z >> 9, 0, Z - 1);
      if (sd.y === 0) {
        const hasReefSub = reefMass[col] >= 6;
        if (!plantCols.has(col) && sites.length < 36 && field.light[col] > 18 && (bedSediment[col] >= 2 || hasReefSub)) {
          plantCols.add(col);
          const ns: Site = {
            id: ++serial,
            col,
            x: sd.x,
            y: 0,
            z: sd.z,
            height: round(H * (0.28 + ((r >>> 10) & 31) / 95)),
            capacity: 90,
            mass: sd.mass,
            energy: sd.energy,
            onReef: hasReefSub,
          };
          tip(ns);
          sites.push(ns);
          sitesBorn++;
          continue;
        }
      }
      if (t - sd.born >= 360) bedSediment[col] += sd.mass;
      else seeds[keptSeeds++] = sd;
    }
    seeds.length = keptSeeds;
  }

  function stepPhysicalFields() {
    for (let i = 0; i < snow.length; i++) {
      const p = snow[i];
      if (p.energy <= 0) continue;
      plume[cell(p)] += p.source === "feed" ? 9 : p.source === "carcass" ? 6 : 2.5;
    }
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      if (s.mass > BASAL_REFUGE) plume[cell(s)] += (s.mass - BASAL_REFUGE) * 0.16;
    }
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const ci = cell(b);
      plume[ci] += b.mass * 0.25;
      wakeU[ci] = clip(wakeU[ci] + b.mass * b.vx * 0.85, -1800, 1800);
      wakeV[ci] = clip(wakeV[ci] + b.mass * b.vy * 0.85, -1800, 1800);
      wakeW[ci] = clip(wakeW[ci] + b.mass * b.vz * 0.85, -1800, 1800);
    }
    for (let y = 0; y < Y; y++) {
      for (let z = 0; z < Z; z++) {
        for (let x = 0; x < X; x++) {
          const i = x + X * (z + Z * y);
          let ap = plume[i] * 0.46;
          let wu = wakeU[i] * 0.54;
          let wv = wakeV[i] * 0.54;
          let ww = wakeW[i] * 0.54;
          if (x > 0) { ap += plume[i - 1] * 0.065; wu += wakeU[i - 1] * 0.055; wv += wakeV[i - 1] * 0.055; ww += wakeW[i - 1] * 0.055; }
          if (x < X - 1) { ap += plume[i + 1] * 0.065; wu += wakeU[i + 1] * 0.055; wv += wakeV[i + 1] * 0.055; ww += wakeW[i + 1] * 0.055; }
          if (z > 0) { ap += plume[i - X] * 0.065; wu += wakeU[i - X] * 0.055; wv += wakeV[i - X] * 0.055; ww += wakeW[i - X] * 0.055; }
          if (z < Z - 1) { ap += plume[i + X] * 0.065; wu += wakeU[i + X] * 0.055; wv += wakeV[i + X] * 0.055; ww += wakeW[i + X] * 0.055; }
          if (y > 0) { ap += plume[i - X * Z] * 0.065; wu += wakeU[i - X * Z] * 0.055; wv += wakeV[i - X * Z] * 0.055; ww += wakeW[i - X * Z] * 0.055; }
          if (y < Y - 1) { ap += plume[i + X * Z] * 0.065; wu += wakeU[i + X * Z] * 0.055; wv += wakeV[i + X * Z] * 0.055; ww += wakeW[i + X * Z] * 0.055; }
          plumeNext[i] = min(220, ap);
          wakeUNext[i] = wu;
          wakeVNext[i] = wv;
          wakeWNext[i] = ww;
          exudate[i] *= 0.85;
        }
      }
    }
    let tmp = plume; plume = plumeNext; plumeNext = tmp;
    tmp = wakeU; wakeU = wakeUNext; wakeUNext = tmp;
    tmp = wakeV; wakeV = wakeVNext; wakeVNext = tmp;
    tmp = wakeW; wakeW = wakeWNext; wakeWNext = tmp;
  }

  function stepNutrients(storm: boolean) {
    // Episodic storm lifts ledgered sediment faster into N & vertical upwelling; steady_forcing matches mean rate!
    const sedProb = storm ? 8 : mode === "steady_forcing" ? 4 : 3;
    for (let c = 0; c < bedCols; c++) {
      if (bedSediment[c] <= 0) continue;
      if ((key(seed, t, 4099 + c) & 31) < sedProb) {
        bedSediment[c]--;
        nutrient[c]++;
      }
    }
    const upBoost = storm ? 26 : mode === "steady_forcing" ? 10 : 6;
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
          addNbr(x, y + 1, z, (v >> 2) + upBoost, 7);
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

  function stepPhotonsAndAutotrophy(storm: boolean) {
    const s = sky(t + originTick, "ocean");
    const sunSurface = max(0, round(s.sun * 0.44));
    // Storm turbidity raises water attenuation (matched by mean steady_forcing attenuation = 9)
    const waterAbsBase = storm ? 17 : mode === "steady_forcing" ? 9 : 7;

    const cellBodies: PelagicBody[][] = Array.from({ length: N }, () => []);
    for (const b of bodies) {
      b.lastPhotons = 0;
      b.lastExudate = 0;
      cellBodies[cell(b)].push(b);
    }
    const cellSites: Site[][] = Array.from({ length: N }, () => []);
    for (const st of sites) cellSites[cell(st)].push(st);

    for (let z = 0; z < Z; z++) {
      for (let x = 0; x < X; x++) {
        let I = sunSurface;
        for (let y = Y - 1; y >= 0; y--) {
          const ci = x + X * (z + Z * y);
          if (I <= 0) continue;
          const bs = cellBodies[ci];
          const ss = cellSites[ci];
          const weights: number[] = [waterAbsBase + round(reefCellFill[ci] * 34)];
          const siteOffset = 1 + bs.length * 2;
          for (let k = 0; k < bs.length; k++) weights.push(max(0, round(bs[k].geom.photoAreaTop * 2.2)));
          for (let k = 0; k < bs.length; k++) weights.push(max(0, round(bs[k].geom.armorShadeArea * 1.4)));
          for (let k = 0; k < ss.length; k++) weights.push(max(1, round(ss[k].mass * 0.42)));

          let A = 0;
          for (let k = 0; k < weights.length; k++) A += weights[k];
          const absorbed = floor((I * A) / (Q_LIGHT + A));
          I -= absorbed;
          if (absorbed <= 0) continue;
          const shares = new Array<number>(weights.length).fill(0);
          apportionIntegers(absorbed, weights, shares, (t + ci) % weights.length);

          for (let k = 0; k < bs.length; k++) {
            const phi = shares[1 + k];
            if (phi <= 0) continue;
            const b = bs[k];
            b.lastPhotons = phi;
            const gained = phi * 0.92;
            const eCap = 78 + b.mass * 10;
            const before = b.energy;
            b.energy = min(eCap, b.energy + gained);
            const overflow = max(0, before + gained - eCap);
            if (overflow > 0.4) {
              exudate[ci] = min(40, exudate[ci] + min(2.0, overflow * 0.5));
            }
            b.tp = b.tp * 0.965 + 1.0 * 0.035;
          }
          for (let k = 0; k < ss.length; k++) {
            const phi = shares[siteOffset + k];
            if (phi <= 0) continue;
            ss[k].energy = min(130, ss[k].energy + phi * 0.72);
          }
        }
      }
    }

    for (let ci = 0; ci < N; ci++) {
      if (exudate[ci] < 0.25) continue;
      const bs = cellBodies[ci];
      for (let k = 0; k < bs.length && exudate[ci] >= 0.25; k++) {
        const b = bs[k];
        if (totalJaw(b.genome) + totalGut(b.genome) < 6) continue;
        const eCap = 78 + b.mass * 10;
        if (b.energy >= eCap - 2) continue;
        const draw = min(1.8, exudate[ci]);
        exudate[ci] -= draw;
        const gained = draw * 0.75;
        b.energy = min(eCap, b.energy + gained);
        b.lastExudate = gained;
        exudateShared += gained;
      }
    }

    for (let ci = 0; ci < N; ci++) {
      if (nutrient[ci] <= 0) continue;
      const reqBodies = cellBodies[ci].filter(
        (b) => b.geom.photoAreaTop > 1.2 && b.energy >= TISSUE_BUILD_COST + 12 && b.mass < b.genome.divMass + 2,
      );
      const reqSites = cellSites[ci].filter((st) => st.energy >= 12 && st.mass < st.capacity);
      const totalReq = reqBodies.length + reqSites.length;
      if (totalReq === 0) continue;
      const start = key(seed, t, ci * 53) % totalReq;
      for (let k = 0; k < totalReq && nutrient[ci] > 0; k++) {
        const idx = (start + k) % totalReq;
        if (idx < reqBodies.length) {
          const b = reqBodies[idx];
          nutrient[ci]--;
          b.energy -= TISSUE_BUILD_COST;
          b.mass++;
          b.tp = b.tp * 0.85 + 1.0 * 0.15;
          b.geom = buildBodyGeometry(b.genome, b.mass);
        } else {
          const st = reqSites[idx - reqBodies.length];
          nutrient[ci]--;
          st.energy -= 12;
          st.mass++;
          tip(st);
          growth++;
        }
      }
    }
  }

  function stepSnow(storm: boolean) {
    let n = 0;
    for (let k = 0; k < snow.length; k++) {
      const p = snow[k];
      const i = cell(p);
      const r = key(seed, t, p.id);
      if (p.energy > 0 && (t - p.born) % 28 === 27) p.energy = max(0, p.energy - 1);
      const sink = p.source === "waste" ? 11 : p.source === "carcass" ? 9 : 5;
      if (storm && p.settled >= 0 && (r & 15) === 0) {
        // Storm turbidity resuspends settled detritus upward (exact matter conservation!)
        p.settled = -1;
        p.y = min(H - 200, p.y + 180);
      }
      if (p.settled === -1) {
        p.x = clip(p.x + (field.u[i] >> 1) + (r & 7) - 3, 0, W - 1);
        p.z = clip(p.z + (field.w[i] >> 1) + ((r >>> 4) & 7) - 3, 0, L - 1);
        p.y = clip(p.y + round(field.v[i] / 5) - sink + (storm ? 4 : 0), 0, H - 1);
      } else {
        p.x = clip(p.x + (field.u[i] >> 4) + ((r & 3) - 1), 0, W - 1);
        p.z = clip(p.z + (field.w[i] >> 4) + (((r >>> 2) & 3) - 1), 0, L - 1);
      }
      if (p.y === 0 && p.settled === -1) p.settled = t;
      const settleLife = p.energy === 0 ? 30 : 170;
      if (p.settled >= 0 && t - p.settled >= settleLife) {
        bedSediment[(p.x >> 9) + X * (p.z >> 9)]++;
      } else {
        snow[n++] = p;
      }
    }
    snow.length = n;
  }

  function rebuildGrids() {
    cellHead.fill(-1);
    if (moteNext.length < snow.length) moteNext = new Int32Array(max(snow.length * 2, 4096));
    for (let i = 0; i < snow.length; i++) {
      if (snow[i].energy <= 0) continue;
      const c = cell(snow[i]);
      moteNext[i] = cellHead[c];
      cellHead[c] = i;
    }
    bodyHead.fill(-1);
    if (bodyNext.length < bodies.length) bodyNext = new Int32Array(max(bodies.length * 2, 1024));
    for (let i = 0; i < bodies.length; i++) {
      const c = cell(bodies[i]);
      bodyNext[i] = bodyHead[c];
      bodyHead[c] = i;
    }
  }

  function totalJaw(g: MorphGenome) { return g.ax.jaw + g.lat.jaw; }
  function totalGut(g: MorphGenome) { return g.ax.gut + g.lat.gut; }
  function gutCapacity(mass: number, g: MorphGenome): number { return 2 + (totalGut(g) >> 2) + (mass >> 3); }

  function tryMouthContactFeed(
    b: PelagicBody,
    selfIdx: number,
    axX: number,
    axY: number,
    axZ: number,
    preyBitten: Uint8Array,
    r: number,
  ): boolean {
    if (b.cooldown > 0 || b.gut.length >= gutCapacity(b.mass, b.genome)) return false;
    const geom = b.geom;
    const mouthReach = 128 + round(geom.reach * 46);
    const reach2 = mouthReach * mouthReach;
    const mouthPt: Point = {
      x: clip(round(b.x + axX * 42), 0, W - 1),
      y: clip(round(b.y + axY * 42), 0, H - 1),
      z: clip(round(b.z + axZ * 42), 0, L - 1),
    };
    const mCell = cell(mouthPt);

    let idx = cellHead[mCell];
    while (idx !== -1) {
      const p = snow[idx];
      if (p.energy > 0 && dist2(mouthPt, p) <= reach2) {
        b.cooldown = HANDLING_COOLDOWN;
        const gFrac = totalGut(b.genome) / 16;
        const contactBoost = b.normalLoad > 0 ? min(0.32, geom.bedContactArea * 0.045) : 0;
        const prob = clip(0.16 + 0.65 * gFrac * gFrac + contactBoost, 0.16, 0.92);
        if ((r & 1023) < round(prob * 1024)) {
          b.gut.push({ energy: p.energy, refractory: p.refractory, origin: "detritus", tp: p.tp });
          b.lastMeal = t;
          b.lastFood = { x: p.x, y: p.y, z: p.z, id: p.id, origin: "detritus" };
          b.meals++;
          p.energy = -1;
          return true;
        }
        return false;
      }
      idx = moteNext[idx];
    }

    if (totalJaw(b.genome) >= 2) {
      for (let i = 0; i < sites.length; i++) {
        const s = sites[i];
        if (s.mass <= BASAL_REFUGE) continue;
        if (dist2(mouthPt, s) <= reach2) {
          b.cooldown = HANDLING_COOLDOWN;
          const jFrac = totalJaw(b.genome) / 16;
          const prob = clip((0.08 + 0.78 * jFrac * jFrac) * geom.jawCrushFactor, 0.06, 0.92);
          if ((r & 1023) < round(prob * 1024)) {
            s.mass--;
            tip(s);
            b.gut.push({ energy: 24, refractory: 5, origin: "leaf", tp: 1.0 });
            b.lastMeal = t;
            b.lastFood = { x: s.x, y: s.y, z: s.z, id: s.id, origin: "leaf" };
            b.meals++;
            return true;
          }
          return false;
        }
      }
    }

    if (totalJaw(b.genome) >= 3) {
      let bIdx = bodyHead[mCell];
      while (bIdx !== -1) {
        if (bIdx !== selfIdx && !preyBitten[bIdx]) {
          const prey = bodies[bIdx];
          if (prey.mass >= MIN_MASS && dist2(mouthPt, prey) <= reach2) {
            const j = totalJaw(b.genome);
            const jawForce = j * j * 1.45 * geom.jawCrushFactor;
            if (jawForce > prey.geom.toughness) {
              b.cooldown = HANDLING_COOLDOWN + 2;
              const prob = clip((jawForce - prey.geom.toughness) / (jawForce + 18), 0.14, 0.85);
              if ((r & 1023) < round(prob * 1024)) {
                preyBitten[bIdx] = 1;
                predationBites++;
                const eTake = min(floor(prey.energy / max(1, prey.mass)), 16);
                prey.mass--;
                prey.energy = max(0, prey.energy - eTake);
                if (prey.mass >= MIN_MASS) prey.geom = buildBodyGeometry(prey.genome, prey.mass);
                b.gut.push({ energy: max(6, eTake + 9), refractory: 2, origin: "prey", tp: prey.tp });
                b.lastMeal = t;
                b.lastFood = { x: prey.x, y: prey.y, z: prey.z, id: prey.id, origin: "prey" };
                b.meals++;
                return true;
              }
              return false;
            }
          }
        }
        bIdx = bodyNext[bIdx];
      }
    }
    return false;
  }

  function digest(b: PelagicBody) {
    b.digestTick = (b.digestTick + 1) % DIGESTION_PERIOD;
    if (b.digestTick !== 0 || b.gut.length === 0) return;
    const item = b.gut.shift()!;
    const gFrac = totalGut(b.genome) / 16;
    const eff =
      item.refractory === 0
        ? 0.82
        : item.refractory <= 3
          ? 0.65 + 0.25 * gFrac
          : item.refractory <= 6
            ? 0.30 + 0.56 * gFrac
            : 0.10 + 0.78 * gFrac;
    const gained = item.energy * eff;
    const eCap = 78 + b.mass * 10;
    b.energy = min(eCap, b.energy + gained);
    b.tp = b.tp * 0.85 + (item.tp + 1.0) * 0.15;

    if (b.mass < b.genome.divMass + 2 && b.energy >= TISSUE_BUILD_COST + 16) {
      b.energy -= TISSUE_BUILD_COST;
      b.mass++;
      b.geom = buildBodyGeometry(b.genome, b.mass);
    } else {
      const unextracted = max(0, item.energy - gained);
      const wasteEnergy = item.refractory >= 10 ? 0 : min(10, floor(unextracted * 0.6));
      if (wasteEnergy === 0) nutrient[cell(b)]++;
      else emit("waste", b.x, max(0, b.y - 40), b.z, wasteEnergy, 10, item.tp);
    }
  }

  function step() {
    t++;
    const storm = isStormActive(t);
    refreshWater();
    stepStolons();
    stepReefAndFlora();
    stepPhysicalFields();
    stepNutrients(storm);
    stepPhotonsAndAutotrophy(storm);
    stepSnow(storm);
    rebuildGrids();

    const nBodies = bodies.length;
    const preyBitten = new Uint8Array(nBodies);
    const nextState = new Array<{
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      vz: number;
      yaw: number;
      pitch: number;
      vyaw: number;
      vpitch: number;
      stroking: boolean;
      strokeForce: number;
      normalLoad: number;
      tractionForce: number;
      locoBurn: number;
    }>(nBodies);

    for (let i = 0; i < nBodies; i++) {
      const b = bodies[i];
      if (b.cooldown > 0) b.cooldown--;
      const ci = cell(b);
      const flowScale = b.y < 140 ? 0.16 : 0.42;
      const slipU = clip((wakeU[ci] - b.mass * b.vx * 0.46) / 180, -8, 8);
      const slipV = clip((wakeV[ci] - b.mass * b.vy * 0.46) / 180, -6, 6);
      const slipW = clip((wakeW[ci] - b.mass * b.vz * 0.46) / 180, -8, 8);
      const uEff = field.u[ci] * flowScale + slipU;
      const vEff = field.v[ci] * flowScale + slipV;
      const wEff = field.w[ci] * flowScale + slipW;
      const geom = b.geom;
      const r = key(seed, t, b.id * 41);

      const cp = cos(b.pitch), sp = msin(b.pitch), cy = cos(b.yaw), sy = msin(b.yaw);
      const fx0 = cp * cy, fy0 = sp, fz0 = cp * sy;
      const rx0 = -sy, rz0 = cy;
      const ux0 = -sp * cy, uy0 = cp, uz0 = -sp * sy;

      tryMouthContactFeed(b, i, fx0, fy0, fz0, preyBitten, r ^ 0x51a7);

      const span = b.genome.whiskerLen * 128;
      const cL = sampleField3D(plume, b.x - rx0 * span, b.y, b.z - rz0 * span);
      const cR = sampleField3D(plume, b.x + rx0 * span, b.y, b.z + rz0 * span);
      const cU = sampleField3D(plume, b.x + ux0 * span, b.y + uy0 * span, b.z + uz0 * span);
      const cD = sampleField3D(plume, b.x - ux0 * span, b.y - uy0 * span, b.z - uz0 * span);
      const chemoLR = clip((cL - cR) / 14, -1, 1);
      const chemoUD = clip((cU - cD) / 14, -1, 1);
      const chemoSum = clip((cL + cR + cU + cD) / 80 - 0.5, -1, 1);

      const eyeGain = b.genome.eyeSize / 4;
      const lUp = sampleField3D(field.light, b.x, b.y + 260, b.z);
      const lDn = sampleField3D(field.light, b.x, b.y - 260, b.z);
      const lightGrad = clip(((lUp - lDn) / 180) * eyeGain, -1, 1);

      const wakeGain = b.genome.wakeSense / 4;
      const wLu = sampleField3D(wakeU, b.x - rx0 * 240, b.y, b.z - rz0 * 240);
      const wLw = sampleField3D(wakeW, b.x - rx0 * 240, b.y, b.z - rz0 * 240);
      const wRu = sampleField3D(wakeU, b.x + rx0 * 240, b.y, b.z + rz0 * 240);
      const wRw = sampleField3D(wakeW, b.x + rx0 * 240, b.y, b.z + rz0 * 240);
      const wakeLR = clip(((hypot(wLu, wLw) - hypot(wRu, wRw)) / 220) * wakeGain, -1, 1);
      const wakeAlign = clip(((wakeU[ci] * rx0 + wakeW[ci] * rz0) / 260) * wakeGain, -1, 1);
      const wakeMag = clip((hypot(wakeU[ci], wakeV[ci], wakeW[ci]) / 360) * wakeGain, 0, 1);

      const eCap = 78 + b.mass * 10;
      const energyNorm = clip((b.energy / eCap) * 2 - 1, -1, 1);
      const gutNorm = clip((b.gut.length / max(1, gutCapacity(b.mass, b.genome))) * 2 - 1, -1, 1);

      const ctrl = evalWebPolicy(
        b.genome.w,
        { chemoLR, chemoUD, chemoSum, lightGrad, wakeLR, wakeAlign, wakeMag, energyNorm, gutNorm },
        "evolve",
      );

      const iRot = max(0.8, geom.rotInertia / 12);
      const maxTorque = 0.14 + 0.03 * geom.turnLever;
      const yawTorque = clip(ctrl.yawCmd * maxTorque, -maxTorque, maxTorque);
      const pitchTorque = clip(ctrl.pitchCmd * maxTorque * 0.85, -maxTorque * 0.85, maxTorque * 0.85);
      const newVyaw = (b.vyaw + yawTorque / iRot) * 0.65;
      const newVpitch = (b.vpitch + pitchTorque / iRot) * 0.65;
      const newYaw = wrapAngle(b.yaw + newVyaw);
      const newPitch = clip(b.pitch + newVpitch, -1.0, 1.0);
      const turnCost = (abs(yawTorque) + abs(pitchTorque)) * iRot * 0.015;

      const axX = cos(newPitch) * cos(newYaw);
      const axY = msin(newPitch);
      const axZ = cos(newPitch) * msin(newYaw);

      const stroking = b.cycleTick < b.genome.duty;
      const cycleImpulse = 38 + 26 * geom.thrustLever;
      const rawT = stroking ? ctrl.throttle * (cycleImpulse / b.genome.duty) : 0;

      const waterDensity = 222 - round((b.y / H) * 78) - round((field.heat[ci] - 180) * 0.14);
      const fBuoy = clip((waterDensity - (geom.netDensity + 3 * b.gut.length)) * 0.78, -58, 58);

      const mEff = max(4, b.mass + b.gut.length * 0.5);
      const onBed = b.y <= FLOOR_Y && fBuoy < 0;
      const chi = onBed ? clip(-fBuoy / 36, 0, 1) : 0;
      const waterT = (1 - chi) * rawT;

      let fx = waterT * axX;
      let fy = fBuoy + waterT * axY;
      let fz = waterT * axZ;

      const bx0 = b.x >> 9, by0 = b.y >> 9, bz0 = b.z >> 9;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = by0 + dy; if (ny < 0 || ny >= Y) continue;
        for (let dz = -1; dz <= 1; dz++) {
          const nz = bz0 + dz; if (nz < 0 || nz >= Z) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = bx0 + dx; if (nx < 0 || nx >= X) continue;
            let oIdx = bodyHead[nx + X * (nz + Z * ny)];
            while (oIdx !== -1) {
              if (oIdx !== i) {
                const o = bodies[oIdx];
                const dxp = b.x - o.x, dyp = b.y - o.y, dzp = b.z - o.z;
                const d2 = dxp * dxp + dyp * dyp + dzp * dzp;
                if (d2 > 0 && d2 < 200 * 200) {
                  const d = sqrt(d2);
                  const f = ((200 - d) / 200) * 24;
                  fx += (dxp / d) * f; fy += (dyp / d) * f * 0.5; fz += (dzp / d) * f;
                }
              }
              oIdx = bodyNext[oIdx];
            }
          }
        }
      }

      let nvx = b.vx + fx / mEff;
      let nvy = b.vy + fy / mEff;
      let nvz = b.vz + fz / mEff;

      const rFill = reefCellFill[ci];
      const activeDragMult = (stroking ? 2.0 : 1.0) * (rFill > 0 ? 1 + rFill * (0.4 + 0.14 * geom.frontalDrag) : 1.0);
      const ca = 0.0024 * activeDragMult * geom.frontalDrag;
      const cl = 0.0032 * activeDragMult * geom.lateralDrag;
      const [wx1, wy1, wz1] = applyImplicitQuadDrag(nvx - uEff, nvy - vEff, nvz - wEff, axX, axY, axZ, ca, cl, mEff);
      nvx = uEff + wx1; nvy = vEff + wy1; nvz = wEff + wz1;

      let normalLoad = 0, tractionForce = 0, bedWork = 0;
      if (b.y <= FLOOR_Y && nvy < 0) {
        normalLoad = -mEff * nvy;
        nvy = 0;
        const horizAim = hypot(axX, axZ);
        if (chi * rawT > 0 && horizAim > 1e-4 && normalLoad > 0) {
          const mu = 1.3 + min(0.8, geom.bedContactArea * 0.15);
          tractionForce = min(chi * rawT, mu * normalLoad);
          const hx = axX / horizAim, hz = axZ / horizAim;
          const vhBefore = nvx * hx + nvz * hz;
          const dv = tractionForce / mEff;
          nvx += hx * dv; nvz += hz * dv;
          bedWork = max(0, tractionForce * (vhBefore + 0.5 * dv)) / 12000;
          nvx *= 0.88; nvz *= 0.88;
        } else { nvx *= 0.72; nvz *= 0.72; }
      }

      const relAlongA = (nvx - uEff) * axX + (nvy - vEff) * axY + (nvz - wEff) * axZ;
      const slipCost = (waterT * waterT) / (26000 * (geom.thrustLever * 0.35 + 1.5));
      const mechWork = max(0, waterT * relAlongA) / 14000;
      const locoBurn = mechWork + slipCost + bedWork + turnCost;

      let nxPos = b.x + nvx, nyPos = b.y + nvy, nzPos = b.z + nvz, finalYaw = newYaw;
      if (nyPos <= FLOOR_Y) { nyPos = FLOOR_Y; if (nvy < 0) nvy = 0; }
      else if (nyPos > H - 160) { nyPos = H - 160; if (nvy > 0) nvy = 0; }
      if (nxPos < margin) { nxPos = margin; if (nvx < 0) { nvx = -nvx * 0.6; finalYaw = wrapAngle(PI - finalYaw); } }
      else if (nxPos > W - margin) { nxPos = W - margin; if (nvx > 0) { nvx = -nvx * 0.6; finalYaw = wrapAngle(PI - finalYaw); } }
      if (nzPos < 140) { nzPos = 140; if (nvz < 0) { nvz = -nvz * 0.6; finalYaw = wrapAngle(-finalYaw); } }
      else if (nzPos > L - 140) { nzPos = L - 140; if (nvz > 0) { nvz = -nvz * 0.6; finalYaw = wrapAngle(-finalYaw); } }

      nextState[i] = {
        x: round(nxPos), y: round(nyPos), z: round(nzPos),
        vx: nvx, vy: nvy, vz: nvz, yaw: finalYaw, pitch: newPitch,
        vyaw: newVyaw, vpitch: newVpitch, stroking, strokeForce: rawT,
        normalLoad, tractionForce, locoBurn,
      };
    }

    let keptMotes = 0;
    for (let i = 0; i < snow.length; i++) if (snow[i].energy >= 0) snow[keptMotes++] = snow[i];
    snow.length = keptMotes;

    const alive: PelagicBody[] = [];
    const newborns: PelagicBody[] = [];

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

      // Conserved calcified reef deposition
      if (
        b.genome.secrete > 0 &&
        ((t + b.id) & 63) === 0 &&
        b.y <= FLOOR_Y + 32 &&
        b.mass > MIN_MASS + b.genome.secrete &&
        b.energy >= 24 + b.genome.secrete * 4
      ) {
        const col = clip(b.x >> 9, 0, X - 1) + X * clip(b.z >> 9, 0, Z - 1);
        if (reefMass[col] < 44) {
          const dep = min(b.genome.secrete, 44 - reefMass[col]);
          b.mass -= dep;
          b.energy -= dep * 3;
          reefMass[col] += dep;
          b.geom = buildBodyGeometry(b.genome, b.mass);
        }
      }

      const ci = cell(b);
      const age = t - b.born;
      const wear = age > 1500 ? (age - 1500) / 2400 : 0;
      const baseMaint = (b.mass * (7.2 + field.heat[ci] / 95)) / 620;
      const segMaint = b.geom.segCount * 0.02;
      const burn = max(0.11, baseMaint + segMaint + st.locoBurn + wear);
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

      // Conserved variable-clutch reproduction + optional stolon adhesion + realized-pedigree shadow mutation!
      const divThresholdEnergy = 26 + b.genome.divMass * 2;
      let parentDiedSemel = false;
      if (b.mass >= b.genome.divMass && b.energy >= divThresholdEnergy) {
        const oldMass = b.mass;
        const budget = floor((oldMass * b.genome.inv) / 8);
        const propM = b.genome.prop;
        const nClutch = min(4, floor(budget / propM));
        const packCost = 4 + 6 * nClutch;
        if (nClutch >= 1 && b.energy >= packCost + nClutch * 14) {
          const remMass = oldMass - nClutch * propM;
          const semel = remMass < MIN_MASS;
          const rStick = key(seed, t, b.id * 613 + births);
          const wantStick =
            !semel &&
            nClutch === 1 &&
            links.length < 240 &&
            (rStick & 15) < b.genome.stickProb &&
            b.energy >= packCost + nClutch * 14 + LINK_ENERGY_COST;
          const eAvail = b.energy - packCost - (wantStick ? LINK_ENERGY_COST : 0);
          const eCapProp = 78 + propM * 10;
          const eEach = semel ? min(eCapProp, floor(eAvail / nClutch)) : min(eCapProp, floor((eAvail * propM) / oldMass));

          if (semel) {
            deaths++;
            nutrient[ci] += remMass;
            for (let u = 0; u < b.gut.length; u++) {
              const item = b.gut[u];
              const rk = key(seed, t, b.id * 173 + u);
              emit("carcass", b.x + (rk & 63) - 32, b.y + ((rk >>> 6) & 63) - 32, b.z + ((rk >>> 12) & 63) - 32, item.energy, item.refractory, item.tp);
            }
            b.mass = 0;
            b.energy = 0;
            b.gut.length = 0;
            parentDiedSemel = true;
          } else {
            b.mass = remMass;
            b.energy = min(78 + remMass * 10, eAvail - nClutch * eEach);
            b.lastDivide = t;
            b.offspring += nClutch;
            b.geom = buildBodyGeometry(b.genome, b.mass);
          }

          const nextGen = b.generation + 1;
          if (nextGen > maxGeneration) maxGeneration = nextGen;

          for (let cIdx = 0; cIdx < nClutch; cIdx++) {
            const r1 = key(seed, t, b.id * 257 + births + cIdx * 17);
            const r2 = key(seed, t, b.id * 521 + births + cIdx * 31);
            const r3 = key(seed, t, b.id * 773 + births + cIdx * 47);
            const r4 = key(seed, t, b.id * 1031 + births + cIdx * 61);
            const childGenome = mutateOne(b.genome, r1, r2, r3, r4);
            // Independent PRNG draws on EXACT SAME pedigree for realized-pedigree shadow genome!
            const sr1 = key(seed ^ 0x5a5a, t, b.id * 263 + births + cIdx * 19);
            const sr2 = key(seed ^ 0x5a5a, t, b.id * 541 + births + cIdx * 37);
            const sr3 = key(seed ^ 0x5a5a, t, b.id * 787 + births + cIdx * 53);
            const sr4 = key(seed ^ 0x5a5a, t, b.id * 1049 + births + cIdx * 67);
            const childShadow = mutateOne(b.shadow, sr1, sr2, sr3, sr4);
            births++;

            const childId = ++serial;
            const ang = (2 * PI * cIdx) / nClutch + ((r1 & 63) / 64) * 0.5;
            newborns.push({
              id: childId,
              x: clip(round(b.x + cos(ang) * 64), margin, W - margin),
              y: clip(round(b.y + ((r2 & 31) - 15)), FLOOR_Y, H - 160),
              z: clip(round(b.z + msin(ang) * 48), 140, L - 140),
              parentId: b.id,
              founderId: b.founderId,
              cohortTag: b.cohortTag,
              generation: nextGen,
              born: t,
              mass: propM,
              energy: eEach,
              gut: [],
              genome: childGenome,
              shadow: childShadow,
              geom: buildBodyGeometry(childGenome, propM),
              vx: b.vx, vy: b.vy, vz: b.vz,
              yaw: wrapAngle(b.yaw + ang * 0.4), pitch: b.pitch,
              vyaw: 0, vpitch: 0, cycleTick: r2 & 7,
              stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
              lastExudate: 0, lastPhotons: 0, tp: b.tp,
              cooldown: HANDLING_COOLDOWN, digestTick: r2 % DIGESTION_PERIOD,
              lastMeal: -1, lastFood: null, lastDivide: t, meals: 0, offspring: 0,
            });
            if (wantStick && cIdx === 0) {
              links.push({ aId: b.id, bId: childId, stretchTicks: 0, lastFlux: 0 });
            }
          }
        }
      }

      if (!parentDiedSemel) alive.push(b);
    }

    bodies.length = 0;
    for (let i = 0; i < alive.length; i++) bodies.push(alive[i]);
    for (let i = 0; i < newborns.length; i++) bodies.push(newborns[i]);

    // Prune dead-endpoint stolon links atomically before returning!
    const liveIds = new Set<number>();
    for (let i = 0; i < bodies.length; i++) liveIds.add(bodies[i].id);
    let keptEnd = 0;
    for (let i = 0; i < links.length; i++) {
      if (liveIds.has(links[i].aId) && liveIds.has(links[i].bId)) links[keptEnd++] = links[i];
    }
    links.length = keptEnd;
  }

  function matter() {
    let sum = sedimentTotal() + reefTotal() + nutrientTotal() + snow.length;
    for (let i = 0; i < seeds.length; i++) sum += seeds[i].mass;
    for (let i = 0; i < sites.length; i++) sum += sites[i].mass;
    for (let i = 0; i < bodies.length; i++) sum += bodies[i].mass + bodies[i].gut.length;
    return sum;
  }

  function check() {
    for (let i = 0; i < N; i++) {
      if (!Number.isInteger(nutrient[i]) || nutrient[i] < 0) throw Error(`Invalid N at ${i}`);
    }
    for (let c = 0; c < bedCols; c++) {
      if (!Number.isInteger(reefMass[c]) || reefMass[c] < 0) throw Error(`Invalid reef at ${c}`);
    }
    if (matter() !== TOTAL_MATTER) {
      throw Error(`Matter imbalance at t=${t}: got ${matter()}, expected ${TOTAL_MATTER}`);
    }
    const liveIds = new Set<number>();
    for (const b of bodies) {
      liveIds.add(b.id);
      if (!Number.isInteger(b.mass) || b.mass < MIN_MASS || !validatePelagicGenome(b.genome)) {
        throw Error(`Invalid PelagicBody ${b.id} at t=${t}`);
      }
    }
    for (const lk of links) {
      if (!liveIds.has(lk.aId) || !liveIds.has(lk.bId)) {
        throw Error(`Dangling link (${lk.aId},${lk.bId}) at t=${t}`);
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
    reefTotal,
    isStormActive: () => isStormActive(t),
    field,
    get nutrient() { return nutrient; },
    reefMass,
    sites,
    seeds,
    bodies,
    links,
    snow,
    mode,
    sky: () => sky(t + originTick, "ocean"),
    get t() { return t; },
    get growth() { return growth; },
    get births() { return births; },
    get deaths() { return deaths; },
    get predationBites() { return predationBites; },
    get exudateShared() { return exudateShared; },
    get energyShared() { return energyShared; },
    get sitesBorn() { return sitesBorn; },
    get maxGeneration() { return maxGeneration; },
    get totalMatter() { return TOTAL_MATTER; },
  };
}

export type Pelagic = ReturnType<typeof pelagic>;
export { DAY, H, L, W };
