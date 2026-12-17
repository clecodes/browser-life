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
  sin,
  sky,
  water,
  type Point,
} from "../tidepool/water.ts";
import { applyImplicitQuadDrag } from "../propel/model.ts";
import {
  buildBodyGeometry,
  divLabourL1,
  mixSum,
  type BodyGeometry,
  type MorphGenome,
  type TissueMix,
} from "../morph/geometry.ts";

export type OntogenyMode = "evolve" | "fixed_split" | "no_ontogeny" | "both_off";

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

export interface OntogenyGenome extends MorphGenome {
  prop: number; // 3..10: propagule structural mass
  inv: number; // 2..7: eighths of structural mass invested per breeding event
  meta: number; // 4..20: metamorphosis mass threshold
  jax: TissueMix; // juvenile axial tissue mix (sum === 8)
  jlat: TissueMix; // juvenile lateral tissue mix (sum === 8)
}

export interface BirthRecord {
  tick: number;
  prop: number;
  inv: number;
  clutch: number;
  semelparous: boolean;
  metaDist: number;
  hasMetaWindow: boolean;
}

export interface OntogenyBody extends Point {
  id: number;
  parentId: number;
  founderId: number;
  generation: number;
  born: number;
  birthMass: number;
  mass: number;
  energy: number;
  gut: GutItem[];
  genome: OntogenyGenome;
  expr: MorphGenome; // active expressed anatomy (juvenile if mass < meta & ontogeny on, else adult)
  isJuvenile: boolean;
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
  tp: number;
  cooldown: number;
  digestTick: number;
  lastMeal: number;
  lastFood: (Point & { id: number; origin: FoodOrigin }) | null;
  lastDivide: number;
  lastClutch: number;
  lastMeta: number;
  meals: number;
  offspring: number;
}

export interface OntogenyOptions {
  mode?: OntogenyMode;
  noMutation?: boolean;
}

export const MIN_MASS = 3;
export const FLOOR_Y = 58;
export const ROOT_REFUGE = 28;
export const TISSUE_BUILD_COST = 14;
export const CATABOLISM_RETURN = 9;
export const CARCASS_ENERGY = 9;
export const DIV_ENERGY_COST = 10;
export const HANDLING_COOLDOWN = 6;
export const DIGESTION_PERIOD = 3;
export const SENSE_RADIUS = 768;
export const SENSE_RADIUS2 = SENSE_RADIUS * SENSE_RADIUS;
export const Q_LIGHT = 115;

export const FOUNDER_GENOME: OntogenyGenome = {
  budN: 2,
  angle: 4,
  aspect: 4,
  axialBias: 3,
  ax: { photo: 2, jaw: 2, gut: 1, fin: 2, vac: 1 },
  lat: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
  duty: 5,
  divMass: 14,
  prop: 7,
  inv: 4,
  meta: 4, // founder starts as direct developer (prop=7 >= meta=4)
  jax: { photo: 2, jaw: 2, gut: 1, fin: 2, vac: 1 },
  jlat: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
};

const round = Math.round;
const { cos, sin: msin, sqrt, atan2, hypot, abs, max, min, PI, floor } = Math;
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

export function cloneOntogenyGenome(g: OntogenyGenome): OntogenyGenome {
  return {
    ...g,
    ax: { ...g.ax },
    lat: { ...g.lat },
    jax: { ...g.jax },
    jlat: { ...g.jlat },
  };
}

export function metaDistance(g: OntogenyGenome): number {
  return divLabourL1(g.jax, g.ax) + divLabourL1(g.jlat, g.lat);
}

export function ontogenyActive(mode: OntogenyMode): boolean {
  return mode === "evolve" || mode === "fixed_split";
}

export function variableReproActive(mode: OntogenyMode): boolean {
  return mode === "evolve" || mode === "no_ontogeny";
}

export function expressedGenome(
  g: OntogenyGenome,
  mass: number,
  mode: OntogenyMode,
): { expr: MorphGenome; isJuvenile: boolean } {
  const isJuv = ontogenyActive(mode) && mass < g.meta;
  const expr: MorphGenome = isJuv
    ? {
        budN: g.budN,
        angle: g.angle,
        aspect: g.aspect,
        axialBias: g.axialBias,
        ax: g.jax,
        lat: g.jlat,
        duty: g.duty,
        divMass: g.divMass,
      }
    : {
        budN: g.budN,
        angle: g.angle,
        aspect: g.aspect,
        axialBias: g.axialBias,
        ax: g.ax,
        lat: g.lat,
        duty: g.duty,
        divMass: g.divMass,
      };
  return { expr, isJuvenile: isJuv };
}

export function validateOntogenyGenome(g: OntogenyGenome): boolean {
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
  return (
    okMix(g.ax) &&
    okMix(g.lat) &&
    okMix(g.jax) &&
    okMix(g.jlat) &&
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
    Number.isInteger(g.meta) &&
    g.meta >= 4 &&
    g.meta <= 20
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

export function ontogeny(seed: number, options: OntogenyOptions = {}) {
  const mode: OntogenyMode = options.mode ?? "evolve";
  const noMutation = options.noMutation ?? false;

  const field = water();
  const sites: Site[] = [];
  const bodies: OntogenyBody[] = [];
  const snow: Mote[] = [];
  const birthLog: BirthRecord[] = [];

  let nutrient = new Int32Array(N);
  let nutrientNext = new Int32Array(N);
  const bedCols = X * Z;
  const bedSediment = new Int32Array(bedCols);

  let t = 0;
  let serial = 0;
  let growth = 0;
  let births = 0;
  let deaths = 0;
  let predationBites = 0;
  let metamorphoses = 0;
  let semelparousEvents = 0;
  let maxGeneration = 0;

  const cellHead = new Int32Array(N);
  let moteNext = new Int32Array(4096);
  const bodyHead = new Int32Array(N);
  let bodyNext = new Int32Array(1024);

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

  for (let row = 0; row < 3; row++) {
    for (let j = 0; j < 10; j++) {
      const id = ++serial;
      const r = key(seed, 0, id);
      const f = 0.06 + (j + 0.5) * 0.088 + ((r & 31) - 15) / 900;
      const bank = abs(f - 0.5) * 2;
      const height =
        (0.14 + (2 - row) * 0.075 + bank ** 2 * (0.50 - row * 0.1)) *
        (0.86 + ((r >>> 5) & 31) / 115);
      const s: Site = {
        id,
        x: round(f * W),
        y: 0,
        z: round((0.15 + row * 0.34) * L) + ((r >>> 10) & 511) - 256,
        height: round(H * min(0.65, height)),
        capacity: 90,
        mass: 56 + ((r >>> 20) % 16),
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

  function rebuildBodyGeom(b: OntogenyBody) {
    const ex = expressedGenome(b.genome, b.mass, mode);
    b.expr = ex.expr;
    b.isJuvenile = ex.isJuvenile;
    b.geom = buildBodyGeometry(b.expr, b.mass);
  }

  function spawnBody(
    genome: OntogenyGenome,
    mass: number,
    energy: number,
    x: number,
    y: number,
    z: number,
    parentId: number,
    founderId: number,
    generation: number,
    tp = 1.5,
  ) {
    const id = ++serial;
    const fId = founderId || id;
    const r = key(seed, t, id * 97);
    const gCopy = cloneOntogenyGenome(genome);
    const ex = expressedGenome(gCopy, mass, mode);
    const geom = buildBodyGeometry(ex.expr, mass);
    bodies.push({
      id,
      x: clip(round(x), margin, W - margin),
      y: clip(round(y), FLOOR_Y, H - 160),
      z: clip(round(z), 140, L - 140),
      parentId,
      founderId: fId,
      generation,
      born: t,
      birthMass: mass,
      mass,
      energy,
      gut: [],
      genome: gCopy,
      expr: ex.expr,
      isJuvenile: ex.isJuvenile,
      geom,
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
      tp,
      cooldown: 0,
      digestTick: (r >>> 14) % DIGESTION_PERIOD,
      lastMeal: -1,
      lastFood: null,
      lastDivide: -1,
      lastClutch: 1,
      lastMeta: -1,
      meals: 0,
      offspring: 0,
    });
  }

  for (let k = 0; k < 52; k++) {
    const r = key(seed, 29, serial + 1 + k * 43);
    const x = margin + ((r & 4095) * (W - 2 * margin)) / 4096;
    const y = FLOOR_Y + 60 + (((r >>> 12) & 1023) * (H - 360)) / 1024;
    const z = 180 + (((r >>> 22) & 1023) * (L - 360)) / 1024;
    spawnBody(FOUNDER_GENOME, 8, 95, x, y, z, 0, 0, 0);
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

  function mutateGenome(
    g: OntogenyGenome,
    r1: number,
    r2: number,
    r3: number,
    r4: number,
  ): OntogenyGenome {
    const out = cloneOntogenyGenome(g);
    if (noMutation) return out;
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

    // Independent Round 5 draw (r4): propagule size, clutch investment, metamorphosis threshold & juvenile tissues
    if ((r4 & 3) === 0) {
      const c = out.prop + (((r4 >>> 2) & 1) === 0 ? 1 : -1);
      if (c >= 3 && c <= 10) out.prop = c;
    }
    if (((r4 >>> 3) & 3) === 0) {
      const c = out.inv + (((r4 >>> 5) & 1) === 0 ? 1 : -1);
      if (c >= 2 && c <= 7) out.inv = c;
    }
    if (((r4 >>> 6) & 3) === 0) {
      const c = out.meta + (((r4 >>> 8) & 1) === 0 ? 2 : -2);
      if (c >= 4 && c <= 20) out.meta = c;
    }
    if (((r4 >>> 10) & 1) === 0) mutateMix(out.jax, r4 >>> 11);
    if (((r4 >>> 18) & 1) === 0) mutateMix(out.jlat, r4 >>> 19);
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

  function stepNutrients() {
    for (let c = 0; c < bedCols; c++) {
      if (bedSediment[c] <= 0) continue;
      if ((key(seed, t, 4099 + c) & 31) < 3) {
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
          let m = 0;
          let outSum = 0;
          const addNbr = (nx: number, ny: number, nz: number, adv: number, diff: number) => {
            if (nx < 0 || nx >= X || ny < 0 || ny >= Y || nz < 0 || nz >= Z) return;
            const w = diff + max(0, adv);
            if (w <= 0) return;
            dstIdx[m] = nx + X * (nz + Z * ny);
            wts[m] = w;
            outSum += w;
            m++;
          };
          const u = field.u[i],
            v = field.v[i],
            wv = field.w[i];
          addNbr(x + 1, y, z, u >> 2, 7);
          addNbr(x - 1, y, z, -u >> 2, 7);
          addNbr(x, y, z + 1, wv >> 2, 7);
          addNbr(x, y, z - 1, -wv >> 2, 7);
          addNbr(x, y + 1, z, (v >> 2) + 6, 7);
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
              let acc = 0,
                pick = m - 1;
              for (let k = 0; k < m; k++) {
                acc += sliceW[k];
                if (roll < acc) {
                  pick = k;
                  break;
                }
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
    const tmp = nutrient;
    nutrient = nutrientNext;
    nutrientNext = tmp;
  }

  /**
   * Paid metamorphosis gate: crossing g.meta upward charges 2*u energy (never refunded on shrinking!).
   * Returns true if mass grew by +1 unit.
   */
  function tryGrowMass(b: OntogenyBody, isPhoto: boolean): boolean {
    const nextMass = b.mass + 1;
    let remodelCost = 0;
    const crossingMeta = ontogenyActive(mode) && b.mass < b.genome.meta && nextMass >= b.genome.meta;
    if (crossingMeta) {
      const u = metaDistance(b.genome) * 0.5;
      remodelCost = 2 * u;
    }
    const needed = TISSUE_BUILD_COST + remodelCost + (isPhoto ? 12 : 16);
    if (b.energy < needed) return false;

    b.energy -= TISSUE_BUILD_COST + remodelCost;
    b.mass = nextMass;
    if (crossingMeta) {
      metamorphoses++;
      b.lastMeta = t;
    }
    if (isPhoto) {
      b.tp = b.tp * 0.85 + 1.0 * 0.15;
    }
    rebuildBodyGeom(b);
    return true;
  }

  function stepPhotonsAndAutotrophy() {
    const s = sky(t + originTick, "ocean");
    const sunSurface = max(0, round(s.sun * 0.44));

    const cellBodies: OntogenyBody[][] = Array.from({ length: N }, () => []);
    for (const b of bodies) {
      b.lastPhotons = 0;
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
          const weights: number[] = [7]; // water absorption
          const photoCount = bs.length;
          const armorOffset = 1 + photoCount;
          const siteOffset = armorOffset + photoCount;
          for (let k = 0; k < bs.length; k++) {
            const g = bs[k].geom;
            weights.push(max(0, round(g.photoAreaTop * 2.2)));
          }
          for (let k = 0; k < bs.length; k++) {
            const g = bs[k].geom;
            weights.push(max(0, round(g.armorShadeArea * 1.4)));
          }
          for (let k = 0; k < ss.length; k++) {
            weights.push(max(1, round(ss[k].mass * 0.42)));
          }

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
            b.energy = min(eCap, b.energy + gained);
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
      if (nutrient[ci] <= 0) continue;
      const reqBodies = cellBodies[ci].filter(
        (b) => b.geom.photoAreaTop > 1.2 && b.energy >= TISSUE_BUILD_COST + 12 && b.mass < b.genome.divMass + 4,
      );
      const reqSites = cellSites[ci].filter((st) => st.energy >= 12 && st.mass < st.capacity);
      const totalReq = reqBodies.length + reqSites.length;
      if (totalReq === 0) continue;
      const start = key(seed, t, ci * 53) % totalReq;
      for (let k = 0; k < totalReq && nutrient[ci] > 0; k++) {
        const idx = (start + k) % totalReq;
        if (idx < reqBodies.length) {
          const b = reqBodies[idx];
          if (tryGrowMass(b, true)) {
            nutrient[ci]--;
          }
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

  function stepSnow() {
    let n = 0;
    for (let k = 0; k < snow.length; k++) {
      const p = snow[k];
      const i = cell(p);
      const r = key(seed, t, p.id);
      if (p.energy > 0 && (t - p.born) % 28 === 27) {
        p.energy = max(0, p.energy - 1);
      }
      const sink = p.source === "waste" ? 11 : p.source === "carcass" ? 9 : 5;
      if (p.settled === -1) {
        p.x = clip(p.x + (field.u[i] >> 1) + (r & 7) - 3, 0, W - 1);
        p.z = clip(p.z + (field.w[i] >> 1) + ((r >>> 4) & 7) - 3, 0, L - 1);
        p.y = clip(p.y + round(field.v[i] / 5) - sink, 0, H - 1);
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

  function totalJaw(g: MorphGenome) {
    return g.ax.jaw + g.lat.jaw;
  }
  function totalGut(g: MorphGenome) {
    return g.ax.gut + g.lat.gut;
  }
  function gutCapacity(mass: number, g: MorphGenome): number {
    return 2 + (totalGut(g) >> 2) + (mass >> 3);
  }

  function findNearestTarget(b: OntogenyBody, selfIdx: number) {
    const cx0 = b.x >> 9,
      cy0 = b.y >> 9,
      cz0 = b.z >> 9;
    let bestD2 = SENSE_RADIUS2 + 1;
    let bestKind: "mote" | "site" | "prey" | null = null;
    let bestMoteIdx = -1,
      bestPreyIdx = -1;
    let bestSite: Site | null = null;

    for (let cy = max(0, cy0 - 2); cy <= min(Y - 1, cy0 + 2); cy++) {
      const yOff = cy * Z;
      for (let cz = max(0, cz0 - 2); cz <= min(Z - 1, cz0 + 2); cz++) {
        const rowOff = (cz + yOff) * X;
        for (let cx = max(0, cx0 - 2); cx <= min(X - 1, cx0 + 2); cx++) {
          let idx = cellHead[cx + rowOff];
          while (idx !== -1) {
            const p = snow[idx];
            if (p.energy > 0) {
              const d2 = dist2(b, p);
              if (d2 < bestD2) {
                bestD2 = d2;
                bestKind = "mote";
                bestMoteIdx = idx;
                bestSite = null;
                bestPreyIdx = -1;
              }
            }
            idx = moteNext[idx];
          }
          if (totalJaw(b.expr) >= 3) {
            let bIdx = bodyHead[cx + rowOff];
            while (bIdx !== -1) {
              if (bIdx !== selfIdx) {
                const other = bodies[bIdx];
                if (other.mass >= MIN_MASS) {
                  const d2 = dist2(b, other);
                  if (d2 < bestD2) {
                    const jawForce = totalJaw(b.expr) * totalJaw(b.expr) * 1.45 * b.geom.jawCrushFactor;
                    if (jawForce > other.geom.toughness * 0.85) {
                      bestD2 = d2;
                      bestKind = "prey";
                      bestPreyIdx = bIdx;
                      bestMoteIdx = -1;
                      bestSite = null;
                    }
                  }
                }
              }
              bIdx = bodyNext[bIdx];
            }
          }
        }
      }
    }

    if (totalJaw(b.expr) >= 2) {
      for (let i = 0; i < sites.length; i++) {
        const s = sites[i];
        if (s.mass <= ROOT_REFUGE) continue;
        const d2 = dist2(b, s);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestKind = "site";
          bestSite = s;
          bestMoteIdx = -1;
          bestPreyIdx = -1;
        }
      }
    }

    return { kind: bestKind, moteIdx: bestMoteIdx, site: bestSite, preyIdx: bestPreyIdx, d2: bestD2 };
  }

  function tryFeed(
    b: OntogenyBody,
    target: ReturnType<typeof findNearestTarget>,
    preyBitten: Uint8Array,
    r: number,
  ): boolean {
    if (b.cooldown > 0 || b.gut.length >= gutCapacity(b.mass, b.expr) || !target.kind) return false;
    const geom = b.geom;
    const mouthReach = 120 + round(geom.reach * 46);
    const reach2 = mouthReach * mouthReach;

    if (target.kind === "mote" && target.moteIdx >= 0) {
      const p = snow[target.moteIdx];
      if (p.energy <= 0 || dist2(b, p) > reach2) return false;
      b.cooldown = HANDLING_COOLDOWN;
      const gFrac = totalGut(b.expr) / 16;
      const contactBoost = b.normalLoad > 0 ? min(0.32, geom.bedContactArea * 0.045) : 0;
      const prob = clip(0.14 + 0.65 * gFrac * gFrac + contactBoost, 0.14, 0.92);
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

    if (target.kind === "site" && target.site) {
      const s = target.site;
      if (s.mass <= ROOT_REFUGE || dist2(b, s) > reach2) return false;
      b.cooldown = HANDLING_COOLDOWN;
      const jFrac = totalJaw(b.expr) / 16;
      const prob = clip((0.06 + 0.78 * jFrac * jFrac) * geom.jawCrushFactor, 0.04, 0.92);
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

    if (target.kind === "prey" && target.preyIdx >= 0) {
      if (preyBitten[target.preyIdx]) return false;
      const prey = bodies[target.preyIdx];
      if (prey.mass < MIN_MASS || dist2(b, prey) > reach2) return false;
      b.cooldown = HANDLING_COOLDOWN + 2;
      const j = totalJaw(b.expr);
      const jawForce = j * j * 1.45 * geom.jawCrushFactor;
      const tough = prey.geom.toughness;
      if (jawForce <= tough) return false;
      const prob = clip((jawForce - tough) / (jawForce + 18), 0.12, 0.85);
      if ((r & 1023) < round(prob * 1024)) {
        preyBitten[target.preyIdx] = 1;
        predationBites++;
        const eTake = min(floor(prey.energy / max(1, prey.mass)), 16);
        prey.mass--;
        prey.energy = max(0, prey.energy - eTake);
        if (prey.mass >= MIN_MASS) rebuildBodyGeom(prey);
        const biteEnergy = max(6, eTake + 9);
        b.gut.push({ energy: biteEnergy, refractory: 2, origin: "prey", tp: prey.tp });
        b.lastMeal = t;
        b.lastFood = { x: prey.x, y: prey.y, z: prey.z, id: prey.id, origin: "prey" };
        b.meals++;
        return true;
      }
    }
    return false;
  }

  function digest(b: OntogenyBody) {
    b.digestTick = (b.digestTick + 1) % DIGESTION_PERIOD;
    if (b.digestTick !== 0 || b.gut.length === 0) return;
    const item = b.gut.shift()!;
    const gFrac = totalGut(b.expr) / 16;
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

    const canGrow = b.mass < b.genome.divMass + 4 && tryGrowMass(b, false);
    if (!canGrow) {
      const unextracted = max(0, item.energy - gained);
      const wasteEnergy = item.refractory >= 10 ? 0 : min(10, floor(unextracted * 0.6));
      if (wasteEnergy === 0) nutrient[cell(b)]++;
      else emit("waste", b.x, max(0, b.y - 40), b.z, wasteEnergy, 10, item.tp);
    }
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

  function step() {
    t++;
    refreshWater();
    stepNutrients();
    stepPhotonsAndAutotrophy();
    stepSnow();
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
      const uEff = field.u[ci] * flowScale;
      const vEff = field.v[ci] * flowScale;
      const wEff = field.w[ci] * flowScale;
      const geom = b.geom;
      const r = key(seed, t, b.id * 41);

      const target = findNearestTarget(b, i);
      if (target.kind) tryFeed(b, target, preyBitten, r ^ 0x51a7);

      let tx = 0,
        ty = 0,
        tz = 0;
      let throttle = 0.25;
      if (target.kind === "mote" && target.moteIdx >= 0 && snow[target.moteIdx].energy > 0) {
        const p = snow[target.moteIdx];
        tx = p.x - b.x;
        ty = p.y - b.y;
        tz = p.z - b.z;
        throttle = 0.85;
      } else if (target.kind === "site" && target.site) {
        tx = target.site.x - b.x;
        ty = target.site.y - b.y;
        tz = target.site.z - b.z;
        throttle = 0.78;
      } else if (target.kind === "prey" && target.preyIdx >= 0) {
        const p = bodies[target.preyIdx];
        tx = p.x - b.x;
        ty = p.y - b.y;
        tz = p.z - b.z;
        throttle = 0.96;
      } else if (geom.photoAreaTop > 4.0 && b.y < H * 0.72) {
        tx = cos(b.yaw) * 180;
        ty = 260;
        tz = msin(b.yaw) * 180;
        throttle = 0.42;
      } else {
        const wa = b.yaw + sin(t * 2 + b.id * 19) * 0.0005;
        tx = cos(wa) * 200;
        ty = (H * 0.45 - b.y) * 0.25;
        tz = msin(wa) * 200;
        throttle = 0.30;
      }

      const dHoriz = hypot(tx, tz);
      const wantYaw = dHoriz > 1 ? atan2(tz, tx) : b.yaw;
      const wantPitch = clip(atan2(ty, max(1, dHoriz)), -0.95, 0.95);
      const yawErr = wrapAngle(wantYaw - b.yaw);
      const pitchErr = wantPitch - b.pitch;

      const maxTorque = 0.44 + geom.turnLever * 0.075;
      const tauYaw = clip(yawErr * 1.85 - b.vyaw * 0.55, -maxTorque, maxTorque);
      const tauPitch = clip(pitchErr * 1.7 - b.vpitch * 0.55, -maxTorque * 0.82, maxTorque * 0.82);
      const newVyaw = clip((b.vyaw + tauYaw / geom.rotInertia) * 0.74, -0.44, 0.44);
      const newVpitch = clip((b.vpitch + tauPitch / geom.rotInertia) * 0.74, -0.34, 0.34);
      const newYaw = wrapAngle(b.yaw + newVyaw);
      const newPitch = clip(b.pitch + newVpitch, -0.95, 0.95);

      const align = max(0, cos(yawErr) * cos(pitchErr));
      const effThrottle = throttle * (0.16 + 0.84 * align);

      const axX = cos(newPitch) * cos(newYaw);
      const axY = msin(newPitch);
      const axZ = cos(newPitch) * msin(newYaw);

      const stroking = b.cycleTick < b.genome.duty;
      const cycleImpulse = 38 + 26 * geom.thrustLever;
      const rawT = stroking ? effThrottle * (cycleImpulse / b.genome.duty) : 0;

      const waterDensity = 222 - round((b.y / H) * 78) - round((field.heat[ci] - 180) * 0.14);
      const fBuoy = clip((waterDensity - (geom.netDensity + 3 * b.gut.length)) * 0.78, -58, 58);

      const mEff = max(4, b.mass + b.gut.length * 0.5);
      const onBed = b.y <= FLOOR_Y && fBuoy < 0;
      const chi = onBed ? clip(-fBuoy / 36, 0, 1) : 0;
      const waterT = (1 - chi) * rawT;

      let fx = waterT * axX;
      let fy = fBuoy + waterT * axY;
      let fz = waterT * axZ;

      const cx0 = b.x >> 9,
        cy0 = b.y >> 9,
        cz0 = b.z >> 9;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = cy0 + dy;
        if (ny < 0 || ny >= Y) continue;
        for (let dz = -1; dz <= 1; dz++) {
          const nz = cz0 + dz;
          if (nz < 0 || nz >= Z) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = cx0 + dx;
            if (nx < 0 || nx >= X) continue;
            let oIdx = bodyHead[nx + X * (nz + Z * ny)];
            while (oIdx !== -1) {
              if (oIdx !== i) {
                const o = bodies[oIdx];
                const rx = b.x - o.x,
                  ry = b.y - o.y,
                  rz = b.z - o.z;
                const d2 = rx * rx + ry * ry + rz * rz;
                if (d2 > 0 && d2 < 210 * 210) {
                  const d = sqrt(d2);
                  const f = ((210 - d) / 210) * 24;
                  fx += (rx / d) * f;
                  fy += (ry / d) * f * 0.5;
                  fz += (rz / d) * f;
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

      const activeDragMult = stroking ? 2.0 : 1.0;
      const ca = 0.0024 * activeDragMult * geom.frontalDrag;
      const cl = 0.0032 * activeDragMult * geom.lateralDrag;
      const [wx1, wy1, wz1] = applyImplicitQuadDrag(
        nvx - uEff,
        nvy - vEff,
        nvz - wEff,
        axX,
        axY,
        axZ,
        ca,
        cl,
        mEff,
      );
      nvx = uEff + wx1;
      nvy = vEff + wy1;
      nvz = wEff + wz1;

      let normalLoad = 0;
      let tractionForce = 0;
      let bedWork = 0;
      if (b.y <= FLOOR_Y && nvy < 0) {
        normalLoad = -mEff * nvy;
        nvy = 0;
        const horizAim = hypot(axX, axZ);
        if (chi * rawT > 0 && horizAim > 1e-4 && normalLoad > 0) {
          const mu = 1.3 + min(0.8, geom.bedContactArea * 0.15);
          tractionForce = min(chi * rawT, mu * normalLoad);
          const hx = axX / horizAim,
            hz = axZ / horizAim;
          const vhBefore = nvx * hx + nvz * hz;
          const dv = tractionForce / mEff;
          nvx += hx * dv;
          nvz += hz * dv;
          bedWork = max(0, tractionForce * (vhBefore + 0.5 * dv)) / 12000;
          nvx *= 0.88;
          nvz *= 0.88;
        } else {
          nvx *= 0.72;
          nvz *= 0.72;
        }
      }

      const relAlongA = (nvx - uEff) * axX + (nvy - vEff) * axY + (nvz - wEff) * axZ;
      const slipCost = (waterT * waterT) / (26000 * (geom.thrustLever * 0.35 + 1.5));
      const mechWork = max(0, waterT * relAlongA) / 14000;
      const turnCost = (abs(tauYaw) + abs(tauPitch)) * max(0.8, geom.rotInertia / 12) * 0.015;
      const locoBurn = mechWork + slipCost + bedWork + turnCost;

      let nxPos = b.x + nvx;
      let nyPos = b.y + nvy;
      let nzPos = b.z + nvz;

      if (nyPos <= FLOOR_Y) {
        nyPos = FLOOR_Y;
        if (nvy < 0) nvy = 0;
      } else if (nyPos > H - 160) {
        nyPos = H - 160;
        if (nvy > 0) nvy = 0;
      }
      if (nxPos < margin) {
        nxPos = margin;
        if (nvx < 0) nvx = -nvx * 0.5;
      } else if (nxPos > W - margin) {
        nxPos = W - margin;
        if (nvx > 0) nvx = -nvx * 0.5;
      }
      if (nzPos < 140) {
        nzPos = 140;
        if (nvz < 0) nvz = -nvz * 0.5;
      } else if (nzPos > L - 140) {
        nzPos = L - 140;
        if (nvz > 0) nvz = -nvz * 0.5;
      }

      nextState[i] = {
        x: round(nxPos),
        y: round(nyPos),
        z: round(nzPos),
        vx: nvx,
        vy: nvy,
        vz: nvz,
        yaw: newYaw,
        pitch: newPitch,
        vyaw: newVyaw,
        vpitch: newVpitch,
        stroking,
        strokeForce: rawT,
        normalLoad,
        tractionForce,
        locoBurn,
      };
    }

    let keptMotes = 0;
    for (let i = 0; i < snow.length; i++) if (snow[i].energy >= 0) snow[keptMotes++] = snow[i];
    snow.length = keptMotes;

    const alive: OntogenyBody[] = [];
    const newborns: OntogenyBody[] = [];

    for (let i = 0; i < nBodies; i++) {
      const b = bodies[i];
      const st = nextState[i];
      b.x = st.x;
      b.y = st.y;
      b.z = st.z;
      b.vx = st.vx;
      b.vy = st.vy;
      b.vz = st.vz;
      b.yaw = st.yaw;
      b.pitch = st.pitch;
      b.vyaw = st.vyaw;
      b.vpitch = st.vpitch;
      b.cycleTick = (b.cycleTick + 1) & 7;
      b.stroking = st.stroking;
      b.strokeForce = st.strokeForce;
      b.normalLoad = st.normalLoad;
      b.tractionForce = st.tractionForce;

      if (b.mass >= MIN_MASS) digest(b);

      const ci = cell(b);
      const age = t - b.born;
      const wear = age > 1500 ? (age - 1500) / 2400 : 0;
      const baseMaint = (b.mass * (4.6 + field.heat[ci] / 95)) / 760;
      const segMaint = b.geom.segCount * 0.014;
      const burn = max(0.08, baseMaint + segMaint + st.locoBurn + wear);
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
          emit(
            "carcass",
            b.x + (r & 63) - 32,
            b.y + ((r >>> 6) & 63) - 32,
            b.z + ((r >>> 12) & 63) - 32,
            CARCASS_ENERGY,
            5,
            b.tp,
          );
        }
        for (let u = 0; u < b.gut.length; u++) {
          const item = b.gut[u];
          const r = key(seed, t, b.id * 173 + u);
          emit(
            "carcass",
            b.x + (r & 63) - 32,
            b.y + ((r >>> 6) & 63) - 32,
            b.z + ((r >>> 12) & 63) - 32,
            item.energy,
            item.refractory,
            item.tp,
          );
        }
        b.mass = 0;
        b.gut.length = 0;
        continue;
      }
      if (massChanged) rebuildBodyGeom(b);

      const divThresholdEnergy = 26 + b.genome.divMass * 2;
      let parentDiedSemelparous = false;

      if (b.mass >= b.genome.divMass && b.energy >= divThresholdEnergy) {
        if (!variableReproActive(mode)) {
          // Control: Round 4 fixed 50/50 split
          const childMass = floor(b.mass / 2);
          const parentMass = b.mass - childMass;
          const childGut = b.gut.splice(0, floor(b.gut.length / 2));
          const availEnergy = max(0, b.energy - DIV_ENERGY_COST);
          const childEnergy = floor(availEnergy * 0.5);
          b.mass = parentMass;
          b.energy = availEnergy - childEnergy;
          b.lastDivide = t;
          b.lastClutch = 1;
          b.offspring++;
          rebuildBodyGeom(b);

          const r1 = key(seed, t, b.id * 257 + births);
          const r2 = key(seed, t, b.id * 521 + births);
          const r3 = key(seed, t, b.id * 773 + births);
          const r4 = key(seed, t, b.id * 1031 + births);
          const childGenome = mutateGenome(b.genome, r1, r2, r3, r4);
          const nextGen = b.generation + 1;
          if (nextGen > maxGeneration) maxGeneration = nextGen;
          births++;
          if (birthLog.length > 4000) birthLog.shift();
          birthLog.push({
            tick: t,
            prop: childMass,
            inv: b.genome.inv,
            clutch: 1,
            semelparous: false,
            metaDist: metaDistance(childGenome),
            hasMetaWindow: childMass < childGenome.meta && childGenome.meta <= childGenome.divMass,
          });

          const id = ++serial;
          const ex = expressedGenome(childGenome, childMass, mode);
          newborns.push({
            id,
            x: clip(b.x + (((r1 & 1) === 0 ? 1 : -1) * 58), margin, W - margin),
            y: clip(b.y, FLOOR_Y, H - 160),
            z: clip(b.z + ((((r1 >>> 1) & 1) === 0 ? 1 : -1) * 42), 140, L - 140),
            parentId: b.id,
            founderId: b.founderId,
            generation: nextGen,
            born: t,
            birthMass: childMass,
            mass: childMass,
            energy: childEnergy,
            gut: childGut,
            genome: childGenome,
            expr: ex.expr,
            isJuvenile: ex.isJuvenile,
            geom: buildBodyGeometry(ex.expr, childMass),
            vx: b.vx,
            vy: b.vy,
            vz: b.vz,
            yaw: wrapAngle(b.yaw + PI * 0.25 * (((r1 >>> 3) & 1) ? 1 : -1)),
            pitch: b.pitch,
            vyaw: 0,
            vpitch: 0,
            cycleTick: r2 & 7,
            stroking: false,
            strokeForce: 0,
            normalLoad: 0,
            tractionForce: 0,
            lastPhotons: 0,
            tp: b.tp,
            cooldown: HANDLING_COOLDOWN,
            digestTick: r2 % DIGESTION_PERIOD,
            lastMeal: -1,
            lastFood: null,
            lastDivide: t,
            lastClutch: 1,
            lastMeta: -1,
            meals: 0,
            offspring: 0,
          });
        } else {
          // Round 5 variable propagule & clutch investment (exact integer matter & paid packaging)
          const oldMass = b.mass;
          const budget = floor((oldMass * b.genome.inv) / 8);
          const propM = b.genome.prop;
          const nClutch = min(5, floor(budget / propM));
          const packCost = 4 + 6 * nClutch;
          if (nClutch >= 1 && b.energy >= packCost + nClutch * 14) {
            const remMass = oldMass - nClutch * propM;
            const eAvail = b.energy - packCost;
            const eCapProp = 78 + propM * 10;
            const semelparous = remMass < MIN_MASS;
            const eEach = semelparous
              ? min(eCapProp, floor(eAvail / nClutch))
              : min(eCapProp, floor((eAvail * propM) / oldMass));

            if (semelparous) {
              // Parent exhausts itself: release residual mass to local dissolved N & gut to carcasses
              semelparousEvents++;
              deaths++;
              nutrient[ci] += remMass;
              for (let u = 0; u < b.gut.length; u++) {
                const item = b.gut[u];
                const rk = key(seed, t, b.id * 173 + u);
                emit(
                  "carcass",
                  b.x + (rk & 63) - 32,
                  b.y + ((rk >>> 6) & 63) - 32,
                  b.z + ((rk >>> 12) & 63) - 32,
                  item.energy,
                  item.refractory,
                  item.tp,
                );
              }
              b.mass = 0;
              b.energy = 0;
              b.gut.length = 0;
              parentDiedSemelparous = true;
            } else {
              b.mass = remMass;
              b.energy = min(78 + remMass * 10, eAvail - nClutch * eEach);
              b.lastDivide = t;
              b.lastClutch = nClutch;
              b.offspring += nClutch;
              rebuildBodyGeom(b);
            }

            const nextGen = b.generation + 1;
            if (nextGen > maxGeneration) maxGeneration = nextGen;

            for (let cIdx = 0; cIdx < nClutch; cIdx++) {
              const r1 = key(seed, t, b.id * 257 + births + cIdx * 17);
              const r2 = key(seed, t, b.id * 521 + births + cIdx * 31);
              const r3 = key(seed, t, b.id * 773 + births + cIdx * 47);
              const r4 = key(seed, t, b.id * 1031 + births + cIdx * 61);
              const childGenome = mutateGenome(b.genome, r1, r2, r3, r4);
              births++;
              if (birthLog.length > 4000) birthLog.shift();
              birthLog.push({
                tick: t,
                prop: propM,
                inv: b.genome.inv,
                clutch: nClutch,
                semelparous,
                metaDist: metaDistance(childGenome),
                hasMetaWindow: propM < childGenome.meta && childGenome.meta <= childGenome.divMass,
              });

              const spreadAng = (2 * PI * cIdx) / nClutch + ((r1 & 63) / 64) * 0.5;
              const spreadDist = 36 + cIdx * 14;
              const id = ++serial;
              const ex = expressedGenome(childGenome, propM, mode);
              newborns.push({
                id,
                x: clip(round(b.x + cos(spreadAng) * spreadDist), margin, W - margin),
                y: clip(round(b.y + ((r2 & 31) - 15)), FLOOR_Y, H - 160),
                z: clip(round(b.z + msin(spreadAng) * spreadDist), 140, L - 140),
                parentId: b.id,
                founderId: b.founderId,
                generation: nextGen,
                born: t,
                birthMass: propM,
                mass: propM,
                energy: eEach,
                gut: [],
                genome: childGenome,
                expr: ex.expr,
                isJuvenile: ex.isJuvenile,
                geom: buildBodyGeometry(ex.expr, propM),
                vx: b.vx,
                vy: b.vy,
                vz: b.vz,
                yaw: wrapAngle(b.yaw + spreadAng * 0.5),
                pitch: b.pitch,
                vyaw: 0,
                vpitch: 0,
                cycleTick: r2 & 7,
                stroking: false,
                strokeForce: 0,
                normalLoad: 0,
                tractionForce: 0,
                lastPhotons: 0,
                tp: b.tp,
                cooldown: HANDLING_COOLDOWN,
                digestTick: r2 % DIGESTION_PERIOD,
                lastMeal: -1,
                lastFood: null,
                lastDivide: t,
                lastClutch: nClutch,
                lastMeta: -1,
                meals: 0,
                offspring: 0,
              });
            }
          }
        }
      }

      if (!parentDiedSemelparous) alive.push(b);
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
      if (!Number.isInteger(b.mass) || b.mass < MIN_MASS || !validateOntogenyGenome(b.genome)) {
        throw Error(`Invalid OntogenyBody ${b.id} at t=${t}`);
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
    field,
    get nutrient() {
      return nutrient;
    },
    sites,
    bodies,
    snow,
    birthLog,
    mode,
    sky: () => sky(t + originTick, "ocean"),
    get t() {
      return t;
    },
    get growth() {
      return growth;
    },
    get births() {
      return births;
    },
    get deaths() {
      return deaths;
    },
    get predationBites() {
      return predationBites;
    },
    get metamorphoses() {
      return metamorphoses;
    },
    get semelparousEvents() {
      return semelparousEvents;
    },
    get maxGeneration() {
      return maxGeneration;
    },
    get totalMatter() {
      return TOTAL_MATTER;
    },
  };
}

export type Ontogeny = ReturnType<typeof ontogeny>;
export { DAY, H, L, W };
