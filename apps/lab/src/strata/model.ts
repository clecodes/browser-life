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

export type StrataMode =
  | "evolve"
  | "neutral"
  | "clonal"
  | "shuffled"
  | "linear"
  | "unstratified";

export type ResourceRegime =
  | "normal"
  | "bloom_only"
  | "leaf_only"
  | "detritus_only";

export type MoteSource = "bloom" | "waste" | "carcass" | "feed";
export type FoodOrigin = "bloom" | "leaf" | "detritus";

export interface Genome {
  /** Feathery interception surface (0..16), increases suspended capture & hydrodynamic drag. */
  filter: number;
  /** Dense crushing/shearing apparatus (0..16), increases leaf shear & body density. */
  jaw: number;
  /** Visceral digestive/suction tissue (0..16), increases refractory digestion, benthic pickup & density. */
  gut: number;
  /** Buoyant lipid/bladder reserve (0..16), provides positive lift; filter+jaw+gut+float === 16. */
  float: number;
  /** Structural mass threshold for division (12..32, step 2). */
  divMass: number;
}

export interface GutItem {
  energy: number;
  refractory: number;
  origin: FoodOrigin;
}

export interface Site extends Point {
  id: number;
  mass: number;
  capacity: number;
  height: number;
}

export interface Mote extends Point {
  id: number;
  source: MoteSource;
  born: number;
  settled: number;
  energy: number;
  refractory: number;
}

export interface Body extends Point {
  id: number;
  parentId: number;
  founderId: number;
  generation: number;
  born: number;
  mass: number;
  energy: number;
  gut: GutItem[];
  genome: Genome;
  vx: number;
  vy: number;
  vz: number;
  heading: number;
  phase: number;
  cooldown: number;
  digestTick: number;
  lastMeal: number;
  lastFood: (Point & { id: number; origin: FoodOrigin; source: MoteSource | "leaf" }) | null;
  lastDivide: number;
  meals: number;
  /** Cumulative actual meals by origin (read-only telemetry). */
  eatenBloom: number;
  eatenLeaf: number;
  eatenDetritus: number;
  /** Rolling effort magnitude for honest tail-beat rendering. */
  effort: number;
  /** Number of living+historical direct offspring. */
  offspring: number;
}

export interface DeathEvent extends Point {
  t: number;
  id: number;
  mass: number;
  genome: Genome;
}

export interface FounderSpec {
  genome: Genome;
  count: number;
  mass?: number;
  energy?: number;
  x?: number;
  y?: number;
  z?: number;
}

export interface StrataOptions {
  mode?: StrataMode;
  resourceRegime?: ResourceRegime;
  founders?: FounderSpec[];
  noMutation?: boolean;
  /** Optional override for thermal gradient in metabolism (ablation). */
  flatMetabolismHeat?: boolean;
}

export const SIMPLEX_BUDGET = 16;
export const MIN_MASS = 3;
export const ROOT_REFUGE = 65;
export const BLOOM_THRESHOLD = 60;
export const TISSUE_BUILD_COST = 14;
export const CATABOLISM_RETURN = 9;
export const CARCASS_ENERGY = 9;
export const DIV_ENERGY_COST = 10;
export const HANDLING_COOLDOWN = 6;
export const DIGESTION_PERIOD = 3;
export const SENSE_RADIUS = 768;
export const SENSE_RADIUS2 = SENSE_RADIUS * SENSE_RADIUS;

export const FOUNDER_GENOME: Genome = {
  filter: 4,
  jaw: 4,
  gut: 4,
  float: 4,
  divMass: 12,
};

const round = Math.round;
const margin = round(W * 0.065);
const originTick = 174;

const COMPARTMENT_PAIRS: ReadonlyArray<readonly [keyof Omit<Genome, "divMass">, keyof Omit<Genome, "divMass">]> = [
  ["filter", "jaw"],
  ["filter", "gut"],
  ["filter", "float"],
  ["jaw", "gut"],
  ["jaw", "float"],
  ["gut", "float"],
];

export function cloneGenome(g: Genome): Genome {
  return {
    filter: g.filter,
    jaw: g.jaw,
    gut: g.gut,
    float: g.float,
    divMass: g.divMass,
  };
}

export function validateGenome(g: Genome): boolean {
  return (
    Number.isInteger(g.filter) &&
    Number.isInteger(g.jaw) &&
    Number.isInteger(g.gut) &&
    Number.isInteger(g.float) &&
    Number.isInteger(g.divMass) &&
    g.filter >= 0 &&
    g.jaw >= 0 &&
    g.gut >= 0 &&
    g.float >= 0 &&
    g.filter + g.jaw + g.gut + g.float === SIMPLEX_BUDGET &&
    g.divMass >= 8 &&
    g.divMass <= 24 &&
    g.divMass % 2 === 0
  );
}

/**
 * Mechanical trade-off response curve.
 * - Convex (k=2): (v/16)^2 -> founder (v=4) = 0.0625, specialist (v=16) = 1.0.
 * - Linear control (k=1): matched to identical founder score 0.0625 at v=4 -> 0.25*(v/16)
 *   Wait: to keep linear control competitive for generalists while testing convexity,
 *   we use piecewise-nonnegative matched slope? No: exact linear 0.25*(v/16) is strictly
 *   linear in v and equals 0.0625 at v=4. Let's check: at v=16, 0.25 vs 1.0 makes linear
 *   harder for specialists, while standard linear v/16 makes founders 4x stronger.
 *   We match founder intake by scaling linear to `0.5 * (v/16)`? No: `0.25 * (v/16)` is
 *   strictly linear AND matched at v=4. Wait: in `linear` control, we match the generalist
 *   value at v=4 (`0.0625`) AND allow full range by using `phi = v / 16` with `base` and
 *   `span` scaled so founder total probability `base + span * phi(4)` is IDENTICAL between
 *   convex and linear! Wait: let's check the algebra:
 *   Convex: `p(v) = 0.08 + 0.88 * (v/16)^2`. At v=4: `0.08 + 0.88 * 0.0625 = 0.135`.
 *   At v=16: `0.96`. At v=0: `0.08`.
 *   Linear matched at v=4 (`p(4) = 0.135`) AND v=0 (`p(0) = 0.08`?): slope is `(0.135-0.08)/4 = 0.01375`,
 *   so `p(16) = 0.08 + 0.22 = 0.30`.
 *   Linear matched at mean over simplex `E[v] = 4` with `p(0)=0` gives `p(v) = 0.135 * (v/4) = 0.54 * (v/16)`:
 *   At v=0 -> 0.00, at v=4 -> 0.135 (EXACT founder match!), at v=8 -> 0.270, at v=16 -> 0.540!
 *   That is strictly linear, nonnegative on [0,16], AND matches founder intake at v=4 identically!
 */
export function responseProb(v: number, base: number, span: number, linear: boolean): number {
  if (!linear) {
    const u = v / SIMPLEX_BUDGET;
    return base + span * u * u;
  }
  const founderP = base + span * (4 / SIMPLEX_BUDGET) ** 2;
  // Strictly linear, p(0) = base * 0.25, p(4) = founderP exactly.
  const b0 = base * 0.25;
  const slope = (founderP - b0) / 4;
  return Math.min(0.98, b0 + slope * v);
}

export function strata(seed: number, options: StrataOptions = {}) {
  const mode: StrataMode = options.mode ?? "evolve";
  const regime: ResourceRegime = options.resourceRegime ?? "normal";
  const linear = mode === "linear";
  const unstratified = mode === "unstratified";
  const flatHeat = options.flatMetabolismHeat ?? unstratified;
  const noMutation = options.noMutation ?? mode === "clonal";

  const field = water();
  const sites: Site[] = [];
  const bodies: Body[] = [];
  const snow: Mote[] = [];
  const recentDeaths: DeathEvent[] = [];

  let t = 0;
  let serial = 0;
  let sediment = 4000;
  let growth = 0;
  let births = 0;
  let deaths = 0;
  let maxGeneration = 0;
  let totalFeedLifted = 0;

  // Spatial bucket arrays for O(1) local mote & body scanning (N = 546 Tidepool cells)
  const cellHead = new Int32Array(N);
  let moteNext = new Int32Array(4096);
  const bodyHead = new Int32Array(N);
  let bodyNext = new Int32Array(1024);

  function tip(s: Site) {
    s.y = round((s.height * (s.mass + 30)) / (s.capacity + 30));
  }

  // 30 rooted ribbon-garden sites matching Shallows' spatial layout, scaled capacity=200.
  for (let row = 0; row < 3; row++) {
    for (let j = 0; j < 10; j++) {
      const id = ++serial;
      const r = key(seed, 0, id);
      const f = 0.06 + (j + 0.5) * 0.088 + ((r & 31) - 15) / 900;
      const bank = Math.abs(f - 0.5) * 2;
      const height =
        (0.14 + (2 - row) * 0.075 + bank ** 2 * (0.52 - row * 0.1)) *
        (0.86 + ((r >>> 5) & 31) / 115);
      const initMass =
        regime === "bloom_only" || regime === "detritus_only"
          ? ROOT_REFUGE
          : 155 + ((r >>> 20) % 31);
      const s: Site = {
        id,
        x: round(f * W),
        y: 0,
        z: round((0.15 + row * 0.34) * L) + ((r >>> 10) & 511) - 256,
        height: round(H * Math.min(0.68, height)),
        capacity: 200,
        mass: initMass,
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
  ) {
    snow.push({
      id: ++serial,
      source,
      born: t,
      settled: -1,
      x: clip(round(x), 0, W - 1),
      y: clip(round(y), 0, H - 1),
      z: clip(round(z), 0, L - 1),
      energy: Math.max(0, Math.round(energy)),
      refractory: clip(Math.round(refractory), 0, 10),
    });
  }

  function spawnBody(
    genome: Genome,
    mass: number,
    energy: number,
    x: number,
    y: number,
    z: number,
    parentId: number,
    founderId: number,
    generation: number,
    gut: GutItem[] = [],
  ) {
    const id = ++serial;
    const r = key(seed, t, id);
    const heading = (r & 1) === 0 ? 1 : -1;
    bodies.push({
      id,
      x: clip(round(x), margin, W - margin),
      y: clip(round(y), 60, H - 180),
      z: clip(round(z), 140, L - 140),
      parentId,
      founderId: founderId || id,
      generation,
      born: t,
      mass,
      energy,
      gut,
      genome: cloneGenome(genome),
      vx: heading * 14,
      vy: 0,
      vz: 0,
      heading,
      phase: r % 360,
      cooldown: 0,
      digestTick: r % DIGESTION_PERIOD,
      lastMeal: -1,
      lastFood: null,
      lastDivide: -1,
      meals: 0,
      eatenBloom: 0,
      eatenLeaf: 0,
      eatenDetritus: 0,
      effort: 0,
      offspring: 0,
    });
  }

  // Spawn founding population uniformly across the tank (zero spatial pre-sorting)
  const founderSpecs: FounderSpec[] = options.founders ?? [
    { genome: FOUNDER_GENOME, count: 64, mass: 9, energy: 95 },
  ];
  for (const spec of founderSpecs) {
    for (let k = 0; k < spec.count; k++) {
      const r = key(seed, 17, serial + 1 + k * 31);
      const x =
        spec.x ?? margin + (((r & 4095) * (W - 2 * margin)) / 4096);
      const y =
        spec.y ?? 140 + ((((r >>> 12) & 1023) * (H - 420)) / 1024);
      const z =
        spec.z ?? 180 + ((((r >>> 22) & 1023) * (L - 360)) / 1024);
      spawnBody(
        spec.genome,
        spec.mass ?? 9,
        spec.energy ?? 95,
        x,
        y,
        z,
        0,
        0,
        0,
      );
    }
  }

  // Initial suspended motes matching resource regime (bloom + ambient sinking detritus)
  const initMotes = regime === "leaf_only" ? 20 : 180;
  for (let j = 0; j < initMotes; j++) {
    const r = key(seed, 0, serial + 1);
    const mx = ((r & 4095) * W) / 4096;
    const my =
      regime === "detritus_only"
        ? 40 + ((((r >>> 12) & 1023) * 420) / 1024)
        : 300 + ((((r >>> 12) & 1023) * (H - 500)) / 1024);
    const mz = (((r >>> 22) & 1023) * L) / 1024;
    if (regime === "detritus_only") {
      emit("waste", mx, my, mz, 12, 9);
    } else {
      emit("bloom", mx, my, mz, 28, 0);
    }
  }
  if (regime === "normal") {
    for (let j = 0; j < 90; j++) {
      const r = key(seed, 3, serial + 1);
      emit(
        "waste",
        ((r & 4095) * W) / 4096,
        ((((r >>> 12) & 1023) * 480) / 1024),
        (((r >>> 22) & 1023) * L) / 1024,
        12,
        9,
      );
    }
  }

  const TOTAL_MATTER = matter();

  function effectiveGenome(b: Body): Genome {
    return mode === "neutral" ? FOUNDER_GENOME : b.genome;
  }

  function mutateGenome(g: Genome, r1: number, r2: number): Genome {
    const out = cloneGenome(g);
    if (noMutation) return out;
    // Exact detailed-balance random walk on the integer simplex (p = 0.50)
    if ((r1 & 1) === 0) {
      const pairIdx = (r1 >>> 2) % COMPARTMENT_PAIRS.length;
      const [a, b] = COMPARTMENT_PAIRS[pairIdx];
      const forward = ((r1 >>> 6) & 1) === 0;
      const donor = forward ? a : b;
      const receiver = forward ? b : a;
      if (out[donor] > 0 && out[receiver] < SIMPLEX_BUDGET) {
        out[donor]--;
        out[receiver]++;
      }
    }
    // Independent exact detailed-balance walk on divMass (p = 0.20 -> 51/256)
    if ((r2 & 255) < 51) {
      const delta = ((r2 >>> 8) & 1) === 0 ? 2 : -2;
      const cand = out.divMass + delta;
      if (cand >= 8 && cand <= 24) out.divMass = cand;
    }
    return out;
  }

  function scatter(x: number, y: number, z: number) {
    if (![x, y, z].every(Number.isFinite)) return 0;
    const amount = Math.min(16, sediment);
    sediment -= amount;
    totalFeedLifted += amount;
    for (let j = 0; j < amount; j++) {
      const r = key(seed, t, serial + 1);
      emit(
        "feed",
        x + (r & 511) - 256,
        y + ((r >>> 9) & 255) - 128,
        z + ((r >>> 17) & 511) - 256,
        24,
        0,
      );
    }
    return amount;
  }

  function refresh() {
    field.drag.fill(0);
    field.shade.fill(0);
    for (const s of sites) {
      const i = cell(s);
      field.shade[i] += s.mass;
      field.drag[i] += s.mass >> 1;
    }
    currents(field, originTick + t, unstratified ? "steady" : "ocean");
    if (unstratified) {
      // Remove vertical light/heat gradients cleanly while keeping gentle circulation
      field.light.fill(360);
      field.heat.fill(260);
    }
  }
  refresh();

  function grow() {
    if (regime === "detritus_only") {
      // Keep steady rain of refractory detritus from sediment so detritus assay is self-sustaining
      for (let k = 0; k < 2; k++) {
        if (sediment > 0 && snow.length < 360) {
          const r = key(seed, t, 9000 + k);
          if ((r & 7) < 3) {
            sediment--;
            emit(
              "waste",
              ((r >>> 4) & 4095) * (W / 4096),
              120 + (((r >>> 16) & 255) * 400) / 256,
              (((r >>> 24) & 255) * L) / 256,
              12,
              9,
            );
          }
        }
      }
      return;
    }

    for (const s of sites) {
      const r = key(seed, t, s.id);
      const lit = field.light[cell(s)];
      // Sunlight fixes chemical energy into plant mass from sediment (up to 2 units/tick in bright sun)
      for (let gStep = 0; gStep < 2; gStep++) {
        const rg = key(seed, t * 2 + gStep, s.id);
        if (
          sediment > 0 &&
          s.mass < s.capacity &&
          (rg & 2047) < (lit * 3) >> 1
        ) {
          s.mass++;
          sediment--;
          growth++;
        }
      }
      // Lit canopy sheds fresh buoyant bloom motes; threshold 60 < ROOT_REFUGE 65
      // so grazing thins bloom rate without extinguishing the pelagic resource.
      if (regime !== "leaf_only") {
        const excess = s.mass - 36;
        if (
          s.mass >= BLOOM_THRESHOLD &&
          lit > 30 &&
          ((r >>> 16) & 1023) < Math.max(16, excess)
        ) {
          s.mass--;
          const emitY = unstratified
            ? 200 + (((r >>> 8) & 1023) * (H - 400)) / 1024
            : s.y + 80;
          emit("bloom", s.x, emitY, s.z, 28, 0);
        }
      }
      tip(s);
    }

    // In bloom_only regime, keep sites at ROOT_REFUGE so grazing cannot occur,
    // while fueling bloom directly from sunlit sediment at matched flux.
    if (regime === "bloom_only") {
      for (const s of sites) {
        if (s.mass > ROOT_REFUGE) {
          const excess = s.mass - ROOT_REFUGE;
          s.mass = ROOT_REFUGE;
          tip(s);
          for (let q = 0; q < excess; q++) {
            emit("bloom", s.x, s.y + 120, s.z, 28, 0);
          }
        }
      }
    }
  }

  function drift() {
    let n = 0;
    for (let idx = 0; idx < snow.length; idx++) {
      const p = snow[idx];
      const i = cell(p);
      const r = key(seed, t, p.id);
      const age = t - p.born;

      // Marine-snow biogeochemical aging: uneaten bloom oxidizes as it sinks past buoyant phase
      if (p.source === "bloom" && age > 100 && (age - 100) % 12 === 0) {
        const floorE = unstratified ? 0 : 10;
        if (p.energy > floorE) p.energy--;
        if (p.refractory < 8) p.refractory++;
      }
      // In unstratified water (no bed settling), waste/carcasses also mineralize over time
      if (unstratified && p.source !== "bloom" && age > 60 && age % 12 === 0 && p.energy > 0) {
        p.energy--;
      }
      // Settled motes slowly mineralize on the sand bed
      if (p.settled >= 0 && (t - p.settled) % 10 === 0 && p.energy > 0) {
        p.energy--;
        if (p.refractory < 10) p.refractory++;
      }

      const floating = p.source === "bloom" && age < 100 && !unstratified;
      const sink = unstratified
        ? 0
        : floating
          ? -15
          : p.source === "waste"
            ? 12
            : p.source === "carcass"
              ? 10
              : 5;

      if (p.settled === -1 || unstratified) {
        p.x = clip(p.x + (field.u[i] >> 1) + (r & 7) - 3, 0, W - 1);
        p.z = clip(p.z + (field.w[i] >> 1) + ((r >>> 4) & 7) - 3, 0, L - 1);
        p.y = clip(p.y + round(field.v[i] / 5) - sink, 0, H - 1);
      } else {
        // Gentle bed creep while resting on sand
        p.x = clip(p.x + (field.u[i] >> 3) + ((r & 3) - 1), 0, W - 1);
        p.z = clip(p.z + (field.w[i] >> 3) + (((r >>> 2) & 3) - 1), 0, L - 1);
      }

      if (p.y === 0 && p.settled === -1 && !unstratified) p.settled = t;

      // Mineralize to sediment after sitting on bed (or after equivalent suspended lifetime in unstratified)
      const settleLife = p.energy === 0 ? 28 : 96;
      if (
        (p.settled >= 0 && t - p.settled >= settleLife) ||
        (unstratified && age >= 220)
      ) {
        sediment++;
      } else {
        snow[n++] = p;
      }
    }
    snow.length = n;
  }

  function rebuildSnowGrid() {
    cellHead.fill(-1);
    if (moteNext.length < snow.length) {
      moteNext = new Int32Array(Math.max(snow.length * 2, 4096));
    }
    for (let i = 0; i < snow.length; i++) {
      if (snow[i].energy <= 0) continue; // Inert mineral dust is inedible
      const c = cell(snow[i]);
      moteNext[i] = cellHead[c];
      cellHead[c] = i;
    }
  }

  function rebuildBodyGrid() {
    bodyHead.fill(-1);
    if (bodyNext.length < bodies.length) {
      bodyNext = new Int32Array(Math.max(bodies.length * 2, 1024));
    }
    for (let i = 0; i < bodies.length; i++) {
      const c = cell(bodies[i]);
      bodyNext[i] = bodyHead[c];
      bodyHead[c] = i;
    }
  }

  function gutCapacity(mass: number, g: Genome): number {
    return 2 + (g.gut >> 2) + (mass >> 3);
  }

  function findNearestFood(b: Body): { kind: "mote"; index: number; item: Mote; d2: number } | { kind: "site"; item: Site; d2: number } | null {
    // 100% apparatus-blind: find the closest edible item within SENSE_RADIUS (768u -> ±2 cells covers full sphere).
    const cx0 = b.x >> 9;
    const cy0 = b.y >> 9;
    const cz0 = b.z >> 9;
    const xLo = Math.max(0, cx0 - 2);
    const xHi = Math.min(X - 1, cx0 + 2);
    const yLo = Math.max(0, cy0 - 2);
    const yHi = Math.min(Y - 1, cy0 + 2);
    const zLo = Math.max(0, cz0 - 2);
    const zHi = Math.min(Z - 1, cz0 + 2);

    let bestD2 = SENSE_RADIUS2 + 1;
    let bestMoteIdx = -1;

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
                bestMoteIdx = idx;
              }
            }
            idx = moteNext[idx];
          }
        }
      }
    }

    let bestSite: Site | null = null;
    if (regime !== "bloom_only" && regime !== "detritus_only") {
      for (let i = 0; i < sites.length; i++) {
        const s = sites[i];
        if (s.mass <= ROOT_REFUGE || s.y < 240) continue;
        // Grazing contact point along the living upper canopy blade (from 45% to 100% tip height)
        const bladeY = clip(b.y, round(s.y * 0.45), s.y);
        const dx = b.x - s.x;
        const dy = b.y - bladeY;
        const dz = b.z - s.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestSite = s;
          bestMoteIdx = -1;
        }
      }
    }

    if (bestSite) return { kind: "site", item: bestSite, d2: bestD2 };
    if (bestMoteIdx !== -1) {
      return { kind: "mote", index: bestMoteIdx, item: snow[bestMoteIdx], d2: bestD2 };
    }
    return null;
  }

  function tryEat(
    b: Body,
    target: { kind: "mote"; index: number; item: Mote; d2: number } | { kind: "site"; item: Site; d2: number },
    eg: Genome,
  ): boolean {
    if (b.cooldown > 0) return false;
    const cap = gutCapacity(b.mass, eg);
    if (b.gut.length >= cap) return false;

    const reach = 145 + eg.filter * 8 + b.mass * 3;
    if (target.d2 > reach * reach) return false;

    // Every contact attempt incurs handling cooldown (prevents repeated-tick convexity erasure)
    b.cooldown = HANDLING_COOLDOWN;
    const r = (key(seed, t, b.id * 97 + target.item.id) & 65535) / 65536;

    if (target.kind === "site") {
      const s = target.item;
      if (s.mass <= ROOT_REFUGE) return false;
      const pShear = responseProb(eg.jaw, 0.06, 0.89, linear);
      if (r >= pShear) return false;
      s.mass--;
      tip(s);
      b.gut.push({ energy: 32, refractory: 6, origin: "leaf" });
      b.lastMeal = t;
      b.lastFood = { id: s.id, x: s.x, y: s.y, z: s.z, origin: "leaf", source: "leaf" };
      b.meals++;
      b.eatenLeaf++;
      return true;
    } else {
      const m = target.item;
      if (m.energy <= 0) return false;
      // Suspended drifting motes require filter interception; settled substrate motes require benthic gut/suction
      const pCatch =
        m.settled >= 0
          ? responseProb(eg.gut, 0.06, 0.89, linear)
          : responseProb(eg.filter, 0.06, 0.89, linear);
      if (r >= pCatch) {
        // Missed mote receives slight disturbance push
        const k = key(seed, t, m.id * 31 + b.id);
        m.x = clip(m.x + ((k & 63) - 32), 0, W - 1);
        m.y = clip(m.y + (((k >>> 6) & 63) - 32), 0, H - 1);
        return false;
      }
      const origin: FoodOrigin =
        m.source === "bloom" || m.source === "feed" ? "bloom" : "detritus";
      b.gut.push({ energy: m.energy, refractory: m.refractory, origin });
      b.lastMeal = t;
      b.lastFood = { id: m.id, x: m.x, y: m.y, z: m.z, origin, source: m.source };
      b.meals++;
      if (origin === "bloom") b.eatenBloom++;
      else b.eatenDetritus++;
      // Mark consumed by setting energy = -1; compacted after body loop to preserve spatial grid indices
      m.energy = -1;
      return true;
    }
  }

  function digest(b: Body, eg: Genome) {
    if (b.gut.length === 0) return;
    if ((t - b.digestTick) % DIGESTION_PERIOD !== 0) return;
    const item = b.gut.shift()!;
    const labile = (10 - item.refractory) / 10;
    const refEff = responseProb(eg.gut, 0.08, 0.86, linear);
    const eff = clip(labile * 0.85 + (1 - labile) * refEff, 0.05, 0.94);
    const gained = Math.min(item.energy, round(item.energy * eff));
    const maxEnergy = 80 + b.mass * 12;
    b.energy = Math.min(maxEnergy, b.energy + gained);

    // Assimilate unit into structural mass only if food carried real chemical energy
    // and the body holds enough energy to pay the full TISSUE_BUILD_COST (14 > 9 return).
    const growthThreshold = 34 + b.mass * 2;
    if (
      item.energy > 0 &&
      b.energy >= growthThreshold &&
      b.mass < eg.divMass + 3
    ) {
      b.mass++;
      b.energy -= TISSUE_BUILD_COST;
    } else {
      // Excrete waste with strictly diminishing unextracted energy (no perpetual motion!)
      const unextracted = Math.max(0, item.energy - gained);
      const wasteEnergy =
        item.refractory >= 10
          ? 0
          : Math.min(10, Math.floor(unextracted * 0.65));
      emit("waste", b.x, Math.max(0, b.y - 60), b.z, wasteEnergy, 10);
    }
  }

  function step() {
    t++;
    refresh();
    grow();
    drift();
    rebuildSnowGrid();
    rebuildBodyGrid();

    const nBodies = bodies.length;
    const nextVx = new Int32Array(nBodies);
    const nextVy = new Int32Array(nBodies);
    const nextVz = new Int32Array(nBodies);
    const thrustEffort = new Float32Array(nBodies);

    // 1. Sensing, feeding attempts, and overdamped hydrostatic steering (rotated priority)
    for (let j = 0; j < nBodies; j++) {
      const idx = (t + j) % nBodies;
      const b = bodies[idx];
      const eg = effectiveGenome(b);
      if (b.cooldown > 0) b.cooldown--;

      const target = b.gut.length < gutCapacity(b.mass, eg) ? findNearestFood(b) : null;
      let chase = target;
      if (target && tryEat(b, target, eg)) {
        chase = null;
      }

      const ci = cell(b);
      const drag = 20 + 2 * eg.filter + (b.mass >> 1);
      // Archimedes buoyancy in thermally & hydrostatically stratified water:
      // cold deep water is denser than warm sunlit surface water.
      const localHeat = unstratified ? 260 : field.heat[ci];
      const waterDensity = unstratified
        ? 172
        : 222 - round((b.y / H) * 78) - round((localHeat - 180) * 0.14);
      const bodyDensity =
        166 + 3 * eg.jaw + 7 * eg.gut - 2 * eg.filter - 9 * eg.float + 3 * b.gut.length;
      const buoy = clip(waterDensity - bodyDensity, -55, 55);

      // Turn away gently from side walls
      if (b.x < margin + 220) b.heading = 1;
      if (b.x > W - margin - 220) b.heading = -1;

      const maxThrust = 145;
      let tx = b.heading * 34;
      let ty = 0;
      let tz = Math.round((sin(b.phase + t * 2) * 18) / 1024);

      if (chase) {
        const targetY =
          chase.kind === "site"
            ? clip(b.y, round(chase.item.y * 0.45), chase.item.y)
            : chase.item.y;
        const dx = chase.item.x - b.x;
        const dy = targetY - b.y;
        const dz = chase.item.z - b.z;
        const dist = Math.max(1, Math.sqrt(dx * dx + dy * dy + dz * dz));
        const mag = Math.min(maxThrust, Math.max(48, Math.round(dist * 0.38)));
        tx = Math.round((dx / dist) * mag);
        ty = Math.round((dy / dist) * mag);
        tz = Math.round((dz / dist) * mag);
        if (Math.abs(dx) > 40) b.heading = dx > 0 ? 1 : -1;
      }

      // Soft local crowding repulsion among nearby bodies (O(1) spatial grid, exact 240u radius)
      let pushX = 0,
        pushY = 0,
        pushZ = 0;
      const bx0 = b.x >> 9;
      const by0 = b.y >> 9;
      const bz0 = b.z >> 9;
      const xLo = Math.max(0, bx0 - 1);
      const xHi = Math.min(X - 1, bx0 + 1);
      const yLo = Math.max(0, by0 - 1);
      const yHi = Math.min(Y - 1, by0 + 1);
      const zLo = Math.max(0, bz0 - 1);
      const zHi = Math.min(Z - 1, bz0 + 1);
      for (let cy = yLo; cy <= yHi; cy++) {
        const yOff = cy * Z;
        for (let cz = zLo; cz <= zHi; cz++) {
          const rowOff = (cz + yOff) * X;
          for (let cx = xLo; cx <= xHi; cx++) {
            let q = bodyHead[cx + rowOff];
            while (q !== -1) {
              if (q !== idx) {
                const o = bodies[q];
                const dx = b.x - o.x;
                const dy = b.y - o.y;
                const dz = b.z - o.z;
                const d2 = dx * dx + dy * dy + dz * dz;
                if (d2 > 0 && d2 < 240 * 240) {
                  const d = Math.sqrt(d2);
                  const f = ((240 - d) / 240) * 28;
                  pushX += (dx / d) * f;
                  pushY += (dy / d) * f;
                  pushZ += (dz / d) * f;
                }
              }
              q = bodyNext[q];
            }
          }
        }
      }

      const thrustSq = tx * tx + ty * ty + tz * tz;
      thrustEffort[idx] = Math.sqrt(thrustSq);

      // Overdamped balance: v_aim = current * coupling + (thrust + buoyancy + crowding) / drag
      const coupling = 0.42;
      const aimX = round(field.u[ci] * coupling + ((tx + pushX) * 9) / drag);
      const aimY = round(
        field.v[ci] * coupling + ((ty + buoy * 2 + pushY) * 9) / drag,
      );
      const aimZ = round(field.w[ci] * coupling + ((tz + pushZ) * 9) / drag);

      const maxSpeed = Math.max(12, Math.min(48, round(980 / drag)));
      const maxAccel = 5;
      const stepV = (cur: number, aim: number, lim: number) => {
        const clamped = clip(aim, -lim, lim);
        const dv = clamped - cur;
        return cur + Math.sign(dv) * Math.min(maxAccel, Math.ceil(Math.abs(dv) / 3));
      };

      nextVx[idx] = stepV(b.vx, aimX, maxSpeed);
      nextVy[idx] = stepV(b.vy, aimY, Math.min(30, maxSpeed));
      nextVz[idx] = stepV(b.vz, aimZ, Math.min(24, maxSpeed));
    }

    // Compact consumed motes (energy === -1)
    let keptMotes = 0;
    for (let i = 0; i < snow.length; i++) {
      if (snow[i].energy >= 0) snow[keptMotes++] = snow[i];
    }
    snow.length = keptMotes;

    // 2. Commit movement, digestion, open-energy metabolism, catabolism, death, and division
    const newborns: Body[] = [];
    const alive: Body[] = [];

    // Snapshot living adult genomes for `shuffled` control (before births/deaths)
    const adultPool =
      mode === "shuffled" && bodies.length > 0
        ? bodies.map((b) => cloneGenome(b.genome))
        : null;

    for (let i = 0; i < nBodies; i++) {
      const b = bodies[i];
      const eg = effectiveGenome(b);

      b.vx = nextVx[i];
      b.vy = nextVy[i];
      b.vz = nextVz[i];
      b.x = clip(b.x + b.vx, margin, W - margin);
      b.y = clip(b.y + b.vy, 60, H - 180);
      b.z = clip(b.z + b.vz, 140, L - 140);
      if (b.x <= margin || b.x >= W - margin) b.vx = -b.vx;
      if (b.y <= 60 || b.y >= H - 180) b.vy = 0;
      if (b.z <= 140 || b.z >= L - 140) b.vz = -b.vz;
      b.effort = b.effort * 0.8 + thrustEffort[i] * 0.2;

      digest(b, eg);

      // Open-energy metabolic expenditure (warm water, heavy thrust & physiological wear increase burn)
      const ci = cell(b);
      const heat = flatHeat ? 260 : field.heat[ci];
      const age = t - b.born;
      const wear = age > 1400 ? (age - 1400) / 2400 : 0;
      const baseMaint = (b.mass * (4 + heat / 96)) / 860;
      const tissueMaint = (eg.jaw * 1.4 + eg.gut * 1.0 + eg.filter * 1.0) / 480;
      const workCost = (thrustEffort[i] * thrustEffort[i]) / 160000;
      const burn = Math.max(0.08, baseMaint + tissueMaint + workCost + wear);
      b.energy -= burn;

      // Starvation catabolism: strictly lossy (returns 12 < 20 build cost), conserves matter
      while (b.energy <= 0 && b.mass >= MIN_MASS) {
        b.mass--;
        b.energy += CATABOLISM_RETURN;
        emit("waste", b.x, Math.max(0, b.y - 40), b.z, 0, 10);
      }

      // Death: release all structural mass as 12-energy carcasses + exact gut contents
      if (b.mass < MIN_MASS) {
        deaths++;
        recentDeaths.push({
          t,
          id: b.id,
          mass: b.mass + b.gut.length,
          genome: cloneGenome(b.genome),
          x: b.x,
          y: b.y,
          z: b.z,
        });
        if (recentDeaths.length > 48) recentDeaths.shift();
        for (let u = 0; u < b.mass; u++) {
          const r = key(seed, t, b.id * 131 + u);
          emit(
            "carcass",
            b.x + (r & 63) - 32,
            b.y + ((r >>> 6) & 63) - 32,
            b.z + ((r >>> 12) & 63) - 32,
            CARCASS_ENERGY,
            5,
          );
        }
        for (let u = 0; u < b.gut.length; u++) {
          const item = b.gut[u];
          const r = key(seed, t, b.id * 173 + u);
          emit(
            item.origin === "bloom" ? "bloom" : "carcass",
            b.x + (r & 63) - 32,
            b.y + ((r >>> 6) & 63) - 32,
            b.z + ((r >>> 12) & 63) - 32,
            item.energy,
            item.refractory,
          );
        }
        b.mass = 0;
        b.gut.length = 0;
        continue;
      }

      // Division: strictly conserved matter & lossy energy split
      const divThresholdEnergy = 28 + eg.divMass * 2;
      if (b.mass >= eg.divMass && b.energy >= divThresholdEnergy) {
        const childMass = Math.floor(b.mass / 2);
        const parentMass = b.mass - childMass;
        const childGutCount = Math.floor(b.gut.length / 2);
        const childGut = b.gut.splice(0, childGutCount);
        const availEnergy = Math.max(0, b.energy - DIV_ENERGY_COST);
        const childEnergy = availEnergy * 0.5;
        const parentEnergy = availEnergy - childEnergy;

        b.mass = parentMass;
        b.energy = parentEnergy;
        b.lastDivide = t;
        b.offspring++;

        const r1 = key(seed, t, b.id * 257 + births);
        const r2 = key(seed, t, b.id * 521 + births);

        let childGenome: Genome;
        if (mode === "shuffled" && adultPool && adultPool.length > 0) {
          // Break reproductive heredity cleanly on BOTH parent and daughter
          const pIdx = r1 % adultPool.length;
          const cIdx = r2 % adultPool.length;
          b.genome = mutateGenome(adultPool[pIdx], r1 >>> 8, r2 >>> 8);
          childGenome = mutateGenome(adultPool[cIdx], r2 >>> 4, r1 >>> 4);
        } else {
          childGenome = mutateGenome(b.genome, r1, r2);
        }

        const nextGen = b.generation + 1;
        if (nextGen > maxGeneration) maxGeneration = nextGen;
        births++;

        const id = ++serial;
        const offX = ((r1 & 1) === 0 ? 1 : -1) * 54;
        const offZ = (((r1 >>> 1) & 1) === 0 ? 1 : -1) * 36;
        newborns.push({
          id,
          x: clip(b.x + offX, margin, W - margin),
          y: clip(b.y, 60, H - 180),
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
          heading: -b.heading,
          phase: r2 % 360,
          cooldown: HANDLING_COOLDOWN,
          digestTick: r2 % DIGESTION_PERIOD,
          lastMeal: -1,
          lastFood: null,
          lastDivide: t,
          meals: 0,
          eatenBloom: 0,
          eatenLeaf: 0,
          eatenDetritus: 0,
          effort: 0,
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
    let sum = sediment + snow.length;
    for (let i = 0; i < sites.length; i++) sum += sites[i].mass;
    for (let i = 0; i < bodies.length; i++) {
      sum += bodies[i].mass + bodies[i].gut.length;
    }
    return sum;
  }

  function check() {
    if (sediment < 0 || !Number.isInteger(sediment) || matter() !== TOTAL_MATTER) {
      throw Error(
        `Matter imbalance at t=${t}: got ${matter()}, expected ${TOTAL_MATTER} (sediment=${sediment})`,
      );
    }
    for (const s of sites) {
      if (!Number.isInteger(s.mass) || s.mass < 0 || s.mass > s.capacity) {
        throw Error(`Invalid plant site mass at t=${t}`);
      }
    }
    for (const m of snow) {
      if (
        !Number.isInteger(m.x) ||
        !Number.isInteger(m.y) ||
        !Number.isInteger(m.z) ||
        m.x < 0 ||
        m.x >= W ||
        m.y < 0 ||
        m.y >= H ||
        m.z < 0 ||
        m.z >= L ||
        m.energy < 0
      ) {
        throw Error(
          `Invalid mote at t=${t}: ${JSON.stringify(m)}`,
        );
      }
    }
    for (const b of bodies) {
      if (
        !Number.isInteger(b.mass) ||
        b.mass < MIN_MASS ||
        !Number.isFinite(b.energy) ||
        !validateGenome(b.genome) ||
        b.x < 0 ||
        b.x >= W ||
        b.y < 0 ||
        b.y >= H ||
        b.z < 0 ||
        b.z >= L
      ) {
        throw Error(`Invalid body id=${b.id} at t=${t}`);
      }
    }
  }

  return {
    step,
    scatter,
    check,
    matter,
    field,
    sites,
    bodies,
    snow,
    recentDeaths,
    mode,
    regime,
    sky: () => sky(t + originTick, unstratified ? "steady" : "ocean"),
    get t() {
      return t;
    },
    get growth() {
      return growth;
    },
    get sediment() {
      return sediment;
    },
    get births() {
      return births;
    },
    get deaths() {
      return deaths;
    },
    get maxGeneration() {
      return maxGeneration;
    },
    get totalMatter() {
      return TOTAL_MATTER;
    },
    get totalFeedLifted() {
      return totalFeedLifted;
    },
  };
}

export type Strata = ReturnType<typeof strata>;
export { DAY, H, L, W };
