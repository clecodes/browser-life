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
  mixSum,
  type BodyGeometry,
  type MorphGenome,
  type TissueMix,
} from "./geometry.ts";

export type MorphMode =
  | "evolve"
  | "shape_decoupled"
  | "shape_shuffled"
  | "shape_neutral";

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

export interface MorphBody extends Point {
  id: number;
  parentId: number;
  founderId: number;
  generation: number;
  born: number;
  mass: number;
  energy: number;
  gut: GutItem[];
  genome: MorphGenome;
  geom: BodyGeometry; // cached grown articulated capsule tree (rebuilt only on mass change!)
  physGeom: BodyGeometry; // active geometry used by physics (differs only in shape_shuffled / decoupled / neutral)
  shuffledShape?: { budN: number; angle: number; aspect: number; axialBias: number };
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
  meals: number;
  offspring: number;
}

export interface MorphOptions {
  mode?: MorphMode;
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

export const FOUNDER_GENOME: MorphGenome = {
  budN: 2,
  angle: 4,
  aspect: 4,
  axialBias: 3,
  ax: { photo: 2, jaw: 2, gut: 1, fin: 2, vac: 1 },
  lat: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
  duty: 5,
  divMass: 14,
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

export function cloneMorphGenome(g: MorphGenome): MorphGenome {
  return {
    ...g,
    ax: { ...g.ax },
    lat: { ...g.lat },
  };
}

export function validateMorphGenome(g: MorphGenome): boolean {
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
    g.divMass % 2 === 0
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

/**
 * Compute effective physics geometry for controls:
 * - evolve: exact grown geometry
 * - shape_decoupled / shape_neutral: use founder's shape grammar (budN=2, angle=4, aspect=4, axialBias=3)
 *   with the organism's OWN evolved tissues (ax, lat) & mass — isolating functional shape selection!
 */
function resolvePhysGeom(g: MorphGenome, mass: number, mode: MorphMode, grown: BodyGeometry): BodyGeometry {
  if (mode === "evolve" || mode === "shape_shuffled") return grown;
  if (mode === "shape_neutral") {
    const avg: TissueMix = {
      photo: (g.ax.photo + g.lat.photo) * 0.5,
      jaw: (g.ax.jaw + g.lat.jaw) * 0.5,
      gut: (g.ax.gut + g.lat.gut) * 0.5,
      fin: (g.ax.fin + g.lat.fin) * 0.5,
      vac: (g.ax.vac + g.lat.vac) * 0.5,
    };
    const flatNeutral: MorphGenome = {
      ...g,
      budN: FOUNDER_GENOME.budN,
      angle: FOUNDER_GENOME.angle,
      aspect: FOUNDER_GENOME.aspect,
      axialBias: FOUNDER_GENOME.axialBias,
      ax: avg,
      lat: avg,
    };
    return buildBodyGeometry(flatNeutral, mass);
  }
  const flatShape: MorphGenome = {
    ...g,
    budN: FOUNDER_GENOME.budN,
    angle: FOUNDER_GENOME.angle,
    aspect: FOUNDER_GENOME.aspect,
    axialBias: FOUNDER_GENOME.axialBias,
  };
  return buildBodyGeometry(flatShape, mass);
}

export function morph(seed: number, options: MorphOptions = {}) {
  const mode: MorphMode = options.mode ?? "evolve";
  const noMutation = options.noMutation ?? false;

  const field = water();
  const sites: Site[] = [];
  const bodies: MorphBody[] = [];
  const snow: Mote[] = [];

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
    tp: number,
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

  function rebuildBodyGeom(b: MorphBody) {
    b.geom = buildBodyGeometry(b.genome, b.mass);
    if (mode === "shape_shuffled") {
      const sh = b.shuffledShape;
      b.physGeom = sh ? buildBodyGeometry({ ...b.genome, ...sh }, b.mass) : b.geom;
    } else {
      b.physGeom = resolvePhysGeom(b.genome, b.mass, mode, b.geom);
    }
  }

  function spawnBody(
    genome: MorphGenome,
    mass: number,
    energy: number,
    x: number,
    y: number,
    z: number,
    parentId: number,
    founderId: number,
    generation: number,
    tp = 1.5,
    gut: GutItem[] = [],
  ) {
    const id = ++serial;
    const r = key(seed, t, id);
    const yaw = ((r & 1023) / 1024) * 2 * PI - PI;
    const gCopy = cloneMorphGenome(genome);
    const grown = buildBodyGeometry(gCopy, mass);
    const phys = resolvePhysGeom(gCopy, mass, mode, grown);
    bodies.push({
      id,
      x: clip(round(x), margin, W - margin),
      y: clip(round(y), FLOOR_Y, H - 160),
      z: clip(round(z), 140, L - 140),
      parentId,
      founderId: founderId || id,
      generation,
      born: t,
      mass,
      energy,
      gut,
      genome: gCopy,
      geom: grown,
      physGeom: phys,
      vx: cos(yaw) * 5,
      vy: 0,
      vz: msin(yaw) * 5,
      yaw,
      pitch: 0,
      vyaw: 0,
      vpitch: 0,
      cycleTick: r & 7,
      stroking: false,
      strokeForce: 0,
      normalLoad: 0,
      tractionForce: 0,
      lastPhotons: 0,
      tp,
      cooldown: 0,
      digestTick: r % DIGESTION_PERIOD,
      lastMeal: -1,
      lastFood: null,
      lastDivide: -1,
      meals: 0,
      offspring: 0,
    });
  }

  // 52 identical clonal founding buds (mass=6 -> 3 segments; offspring divide to 2-3 segment buds!)
  for (let k = 0; k < 52; k++) {
    const r = key(seed, 29, serial + 1 + k * 43);
    const x = margin + (((r & 4095) * (W - 2 * margin)) / 4096);
    const y = FLOOR_Y + 60 + ((((r >>> 12) & 1023) * (H - 360)) / 1024);
    const z = 180 + ((((r >>> 22) & 1023) * (L - 360)) / 1024);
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

  function mutateGenome(g: MorphGenome, r1: number, r2: number, r3: number): MorphGenome {
    const out = cloneMorphGenome(g);
    if (noMutation) return out;
    // Mutate axial & lateral tissue mixes independently (enabling division of labour!)
    if ((r1 & 1) === 0) mutateMix(out.ax, r1);
    if ((r2 & 1) === 0) mutateMix(out.lat, r2);
    // Mutate developmental shape grammar genes (exact detailed balance!)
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
    // Mutate duty & divMass
    if (((r3 >>> 8) & 7) === 0) {
      const c = out.duty + (((r3 >>> 11) & 1) === 0 ? 1 : -1);
      if (c >= 1 && c <= 8) out.duty = c;
    }
    if (((r3 >>> 12) & 7) === 0) {
      const c = out.divMass + (((r3 >>> 15) & 1) === 0 ? 2 : -2);
      if (c >= 12 && c <= 22) out.divMass = c;
    }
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
    if (![x, y, z].every(Number.isFinite)) return 0;
    let drawn = 0;
    for (let c = 0; c < bedCols && drawn < 16; c++) {
      const col = (t + c) % bedCols;
      while (bedSediment[col] > 0 && drawn < 16) {
        bedSediment[col]--;
        drawn++;
        const r = key(seed, t, serial + 1);
        emit(
          "feed",
          x + (r & 511) - 256,
          y + ((r >>> 9) & 255) - 128,
          z + ((r >>> 17) & 511) - 256,
          22,
          0,
          1.0,
        );
      }
    }
    return drawn;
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
      const shade = round(b.physGeom.photoAreaTop * 0.4 + b.physGeom.armorShadeArea * 0.5);
      if (shade > 0) field.shade[cell(b)] += shade;
    }
    currents(field, originTick + t, "ocean");
  }
  refreshWater();

  function transportNutrients() {
    for (let z = 0; z < Z; z++) {
      for (let x = 0; x < X; x++) {
        const col = x + X * z;
        if (bedSediment[col] > 0 && nutrient[col] < 18) {
          if ((key(seed, t, 40000 + col) & 15) === 0) {
            bedSediment[col]--;
            nutrient[col]++;
          }
        }
      }
    }
    if ((t & 3) !== 0) return;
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

  function harvestPhotonsAndNutrients() {
    for (const b of bodies) b.lastPhotons = 0;
    const cellSites: Site[][] = Array.from({ length: N }, () => []);
    const cellBodies: MorphBody[][] = Array.from({ length: N }, () => []);
    for (const s of sites) cellSites[cell(s)].push(s);
    for (const b of bodies) {
      if (b.physGeom.photoAreaTop > 0.05 || b.physGeom.armorShadeArea > 0.05) {
        cellBodies[cell(b)].push(b);
      }
    }

    for (let z = 0; z < Z; z++) {
      for (let x = 0; x < X; x++) {
        const topIdx = x + X * (z + Z * (Y - 1));
        let I = floor(field.light[topIdx] * 1.45);
        if (I <= 0) continue;
        for (let y = Y - 1; y >= 0 && I > 0; y--) {
          const ci = x + X * (z + Z * y);
          const sList = cellSites[ci];
          const bList = cellBodies[ci];
          // Separate non-productive armor shade from productive photo interception (Sol R3 catch!)
          let armorW = 0;
          for (const b of bList) armorW += b.physGeom.armorShadeArea;
          const weights: number[] = [14 + armorW];
          for (const s of sList) weights.push(s.mass * 0.45);
          for (const b of bList) weights.push(b.physGeom.photoAreaTop * 0.55);

          let A = 0;
          for (let k = 0; k < weights.length; k++) A += weights[k];
          const absorbed = floor((I * A) / (Q_LIGHT + A));
          I -= absorbed;
          if (absorbed <= 0) continue;

          const shares = new Array<number>(weights.length).fill(0);
          apportionIntegers(absorbed, weights, shares, (t + ci) % weights.length);
          let off = 1;
          for (let k = 0; k < sList.length; k++) {
            sList[k].energy = min(120, sList[k].energy + shares[off++] * 0.14);
          }
          for (let k = 0; k < bList.length; k++) {
            const b = bList[k];
            const ph = shares[off++];
            const eGain = ph * 0.13;
            b.energy = min(78 + b.mass * 10, b.energy + eGain);
            b.lastPhotons = ph;
            if (eGain > 0.01) {
              const w = min(0.15, eGain / 18);
              b.tp = b.tp * (1 - w) + 1.0 * w;
            }
          }
        }
      }
    }

    for (const s of sites) {
      const rootCell = (s.x >> 9) + X * (s.z >> 9);
      const ci = cell(s);
      const takeCell = nutrient[rootCell] > 0 ? rootCell : nutrient[ci] > 0 ? ci : -1;
      if (takeCell !== -1 && s.mass < s.capacity && s.energy >= 18) {
        if ((key(seed, t, s.id * 53) & 7) === 0) {
          nutrient[takeCell]--;
          s.mass++;
          s.energy -= 18;
          growth++;
          tip(s);
        }
      }
    }

    for (let j = 0; j < bodies.length; j++) {
      const b = bodies[(t + j) % bodies.length];
      if (b.physGeom.photoAreaTop < 1.0 || b.lastPhotons <= 0) continue;
      const ci = cell(b);
      const growthThreshold = 34 + b.mass * 2;
      if (nutrient[ci] > 0 && b.energy >= growthThreshold && b.mass < b.genome.divMass + 2) {
        const pUptake = min(0.45, 0.04 + b.physGeom.photoAreaTop * 0.008);
        if ((key(seed, t, b.id * 89) & 65535) / 65536 < pUptake) {
          nutrient[ci]--;
          b.mass++;
          b.energy -= TISSUE_BUILD_COST;
          b.tp = b.tp * 0.78 + 1.0 * 0.22;
          rebuildBodyGeom(b);
        }
      }
    }
  }

  function driftMotes() {
    let n = 0;
    for (let idx = 0; idx < snow.length; idx++) {
      const p = snow[idx];
      const i = cell(p);
      const r = key(seed, t, p.id);
      if (p.settled >= 0 && (t - p.settled) % 16 === 0 && p.energy > 0) {
        p.energy--;
        if (p.refractory < 10) p.refractory++;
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

  function findNearestTarget(b: MorphBody, selfIdx: number) {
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
            const m = snow[idx];
            if (m.energy > 0) {
              const d2 = dist2(b, m);
              if (d2 < bestD2) {
                bestD2 = d2;
                bestKind = "mote";
                bestMoteIdx = idx;
              }
            }
            idx = moteNext[idx];
          }
        }
      }
    }

    const jaw = totalJaw(b.genome);
    const jawForce = 1.65 * jaw * jaw * b.physGeom.jawCrushFactor;
    if (jaw >= 3) {
      for (let cy = max(0, cy0 - 2); cy <= min(Y - 1, cy0 + 2); cy++) {
        const yOff = cy * Z;
        for (let cz = max(0, cz0 - 2); cz <= min(Z - 1, cz0 + 2); cz++) {
          const rowOff = (cz + yOff) * X;
          for (let cx = max(0, cx0 - 2); cx <= min(X - 1, cx0 + 2); cx++) {
            let q = bodyHead[cx + rowOff];
            while (q !== -1) {
              if (q !== selfIdx) {
                const prey = bodies[q];
                if (prey.mass >= MIN_MASS && jawForce >= prey.physGeom.toughness * 0.65) {
                  const d2 = dist2(b, prey);
                  if (d2 < bestD2) {
                    bestD2 = d2;
                    bestKind = "prey";
                    bestPreyIdx = q;
                  }
                }
              }
              q = bodyNext[q];
            }
          }
        }
      }
      if (jawForce >= 58 * 0.45) {
        for (let i = 0; i < sites.length; i++) {
          const s = sites[i];
          if (s.mass <= ROOT_REFUGE || s.y < 200) continue;
          const bladeY = clip(b.y, round(s.y * 0.45), s.y);
          const d2 = (b.x - s.x) ** 2 + (b.y - bladeY) ** 2 + (b.z - s.z) ** 2;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestKind = "site";
            bestSite = s;
          }
        }
      }
    }

    if (bestKind === "site" && bestSite) return { kind: "site" as const, item: bestSite, d2: bestD2 };
    if (bestKind === "prey" && bestPreyIdx !== -1) return { kind: "prey" as const, index: bestPreyIdx, item: bodies[bestPreyIdx], d2: bestD2 };
    if (bestKind === "mote" && bestMoteIdx !== -1) return { kind: "mote" as const, index: bestMoteIdx, item: snow[bestMoteIdx], d2: bestD2 };
    return null;
  }

  function tryEat(b: MorphBody, target: ReturnType<typeof findNearestTarget>, bitten: Uint8Array): boolean {
    if (!target || b.cooldown > 0 || b.gut.length >= gutCapacity(b.mass, b.genome)) return false;
    const reach = b.physGeom.reach;
    if (target.d2 > reach * reach) return false;

    b.cooldown = HANDLING_COOLDOWN;
    const r = (key(seed, t, b.id * 97 + target.item.id) & 65535) / 65536;
    const jaw = totalJaw(b.genome);
    const jawForce = 1.65 * jaw * jaw * b.physGeom.jawCrushFactor;

    if (target.kind === "site") {
      const s = target.item;
      if (s.mass <= ROOT_REFUGE) return false;
      if (r >= clip(jawForce / (jawForce + 58), 0.02, 0.92)) return false;
      s.mass--;
      tip(s);
      b.energy = max(0, b.energy - 1.5);
      b.gut.push({ energy: 26, refractory: 6, origin: "leaf", tp: 1.0 });
      b.lastMeal = t;
      b.lastFood = { id: s.id, x: s.x, y: s.y, z: s.z, origin: "leaf" };
      b.meals++;
      return true;
    }

    if (target.kind === "prey") {
      const prey = target.item;
      if (bitten[target.index] || prey.mass < MIN_MASS) return false;
      const tough = prey.physGeom.toughness;
      if (jawForce < tough * 0.5) return false;
      b.energy = max(0, b.energy - 2.0);
      if (r >= clip(jawForce / (jawForce + tough), 0.05, 0.92)) return false;
      bitten[target.index] = 1;
      const eShare = min(18, floor(max(0, prey.energy) / prey.mass));
      prey.mass--;
      prey.energy -= eShare;
      if (prey.mass >= MIN_MASS) rebuildBodyGeom(prey);
      predationBites++;
      b.gut.push({ energy: eShare + CARCASS_ENERGY, refractory: 2, origin: "prey", tp: prey.tp });
      b.lastMeal = t;
      b.lastFood = { id: prey.id, x: prey.x, y: prey.y, z: prey.z, origin: "prey" };
      b.meals++;
      return true;
    }

    const m = target.item;
    if (m.energy <= 0) return false;
    const bedBonus = m.settled >= 0 ? min(0.25, b.physGeom.bedContactArea * 0.04) : 0;
    const gutU = min(1, totalGut(b.genome) / 12);
    const pCatch = min(0.95, 0.10 + 0.78 * gutU * gutU + bedBonus);
    if (r >= pCatch) return false;
    b.gut.push({ energy: m.energy, refractory: m.refractory, origin: "detritus", tp: m.tp });
    b.lastMeal = t;
    b.lastFood = { id: m.id, x: m.x, y: m.y, z: m.z, origin: "detritus" };
    b.meals++;
    m.energy = -1;
    return true;
  }

  function digest(b: MorphBody) {
    if (b.gut.length === 0 || (t - b.digestTick) % DIGESTION_PERIOD !== 0) return;
    const item = b.gut.shift()!;
    const labile = (10 - item.refractory) / 10;
    const gutU = min(1, totalGut(b.genome) / 12);
    const refEff = 0.08 + 0.86 * gutU * gutU;
    const eff = clip(labile * 0.84 + (1 - labile) * refEff, 0.05, 0.94);
    const gained = min(item.energy, round(item.energy * eff));
    b.energy = min(78 + b.mass * 10, b.energy + gained);
    if (gained > 0) {
      const w = min(0.35, gained / 24);
      b.tp = b.tp * (1 - w) + (item.tp + 1.0) * w;
    }
    const growthThreshold = 34 + b.mass * 2;
    if (item.energy > 0 && b.energy >= growthThreshold && b.mass < b.genome.divMass + 2) {
      b.mass++;
      b.energy -= TISSUE_BUILD_COST;
      rebuildBodyGeom(b);
    } else {
      const unextracted = max(0, item.energy - gained);
      const wasteEnergy = item.refractory >= 10 ? 0 : min(10, floor(unextracted * 0.6));
      if (wasteEnergy === 0) nutrient[cell(b)]++;
      else emit("waste", b.x, max(0, b.y - 40), b.z, wasteEnergy, 10, item.tp);
    }
  }

  function step() {
    t++;
    // In shape_shuffled control, permute ONLY the 4 shape-grammar genes across living bodies every 128 ticks
    // while keeping each body's own (ax, lat) tissues and mass intact!
    if (mode === "shape_shuffled" && (t & 127) === 1 && bodies.length > 1) {
      const shapes = bodies.map((b) => ({
        budN: b.genome.budN,
        angle: b.genome.angle,
        aspect: b.genome.aspect,
        axialBias: b.genome.axialBias,
      }));
      for (let i = shapes.length - 1; i > 0; i--) {
        const j = key(seed, t, i * 19) % (i + 1);
        const tmp = shapes[i];
        shapes[i] = shapes[j];
        shapes[j] = tmp;
      }
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        b.shuffledShape = shapes[i];
        b.physGeom = buildBodyGeometry({ ...b.genome, ...shapes[i] }, b.mass);
      }
    }

    refreshWater();
    transportNutrients();
    harvestPhotonsAndNutrients();
    driftMotes();
    rebuildGrids();

    const nBodies = bodies.length;
    const bitten = new Uint8Array(nBodies);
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

    for (let j = 0; j < nBodies; j++) {
      const idx = (t + j) % nBodies;
      const b = bodies[idx];
      if (b.cooldown > 0) b.cooldown--;
      const pg = b.physGeom;
      const canEat =
        (totalJaw(b.genome) >= 2 || totalGut(b.genome) >= 2) &&
        b.gut.length < gutCapacity(b.mass, b.genome);
      const target = canEat ? findNearestTarget(b, idx) : null;
      let chase = target;
      if (target && tryEat(b, target, bitten)) chase = null;

      const ci = cell(b);
      const waterDensity = 222 - round((b.y / H) * 78) - round((field.heat[ci] - 180) * 0.14);
      const fBuoy = clip((waterDensity - (pg.netDensity + 3 * b.gut.length)) * 0.78, -58, 58);

      const mEff = max(4, b.mass + b.gut.length * 0.5);
      const flowScale = b.y < 140 ? 0.16 : 0.42;
      const ux = field.u[ci] * flowScale;
      const uy = field.v[ci] * flowScale;
      const uz = field.w[ci] * flowScale;

      let pushX = 0,
        pushY = 0,
        pushZ = 0;
      const bx0 = b.x >> 9,
        by0 = b.y >> 9,
        bz0 = b.z >> 9;
      for (let cy = max(0, by0 - 1); cy <= min(Y - 1, by0 + 1); cy++) {
        const yOff = cy * Z;
        for (let cz = max(0, bz0 - 1); cz <= min(Z - 1, bz0 + 1); cz++) {
          const rowOff = (cz + yOff) * X;
          for (let cx = max(0, bx0 - 1); cx <= min(X - 1, bx0 + 1); cx++) {
            let q = bodyHead[cx + rowOff];
            while (q !== -1) {
              if (q !== idx) {
                const o = bodies[q];
                const dx = b.x - o.x,
                  dy = b.y - o.y,
                  dz = b.z - o.z;
                const d2 = dx * dx + dy * dy + dz * dz;
                if (d2 > 0 && d2 < 210 * 210) {
                  const d = sqrt(d2);
                  const f = ((210 - d) / 210) * 24;
                  pushX += (dx / d) * f;
                  pushY += (dy / d) * f * 0.5;
                  pushZ += (dz / d) * f;
                }
              }
              q = bodyNext[q];
            }
          }
        }
      }

      let desiredYaw = b.yaw;
      let desiredPitch = 0;
      let throttle = 0.25;
      if (chase) {
        const targetY =
          chase.kind === "site"
            ? clip(b.y, round(chase.item.y * 0.45), chase.item.y)
            : chase.item.y;
        const dx = chase.item.x - b.x,
          dy = targetY - b.y,
          dz = chase.item.z - b.z;
        desiredYaw = atan2(dz, dx);
        desiredPitch = clip(atan2(dy, max(12, hypot(dx, dz))), -0.95, 0.95);
        throttle = 1.0;
      } else {
        let wx = cos(b.yaw),
          wz = msin(b.yaw);
        if (b.x < margin + 320) wx += 1.4;
        if (b.x > W - margin - 320) wx -= 1.4;
        if (b.z < 260) wz += 1.2;
        if (b.z > L - 260) wz -= 1.2;
        desiredYaw = wrapAngle(atan2(wz, wx) + 0.08 * (sin(b.id * 17 + t * 2) / 1024));
        throttle = b.y <= FLOOR_Y + 4 && fBuoy < -10 ? 0.12 : pg.thrustLever < 4 ? 0.14 : 0.28;
      }

      // Turning derived from real parallel-axis rotInertia and lateral fin turnLever
      const iRot = max(0.8, pg.rotInertia / 12);
      const maxTorque = 0.11 + 0.028 * pg.turnLever;
      const yawErr = wrapAngle(desiredYaw - b.yaw);
      const pitchErr = clip(desiredPitch - b.pitch, -1.2, 1.2);
      if (chase) throttle = 0.16 + 0.84 * max(0, cos(yawErr) * cos(pitchErr));

      const yawTorque = clip(yawErr * 0.55 - b.vyaw * 0.45, -maxTorque, maxTorque);
      const pitchTorque = clip(pitchErr * 0.55 - b.vpitch * 0.45, -maxTorque * 0.9, maxTorque * 0.9);
      const newVyaw = (b.vyaw + yawTorque / iRot) * 0.65;
      const newVpitch = (b.vpitch + pitchTorque / iRot) * 0.65;
      const newYaw = wrapAngle(b.yaw + newVyaw);
      const newPitch = clip(b.pitch + newVpitch, -1.05, 1.05);
      const turnWork = (abs(yawTorque) + abs(pitchTorque)) * iRot * 0.015;

      const ax = cos(newPitch) * cos(newYaw);
      const ay = msin(newPitch);
      const az = cos(newPitch) * msin(newYaw);

      const cycleTick = (b.cycleTick + 1) & 7;
      const stroking = cycleTick < b.genome.duty;
      const cycleImpulse = 38 + 26 * pg.thrustLever;
      const rawT = stroking ? throttle * (cycleImpulse / b.genome.duty) : 0;

      const onBed = b.y <= FLOOR_Y && fBuoy < 0;
      const chi = onBed ? clip(-fBuoy / 36, 0, 1) : 0;
      const waterT = (1 - chi) * rawT;

      let vx1 = b.vx + (waterT * ax + pushX) / mEff;
      let vy1 = b.vy + (waterT * ay + fBuoy + pushY) / mEff;
      let vz1 = b.vz + (waterT * az + pushZ) / mEff;

      // Hydrodynamic drag directly from grown frontalDrag & lateralDrag!
      const activeDragMult = stroking ? 2.0 : 1.0;
      const ca = 0.0024 * activeDragMult * pg.frontalDrag;
      const cl = 0.0032 * activeDragMult * pg.lateralDrag;
      const [wx1, wy1, wz1] = applyImplicitQuadDrag(
        vx1 - ux,
        vy1 - uy,
        vz1 - uz,
        ax,
        ay,
        az,
        ca,
        cl,
        mEff,
      );
      vx1 = ux + wx1;
      vy1 = uy + wy1;
      vz1 = uz + wz1;

      let normalLoad = 0,
        tractionForce = 0,
        bedWork = 0;
      if (b.y <= FLOOR_Y && vy1 < 0) {
        normalLoad = -mEff * vy1;
        vy1 = 0;
        const horizAim = hypot(ax, az);
        if (chi * rawT > 0 && horizAim > 1e-4 && normalLoad > 0) {
          const mu = 1.3 + min(0.8, pg.bedContactArea * 0.15);
          tractionForce = min(chi * rawT, mu * normalLoad);
          const hx = ax / horizAim,
            hz = az / horizAim;
          const vhBefore = vx1 * hx + vz1 * hz;
          const dv = tractionForce / mEff;
          vx1 += hx * dv;
          vz1 += hz * dv;
          bedWork = max(0, tractionForce * (vhBefore + 0.5 * dv)) / 12000;
          vx1 *= 0.88;
          vz1 *= 0.88;
        } else {
          vx1 *= 0.72;
          vz1 *= 0.72;
        }
      }

      const relAlongA = (vx1 - ux) * ax + (vy1 - uy) * ay + (vz1 - uz) * az;
      const slipPower = (waterT * waterT) / (26000 * (pg.thrustLever * 0.35 + 1.5));
      const mechWork = max(0, waterT * relAlongA) / 14000;
      const locoBurn = slipPower + mechWork + bedWork + turnWork;

      const nx = clip(round(b.x + vx1), margin, W - margin);
      const ny = clip(round(b.y + vy1), FLOOR_Y, H - 160);
      const nz = clip(round(b.z + vz1), 140, L - 140);
      if (nx <= margin || nx >= W - margin) vx1 = -vx1 * 0.5;
      if (ny >= H - 160) vy1 = min(0, vy1);
      if (nz <= 140 || nz >= L - 140) vz1 = -vz1 * 0.5;

      nextState[idx] = {
        x: nx,
        y: ny,
        z: nz,
        vx: vx1,
        vy: vy1,
        vz: vz1,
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

    const alive: MorphBody[] = [];
    const newborns: MorphBody[] = [];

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

      // Death check BEFORE digestion so lethally bitten prey cannot regrow (Sol R3 catch!)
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
      if (massChanged) rebuildBodyGeom(b);

      const divThresholdEnergy = 26 + b.genome.divMass * 2;
      if (b.mass >= b.genome.divMass && b.energy >= divThresholdEnergy) {
        // Offspring starts as a small 2-3 segment bud (mass = 5..7) and must regrow its adult form!
        const childMass = floor(b.mass / 2);
        const parentMass = b.mass - childMass;
        const childGut = b.gut.splice(0, floor(b.gut.length / 2));
        const availEnergy = max(0, b.energy - DIV_ENERGY_COST);
        const childEnergy = availEnergy * 0.5;
        b.mass = parentMass;
        b.energy = availEnergy - childEnergy;
        b.lastDivide = t;
        b.offspring++;
        rebuildBodyGeom(b);

        const r1 = key(seed, t, b.id * 257 + births);
        const r2 = key(seed, t, b.id * 521 + births);
        const r3 = key(seed, t, b.id * 773 + births);
        const childGenome = mutateGenome(b.genome, r1, r2, r3);
        const nextGen = b.generation + 1;
        if (nextGen > maxGeneration) maxGeneration = nextGen;
        births++;

        const id = ++serial;
        const grownC = buildBodyGeometry(childGenome, childMass);
        const physC = resolvePhysGeom(childGenome, childMass, mode, grownC);
        newborns.push({
          id,
          x: clip(b.x + (((r1 & 1) === 0 ? 1 : -1) * 58), margin, W - margin),
          y: clip(b.y, FLOOR_Y, H - 160),
          z: clip(b.z + ((((r1 >>> 1) & 1) === 0 ? 1 : -1) * 42), 140, L - 140),
          parentId: b.id,
          founderId: b.founderId,
          generation: nextGen,
          born: t,
          mass: childMass,
          energy: childEnergy,
          gut: childGut,
          genome: childGenome,
          geom: grownC,
          physGeom: physC,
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
          meals: 0,
          offspring: 0,
        });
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
      if (!Number.isInteger(b.mass) || b.mass < MIN_MASS || !validateMorphGenome(b.genome)) {
        throw Error(`Invalid MorphBody ${b.id} at t=${t}`);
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
    get maxGeneration() {
      return maxGeneration;
    },
    get totalMatter() {
      return TOTAL_MATTER;
    },
  };
}

export type Morph = ReturnType<typeof morph>;
export { DAY, H, L, W };
