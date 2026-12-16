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
  evalPlumePolicy,
  evalShaftMultiplier,
  getLightShafts,
  makeFounderPolicy,
  type SensorReading,
} from "../plume/model.ts";

export type SymbioMode = "evolve" | "partner_shuffle" | "exchange_off" | "solitary_only";
export type MoteSource = "waste" | "carcass" | "feed";
export type FoodOrigin = "photo" | "leaf" | "prey" | "detritus";

export const MIN_MASS = 3;
export const FLOOR_Y = 58;
export const BASAL_REFUGE = 12;
export const TISSUE_BUILD_COST = 14;
export const CATABOLISM_RETURN = 9;
export const CARCASS_ENERGY = 9;
export const DIV_ENERGY_COST = 10;
export const DOCK_COST = 6;
export const HANDLING_COOLDOWN = 6;
export const DIGESTION_PERIOD = 3;
export const Q_LIGHT = 115;

export interface PartnerLink {
  aId: number;
  bId: number;
  since: number;
  stretchTicks: number;
  sentE_AB: number;
  sentE_BA: number;
  sentN_AB: number;
  sentN_BA: number;
  lastFluxTick: number;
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

export interface SymbioGenome extends MorphGenome {
  whiskerLen: number; // 0..5
  eyeSize: number;    // 0..5
  dockAff: number;    // 0..7 anonymous physical docking affinity
  exportE: number;    // 0..4 surplus energy export rate across partner tether
  exportN: number;    // 0..1 direct digested-nutrient transfer to partner
  sanction: number;   // 0..1 release non-reciprocating partner every 48 ticks
  w: number[];        // 14 sensory-motor weights
}

export interface SymbioBody extends Point {
  id: number;
  parentId: number;
  founderId: number;
  generation: number;
  born: number;
  mass: number;
  energy: number;
  gut: GutItem[];
  genome: SymbioGenome;
  geom: BodyGeometry;
  partnerId: number; // -1 if untethered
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
  cooldown: number;
  digestTick: number;
  lastMeal: number;
  lastFood: { id: number; x: number; y: number; z: number; origin: FoodOrigin } | null;
  meals: number;
  tp: number;
  photoAcc: number;
  lastSensor: SensorReading;
}

export interface SymbioOptions {
  mode?: SymbioMode;
  founderGenomes?: SymbioGenome[];
  mutationOff?: boolean;
}

const round = Math.round;
const { cos, sin: msin, hypot, abs, max, min, PI, floor } = Math;
const margin = round(W * 0.065);
const originTick = 174;

type TKey = keyof TissueMix;
const T_PAIRS: ReadonlyArray<readonly [TKey, TKey]> = [
  ["photo", "jaw"], ["photo", "gut"], ["photo", "fin"], ["photo", "vac"],
  ["jaw", "gut"], ["jaw", "fin"], ["jaw", "vac"],
  ["gut", "fin"], ["gut", "vac"], ["fin", "vac"],
];

export function photoTotal(g: MorphGenome): number { return g.ax.photo + g.lat.photo; }

export const FOUNDER_SYMBIO_GENOME: SymbioGenome = {
  budN: 2,
  angle: 4,
  aspect: 4,
  axialBias: 3,
  ax: { photo: 2, jaw: 2, gut: 1, fin: 2, vac: 1 },
  lat: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
  duty: 5,
  divMass: 14,
  whiskerLen: 2,
  eyeSize: 1,
  dockAff: 2,
  exportE: 1,
  exportN: 1,
  sanction: 0,
  w: makeFounderPolicy(),
};

export function cloneSymbioGenome(g: SymbioGenome): SymbioGenome {
  return { ...g, ax: { ...g.ax }, lat: { ...g.lat }, w: [...g.w] };
}

export function validateSymbioGenome(g: SymbioGenome): boolean {
  return (
    Number.isInteger(g.budN) && g.budN >= 0 && g.budN <= 4 &&
    Number.isInteger(g.angle) && g.angle >= 0 && g.angle <= 7 &&
    Number.isInteger(g.aspect) && g.aspect >= 1 && g.aspect <= 8 &&
    Number.isInteger(g.axialBias) && g.axialBias >= 0 && g.axialBias <= 7 &&
    mixSum(g.ax) === 8 && mixSum(g.lat) === 8 &&
    Number.isInteger(g.duty) && g.duty >= 1 && g.duty <= 8 &&
    Number.isInteger(g.divMass) && g.divMass >= 10 && g.divMass <= 20 &&
    Number.isInteger(g.whiskerLen) && g.whiskerLen >= 0 && g.whiskerLen <= 5 &&
    Number.isInteger(g.eyeSize) && g.eyeSize >= 0 && g.eyeSize <= 5 &&
    Number.isInteger(g.dockAff) && g.dockAff >= 0 && g.dockAff <= 7 &&
    Number.isInteger(g.exportE) && g.exportE >= 0 && g.exportE <= 4 &&
    Number.isInteger(g.exportN) && g.exportN >= 0 && g.exportN <= 1 &&
    Number.isInteger(g.sanction) && g.sanction >= 0 && g.sanction <= 1 &&
    Array.isArray(g.w) && g.w.length === POLICY_LEN
  );
}

function mutateMix(m: TissueMix, draw: number): TissueMix {
  const out: TissueMix = { ...m };
  const pair = T_PAIRS[draw % T_PAIRS.length];
  const dir = ((draw >>> 4) & 1) ? 1 : -1;
  const src = dir > 0 ? pair[0] : pair[1];
  const dst = dir > 0 ? pair[1] : pair[0];
  if (out[src] > 0) { out[src]--; out[dst]++; }
  return out;
}

function mutateSymbioGenome(parent: SymbioGenome, seed: number, tick: number, childId: number, mutationOff: boolean): SymbioGenome {
  const g = cloneSymbioGenome(parent);
  if (mutationOff) return g;
  const r1 = key(seed, tick, childId * 131 + 7);
  const r2 = key(seed, tick, childId * 257 + 19);
  const r3 = key(seed, tick, childId * 521 + 43);
  const r4 = key(seed, tick, childId * 1031 + 71);
  if ((r1 & 7) < 3) g.ax = mutateMix(g.ax, r1 >>> 3);
  if ((r2 & 7) < 3) g.lat = mutateMix(g.lat, r2 >>> 3);
  if (((r1 >>> 12) & 7) < 2) g.budN = clip(g.budN + (((r1 >>> 15) & 1) ? 1 : -1), 0, 4);
  if (((r2 >>> 12) & 7) < 2) g.angle = clip(g.angle + (((r2 >>> 15) & 1) ? 1 : -1), 0, 7);
  if (((r1 >>> 18) & 7) < 2) g.aspect = clip(g.aspect + (((r1 >>> 21) & 1) ? 1 : -1), 1, 8);
  if (((r2 >>> 18) & 7) < 2) g.axialBias = clip(g.axialBias + (((r2 >>> 21) & 1) ? 1 : -1), 0, 7);
  if ((r3 & 7) < 2) g.duty = clip(g.duty + (((r3 >>> 3) & 1) ? 1 : -1), 1, 8);
  if (((r3 >>> 6) & 7) < 2) g.divMass = clip(g.divMass + (((r3 >>> 9) & 1) ? 1 : -1), 10, 20);
  if (((r3 >>> 12) & 7) < 2) g.whiskerLen = clip(g.whiskerLen + (((r3 >>> 15) & 1) ? 1 : -1), 0, 5);
  if (((r3 >>> 18) & 7) < 2) g.eyeSize = clip(g.eyeSize + (((r3 >>> 21) & 1) ? 1 : -1), 0, 5);

  if ((r4 & 3) === 0) g.dockAff = clip(g.dockAff + (((r4 >>> 2) & 1) ? 1 : -1), 0, 7);
  if (((r4 >>> 4) & 3) === 0) g.exportE = clip(g.exportE + (((r4 >>> 6) & 1) ? 1 : -1), 0, 4);
  if (((r4 >>> 8) & 3) === 0) g.exportN = g.exportN ^ 1;
  if (((r4 >>> 12) & 3) === 0) g.sanction = g.sanction ^ 1;

  for (let i = 0; i < POLICY_LEN; i++) {
    const rw = key(seed, tick, childId * 719 + i * 37 + 11);
    if ((rw & 7) === 0) {
      const step = (((rw >>> 3) & 255) / 127.5 - 1) * 0.75;
      g.w[i] = clip(g.w[i] + step, -4, 4);
    }
  }
  return g;
}

function wrapAngle(a: number): number {
  let out = a;
  while (out > PI) out -= 2 * PI;
  while (out < -PI) out += 2 * PI;
  return out;
}

function receptorNoise(seed: number, t: number, salt: number, sigma: number): number {
  const u1 = ((key(seed, t, salt) & 1023) + 0.5) / 1024;
  const u2 = ((key(seed, t, salt + 7919) & 1023) + 0.5) / 1024;
  return (u1 + u2 - 1) * sigma * 2.45;
}

export function symbio(seed: number, options: SymbioOptions = {}) {
  const mode: SymbioMode = options.mode ?? "evolve";
  const mutationOff = options.mutationOff ?? false;
  const allowDocking = mode !== "solitary_only";
  const allowExchange = mode === "evolve" || mode === "partner_shuffle";

  let t = 0;
  let nextId = 1;
  const field = water();
  let nutrient = new Int32Array(N);
  let nutrientNext = new Int32Array(N);
  const bedSediment = new Int32Array(X * Z);
  const siteMassGrid = new Int32Array(N);
  const sites: Site[] = [];
  const bodies: SymbioBody[] = [];
  const partners: PartnerLink[] = [];
  const snow: Mote[] = [];

  const cellHead = new Int32Array(N);
  let moteNext = new Int32Array(2048);
  const bodyHead = new Int32Array(N);
  let bodyNext = new Int32Array(1024);

  const emitHead = new Int32Array(N);
  let emitX = new Float32Array(2048);
  let emitY = new Float32Array(2048);
  let emitZ = new Float32Array(2048);
  let emitQ = new Float32Array(2048);
  let emitNext = new Int32Array(2048);
  let emitCount = 0;

  let births = 0;
  let deaths = 0;
  let predationBites = 0;
  let totalMeals = 0;
  let maxGeneration = 0;
  let docksFormed = 0;
  let energyExchanged = 0;
  let nutrientExchanged = 0;
  let sanctionsFired = 0;
  let shufflesPerformed = 0;
  let lateBodyTicks = 0;
  let lateTetheredTicks = 0;
  let recipPairSamples = 0;
  let recipPairTotal = 0;
  let photoToHetFlowOk = 0;
  let photoToHetFlowN = 0;

  function tip(s: Site) { s.height = min(H - 220, round(150 + s.mass * 16)); }

  for (let i = 0; i < 24; i++) {
    const x = round(margin + ((i + 0.5) / 24) * (W - 2 * margin) + ((key(seed, 1, i) & 255) - 128) * 1.1);
    const z = round(260 + (((key(seed, 2, i) & 1023) / 1023) * (L - 520)));
    const sx = clip(x, margin, W - margin);
    const sz = clip(z, 220, L - 220);
    const col = clip(sx >> 9, 0, X - 1) + X * clip(sz >> 9, 0, Z - 1);
    const mass = 36 + (key(seed, 3, i) % 14);
    const s: Site = { id: nextId++, x: sx, y: FLOOR_Y, z: sz, col, mass, capacity: 72, height: 320, energy: 14 };
    tip(s);
    sites.push(s);
  }
  for (let c = 0; c < X * Z; c++) bedSediment[c] = 10;
  for (let i = 0; i < N; i++) nutrient[i] = 3;

  const initN = options.founderGenomes?.length ?? 64;
  for (let i = 0; i < initN; i++) {
    const g = options.founderGenomes ? cloneSymbioGenome(options.founderGenomes[i]) : cloneSymbioGenome(FOUNDER_SYMBIO_GENOME);
    const x = clip(round(margin + ((i + 0.5) / initN) * (W - 2 * margin)), margin, W - margin);
    const y = clip(round(H * 0.42 + ((key(seed, 4, i) & 511) - 256)), FLOOR_Y + 40, H - 180);
    const z = clip(round(320 + ((key(seed, 5, i) & 1023) / 1023) * (L - 640)), 220, L - 220);
    const yaw = (((key(seed, 6, i) & 1023) / 1023) * 2 - 1) * PI;
    const id = nextId++;
    bodies.push({
      id, parentId: 0, founderId: id, generation: 0, born: 0,
      x, y, z, mass: 8, energy: 92, gut: [],
      genome: g, geom: buildBodyGeometry(g, 8), partnerId: -1,
      vx: 0, vy: 0, vz: 0, yaw, pitch: 0, vyaw: 0, vpitch: 0,
      cycleTick: i & 7, stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
      cooldown: 0, digestTick: 0, lastMeal: -1, lastFood: null, meals: 0,
      tp: 1.5, photoAcc: 0,
      lastSensor: { chemoLR: 0, chemoUD: 0, chemoSum: 0, lightLR: 0, lightUD: 0, lightSum: 0 },
    });
  }

  function matter(): number {
    let total = 0;
    for (let i = 0; i < N; i++) total += nutrient[i];
    for (let c = 0; c < X * Z; c++) total += bedSediment[c];
    for (let i = 0; i < sites.length; i++) total += sites[i].mass;
    total += snow.length;
    for (let i = 0; i < bodies.length; i++) total += bodies[i].mass + bodies[i].gut.length;
    return total;
  }
  const TOTAL_MATTER = matter();

  function refreshWater() {
    siteMassGrid.fill(0);
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      const topY = min(Y - 1, s.height >> 9);
      const sx = clip(s.x >> 9, 0, X - 1), sz = clip(s.z >> 9, 0, Z - 1);
      for (let y = 0; y <= topY; y++) siteMassGrid[sx + X * (sz + Z * y)] += round(s.mass / (topY + 1));
    }
    currents(field, t + originTick, "ocean");
  }
  refreshWater();

  function scatter(x: number, y: number, z: number, count: number, source: MoteSource, energy: number, refractory: number, tp: number) {
    for (let i = 0; i < count; i++) {
      const id = nextId++;
      const ox = ((key(seed, t, id * 7 + 1) & 127) - 64);
      const oy = ((key(seed, t, id * 7 + 2) & 63) - 32);
      const oz = ((key(seed, t, id * 7 + 3) & 127) - 64);
      snow.push({
        id, source, born: t, settled: -1,
        x: clip(round(x + ox), margin, W - margin),
        y: clip(round(y + oy), FLOOR_Y, H - 180),
        z: clip(round(z + oz), 140, L - 140),
        energy, refractory, tp,
      });
    }
  }

  function prunePartners(bodyById: Map<number, SymbioBody>) {
    for (const b of bodies) b.partnerId = -1;
    let kept = 0;
    for (let i = 0; i < partners.length; i++) {
      const lk = partners[i];
      const a = bodyById.get(lk.aId);
      const b = bodyById.get(lk.bId);
      if (!a || !b || a.mass < MIN_MASS || b.mass < MIN_MASS || a.partnerId !== -1 || b.partnerId !== -1) continue;
      a.partnerId = b.id;
      b.partnerId = a.id;
      partners[kept++] = lk;
    }
    partners.length = kept;
  }

  function stepPartnersAndExchange(bodyById: Map<number, SymbioBody>) {
    if (!allowDocking) return;

    // 1. Overstretch severing & equal-and-opposite tether springs
    let kept = 0;
    for (let i = 0; i < partners.length; i++) {
      const lk = partners[i];
      const a = bodyById.get(lk.aId), b = bodyById.get(lk.bId);
      if (!a || !b || a.mass < MIN_MASS || b.mass < MIN_MASS) continue;
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      const d = hypot(dx, dy, dz);
      if (d > 260) {
        lk.stretchTicks++;
        if (lk.stretchTicks >= 8) { a.partnerId = -1; b.partnerId = -1; continue; }
      } else {
        lk.stretchTicks = 0;
      }
      if (d > 95) {
        const pull = min(14, (d - 95) * 0.095);
        const ux = dx / d, uy = dy / d, uz = dz / d;
        const ma = max(4, a.mass), mb = max(4, b.mass);
        a.vx += (pull * ux) / ma; a.vy += (pull * uy) / ma; a.vz += (pull * uz) / ma;
        b.vx -= (pull * ux) / mb; b.vy -= (pull * uy) / mb; b.vz -= (pull * uz) / mb;
      }
      partners[kept++] = lk;
    }
    partners.length = kept;
    prunePartners(bodyById);

    // 2. Snapshot-based conserved E export every 4 ticks
    if ((t & 3) === 0) {
      const snapE = new Map<number, number>();
      const snapCap = new Map<number, number>();
      for (const b of bodies) { snapE.set(b.id, b.energy); snapCap.set(b.id, 78 + b.mass * 10); }
      for (const lk of partners) {
        const a = bodyById.get(lk.aId)!, b = bodyById.get(lk.bId)!;
        const eA = snapE.get(a.id)!, eB = snapE.get(b.id)!;
        const capA = snapCap.get(a.id)!, capB = snapCap.get(b.id)!;
        const wantAB = floor((max(0, eA - 45) * a.genome.exportE) / 16);
        const wantBA = floor((max(0, eB - 45) * b.genome.exportE) / 16);
        const actAB = min(wantAB, max(0, floor(capB - eB)), max(0, floor(a.energy - 10)));
        const actBA = min(wantBA, max(0, floor(capA - eA)), max(0, floor(b.energy - 10)));
        if (actAB > 0) {
          a.energy -= actAB;
          if (allowExchange) {
            b.energy = min(capB, b.energy + actAB);
            lk.sentE_AB += actAB;
            lk.lastFluxTick = t;
            energyExchanged += actAB;
          }
        }
        if (actBA > 0) {
          b.energy -= actBA;
          if (allowExchange) {
            a.energy = min(capA, a.energy + actBA);
            lk.sentE_BA += actBA;
            lk.lastFluxTick = t;
            energyExchanged += actBA;
          }
        }
      }

      // 3. Anonymous contact docking across 3x3x3 cell neighborhood (zero founderId/species checks!)
      for (let i = 0; i < bodies.length; i++) {
        const a = bodies[i];
        if (a.partnerId !== -1 || a.genome.dockAff === 0 || a.energy < DOCK_COST + 16 || partners.length >= 160) continue;
        const ax0 = clip(a.x >> 9, 0, X - 1);
        const ay0 = clip(a.y >> 9, 0, Y - 1);
        const az0 = clip(a.z >> 9, 0, Z - 1);
        let docked = false;
        for (let dy = -1; dy <= 1 && !docked; dy++) {
          const cy = ay0 + dy;
          if (cy < 0 || cy >= Y) continue;
          for (let dz = -1; dz <= 1 && !docked; dz++) {
            const cz = az0 + dz;
            if (cz < 0 || cz >= Z) continue;
            for (let dx = -1; dx <= 1 && !docked; dx++) {
              const cx = ax0 + dx;
              if (cx < 0 || cx >= X) continue;
              let bi = bodyHead[cx + X * (cz + Z * cy)];
              while (bi !== -1) {
                const b = bodies[bi];
                if (b.id > a.id && b.partnerId === -1 && b.genome.dockAff > 0 && b.energy >= DOCK_COST + 16 && dist2(a, b) <= 110 * 110) {
                  const prob = a.genome.dockAff * b.genome.dockAff; // 1..49 out of 64
                  if ((key(seed, t, a.id * 83 + b.id * 17) & 63) < prob) {
                    a.energy -= DOCK_COST;
                    b.energy -= DOCK_COST;
                    a.partnerId = b.id;
                    b.partnerId = a.id;
                    partners.push({ aId: a.id, bId: b.id, since: t, stretchTicks: 0, sentE_AB: 0, sentE_BA: 0, sentN_AB: 0, sentN_BA: 0, lastFluxTick: -1 });
                    docksFormed++;
                    docked = true;
                    break;
                  }
                }
                bi = bodyNext[bi];
              }
            }
          }
        }
      }
    }

    // 4. Partner sanctioning & reciprocity census every 48 ticks
    if (t % 48 === 0) {
      let keptS = 0;
      for (let i = 0; i < partners.length; i++) {
        const lk = partners[i];
        const a = bodyById.get(lk.aId), b = bodyById.get(lk.bId);
        if (!a || !b) continue;
        if (t >= 20 * DAY) {
          recipPairTotal++;
          const abRecip = (lk.sentE_AB > 0 && lk.sentN_BA > 0) || (lk.sentE_BA > 0 && lk.sentN_AB > 0);
          if (abRecip) recipPairSamples++;
          const pA = photoTotal(a.genome), pB = photoTotal(b.genome);
          if (pA !== pB && (lk.sentE_AB > 0 || lk.sentE_BA > 0)) {
            photoToHetFlowN++;
            const netE_AB = lk.sentE_AB - lk.sentE_BA;
            if ((pA > pB && netE_AB > 0) || (pB > pA && netE_AB < 0)) photoToHetFlowOk++;
          }
        }
        const aSent = lk.sentE_AB + 14 * lk.sentN_AB;
        const bSent = lk.sentE_BA + 14 * lk.sentN_BA;
        const severA = a.genome.sanction === 1 && aSent > 0 && bSent === 0;
        const severB = b.genome.sanction === 1 && bSent > 0 && aSent === 0;
        if (severA || severB) {
          a.partnerId = -1; b.partnerId = -1;
          sanctionsFired++;
          continue;
        }
        lk.sentE_AB = 0; lk.sentE_BA = 0; lk.sentN_AB = 0; lk.sentN_BA = 0;
        partners[keptS++] = lk;
      }
      partners.length = keptS;
    }

    // 5. partner_shuffle control: swap nearby tethered pairs (<= 260u, within overstretch limit) every 32 ticks and reset pair histories
    if (mode === "partner_shuffle" && t % 32 === 0 && partners.length >= 2) {
      const used = new Uint8Array(partners.length);
      for (let i = 0; i < partners.length; i++) {
        if (used[i]) continue;
        const p1 = partners[i];
        const a1 = bodyById.get(p1.aId), b1 = bodyById.get(p1.bId);
        if (!a1 || !b1) continue;
        for (let j = i + 1; j < partners.length; j++) {
          if (used[j]) continue;
          const p2 = partners[j];
          const a2 = bodyById.get(p2.aId), b2 = bodyById.get(p2.bId);
          if (!a2 || !b2) continue;
          if (dist2(a1, b2) <= 260 * 260 && dist2(a2, b1) <= 260 * 260) {
            const oldB1 = p1.bId;
            p1.bId = p2.bId;
            p2.bId = oldB1;
            p1.since = t; p2.since = t;
            p1.stretchTicks = 0; p2.stretchTicks = 0;
            p1.sentE_AB = 0; p1.sentE_BA = 0; p1.sentN_AB = 0; p1.sentN_BA = 0;
            p2.sentE_AB = 0; p2.sentE_BA = 0; p2.sentN_AB = 0; p2.sentN_BA = 0;
            a1.partnerId = p1.bId; b2.partnerId = p1.aId;
            a2.partnerId = p2.bId; b1.partnerId = p2.aId;
            used[i] = 1; used[j] = 1;
            shufflesPerformed++;
            break;
          }
        }
      }
    }
  }

  function stepNutrients() {
    for (let c = 0; c < X * Z; c++) {
      const sed = bedSediment[c];
      if (sed > 0 && ((key(seed, t, 7001 + c) & 63) < min(16, sed))) {
        bedSediment[c]--;
        nutrient[c]++;
      }
    }
    nutrientNext.fill(0);
    for (let y = 0; y < Y; y++) {
      for (let z = 0; z < Z; z++) {
        for (let x = 0; x < X; x++) {
          const i = x + X * (z + Z * y);
          const n = nutrient[i];
          if (n <= 0) continue;
          const u = field.u[i], v = field.v[i], w = field.w[i];
          const wXp = x + 1 < X ? 6 + max(0, round(u * 0.45)) : 0;
          const wXm = x > 0 ? 6 + max(0, round(-u * 0.45)) : 0;
          const wYp = y + 1 < Y ? 5 + max(0, round(v * 0.45)) : 0;
          const wYm = y > 0 ? 5 + max(0, round(-v * 0.45)) : 0;
          const wZp = z + 1 < Z ? 6 + max(0, round(w * 0.45)) : 0;
          const wZm = z > 0 ? 6 + max(0, round(-w * 0.45)) : 0;
          const outSum = wXp + wXm + wYp + wYm + wZp + wZm;
          const Q = 128;
          const stay = max(16, Q - outSum);
          const tot = stay + outSum;
          const idxs = [i, i + 1, i - 1, i + X * Z, i - X * Z, i + X, i - X];
          const wts = [stay, wXp, wXm, wYp, wYm, wZp, wZm];
          let assigned = 0, remNum = 0;
          const rems = [0, 0, 0, 0, 0, 0, 0];
          for (let k = 0; k < 7; k++) {
            const num = n * wts[k];
            const q = floor(num / tot);
            nutrientNext[idxs[k]] += q;
            assigned += q;
            rems[k] = num - q * tot;
            remNum += rems[k];
          }
          let left = n - assigned;
          for (let m = 0; m < left && remNum > 0; m++) {
            let pick = key(seed, t, i * 19 + m * 7 + 3) % remNum;
            for (let k = 0; k < 7; k++) {
              if (rems[k] <= 0) continue;
              if (pick < rems[k]) { nutrientNext[idxs[k]]++; break; }
              pick -= rems[k];
            }
          }
        }
      }
    }
    const tmp = nutrient; nutrient = nutrientNext; nutrientNext = tmp;
  }

  function stepPhotonsAndAutotrophy(sunBase: number, shafts: ReturnType<typeof getLightShafts>, meanRaw: number) {
    const cellSites: Site[][] = Array.from({ length: N }, () => []);
    const cellBodies: SymbioBody[][] = Array.from({ length: N }, () => []);
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      const topY = min(Y - 1, s.height >> 9);
      const sx = clip(s.x >> 9, 0, X - 1), sz = clip(s.z >> 9, 0, Z - 1);
      for (let y = 0; y <= topY; y++) cellSites[sx + X * (sz + Z * y)].push(s);
    }
    for (let i = 0; i < bodies.length; i++) cellBodies[cell(bodies[i])].push(bodies[i]);

    for (let z = 0; z < Z; z++) {
      for (let x = 0; x < X; x++) {
        const mult = evalShaftMultiplier(x * 512 + 256, z * 512 + 256, shafts, meanRaw);
        let I = max(0, round(sunBase * mult));
        for (let y = Y - 1; y >= 0; y--) {
          const ci = x + X * (z + Z * y);
          field.light[ci] = clip(I, 0, 255);
          if (I <= 0) continue;
          const sList = cellSites[ci], bList = cellBodies[ci];
          let areaPhoto = 0, areaArmor = 0;
          for (let k = 0; k < sList.length; k++) areaPhoto += max(1, round(sList[k].mass * 0.45));
          for (let k = 0; k < bList.length; k++) {
            areaPhoto += round(bList[k].geom.photoAreaTop * 1.15);
            areaArmor += round(bList[k].geom.frontalDrag * 0.45);
          }
          const areaTotal = areaPhoto + areaArmor;
          if (areaTotal <= 0) continue;
          const num = I * areaTotal;
          const den = areaTotal + Q_LIGHT;
          let absorbed = floor(num / den);
          if ((key(seed, t, ci * 31 + 11) % den) < (num % den)) absorbed++;
          I -= absorbed;
          if (absorbed <= 0 || areaPhoto <= 0) continue;
          const prodAbs = floor((absorbed * areaPhoto) / areaTotal);
          if (prodAbs <= 0) continue;
          for (let k = 0; k < sList.length; k++) {
            const s = sList[k];
            s.energy = min(40, s.energy + ((prodAbs * max(1, round(s.mass * 0.45))) / areaPhoto) * 0.50);
          }
          for (let k = 0; k < bList.length; k++) {
            const b = bList[k];
            const a = round(b.geom.photoAreaTop * 1.15);
            if (a <= 0) continue;
            const gain = ((prodAbs * a) / areaPhoto) * 0.96;
            b.energy = min(78 + b.mass * 10, b.energy + gain);
            b.photoAcc += gain;
            if (b.photoAcc >= 14) {
              b.photoAcc -= 14;
              b.tp = b.tp * 0.92 + 0.08;
              if (b.mass < 24 && nutrient[ci] > 0 && b.energy >= TISSUE_BUILD_COST + 10) {
                nutrient[ci]--; b.mass++; b.energy -= TISSUE_BUILD_COST;
                b.geom = buildBodyGeometry(b.genome, b.mass);
              }
            }
          }
        }
      }
    }

    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      if (s.mass < s.capacity && s.energy >= 11) {
        const ci = cell(s);
        if (nutrient[ci] > 0) { nutrient[ci]--; s.mass++; s.energy -= 11; tip(s); }
        else if (bedSediment[s.col] > 0) { bedSediment[s.col]--; s.mass++; s.energy -= 11; tip(s); }
      }
    }
  }

  function stepSnow() {
    let kept = 0;
    for (let i = 0; i < snow.length; i++) {
      const p = snow[i];
      const ci = cell(p);
      const sink = p.source === "carcass" ? 8 : 5;
      p.x = clip(round(p.x + field.u[ci] * 0.25), margin, W - margin);
      p.y = clip(round(p.y + field.v[ci] * 0.20 - sink), FLOOR_Y, H - 180);
      p.z = clip(round(p.z + field.w[ci] * 0.25), 140, L - 140);
      if (p.y <= FLOOR_Y) {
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

  function rebuildEmitterField() {
    emitHead.fill(-1);
    emitCount = 0;
    const needed = snow.length + sites.length + bodies.length + 16;
    if (needed > emitX.length) {
      const cap = needed * 2;
      emitX = new Float32Array(cap); emitY = new Float32Array(cap); emitZ = new Float32Array(cap);
      emitQ = new Float32Array(cap); emitNext = new Int32Array(cap);
    }
    const push = (x: number, y: number, z: number, q: number) => {
      const idx = emitCount++;
      emitX[idx] = x; emitY[idx] = y; emitZ[idx] = z; emitQ[idx] = q;
      const ci = clip(x >> 9, 0, X - 1) + X * (clip(z >> 9, 0, Z - 1) + Z * clip(y >> 9, 0, Y - 1));
      emitNext[idx] = emitHead[ci];
      emitHead[ci] = idx;
    };
    for (let i = 0; i < snow.length; i++) { const m = snow[i]; push(m.x, m.y, m.z, m.source === "carcass" ? 1.0 : 0.35); }
    for (let i = 0; i < sites.length; i++) { const s = sites[i]; if (s.mass > BASAL_REFUGE) push(s.x, s.y + s.height * 0.5, s.z, 0.55); }
    for (let i = 0; i < bodies.length; i++) { const b = bodies[i]; push(b.x, b.y, b.z, 0.45); }
  }

  function sampleChem(px: number, py: number, pz: number): number {
    const cx = clip(px >> 9, 0, X - 1), cy = clip(py >> 9, 0, Y - 1), cz = clip(pz >> 9, 0, Z - 1);
    const x0 = max(0, cx - 1), x1 = min(X - 1, cx + 1);
    const y0 = max(0, cy - 1), y1 = min(Y - 1, cy + 1);
    const z0 = max(0, cz - 1), z1 = min(Z - 1, cz + 1);
    let sum = 0;
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        const base = X * (z + Z * y);
        for (let x = x0; x <= x1; x++) {
          let ei = emitHead[x + base];
          while (ei !== -1) {
            const dx = px - emitX[ei], dy = py - emitY[ei], dz = pz - emitZ[ei];
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 < R_CHEM_SQ) { const u = 1 - d2 / R_CHEM_SQ; sum += emitQ[ei] * u * u; }
            ei = emitNext[ei];
          }
        }
      }
    }
    return sum;
  }

  function sampleIrradiance(px: number, py: number, pz: number, sunBase: number, shafts: ReturnType<typeof getLightShafts>, meanRaw: number): number {
    const mult = evalShaftMultiplier(px, pz, shafts, meanRaw);
    const depthAtten = 0.25 + 0.75 * clip(py / H, 0, 1);
    return sunBase * mult * depthAtten;
  }

  function gutTotal(g: SymbioGenome): number { return g.ax.gut + g.lat.gut; }
  function jawTotal(g: SymbioGenome): number { return g.ax.jaw + g.lat.jaw; }
  function gutCapOf(mass: number, g: SymbioGenome): number { return 2 + floor((mass * gutTotal(g)) / 24); }

  function tryMouthContactFeed(b: SymbioBody, mx: number, my: number, mz: number): boolean {
    if (b.cooldown > 0 || b.gut.length >= gutCapOf(b.mass, b.genome)) return false;
    const reach = 74 + b.geom.reach * 1.15;
    const reach2 = reach * reach;
    const jTot = jawTotal(b.genome);
    const jawForce = jTot * jTot * b.geom.jawCrushFactor;
    const mouthCell = clip(mx >> 9, 0, X - 1) + X * (clip(mz >> 9, 0, Z - 1) + Z * clip(my >> 9, 0, Y - 1));

    if (jawForce >= 12) {
      let bi = bodyHead[mouthCell];
      while (bi !== -1) {
        const prey = bodies[bi];
        // Never eat your own physically tethered partner!
        if (prey.id !== b.id && prey.id !== b.partnerId && prey.mass >= MIN_MASS + 1 && dist2({ x: mx, y: my, z: mz }, prey) <= reach2) {
          const pTough = prey.geom.toughness * (1 + prey.mass * 0.08);
          const pBite = clip((jawForce - pTough * 0.48) / (jawForce + pTough * 0.72), 0.06, 0.88);
          b.cooldown = HANDLING_COOLDOWN + 2;
          if ((key(seed, t, b.id * 97 + prey.id) & 1023) < pBite * 1024) {
            prey.mass--;
            prey.geom = buildBodyGeometry(prey.genome, prey.mass);
            while (prey.gut.length > gutCapOf(prey.mass, prey.genome)) {
              const drop = prey.gut.pop()!;
              scatter(prey.x, prey.y, prey.z, 1, "waste", max(1, round(drop.energy * 0.5)), drop.refractory, drop.tp);
            }
            b.gut.push({ energy: 15, refractory: 3, origin: "prey", tp: prey.tp });
            b.lastMeal = t; b.lastFood = { id: prey.id, x: prey.x, y: prey.y, z: prey.z, origin: "prey" };
            b.meals++; totalMeals++; predationBites++;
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

  function digest(b: SymbioBody, bodyById: Map<number, SymbioBody>, linkByBody: Map<number, PartnerLink>) {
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
      b.mass++; b.energy -= TISSUE_BUILD_COST; b.geom = buildBodyGeometry(b.genome, b.mass);
    } else if (allowExchange && b.genome.exportN === 1 && b.partnerId !== -1) {
      // Direct sequestered 1-unit conserved matter transfer to tethered partner!
      const p = bodyById.get(b.partnerId);
      if (p && p.mass >= MIN_MASS && p.mass < 24 && p.energy >= TISSUE_BUILD_COST + 10) {
        p.mass++;
        p.energy -= TISSUE_BUILD_COST;
        p.geom = buildBodyGeometry(p.genome, p.mass);
        nutrientExchanged++;
        const lk = linkByBody.get(b.id);
        if (lk) {
          if (lk.aId === b.id) lk.sentN_AB++;
          else lk.sentN_BA++;
          lk.lastFluxTick = t;
        }
      } else {
        nutrient[cell(b)]++;
      }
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

    const bodyById = new Map<number, SymbioBody>();
    for (const b of bodies) bodyById.set(b.id, b);
    stepPartnersAndExchange(bodyById);

    const linkByBody = new Map<number, PartnerLink>();
    for (const lk of partners) { linkByBody.set(lk.aId, lk); linkByBody.set(lk.bId, lk); }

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
      if (t >= 20 * DAY) {
        lateBodyTicks++;
        if (b.partnerId !== -1) lateTetheredTicks++;
      }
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
      const satL = (v: number) => v / (v + K_LIGHT);

      const cN = satC(sampleChem(b.x + fx * wl, b.y + fy * wl, b.z + fz * wl)) + receptorNoise(seed, t, b.id * 11 + 1, cSigma);
      const cL = satC(sampleChem(b.x + fx * (wl * 0.5) + lx * wl, b.y + fy * (wl * 0.5), b.z + fz * (wl * 0.5) + lz * wl)) + receptorNoise(seed, t, b.id * 11 + 2, cSigma);
      const cR = satC(sampleChem(b.x + fx * (wl * 0.5) - lx * wl, b.y + fy * (wl * 0.5), b.z + fz * (wl * 0.5) - lz * wl)) + receptorNoise(seed, t, b.id * 11 + 3, cSigma);
      const cU = satC(sampleChem(b.x + fx * (wl * 0.5), clip(b.y + wl, 0, H - 1), b.z + fz * (wl * 0.5))) + receptorNoise(seed, t, b.id * 11 + 4, cSigma);
      const cD = satC(sampleChem(b.x + fx * (wl * 0.5), clip(b.y - wl, 0, H - 1), b.z + fz * (wl * 0.5))) + receptorNoise(seed, t, b.id * 11 + 5, cSigma);

      const lN = satL(sampleIrradiance(b.x + fx * es, b.y + fy * es, b.z + fz * es, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 11 + 6, lSigma);
      const lL = satL(sampleIrradiance(b.x + lx * es, b.y, b.z + lz * es, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 11 + 7, lSigma);
      const lR = satL(sampleIrradiance(b.x - lx * es, b.y, b.z - lz * es, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 11 + 8, lSigma);
      const lU = satL(sampleIrradiance(b.x, clip(b.y + es, 0, H - 1), b.z, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 11 + 9, lSigma);
      const lD = satL(sampleIrradiance(b.x, clip(b.y - es, 0, H - 1), b.z, sunBase, shafts, meanRaw)) + receptorNoise(seed, t, b.id * 11 + 10, lSigma);

      const sens: SensorReading = { chemoLR: cL - cR, chemoUD: cU - cD, chemoSum: clip(cN, 0, 1), lightLR: lL - lR, lightUD: lU - lD, lightSum: clip(lN, 0, 1) };
      b.lastSensor = sens;
      const eNorm = clip(b.energy / (78 + b.mass * 10), 0, 1);
      const gNorm = clip(b.gut.length / max(1, gutCapOf(b.mass, b.genome)), 0, 1);
      const { yawCmd, pitchCmd, throttle } = evalPlumePolicy(b.genome.w, sens, eNorm, gNorm);

      const organDrag = 1 + b.genome.whiskerLen * 0.025 + b.genome.eyeSize * 0.015 + (b.partnerId !== -1 ? 0.06 : 0);
      const organMaint = b.genome.whiskerLen * 0.004 + b.genome.eyeSize * 0.004;

      const torqueMax = 0.14 + geom.turnLever * 0.03;
      const yawTorque = yawCmd * torqueMax, pitchTorque = pitchCmd * torqueMax * 0.85;
      const Irot = max(0.8, (geom.rotInertia / 12) * organDrag);
      const newVyaw = (b.vyaw + yawTorque / Irot) * 0.65;
      const newVpitch = (b.vpitch + pitchTorque / Irot) * 0.65;
      const newYaw = wrapAngle(b.yaw + newVyaw);
      const newPitch = clip(b.pitch + newVpitch, -1.0, 1.0);

      const ax = cos(newPitch) * cos(newYaw), ay = msin(newPitch), az = cos(newPitch) * msin(newYaw);
      if (b.mass >= MIN_MASS) {
        const mx = clip(round(b.x + ax * (34 + geom.reach * 0.55)), 0, W - 1);
        const my = clip(round(b.y + ay * (34 + geom.reach * 0.55)), 0, H - 1);
        const mz = clip(round(b.z + az * (34 + geom.reach * 0.55)), 0, L - 1);
        tryMouthContactFeed(b, mx, my, mz);
      }

      const ci = cell(b);
      const uCell = field.u[ci] / 5, vCell = field.v[ci] / 5, wCell = field.w[ci] / 5;
      const mEff = max(4, b.mass + b.gut.length * 0.5);
      const stroking = b.cycleTick < b.genome.duty;
      const Tcycle = (38 + geom.thrustLever * 26) * throttle;
      const rawT = stroking ? Tcycle / b.genome.duty : 0;

      const waterDensity = 222 - round((b.y / H) * 78) - round((field.heat[ci] - 180) * 0.14);
      const fBuoy = clip((waterDensity - (geom.netDensity + 3 * b.gut.length)) * 0.78, -58, 58);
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

    const alive: SymbioBody[] = [];
    const newborns: SymbioBody[] = [];
    for (let i = 0; i < nBodies; i++) {
      const b = bodies[i], st = nextState[i];
      b.x = st.x; b.y = st.y; b.z = st.z;
      b.vx = st.vx; b.vy = st.vy; b.vz = st.vz;
      b.yaw = st.yaw; b.pitch = st.pitch; b.vyaw = st.vyaw; b.vpitch = st.vpitch;
      b.cycleTick = (b.cycleTick + 1) & 7;
      b.stroking = st.stroking; b.strokeForce = st.strokeForce;
      b.normalLoad = st.normalLoad; b.tractionForce = st.tractionForce;

      if (b.mass >= MIN_MASS) digest(b, bodyById, linkByBody);

      const ci = cell(b);
      const age = t - b.born;
      const wear = age > 2000 ? (age - 2000) / 2600 : 0;
      const baseMaint = (b.mass * (6.0 + field.heat[ci] / 95)) / 720;
      const segMaint = b.geom.segCount * 0.015;
      const burn = max(0.085, baseMaint + segMaint + st.locoBurn + wear);
      b.energy -= burn;

      let massChanged = false;
      while (b.energy <= 0 && b.mass >= MIN_MASS) {
        b.mass--; b.energy += CATABOLISM_RETURN; nutrient[ci]++; massChanged = true;
      }

      if (b.mass < MIN_MASS) {
        deaths++;
        if (b.mass > 0) scatter(b.x, b.y, b.z, b.mass, "carcass", CARCASS_ENERGY, 2, b.tp);
        for (const item of b.gut) scatter(b.x, b.y, b.z, 1, "waste", item.energy, item.refractory, item.tp);
        continue;
      }
      if (massChanged) {
        b.geom = buildBodyGeometry(b.genome, b.mass);
        while (b.gut.length > gutCapOf(b.mass, b.genome)) {
          const drop = b.gut.pop()!;
          scatter(b.x, b.y, b.z, 1, "waste", max(1, round(drop.energy * 0.5)), drop.refractory, drop.tp);
        }
      }

      if (b.mass >= b.genome.divMass && b.energy >= 24 + b.genome.divMass * 1.8) {
        const childMass = floor(b.mass / 2);
        const parentRem = b.mass - childMass;
        if (childMass >= MIN_MASS && parentRem >= MIN_MASS) {
          const eAvail = b.energy - DIV_ENERGY_COST;
          if (eAvail >= 20) {
            const childEnergy = min(78 + childMass * 10, floor((eAvail * childMass) / b.mass));
            const parentEnergy = eAvail - childEnergy;
            b.mass = parentRem; b.energy = parentEnergy;
            const childId = nextId++;
            const childGenome = mutateSymbioGenome(b.genome, seed, t, childId, mutationOff);
            const childGut: GutItem[] = [];
            while (b.gut.length > gutCapOf(b.mass, b.genome)) {
              const gItem = b.gut.pop()!;
              if (childGut.length < gutCapOf(childMass, childGenome)) childGut.push(gItem);
              else scatter(b.x, b.y, b.z, 1, "waste", max(1, round(gItem.energy * 0.5)), gItem.refractory, gItem.tp);
            }
            b.geom = buildBodyGeometry(b.genome, b.mass);
            const launchYaw = wrapAngle(b.yaw + (((key(seed, t, childId * 29) & 1023) / 1023) * 2 - 1) * PI);
            newborns.push({
              id: childId, parentId: b.id, founderId: b.founderId, generation: b.generation + 1, born: t,
              x: clip(round(b.x + cos(launchYaw) * 52), margin, W - margin),
              y: clip(round(b.y + 18), FLOOR_Y, H - 180),
              z: clip(round(b.z + msin(launchYaw) * 52), 140, L - 140),
              mass: childMass, energy: childEnergy, gut: childGut,
              genome: childGenome, geom: buildBodyGeometry(childGenome, childMass), partnerId: -1,
              vx: b.vx * 0.5, vy: b.vy * 0.5, vz: b.vz * 0.5,
              yaw: launchYaw, pitch: 0, vyaw: 0, vpitch: 0,
              cycleTick: childId & 7, stroking: false, strokeForce: 0, normalLoad: 0, tractionForce: 0,
              cooldown: 0, digestTick: 0, lastMeal: -1, lastFood: null, meals: 0,
              tp: b.tp, photoAcc: 0,
              lastSensor: { chemoLR: 0, chemoUD: 0, chemoSum: 0, lightLR: 0, lightUD: 0, lightSum: 0 },
            });
            births++;
            if (b.generation + 1 > maxGeneration) maxGeneration = b.generation + 1;
          }
        }
      }
      alive.push(b);
    }
    bodies.length = 0;
    for (let i = 0; i < alive.length; i++) bodies.push(alive[i]);
    for (let i = 0; i < newborns.length; i++) bodies.push(newborns[i]);

    // Atomic partner pruning before step() returns!
    const endMap = new Map<number, SymbioBody>();
    for (const b of bodies) endMap.set(b.id, b);
    prunePartners(endMap);
  }

  function check() {
    const m = matter();
    if (m !== TOTAL_MATTER) throw Error(`Matter conservation violated at t=${t}: ${m} !== ${TOTAL_MATTER}`);
    for (let i = 0; i < N; i++) if (nutrient[i] < 0) throw Error(`Negative nutrient at cell ${i}`);
    for (let c = 0; c < X * Z; c++) if (bedSediment[c] < 0) throw Error(`Negative sediment at col ${c}`);
    const byId = new Map<number, SymbioBody>();
    for (const b of bodies) {
      if (!Number.isInteger(b.mass) || b.mass < MIN_MASS || !validateSymbioGenome(b.genome) || b.energy < -1e-6) {
        throw Error(`Invalid SymbioBody ${b.id} at t=${t}`);
      }
      if (b.gut.length > gutCapOf(b.mass, b.genome)) {
        throw Error(`Gut overflow on body ${b.id} at t=${t}`);
      }
      byId.set(b.id, b);
    }
    const seen = new Set<number>();
    for (const lk of partners) {
      const a = byId.get(lk.aId), b = byId.get(lk.bId);
      if (!a || !b || a.id === b.id) throw Error(`Dangling/invalid partner link (${lk.aId},${lk.bId}) at t=${t}`);
      if (seen.has(a.id) || seen.has(b.id)) throw Error(`Degree > 1 partner link at t=${t}`);
      seen.add(a.id); seen.add(b.id);
      if (a.partnerId !== b.id || b.partnerId !== a.id) throw Error(`Asymmetric partnerId at t=${t}`);
    }
    for (const b of bodies) {
      if (b.partnerId !== -1 && !seen.has(b.id)) throw Error(`Orphan partnerId ${b.partnerId} on body ${b.id} at t=${t}`);
    }
  }

  return {
    step, scatter, check, matter,
    getShafts: () => getLightShafts(t),
    field, get nutrient() { return nutrient; },
    sites, bodies, partners, snow, mode,
    sky: () => sky(t + originTick, "ocean"),
    get t() { return t; },
    get births() { return births; },
    get deaths() { return deaths; },
    get predationBites() { return predationBites; },
    get totalMeals() { return totalMeals; },
    get maxGeneration() { return maxGeneration; },
    get docksFormed() { return docksFormed; },
    get energyExchanged() { return energyExchanged; },
    get nutrientExchanged() { return nutrientExchanged; },
    get sanctionsFired() { return sanctionsFired; },
    get shufflesPerformed() { return shufflesPerformed; },
    get tetheredFracLate() { return lateBodyTicks > 0 ? lateTetheredTicks / lateBodyTicks : 0; },
    get recipFracLate() { return recipPairTotal > 0 ? recipPairSamples / recipPairTotal : 0; },
    get photoToHetFlowSign() { return photoToHetFlowN > 0 ? photoToHetFlowOk / photoToHetFlowN : 0.5; },
    get totalMatter() { return TOTAL_MATTER; },
  };
}

export type Symbio = ReturnType<typeof symbio>;
export { DAY, H, L, W };
