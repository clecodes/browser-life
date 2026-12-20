/**
 * Reading and painting an INVENT world (variants of the one gene that carry their own effect; dgInventTables in
 * kernel.ts), for the local page /dropgenes/invent.html and for experiments/dropgenes/invent-look.ts. No DOM.
 *
 * Two pictures of the same step. FORM is the wall alone, in grey: what the compartments look like. PAINT is the
 * same wall coloured by which variant has most copies on each tile (grey = the founding variant; every other
 * variant has its own colour, the one beside it in the table), with the parasite in pink. Paint shows descent,
 * so it changes under drift alone; form does not.
 */

import { DG_SCALE, DropGenesKernel, defaultDropGenesConfig, type DgInventKind, type DropGenesConfig } from './kernel.ts';
import { CompartmentTracker, labelCompartments, type Census } from './observe.ts';

export interface InventOptions {
  readonly seed: number;
  readonly size: number;
  /** Chance that a new gene copy starts a new kind. */
  readonly mut: number;
  /** Size of one copy error (0 to 0.5). */
  readonly step: number;
  /** Effects read as 0: kinds still arise and drift, nothing they carry changes a rate. */
  readonly neutral: boolean;
  /**
   * Start with two planted variants and no founding copies: 'halves' puts tight-wall bodies (spread -1/2) in the
   * left half and spreading-wall bodies (spread +1/2) in the right; 'tight' and 'loose' fill the arena with one.
   */
  readonly start?: InventStart;
  /**
   * Bodies that move: the drift in tiles per step of a body whose variants carry east or south = 1/2. Absent or
   * 0 = bodies do not move and a variant has five numbers; with it, eight (east, south, chase are added).
   */
  readonly move?: number;
  readonly overrides?: Partial<DropGenesConfig>;
}

/** A variant planted by hand on columns x0..x1-1 (as fractions of the width), taking the founding copies there. */
export interface InventPlant {
  readonly eff: readonly number[];
  readonly from: number;
  readonly to: number;
}

export const INVENT_STARTS = ['founder', 'halves', 'tight', 'loose', 'east', 'headon', 'runners', 'chasers', 'chasers-sitters'] as const;
export type InventStart = (typeof INVENT_STARTS)[number];
/** The two planted body types: wall that spreads half as fast, and twice as fast. */
export const INVENT_TIGHT: readonly number[] = [0, 0, 0, -512, 0];
export const INVENT_LOOSE: readonly number[] = [0, 0, 0, 512, 0];
const SIT = [0, 0, 0, 0, 0, 0, 0, 0];
const EAST = [0, 0, 0, 0, 0, 512, 0, 0];
const WEST = [0, 0, 0, 0, 0, -512, 0, 0];
const CHASE = [0, 0, 0, 0, 0, 0, 0, 512];
/**
 * What each start plants. The moving starts need `move`: 'east' is one heading everywhere; 'headon' is east in
 * the left half and west in the right; 'runners' is sitters in the left half and westward runners in the right;
 * 'chasers' drift up the fuel slope everywhere; 'chasers-sitters' is sitters left, chasers right.
 */
export const INVENT_PLANTS: Record<InventStart, readonly InventPlant[]> = {
  founder: [],
  halves: [{ eff: INVENT_TIGHT, from: 0, to: 0.5 }, { eff: INVENT_LOOSE, from: 0.5, to: 1 }],
  tight: [{ eff: INVENT_TIGHT, from: 0, to: 1 }],
  loose: [{ eff: INVENT_LOOSE, from: 0, to: 1 }],
  east: [{ eff: EAST, from: 0, to: 1 }],
  headon: [{ eff: EAST, from: 0, to: 0.5 }, { eff: WEST, from: 0.5, to: 1 }],
  runners: [{ eff: SIT, from: 0, to: 0.5 }, { eff: WEST, from: 0.5, to: 1 }],
  chasers: [{ eff: CHASE, from: 0, to: 1 }],
  'chasers-sitters': [{ eff: SIT, from: 0, to: 0.5 }, { eff: CHASE, from: 0.5, to: 1 }],
};

export const INVENT_DEFAULTS: InventOptions = { seed: 1, size: 64, mut: 1e-4, step: 0.125, neutral: false };
export const INVENT_SLOTS = 15;
export const INVENT_CENSUS_EVERY = 50;
/** Copies of a variant a compartment must hold to count as carrying it. */
export const INVENT_CARRY_MIN = 8;

/** The regime the one-gene world was checked in: fuel only, 64 sites, gate on, parasite arising at 1e-5. */
export function inventConfig(o: InventOptions): DropGenesConfig {
  return defaultDropGenesConfig({
    width: o.size,
    height: o.size,
    seed: o.seed,
    genes: 1,
    capPerTile: 64,
    gated: true,
    mutPar: 1e-5,
    diffT: 0.1,
    diffF: 0.6,
    diffA: 0.44,
    inventSlots: INVENT_SLOTS,
    inventMut: o.mut,
    inventStep: o.step,
    inventNeutral: o.neutral,
    // 0 or absent = bodies do not move; any other value goes to the kernel, which refuses a bad one.
    ...(o.move !== undefined && o.move !== 0 ? { inventMove: o.move } : {}),
    ...o.overrides,
  });
}

/** Founders: a grid of wall spots 16 tiles apart, two core copies per wall tile, no other kind. */
export function foundInvent(cfg: DropGenesConfig): DropGenesKernel {
  const world = new DropGenesKernel(cfg);
  const size = cfg.width;
  const gridN = Math.max(1, Math.floor(size / 16));
  for (let gy = 0; gy < gridN; gy++) {
    for (let gx = 0; gx < gridN; gx++) world.seedDroplet(Math.floor(((gx + 0.5) / gridN) * size), Math.floor(((gy + 0.5) / gridN) * size), 3);
  }
  world.seedGrow(2, [0], 0.125);
  return world;
}

/** Founders as foundInvent, then every founding copy on each plant's columns is handed to that plant's variant. */
export function foundInventPlants(cfg: DropGenesConfig, plants: readonly InventPlant[]): DropGenesKernel {
  const world = foundInvent(cfg);
  const w = cfg.width;
  // Floor, so the middle of an odd width falls where the first side-by-side start put it (w >> 1).
  for (const pl of plants) world.inventRecast(pl.eff, Math.floor(pl.from * w), Math.floor(pl.to * w));
  return world;
}

export function foundInventStart(cfg: DropGenesConfig, start: InventStart = 'founder'): DropGenesKernel {
  if (!INVENT_STARTS.includes(start)) throw new Error(`Unknown start: ${start} (expected ${INVENT_STARTS.join(', ')})`);
  return foundInventPlants(cfg, INVENT_PLANTS[start]);
}

export function inventTracker(world: DropGenesKernel): CompartmentTracker {
  const cfg = world.cfg;
  return new CompartmentTracker(cfg.width, cfg.height, world.p.species, 1, { wallMin: cfg.gateHi, bareMax: cfg.gateLo, completeMin: 1, maxFissionRecords: 0 });
}

export type RGB = readonly [number, number, number];
const BACK = 13;
const PARASITE: RGB = [255, 120, 214];

const FOUNDER: RGB = [150, 150, 150];

/** The colour of a variant by its serial number (0 = the founding variant): hues a golden step apart. */
export function variantColour(id: number): RGB {
  if (id === 0) return FOUNDER;
  const h = (id * 0.61803398875) % 1;
  const l = 0.52 + 0.12 * ((id % 3) - 1);
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    return Math.round(255 * (l - 0.85 * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}

/** Paints both pictures (RGBA, one pixel per tile). */
export function paintInvent(world: DropGenesKernel, form: Uint8ClampedArray | Uint8Array, paint: Uint8ClampedArray | Uint8Array): void {
  const S = world.p.species;
  const colours: RGB[] = [];
  for (let s = 0; s < S; s++) colours.push(variantColour(s >= 2 ? world.inventId[s] : 0));
  for (let i = 0; i < world.nTiles; i++) {
    const level = Math.sqrt(Math.min(1, world.W[i] / DG_SCALE));
    const g = Math.round(BACK + (236 - BACK) * level);
    const o = i * 4;
    form[o] = form[o + 1] = form[o + 2] = g;
    form[o + 3] = 255;
    let all = 0;
    let top = 0;
    let topCount = world.T[i * S];
    for (let s = 0; s < S; s++) {
      const t = world.T[i * S + s];
      all += t;
      if (s >= 2 && t > topCount) {
        top = s;
        topCount = t;
      }
    }
    const c = colours[top];
    const par = all > 0 ? world.T[i * S + 1] / all : 0;
    const shade = Math.max(level, par > 0 ? 0.35 : 0);
    for (let k = 0; k < 3; k++) {
      const tinted = c[k] + (PARASITE[k] - c[k]) * 0.75 * par;
      paint[o + k] = Math.round(BACK + (tinted - BACK) * shade);
    }
    paint[o + 3] = 255;
  }
}

export interface InventKindRow extends DgInventKind {
  /** Compartments holding at least INVENT_CARRY_MIN copies of it. */
  readonly carriers: number;
  /** Compartments in which it has more copies than any other variant. */
  readonly leads: number;
  /** Mean size in tiles of the compartments it leads; 0 when it leads none. */
  readonly leadArea: number;
}

export interface InventReadouts {
  readonly step: number;
  readonly compartments: number;
  /** Mean and largest compartment size in tiles: the plainest numbers for form. */
  readonly meanArea: number;
  readonly maxArea: number;
  /** Parasite copies, and copies of variants other than the founding one, as shares of the copies inside compartments. */
  readonly parasiteShare: number;
  readonly inventedShare: number;
  readonly kinds: readonly InventKindRow[];
  /** Compartments still led by the founding variant, and their mean size in tiles (0 with none). */
  readonly founderLeads: number;
  readonly founderLeadArea: number;
  /** Kinds started since the world began, and copy errors dropped because every slot was taken. */
  readonly made: number;
  readonly blocked: number;
}

/**
 * Reads the world against a census. Call it at the step the census was taken: slots are reused, so an older
 * census read against the current table would credit one variant's compartments to another.
 */
export function inventReadouts(world: DropGenesKernel, census: Census): InventReadouts {
  if (census.step !== world.stepCount) throw new Error(`inventReadouts: the census is of step ${census.step}, the world is at step ${world.stepCount}`);
  const S = world.p.species;
  const comps = census.compartments;
  let inside = 0;
  let par = 0;
  let inv = 0;
  for (const c of comps) {
    for (let s = 0; s < S; s++) inside += c.copies[s];
    par += c.copies[1];
    for (let s = 2; s < S; s++) inv += c.copies[s];
  }
  const cfg = world.cfg;
  const { areas } = labelCompartments(world.W, cfg.width, cfg.height, Math.round(cfg.gateHi * DG_SCALE), 3);
  let sum = 0;
  let max = 0;
  for (let j = 1; j < areas.length; j++) {
    sum += areas[j];
    if (areas[j] > max) max = areas[j];
  }
  const lead = comps.map((c) => {
    let top = 0;
    for (let s = 2; s < S; s++) if (c.copies[s] > c.copies[top]) top = s;
    return top;
  });
  const kinds = world.inventKinds().map((k) => {
    let carriers = 0;
    for (const c of comps) if (c.copies[k.species] >= INVENT_CARRY_MIN) carriers++;
    let leads = 0;
    let area = 0;
    comps.forEach((c, j) => {
      if (lead[j] !== k.species) return;
      leads++;
      area += c.area;
    });
    return { ...k, carriers, leads, leadArea: leads > 0 ? area / leads : 0 };
  });
  let founderArea = 0;
  comps.forEach((c, j) => {
    if (lead[j] === 0) founderArea += c.area;
  });
  return {
    step: world.stepCount,
    compartments: comps.length,
    meanArea: areas.length > 1 ? sum / (areas.length - 1) : 0,
    maxArea: max,
    parasiteShare: inside > 0 ? par / inside : 0,
    inventedShare: inside > 0 ? inv / inside : 0,
    kinds,
    founderLeads: lead.filter((s) => s === 0).length,
    founderLeadArea: lead.some((s) => s === 0) ? founderArea / lead.filter((s) => s === 0).length : 0,
    made: world.inventMade,
    blocked: world.inventBlocked,
  };
}

// ---- messages between the page and its worker -------------------------------------------------------------------

export interface InventFrame {
  readonly form: Uint8ClampedArray;
  readonly paint: Uint8ClampedArray;
  readonly readouts: InventReadouts;
  readonly residual: string;
  readonly fissions: number;
  readonly deaths: number;
}

export type InventToWorker = { readonly type: 'reset'; readonly gen: number; readonly opts: InventOptions } | { readonly type: 'tick'; readonly gen: number; readonly steps: number };
export type InventFromWorker = { readonly type: 'frame'; readonly gen: number; readonly frame: InventFrame } | { readonly type: 'error'; readonly gen: number; readonly message: string };

/** The run a worker steps: a world, its tracker, and the latest census. */
export class InventSession {
  readonly world: DropGenesKernel;
  private readonly tracker: CompartmentTracker;
  /** Readouts of the latest census (every INVENT_CENSUS_EVERY steps); the pictures are of the current step. */
  private readouts: InventReadouts;

  constructor(readonly opts: InventOptions) {
    this.world = foundInventStart(inventConfig(opts), opts.start);
    this.tracker = inventTracker(this.world);
    this.readouts = inventReadouts(this.world, this.tracker.observe(0, this.world.W, this.world.T));
  }

  advance(maxSteps: number, budgetMs = Infinity, now: () => number = () => performance.now()): number {
    const t0 = now();
    let done = 0;
    while (done < maxSteps) {
      this.world.step();
      done++;
      if (this.world.stepCount % INVENT_CENSUS_EVERY === 0) {
        this.readouts = inventReadouts(this.world, this.tracker.observe(this.world.stepCount, this.world.W, this.world.T));
        this.tracker.totals.lifetimes.length = 0;
        this.tracker.totals.absorbedAges.length = 0;
      }
      if (now() - t0 >= budgetMs) break;
    }
    return done;
  }

  frame(): InventFrame {
    const n = this.world.nTiles * 4;
    const form = new Uint8ClampedArray(n);
    const paint = new Uint8ClampedArray(n);
    paintInvent(this.world, form, paint);
    return {
      form,
      paint,
      readouts: this.readouts,
      residual: (this.world.totalMatter() - this.world.initTotalMatter).toString(),
      fissions: this.tracker.totals.fissions,
      deaths: this.tracker.totals.deaths,
    };
  }
}
