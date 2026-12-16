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

export type TrophMode =
  | "evolve"
  | "dark"
  | "no_predation"
  | "well_mixed_N"
  | "neutral_metab";

export type MoteSource = "waste" | "carcass" | "feed";
export type FoodOrigin = "photo" | "leaf" | "prey" | "detritus";

export interface TrophGenome {
  photo: number; // soft photosynthetic light-harvesting & dissolved N uptake (0..16)
  jaw: number; // hard biting/shearing armor & fracture force (0..16)
  gut: number; // dense visceral detrital/refractory digestion & scavenging (0..16)
  fin: number; // medium-density propulsion muscle & turning torque (0..16)
  vac: number; // ONLY buoyant tissue (very soft, light, zero other function) (0..16)
  duty: number; // stroke duty 1..8
  divMass: number; // division mass 8..22 (even)
}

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

export interface Organism extends Point {
  id: number;
  parentId: number;
  founderId: number;
  generation: number;
  born: number;
  mass: number;
  energy: number;
  gut: GutItem[];
  genome: TrophGenome;
  // Embodied kinematics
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
  // Metabolic telemetry (honest, read-only for visuals & science)
  lastPhotons: number;
  tp: number; // bookkeeping trophic position (light=0 -> autotroph=1, herbivore=2, predator=2-3+)
  photoEnergyTotal: number;
  leafEnergyTotal: number;
  preyEnergyTotal: number;
  detritusEnergyTotal: number;
  // Life history
  cooldown: number;
  digestTick: number;
  lastMeal: number;
  lastFood: (Point & { id: number; origin: FoodOrigin }) | null;
  lastDivide: number;
  meals: number;
  offspring: number;
}

export interface TrophFounderSpec {
  genome: TrophGenome;
  count: number;
  mass?: number;
  energy?: number;
}

export interface TrophOptions {
  mode?: TrophMode;
  founders?: TrophFounderSpec[];
  noMutation?: boolean;
}

export const SIMPLEX_BUDGET = 16;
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
export const Q_LIGHT = 110;

export const FOUNDER_GENOME: TrophGenome = {
  photo: 3,
  jaw: 3,
  gut: 3,
  fin: 4,
  vac: 3,
  duty: 5,
  divMass: 12,
};

const round = Math.round;
const { cos, sin: msin, sqrt, atan2, hypot, abs, max, min, PI, cbrt, floor } = Math;
const margin = round(W * 0.065);
const originTick = 174;

type SimplexKey = "photo" | "jaw" | "gut" | "fin" | "vac";
const SIMPLEX_PAIRS: ReadonlyArray<readonly [SimplexKey, SimplexKey]> = [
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

export function cloneGenome(g: TrophGenome): TrophGenome {
  return { ...g };
}

export function validateGenome(g: TrophGenome): boolean {
  return (
    Number.isInteger(g.photo) &&
    Number.isInteger(g.jaw) &&
    Number.isInteger(g.gut) &&
    Number.isInteger(g.fin) &&
    Number.isInteger(g.vac) &&
    Number.isInteger(g.duty) &&
    Number.isInteger(g.divMass) &&
    g.photo >= 0 &&
    g.jaw >= 0 &&
    g.gut >= 0 &&
    g.fin >= 0 &&
    g.vac >= 0 &&
    g.photo + g.jaw + g.gut + g.fin + g.vac === SIMPLEX_BUDGET &&
    g.duty >= 1 &&
    g.duty <= 8 &&
    g.divMass >= 8 &&
    g.divMass <= 22 &&
    g.divMass % 2 === 0
  );
}

function wrapAngle(a: number): number {
  while (a > PI) a -= 2 * PI;
  while (a < -PI) a += 2 * PI;
  return a;
}

function convexResp(v: number, base: number, span: number): number {
  const u = min(1, v / 12);
  return base + span * u * u;
}

/**
 * Physical fracture resistance of an organism's body (NO species tags).
 * Soft sunlit phototrophs (high photo + vac) are low toughness; jaw-armored bodies are tough.
 */
export function bodyToughness(g: TrophGenome, mass: number): number {
  const base = 8 + 10 * g.jaw + 3 * g.fin + 2 * g.gut + 1 * g.photo;
  return base * (0.65 + 0.035 * mass);
}

/**
 * Exact largest-remainder integer apportioning: sum(out) === total ALWAYS.
 */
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
  // Deterministic largest-remainder with rotating tie-break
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

export function troph(seed: number, options: TrophOptions = {}) {
  const mode: TrophMode = options.mode ?? "evolve";
  const isDark = mode === "dark";
  const noPredation = mode === "no_predation";
  const wellMixedN = mode === "well_mixed_N";
  const neutralMetab = mode === "neutral_metab";
  const noMutation = options.noMutation ?? false;

  const field = water();
  const sites: Site[] = [];
  const bodies: Organism[] = [];
  const snow: Mote[] = [];

  // Exact integer dissolved inorganic nutrient pool per Tidepool water cell (546 cells)
  let nutrient = new Int32Array(N);
  let nutrientNext = new Int32Array(N);
  // Spatialized bottom sediment (13 x 6 = 78 bed columns)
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

  // Initialize spatialized bed sediment (~624 units across 78 bed columns) for crisp ~140-240 community
  for (let c = 0; c < bedCols; c++) {
    bedSediment[c] = 8;
  }
  // Initialize dissolved nutrient gradient (rich near bottom y=0..2, modest near top)
  for (let y = 0; y < Y; y++) {
    const perCell = y === 0 ? 4 : y === 1 ? 2 : y === 2 ? 2 : 1;
    for (let z = 0; z < Z; z++) {
      for (let x = 0; x < X; x++) {
        nutrient[x + X * (z + Z * y)] = perCell;
      }
    }
  }

  // 30 rooted ribbon-garden sites (compete directly for N_cell & local photons!)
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

  function spawnBody(
    genome: TrophGenome,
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
      genome: cloneGenome(genome),
      vx: cos(yaw) * 6,
      vy: 0,
      vz: msin(yaw) * 6,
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
      photoEnergyTotal: 0,
      leafEnergyTotal: 0,
      preyEnergyTotal: 0,
      detritusEnergyTotal: 0,
      cooldown: 0,
      digestTick: r % DIGESTION_PERIOD,
      lastMeal: -1,
      lastFood: null,
      lastDivide: -1,
      meals: 0,
      offspring: 0,
    });
  }

  const founderSpecs: TrophFounderSpec[] = options.founders ?? [
    { genome: FOUNDER_GENOME, count: 56, mass: 9, energy: 95 },
  ];
  for (const spec of founderSpecs) {
    for (let k = 0; k < spec.count; k++) {
      const r = key(seed, 23, serial + 1 + k * 41);
      const x = margin + (((r & 4095) * (W - 2 * margin)) / 4096);
      const y = FLOOR_Y + 60 + ((((r >>> 12) & 1023) * (H - 360)) / 1024);
      const z = 180 + ((((r >>> 22) & 1023) * (L - 360)) / 1024);
      spawnBody(spec.genome, spec.mass ?? 9, spec.energy ?? 95, x, y, z, 0, 0, 0);
    }
  }

  // Initial detrital motes near lower water
  for (let j = 0; j < 75; j++) {
    const r = key(seed, 7, serial + 1);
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

  function effectiveGenome(b: Organism): TrophGenome {
    return neutralMetab ? FOUNDER_GENOME : b.genome;
  }

  function mutateGenome(g: TrophGenome, r1: number, r2: number): TrophGenome {
    const out = cloneGenome(g);
    if (noMutation) return out;
    if ((r1 & 1) === 0) {
      const pair = SIMPLEX_PAIRS[(r1 >>> 2) % SIMPLEX_PAIRS.length];
      const fwd = ((r1 >>> 6) & 1) === 0;
      const donor = fwd ? pair[0] : pair[1];
      const recv = fwd ? pair[1] : pair[0];
      if (out[donor] > 0 && out[recv] < SIMPLEX_BUDGET) {
        out[donor]--;
        out[recv]++;
      }
    }
    if ((r2 & 3) === 0) {
      const cand = out.duty + (((r2 >>> 2) & 1) === 0 ? 1 : -1);
      if (cand >= 1 && cand <= 8) out.duty = cand;
    }
    if (((r2 >>> 8) & 255) < 51) {
      const cand = out.divMass + (((r2 >>> 16) & 1) === 0 ? 2 : -2);
      if (cand >= 8 && cand <= 22) out.divMass = cand;
    }
    return out;
  }

  function sedimentTotal(): number {
    let s = 0;
    for (let i = 0; i < bedCols; i++) s += bedSediment[i];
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
      const eg = effectiveGenome(b);
      if (eg.photo > 0) {
        field.shade[cell(b)] += eg.photo * 2;
      }
    }
    currents(field, originTick + t, "ocean");
    if (isDark) field.light.fill(0);
  }
  refreshWater();

  /**
   * Exact integer remineralization + conservative donor-cell advection & diffusion of N_cell[546].
   * Every debit equals an identical credit; walls have zero outward flux.
   */
  function transportNutrients() {
    // 1. Bed sediment remineralizes stochastically into bottom water cells (y = 0)
    for (let z = 0; z < Z; z++) {
      for (let x = 0; x < X; x++) {
        const col = x + X * z;
        const c0 = col; // y = 0 -> x + X*(z + Z*0) === col
        if (bedSediment[col] > 0 && nutrient[c0] < 18) {
          const r = key(seed, t, 40000 + col);
          if ((r & 15) === 0) {
            bedSediment[col]--;
            nutrient[c0]++;
          }
        }
      }
    }

    // 2. Well-mixed nutrient control: redistribute exact total N uniformly across all 546 cells
    if (wellMixedN) {
      let totalN = 0;
      for (let i = 0; i < N; i++) totalN += nutrient[i];
      const base = floor(totalN / N);
      let rem = totalN - base * N;
      nutrient.fill(base);
      const start = key(seed, t, 77777) % N;
      for (let k = 0; k < rem; k++) {
        nutrient[(start + k) % N]++;
      }
      return;
    }

    // 3. Conservative donor-cell advection + diffusion every 4 ticks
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

          // Build exact neighbor weights: stay + up to 6 face neighbors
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

          const u = field.u[i];
          const v = field.v[i];
          const wv = field.w[i];
          // Diffusion + upward/horizontal Tidepool advection (kept modest so real bottom-to-top gradient persists!)
          addNbr(x + 1, y, z, u >> 2, 7);
          addNbr(x - 1, y, z, -u >> 2, 7);
          addNbr(x, y, z + 1, wv >> 2, 7);
          addNbr(x, y, z - 1, -wv >> 2, 7);
          addNbr(x, y + 1, z, (v >> 2) + 6, 7);
          addNbr(x, y - 1, z, -v >> 2, 5);

          const stayW = max(32, Q - outSum);
          dstIdx[m] = i;
          wts[m] = stayW;
          m++;

          const sliceW = wts.slice(0, m);
          if (amt <= 6) {
            // Conservative stochastic transfer at low concentration so lone units still advect/diffuse
            let wSum = 0;
            for (let k = 0; k < m; k++) wSum += sliceW[k];
            for (let uIdx = 0; uIdx < amt; uIdx++) {
              const roll = key(seed, t, i * 31 + uIdx) % wSum;
              let acc = 0;
              let pick = m - 1;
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
            for (let k = 0; k < m; k++) {
              nutrientNext[dstIdx[k]] += sliceOut[k];
            }
          }
        }
      }
    }
    const tmp = nutrient;
    nutrient = nutrientNext;
    nutrientNext = tmp;
  }

  /**
   * Exact finite downward photon column ray-cast & strict self-shading partition.
   * sum(all absorbed shares in cell i) === absorbed_i, absorbed_i + I_below === I_i.
   * Zero energy multiplication possible; dark mode yields identically 0 photons.
   */
  function harvestPhotonsAndNutrients() {
    for (const b of bodies) b.lastPhotons = 0;

    if (!isDark) {
      // Group sites and photosynthetic bodies by cell
      const cellSites: Site[][] = Array.from({ length: N }, () => []);
      const cellBodies: Organism[][] = Array.from({ length: N }, () => []);
      for (const s of sites) cellSites[cell(s)].push(s);
      for (const b of bodies) {
        if (effectiveGenome(b).photo > 0) cellBodies[cell(b)].push(b);
      }

      for (let z = 0; z < Z; z++) {
        for (let x = 0; x < X; x++) {
          const topIdx = x + X * (z + Z * (Y - 1));
          let I = floor(field.light[topIdx] * 1.55);
          if (I <= 0) continue;

          for (let y = Y - 1; y >= 0 && I > 0; y--) {
            const ci = x + X * (z + Z * y);
            const sList = cellSites[ci];
            const bList = cellBodies[ci];
            // Optical absorption weights: water background + sites + organisms
            const waterW = 14;
            const weights: number[] = [waterW];
            for (const s of sList) weights.push(s.mass * 0.45);
            for (const b of bList) {
              const eg = effectiveGenome(b);
              // Physical optical trade-off: opaque jaw armor (jaw>=6) fully blocks internal chloroplasts
              const clarity = max(0, 1 - eg.jaw / 6);
              const pFrac = min(1, eg.photo / 12);
              const area =
                clarity * clarity * (0.25 + 3.8 * pFrac * pFrac) * eg.photo * cbrt(b.mass / 9);
              weights.push(area);
            }
            let A = 0;
            for (let k = 0; k < weights.length; k++) A += weights[k];
            const absorbed = floor((I * A) / (Q_LIGHT + A));
            I -= absorbed;
            if (absorbed <= 0) continue;

            const shares = new Array<number>(weights.length).fill(0);
            apportionIntegers(absorbed, weights, shares, (t + ci) % weights.length);

            let offset = 1;
            for (let k = 0; k < sList.length; k++) {
              const s = sList[k];
              const ph = shares[offset++];
              s.energy = min(120, s.energy + ph * 0.14);
            }
            for (let k = 0; k < bList.length; k++) {
              const b = bList[k];
              const ph = shares[offset++];
              // Strict thermodynamic conversion: η <= 0.40 of absorbed photon quantum
              const eGain = ph * 0.13;
              const maxE = 75 + b.mass * 10;
              b.energy = min(maxE, b.energy + eGain);
              b.lastPhotons = ph;
              b.photoEnergyTotal += eGain;
              if (eGain > 0.01) {
                // Bookkeeping TP moves gently toward 1.0 (light = 0 -> autotroph = 1.0)
                const w = min(0.15, eGain / 18);
                b.tp = b.tp * (1 - w) + 1.0 * w;
              }
            }
          }
        }
      }
    }

    // Shared local dissolved nutrient uptake: rooted sites AND pelagic phototrophs compete for N_cell[i]!
    // 1. Rooted sites build +1 mass using stored solar energy & adjacent cell N_cell
    for (const s of sites) {
      const ci = cell(s);
      // Root access: cell of root (y=0) or canopy cell
      const rootCell = (s.x >> 9) + X * (s.z >> 9);
      const takeCell = nutrient[rootCell] > 0 ? rootCell : nutrient[ci] > 0 ? ci : -1;
      if (takeCell !== -1 && s.mass < s.capacity && s.energy >= 18) {
        const r = key(seed, t, s.id * 53);
        if ((r & 7) === 0) {
          nutrient[takeCell]--;
          s.mass++;
          s.energy -= 18;
          growth++;
          tip(s);
        }
      }
    }

    // 2. Photosynthetic organisms synthesize +1 structural mass from stored energy + local N_cell[i]
    for (let j = 0; j < bodies.length; j++) {
      const b = bodies[(t + j) % bodies.length];
      const eg = effectiveGenome(b);
      if (eg.photo < 2) continue;
      const ci = cell(b);
      const growthThreshold = 34 + b.mass * 2;
      if (
        nutrient[ci] > 0 &&
        b.energy >= growthThreshold &&
        b.mass < eg.divMass + 2 &&
        b.lastPhotons > 0
      ) {
        const pUptake = convexResp(eg.photo, 0.04, 0.42);
        const r = (key(seed, t, b.id * 89) & 65535) / 65536;
        if (r < pUptake) {
          nutrient[ci]--;
          b.mass++;
          b.energy -= TISSUE_BUILD_COST;
          // Autotrophic biosynthesis anchors TP at 1.0
          b.tp = b.tp * 0.78 + 1.0 * 0.22;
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
        const col = (p.x >> 9) + X * (p.z >> 9);
        bedSediment[col]++;
      } else {
        snow[n++] = p;
      }
    }
    snow.length = n;
  }

  function rebuildGrids() {
    cellHead.fill(-1);
    if (moteNext.length < snow.length) {
      moteNext = new Int32Array(max(snow.length * 2, 4096));
    }
    for (let i = 0; i < snow.length; i++) {
      if (snow[i].energy <= 0) continue;
      const c = cell(snow[i]);
      moteNext[i] = cellHead[c];
      cellHead[c] = i;
    }

    bodyHead.fill(-1);
    if (bodyNext.length < bodies.length) {
      bodyNext = new Int32Array(max(bodies.length * 2, 1024));
    }
    for (let i = 0; i < bodies.length; i++) {
      const c = cell(bodies[i]);
      bodyNext[i] = bodyHead[c];
      bodyHead[c] = i;
    }
  }

  function gutCapacity(mass: number, g: TrophGenome): number {
    return 2 + (g.gut >> 2) + (mass >> 3);
  }

  function findNearestTarget(b: Organism, selfIdx: number, eg: TrophGenome) {
    // Purely local scan within SENSE_RADIUS (768u -> ±2 cells)
    const cx0 = b.x >> 9;
    const cy0 = b.y >> 9;
    const cz0 = b.z >> 9;
    const xLo = max(0, cx0 - 2);
    const xHi = min(X - 1, cx0 + 2);
    const yLo = max(0, cy0 - 2);
    const yHi = min(Y - 1, cy0 + 2);
    const zLo = max(0, cz0 - 2);
    const zHi = min(Z - 1, cz0 + 2);

    let bestD2 = SENSE_RADIUS2 + 1;
    let bestKind: "mote" | "site" | "prey" | null = null;
    let bestMoteIdx = -1;
    let bestPreyIdx = -1;
    let bestSite: Site | null = null;

    // 1. Edible motes (detritus/carcass/feed)
    for (let cy = yLo; cy <= yHi; cy++) {
      const yOff = cy * Z;
      for (let cz = zLo; cz <= zHi; cz++) {
        const rowOff = (cz + yOff) * X;
        for (let cx = xLo; cx <= xHi; cx++) {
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

    // 2. Living prey (ONLY if jaw can plausibly pierce target toughness — zero species tags!)
    const jawForce = 1.65 * eg.jaw * eg.jaw;
    if (!noPredation && eg.jaw >= 3) {
      for (let cy = yLo; cy <= yHi; cy++) {
        const yOff = cy * Z;
        for (let cz = zLo; cz <= zHi; cz++) {
          const rowOff = (cz + yOff) * X;
          for (let cx = xLo; cx <= xHi; cx++) {
            let q = bodyHead[cx + rowOff];
            while (q !== -1) {
              if (q !== selfIdx) {
                const prey = bodies[q];
                if (prey.mass >= MIN_MASS) {
                  const tough = bodyToughness(effectiveGenome(prey), prey.mass);
                  if (jawForce >= tough * 0.65) {
                    const d2 = dist2(b, prey);
                    if (d2 < bestD2) {
                      bestD2 = d2;
                      bestKind = "prey";
                      bestPreyIdx = q;
                    }
                  }
                }
              }
              q = bodyNext[q];
            }
          }
        }
      }
    }

    // 3. Rooted plant canopy leaves (toughness = 58)
    if (eg.jaw >= 3 && jawForce >= 58 * 0.45) {
      for (let i = 0; i < sites.length; i++) {
        const s = sites[i];
        if (s.mass <= ROOT_REFUGE || s.y < 200) continue;
        const bladeY = clip(b.y, round(s.y * 0.45), s.y);
        const dx = b.x - s.x;
        const dy = b.y - bladeY;
        const dz = b.z - s.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestKind = "site";
          bestSite = s;
        }
      }
    }

    if (bestKind === "site" && bestSite) return { kind: "site" as const, item: bestSite, d2: bestD2 };
    if (bestKind === "prey" && bestPreyIdx !== -1) return { kind: "prey" as const, index: bestPreyIdx, item: bodies[bestPreyIdx], d2: bestD2 };
    if (bestKind === "mote" && bestMoteIdx !== -1) return { kind: "mote" as const, index: bestMoteIdx, item: snow[bestMoteIdx], d2: bestD2 };
    return null;
  }

  function tryEat(
    b: Organism,
    target: ReturnType<typeof findNearestTarget>,
    eg: TrophGenome,
    bittenThisTick: Uint8Array,
  ): boolean {
    if (!target || b.cooldown > 0) return false;
    if (b.gut.length >= gutCapacity(b.mass, eg)) return false;

    const reach = 140 + b.mass * 4;
    if (target.d2 > reach * reach) return false;

    b.cooldown = HANDLING_COOLDOWN;
    const r = (key(seed, t, b.id * 97 + target.item.id) & 65535) / 65536;
    const jawForce = 1.65 * eg.jaw * eg.jaw;

    if (target.kind === "site") {
      const s = target.item;
      if (s.mass <= ROOT_REFUGE) return false;
      const pShear = clip(jawForce / (jawForce + 58), 0.02, 0.92);
      if (r >= pShear) return false;
      s.mass--;
      tip(s);
      b.energy = max(0, b.energy - 1.5); // bite work
      b.gut.push({ energy: 26, refractory: 6, origin: "leaf", tp: 1.0 });
      b.lastMeal = t;
      b.lastFood = { id: s.id, x: s.x, y: s.y, z: s.z, origin: "leaf" };
      b.meals++;
      return true;
    }

    if (target.kind === "prey") {
      const prey = target.item;
      if (bittenThisTick[target.index] || prey.mass < MIN_MASS) return false;
      const tough = bodyToughness(effectiveGenome(prey), prey.mass);
      if (jawForce < tough * 0.5) return false;
      const pBite = clip(jawForce / (jawForce + tough), 0.05, 0.92);
      b.energy = max(0, b.energy - 2.0); // bite work paid on attempt
      if (r >= pBite) return false;

      // Atomic living-tissue transfer: 1 unit of prey structural mass + proportional stored energy
      bittenThisTick[target.index] = 1;
      const eShare = min(18, floor(max(0, prey.energy) / prey.mass));
      prey.mass--;
      prey.energy -= eShare;
      predationBites++;

      b.gut.push({
        energy: eShare + CARCASS_ENERGY,
        refractory: 2,
        origin: "prey",
        tp: prey.tp,
      });
      b.lastMeal = t;
      b.lastFood = { id: prey.id, x: prey.x, y: prey.y, z: prey.z, origin: "prey" };
      b.meals++;
      return true;
    }

    // Mote scavenging (gut specialist axis)
    const m = target.item;
    if (m.energy <= 0) return false;
    const pCatch = convexResp(eg.gut, 0.10, 0.85);
    if (r >= pCatch) return false;
    b.gut.push({ energy: m.energy, refractory: m.refractory, origin: "detritus", tp: m.tp });
    b.lastMeal = t;
    b.lastFood = { id: m.id, x: m.x, y: m.y, z: m.z, origin: "detritus" };
    b.meals++;
    m.energy = -1;
    return true;
  }

  function digest(b: Organism, eg: TrophGenome) {
    if (b.gut.length === 0) return;
    if ((t - b.digestTick) % DIGESTION_PERIOD !== 0) return;
    const item = b.gut.shift()!;
    const labile = (10 - item.refractory) / 10;
    const refEff = convexResp(eg.gut, 0.08, 0.86);
    const eff = clip(labile * 0.84 + (1 - labile) * refEff, 0.05, 0.94);
    const gained = min(item.energy, round(item.energy * eff));
    const maxE = 75 + b.mass * 10;
    b.energy = min(maxE, b.energy + gained);

    if (item.origin === "leaf") b.leafEnergyTotal += gained;
    else if (item.origin === "prey") b.preyEnergyTotal += gained;
    else b.detritusEnergyTotal += gained;

    if (gained > 0) {
      const w = min(0.35, gained / 24);
      b.tp = b.tp * (1 - w) + (item.tp + 1.0) * w;
    }

    const growthThreshold = 34 + b.mass * 2;
    if (item.energy > 0 && b.energy >= growthThreshold && b.mass < eg.divMass + 2) {
      b.mass++;
      b.energy -= TISSUE_BUILD_COST;
    } else {
      const unextracted = max(0, item.energy - gained);
      const wasteEnergy = item.refractory >= 10 ? 0 : min(10, floor(unextracted * 0.6));
      if (wasteEnergy === 0) {
        // Fully mineralized nutrient unit returns directly to local dissolved N_cell!
        nutrient[cell(b)]++;
      } else {
        emit("waste", b.x, max(0, b.y - 40), b.z, wasteEnergy, 10, item.tp);
      }
    }
  }

  function step() {
    t++;
    refreshWater();
    transportNutrients();
    harvestPhotonsAndNutrients();
    driftMotes();
    rebuildGrids();

    const nBodies = bodies.length;
    const bittenThisTick = new Uint8Array(nBodies);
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
      const eg = effectiveGenome(b);
      if (b.cooldown > 0) b.cooldown--;

      // Only actively seek solid food if not a pure phototroph (or if gut has room & jaw/gut > 1)
      const canEat = (eg.jaw >= 2 || eg.gut >= 2) && b.gut.length < gutCapacity(b.mass, eg);
      const target = canEat ? findNearestTarget(b, idx, eg) : null;
      let chase = target;
      if (target && tryEat(b, target, eg, bittenThisTick)) {
        chase = null;
      }

      const ci = cell(b);
      const localHeat = field.heat[ci];
      // STRICT physical density: ONLY vac is lighter than water! photo is slightly dense (+2)!
      const waterDensity = 222 - round((b.y / H) * 78) - round((localHeat - 180) * 0.14);
      const bodyDensity =
        166 + 2 * eg.photo + 5 * eg.jaw + 6 * eg.gut + 4 * eg.fin - 14 * eg.vac + 3 * b.gut.length;
      const fBuoy = clip((waterDensity - bodyDensity) * 0.78, -58, 58);

      const mEff = max(4, b.mass + b.gut.length * 0.5);
      const flowScale = b.y < 140 ? 0.16 : 0.42;
      const ux = field.u[ci] * flowScale;
      const uy = field.v[ci] * flowScale;
      const uz = field.w[ci] * flowScale;

      // Local crowding repulsion
      let pushX = 0,
        pushY = 0,
        pushZ = 0;
      const bx0 = b.x >> 9;
      const by0 = b.y >> 9;
      const bz0 = b.z >> 9;
      for (let cy = max(0, by0 - 1); cy <= min(Y - 1, by0 + 1); cy++) {
        const yOff = cy * Z;
        for (let cz = max(0, bz0 - 1); cz <= min(Z - 1, bz0 + 1); cz++) {
          const rowOff = (cz + yOff) * X;
          for (let cx = max(0, bx0 - 1); cx <= min(X - 1, bx0 + 1); cx++) {
            let q = bodyHead[cx + rowOff];
            while (q !== -1) {
              if (q !== idx) {
                const o = bodies[q];
                const dx = b.x - o.x;
                const dy = b.y - o.y;
                const dz = b.z - o.z;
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
        const dx = chase.item.x - b.x;
        const dy = targetY - b.y;
        const dz = chase.item.z - b.z;
        desiredYaw = atan2(dz, dx);
        desiredPitch = clip(atan2(dy, max(12, hypot(dx, dz))), -0.95, 0.95);
        throttle = 1.0;
      } else {
        let wx = cos(b.yaw);
        let wz = msin(b.yaw);
        if (b.x < margin + 320) wx += 1.4;
        if (b.x > W - margin - 320) wx -= 1.4;
        if (b.z < 260) wz += 1.2;
        if (b.z > L - 260) wz -= 1.2;
        desiredYaw = wrapAngle(atan2(wz, wx) + 0.08 * (sin(b.id * 17 + t * 2) / 1024));
        desiredPitch = 0;
        // Phototrophs with low fin drift quietly on buoyancy; dense floor dwellers rest cheaply
        throttle = b.y <= FLOOR_Y + 4 && fBuoy < -10 ? 0.12 : eg.fin <= 1 ? 0.15 : 0.30;
      }

      const iRot = (mEff / 10) * (1 + eg.photo * 0.12);
      const maxTorque = 0.12 + 0.065 * eg.fin;
      const yawErr = wrapAngle(desiredYaw - b.yaw);
      const pitchErr = clip(desiredPitch - b.pitch, -1.2, 1.2);
      if (chase) {
        const align = max(0, cos(yawErr) * cos(pitchErr));
        throttle = 0.16 + 0.84 * align;
      }
      const yawTorque = clip(yawErr * 0.55 - b.vyaw * 0.45, -maxTorque, maxTorque);
      const pitchTorque = clip(pitchErr * 0.55 - b.vpitch * 0.45, -maxTorque * 0.9, maxTorque * 0.9);
      const newVyaw = (b.vyaw + yawTorque / iRot) * 0.65;
      const newVpitch = (b.vpitch + pitchTorque / iRot) * 0.65;
      const newYaw = wrapAngle(b.yaw + newVyaw);
      const newPitch = clip(b.pitch + newVpitch, -1.05, 1.05);
      const turnWork = (abs(yawTorque) + abs(pitchTorque)) * iRot * 0.016;

      const ax = cos(newPitch) * cos(newYaw);
      const ay = msin(newPitch);
      const az = cos(newPitch) * msin(newYaw);

      const cycleTick = (b.cycleTick + 1) & 7;
      const stroking = cycleTick < eg.duty;
      const cycleImpulse = 42 + 64 * eg.fin;
      const rawT = stroking ? throttle * (cycleImpulse / eg.duty) : 0;

      const onBed = b.y <= FLOOR_Y && fBuoy < 0;
      const chi = onBed ? clip(-fBuoy / 36, 0, 1) : 0;
      const waterT = (1 - chi) * rawT;

      let vx1 = b.vx + (waterT * ax + pushX) / mEff;
      let vy1 = b.vy + (waterT * ay + fBuoy + pushY) / mEff;
      let vz1 = b.vz + (waterT * az + pushZ) / mEff;

      const activeDragMult = stroking ? 2.1 : 1.0;
      const ca = 0.0055 * activeDragMult * (1 + 0.18 * eg.photo + 0.035 * mEff);
      const cl = 4.0 * ca;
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

      let normalLoad = 0;
      let tractionForce = 0;
      let bedWork = 0;
      if (b.y <= FLOOR_Y && vy1 < 0) {
        normalLoad = -mEff * vy1;
        vy1 = 0;
        const horizAim = hypot(ax, az);
        if (chi * rawT > 0 && horizAim > 1e-4 && normalLoad > 0) {
          tractionForce = min(chi * rawT, 1.65 * normalLoad);
          const hx = ax / horizAim;
          const hz = az / horizAim;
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
      const slipPower = (waterT * waterT) / (26000 * (eg.fin + 1.5));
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
    for (let i = 0; i < snow.length; i++) {
      if (snow[i].energy >= 0) snow[keptMotes++] = snow[i];
    }
    snow.length = keptMotes;

    const alive: Organism[] = [];
    const newborns: Organism[] = [];

    for (let i = 0; i < nBodies; i++) {
      const b = bodies[i];
      const eg = effectiveGenome(b);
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

      digest(b, eg);

      const ci = cell(b);
      const heat = field.heat[ci];
      const age = t - b.born;
      const wear = age > 1500 ? (age - 1500) / 2400 : 0;
      const baseMaint = (b.mass * (3.6 + heat / 100)) / 940;
      const tissueMaint = (eg.photo * 1.1 + eg.jaw * 1.3 + eg.gut * 0.9 + eg.fin * 1.1 + eg.vac * 0.3) / 540;
      const burn = max(0.06, baseMaint + tissueMaint + st.locoBurn + wear);
      b.energy -= burn;

      while (b.energy <= 0 && b.mass >= MIN_MASS) {
        b.mass--;
        b.energy += CATABOLISM_RETURN;
        // Catabolized inorganic nutrient returns directly to local water cell!
        nutrient[ci]++;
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

      const divThresholdEnergy = 26 + eg.divMass * 2;
      if (b.mass >= eg.divMass && b.energy >= divThresholdEnergy) {
        const childMass = floor(b.mass / 2);
        const parentMass = b.mass - childMass;
        const childGut = b.gut.splice(0, floor(b.gut.length / 2));
        const availEnergy = max(0, b.energy - DIV_ENERGY_COST);
        const childEnergy = availEnergy * 0.5;
        b.mass = parentMass;
        b.energy = availEnergy - childEnergy;
        b.lastDivide = t;
        b.offspring++;

        const r1 = key(seed, t, b.id * 257 + births);
        const r2 = key(seed, t, b.id * 521 + births);
        const childGenome = mutateGenome(b.genome, r1, r2);
        const nextGen = b.generation + 1;
        if (nextGen > maxGeneration) maxGeneration = nextGen;
        births++;

        const id = ++serial;
        const offX = ((r1 & 1) === 0 ? 1 : -1) * 56;
        const offZ = (((r1 >>> 1) & 1) === 0 ? 1 : -1) * 40;
        newborns.push({
          id,
          x: clip(b.x + offX, margin, W - margin),
          y: clip(b.y, FLOOR_Y, H - 160),
          z: clip(b.z + offZ, 140, L - 140),
          parentId: b.id,
          founderId: b.founderId,
          generation: nextGen,
          born: t,
          mass: childMass,
          energy: childEnergy,
          gut: childGut,
          genome: childGenome,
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
          photoEnergyTotal: 0,
          leafEnergyTotal: 0,
          preyEnergyTotal: 0,
          detritusEnergyTotal: 0,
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

  function nutrientTotal(): number {
    let s = 0;
    for (let i = 0; i < N; i++) s += nutrient[i];
    return s;
  }

  function matter() {
    let sum = sedimentTotal() + nutrientTotal() + snow.length;
    for (let i = 0; i < sites.length; i++) sum += sites[i].mass;
    for (let i = 0; i < bodies.length; i++) sum += bodies[i].mass + bodies[i].gut.length;
    return sum;
  }

  function check() {
    for (let i = 0; i < N; i++) {
      if (!Number.isInteger(nutrient[i]) || nutrient[i] < 0) {
        throw Error(`Invalid nutrient cell ${i}=${nutrient[i]} at t=${t}`);
      }
    }
    for (let c = 0; c < bedCols; c++) {
      if (!Number.isInteger(bedSediment[c]) || bedSediment[c] < 0) {
        throw Error(`Invalid sediment col ${c} at t=${t}`);
      }
    }
    if (matter() !== TOTAL_MATTER) {
      throw Error(`Matter imbalance at t=${t}: got ${matter()}, expected ${TOTAL_MATTER}`);
    }
    for (const b of bodies) {
      if (!Number.isInteger(b.mass) || b.mass < MIN_MASS || !validateGenome(b.genome)) {
        throw Error(`Invalid organism ${b.id} at t=${t}`);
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

export type Troph = ReturnType<typeof troph>;
export { DAY, H, L, W };
