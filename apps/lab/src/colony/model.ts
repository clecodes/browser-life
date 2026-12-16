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
  divLabourL1,
  mixSum,
  type BodyGeometry,
  type MorphGenome,
  type TissueMix,
} from "../morph/geometry.ts";
import { evalWebPolicy, POLICY_LEN, type WebGenome } from "../web/model.ts";

export type ColonyMode = "evolve" | "adhesion_off" | "sharing_off" | "diff_off";
export type ZooidContext = "solo" | "tip" | "interior";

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

export interface ColonyLink {
  aId: number;
  bId: number;
  stretchTicks: number;
  lastFlux: number; // positive = a -> b, negative = b -> a, 0 = no transfer
}

export interface ColonyGenome extends WebGenome {
  stickProb: number; // 0..15 (probability stickProb/16 to stay linked at division; founder 0!)
  maxChain: number; // 2..10 max component size for sticking
  germMask: number; // 1..7 (bit0=solo, bit1=tip, bit2=interior division permission; founder 7)
  iax: TissueMix; // interior-zooid axial tissue mix (sum === 8; founder copies ax)
  ilat: TissueMix; // interior-zooid lateral tissue mix (sum === 8; founder copies lat)
}

export interface Zooid extends Point {
  id: number;
  parentId: number;
  founderId: number;
  generation: number;
  born: number;
  mass: number;
  energy: number;
  gut: GutItem[];
  genome: ColonyGenome;
  context: ZooidContext;
  expr: MorphGenome;
  isSoma: boolean;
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
  meals: number;
  offspring: number;
}

export interface ColonyOptions {
  mode?: ColonyMode;
  noMutation?: boolean;
}

export const MIN_MASS = 3;
export const FLOOR_Y = 58;
export const ROOT_REFUGE = 28;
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

// Founders start STRICTLY SOLITARY (stickProb=0), undifferentiated (iax=ax, ilat=lat), universal germ (germMask=7)!
export const FOUNDER_GENOME: ColonyGenome = {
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
  stickProb: 0,
  maxChain: 4,
  germMask: 7,
  iax: { photo: 2, jaw: 2, gut: 1, fin: 2, vac: 1 },
  ilat: { photo: 2, jaw: 1, gut: 1, fin: 2, vac: 2 },
};

const round = Math.round;
const { cos, sin: msin, sqrt, hypot, abs, max, min, PI, floor } = Math;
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

export function cloneColonyGenome(g: ColonyGenome): ColonyGenome {
  return {
    ...g,
    ax: { ...g.ax },
    lat: { ...g.lat },
    iax: { ...g.iax },
    ilat: { ...g.ilat },
    w: [...g.w],
  };
}

export function interiorDiffL1(g: ColonyGenome): number {
  return divLabourL1(g.ax, g.iax) + divLabourL1(g.lat, g.ilat);
}

export function expressedColonyMorph(
  g: ColonyGenome,
  ctx: ZooidContext,
  mode: ColonyMode,
): MorphGenome {
  const useInt = mode !== "diff_off" && ctx === "interior";
  return {
    budN: g.budN,
    angle: g.angle,
    aspect: g.aspect,
    axialBias: g.axialBias,
    ax: useInt ? g.iax : g.ax,
    lat: useInt ? g.ilat : g.lat,
    duty: g.duty,
    divMass: g.divMass,
  };
}

export function canZooidDivide(g: ColonyGenome, ctx: ZooidContext, mode: ColonyMode): boolean {
  if (mode === "diff_off") return true;
  const bit = ctx === "solo" ? 1 : ctx === "tip" ? 2 : 4;
  return (g.germMask & bit) !== 0;
}

export function validateColonyGenome(g: ColonyGenome): boolean {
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
  if (!okMix(g.ax) || !okMix(g.lat) || !okMix(g.iax) || !okMix(g.ilat) || g.w.length !== POLICY_LEN) {
    return false;
  }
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
    Number.isInteger(g.stickProb) &&
    g.stickProb >= 0 &&
    g.stickProb <= 15 &&
    Number.isInteger(g.maxChain) &&
    g.maxChain >= 2 &&
    g.maxChain <= 10 &&
    Number.isInteger(g.germMask) &&
    g.germMask >= 1 &&
    g.germMask <= 7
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

export function colony(seed: number, options: ColonyOptions = {}) {
  const mode: ColonyMode = options.mode ?? "evolve";
  const noMutation = options.noMutation ?? false;

  const field = water();
  const sites: Site[] = [];
  const bodies: Zooid[] = [];
  const links: ColonyLink[] = [];
  const snow: Mote[] = [];

  let nutrient = new Int32Array(N);
  let nutrientNext = new Int32Array(N);
  let plume = new Float32Array(N);
  let plumeNext = new Float32Array(N);
  const bedCols = X * Z;
  const bedSediment = new Int32Array(bedCols);

  let t = 0;
  let serial = 0;
  let growth = 0;
  let births = 0;
  let deaths = 0;
  let predationBites = 0;
  let energySharedTotal = 0;
  let matterSharedTotal = 0;
  let colonialPropagules = 0;
  let solitaryPropagules = 0;
  let colonialMatterTicks = 0;
  let solitaryMatterTicks = 0;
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

  function rebuildZooidGeom(b: Zooid) {
    b.expr = expressedColonyMorph(b.genome, b.context, mode);
    b.isSoma = !canZooidDivide(b.genome, b.context, mode);
    b.geom = buildBodyGeometry(b.expr, b.mass);
  }

  function spawnBody(
    genome: ColonyGenome,
    mass: number,
    energy: number,
    x: number,
    y: number,
    z: number,
    parentId: number,
    founderId: number,
    generation: number,
    tp = 1.5,
  ): Zooid {
    const id = ++serial;
    const fId = founderId || id;
    const r = key(seed, t, id * 97);
    const gCopy = cloneColonyGenome(genome);
    const expr = expressedColonyMorph(gCopy, "solo", mode);
    const zBody: Zooid = {
      id,
      x: clip(round(x), margin, W - margin),
      y: clip(round(y), FLOOR_Y, H - 160),
      z: clip(round(z), 140, L - 140),
      parentId,
      founderId: fId,
      generation,
      born: t,
      mass,
      energy,
      gut: [],
      genome: gCopy,
      context: "solo",
      expr,
      isSoma: !canZooidDivide(gCopy, "solo", mode),
      geom: buildBodyGeometry(expr, mass),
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
      meals: 0,
      offspring: 0,
    };
    bodies.push(zBody);
    return zBody;
  }

  for (let k = 0; k < 56; k++) {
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
    g: ColonyGenome,
    r1: number,
    r2: number,
    r3: number,
    r4: number,
    r5: number,
  ): ColonyGenome {
    const out = cloneColonyGenome(g);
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

    // Colonial genes (symmetric random walk!)
    if ((r4 & 1) === 0) {
      const c = out.stickProb + (((r4 >>> 1) & 1) === 0 ? 1 : -1);
      if (c >= 0 && c <= 15) out.stickProb = c;
    }
    if (((r4 >>> 3) & 3) === 0) {
      const c = out.maxChain + (((r4 >>> 5) & 1) === 0 ? 1 : -1);
      if (c >= 2 && c <= 10) out.maxChain = c;
    }
    if (((r4 >>> 6) & 7) === 0) {
      const bit = 1 << ((r4 >>> 9) % 3);
      const nextMask = out.germMask ^ bit;
      if (nextMask >= 1 && nextMask <= 7) out.germMask = nextMask;
    }
    if (((r4 >>> 12) & 1) === 0) mutateMix(out.iax, r4 >>> 13);
    if (((r5 & 1) === 0)) mutateMix(out.ilat, r5 >>> 1);

    const i1 = (r5 >>> 10) % POLICY_LEN;
    const d1 = ((r5 >>> 16) & 1) === 0 ? 1 : -1;
    out.w[i1] = clip(out.w[i1] + d1, -15, 15);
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

  /** Build live adjacency & connected components strictly from live links. */
  function buildColonyGraph() {
    const byId = new Map<number, Zooid>();
    const adj = new Map<number, number[]>();
    for (const b of bodies) {
      byId.set(b.id, b);
      adj.set(b.id, []);
    }
    // Prune any dangling links atomically
    let kept = 0;
    for (let i = 0; i < links.length; i++) {
      const lk = links[i];
      if (byId.has(lk.aId) && byId.has(lk.bId)) {
        links[kept++] = lk;
        adj.get(lk.aId)!.push(lk.bId);
        adj.get(lk.bId)!.push(lk.aId);
      }
    }
    links.length = kept;

    // Connected components
    const compId = new Map<number, number>();
    const compSize = new Map<number, number>();
    let cIdx = 0;
    for (const b of bodies) {
      if (compId.has(b.id)) continue;
      const q = [b.id];
      compId.set(b.id, cIdx);
      let head = 0;
      while (head < q.length) {
        const cur = q[head++];
        for (const nb of adj.get(cur)!) {
          if (!compId.has(nb)) {
            compId.set(nb, cIdx);
            q.push(nb);
          }
        }
      }
      compSize.set(cIdx, q.length);
      cIdx++;
    }
    return { byId, adj, compId, compSize };
  }

  /** Update zooid contexts (solo/tip/interior) + perform snapshot conserved energy & matter sharing! */
  function stepColonyLinksAndSharing() {
    const { byId } = buildColonyGraph();

    // 1. Momentum-conserving spring tethers & overstretch severing FIRST (so contexts are never stale!)
    let kept = 0;
    for (let i = 0; i < links.length; i++) {
      const lk = links[i];
      const a = byId.get(lk.aId)!;
      const b = byId.get(lk.bId)!;
      const dx = b.x - a.x,
        dy = b.y - a.y,
        dz = b.z - a.z;
      const dist = hypot(dx, dy, dz);
      if (dist > 260) {
        lk.stretchTicks++;
        if (lk.stretchTicks >= 8) continue; // snap with zero refund!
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

    // 2. Recompute live adjacency & contexts strictly AFTER severing!
    const { adj } = buildColonyGraph();
    for (const b of bodies) {
      const deg = adj.get(b.id)!.length;
      const nextCtx: ZooidContext = deg === 0 ? "solo" : deg === 1 ? "tip" : "interior";
      if (nextCtx !== b.context) {
        if (mode !== "diff_off" && nextCtx === "interior") {
          const cost = floor(interiorDiffL1(b.genome) * 0.5);
          if (b.energy >= cost + 6) {
            b.energy -= cost;
            b.context = nextCtx;
            rebuildZooidGeom(b);
          }
        } else {
          b.context = nextCtx;
          rebuildZooidGeom(b);
        }
      }
    }

    // 3. Snapshot conserved energy sharing every 4 ticks (zeroed in sharing_off!)
    if (mode !== "sharing_off" && (t & 3) === 0 && links.length > 0) {
      const snapE = new Map<number, number>();
      const outBudget = new Map<number, number>();
      const inRoom = new Map<number, number>();
      for (const b of bodies) {
        snapE.set(b.id, b.energy);
        outBudget.set(b.id, max(0, floor(b.energy - 18)));
        inRoom.set(b.id, max(0, floor(78 + b.mass * 10 - b.energy)));
      }
      for (let i = 0; i < links.length; i++) {
        const lk = links[i];
        const a = byId.get(lk.aId)!;
        const b = byId.get(lk.bId)!;
        const eA = snapE.get(a.id)!;
        const eB = snapE.get(b.id)!;
        const diff = eA - eB;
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
            energySharedTotal += flux;
          }
        } else {
          const flux = min(raw, outBudget.get(b.id)!, inRoom.get(a.id)!);
          if (flux > 0) {
            b.energy -= flux;
            a.energy += flux;
            outBudget.set(b.id, outBudget.get(b.id)! - flux);
            inRoom.set(a.id, inRoom.get(a.id)! - flux);
            lk.lastFlux = -flux;
            energySharedTotal += flux;
          }
        }
      }
    }

    // 4. Conserved integer matter transfer every 8 ticks from capped/soma zooid to growing neighbor
    if (mode !== "sharing_off" && (t & 7) === 0 && links.length > 0) {
      const moved = new Set<number>();
      for (let i = 0; i < links.length; i++) {
        const lk = links[i];
        if (moved.has(lk.aId) || moved.has(lk.bId)) continue;
        const a = byId.get(lk.aId)!;
        const b = byId.get(lk.bId)!;
        if (a.mass >= a.genome.divMass && a.mass > MIN_MASS + 2 && b.mass < b.genome.divMass) {
          a.mass--;
          b.mass++;
          rebuildZooidGeom(a);
          rebuildZooidGeom(b);
          moved.add(a.id);
          moved.add(b.id);
          matterSharedTotal++;
        } else if (b.mass >= b.genome.divMass && b.mass > MIN_MASS + 2 && a.mass < a.genome.divMass) {
          b.mass--;
          a.mass++;
          rebuildZooidGeom(a);
          rebuildZooidGeom(b);
          moved.add(a.id);
          moved.add(b.id);
          matterSharedTotal++;
        }
      }
    }

    // Accumulate colonial vs solitary matter-ticks for fitness normalization
    if (t >= 19 * DAY) {
      for (const b of bodies) {
        if (b.context === "solo") solitaryMatterTicks += b.mass;
        else colonialMatterTicks += b.mass;
      }
    }
  }

  function stepPlumes() {
    for (let i = 0; i < snow.length; i++) {
      const p = snow[i];
      if (p.energy <= 0) continue;
      plume[cell(p)] += p.source === "feed" ? 9 : p.source === "carcass" ? 6 : 2.5;
    }
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      if (s.mass > ROOT_REFUGE) plume[cell(s)] += (s.mass - ROOT_REFUGE) * 0.16;
    }
    for (let i = 0; i < bodies.length; i++) plume[cell(bodies[i])] += bodies[i].mass * 0.25;
    for (let y = 0; y < Y; y++) {
      for (let z = 0; z < Z; z++) {
        for (let x = 0; x < X; x++) {
          const i = x + X * (z + Z * y);
          let ap = plume[i] * 0.46;
          if (x > 0) ap += plume[i - 1] * 0.065;
          if (x < X - 1) ap += plume[i + 1] * 0.065;
          if (z > 0) ap += plume[i - X] * 0.065;
          if (z < Z - 1) ap += plume[i + X] * 0.065;
          if (y > 0) ap += plume[i - X * Z] * 0.065;
          if (y < Y - 1) ap += plume[i + X * Z] * 0.065;
          plumeNext[i] = min(220, ap);
        }
      }
    }
    const tmp = plume;
    plume = plumeNext;
    plumeNext = tmp;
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
          let m = 0,
            outSum = 0;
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

  function stepPhotonsAndAutotrophy() {
    const s = sky(t + originTick, "ocean");
    const sunSurface = max(0, round(s.sun * 0.44));
    const cellBodies: Zooid[][] = Array.from({ length: N }, () => []);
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
          const weights: number[] = [7];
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
            const eCap = 78 + b.mass * 10;
            b.energy = min(eCap, b.energy + phi * 0.92);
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
          rebuildZooidGeom(b);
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
      if (p.energy > 0 && (t - p.born) % 28 === 27) p.energy = max(0, p.energy - 1);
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

  function tryMouthContactFeed(
    b: Zooid,
    selfIdx: number,
    axX: number,
    axY: number,
    axZ: number,
    preyBitten: Uint8Array,
    compId: Map<number, number>,
    r: number,
  ): boolean {
    if (b.cooldown > 0 || b.gut.length >= gutCapacity(b.mass, b.expr)) return false;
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
        const gFrac = totalGut(b.expr) / 16;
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

    if (totalJaw(b.expr) >= 2) {
      for (let i = 0; i < sites.length; i++) {
        const s = sites[i];
        if (s.mass <= ROOT_REFUGE) continue;
        if (dist2(mouthPt, s) <= reach2) {
          b.cooldown = HANDLING_COOLDOWN;
          const jFrac = totalJaw(b.expr) / 16;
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

    // Physical non-cannibalism of own directly attached colony component (physical body integrity)
    if (totalJaw(b.expr) >= 3) {
      const myComp = compId.get(b.id);
      let bIdx = bodyHead[mCell];
      while (bIdx !== -1) {
        if (bIdx !== selfIdx && !preyBitten[bIdx]) {
          const prey = bodies[bIdx];
          if (compId.get(prey.id) !== myComp && prey.mass >= MIN_MASS && dist2(mouthPt, prey) <= reach2) {
            const j = totalJaw(b.expr);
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
                if (prey.mass >= MIN_MASS) rebuildZooidGeom(prey);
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

  function digest(b: Zooid) {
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

    if (b.mass < b.genome.divMass + 2 && b.energy >= TISSUE_BUILD_COST + 16) {
      b.energy -= TISSUE_BUILD_COST;
      b.mass++;
      rebuildZooidGeom(b);
    } else {
      const unextracted = max(0, item.energy - gained);
      const wasteEnergy = item.refractory >= 10 ? 0 : min(10, floor(unextracted * 0.6));
      if (wasteEnergy === 0) nutrient[cell(b)]++;
      else emit("waste", b.x, max(0, b.y - 40), b.z, wasteEnergy, 10, item.tp);
    }
  }

  function step() {
    t++;
    refreshWater();
    stepColonyLinksAndSharing();
    stepPlumes();
    stepNutrients();
    stepPhotonsAndAutotrophy();
    stepSnow();
    rebuildGrids();

    const { adj, compId, compSize } = buildColonyGraph();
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

      const cp = cos(b.pitch),
        sp = msin(b.pitch),
        cy = cos(b.yaw),
        sy = msin(b.yaw);
      const fx0 = cp * cy,
        fy0 = sp,
        fz0 = cp * sy;
      const rx0 = -sy,
        rz0 = cy;
      const ux0 = -sp * cy,
        uy0 = cp,
        uz0 = -sp * sy;

      tryMouthContactFeed(b, i, fx0, fy0, fz0, preyBitten, compId, r ^ 0x51a7);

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

      const eCap = 78 + b.mass * 10;
      const energyNorm = clip((b.energy / eCap) * 2 - 1, -1, 1);
      const gutNorm = clip((b.gut.length / max(1, gutCapacity(b.mass, b.expr))) * 2 - 1, -1, 1);

      const ctrl = evalWebPolicy(
        b.genome.w,
        { chemoLR, chemoUD, chemoSum, lightGrad, wakeLR: 0, wakeAlign: 0, wakeMag: 0, energyNorm, gutNorm },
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

      const myNeighbors = new Set(adj.get(b.id)!);
      const bx0 = b.x >> 9,
        by0 = b.y >> 9,
        bz0 = b.z >> 9;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = by0 + dy;
        if (ny < 0 || ny >= Y) continue;
        for (let dz = -1; dz <= 1; dz++) {
          const nz = bz0 + dz;
          if (nz < 0 || nz >= Z) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = bx0 + dx;
            if (nx < 0 || nx >= X) continue;
            let oIdx = bodyHead[nx + X * (nz + Z * ny)];
            while (oIdx !== -1) {
              if (oIdx !== i) {
                const o = bodies[oIdx];
                const dxp = b.x - o.x,
                  dyp = b.y - o.y,
                  dzp = b.z - o.z;
                const d2 = dxp * dxp + dyp * dyp + dzp * dzp;
                const minSep = myNeighbors.has(o.id) ? 95 : 210;
                if (d2 > 0 && d2 < minSep * minSep) {
                  const d = sqrt(d2);
                  const f = ((minSep - d) / minSep) * 24;
                  fx += (dxp / d) * f;
                  fy += (dyp / d) * f * 0.5;
                  fz += (dzp / d) * f;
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

      let normalLoad = 0,
        tractionForce = 0,
        bedWork = 0;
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
      const locoBurn = mechWork + slipCost + bedWork + turnCost;

      let nxPos = b.x + nvx;
      let nyPos = b.y + nvy;
      let nzPos = b.z + nvz;
      let finalYaw = newYaw;

      if (nyPos <= FLOOR_Y) {
        nyPos = FLOOR_Y;
        if (nvy < 0) nvy = 0;
      } else if (nyPos > H - 160) {
        nyPos = H - 160;
        if (nvy > 0) nvy = 0;
      }
      if (nxPos < margin) {
        nxPos = margin;
        if (nvx < 0) {
          nvx = -nvx * 0.6;
          finalYaw = wrapAngle(PI - finalYaw);
        }
      } else if (nxPos > W - margin) {
        nxPos = W - margin;
        if (nvx > 0) {
          nvx = -nvx * 0.6;
          finalYaw = wrapAngle(PI - finalYaw);
        }
      }
      if (nzPos < 140) {
        nzPos = 140;
        if (nvz < 0) {
          nvz = -nvz * 0.6;
          finalYaw = wrapAngle(-finalYaw);
        }
      } else if (nzPos > L - 140) {
        nzPos = L - 140;
        if (nvz > 0) {
          nvz = -nvz * 0.6;
          finalYaw = wrapAngle(-finalYaw);
        }
      }

      nextState[i] = {
        x: round(nxPos),
        y: round(nyPos),
        z: round(nzPos),
        vx: nvx,
        vy: nvy,
        vz: nvz,
        yaw: finalYaw,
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

    const alive: Zooid[] = [];
    const newborns: Zooid[] = [];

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
      const baseMaint = (b.mass * (6.8 + field.heat[ci] / 95)) / 650;
      const segMaint = b.geom.segCount * 0.018;
      const burn = max(0.1, baseMaint + segMaint + st.locoBurn + wear);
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
      if (massChanged) rebuildZooidGeom(b);

      const divThresholdEnergy = 26 + b.genome.divMass * 2;
      if (
        !b.isSoma &&
        b.mass >= b.genome.divMass &&
        b.energy >= divThresholdEnergy
      ) {
        const myDeg = adj.get(b.id)!.length;
        const myCompSz = compSize.get(compId.get(b.id)!) ?? 1;
        const rStick = key(seed, t, b.id * 613 + births);
        const wantStick =
          mode !== "adhesion_off" &&
          myDeg < 3 &&
          myCompSz < b.genome.maxChain &&
          (rStick & 15) < b.genome.stickProb &&
          b.energy >= divThresholdEnergy + LINK_ENERGY_COST;

        const childMass = floor(b.mass / 2);
        const parentMass = b.mass - childMass;
        const childGut = b.gut.splice(0, floor(b.gut.length / 2));
        const availEnergy = max(0, b.energy - DIV_ENERGY_COST - (wantStick ? LINK_ENERGY_COST : 0));
        const childEnergy = floor(availEnergy * 0.5);
        b.mass = parentMass;
        b.energy = availEnergy - childEnergy;
        b.lastDivide = t;
        b.offspring++;
        rebuildZooidGeom(b);

        const r1 = key(seed, t, b.id * 257 + births);
        const r2 = key(seed, t, b.id * 521 + births);
        const r3 = key(seed, t, b.id * 773 + births);
        const r4 = key(seed, t, b.id * 1031 + births);
        const r5 = key(seed, t, b.id * 1301 + births);
        const childGenome = mutateGenome(b.genome, r1, r2, r3, r4, r5);
        const nextGen = b.generation + 1;
        if (nextGen > maxGeneration) maxGeneration = nextGen;
        births++;

        if (!wantStick && t >= 19 * DAY) {
          if (b.context === "solo") solitaryPropagules++;
          else colonialPropagules++;
        }

        const childId = ++serial;
        const initCtx: ZooidContext = wantStick ? "tip" : "solo";
        const cExpr = expressedColonyMorph(childGenome, initCtx, mode);
        newborns.push({
          id: childId,
          x: clip(b.x + (((r1 & 1) === 0 ? 1 : -1) * 78), margin, W - margin),
          y: clip(b.y, FLOOR_Y, H - 160),
          z: clip(b.z + ((((r1 >>> 1) & 1) === 0 ? 1 : -1) * 48), 140, L - 140),
          parentId: b.id,
          founderId: b.founderId,
          generation: nextGen,
          born: t,
          mass: childMass,
          energy: childEnergy,
          gut: childGut,
          genome: childGenome,
          context: initCtx,
          expr: cExpr,
          isSoma: !canZooidDivide(childGenome, initCtx, mode),
          geom: buildBodyGeometry(cExpr, childMass),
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
        if (wantStick) {
          links.push({ aId: b.id, bId: childId, stretchTicks: 0, lastFlux: 0 });
        }
      }

      alive.push(b);
    }

    bodies.length = 0;
    for (let i = 0; i < alive.length; i++) bodies.push(alive[i]);
    for (let i = 0; i < newborns.length; i++) bodies.push(newborns[i]);

    // Prune any links incident to dead zooids immediately before returning (Sol R9 catch!)
    const liveIds = new Set<number>();
    for (let i = 0; i < bodies.length; i++) liveIds.add(bodies[i].id);
    let keptEnd = 0;
    for (let i = 0; i < links.length; i++) {
      if (liveIds.has(links[i].aId) && liveIds.has(links[i].bId)) links[keptEnd++] = links[i];
    }
    links.length = keptEnd;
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
    const liveIds = new Set<number>();
    for (const b of bodies) {
      liveIds.add(b.id);
      if (!Number.isInteger(b.mass) || b.mass < MIN_MASS || !validateColonyGenome(b.genome)) {
        throw Error(`Invalid Zooid ${b.id} at t=${t}`);
      }
    }
    for (const lk of links) {
      if (!liveIds.has(lk.aId) || !liveIds.has(lk.bId)) {
        throw Error(`Dangling ColonyLink (${lk.aId},${lk.bId}) at t=${t}`);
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
    buildColonyGraph,
    field,
    get nutrient() {
      return nutrient;
    },
    sites,
    bodies,
    links,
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
    get energySharedTotal() {
      return energySharedTotal;
    },
    get matterSharedTotal() {
      return matterSharedTotal;
    },
    get colonialPropagules() {
      return colonialPropagules;
    },
    get solitaryPropagules() {
      return solitaryPropagules;
    },
    get colonialMatterTicks() {
      return colonialMatterTicks;
    },
    get solitaryMatterTicks() {
      return solitaryMatterTicks;
    },
    get maxGeneration() {
      return maxGeneration;
    },
    get totalMatter() {
      return TOTAL_MATTER;
    },
  };
}

export type Colony = ReturnType<typeof colony>;
export { DAY, H, L, W };
