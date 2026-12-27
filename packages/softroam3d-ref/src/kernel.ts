/**
 * Soft Roam 3D, Phase A: the CPU reference twin (docs/softroam-2026-11-25/PLAN-3D-WEBGPU.md, rules in CONTRACT-3D.md).
 *
 * Soft Roam's bodies (apps/lab/src/softroam/kernel.ts) in a water column: cells are spheres of diameter D = 1024 units at
 * integer positions, x and z wrap, y runs from the floor (0) to the surface (height tiles). Bodies are the groups joined
 * by mother links and braces; they grow by plan, steer by one heading (yaw and pitch), sink or rise toward the neutral
 * height their `lift` genes set, and eat marine snow that falls from the upper water to the floor.
 *
 * This file is the specification the WGSL twin is ported from, so it keeps three rules everywhere:
 * - Arithmetic is what WGSL i32/u32 can do: `Math.imul` for every product that is not a small constant one, `| 0` and
 *   `>>> 0` on results, `idiv`/`udiv`/`umod` for every division of a value that can be zero or negative, `isqrt32` for
 *   roots. No float touches the dynamics: fractions in the config become integer thresholds once, in `roam3dParams`.
 *   Each product carries a short bound in a comment.
 * - Every stage is a gather from a snapshot or a commutative integer sum (min, max, add), never an update that depends
 *   on the order slots are visited in. Draws are `roamHash(seed, step, key, channel)` keyed on a cell's serial (cid), a
 *   voxel or a tile, never on a slot. Contests are settled by total orders on (hash, cid).
 * - A dead slot is zero in every field, so the digest can hash all `cap` slots as they lie.
 *
 * The step, in stage order (each is a method below that maps onto one GPU pass or a short chain of them):
 *   labelBodies -> bodyStats -> commands -> 4 x (buildHash, mechanicsSubstep) -> buildHash -> eatWater -> eatFloor ->
 *   upkeep -> touch (HUNT) -> flow -> die (+ labelBodies) -> divide -> snow -> fieldsStep (sink, settle, recycle, scent).
 */

import { roam3dDigest } from './digest.ts';
import {
  cos10, iabs, idiv, nearSq, pairHash, R3_D, R3_ONE, R3_SCENT_MAX, R3_U, r3WearThreshold, roamHash, sin10, trilerp10, udiv, umod,
  wrapDelta, wrapPos,
} from './int.ts';
import {
  coarseIndex, fieldIndex, floorIndex, makeFields, R3_CORE_FIELDS, R3_NONE, roam3dDims, superIndex,
  type Roam3dCells, type Roam3dDims, type Roam3dFields, type Roam3dGeometry,
} from './layout.ts';
import { KIND_MOUTH, KIND_PLAIN, KIND_SHELL, PLAN_MODES, PLAN_REST, planEntry, R3_CHASER, R3_GENE_MAX, R3_PLAN_ORDER, R3_PLANS } from './plans.ts';

// ---------------------------------------------------------------------------------------------------------- fields

/** Every cell field, in digest order: the shared core first, then the kernel's own. */
export const CELL_FIELDS = [
  ...R3_CORE_FIELDS,
  /** Sub-unit remainders of the motion, in sixteenths of a unit (-15..15). */
  'remX', 'remY', 'remZ',
  /** The body's turn still to make, in yaw and in pitch (copied into every cell, as yaw and pitch are). */
  'turnYaw', 'turnPitch',
  /** Genes, each in [-512, 512]: chase (toward the scent slope), drive (along the heading), turn (how often), lift (neutral height). */
  'gChase', 'gDrive', 'gTurn', 'gLift',
  /** The cell's plan: 16 entries of 16 bits, two to a word, entry 2k in the low half of word k. */
  'plan0', 'plan1', 'plan2', 'plan3', 'plan4', 'plan5', 'plan6', 'plan7',
  /** Plan state: the mode the cell is in, the mother's mode that made it, the lattice direction it faces (0..3), its lattice place. */
  'mode', 'made', 'orient', 'gx', 'gy',
  /** Founder family (never 0 for a founder), and the step its body was released (founders: the step they were placed). */
  'fam', 'since',
  /** Up to four braces: partner slot or -1, and rest length in units. */
  'brace0', 'brace1', 'brace2', 'brace3', 'braceRest0', 'braceRest1', 'braceRest2', 'braceRest3',
] as const;
export type Roam3dCellField = (typeof CELL_FIELDS)[number];

// ---------------------------------------------------------------------------------------------------------- constants

/** Hash channels. Every draw in the kernel is roamHash(seed, step, key, channel) or pairHash(seed, step, cidA, cidB, channel). */
export const R3_CH = {
  PATCH: 1, COST: 2, TURN: 3, TURN_YAW: 4, HEAD: 5, ORDER: 6, UPKEEP: 7, WEAR: 8, BRACE: 9, TURN_PITCH: 10,
  SETTLE: 11, RECYCLE: 12, EAT_WATER: 13, EAT_FLOOR: 14, PATCH_Y: 15,
  /** + gene index 0..3 (chase, drive, turn, lift): 16 to 19. */
  MUT: 16,
  /** Rounding of the share of a water voxel's food that sinks a layer. */
  SINK: 20,
  /** Where a feeding ground stands for one hold (key: the ground's number). */
  GROUND: 21,
  /** Which way a drifting feeding ground slides (key: the ground's number; step slot 0, so it never turns). */
  GROUND_DIR: 22,
  PLAN: 30, PLAN_NEW: 31, PLAN_FIELD: 32,
  FOUND: 40, FOUND_Y: 41, BITE: 42,
  TOUCH: 50, SIGHT: 60,
  /** + substep: the direction of a pair at zero distance. */
  PAIR: 100,
} as const;

/** Rounds of the body labelling (hook + shortcut), the same on both twins; see `labelBodies` and the contract. */
export const R3_CC_ROUNDS = 24;
/** Largest |turnYaw| and |turnPitch| a step leaves (commands clamps the running turn there). */
export const R3_TURN_MAX = 32000;
/** Highest pitch a body takes, in 1024ths of a turn (about 77 degrees). */
export const R3_PITCH_MAX = 220;
/** A birth spot within this distance of a cell is blocked, as in Soft Roam. */
export const R3_SENSE = 717;
/** Touch reach between cells of different bodies: 1.25 D. */
export const R3_TOUCH_R = R3_D + (R3_D >> 2);
/** Contacts a cell keeps for touch. */
export const R3_TOUCH_CAP = 4;
/** Velocity is only taken off contacts at least this near-touching (three quarters of D, squared). */
export const R3_SHALLOW2 = 768 * 768;
/** A cell's radius: the floor and the surface push a centre nearer than this. */
export const R3_RADIUS = R3_D >> 1;
/** Food in a voxel counted toward its scent, and the scent per unit of it per pass. */
export const R3_SCENT_FOOD_CAP = 1023;
export const R3_SCENT_SCALE = 4;
/** A cell this near its body's neutral height does not pay the swim cost. */
export const R3_LIFT_DEAD = 512;
/**
 * Most matter in the world. Stores, the reservoir and every field amount are compared as i32 on both twins, so the
 * total stays under 2^31. Three products take an amount of matter and are formed as u32: a water voxel's food times the
 * sink share, a store difference times the flow share, and an ask times a place's food in a crowded split. Each must
 * stay under 2^32, which depends on the config, so `roam3dParams` checks them per config.
 */
export const R3_MATTER_MAX = 1 << 30;
/** Serials stay below 2^31 so they compare the same as i32 and u32. */
export const R3_CID_MAX = 0x7fffffff;

/** Lattice steps of the four directions (front, right, back, left as seen from direction 0). */
const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];
/** Lattice offsets (dx, dy, rest length in units) a new kept daughter may be braced to. */
const BRACE_OFFSETS: readonly (readonly [number, number, number])[] = [
  [1, 0, 1024], [-1, 0, 1024], [0, 1, 1024], [0, -1, 1024],
  [1, 1, 1448], [1, -1, 1448], [-1, 1, 1448], [-1, -1, 1448],
  [2, 0, 2048], [-2, 0, 2048], [0, 2, 2048], [0, -2, 2048],
];
const INT_MAX = 0x7fffffff;
/** `remainderRank`'s test for a place that every asker of the bucket asks of (a field voxel of water). */
const EVERY = (): boolean => true;
/** The bucket itself, then the 13 forward neighbours (y, z, x offsets after it in that order): a half shell of the 27. */
const HALF_SHELL = Int8Array.from([
  0, 0, 0,
  0, 0, 1,
  0, 1, -1, 0, 1, 0, 0, 1, 1,
  1, -1, -1, 1, -1, 0, 1, -1, 1, 1, 0, -1, 1, 0, 0, 1, 0, 1, 1, 1, -1, 1, 1, 0, 1, 1, 1,
]);

// ---------------------------------------------------------------------------------------------------------- config

export interface Roam3dConfig extends Roam3dGeometry {
  seed: number;
  /**
   * Total matter, at most R3_MATTER_MAX, and small enough that matter times the sink share in 1024ths, matter times the
   * flow share in 1024ths, and bite times min(matter, cap bite) all stay under 2^32 (at the default sink of 1/32 that is
   * 134,217,727).
   */
  matter: number;
  /** Marine snow: matter in one patch, its radius in field voxels (0 to 4), the steps between patches, and patches at step 0. */
  patchFood: number;
  patchRadius: number;
  patchEvery: number;
  startPatches: number;
  /** Lowest a patch's centre spawns, as a share (0 to 1) of the column's field layers: 0.5 is the upper half. */
  snowFrom: number;
  /** Share (1/1024 to 1) of a water voxel's food that sinks one field layer each step (from the bottom layer, onto the floor). */
  sink: number;
  /** Share (0 to 1/16) of a floor tile's food that goes back to the reservoir each step. */
  recycle: number;
  /** Most a cell asks of its voxel's water (and, near the floor, of its tile) in one step; at most 4 birthStore. */
  bite: number;
  /** A cell holding twice this divides; each half starts with about this much (1 to 256). */
  birthStore: number;
  /** A cell holding less than this dies. */
  minStore: number;
  /** Matter a step through each bare lattice side, and per cell (shares, paid by hashed rounding). */
  leakSide: number;
  leakCell: number;
  /** Matter a step at full thrust; and the extra a step for full vertical thrust away from the body's neutral height. */
  moveCost: number;
  swimCost: number;
  /** Top chance per step that a body takes a new turn (in yaw and pitch at once). */
  turnMax: number;
  /** Chance per gene that a daughter's copy differs, and the size of a change. */
  mut: number;
  mutStep: number;
  /** Chance that a released daughter's plan differs in one place; a kept daughter's is an eighth of it. */
  planMut: number;
  /** Share (1/1024 to 1/8) of the store difference across a mother link that flows each step. */
  flow: number;
  /** Each cell wears out with chance 1/life a step (absent: never). */
  life?: number;
  /**
   * Sheltered wear (contract section 4.8), a whole number 1 to 4; absent is off. Needs `life`. A cell with fewer bare sides
   * wears out less: with q = the wear draw limit and e its bare sides (0 to 4), it wears when its draw is under
   * q >> wearShelter + floor((q - (q >> wearShelter)) * e / 4). A one-cell body (e = 4) wears exactly as before.
   */
  wearShelter?: number;
  /**
   * Feeding grounds (contract section 4.9): both keys or neither; absent is off. With `grounds` (1 to 16) the scheduled
   * snow patches fall on that many field columns instead of anywhere, each patch within one field voxel of its column,
   * and every `groundsHold` steps (1 to 1,000,000) each column moves to a new hashed place. The amount, the timing and
   * the height of a patch are unchanged.
   */
  grounds?: number;
  groundsHold?: number;
  /**
   * Drifting grounds (contract section 4.9): only with `grounds`; absent is off. Every `groundsDrift` steps (1 to
   * 1,000,000) each ground slides one field column along its own fixed direction (+x, -x, +z or -z, drawn once per
   * ground), on top of the place its hold gives it, wrapping round the world.
   */
  groundsDrift?: number;
  /** Scent: passes a step (0 to 16), the share lost per pass as a power of two (1 to 12), how strongly a slope is read (1 to 16). */
  scentIters: number;
  scentDecayShift: number;
  scentGain: number;
  /** Mechanics. */
  substeps: number;
  keep: number;
  kBond: number;
  kBrace: number;
  kRep: number;
  /** Stiffness of the floor and the surface, out of 256. */
  kWall: number;
  vMax: number;
  thrustMax: number;
  /** Buoyancy: the restoring force per unit of height away from neutral, in 1024ths, and its largest value (sixteenths of a unit per substep). */
  lift: number;
  liftMax: number;
  // ---- HUNT (optional; absent from the default config, and with all of them absent no draw of theirs is made)
  /** Cells come in kinds set by the plan (plain, shell, mouth): only plain cells and one-cell bodies eat, only a mouth takes by touch. */
  kinds?: boolean;
  /** Matter a mouth of a body at least twice the other's size takes through each touch per step. Turns on the seal. */
  drain?: number;
  /** With drain: steps a new body is sealed (100 when absent). */
  seal?: number;
  /** Tiles (1 to 8): a mouth of an unsealed body sees the nearest cell it could act on, and its body steers toward it. Needs kinds and drain. */
  sight?: number;
  /** With kinds: share of the bite a lone shell takes (default all) and share of the side upkeep a shell pays (default a quarter). */
  shellBite?: number;
  shellLeak?: number;
  // ---- Controls (optional; absent from the default config, and absent is the default path with no extra draw)
  /** false: no cell ever thrusts (no drive, chase or sealed push, and so no move or swim cost). Absent or true: thrust as usual. */
  thrust?: boolean;
  /**
   * true: a body chases the scent as one piece. Every chasing cell of a body without an aim adds what it would thrust
   * along its own scent slope to the body, and each of them thrusts by the body's mean instead of its own. Absent or
   * false: each cell chases its own slope (the rule-version-2 path, with no extra pass).
   */
  steer?: boolean;
  /**
   * Hunters (super3d scratch line; reference kernel only, the GPU twin refuses it). Needs kinds and drain. A body with
   * at least one mouth is a hunter body: none of its cells eats loose food (a lone mouth does not either), its mouths
   * take by touch only from cells of bodies without a mouth, and the size rule turns from "at least twice the prey" into
   * a window: the prey body has at least half the hunter body's cells and at most `preyHi` times as many.
   */
  hunters?: boolean;
  /** With hunters: the prey body may have up to this many times the hunter body's cells (1 to 1024; default 4). */
  preyHi?: number;
  /** With hunters: a hunter body's cells thrust this many times as hard (1 to 4; default 2). */
  hunterThrust?: number;
  /** With hunters: a hunter body's cell pays one more unit of upkeep every this many steps (1 to 1024; default 8), 0 for none. */
  hunterLeak?: number;
  /**
   * Share (0 to 1) of a dead cell's store that goes to the reservoir (and so falls again as snow) instead of into the
   * water where it died. Absent or 0: all of it stays where the cell died. Reference kernel only.
   */
  corpseOut?: number;
  /**
   * Jaws are heavy (contract section 4.10; reference kernel only). Needs kinds. A mouth is a blunt weight: each substep a
   * mouth cell with e bare lattice sides (0 to 4) keeps (keep - floor(mouthDrag e / 4)) / 256 of its velocity instead of
   * keep / 256, so the cells it is bonded to have to push it. 0 to `keep`; absent or 0 is off. It charges no matter and
   * takes nothing off any thrust: the body pays what it always paid and gets less far for it.
   */
  mouthDrag?: number;
}

/** The Phase A aquarium: 128 x 128 tiles, 32 deep, 8192 cell slots. */
export function defaultRoam3dConfig(): Roam3dConfig {
  return {
    size: 128,
    height: 32,
    cap: 8192,
    seed: 1,
    matter: 600_000,
    patchFood: 3000,
    patchRadius: 2,
    patchEvery: 6,
    startPatches: 40,
    snowFrom: 0.5,
    sink: 1 / 32,
    recycle: 1 / 256,
    bite: 3,
    birthStore: 100,
    minStore: 16,
    leakSide: 1 / 64,
    leakCell: 1 / 256,
    moveCost: 1 / 32,
    swimCost: 1 / 16,
    turnMax: 1 / 64,
    mut: 0.02,
    mutStep: 64,
    planMut: 0.05,
    flow: 1 / 64,
    life: 2000,
    scentIters: 4,
    scentDecayShift: 9,
    scentGain: 8,
    substeps: 4,
    keep: 192,
    kBond: 96,
    kBrace: 64,
    kRep: 256,
    kWall: 64,
    vMax: 1024,
    thrustMax: 240,
    lift: 4,
    liftMax: 48,
  };
}

/**
 * Every integer the step reads that was derived from the config. The GPU twin uploads exactly these as uniforms; the CPU
 * reads nothing else from the config once this is built.
 */
export interface Roam3dParams {
  seed: number;
  matter: number;
  patchFood: number;
  patchRadius: number;
  patchEvery: number;
  /** Lowest field layer a patch centre spawns in. */
  snowLo: number;
  sinkQ10: number;
  recycleQ16: number;
  bite: number;
  birthStore: number;
  minStore: number;
  /** Most a cell holds by eating: 4 birthStore. */
  cap4: number;
  leakSideQ16: number;
  leakCellQ16: number;
  /** A shell's side upkeep: floor(leakSideQ16 * shellLeakQ16 / 65536). Equals leakSideQ16 without kinds. */
  shellSideQ16: number;
  moveCostQ16: number;
  swimCostQ16: number;
  turnMaxQ16: number;
  mutQ16: number;
  mutStep: number;
  planMutQ16: number;
  flowQ10: number;
  /** Wear: a cell dies when its draw (as u32) is below this; 0 is never. */
  wearQ32: number;
  scentIters: number;
  scentDecayShift: number;
  scentGain: number;
  substeps: number;
  keep: number;
  kBond: number;
  kBrace: number;
  kRep: number;
  kWall: number;
  vMax: number;
  thrustMax: number;
  liftK: number;
  liftMax: number;
  pitchMax: number;
  ccRounds: number;
  /** HUNT: 1 when on. */
  kinds: number;
  drain: number;
  seal: number;
  sight: number;
  shellBiteQ16: number;
  /** Plan copy errors pick a field out of this many (3 without kinds, 4 with). */
  planFields: number;
  /** 0 with `thrust: false`: no cell thrusts or pays a move cost. 1 otherwise. */
  thrustOn: number;
  /** 1 with `steer: true`: a body's chasing cells thrust by the body's mean scent chase. 0 otherwise. */
  steerOn: number;
  /** Hunters: 1 on, else 0; preyHi, hunterThrust and hunterLeak are 0 when off. All left out of the key when hunters is 0. */
  hunters: number;
  preyHi: number;
  hunterThrust: number;
  hunterLeak: number;
  /** Share of a dead cell's store sent to the reservoir, Q16 (0 to 65536); left out of the key when 0. */
  corpseOutQ16: number;
  /** Jaws are heavy: what a mouth with four bare sides loses of `keep` (0 is off). Left out of the key when 0. */
  mouthDrag: number;
  /** Sheltered wear shift (1 to 4); 0 is off. `roam3dParamsKey` leaves it out when 0. */
  wearShelter: number;
  /** Feeding grounds: how many (1 to 16; 0 is off) and the steps each stands. After every older key; left out of the key when off. */
  grounds: number;
  groundsHold: number;
  /** Drifting grounds: steps a ground takes to slide one field column (0 is off). The last key; left out of the key when off. */
  groundsDrift: number;
}

function whole(x: unknown, name: string, min: number, max: number): number {
  if (typeof x !== 'number' || !Number.isSafeInteger(x) || x < min || x > max) throw new Error(`softroam3d: invalid ${name}: ${String(x)} (a whole number, ${min} to ${max})`);
  return x;
}

function share(x: unknown, name: string, scale: number, min: number, max: number): number {
  if (typeof x !== 'number' || !Number.isFinite(x) || x < min || x > max) throw new Error(`softroam3d: invalid ${name}: ${String(x)} (${min} to ${max})`);
  return Math.round(x * scale);
}

/**
 * Every key a config may have (the geometry, the core keys, the optional HUNT and control keys), tied to the type: a key
 * added to `Roam3dConfig` must be added here. Anything else is refused, so a misspelt key is not silently ignored.
 * `fieldTiles` is geometry, like size, height and cap: `roam3dDims` reads it and it is no part of `Roam3dParams`.
 */
const CONFIG_KEYS = {
  size: true, height: true, cap: true, fieldTiles: true,
  seed: true, matter: true, patchFood: true, patchRadius: true, patchEvery: true,
  startPatches: true, snowFrom: true, sink: true, recycle: true, bite: true, birthStore: true, minStore: true,
  leakSide: true, leakCell: true, moveCost: true, swimCost: true, turnMax: true, mut: true, mutStep: true, planMut: true,
  flow: true, life: true, wearShelter: true, grounds: true, groundsHold: true, groundsDrift: true, scentIters: true, scentDecayShift: true, scentGain: true, substeps: true, keep: true,
  kBond: true, kBrace: true, kRep: true, kWall: true, vMax: true, thrustMax: true, lift: true, liftMax: true,
  kinds: true, drain: true, seal: true, sight: true, shellBite: true, shellLeak: true, thrust: true, steer: true,
  hunters: true, preyHi: true, hunterThrust: true, hunterLeak: true, corpseOut: true, mouthDrag: true,
} as const satisfies Record<keyof Roam3dConfig, true>;
export const R3_CONFIG_KEYS: readonly (keyof Roam3dConfig)[] = Object.keys(CONFIG_KEYS) as (keyof Roam3dConfig)[];

/** Check a config and turn it into the integers the step reads. Throws on anything out of range, or on an unknown key. */
export function roam3dParams(cfg: Roam3dConfig): Roam3dParams {
  if (typeof cfg !== 'object' || cfg === null) throw new Error('softroam3d: a config is an object');
  for (const k of Object.keys(cfg)) if (!Object.hasOwn(CONFIG_KEYS, k)) throw new Error(`softroam3d: unknown config key ${k}`);
  const d = roam3dDims(cfg);
  whole(cfg.seed, 'seed', 0, 0xffffffff);
  const matter = whole(cfg.matter, 'matter', 1, R3_MATTER_MAX);
  whole(cfg.patchFood, 'patchFood', 1, matter);
  whole(cfg.patchRadius, 'patchRadius', 0, 4);
  whole(cfg.patchEvery, 'patchEvery', 1, 1_000_000);
  whole(cfg.startPatches, 'startPatches', 0, 100_000);
  const snowFrom = share(cfg.snowFrom, 'snowFrom', 1024, 0, 1);
  let snowLo = (snowFrom * d.fy) >> 10;
  if (snowLo > d.fy - 1) snowLo = d.fy - 1;
  const sinkQ10 = share(cfg.sink, 'sink', 1024, 1 / 1024, 1);
  const recycleQ16 = share(cfg.recycle, 'recycle', 65536, 0, 1 / 16);
  const birthStore = whole(cfg.birthStore, 'birthStore', 1, 256);
  const bite = whole(cfg.bite, 'bite', 1, 4 * birthStore);
  const minStore = whole(cfg.minStore, 'minStore', 1, birthStore);
  const leakSideQ16 = share(cfg.leakSide, 'leakSide', 65536, 0, 1);
  const leakCellQ16 = share(cfg.leakCell, 'leakCell', 65536, 0, 1);
  const moveCostQ16 = share(cfg.moveCost, 'moveCost', 65536, 0, 1);
  const swimCostQ16 = share(cfg.swimCost, 'swimCost', 65536, 0, 1);
  const turnMaxQ16 = share(cfg.turnMax, 'turnMax', 65536, 0, 1);
  const mutQ16 = share(cfg.mut, 'mut', 65536, 0, 1);
  const mutStep = whole(cfg.mutStep, 'mutStep', 1, 2 * R3_GENE_MAX);
  const planMutQ16 = share(cfg.planMut, 'planMut', 65536, 0, 1);
  const flowQ10 = share(cfg.flow, 'flow', 1024, 1 / 1024, 1 / 8);
  // The three u32 products that take an amount of matter, at their largest, formed here once in doubles (each factor is
  // a whole number under 2^31, so the double product is exact):
  // - sink: a water voxel holds at most `matter`, times sinkQ10;
  // - flow: a store difference is at most `matter`, times flowQ10;
  // - a crowded split: an ask (at most `bite`) times the place's food, formed only when the food is under the asks, and
  //   the asks of one place are at most cap bite.
  const U32_MAX = 0xffffffff;
  const tooMuch = (what: string, per: number): never => {
    throw new Error(`softroam3d: invalid matter: ${matter} (${what} must stay under 2^32: at most ${Math.floor(U32_MAX / per)} here)`);
  };
  if (matter * sinkQ10 > U32_MAX) tooMuch(`matter times the sink share, ${sinkQ10}/1024,`, sinkQ10);
  if (matter * flowQ10 > U32_MAX) tooMuch(`matter times the flow share, ${flowQ10}/1024,`, flowQ10);
  if (bite * Math.min(matter, d.cap * bite) > U32_MAX) tooMuch(`matter times the bite, ${bite}, with cap ${d.cap}`, bite);
  if (cfg.wearShelter !== undefined && cfg.life === undefined) throw new Error('softroam3d: wearShelter needs life');
  const wearShelter = cfg.wearShelter === undefined ? 0 : whole(cfg.wearShelter, 'wearShelter', 1, 4);
  if ((cfg.grounds === undefined) !== (cfg.groundsHold === undefined)) throw new Error('softroam3d: grounds and groundsHold go together');
  const grounds = cfg.grounds === undefined ? 0 : whole(cfg.grounds, 'grounds', 1, 16);
  const groundsHold = cfg.groundsHold === undefined ? 0 : whole(cfg.groundsHold, 'groundsHold', 1, 1_000_000);
  if (cfg.groundsDrift !== undefined && cfg.grounds === undefined) throw new Error('softroam3d: groundsDrift needs grounds and groundsHold');
  const groundsDrift = cfg.groundsDrift === undefined ? 0 : whole(cfg.groundsDrift, 'groundsDrift', 1, 1_000_000);
  const wearQ32 = cfg.life === undefined ? 0 : Math.floor(0x100000000 / whole(cfg.life, 'life', 2, 1 << 30));
  const scentIters = whole(cfg.scentIters, 'scentIters', 0, 16);
  const scentDecayShift = whole(cfg.scentDecayShift, 'scentDecayShift', 1, 12);
  const scentGain = whole(cfg.scentGain, 'scentGain', 1, 16);
  const substeps = whole(cfg.substeps, 'substeps', 1, 8);
  const keep = whole(cfg.keep, 'keep', 0, 255);
  const kBond = whole(cfg.kBond, 'kBond', 0, 1024);
  const kBrace = whole(cfg.kBrace, 'kBrace', 0, 1024);
  const kRep = whole(cfg.kRep, 'kRep', 0, 1024);
  const kWall = whole(cfg.kWall, 'kWall', 0, 1024);
  const vMax = whole(cfg.vMax, 'vMax', 1, 2048);
  const thrustMax = whole(cfg.thrustMax, 'thrustMax', 0, 1024);
  const liftK = whole(cfg.lift, 'lift', 0, 1024);
  const liftMax = whole(cfg.liftMax, 'liftMax', 0, 1024);
  const mouthDrag = cfg.mouthDrag === undefined ? 0 : whole(cfg.mouthDrag, 'mouthDrag', 0, keep);
  // Explicit Euler with this damping is stable while (stiffness on one cell) / 16 < 2 (1 + keep / 256); a sphere can press
  // 12 others. A dragging mouth keeps the least, so its keep is the one tested.
  const stiff = (2 * (4 * kBond + 4 * kBrace + 12 * kRep)) / 256;
  if (stiff / 16 >= 2 * (1 + (keep - mouthDrag) / 256)) throw new Error(`softroam3d: springs too stiff for keep ${keep - mouthDrag}`);
  // HUNT, and the controls.
  for (const k of ['kinds', 'thrust', 'steer', 'hunters'] as const) if (cfg[k] !== undefined && typeof cfg[k] !== 'boolean') throw new Error(`softroam3d: ${k} is true or false`);
  const kinds = cfg.kinds === true ? 1 : 0;
  // kinds: false (or absent) is the core path (contract section 4.7). drain and seal do not need kinds (engulf); the rest do.
  for (const k of ['sight', 'shellBite', 'shellLeak'] as const) {
    if (cfg[k] !== undefined && kinds === 0) throw new Error(`softroam3d: ${k} needs kinds: true`);
  }
  if (cfg.seal !== undefined && cfg.drain === undefined) throw new Error('softroam3d: seal needs drain');
  const drain = cfg.drain === undefined ? 0 : whole(cfg.drain, 'drain', 1, 1 << 16);
  // Only an absent seal takes the default; null (or any other non-number) is refused by `whole`, and 0 turns it off.
  const seal = drain > 0 ? whole(cfg.seal === undefined ? 100 : cfg.seal, 'seal', 0, 1_000_000) : 0;
  if (cfg.sight !== undefined && (kinds === 0 || drain === 0)) throw new Error('softroam3d: sight needs kinds and drain');
  const sight = cfg.sight === undefined ? 0 : whole(cfg.sight, 'sight', 1, 8);
  const shellBiteQ16 = cfg.shellBite === undefined ? 65536 : share(cfg.shellBite, 'shellBite', 65536, 0, 1);
  const hunters = cfg.hunters === true ? 1 : 0;
  if (hunters === 1 && (kinds === 0 || drain === 0)) throw new Error('softroam3d: hunters needs kinds and drain');
  for (const k of ['preyHi', 'hunterThrust', 'hunterLeak'] as const) {
    if (cfg[k] !== undefined && hunters === 0) throw new Error(`softroam3d: ${k} needs hunters: true`);
  }
  const preyHi = hunters === 0 ? 0 : cfg.preyHi === undefined ? 4 : whole(cfg.preyHi, 'preyHi', 1, 1024);
  const hunterThrust = hunters === 0 ? 0 : cfg.hunterThrust === undefined ? 2 : whole(cfg.hunterThrust, 'hunterThrust', 1, 4);
  const hunterLeak = hunters === 0 ? 0 : cfg.hunterLeak === undefined ? 8 : whole(cfg.hunterLeak, 'hunterLeak', 0, 1024);
  const corpseOutQ16 = cfg.corpseOut === undefined ? 0 : share(cfg.corpseOut, 'corpseOut', 65536, 0, 1);
  if (mouthDrag > 0 && kinds === 0) throw new Error('softroam3d: mouthDrag needs kinds: true');
  const shellLeakQ16 = kinds === 0 ? 65536 : cfg.shellLeak === undefined ? 16384 : share(cfg.shellLeak, 'shellLeak', 65536, 0, 1);
  // leakSideQ16 <= 65536 and shellLeakQ16 <= 65536: the product is at most 2^32, so it is formed here once, in doubles.
  const shellSideQ16 = Math.floor((leakSideQ16 * shellLeakQ16) / 65536);
  return {
    seed: cfg.seed >>> 0, matter, patchFood: cfg.patchFood, patchRadius: cfg.patchRadius, patchEvery: cfg.patchEvery, snowLo,
    sinkQ10, recycleQ16: recycleQ16 > 65535 ? 65535 : recycleQ16, bite, birthStore, minStore, cap4: 4 * birthStore,
    leakSideQ16, leakCellQ16, shellSideQ16, moveCostQ16, swimCostQ16, turnMaxQ16, mutQ16, mutStep, planMutQ16, flowQ10,
    wearQ32, scentIters, scentDecayShift, scentGain, substeps, keep, kBond, kBrace, kRep, kWall, vMax, thrustMax, liftK,
    liftMax, pitchMax: R3_PITCH_MAX, ccRounds: R3_CC_ROUNDS, kinds, drain, seal, sight, shellBiteQ16, planFields: kinds ? 4 : 3,
    thrustOn: cfg.thrust === false ? 0 : 1, steerOn: cfg.steer === true ? 1 : 0, hunters, preyHi, hunterThrust, hunterLeak, corpseOutQ16, mouthDrag, wearShelter, grounds, groundsHold, groundsDrift,
  };
}

/**
 * The params as one string, in the fixed key order of `Roam3dParams` as `roam3dParams` builds it: a snapshot carries it,
 * and `restore` refuses a snapshot made under other params (other rules, or another seed, step differently).
 */
export function roam3dParamsKey(p: Readonly<Roam3dParams>): string {
  // steerOn, wearShelter, grounds with groundsHold, groundsDrift and mouthDrag are left out when off, so a config without them keeps
  // the key it always had (a snapshot made before `steer` existed, rule version 2 as first published, still restores).
  const off = (k: string, v: number): boolean =>
    (k === 'steerOn' && v === 0) || (k === 'wearShelter' && v === 0) || ((k === 'grounds' || k === 'groundsHold') && p.grounds === 0) ||
    (k === 'groundsDrift' && v === 0) || (k === 'mouthDrag' && v === 0) ||
    ((k === 'hunters' || k === 'preyHi' || k === 'hunterThrust' || k === 'hunterLeak') && p.hunters === 0) || (k === 'corpseOutQ16' && v === 0);
  return Object.entries(p).filter(([k, v]) => !off(k, v)).map(([k, v]) => `${k}=${v}`).join(',');
}

/**
 * The widest `gap` founding hands `r3Spaced`: floor(sqrt(2^31)). Up to it the gap's square is under 2^31, and so is the
 * square of any magnitude under the gap, so the sum of two is under 2^32.
 */
export const R3_GAP_MAX = 46340;

/**
 * Whether a horizontal delta (any i32 pair) is at least `gap` long (`gap` at most R3_GAP_MAX = 46340), in u32-exact
 * steps: an axis at or past the gap decides it before anything is squared, and otherwise both magnitudes are under the
 * gap, so each square is under 2^31 and the two sum under 2^32. Founding spaces its founders with it.
 */
export function r3Spaced(dx: number, dz: number, gap: number): boolean {
  const ax = iabs(dx), az = iabs(dz);
  if (ax >= gap || az >= gap) return true;
  return ((Math.imul(ax, ax) + Math.imul(az, az)) >>> 0) >= (Math.imul(gap, gap) >>> 0);
}

/** Throws when the config is not one the kernel can run. */
export function validateRoam3dConfig(cfg: Roam3dConfig): void {
  roam3dParams(cfg);
}

// ---------------------------------------------------------------------------------------------------------- founders

export interface Roam3dFounder {
  /** Position in units (x and z are wrapped; y must be within the column). */
  x: number;
  y: number;
  z: number;
  chase: number;
  drive: number;
  turn: number;
  lift: number;
  /** 16 plan entries (planEntry); kind bits are dropped without `kinds`. */
  plan: readonly number[];
  /** Founder family, 1 to 65535. */
  family: number;
  /** Store paid from the reservoir (default 2 birthStore - 1). */
  store?: number;
}

/** A whole state, as `snapshot` makes it and `restore` takes it. */
export interface Roam3dSnapshot {
  /** The geometry and the params (`roam3dParamsKey`) it was made under. */
  size: number;
  height: number;
  cap: number;
  /**
   * The side of a field voxel in tiles, when it is not 2. Absent reads as 2, and `snapshot` leaves it out at 2, so a
   * snapshot of a 2-tile world has exactly the keys it always had. The digest covers array lengths, not geometry, so
   * this is what ties `fields.waterFood` and `fields.scent` to their grid.
   */
  fieldTiles?: 2 | 4 | 8;
  paramsKey: string;
  step: number;
  nextCid: number;
  reservoir: number;
  cells: Roam3dCells;
  fields: Roam3dFields;
}

export interface Roam3dCensus {
  step: number;
  cells: number;
  bodies: number;
  largest: number;
  singles: number;
  floorFood: number;
  waterFood: number;
  held: number;
  reservoir: number;
  residual: number;
  /** Live cells with y above two tiles, and their share of the live cells (0 with none). */
  offFloor: number;
  offFloorShare: number;
  /** Mean height of live cells, in tiles. */
  meanY: number;
  /** Mean genes of live cells. */
  chase: number;
  drive: number;
  turn: number;
  lift: number;
  shells: number;
  mouths: number;
  /** Cumulative counts. */
  divisions: number;
  releases: number;
  deaths: number;
  worn: number;
  patches: number;
  drained: number;
  /** HUNT, as of the last commands stage: bodies steering by an aim. */
  aiming: number;
  /** Rounds the last labelling took, and labellings that ended without converging (must stay 0). */
  ccRounds: number;
  ccUnconverged: number;
}

// ---------------------------------------------------------------------------------------------------------- small pure helpers

/** The 10-bit angle (0..1023) nearest the direction of (x, y); 0 for the zero vector. Soft Roam's softRoamAngle, in 32-bit integers. */
export function angle10(x: number, y: number): number {
  x |= 0;
  y |= 0;
  if (x === 0 && y === 0) return 0;
  // Halve until both are at most 16383, so every product below stays under 2^29.
  while (x > 16383 || x < -16383 || y > 16383 || y < -16383) { x = idiv(x, 2); y = idiv(y, 2); }
  if (x === 0 && y === 0) return 0;
  let q = 0;
  while (!(x > 0 && y >= 0)) { const t = y; y = -x; x = t; q++; }
  let lo = 0;
  let hi = 256;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    // sin(mid) * x >= cos(mid) * y, each product at most 2^14 * 2^14.
    if (Math.imul(sin10(mid), x) >= Math.imul(sin10(256 - mid), y)) hi = mid;
    else lo = mid + 1;
  }
  let k = lo;
  if (lo > 0) {
    const bx = sin10(256 - lo) + sin10(257 - lo);
    const by = sin10(lo) + sin10(lo - 1);
    // bx, by at most 2^15, x, y at most 2^14: each product under 2^29, the difference under 2^30.
    if ((Math.imul(bx, y) - Math.imul(by, x)) < 0) k = lo - 1;
  }
  return (q * 256 + k) & 1023;
}

/** Pitch (-256..256, then held to R3_PITCH_MAX) of a direction with horizontal length h >= 0 and vertical part v. */
export function pitchOf(h: number, v: number): number {
  let a = angle10(h, v);
  if (a >= 512) a -= 1024;
  return a > R3_PITCH_MAX ? R3_PITCH_MAX : a < -R3_PITCH_MAX ? -R3_PITCH_MAX : a;
}

const clampI = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/**
 * The right shift that brings every component of (x, y, z) to magnitude at most 16382, however large (any i32): then
 * `v >> s` (which rounds toward minus infinity) is within R3_MAX_DELTA = 16383 too, so `nearSq` of the shifted vector
 * never refuses it. Used before taking a unit vector of a world delta or of a per-body sum. (int.ts's `stretchShift`
 * shifts magnitudes and so stops at 16383; this one leaves room for a signed shift's rounding.)
 */
export function shiftFor(x: number, y: number, z: number): number {
  let m = x < 0 ? -x : x;
  const ay = y < 0 ? -y : y;
  const az = z < 0 ? -z : z;
  if (ay > m) m = ay;
  if (az > m) m = az;
  m = m >>> 0;
  let sh = 0;
  while ((m >>> sh) > 16382) sh++;
  return sh;
}

/**
 * Under this floored length a unit vector, a spring direction or the birth perpendicular takes its length at 64 times
 * the scale (CONTRACT-3D.md section 1, "Short vectors"). At 128 or more the floored length is short by under 1/128.
 */
export const R3_SHORT = 128;

/**
 * The Q14 unit vector of any i32 delta (dx, dy, dz) into out[0..2], or false (out untouched) at zero. s = shiftFor(d),
 * l = isqrt(|d >> s|^2). At l >= R3_SHORT, out = (d >> s) * 16384 / l, as before rule version 2: each shifted component
 * is at most 16382, times 2^14 under 2^28. At 0 < l < 128 (then s = 0 and each component is under 128 in magnitude) the
 * length is taken at 64 times the scale, as the contact normal does: out = (64 d) * 16384 / isqrt(4096 |d|^2), with
 * 4096 |d|^2 < 2^26 and |64 d| * 2^14 < 2^27. Either way the unit is never more than 1/128 too long (the scaled root is at
 * least 128 for |d|^2 >= 4; at |d|^2 = 1, 2, 3 the excess is 0, 0.57% and 0.77%) and each component is cut toward zero.
 */
export function unitQ14(dx: number, dy: number, dz: number, out: Int32Array): boolean {
  const sh = shiftFor(dx, dy, dz);
  const sx = dx >> sh, sy = dy >> sh, sz = dz >> sh;
  const n = nearSq(sx, sy, sz);
  const l = isqrtFast(n);
  if (l === 0) return false;
  if (l < R3_SHORT) {
    const l64 = isqrtFast(n << 12);
    out[0] = idiv(Math.imul(sx << 6, R3_ONE), l64);
    out[1] = idiv(Math.imul(sy << 6, R3_ONE), l64);
    out[2] = idiv(Math.imul(sz << 6, R3_ONE), l64);
    return true;
  }
  out[0] = idiv(Math.imul(sx, R3_ONE), l);
  out[1] = idiv(Math.imul(sy, R3_ONE), l);
  out[2] = idiv(Math.imul(sz, R3_ONE), l);
  return true;
}

/**
 * floor(sqrt(n)) for a u32 n, bit-identical to isqrt32, by the double square root (CPU only; the WGSL twin runs isqrt32).
 * Exact: n is a double exactly, the square root is correctly rounded and monotone, so it is at least r = isqrt32(n); and
 * sqrt(n) <= sqrt((r + 1)^2 - 1) < (r + 1) - 1 / (2 (r + 1)), at least 2^-17 short of r + 1 <= 2^16, far more than the
 * rounding error there (2^-37), so it stays below r + 1. Tested at every k^2 - 1, k^2 for k up to 2^16 and on draws.
 */
export function isqrtFast(n: number): number {
  return Math.floor(Math.sqrt(n >>> 0));
}

/**
 * floor(s / 12) for 0 <= s < 2^24 (a scent stencil sum: 12 values of at most R3_SCENT_MAX): floor(floor(s / 4) / 3), the
 * last as floor(n ceil(2^23 / 3) / 2^23), whose error n / (3 2^23) stays under the 1/3 margin for n < 2^23. The product is
 * under 2^45, exact in a double, and the division is by a power of two. Tested against s / 12 for every s below 2^24.
 * CPU only; a WGSL port divides by 12u.
 */
export function div12(s: number): number {
  return ((s >>> 2) * 2796203 / 8388608) >>> 0;
}

/**
 * The cell arrays as one object literal, so the engine gives the record a fixed shape (a record built key by key is several
 * times slower to read in the hot loops). Same keys and order as CELL_FIELDS.
 */
function makeKernelCells(cap: number): Roam3dCells {
  const n = (): Int32Array => new Int32Array(cap);
  const c = {
    alive: n(),
    cid: n(),
    x: n(),
    y: n(),
    z: n(),
    vx: n(),
    vy: n(),
    vz: n(),
    store: n(),
    kind: n(),
    mother: n(),
    root: n(),
    yaw: n(),
    pitch: n(),
    remX: n(),
    remY: n(),
    remZ: n(),
    turnYaw: n(),
    turnPitch: n(),
    gChase: n(),
    gDrive: n(),
    gTurn: n(),
    gLift: n(),
    plan0: n(),
    plan1: n(),
    plan2: n(),
    plan3: n(),
    plan4: n(),
    plan5: n(),
    plan6: n(),
    plan7: n(),
    mode: n(),
    made: n(),
    orient: n(),
    gx: n(),
    gy: n(),
    fam: n(),
    since: n(),
    brace0: n(),
    brace1: n(),
    brace2: n(),
    brace3: n(),
    braceRest0: n(),
    braceRest1: n(),
    braceRest2: n(),
    braceRest3: n(),
  };
  const keys = Object.keys(c);
  if (keys.length !== CELL_FIELDS.length || keys.some((k, i) => k !== CELL_FIELDS[i])) throw new Error('softroam3d: cell literal out of step with CELL_FIELDS');
  return c as unknown as Roam3dCells;
}

// ---------------------------------------------------------------------------------------------------------- the world

export class Roam3dWorld {
  readonly cfg: Readonly<Roam3dConfig>;
  readonly params: Readonly<Roam3dParams>;
  readonly dims: Roam3dDims;
  /** `roam3dParamsKey(params)`, which a snapshot carries. */
  readonly paramsKey: string;
  /** log2 of the coarse grid's x and z counts (bucket index = (vy * cz + vz) * cx + vx). */
  private readonly cxShift: number;
  private readonly czShift: number;
  step = 0;
  nextCid = 1;
  reservoir: number;
  readonly cells: Roam3dCells;
  readonly fields: Roam3dFields;
  /** The brace partner, brace rest and plan arrays, by index. */
  private readonly BR: Int32Array[];
  private readonly RS: Int32Array[];
  private readonly PL: Int32Array[];

  // Counters (not part of the state the digest covers: nothing in the dynamics reads them).
  divisions = 0;
  releases = 0;
  deaths = 0;
  worn = 0;
  patches = 0;
  drained = 0;
  aiming = 0;
  lastCcRounds = 0;
  ccUnconverged = 0;

  /**
   * Lawfield probe (docs/builder-game-brainstorm-2026-12-26.md): an optional refuge mask set by the host, one byte per
   * field voxel (index (vy * fz + vz) * fx + vx). A cell standing in a marked voxel cannot be acted on by touch or sight.
   * Not a config key and not in the snapshot or digest; null (the default) leaves every step exactly as it was. CPU
   * reference only: the GPU twin has no such mask.
   */
  refuge: Uint8Array | null = null;

  // Live slots in ascending cid order (derived from the cells: `restore` rebuilds it).
  private order: Int32Array;
  private liveN = 0;
  // Spatial hash: bucket = coarse voxel; cells of a bucket in ascending cid.
  /** Bucket b holds bCells[bBeg[b] .. bBeg[b] + bCnt[b]); bCnt is 0 for an empty bucket (bBeg is then stale). */
  private readonly bBeg: Int32Array;
  private readonly bCnt: Int32Array;
  /** The occupied buckets of the last build, and how many; and each live cell's bucket. */
  private readonly bOcc: Int32Array;
  private bOccN = 0;
  private readonly bucketOf: Int32Array;
  private readonly bCells: Int32Array;
  private readonly superOcc: Uint8Array;
  // Labels.
  private lab: Int32Array;
  private labNext: Int32Array;
  private readonly minCid: Int32Array;
  private readonly rootOf: Int32Array;
  // Per-body scratch, indexed by root slot.
  private readonly bSize: Int32Array;
  private readonly bTurnSum: Int32Array;
  private readonly bLiftSum: Int32Array;
  private readonly bHome: Int32Array;
  private readonly bYaw: Int32Array;
  private readonly bPitch: Int32Array;
  private readonly bTurnYaw: Int32Array;
  private readonly bTurnPitch: Int32Array;
  private readonly bTx: Int32Array;
  private readonly bTy: Int32Array;
  private readonly bTz: Int32Array;
  private readonly bPush: Uint8Array;
  /** steer: per body, the sum of its slope-chasing cells' chase thrusts and their count. */
  private readonly bCx: Int32Array;
  private readonly bCy: Int32Array;
  private readonly bCz: Int32Array;
  private readonly bCn: Int32Array;
  /** hunters: per body, how many of its cells are mouths (a hunter body has at least one). */
  private readonly bMouth: Int32Array;
  private readonly bNx: Int32Array;
  private readonly bNy: Int32Array;
  private readonly bNz: Int32Array;
  private readonly bNc: Int32Array;
  private readonly bSx: Int32Array;
  private readonly bSy: Int32Array;
  private readonly bSz: Int32Array;
  private readonly bSc: Int32Array;
  /** Unit (Q14) of the summed pressing normal per body (thrust and shallow sets), and whether the body is boxed in (1) or not (0), -1 without contacts. */
  private readonly bNu: Int32Array;
  private readonly bSu: Int32Array;
  private readonly bAimT: Int32Array;
  private readonly bAimS: Int32Array;
  private readonly bAimD2: Int32Array;
  private readonly bAimH: Int32Array;
  // Per-cell scratch.
  private readonly tX: Int32Array;
  private readonly tY: Int32Array;
  private readonly tZ: Int32Array;
  private readonly fX: Int32Array;
  private readonly fY: Int32Array;
  private readonly fZ: Int32Array;
  private readonly deep: Uint8Array;
  /** mouthDrag: what each live cell loses of `keep` this step (0 for all but mouths). Written in the first substep, only with the key on. */
  private readonly drag: Uint8Array;
  private readonly ask: Int32Array;
  private readonly got: Int32Array;
  private readonly snap: Int32Array;
  private readonly dying: Uint8Array;
  /** Bare sides each live cell had in this step's upkeep, kept for die (sheltered wear only). Scratch: no part of the state. */
  private readonly expo: Uint8Array;
  private readonly backMode: Int32Array;
  private readonly prevRoot: Int32Array;
  private readonly firstD: Int32Array;
  private readonly sel: Int32Array;
  private readonly selH: Uint32Array;
  private readonly takers: Int32Array;
  private readonly gain: Int32Array;
  /** Links each cell gives along in flow. */
  private readonly flowOut: Int32Array;
  // Division scratch.
  private readonly viable: Uint8Array;
  private readonly spotX: Int32Array;
  private readonly spotY: Int32Array;
  private readonly spotZ: Int32Array;
  private readonly prio: Uint32Array;
  private readonly dirD: Int32Array;
  // Field voxel and tile scratch.
  private readonly voxAsk: Uint32Array;
  private readonly voxGot: Uint32Array;
  private readonly tileAsk: Uint32Array;
  private readonly tileGot: Uint32Array;
  private readonly down: Uint32Array;
  private readonly source: Uint32Array;
  private scentNext: Uint32Array;

  constructor(cfg: Roam3dConfig) {
    this.params = Object.freeze(roam3dParams(cfg));
    this.paramsKey = roam3dParamsKey(this.params);
    this.cfg = Object.freeze({ ...cfg });
    const d = (this.dims = roam3dDims(cfg));
    const cap = d.cap;
    this.cxShift = Math.log2(d.cx);
    this.czShift = Math.log2(d.cz);
    this.cells = makeKernelCells(cap);
    const cc = this.cells;
    this.BR = [cc.brace0, cc.brace1, cc.brace2, cc.brace3];
    this.RS = [cc.braceRest0, cc.braceRest1, cc.braceRest2, cc.braceRest3];
    this.PL = [cc.plan0, cc.plan1, cc.plan2, cc.plan3, cc.plan4, cc.plan5, cc.plan6, cc.plan7];
    this.fields = makeFields(d);
    this.reservoir = this.params.matter;
    this.order = new Int32Array(cap);
    this.bBeg = new Int32Array(d.coarseCount);
    this.bCnt = new Int32Array(d.coarseCount);
    this.bOcc = new Int32Array(cap);
    this.bucketOf = new Int32Array(cap);
    this.bCells = new Int32Array(cap);
    this.superOcc = new Uint8Array(d.superCount);
    this.lab = new Int32Array(cap);
    this.labNext = new Int32Array(cap);
    this.minCid = new Int32Array(cap);
    this.rootOf = new Int32Array(cap);
    const i32 = (): Int32Array => new Int32Array(cap);
    this.bSize = i32(); this.bTurnSum = i32(); this.bLiftSum = i32(); this.bHome = i32();
    this.bYaw = i32(); this.bPitch = i32(); this.bTurnYaw = i32(); this.bTurnPitch = i32();
    this.bTx = i32(); this.bTy = i32(); this.bTz = i32(); this.bPush = new Uint8Array(cap);
    this.bCx = i32(); this.bCy = i32(); this.bCz = i32(); this.bCn = i32(); this.bMouth = i32();
    this.bNx = i32(); this.bNy = i32(); this.bNz = i32(); this.bNc = i32();
    this.bSx = i32(); this.bSy = i32(); this.bSz = i32(); this.bSc = i32();
    this.bNu = new Int32Array(cap * 4); this.bSu = new Int32Array(cap * 4);
    this.bAimT = i32(); this.bAimS = i32(); this.bAimD2 = i32(); this.bAimH = i32();
    this.tX = i32(); this.tY = i32(); this.tZ = i32();
    this.fX = i32(); this.fY = i32(); this.fZ = i32();
    this.deep = new Uint8Array(cap);
    this.drag = new Uint8Array(cap);
    this.ask = i32(); this.got = i32(); this.snap = i32();
    this.dying = new Uint8Array(cap); this.expo = new Uint8Array(cap); this.backMode = i32(); this.prevRoot = i32(); this.firstD = i32();
    this.sel = new Int32Array(cap * R3_TOUCH_CAP); this.selH = new Uint32Array(cap * R3_TOUCH_CAP);
    this.takers = i32(); this.gain = i32(); this.flowOut = i32();
    this.viable = new Uint8Array(cap); this.spotX = i32(); this.spotY = i32(); this.spotZ = i32();
    this.prio = new Uint32Array(cap); this.dirD = i32();
    this.voxAsk = new Uint32Array(d.fieldCount); this.voxGot = new Uint32Array(d.fieldCount);
    this.tileAsk = new Uint32Array(d.floorCount); this.tileGot = new Uint32Array(d.floorCount);
    this.down = new Uint32Array(d.fieldCount);
    this.source = new Uint32Array(d.fieldCount);
    this.scentNext = new Uint32Array(d.fieldCount);
    const P = this.params;
    for (let k = 0; k < cfg.startPatches && this.reservoir >= P.patchFood; k++) {
      this.dropPatch(roamHash(P.seed, 0, k, R3_CH.FOUND), roamHash(P.seed, 0, k, R3_CH.FOUND_Y), P.patchFood);
    }
    if (P.scentIters > 0) this.relaxScent();
  }

  // ------------------------------------------------------------------------------------------------------ founding

  /**
   * Place founders, paid from the reservoir. The founders are first put in a canonical order (by x, then z, then y, then
   * the rest of the spec), so the serials they get do not depend on the order they are handed over in; a founder within
   * R3_SENSE of a cell already placed (or of an earlier founder of this call) is refused. `slots` (by input index) puts
   * founder i in that free slot instead of the lowest free one. Returns the slot of each founder by input index, -1 for
   * one refused (too near, no slot, no matter).
   */
  found(founders: readonly Roam3dFounder[], slots?: readonly number[]): number[] {
    const P = this.params;
    const d = this.dims;
    const c = this.cells;
    const specs = founders.map((f, i) => {
      whole(f.x, 'founder x', -(1 << 28), 1 << 28);
      whole(f.z, 'founder z', -(1 << 28), 1 << 28);
      whole(f.y, 'founder y', 0, d.spanY);
      for (const g of [f.chase, f.drive, f.turn, f.lift]) whole(g, 'gene', -R3_GENE_MAX, R3_GENE_MAX);
      whole(f.family, 'family', 1, 0xffff);
      if (f.plan.length !== PLAN_MODES) throw new Error(`softroam3d: a plan has ${PLAN_MODES} modes`);
      // Every index 0..15 is read and checked (a hole in a sparse array is undefined and refused; `map` would skip it).
      const plan = Array.from({ length: PLAN_MODES }, (_, k) => {
        const e = f.plan[k];
        whole(e, 'plan entry', 0, 0x3fff);
        if ((e & 15) > PLAN_REST) throw new Error(`softroam3d: invalid act ${e & 15}`);
        if (((e >>> 12) & 3) > KIND_MOUTH) throw new Error(`softroam3d: invalid kind ${(e >>> 12) & 3}`);
        return P.kinds ? e : e & 0xfff;
      });
      // A store the caller gives must be one the world could hold; the default (2 birthStore - 1, at least minStore as
      // minStore <= birthStore) is left to the reservoir test below, so a world too poor for it refuses the founder (-1).
      const store = f.store === undefined ? 2 * P.birthStore - 1 : whole(f.store, 'store', P.minStore, P.matter);
      const slot = slots === undefined ? -1 : whole(slots[i], 'slot', 0, d.cap - 1);
      return { i, x: wrapPos(f.x, d.spanXZ), y: f.y, z: wrapPos(f.z, d.spanXZ), genes: [f.chase, f.drive, f.turn, f.lift], plan, family: f.family, store, slot };
    });
    const key = (s: (typeof specs)[number]): number[] => [s.x, s.z, s.y, ...s.genes, ...s.plan, s.family, s.store];
    specs.sort((a, b) => {
      const ka = key(a);
      const kb = key(b);
      for (let k = 0; k < ka.length; k++) if (ka[k] !== kb[k]) return ka[k] - kb[k];
      return a.i - b.i;
    });
    const out = new Array<number>(founders.length).fill(-1);
    // Cells by coarse voxel (a cell within R3_SENSE of a spot is in the 27 voxels around it).
    const byVox = new Map<number, number[]>();
    const add = (slot: number): void => {
      const v = coarseIndex(d, c.x[slot], c.y[slot], c.z[slot]);
      const l = byVox.get(v);
      if (l) l.push(slot); else byVox.set(v, [slot]);
    };
    for (let q = 0; q < this.liveN; q++) add(this.order[q]);
    let nextFree = 0;
    for (const s of specs) {
      if (this.reservoir < s.store || this.nextCid > R3_CID_MAX) continue;
      let near = false;
      const bx = this.bucketX(s.x), by = this.bucketY(s.y), bz = this.bucketZ(s.z);
      for (let oy = -1; oy <= 1 && !near; oy++) {
        const yy = by + oy;
        if (yy < 0 || yy >= d.cy) continue;
        for (let oz = -1; oz <= 1 && !near; oz++) for (let ox = -1; ox <= 1 && !near; ox++) {
          const l = byVox.get((yy * d.cz + ((bz + oz) & (d.cz - 1))) * d.cx + ((bx + ox) & (d.cx - 1)));
          if (!l) continue;
          for (const o of l) {
            if (nearSq(wrapDelta(s.x, c.x[o], d.spanXZ), s.y - c.y[o], wrapDelta(s.z, c.z[o], d.spanXZ)) < R3_SENSE * R3_SENSE) { near = true; break; }
          }
        }
      }
      if (near) continue;
      let slot = s.slot;
      if (slot >= 0) {
        if (c.alive[slot]) throw new Error(`softroam3d: slot ${slot} is taken`);
      } else {
        while (nextFree < d.cap && c.alive[nextFree]) nextFree++;
        if (nextFree === d.cap) continue;
        slot = nextFree;
      }
      const cid = this.nextCid++;
      const h = roamHash(P.seed, this.step, cid, R3_CH.HEAD);
      this.clearSlot(slot);
      c.alive[slot] = 1;
      c.cid[slot] = cid;
      c.x[slot] = s.x;
      c.y[slot] = s.y;
      c.z[slot] = s.z;
      c.store[slot] = s.store;
      c.mother[slot] = R3_NONE;
      c.root[slot] = slot;
      c.yaw[slot] = h & 1023;
      c.orient[slot] = (h >>> 10) & 3;
      c.gChase[slot] = s.genes[0];
      c.gDrive[slot] = s.genes[1];
      c.gTurn[slot] = s.genes[2];
      c.gLift[slot] = s.genes[3];
      for (let k = 0; k < 8; k++) this.PL[k][slot] = (s.plan[2 * k] | (s.plan[2 * k + 1] << 16)) | 0;
      c.fam[slot] = s.family;
      c.since[slot] = this.step;
      for (let k = 0; k < 4; k++) this.BR[k][slot] = R3_NONE;
      this.reservoir -= s.store;
      this.order[this.liveN++] = slot;
      out[s.i] = slot;
      add(slot);
    }
    return out;
  }

  // ------------------------------------------------------------------------------------------------------ helpers

  /** Zero every field of a slot. */
  private clearSlot(s: number): void {
    const c = this.cells;
    for (const f of CELL_FIELDS) c[f][s] = 0;
  }

  /**
   * Entry `m` of the plan of cell `s`. `m` is a mode, 0..15 in any state `checkRoam3dState` accepts; it is masked to 4
   * bits anyway (as the WGSL twin does), so no input can index past the eight plan words.
   */
  private planAt(s: number, m: number): number {
    m &= 15;
    const w = this.PL[m >> 1][s];
    return (m & 1) === 0 ? w & 0xffff : (w >>> 16) & 0xffff;
  }

  private sealed(s: number): boolean {
    const P = this.params;
    return P.drain > 0 && ((this.step - this.cells.since[this.cells.root[s]]) >>> 0) < P.seal;
  }

  private hasBrace(a: number, b: number): boolean {
    const br = this.BR;
    return br[0][a] === b || br[1][a] === b || br[2][a] === b || br[3][a] === b;
  }

  /** Bucket coordinates of a position (y held inside the column). */
  private bucketX(x: number): number { return (x >> 11) & (this.dims.cx - 1); }
  private bucketZ(z: number): number { return (z >> 11) & (this.dims.cz - 1); }
  private bucketY(y: number): number {
    const v = y >> 11;
    return v < 0 ? 0 : v > this.dims.cy - 1 ? this.dims.cy - 1 : v;
  }

  /**
   * Call `fn` for every live cell in the (2r+1)^3 buckets around the bucket of (x, y, z). Layers above the surface and below
   * the floor are skipped, not clamped, so no bucket is visited twice (r is at most 2 and the grid is at least 8 buckets wide).
   */
  private around(x: number, y: number, z: number, r: number, fn: (o: number) => void): void {
    const d = this.dims;
    const bx = this.bucketX(x);
    const by = this.bucketY(y);
    const bz = this.bucketZ(z);
    const mx = d.cx - 1;
    const mz = d.cz - 1;
    const bb = this.bBeg, bn = this.bCnt;
    const bc = this.bCells;
    const alive = this.cells.alive;
    for (let oy = -r; oy <= r; oy++) {
      const yy = by + oy;
      if (yy < 0 || yy >= d.cy) continue;
      for (let oz = -r; oz <= r; oz++) {
        const row = (yy * d.cz + ((bz + oz) & mz)) * d.cx;
        for (let ox = -r; ox <= r; ox++) {
          const b = row + ((bx + ox) & mx);
          const n = bn[b];
          if (n === 0) continue;
          for (let i = bb[b], e = i + n; i < e; i++) {
            const o = bc[i];
            if (alive[o] !== 0) fn(o);
          }
        }
      }
    }
  }

  // ------------------------------------------------------------------------------------------------------ stage: buildHash

  /**
   * Counting sort of the live cells by coarse voxel, stable over the cid order, so each bucket is a contiguous run in
   * ascending cid; and the super-voxel occupancy mask. Rebuilt before each substep and before life.
   */
  buildHash(): void {
    const d = this.dims;
    const c = this.cells;
    const bn = this.bCnt, bb = this.bBeg, occ = this.bOcc, bof = this.bucketOf;
    for (let k = 0; k < this.bOccN; k++) bn[occ[k]] = 0;
    const ord = this.order;
    const N = this.liveN;
    let no = 0;
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      const b = coarseIndex(d, c.x[s], c.y[s], c.z[s]);
      bof[s] = b;
      if (bn[b]++ === 0) occ[no++] = b;
    }
    this.bOccN = no;
    // Runs are laid out in the order buckets were first met; only contiguity matters (each run is in ascending cid).
    let at = 0;
    for (let k = 0; k < no; k++) { const b = occ[k]; bb[b] = at; at += bn[b]; bn[b] = 0; }
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      const b = bof[s];
      this.bCells[bb[b] + bn[b]++] = s;
    }
    if (this.params.sight > 0) {
      const so = this.superOcc;
      so.fill(0);
      for (let q = 0; q < N; q++) {
        const s = ord[q];
        so[superIndex(d, c.x[s], c.y[s], c.z[s])] = 1;
      }
    }
  }

  // ------------------------------------------------------------------------------------------------------ stage: labelBodies

  /**
   * Bodies: the connected groups over mother links and braces. Labels are slots, min-label hooking with shortcutting
   * (FastSV): each round reads the labels of the round before and writes `min` into the next, so a round is a pure function
   * of the round before (the same on any thread order); at most R3_CC_ROUNDS rounds, and a round that changes nothing ends it
   * early (the rest would change nothing). Then each body's canonical root is the slot of its lowest cid, found by a min of
   * cids keyed on the label: `root` of every cell is that slot.
   */
  labelBodies(): void {
    const c = this.cells;
    const ord = this.order;
    const N = this.liveN;
    let f = this.lab;
    let g = this.labNext;
    for (let q = 0; q < N; q++) { const s = ord[q]; f[s] = s; }
    const mother = c.mother;
    const br = this.BR;
    let rounds = 0;
    let changed = true;
    while (changed && rounds < R3_CC_ROUNDS) {
      rounds++;
      for (let q = 0; q < N; q++) { const s = ord[q]; g[s] = f[s]; }
      for (let q = 0; q < N; q++) {
        const u = ord[q];
        const fu = f[u];
        const gu = f[fu];
        // Shortcut: u's label moves to its grandparent.
        if (gu < g[u]) g[u] = gu;
        for (let k = 0; k < 5; k++) {
          const v = k === 0 ? mother[u] : br[k - 1][u];
          if (v < 0) continue;
          const gv = f[f[v]];
          // Hook u's grandparent onto v's grandparent and the reverse, and u onto v's grandparent and the reverse.
          if (gv < g[gu]) g[gu] = gv;
          if (gu < g[gv]) g[gv] = gu;
          if (gv < g[u]) g[u] = gv;
          if (gu < g[v]) g[v] = gu;
        }
      }
      changed = false;
      for (let q = 0; q < N; q++) { const s = ord[q]; if (g[s] !== f[s]) { changed = true; break; } }
      const t = f; f = g; g = t;
    }
    this.lab = f;
    this.labNext = g;
    this.lastCcRounds = rounds;
    if (!this.componentsConverged()) this.ccUnconverged++;
    const mc = this.minCid;
    for (let q = 0; q < N; q++) mc[ord[q]] = INT_MAX;
    for (let q = 0; q < N; q++) { const s = ord[q]; const l = f[s]; if (c.cid[s] < mc[l]) mc[l] = c.cid[s]; }
    for (let q = 0; q < N; q++) { const s = ord[q]; const l = f[s]; if (c.cid[s] === mc[l]) this.rootOf[l] = s; }
    for (let q = 0; q < N; q++) { const s = ord[q]; c.root[s] = this.rootOf[f[s]]; }
  }

  /** True when the labels of the last labelling are final: every link joins equal labels and every label is its own. */
  componentsConverged(): boolean {
    const c = this.cells;
    const f = this.lab;
    for (let q = 0; q < this.liveN; q++) {
      const u = this.order[q];
      if (f[f[u]] !== f[u]) return false;
      const m = c.mother[u];
      if (m >= 0 && f[m] !== f[u]) return false;
      for (const b of this.BR) { const v = b[u]; if (v >= 0 && f[v] !== f[u]) return false; }
    }
    return true;
  }

  // ------------------------------------------------------------------------------------------------------ stage: bodyStats

  /** Per-body sums keyed by root: size, turn genes, lift genes; and the neutral height from the mean lift. */
  bodyStats(): void {
    const c = this.cells;
    const ord = this.order;
    const N = this.liveN;
    const hunt = this.params.hunters !== 0;
    for (let q = 0; q < N; q++) { const s = ord[q]; this.bSize[s] = 0; this.bTurnSum[s] = 0; this.bLiftSum[s] = 0; this.bMouth[s] = 0; }
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      const r = c.root[s];
      this.bSize[r]++;
      if (hunt && c.kind[s] === KIND_MOUTH) this.bMouth[r]++;
      // Each term at most 1024 and at most 2^17 cells: at most 2^27.
      this.bTurnSum[r] += c.gTurn[s] + R3_GENE_MAX;
      this.bLiftSum[r] += c.gLift[s] + R3_GENE_MAX;
    }
    const spanY = this.dims.spanY;
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      if (c.root[s] !== s) continue;
      // Mean lift 0..1024 times spanY (at most 2^19): at most 2^29.
      this.bHome[s] = Math.imul(udiv(this.bLiftSum[s], this.bSize[s]), spanY) >> 10;
    }
  }

  // ------------------------------------------------------------------------------------------------------ scent reads

  /**
   * Trilinear scent at a position, from field voxel centres (x, z wrap; y held to the column). A field voxel is
   * 2^FS units on a side (FS = fieldShift: 11, 12 or 13): the position is taken back half a voxel, its voxel is the top
   * bits and its weight the next 10 bits (0..1023) whatever the voxel's size. At fieldTiles 2 these are the constants
   * 1024, 11, 2047 and 1.
   */
  private scentAt(px: number, py: number, pz: number): number {
    const d = this.dims;
    const s = this.fields.scent;
    const FS = d.fieldShift, F = d.fieldLog;
    const half = 1 << (FS - 1), low = (1 << FS) - 1;
    const qx = (px - half) | 0;
    const qy = (py - half) | 0;
    const qz = (pz - half) | 0;
    const mx = d.fx - 1;
    const mz = d.fz - 1;
    const ix0 = (qx >> FS) & mx;
    const ix1 = (ix0 + 1) & mx;
    const iz0 = (qz >> FS) & mz;
    const iz1 = (iz0 + 1) & mz;
    const iyr = qy >> FS;
    const iy0 = clampI(iyr, 0, d.fy - 1);
    const iy1 = clampI(iyr + 1, 0, d.fy - 1);
    const wx = (qx & low) >> F;
    const wy = (qy & low) >> F;
    const wz = (qz & low) >> F;
    const a = (iy: number, iz: number, ix: number): number => s[(iy * d.fz + iz) * d.fx + ix];
    // trilerp10 names corners c[z][y][x].
    return trilerp10(
      a(iy0, iz0, ix0), a(iy0, iz0, ix1), a(iy1, iz0, ix0), a(iy1, iz0, ix1),
      a(iy0, iz1, ix0), a(iy0, iz1, ix1), a(iy1, iz1, ix0), a(iy1, iz1, ix1),
      wx, wy, wz,
    );
  }

  /** One component of the scent slope, in [-1024, 1024]: (e - w) gain 1024 / (e + w + 1), held to the full 1024 at or past 1/gain. */
  private slope1(e: number, w: number): number {
    const sx = e + w + 1; // at most 2^21 + 1
    const ex = Math.imul(e - w, this.params.scentGain); // |e - w| < 2^20, gain <= 16: under 2^24
    if (ex >= sx) return 1024;
    if (ex <= -sx) return -1024;
    return idiv(Math.imul(ex, 1024), sx); // |ex| < sx <= 2^21: the product is under 2^31
  }

  // ------------------------------------------------------------------------------------------------------ stage: commands

  /**
   * Commands, once a step from the state as it starts: (HUNT) each seeing mouth finds the nearest cell it could act on and
   * each body takes one aim; each body's root works out the body's heading (a hashed turn, or a turn toward the aim) and
   * every cell copies it; every cell works out its thrust (drive along the heading, chase along the scent slope or toward
   * the aim), pays its move and swim cost up front to the reservoir (or does not thrust when it cannot pay), and the body
   * sums its cells' thrusts (for the contact test in mechanics).
   */
  commands(): void {
    const P = this.params;
    const c = this.cells;
    const d = this.dims;
    const ord = this.order;
    const N = this.liveN;
    const t = this.step;
    const seed = P.seed;
    const reach = 1 << d.fieldShift;
    if (P.sight > 0) this.findAims();
    else for (let q = 0; q < N; q++) this.bAimT[ord[q]] = -1;
    this.aiming = 0;
    // Bodies.
    for (let q = 0; q < N; q++) {
      const r = ord[q];
      if (c.root[r] !== r) continue;
      let yaw = c.yaw[r];
      let pitch = c.pitch[r];
      let ty = c.turnYaw[r];
      let tp = c.turnPitch[r];
      if (this.sealed(r)) { ty = 0; tp = 0; }
      else if (this.bAimT[r] >= 0) {
        this.aiming++;
        const a = this.bAimS[r];
        const b = this.bAimT[r];
        const dx = wrapDelta(c.x[b], c.x[a], d.spanXZ);
        const dy = (c.y[b] - c.y[a]) | 0;
        const dz = wrapDelta(c.z[b], c.z[a], d.spanXZ);
        if (dx !== 0 || dy !== 0 || dz !== 0) {
          ty = ((angle10(dx, dz) - yaw + 512) & 1023) - 512;
          // |dx|, |dz| <= sight * 1024 <= 8192: the squares sum under 2^27.
          tp = pitchOf(isqrtFast((Math.imul(dx, dx) + Math.imul(dz, dz)) >>> 0), dy) - pitch;
        } else { ty = 0; tp = 0; }
      } else {
        // Mean turn gene 0..1024 times turnMaxQ16 (at most 65536): under 2^27.
        const turnQ16 = Math.imul(udiv(this.bTurnSum[r], this.bSize[r]), P.turnMaxQ16) >>> 10;
        if ((roamHash(seed, t, c.cid[r], R3_CH.TURN) & 0xffff) < turnQ16) {
          ty = clampI(ty + umod(roamHash(seed, t, c.cid[r], R3_CH.TURN_YAW), 513) - 256, -R3_TURN_MAX, R3_TURN_MAX);
          tp = clampI(tp + umod(roamHash(seed, t, c.cid[r], R3_CH.TURN_PITCH), 257) - 128, -R3_TURN_MAX, R3_TURN_MAX);
        }
      }
      const sy = clampI(ty, -16, 16);
      yaw = (yaw + sy) & 1023;
      ty -= sy;
      const sp = clampI(tp, -16, 16);
      let np = pitch + sp;
      tp -= sp;
      if (np > P.pitchMax) { np = P.pitchMax; tp = 0; }
      else if (np < -P.pitchMax) { np = -P.pitchMax; tp = 0; }
      pitch = np;
      this.bYaw[r] = yaw;
      this.bPitch[r] = pitch;
      this.bTurnYaw[r] = ty;
      this.bTurnPitch[r] = tp;
      this.bTx[r] = 0; this.bTy[r] = 0; this.bTz[r] = 0; this.bPush[r] = 0;
      this.bCx[r] = 0; this.bCy[r] = 0; this.bCz[r] = 0; this.bCn[r] = 0;
    }
    // steer: each body sums the scent chase of its cells that would chase their own slope (thrusting, unsealed, a chase
    // gene, no aim). Each term is at most 1024 per axis and a body has at most 2^17 cells (the cap): the sums stay under 2^28.
    if (P.steerOn !== 0 && P.thrustOn !== 0) {
      for (let q = 0; q < N; q++) {
        const s = ord[q];
        const r = c.root[s];
        const chase = c.gChase[s];
        if (chase === 0 || this.bAimT[r] >= 0 || this.sealed(s)) continue;
        const px = c.x[s], py = c.y[s], pz = c.z[s];
        const gx = this.slope1(this.scentAt(px + reach, py, pz), this.scentAt(px - reach, py, pz));
        const gy = this.slope1(this.scentAt(px, py + reach, pz), this.scentAt(px, py - reach, pz));
        const gz = this.slope1(this.scentAt(px, py, pz + reach), this.scentAt(px, py, pz - reach));
        this.bCx[r] += idiv(Math.imul(chase, gx), 512);
        this.bCy[r] += idiv(Math.imul(chase, gy), 512);
        this.bCz[r] += idiv(Math.imul(chase, gz), 512);
        this.bCn[r] += 1;
      }
    }
    // Cells.
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      const r = c.root[s];
      const yaw = this.bYaw[r];
      const pitch = this.bPitch[r];
      c.yaw[s] = yaw;
      c.pitch[s] = pitch;
      c.turnYaw[s] = this.bTurnYaw[r];
      c.turnPitch[s] = this.bTurnPitch[r];
      const cp = cos10(pitch);
      // Q14 times Q14 shifted back: within 2^14.
      const hx = Math.imul(cos10(yaw), cp) >> 14;
      const hy = sin10(pitch);
      const hz = Math.imul(sin10(yaw), cp) >> 14;
      let ux: number, uy: number, uz: number;
      if (P.thrustOn === 0) {
        ux = 0; uy = 0; uz = 0;
      } else if (this.sealed(s)) {
        ux = idiv(hx, 16); uy = idiv(hy, 16); uz = idiv(hz, 16);
      } else {
        const drive = c.gDrive[s];
        const chase = c.gChase[s];
        // |drive| <= 512 times 2^14: 2^23.
        ux = idiv(Math.imul(drive, hx), 8192);
        uy = idiv(Math.imul(drive, hy), 8192);
        uz = idiv(Math.imul(drive, hz), 8192);
        if (chase !== 0) {
          const tg = this.bAimT[r];
          if (tg >= 0) {
            // With an aim, every chase cell of the body steers toward the target from where it is, by the size of its gene.
            const dx = wrapDelta(c.x[tg], c.x[s], d.spanXZ);
            const dy = (c.y[tg] - c.y[s]) | 0;
            const dz = wrapDelta(c.z[tg], c.z[s], d.spanXZ);
            {
              const m = chase < 0 ? -chase : chase;
              // The unit by unitQ14 (shifted within 16382 per axis, short deltas at 64 times the scale); nothing at zero.
              const v = this.aimU;
              if (unitQ14(dx, dy, dz, v)) {
                ux += idiv(Math.imul(m, v[0]), 8192);
                uy += idiv(Math.imul(m, v[1]), 8192);
                uz += idiv(Math.imul(m, v[2]), 8192);
              }
            }
          } else if (P.steerOn !== 0) {
            // The body's mean chase (this cell is one of the bCn, so the count is at least 1).
            const n = this.bCn[r];
            ux += idiv(this.bCx[r], n);
            uy += idiv(this.bCy[r], n);
            uz += idiv(this.bCz[r], n);
          } else {
            const px = c.x[s], py = c.y[s], pz = c.z[s];
            // The slope is read one field voxel either side (2048 units at fieldTiles 2).
            const gx = this.slope1(this.scentAt(px + reach, py, pz), this.scentAt(px - reach, py, pz));
            const gy = this.slope1(this.scentAt(px, py + reach, pz), this.scentAt(px, py - reach, pz));
            const gz = this.slope1(this.scentAt(px, py, pz + reach), this.scentAt(px, py, pz - reach));
            // |chase| <= 512 times 1024: 2^19.
            ux += idiv(Math.imul(chase, gx), 512);
            uy += idiv(Math.imul(chase, gy), 512);
            uz += idiv(Math.imul(chase, gz), 512);
          }
        }
        // Each component is at most about 2048: the squares sum under 2^24.
        const mag2 = (Math.imul(ux, ux) + Math.imul(uy, uy) + Math.imul(uz, uz)) >>> 0;
        if (mag2 > 1024 * 1024) {
          const mag = isqrtFast(mag2);
          ux = idiv(Math.imul(ux, 1024), mag);
          uy = idiv(Math.imul(uy, 1024), mag);
          uz = idiv(Math.imul(uz, 1024), mag);
        }
      }
      let mag = isqrtFast((Math.imul(ux, ux) + Math.imul(uy, uy) + Math.imul(uz, uz)) >>> 0);
      if (mag > 1024) mag = 1024;
      let owe = Math.imul(P.moveCostQ16, mag) >>> 10; // 2^16 * 2^10
      const away = this.bHome[r] - c.y[s];
      if ((uy > 0 && away < -R3_LIFT_DEAD) || (uy < 0 && away > R3_LIFT_DEAD)) {
        const ay = uy < 0 ? -uy : uy;
        owe += Math.imul(P.swimCostQ16, ay > 1024 ? 1024 : ay) >>> 10;
      }
      if (owe > 0) {
        const pay = (owe >>> 16) + ((roamHash(seed, t, c.cid[s], R3_CH.COST) & 0xffff) < (owe & 0xffff) ? 1 : 0);
        if (pay > c.store[s]) { ux = 0; uy = 0; uz = 0; }
        else if (pay > 0) { c.store[s] -= pay; this.reservoir += pay; }
      }
      this.tX[s] = ux;
      this.tY[s] = uy;
      this.tZ[s] = uz;
      // At most 1024 a cell and 2^17 cells: the sums stay within 2^27.
      this.bTx[r] += ux;
      this.bTy[r] += uy;
      this.bTz[r] += uz;
      if (ux !== 0 || uy !== 0 || uz !== 0) this.bPush[r] = 1;
    }
    // The body's thrust, shifted so each component is at most R3_MAX_DELTA (only its direction is read).
    for (let q = 0; q < N; q++) {
      const r = ord[q];
      if (c.root[r] !== r) continue;
      const sh = shiftFor(this.bTx[r], this.bTy[r], this.bTz[r]);
      this.bTx[r] >>= sh; this.bTy[r] >>= sh; this.bTz[r] >>= sh;
    }
  }

  /** The field voxel a cell stands in (x and z wrap, y held to the column), for the refuge mask. */
  private voxelOfCell(s: number): number {
    const d = this.dims, c = this.cells, FS = d.fieldShift;
    const vx = (c.x[s] >> FS) & (d.fx - 1);
    const vz = (c.z[s] >> FS) & (d.fz - 1);
    const vy = clampI(c.y[s] >> FS, 0, d.fy - 1);
    return (vy * d.fz + vz) * d.fx + vx;
  }

  /** Whether cell x could act on cell y by touch (HUNT). */
  private canAct(x: number, y: number): boolean {
    const c = this.cells;
    const rx = c.root[x];
    const ry = c.root[y];
    if (rx === ry) return false;
    if (this.refuge !== null && this.refuge[this.voxelOfCell(y)] !== 0) return false;
    if (this.sealed(x) || this.sealed(y)) return false;
    if (this.params.hunters !== 0) {
      // A window instead of "twice the prey": half the hunter's cells up to preyHi times as many (at most 2^17 times 2^10).
      if (c.kind[x] !== KIND_MOUTH || c.kind[y] === KIND_SHELL || this.bMouth[ry] > 0) return false;
      const sx = this.bSize[rx], sy = this.bSize[ry];
      return 2 * sy >= sx && sy <= Math.imul(sx, this.params.preyHi);
    }
    if (this.bSize[rx] < 2 * this.bSize[ry]) return false;
    if (this.params.kinds) {
      if (c.kind[x] !== KIND_MOUTH) return false;
      if (c.kind[y] === KIND_SHELL) return false;
    }
    return true;
  }

  /**
   * HUNT sight: every mouth with a chase gene in an unsealed body looks, through the occupied super voxels within `sight`
   * tiles, for the nearest cell it could act on (by squared distance, then the pair draw, then the target's cid); each body's
   * aim is the least of its mouths' finds by (squared distance, pair draw, target cid, mouth cid). Needs a hash of the
   * positions as the step starts.
   */
  private findAims(): void {
    const P = this.params;
    const c = this.cells;
    const d = this.dims;
    const ord = this.order;
    const N = this.liveN;
    const seed = P.seed;
    const t = this.step;
    this.buildHash();
    for (let q = 0; q < N; q++) { const s = ord[q]; this.bAimT[s] = -1; }
    const lim = P.sight * R3_U;
    const lim2 = Math.imul(lim, lim);
    const rs = (lim + 4095) >> 12;
    const msx = d.sx - 1, msz = d.sz - 1;
    const bb = this.bBeg, bn = this.bCnt;
    const bc = this.bCells;
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      if (c.kind[s] !== KIND_MOUTH || c.gChase[s] === 0 || this.sealed(s)) continue;
      const px = c.x[s], py = c.y[s], pz = c.z[s];
      let best = -1, bestD2 = 0, bestH = 0;
      const sx0 = (px >> 12) & msx;
      const sz0 = (pz >> 12) & msz;
      const sy0 = clampI(py >> 12, 0, d.sy - 1);
      for (let oy = -rs; oy <= rs; oy++) {
        const yy = sy0 + oy;
        if (yy < 0 || yy >= d.sy) continue;
        for (let oz = -rs; oz <= rs; oz++) {
          const zz = (sz0 + oz) & msz;
          for (let ox = -rs; ox <= rs; ox++) {
            const xx = (sx0 + ox) & msx;
            if (this.superOcc[(yy * d.sz + zz) * d.sx + xx] === 0) continue;
            // The 2 x 2 x 2 coarse buckets of this super voxel.
            for (let k = 0; k < 8; k++) {
              const b = ((2 * yy + (k >> 2)) * d.cz + 2 * zz + ((k >> 1) & 1)) * d.cx + 2 * xx + (k & 1);
              for (let i = bb[b], e = i + bn[b]; i < e; i++) {
                const o = bc[i];
                if (o === s) continue;
                const dx = wrapDelta(c.x[o], px, d.spanXZ);
                const dy = (c.y[o] - py) | 0;
                const dz = wrapDelta(c.z[o], pz, d.spanXZ);
                const d2 = nearSq(dx, dy, dz);
                if (d2 > lim2) continue;
                if (!this.canAct(s, o)) continue;
                const h = pairHash(seed, t, c.cid[s], c.cid[o], R3_CH.SIGHT);
                if (best < 0 || d2 < bestD2 || (d2 === bestD2 && (h < bestH || (h === bestH && c.cid[o] < c.cid[best])))) {
                  best = o; bestD2 = d2; bestH = h;
                }
              }
            }
          }
        }
      }
      if (best < 0) continue;
      const r = c.root[s];
      const cur = this.bAimT[r];
      const take = cur < 0 || bestD2 < this.bAimD2[r] || (bestD2 === this.bAimD2[r] && (bestH < (this.bAimH[r] >>> 0)
        || (bestH === (this.bAimH[r] >>> 0) && (c.cid[best] < c.cid[cur] || (best === cur && c.cid[s] < c.cid[this.bAimS[r]])))));
      if (take) { this.bAimT[r] = best; this.bAimS[r] = s; this.bAimD2[r] = bestD2; this.bAimH[r] = bestH | 0; }
    }
  }

  // ------------------------------------------------------------------------------------------------------ stage: mechanicsSubstep

  /**
   * Add the spring between a and b (rest length, stiffness) to a and, opposite, to b. The delta is capped at 4 L per axis.
   * The cap multiplies by 4096, and one delta would wrap there: |dy| = 2^19, a bond from the floor to the surface of a
   * 512-tile column (x and z deltas are at most 2^18). That delta is halved first, which keeps its direction; no world
   * under 512 tall can reach it.
   */
  private spring(a: number, b: number, rest: number, k: number, sub: number): void {
    const c = this.cells;
    const d = this.dims;
    let dx = wrapDelta(c.x[b], c.x[a], d.spanXZ);
    let dy = (c.y[b] - c.y[a]) | 0;
    let dz = wrapDelta(c.z[b], c.z[a], d.spanXZ);
    let big = dx < 0 ? -dx : dx;
    const ay = dy < 0 ? -dy : dy;
    const az = dz < 0 ? -dz : dz;
    if (ay > big) big = ay;
    if (az > big) big = az;
    if (big >= 0x80000) { dx = idiv(dx, 2); dy = idiv(dy, 2); dz = idiv(dz, 2); big >>>= 1; }
    if (big > 4096) {
      // Past four bond lengths the stretch is capped, keeping its direction: |delta| < 2^19 times 4096 is under 2^31.
      dx = idiv(Math.imul(dx, 4096), big);
      dy = idiv(Math.imul(dy, 4096), big);
      dz = idiv(Math.imul(dz, 4096), big);
    }
    const dd = isqrtFast(nearSq(dx, dy, dz));
    this.applySpring(a, b, dx, dy, dz, dd, rest, k, sub);
  }

  /** The force of one spring of rest length `rest` between a and b at delta (a to b) and length dd; equal and opposite. */
  private applySpring(a: number, b: number, dx: number, dy: number, dz: number, dd: number, rest: number, k: number, sub: number): void {
    const c = this.cells;
    let nx: number, ny: number, nz: number;
    if (dd === 0) {
      // Coincident: a direction from the pair draw; the cell with the lower cid is pushed the opposite way to it.
      const h = pairHash(this.params.seed, this.step, c.cid[a], c.cid[b], R3_CH.PAIR + sub);
      const yaw = h & 1023;
      const pitch = umod(h >>> 10, 2 * R3_PITCH_MAX + 1) - R3_PITCH_MAX;
      const cp = cos10(pitch);
      const flip = c.cid[a] < c.cid[b] ? 1 : -1;
      // rest <= 4096 times a Q14 component: 2^26.
      nx = idiv(Math.imul(-rest * flip, Math.imul(cos10(yaw), cp) >> 14), R3_ONE);
      ny = idiv(Math.imul(-rest * flip, sin10(pitch)), R3_ONE);
      nz = idiv(Math.imul(-rest * flip, Math.imul(sin10(yaw), cp) >> 14), R3_ONE);
    } else if (dd < R3_SHORT) {
      // A short delta (dd = floor(|d|) < 128, so each component is under 128 and |d|^2 < 2^14): the direction's length is
      // taken at 64 times the scale, as unitQ14 does. 4096 |d|^2 < 2^26; |dd - rest| <= 2^12 times |64 d| < 2^13: 2^25.
      const l64 = isqrtFast((Math.imul(dx, dx) + Math.imul(dy, dy) + Math.imul(dz, dz)) << 12);
      nx = idiv(Math.imul(dd - rest, dx << 6), l64);
      ny = idiv(Math.imul(dd - rest, dy << 6), l64);
      nz = idiv(Math.imul(dd - rest, dz << 6), l64);
    } else {
      // |dd - rest| <= 2^13 and |delta| <= 2^12: 2^25.
      nx = idiv(Math.imul(dd - rest, dx), dd);
      ny = idiv(Math.imul(dd - rest, dy), dd);
      nz = idiv(Math.imul(dd - rest, dz), dd);
    }
    const f = idiv(Math.imul(nx, k), 256);
    const g = idiv(Math.imul(ny, k), 256);
    const h = idiv(Math.imul(nz, k), 256);
    this.fX[a] += f; this.fY[a] += g; this.fZ[a] += h;
    this.fX[b] -= f; this.fY[b] -= g; this.fZ[b] -= h;
  }

  /** The unit (Q14) of a summed normal, into out[o..o+2], and out[o+3] = 1 when the contacts cancel (boxed in), else 0. */
  private unitOf(nx: number, ny: number, nz: number, count: number, out: Int32Array, o: number): void {
    const sh = shiftFor(nx, ny, nz);
    const sx = nx >> sh, sy = ny >> sh, sz = nz >> sh;
    const l = isqrtFast(nearSq(sx, sy, sz));
    // A body pressed on from opposite sides has normals that cancel: when the sum's length (l << sh) is under a quarter of
    // the contacts' count (each normal counts 1024 here), the body is boxed in. As l < ceil(count 256 / 2^sh), with count
    // held to 2^21 so count * 256 <= 2^29 (and l << sh is never formed).
    const lim = ((Math.imul(count > 0x200000 ? 0x200000 : count, 256) + (1 << sh) - 1) >>> sh);
    if (l === 0 || l < lim) { out[o] = 0; out[o + 1] = 0; out[o + 2] = 0; out[o + 3] = 1; return; }
    // Each shifted component is at most R3_MAX_DELTA: times 2^14 is under 2^28.
    out[o] = idiv(Math.imul(sx, R3_ONE), l);
    out[o + 1] = idiv(Math.imul(sy, R3_ONE), l);
    out[o + 2] = idiv(Math.imul(sz, R3_ONE), l);
    out[o + 3] = 0;
  }

  /**
   * One mechanics substep, from a snapshot of positions and velocities (every force is summed before any cell moves):
   * bond and brace springs; soft-sphere repulsion between cells closer than D that are not linked; for pairs of different
   * bodies, the contact normal, summed per body when it presses against the body's thrust (and, for near-touching contacts,
   * separately); then each cell's thrust and velocity lose what presses along its body's summed normal, buoyancy pulls it
   * toward its body's neutral height, the floor and surface push it, and it moves with a per-axis remainder.
   */
  mechanicsSubstep(sub: number): void {
    this.buildHash();
    if (sub === 0 && this.params.mouthDrag > 0) this.mechDrag();
    this.mechClear();
    this.mechSprings(sub);
    this.mechPairs(sub);
    this.mechUnits();
    this.mechIntegrate();
  }

  /**
   * mouthDrag: how much of `keep` each mouth loses this step, floor(mouthDrag e / 4) with e its bare lattice sides (as
   * upkeep counts them, from the hash of the positions the step starts with). A mouth its own body covers all round drags
   * like any cell; one at the tip or alone drags most. No draw, nothing summed: a gather per cell.
   */
  private mechDrag(): void {
    const c = this.cells;
    const ord = this.order;
    // mouthDrag <= keep <= 255 times 4: under 2^10.
    for (let q = 0; q < this.liveN; q++) { const s = ord[q]; this.drag[s] = c.kind[s] === KIND_MOUTH ? Math.imul(this.params.mouthDrag, this.exposed(s)) >> 2 : 0; }
  }

  /** Zero the forces, the deep flags and the per-body contact sums. */
  private mechClear(): void {
    const c = this.cells;
    const ord = this.order;
    const N = this.liveN;
    const fX = this.fX, fY = this.fY, fZ = this.fZ;
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      fX[s] = 0; fY[s] = 0; fZ[s] = 0; this.deep[s] = 0;
      if (c.root[s] === s) {
        this.bNx[s] = 0; this.bNy[s] = 0; this.bNz[s] = 0; this.bNc[s] = 0;
        this.bSx[s] = 0; this.bSy[s] = 0; this.bSz[s] = 0; this.bSc[s] = 0;
      }
    }
  }

  /** Springs: every bond once (from the daughter), every brace once (from its lower cid end). */
  private mechSprings(sub: number): void {
    const P = this.params;
    const c = this.cells;
    const ord = this.order;
    const N = this.liveN;
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      const m = c.mother[s];
      if (m >= 0) this.spring(s, m, R3_D, P.kBond, sub);
      for (let k = 0; k < 4; k++) {
        const p = this.BR[k][s];
        if (p >= 0 && c.cid[s] < c.cid[p]) this.spring(s, p, this.RS[k][s], P.kBrace, sub);
      }
    }
  }

  /**
   * Pairs: every pair of cells closer than D, once: repulsion and contacts. The scan goes bucket by bucket over the bucket
   * itself and its 13 forward neighbours (a half shell, so each pair of buckets is met once; the grid is at least 8 buckets
   * wide), and each pair is handed on lower cid first with the delta from it to the other, so the forces do not depend on
   * the scan. A GPU pass may as well gather each cell's 27 buckets and keep the pairs whose other cell has the higher cid.
   */
  private mechPairs(sub: number): void {
    const P = this.params;
    const c = this.cells;
    const d = this.dims;
    const mx = d.cx - 1, mz = d.cz - 1;
    const half = d.spanXZ >> 1, mask = d.spanXZ - 1;
    const bb = this.bBeg, bn = this.bCnt, bc = this.bCells, occ = this.bOcc;
    const X = c.x, Y = c.y, Z = c.z, CID = c.cid, ROOT = c.root, MOTHER = c.mother;
    const DD = R3_D * R3_D;
    const cx = d.cx, cz = d.cz, cy = d.cy;
    for (let k0 = 0; k0 < this.bOccN; k0++) {
      const b0 = occ[k0];
      const s0 = bb[b0], e0 = s0 + bn[b0];
      const bx = b0 & mx;
      const bz = (b0 >> this.cxShift) & mz;
      const by = b0 >> (this.cxShift + this.czShift);
      for (let k = 0; k < 14; k++) {
        const oy = HALF_SHELL[3 * k], oz = HALF_SHELL[3 * k + 1], ox = HALF_SHELL[3 * k + 2];
        const yy = by + oy;
        if (yy >= cy) continue;
        const b1 = (yy * cz + ((bz + oz) & mz)) * cx + ((bx + ox) & mx);
        const n1 = bn[b1];
        if (n1 === 0) continue;
        const s1 = bb[b1], e1 = s1 + n1;
        for (let i = s0; i < e0; i++) {
          const p = bc[i];
          const xp = X[p], yp = Y[p], zp = Z[p];
          // A cell can only be within D of a neighbour bucket's cells when it lies within D of that side of its own bucket
          // (a pair in buckets one apart along x differs by at least 2048 - its local x one way, its local x + 1 the
          // other). Skipping the rest is a speed-up only: forces and contact sums are commutative integer sums.
          if (ox > 0 ? (xp & 2047) < 1024 : ox < 0 && (xp & 2047) > 1024) continue;
          if (oz > 0 ? (zp & 2047) < 1024 : oz < 0 && (zp & 2047) > 1024) continue;
          if (oy > 0 && yp - (by << 11) < 1024) continue;
          for (let j = k === 0 ? i + 1 : s1; j < e1; j++) {
            const q = bc[j];
            let dx = (((X[q] - xp + half) & mask) - half) | 0;
            if (dx >= R3_D || dx <= -R3_D) continue;
            let dy = (Y[q] - yp) | 0;
            if (dy >= R3_D || dy <= -R3_D) continue;
            let dz = (((Z[q] - zp + half) & mask) - half) | 0;
            if (dz >= R3_D || dz <= -R3_D) continue;
            // Each axis under 1024: the squares sum under 2^22.
            const d2 = Math.imul(dx, dx) + Math.imul(dy, dy) + Math.imul(dz, dz);
            if (d2 >= DD) continue;
            let a = p, b = q;
            if (CID[q] < CID[p]) { a = q; b = p; dx = -dx; dy = -dy; dz = -dz; }
            const dd = isqrtFast(d2);
            if (MOTHER[a] !== b && MOTHER[b] !== a && !this.hasBrace(a, b)) this.applySpring(a, b, dx, dy, dz, dd, R3_D, P.kRep, sub);
            const ra = ROOT[a], rb = ROOT[b];
            if (ra !== rb) this.contact(a, b, ra, rb, dx, dy, dz, d2, dd, sub);
          }
        }
      }
    }
  }

  /** Per body: the unit of each summed normal. */
  private mechUnits(): void {
    const ord = this.order;
    const N = this.liveN;
    const ROOT = this.cells.root;
    for (let q = 0; q < N; q++) {
      const r = ord[q];
      if (ROOT[r] !== r) continue;
      if (this.bNc[r] > 0) this.unitOf(this.bNx[r], this.bNy[r], this.bNz[r], this.bNc[r], this.bNu, r * 4);
      if (this.bSc[r] > 0) this.unitOf(this.bSx[r], this.bSy[r], this.bSz[r], this.bSc[r], this.bSu, r * 4);
    }
  }

  /** Integrate: thrust and velocity projected, buoyancy, walls, drag, clamp, move with remainders. */
  private mechIntegrate(): void {
    const P = this.params;
    const c = this.cells;
    const d = this.dims;
    const ord = this.order;
    const N = this.liveN;
    const fX = this.fX, fY = this.fY, fZ = this.fZ;
    const X = c.x, Y = c.y, Z = c.z, ROOT = c.root;
    const spanY = d.spanY;
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      const r = ROOT[s];
      let hx = 0, hy = 0, hz = 0;
      if (this.tX[s] !== 0 || this.tY[s] !== 0 || this.tZ[s] !== 0) {
        // |t| <= 1024 times thrustMax <= 1024: 2^20.
        // hunters: a hunter body's cells push hunterThrust (at most 4) times as hard: 2^22.
        const tm = P.hunters !== 0 && this.bMouth[r] > 0 ? Math.imul(P.thrustMax, P.hunterThrust) : P.thrustMax;
        hx = idiv(Math.imul(this.tX[s], tm), 1024);
        hy = idiv(Math.imul(this.tY[s], tm), 1024);
        hz = idiv(Math.imul(this.tZ[s], tm), 1024);
        if (this.bPush[r] !== 0 && this.bNc[r] > 0) {
          const o = r * 4;
          if (this.bNu[o + 3] !== 0) { hx = 0; hy = 0; hz = 0; }
          else {
            // |h| <= 2^10 and a Q14 unit: the dot product is under 2^26.
            const sdot = idiv(Math.imul(hx, this.bNu[o]) + Math.imul(hy, this.bNu[o + 1]) + Math.imul(hz, this.bNu[o + 2]), R3_ONE);
            if (sdot > 0) {
              hx -= idiv(Math.imul(sdot, this.bNu[o]), R3_ONE);
              hy -= idiv(Math.imul(sdot, this.bNu[o + 1]), R3_ONE);
              hz -= idiv(Math.imul(sdot, this.bNu[o + 2]), R3_ONE);
            }
          }
        }
      }
      // Buoyancy toward the body's neutral height: |away| <= 2^19 times lift <= 2^10 is 2^29.
      let lf = Math.imul(this.bHome[r] - Y[s], P.liftK) >> 10;
      lf = clampI(lf, -P.liftMax, P.liftMax);
      let wall = 0;
      const ys = Y[s];
      if (ys < R3_RADIUS) wall = Math.imul(R3_RADIUS - ys, P.kWall) >> 8;
      else if (ys > spanY - R3_RADIUS) wall = -(Math.imul(ys - (spanY - R3_RADIUS), P.kWall) >> 8);
      // |v| <= 16384 after the halving below times keep <= 255: 2^22.
      const kept = P.mouthDrag > 0 ? P.keep - this.drag[s] : P.keep;
      let vx = idiv(Math.imul(c.vx[s], kept), 256) + fX[s] + hx;
      let vy = idiv(Math.imul(c.vy[s], kept), 256) + fY[s] + hy + lf + wall;
      let vz = idiv(Math.imul(c.vz[s], kept), 256) + fZ[s] + hz;
      // A pile of overlapping neighbours can sum to far more than the clamp: halve down to 16384 first.
      for (;;) {
        const big = Math.max(vx < 0 ? -vx : vx, vy < 0 ? -vy : vy, vz < 0 ? -vz : vz);
        if (big <= 16384) break;
        vx = idiv(vx, 2); vy = idiv(vy, 2); vz = idiv(vz, 2);
      }
      if (this.bPush[r] !== 0 && this.bSc[r] > 0 && this.deep[s] === 0 && (vx !== 0 || vy !== 0 || vz !== 0)) {
        const o = r * 4;
        if (this.bSu[o + 3] !== 0) { vx = 0; vy = 0; vz = 0; }
        else {
          // |v| <= 2^14 and a Q14 unit: three products of 2^28 sum under 2^30.
          const sdot = idiv(Math.imul(vx, this.bSu[o]) + Math.imul(vy, this.bSu[o + 1]) + Math.imul(vz, this.bSu[o + 2]), R3_ONE);
          if (sdot > 0) {
            vx -= idiv(Math.imul(sdot, this.bSu[o]), R3_ONE);
            vy -= idiv(Math.imul(sdot, this.bSu[o + 1]), R3_ONE);
            vz -= idiv(Math.imul(sdot, this.bSu[o + 2]), R3_ONE);
          }
        }
      }
      const s2 = (Math.imul(vx, vx) + Math.imul(vy, vy) + Math.imul(vz, vz)) >>> 0; // under 3 * 2^28
      if (s2 > Math.imul(P.vMax, P.vMax)) {
        let sp = isqrtFast(s2);
        if (Math.imul(sp, sp) >>> 0 < s2) sp++;
        // |v| <= 2^14 times vMax <= 2^11: 2^25.
        vx = idiv(Math.imul(vx, P.vMax), sp);
        vy = idiv(Math.imul(vy, P.vMax), sp);
        vz = idiv(Math.imul(vz, P.vMax), sp);
      }
      const ex = c.remX[s] + vx;
      const mvx = idiv(ex, 16);
      c.remX[s] = ex - mvx * 16;
      const ey = c.remY[s] + vy;
      const mvy = idiv(ey, 16);
      c.remY[s] = ey - mvy * 16;
      const ez = c.remZ[s] + vz;
      const mvz = idiv(ez, 16);
      c.remZ[s] = ez - mvz * 16;
      X[s] = wrapPos(X[s] + mvx, d.spanXZ);
      Z[s] = wrapPos(Z[s] + mvz, d.spanXZ);
      let ny = Y[s] + mvy;
      if (ny < 0) { ny = 0; if (vy < 0) vy = 0; c.remY[s] = 0; }
      else if (ny > spanY) { ny = spanY; if (vy > 0) vy = 0; c.remY[s] = 0; }
      Y[s] = ny;
      c.vx[s] = vx;
      c.vy[s] = vy;
      c.vz[s] = vz;
    }
  }

  /** A contact between a and b of different bodies within D: each body adds the normal toward the other's cell when its thrust presses that way. */
  private contact(a: number, b: number, ra: number, rb: number, dx: number, dy: number, dz: number, d2: number, dd: number, sub: number): void {
    const c = this.cells;
    let nx: number, ny: number, nz: number;
    if (dd === 0) {
      const h = pairHash(this.params.seed, this.step, c.cid[a], c.cid[b], R3_CH.PAIR + sub);
      const yaw = h & 1023;
      const pitch = umod(h >>> 10, 2 * R3_PITCH_MAX + 1) - R3_PITCH_MAX;
      const cp = cos10(pitch);
      nx = Math.imul(cos10(yaw), cp) >> 14;
      ny = sin10(pitch);
      nz = Math.imul(sin10(yaw), cp) >> 14;
    } else {
      // A unit vector even at a distance of a unit or two: the length is taken at 64 or 8 times the scale (each scaled
      // component under 8192, the scaled square under 2^26, the product with 2^14 under 2^27).
      const sc = d2 < 16384 ? 64 : 8;
      const d8 = isqrtFast(Math.imul(d2, sc * sc));
      nx = idiv(Math.imul(dx * sc, R3_ONE), d8);
      ny = idiv(Math.imul(dy * sc, R3_ONE), d8);
      nz = idiv(Math.imul(dz * sc, R3_ONE), d8);
    }
    const shallow = d2 >= R3_SHALLOW2;
    if (!shallow) { this.deep[a] = 1; this.deep[b] = 1; }
    // Normals are summed at 1/16 (|n/16| <= 1024): a body's sum can wrap only from 2^21 pressing contacts on (exactly
    // 2^21 of +1024 is 2^31, which wraps). Kept as it is: CONTRACT-3D.md section 12.
    const qx = idiv(nx, 16), qy = idiv(ny, 16), qz = idiv(nz, 16);
    if (this.bPush[ra] !== 0 && Math.imul(this.bTx[ra], nx) + Math.imul(this.bTy[ra], ny) + Math.imul(this.bTz[ra], nz) > 0) {
      this.bNx[ra] += qx; this.bNy[ra] += qy; this.bNz[ra] += qz; this.bNc[ra]++;
      if (shallow) { this.bSx[ra] += qx; this.bSy[ra] += qy; this.bSz[ra] += qz; this.bSc[ra]++; }
    }
    if (this.bPush[rb] !== 0 && Math.imul(this.bTx[rb], nx) + Math.imul(this.bTy[rb], ny) + Math.imul(this.bTz[rb], nz) < 0) {
      this.bNx[rb] -= qx; this.bNy[rb] -= qy; this.bNz[rb] -= qz; this.bNc[rb]++;
      if (shallow) { this.bSx[rb] -= qx; this.bSy[rb] -= qy; this.bSz[rb] -= qz; this.bSc[rb]++; }
    }
  }

  // ------------------------------------------------------------------------------------------------------ stage: eat

  /** What a cell asks to eat this step (before room): the bite, or nothing for a cell that does not eat. */
  private biteOf(s: number): number {
    const P = this.params;
    const c = this.cells;
    if (P.hunters !== 0 && (this.bMouth[c.root[s]] > 0 || c.kind[s] === KIND_MOUTH)) return 0;
    if (!P.kinds || c.kind[s] === KIND_PLAIN) return P.bite;
    if (this.bSize[c.root[s]] > 1) return 0;
    if (c.kind[s] === KIND_SHELL && P.shellBiteQ16 < 65536) {
      const part = Math.imul(P.bite, P.shellBiteQ16) >>> 0; // bite <= 1024 times 2^16: 2^26
      return (part >>> 16) + ((roamHash(P.seed, this.step, c.cid[s], R3_CH.BITE) & 0xffff) < (part & 0xffff) ? 1 : 0);
    }
    return P.bite;
  }

  /**
   * Share out one place's food among the cells asking of it: when the asks fit, each gets its ask; else each gets
   * floor(ask food / asks) and the r units left go one each to the r askers of lowest (draw, cid). `cellsOf` lists the
   * cells of the bucket holding the place; `here(o)` says whether o asks of this place.
   */
  private remainderRank(s: number, ch: number, bucket: number, here: (o: number) => boolean): number {
    const c = this.cells;
    const P = this.params;
    const hs = roamHash(P.seed, this.step, c.cid[s], ch);
    let rank = 0;
    for (let i = this.bBeg[bucket], e = i + this.bCnt[bucket]; i < e; i++) {
      const o = this.bCells[i];
      if (o === s || c.alive[o] === 0 || this.ask[o] === 0 || !here(o)) continue;
      const ho = roamHash(P.seed, this.step, c.cid[o], ch);
      if (ho < hs || (ho === hs && c.cid[o] < c.cid[s])) rank++;
    }
    return rank;
  }

  /**
   * The rank of asker s among the askers of its field voxel, by (EAT_WATER draw, cid). A field voxel holds
   * (fieldTiles / 2)^3 hash buckets (one at fieldTiles 2, then 8 or 64) and each of its cells lies in one of them, so
   * the rank over the voxel is the sum of the ranks within each bucket: the same order, whatever the buckets' size.
   */
  private waterRank(s: number): number {
    const c = this.cells;
    const d = this.dims;
    const k = d.fieldLog - 1;
    if (k === 0) return this.remainderRank(s, R3_CH.EAT_WATER, coarseIndex(d, c.x[s], c.y[s], c.z[s]), EVERY);
    // The first bucket of the cell's field voxel along each axis, and 2^k buckets from it.
    const bx0 = (this.bucketX(c.x[s]) >> k) << k;
    const by0 = (this.bucketY(c.y[s]) >> k) << k;
    const bz0 = (this.bucketZ(c.z[s]) >> k) << k;
    const n = 1 << k;
    let rank = 0;
    for (let oy = 0; oy < n; oy++) for (let oz = 0; oz < n; oz++) {
      const row = ((by0 + oy) * d.cz + bz0 + oz) * d.cx + bx0;
      for (let ox = 0; ox < n; ox++) rank += this.remainderRank(s, R3_CH.EAT_WATER, row + ox, EVERY);
    }
    return rank;
  }

  /** Eat from the field voxel of water each cell is in (needs the life hash). */
  eatWater(): void {
    const P = this.params;
    const c = this.cells;
    const d = this.dims;
    const ord = this.order;
    const N = this.liveN;
    const water = this.fields.waterFood;
    const A = this.voxAsk, G = this.voxGot;
    for (let q = 0; q < N; q++) { const v = fieldIndex(d, c.x[ord[q]], c.y[ord[q]], c.z[ord[q]]); A[v] = 0; G[v] = 0; }
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      const room = P.cap4 > c.store[s] ? P.cap4 - c.store[s] : 0;
      const b = this.biteOf(s);
      const a = room < b ? room : b;
      this.ask[s] = a;
      if (a > 0) A[fieldIndex(d, c.x[s], c.y[s], c.z[s])] += a;
    }
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      const a = this.ask[s];
      if (a === 0) { this.got[s] = 0; continue; }
      const v = fieldIndex(d, c.x[s], c.y[s], c.z[s]);
      const w = water[v];
      // Formed only when the food is under the asks (at most cap bite), so a w <= bite min(matter, cap bite), which
      // roam3dParams keeps under 2^32: exact as a u32.
      const g = A[v] > w ? udiv(Math.imul(a, w) >>> 0, A[v]) : a;
      this.got[s] = g;
      G[v] += g;
    }
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      if (this.ask[s] === 0) continue;
      const v = fieldIndex(d, c.x[s], c.y[s], c.z[s]);
      if (A[v] <= water[v]) continue;
      const left = water[v] - G[v];
      if (left > 0 && this.waterRank(s) < left) this.got[s]++;
    }
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      const g = this.got[s];
      if (g === 0) continue;
      water[fieldIndex(d, c.x[s], c.y[s], c.z[s])] -= g;
      c.store[s] += g;
    }
  }

  /** Cells whose centre is within D of the floor also eat from the floor tile under them. */
  eatFloor(): void {
    const P = this.params;
    const c = this.cells;
    const d = this.dims;
    const ord = this.order;
    const N = this.liveN;
    const floor = this.fields.floorFood;
    const A = this.tileAsk, G = this.tileGot;
    for (let q = 0; q < N; q++) { const t = floorIndex(d, c.x[ord[q]], c.z[ord[q]]); A[t] = 0; G[t] = 0; }
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      let a = 0;
      if (c.y[s] < R3_D) {
        const room = P.cap4 > c.store[s] ? P.cap4 - c.store[s] : 0;
        const b = this.biteOf(s);
        a = room < b ? room : b;
      }
      this.ask[s] = a;
      if (a > 0) A[floorIndex(d, c.x[s], c.z[s])] += a;
    }
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      const a = this.ask[s];
      if (a === 0) { this.got[s] = 0; continue; }
      const t = floorIndex(d, c.x[s], c.z[s]);
      const f = floor[t];
      const g = A[t] > f ? udiv(Math.imul(a, f) >>> 0, A[t]) : a;
      this.got[s] = g;
      G[t] += g;
    }
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      if (this.ask[s] === 0) continue;
      const t = floorIndex(d, c.x[s], c.z[s]);
      if (A[t] <= floor[t]) continue;
      const left = floor[t] - G[t];
      // A cell within D of the floor is in a bottom-layer bucket; the tile's askers are the cells of that bucket on the tile.
      if (left > 0 && this.remainderRank(s, R3_CH.EAT_FLOOR, coarseIndex(d, c.x[s], c.y[s], c.z[s]), (o) => floorIndex(d, c.x[o], c.z[o]) === t) < left) this.got[s]++;
    }
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      const g = this.got[s];
      if (g === 0) continue;
      floor[floorIndex(d, c.x[s], c.z[s])] -= g;
      c.store[s] += g;
    }
  }

  // ------------------------------------------------------------------------------------------------------ stage: upkeep

  /** Bare lattice sides of a cell: of its four lattice neighbours, those no cell of its body holds within its 27 buckets. */
  private exposed(s: number): number {
    const c = this.cells;
    const d = this.dims;
    const r = c.root[s];
    // A one-cell body has no lattice neighbour: every side is bare.
    if (this.bSize[r] === 1) return 4;
    const gx = c.gx[s], gy = c.gy[s];
    const ROOT = c.root, GX = c.gx, GY = c.gy, ALIVE = c.alive;
    const bb = this.bBeg, bn = this.bCnt, bc = this.bCells;
    const bx = this.bucketX(c.x[s]), by = this.bucketY(c.y[s]), bz = this.bucketZ(c.z[s]);
    const mx = d.cx - 1, mz = d.cz - 1;
    let held = 0;
    for (let oy = -1; oy <= 1; oy++) {
      const yy = by + oy;
      if (yy < 0 || yy >= d.cy) continue;
      for (let oz = -1; oz <= 1; oz++) {
        const row = (yy * d.cz + ((bz + oz) & mz)) * d.cx;
        for (let ox = -1; ox <= 1; ox++) {
          const b = row + ((bx + ox) & mx);
          for (let i = bb[b], e = i + bn[b]; i < e; i++) {
            const o = bc[i];
            if (o === s || ALIVE[o] === 0 || ROOT[o] !== r) continue;
            // Lattice places are any i32 and the WGSL twin's difference wraps: so does this one.
            const dx = (GX[o] - gx) | 0, dy = (GY[o] - gy) | 0;
            if (dy === 0 && dx === 1) held |= 1;
            else if (dx === 0 && dy === 1) held |= 2;
            else if (dy === 0 && dx === -1) held |= 4;
            else if (dx === 0 && dy === -1) held |= 8;
          }
          // All four held: nothing more to find (a speed-up only; the result is an OR).
          if (held === 15) return 0;
        }
      }
    }
    return 4 - ((held & 1) + ((held >> 1) & 1) + ((held >> 2) & 1) + ((held >> 3) & 1));
  }

  /** Upkeep to the reservoir: bare sides times the side cost plus the cell cost, by hashed rounding, never more than the store. */
  upkeep(): void {
    const P = this.params;
    const c = this.cells;
    const ord = this.order;
    const N = this.liveN;
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      const side = P.kinds && c.kind[s] === KIND_SHELL ? P.shellSideQ16 : P.leakSideQ16;
      const e = this.exposed(s);
      if (P.wearShelter > 0) this.expo[s] = e;
      const cost = Math.imul(e, side) + P.leakCellQ16; // 4 * 2^16 + 2^16
      let pay = (cost >>> 16) + ((roamHash(P.seed, this.step, c.cid[s], R3_CH.UPKEEP) & 0xffff) < (cost & 0xffff) ? 1 : 0);
      // hunters: a hunter body's cell pays one more unit every hunterLeak steps, on its own beat (step + cid).
      if (P.hunterLeak > 0 && this.bMouth[c.root[s]] > 0 && umod((this.step + c.cid[s]) >>> 0, P.hunterLeak) === 0) pay++;
      if (pay > c.store[s]) pay = c.store[s];
      c.store[s] -= pay;
      this.reservoir += pay;
    }
  }

  // ------------------------------------------------------------------------------------------------------ stage: touch (HUNT)

  /**
   * Touch, from the stores as the stage starts: each unsealed cell keeps the four cells of other unsealed bodies within
   * 1.25 D of lowest (pair draw, cid); a pair counts when each is in the other's list. In a pair where x could act on y
   * (and y is not a shell), x takes min(drain, floor(y's store / takers)) from y, `takers` being the pairs acting on y.
   */
  touch(): void {
    const P = this.params;
    const c = this.cells;
    const d = this.dims;
    const ord = this.order;
    const N = this.liveN;
    const seed = P.seed;
    const t = this.step;
    const sel = this.sel, selH = this.selH;
    const TR2 = R3_TOUCH_R * R3_TOUCH_R;
    for (let q = 0; q < N; q++) {
      const a = ord[q];
      const base = a * R3_TOUCH_CAP;
      for (let k = 0; k < R3_TOUCH_CAP; k++) sel[base + k] = -1;
      if (this.sealed(a)) continue;
      const ra = c.root[a];
      this.around(c.x[a], c.y[a], c.z[a], 1, (b) => {
        if (b === a || c.root[b] === ra || this.sealed(b)) return;
        const d2 = nearSq(wrapDelta(c.x[b], c.x[a], d.spanXZ), c.y[b] - c.y[a], wrapDelta(c.z[b], c.z[a], d.spanXZ));
        if (d2 > TR2) return;
        const h = pairHash(seed, t, c.cid[a], c.cid[b], R3_CH.TOUCH);
        // Insert into the four lowest by (h, cid).
        let k = R3_TOUCH_CAP;
        while (k > 0) {
          const p = sel[base + k - 1];
          if (p >= 0 && (selH[base + k - 1] < h || (selH[base + k - 1] === h && c.cid[p] < c.cid[b]))) break;
          k--;
        }
        if (k === R3_TOUCH_CAP) return;
        for (let j = R3_TOUCH_CAP - 1; j > k; j--) { sel[base + j] = sel[base + j - 1]; selH[base + j] = selH[base + j - 1]; }
        sel[base + k] = b;
        selH[base + k] = h;
      });
    }
    const inSel = (a: number, b: number): boolean => {
      const o = a * R3_TOUCH_CAP;
      return sel[o] === b || sel[o + 1] === b || sel[o + 2] === b || sel[o + 3] === b;
    };
    // takers[y]: mutual pairs in which the other cell acts on y.
    for (let q = 0; q < N; q++) { const s = ord[q]; this.takers[s] = 0; this.gain[s] = 0; this.snap[s] = c.store[s]; }
    const actsOn = (x: number, y: number): boolean => this.canAct(x, y) && (!P.kinds || c.kind[y] !== KIND_SHELL);
    for (let q = 0; q < N; q++) {
      const y = ord[q];
      for (let k = 0; k < R3_TOUCH_CAP; k++) {
        const x = sel[y * R3_TOUCH_CAP + k];
        if (x >= 0 && inSel(x, y) && actsOn(x, y)) this.takers[y]++;
      }
    }
    for (let q = 0; q < N; q++) {
      const x = ord[q];
      for (let k = 0; k < R3_TOUCH_CAP; k++) {
        const y = sel[x * R3_TOUCH_CAP + k];
        if (y < 0 || !inSel(y, x) || !actsOn(x, y)) continue;
        const each = Math.min(P.drain, udiv(this.snap[y], this.takers[y]));
        this.gain[x] += each;
      }
    }
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      const tk = this.takers[s];
      const lose = tk > 0 ? Math.imul(Math.min(P.drain, udiv(this.snap[s], tk)), tk) : 0; // at most the store
      c.store[s] = c.store[s] - lose + this.gain[s];
      this.drained += this.gain[s];
    }
  }

  // ------------------------------------------------------------------------------------------------------ stage: flow

  /**
   * Matter seeps along mother links, from a snapshot: floor(|difference| flow) from the fuller to the emptier, with every
   * donor's outgoing flows budgeted against its snapshot store. A link's flow is at most floor(donor's store / the number
   * of links it gives along), so a mother with many daughters can never give more than she holds. Two passes, each a
   * gather or a commutative count: count each donor's giving links, then move.
   */
  flow(): void {
    const P = this.params;
    const c = this.cells;
    const ord = this.order;
    const N = this.liveN;
    const snap = this.snap, nOut = this.flowOut;
    for (let q = 0; q < N; q++) { const s = ord[q]; snap[s] = c.store[s]; nOut[s] = 0; }
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      const m = c.mother[s];
      if (m < 0) continue;
      const sa = snap[s], sb = snap[m];
      if (sa === sb) continue;
      // diff <= matter times flowQ10: under 2^32 (roam3dParams), read as a u32 by the unsigned shift.
      if ((Math.imul(sa > sb ? sa - sb : sb - sa, P.flowQ10) >>> 10) > 0) nOut[sa > sb ? s : m]++;
    }
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      const m = c.mother[s];
      if (m < 0) continue;
      const sa = snap[s], sb = snap[m];
      if (sa === sb) continue;
      let amount = Math.imul(sa > sb ? sa - sb : sb - sa, P.flowQ10) >>> 10;
      if (amount === 0) continue;
      const donor = sa > sb ? s : m;
      const budget = udiv(snap[donor], nOut[donor]);
      if (amount > budget) amount = budget;
      if (sa > sb) { c.store[s] -= amount; c.store[m] += amount; }
      else { c.store[m] -= amount; c.store[s] += amount; }
    }
  }

  // ------------------------------------------------------------------------------------------------------ stage: die

  /**
   * Death, all at once: a cell under minStore or drawn by wear dies; its store becomes food in its field voxel of water (so it
   * sinks like snow); a surviving mother goes back to the earliest mode that made a lost daughter; links to dead cells are
   * cleared by the survivors; dead slots are zeroed; bodies are relabelled, and a cell that heads a body it did not head
   * before starts its plan again from mode 0. With sheltered wear it reads the bare sides this step's `upkeep` stored, so
   * `die` run alone (without `upkeep` first in the same step) sees stale values; `stepOnce` always runs upkeep first.
   */
  die(): void {
    const P = this.params;
    const c = this.cells;
    const d = this.dims;
    const ord = this.order;
    const N = this.liveN;
    let any = false;
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      const lim = P.wearShelter > 0 ? r3WearThreshold(P.wearQ32, P.wearShelter, this.expo[s]) : P.wearQ32;
      const wore = P.wearQ32 > 0 && roamHash(P.seed, this.step, c.cid[s], R3_CH.WEAR) < lim;
      const starve = c.store[s] < P.minStore;
      this.dying[s] = wore || starve ? 1 : 0;
      this.backMode[s] = INT_MAX;
      if (wore || starve) { any = true; if (wore && !starve) this.worn++; }
    }
    if (!any) return;
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      if (this.dying[s] === 0) continue;
      const m = c.mother[s];
      if (m >= 0 && this.dying[m] === 0 && c.made[s] + 1 < this.backMode[m]) this.backMode[m] = c.made[s] + 1;
    }
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      if (this.dying[s] !== 0) continue;
      if (this.backMode[s] !== INT_MAX) c.mode[s] = this.backMode[s] - 1;
      const m = c.mother[s];
      if (m >= 0 && this.dying[m] !== 0) c.mother[s] = R3_NONE;
      for (let k = 0; k < 4; k++) {
        const p = this.BR[k][s];
        if (p >= 0 && this.dying[p] !== 0) { this.BR[k][s] = R3_NONE; this.RS[k][s] = 0; }
      }
      this.prevRoot[s] = c.root[s];
    }
    const water = this.fields.waterFood;
    let k = 0;
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      if (this.dying[s] === 0) { ord[k++] = s; continue; }
      // corpseOut: floor(store * share) goes to the reservoir (store < 2^32 and the share <= 2^16: exact in doubles).
      const out = P.corpseOutQ16 > 0 ? Math.floor(((c.store[s] >>> 0) * P.corpseOutQ16) / 65536) : 0;
      this.reservoir += out;
      water[fieldIndex(d, c.x[s], c.y[s], c.z[s])] += c.store[s] - out;
      this.clearSlot(s);
      this.dying[s] = 0;
      this.deaths++;
    }
    this.liveN = k;
    this.labelBodies();
    for (let q = 0; q < this.liveN; q++) {
      const s = ord[q];
      if (c.root[s] === s && this.prevRoot[s] !== s) c.mode[s] = 0;
    }
  }

  // ------------------------------------------------------------------------------------------------------ stage: divide

  /**
   * The Q14 unit vector from a to b (any delta the world can hold), by `unitQ14`, or false at zero distance (the frame
   * then falls back to the heading). Short deltas take their length at 64 times the scale (rule version 2; before it a
   * delta of (1, 1, 0) gave (16384, 16384, 0)): CONTRACT-3D.md section 1, "Short vectors".
   */
  private unitTo(a: number, b: number, out: Int32Array): boolean {
    const c = this.cells;
    const d = this.dims;
    const dx = wrapDelta(c.x[b], c.x[a], d.spanXZ);
    const dy = (c.y[b] - c.y[a]) | 0;
    const dz = wrapDelta(c.z[b], c.z[a], d.spanXZ);
    return unitQ14(dx, dy, dz, out);
  }

  private readonly frame = new Int32Array(3);
  /** The chase unit toward an aim target (commands). */
  private readonly aimU = new Int32Array(3);

  /**
   * Division by plan. A cell holding 2 birthStore whose mode does not rest: its daughter's lattice place is one step from
   * its own in the direction its act names (turned from the way it faces); when a cell of its body (in its 27 buckets)
   * already holds that place, a keeping act counts as done. The birth spot is one L along the matching direction of the
   * cell's frame (from its mother, else toward its first daughter, else along its heading; a quarter turn is the horizontal
   * perpendicular, so the lattice is a sheet that tilts with the frame). The spot is blocked by any cell within R3_SENSE,
   * and a candidate yields to any viable candidate of higher priority (order draw, then cid) whose spot is within R3_SENSE
   * of its own. The winners, by ascending cid, take the free slots by ascending slot index and the next serials.
   */
  divide(): void {
    const P = this.params;
    const c = this.cells;
    const d = this.dims;
    const ord = this.order;
    const N = this.liveN;
    const seed = P.seed;
    const t = this.step;
    // First daughter (lowest cid) of each cell.
    for (let q = 0; q < N; q++) this.firstD[ord[q]] = -1;
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      const m = c.mother[s];
      if (m < 0) continue;
      const f = this.firstD[m];
      if (f < 0 || c.cid[s] < c.cid[f]) this.firstD[m] = s;
    }
    const cands: number[] = [];
    const fr = this.frame;
    const SS = R3_SENSE * R3_SENSE;
    for (let q = 0; q < N; q++) {
      const s = ord[q];
      this.viable[s] = 0;
      if (c.store[s] < 2 * P.birthStore) continue;
      const entry = this.planAt(s, c.mode[s]);
      const act = entry & 15;
      if (act >= PLAN_REST) continue;
      const dir = (c.orient[s] + (act & 3)) & 3;
      // The target place wraps in i32, as the WGSL twin's sum does (a place is any i32).
      const tgx = (c.gx[s] + DX[dir]) | 0, tgy = (c.gy[s] + DY[dir]) | 0;
      const r = c.root[s];
      let held = false;
      this.around(c.x[s], c.y[s], c.z[s], 1, (o) => { if (o !== s && c.root[o] === r && c.gx[o] === tgx && c.gy[o] === tgy) held = true; });
      if (held) {
        if (act < 4) c.mode[s] = (entry >>> 8) & 15;
        continue;
      }
      // Frame.
      let ok = false;
      let dr = c.orient[s];
      const m = c.mother[s];
      if (m >= 0) ok = this.unitTo(m, s, fr);
      else if (this.firstD[s] >= 0) { ok = this.unitTo(s, this.firstD[s], fr); dr = c.orient[this.firstD[s]]; }
      if (!ok) {
        dr = c.orient[s];
        const cp = cos10(c.pitch[s]);
        fr[0] = Math.imul(cos10(c.yaw[s]), cp) >> 14;
        fr[1] = sin10(c.pitch[s]);
        fr[2] = Math.imul(sin10(c.yaw[s]), cp) >> 14;
      }
      let ux = fr[0], uy = fr[1], uz = fr[2];
      const turns = (dir - dr) & 3;
      if (turns === 1 || turns === 3) {
        // The horizontal perpendicular (-uz, 0, ux), made a unit; from the heading's yaw when the frame is vertical.
        const h2 = (Math.imul(ux, ux) + Math.imul(uz, uz)) >>> 0; // each component about 2^14: under 2^29
        const hl = isqrtFast(h2);
        let rx: number, rz: number;
        if (hl === 0) { rx = cos10(c.yaw[s] + 256); rz = sin10(c.yaw[s] + 256); }
        else if (hl < R3_SHORT) {
          // A nearly vertical frame: the length at 64 times the scale (h2 < 2^14, so 4096 h2 < 2^26; |64 u| < 2^13, times
          // 2^14 under 2^27), as unitQ14 does.
          const hl64 = isqrtFast(h2 << 12);
          rx = idiv(Math.imul(-uz << 6, R3_ONE), hl64); rz = idiv(Math.imul(ux << 6, R3_ONE), hl64);
        } else { rx = idiv(Math.imul(-uz, R3_ONE), hl); rz = idiv(Math.imul(ux, R3_ONE), hl); }
        ux = turns === 1 ? rx : -rx; uy = 0; uz = turns === 1 ? rz : -rz;
      } else if (turns === 2) { ux = -ux; uy = -uy; uz = -uz; }
      const sx = wrapPos(c.x[s] + idiv(ux, 16), d.spanXZ);
      const sy = clampI(c.y[s] + idiv(uy, 16), 0, d.spanY);
      const sz = wrapPos(c.z[s] + idiv(uz, 16), d.spanXZ);
      // The spot is within about L of the cell, so a cell within R3_SENSE of it is within 2 tiles of the cell: in its 27 buckets.
      let blocked = false;
      this.around(c.x[s], c.y[s], c.z[s], 1, (o) => {
        if (!blocked && nearSq(wrapDelta(c.x[o], sx, d.spanXZ), c.y[o] - sy, wrapDelta(c.z[o], sz, d.spanXZ)) < SS) blocked = true;
      });
      if (blocked) continue;
      this.viable[s] = 1;
      this.spotX[s] = sx; this.spotY[s] = sy; this.spotZ[s] = sz;
      this.prio[s] = roamHash(seed, t, c.cid[s], R3_CH.ORDER);
      this.dirD[s] = dir;
      cands.push(s);
    }
    if (cands.length === 0) return;
    // Rivals: two spots within R3_SENSE have mothers within R3_SENSE + 2 L (+ rounding) < 4096 of each other: 5 x 5 x 5 buckets.
    const winners: number[] = [];
    for (const s of cands) {
      let lose = false;
      this.around(c.x[s], c.y[s], c.z[s], 2, (o) => {
        if (lose || o === s || this.viable[o] === 0) return;
        if (!(this.prio[o] < this.prio[s] || (this.prio[o] === this.prio[s] && c.cid[o] < c.cid[s]))) return;
        if (nearSq(wrapDelta(this.spotX[o], this.spotX[s], d.spanXZ), this.spotY[o] - this.spotY[s], wrapDelta(this.spotZ[o], this.spotZ[s], d.spanXZ)) < SS) lose = true;
      });
      if (!lose) winners.push(s);
    }
    // Cands were gathered in cid order, so winners are too. Free slots by ascending index.
    const free: number[] = [];
    for (let s = 0; s < d.cap && free.length < winners.length; s++) if (c.alive[s] === 0) free.push(s);
    const placed: number[] = [];
    const daughters: number[] = [];
    for (let k = 0; k < winners.length && k < free.length; k++) {
      if (this.nextCid + k > R3_CID_MAX) break;
      placed.push(winners[k]);
      daughters.push(free[k]);
    }
    const n = placed.length;
    const firstNew = this.nextCid;
    for (let k = 0; k < n; k++) this.birth(placed[k], daughters[k], this.nextCid + k);
    this.nextCid += n;
    this.braceNewborns(placed, daughters, firstNew);
    // Newborns join the cid order (their serials follow every older one, in the order k).
    for (let k = 0; k < n; k++) this.order[this.liveN++] = daughters[k];
  }

  /** Put cell s's daughter in slot `to` with serial `cid` (s is a division winner). */
  private birth(s: number, to: number, cid: number): void {
    const P = this.params;
    const c = this.cells;
    const d = this.dims;
    const seed = P.seed;
    const t = this.step;
    const entry = this.planAt(s, c.mode[s]);
    const act = entry & 15;
    const keep = act < 4;
    const half = c.store[s] >>> 1;
    c.store[s] -= half;
    this.clearSlot(to);
    c.alive[to] = 1;
    c.cid[to] = cid;
    c.x[to] = this.spotX[s];
    c.y[to] = this.spotY[s];
    c.z[to] = this.spotZ[s];
    c.vx[to] = c.vx[s];
    c.vy[to] = c.vy[s];
    c.vz[to] = c.vz[s];
    c.store[to] = half;
    c.kind[to] = P.kinds ? (entry >>> 12) & 3 : KIND_PLAIN;
    c.fam[to] = c.fam[s];
    c.orient[to] = this.dirD[s];
    c.made[to] = c.mode[s];
    for (let k = 0; k < 4; k++) this.BR[k][to] = R3_NONE;
    // Genes, each changed by mutStep with chance mut (draws keyed on the mother's serial).
    const genes = ['gChase', 'gDrive', 'gTurn', 'gLift'] as const;
    for (let g = 0; g < 4; g++) {
      let v = c[genes[g]][s];
      const r = roamHash(seed, t, c.cid[s], R3_CH.MUT + g);
      if ((r & 0xffff) < P.mutQ16) v = clampI(v + (((r >>> 16) & 1) !== 0 ? P.mutStep : -P.mutStep), -R3_GENE_MAX, R3_GENE_MAX);
      c[genes[g]][to] = v;
    }
    this.copyPlan(s, to, keep ? P.planMutQ16 >>> 3 : P.planMutQ16);
    if (keep) {
      c.mode[to] = (entry >>> 4) & 15;
      c.mother[to] = s;
      c.gx[to] = (c.gx[s] + DX[this.dirD[s]]) | 0;
      c.gy[to] = (c.gy[s] + DY[this.dirD[s]]) | 0;
      c.yaw[to] = c.yaw[s];
      c.pitch[to] = c.pitch[s];
      c.turnYaw[to] = c.turnYaw[s];
      c.turnPitch[to] = c.turnPitch[s];
      c.since[to] = c.since[s];
      c.root[to] = c.root[s];
    } else {
      c.mode[to] = 0;
      c.mother[to] = R3_NONE;
      const ox = wrapDelta(this.spotX[s], c.x[s], d.spanXZ);
      const oy = this.spotY[s] - c.y[s];
      const oz = wrapDelta(this.spotZ[s], c.z[s], d.spanXZ);
      c.yaw[to] = angle10(ox, oz);
      c.pitch[to] = pitchOf(isqrtFast((Math.imul(ox, ox) + Math.imul(oz, oz)) >>> 0), oy); // |o| about 1024
      c.since[to] = (t + 1) | 0;
      c.root[to] = to;
      this.releases++;
    }
    c.mode[s] = (entry >>> 8) & 15;
    this.divisions++;
  }

  /** The daughter's plan: the mother's, with chance rateQ16/65536 one entry changed in one field to a different value. */
  private copyPlan(s: number, to: number, rateQ16: number): void {
    const P = this.params;
    const c = this.cells;
    for (let k = 0; k < 8; k++) this.PL[k][to] = this.PL[k][s];
    const seed = P.seed;
    const t = this.step;
    const cid = c.cid[s];
    const r = roamHash(seed, t, cid, R3_CH.PLAN);
    if ((r & 0xffff) >= rateQ16) return;
    const m = (r >>> 16) & 15;
    const field = umod(roamHash(seed, t, cid, R3_CH.PLAN_FIELD), P.planFields);
    const h = roamHash(seed, t, cid, R3_CH.PLAN_NEW);
    const e = this.planAt(s, m);
    const act0 = e & 15, child0 = (e >>> 4) & 15, next0 = (e >>> 8) & 15, kind0 = (e >>> 12) & 3;
    let ne: number;
    if (field === 0) ne = planEntry(umod(act0 + 1 + umod(h, PLAN_REST), PLAN_REST + 1), child0, next0, kind0);
    else if (field === 1) ne = planEntry(act0, (child0 + 1 + umod(h, 15)) & 15, next0, kind0);
    else if (field === 2) ne = planEntry(act0, child0, (next0 + 1 + umod(h, 15)) & 15, kind0);
    else ne = planEntry(act0, child0, next0, umod(kind0 + 1 + umod(h, 2), 3));
    const pw = this.PL[m >> 1];
    const w = pw[to];
    pw[to] = ((m & 1) === 0 ? (w & 0xffff0000) | ne : (w & 0xffff) | (ne << 16)) | 0;
  }

  /**
   * Braces for this step's kept daughters, to cells of the body (born before this step) at the lattice offsets of
   * BRACE_OFFSETS from the daughter's place, the mother excepted. A daughter asks its four best partners by (pair draw,
   * partner cid); a partner grants its free places to the requests of lowest (pair draw, daughter cid); a granted brace fills
   * the daughter's places in her order and the partner's free places in ascending index, in its order. Daughters of the
   * same step do not brace each other (they are not in the hash).
   */
  private braceNewborns(mothers: readonly number[], daughters: readonly number[], firstNew: number): void {
    const P = this.params;
    const c = this.cells;
    const seed = P.seed;
    const t = this.step;
    type Req = { d: number; p: number; h: number; rest: number };
    const reqs: Req[] = [];
    for (let k = 0; k < mothers.length; k++) {
      const s = mothers[k];
      const to = daughters[k];
      if (c.mother[to] !== s) continue;
      const r = c.root[to];
      const gx = c.gx[to], gy = c.gy[to];
      const mine: Req[] = [];
      // Lattice offsets up to 2 from the daughter, 3 from the mother: within 4096 of the mother, in her 5 x 5 x 5 buckets.
      this.around(c.x[s], c.y[s], c.z[s], 2, (o) => {
        // A newborn of this step can sit in a slot the hash still lists for the cell that died there: skip by serial.
        if (o === s || c.cid[o] >= firstNew || c.root[o] !== r) return;
        // An i32 difference, wrapping as the WGSL twin's does.
        const ox = (c.gx[o] - gx) | 0, oy = (c.gy[o] - gy) | 0;
        for (const [bx, by, rest] of BRACE_OFFSETS) {
          if (bx === ox && by === oy) { mine.push({ d: to, p: o, h: pairHash(seed, t, c.cid[to], c.cid[o], R3_CH.BRACE), rest }); break; }
        }
      });
      mine.sort((a, b) => a.h - b.h || c.cid[a.p] - c.cid[b.p]);
      for (let i = 0; i < mine.length && i < 4; i++) reqs.push(mine[i]);
    }
    if (reqs.length === 0) return;
    // Partners grant by (pair draw, daughter cid).
    const byP = new Map<number, Req[]>();
    for (const q of reqs) { const l = byP.get(q.p); if (l) l.push(q); else byP.set(q.p, [q]); }
    const granted = new Set<Req>();
    for (const [p, list] of byP) {
      list.sort((a, b) => a.h - b.h || c.cid[a.d] - c.cid[b.d]);
      let freeN = 0;
      for (const b of this.BR) if (b[p] < 0) freeN++;
      let k = 0;
      for (let j = 0; j < 4 && k < list.length && k < freeN; j++) {
        if (this.BR[j][p] >= 0) continue;
        const q = list[k++];
        this.BR[j][p] = q.d;
        this.RS[j][p] = q.rest;
        granted.add(q);
      }
    }
    // Daughters fill their places in their own order (reqs holds each daughter's list in order).
    const filled = new Map<number, number>();
    for (const q of reqs) {
      if (!granted.has(q)) continue;
      const j = filled.get(q.d) ?? 0;
      this.BR[j][q.d] = q.p;
      this.RS[j][q.d] = q.rest;
      filled.set(q.d, j + 1);
    }
  }

  // ------------------------------------------------------------------------------------------------------ stage: snow

  /**
   * A patch of marine snow from the reservoir: centre field voxel (x, z) from `rnd`, layer from `rndY` within
   * [snowLo, fy - 1]; the field voxels within patchRadius of the centre that are inside the column share `amount` equally,
   * the centre keeping the rest. (z takes 16 bits of the draw; fz is at most 256.)
   */
  private dropPatch(rnd: number, rndY: number, amount: number): void {
    const P = this.params;
    const d = this.dims;
    const vx = umod(rnd, d.fx);
    const vz = umod(rnd >>> 16, d.fz);
    const vy = P.snowLo + umod(rndY, d.fy - P.snowLo);
    const r = P.patchRadius;
    const water = this.fields.waterFood;
    let k = 0;
    for (let oy = -r; oy <= r; oy++) for (let oz = -r; oz <= r; oz++) for (let ox = -r; ox <= r; ox++) {
      if (ox * ox + oy * oy + oz * oz > r * r) continue;
      const yy = vy + oy;
      if (yy < 0 || yy >= d.fy) continue;
      k++;
    }
    const each = udiv(amount, k);
    for (let oy = -r; oy <= r; oy++) for (let oz = -r; oz <= r; oz++) for (let ox = -r; ox <= r; ox++) {
      if (ox * ox + oy * oy + oz * oz > r * r) continue;
      const yy = vy + oy;
      if (yy < 0 || yy >= d.fy) continue;
      water[(yy * d.fz + ((vz + oz) & (d.fz - 1))) * d.fx + ((vx + ox) & (d.fx - 1))] += each;
    }
    water[(vy * d.fz + vz) * d.fx + vx] += amount - each * k;
    this.reservoir -= amount;
    this.patches++;
  }

  /**
   * The scheduled patch: on every patchEvery-th step after 0, when the reservoir can pay. With feeding grounds the
   * patch's draw picks one of the grounds; that ground's column is a draw keyed on the hold the step is in (slid along
   * the ground's direction when the grounds drift), and the patch falls within one field voxel of it.
   */
  snow(): void {
    const P = this.params;
    const t = this.step;
    if (!(t > 0 && umod(t, P.patchEvery) === 0 && this.reservoir >= P.patchFood)) return;
    let rnd = roamHash(P.seed, t, 0, R3_CH.PATCH);
    if (P.grounds > 0) {
      const d = this.dims;
      const g = umod(rnd, P.grounds);
      const col = roamHash(P.seed, udiv(t, P.groundsHold), g, R3_CH.GROUND);
      // Drift: the ground has slid floor(t / groundsDrift) columns along its direction (0 +x, 1 -x, 2 +z, 3 -z), taken
      // modulo the axis so going back n columns is going on (axis - n).
      let ox = 0, oz = 0;
      if (P.groundsDrift > 0) {
        const dir = roamHash(P.seed, 0, g, R3_CH.GROUND_DIR) & 3;
        const n = udiv(t, P.groundsDrift);
        if (dir === 0) ox = umod(n, d.fx);
        else if (dir === 1) ox = d.fx - umod(n, d.fx);
        else if (dir === 2) oz = umod(n, d.fz);
        else oz = d.fz - umod(n, d.fz);
      }
      // fx and fz are powers of two up to 128: both sums stay small, and the pair packs into the word dropPatch reads.
      const vx = umod(umod(col, d.fx) + umod(rnd >>> 8, 3) + d.fx - 1 + ox, d.fx);
      const vz = umod(umod(col >>> 16, d.fz) + umod(rnd >>> 12, 3) + d.fz - 1 + oz, d.fz);
      rnd = (vx | (vz << 16)) >>> 0;
    }
    this.dropPatch(rnd, roamHash(P.seed, t, 0, R3_CH.PATCH_Y), P.patchFood);
  }

  // ------------------------------------------------------------------------------------------------------ stage: fieldsStep

  /**
   * The fields, once a step: snow sinks (floor(food sinkQ10 / 1024) of each field voxel of water moves one field layer down,
   * the rest stays); what sinks from the bottom layer settles on the T x T floor tiles under the voxel (T = fieldTiles: an
   * equal share each, the remainder one unit each to the tiles after a hashed start, in the order z then x within the
   * voxel); each floor tile sends a hashed rounding of its food times recycleQ16 / 65536 back to the reservoir; then the
   * scent relaxes. At fieldTiles 2 that is four tiles and a quarter each.
   */
  fieldsStep(): void {
    const P = this.params;
    const d = this.dims;
    const water = this.fields.waterFood;
    const floor = this.fields.floorFood;
    const down = this.down;
    const layer = d.fx * d.fz;
    // Tiles of a field voxel: T a side, T2 = T^2 under it (4, 16 or 64).
    const F = d.fieldLog, T = d.fieldTiles, T2 = T * T;
    const seed = P.seed;
    const t = this.step;
    const sq = P.sinkQ10;
    for (let v = 0; v < d.fieldCount; v++) {
      const w = water[v];
      if (w === 0) { down[v] = 0; continue; }
      // w <= matter times sinkQ10: under 2^32 (roam3dParams). `p` is that u32's bit pattern (Math.imul gives an i32, so
      // it reads negative from 2^31), and the mask and the unsigned shift below read it as the u32. The fraction moves
      // one more unit by a draw, so a voxel holding less than 1024 / sinkQ10 still sinks (on average at the same rate).
      // floor(w s / 1024) + 1 <= w whenever the fraction is not 0, as s < 1024 then.
      const p = Math.imul(w, sq);
      const fr = p & 1023;
      down[v] = (p >>> 10) + (fr !== 0 && (roamHash(seed, t, v, R3_CH.SINK) & 1023) < fr ? 1 : 0);
    }
    for (let v = 0; v < d.fieldCount; v++) {
      const above = v + layer < d.fieldCount ? down[v + layer] : 0;
      water[v] = water[v] - down[v] + above;
    }
    const rq = P.recycleQ16;
    let back = 0;
    for (let tz = 0; tz < d.size; tz++) {
      for (let tx = 0; tx < d.size; tx++) {
        const ti = tz * d.size + tx;
        const f = floor[ti];
        let b = 0;
        if (f > 0 && rq > 0) {
          // floor(f rq / 65536) exactly, in two halves: (f >> 16) rq is under 2^30 (f <= 2^30, rq < 2^16), (f & 0xffff) rq
          // under 2^32 as a u32.
          const lo = Math.imul(f & 0xffff, rq) >>> 0;
          b = Math.imul(f >>> 16, rq) + (lo >>> 16);
          if ((roamHash(seed, t, ti, R3_CH.RECYCLE) & 0xffff) < (lo & 0xffff)) b++;
        }
        // The tile's bottom field voxel, and the tile's place 0..T2 - 1 within it. `idx - k0` runs over every residue
        // of T2, so exactly dn mod T2 tiles take the extra unit and the T2 tiles take dn between them.
        const v0 = (tz >> F) * d.fx + (tx >> F);
        const dn = down[v0];
        const k0 = roamHash(seed, t, v0, R3_CH.SETTLE) & (T2 - 1);
        const idx = ((tz & (T - 1)) << F) | (tx & (T - 1));
        floor[ti] = f - b + (dn >>> (2 * F)) + (((idx - k0) & (T2 - 1)) < (dn & (T2 - 1)) ? 1 : 0);
        back += b;
      }
    }
    this.reservoir += back;
    if (P.scentIters > 0) this.relaxScent();
  }

  /**
   * The scent source of each field voxel (its water food, and in the bottom layer the food on the T x T floor tiles under
   * it, held to R3_SCENT_FOOD_CAP, times R3_SCENT_SCALE), then scentIters passes of the 6-neighbour stencil on the field
   * grid (x and z wrap, y closed), each reading the pass before.
   */
  private relaxScent(): void {
    const P = this.params;
    const d = this.dims;
    const water = this.fields.waterFood;
    const floor = this.fields.floorFood;
    const src = this.source;
    const layer = d.fx * d.fz;
    const F = d.fieldLog, T = d.fieldTiles;
    for (let v = 0; v < d.fieldCount; v++) {
      let f = water[v];
      if (v < layer) {
        const vx = v % d.fx;
        const vz = (v - vx) / d.fx;
        // Whole amounts of matter, so the sum is exact in any order (and under 2^31: they are parts of one total).
        for (let j = 0; j < T; j++) {
          const row = ((vz << F) + j) * d.size + (vx << F);
          for (let i = 0; i < T; i++) f += floor[row + i];
        }
      }
      src[v] = (f > R3_SCENT_FOOD_CAP ? R3_SCENT_FOOD_CAP : f) * R3_SCENT_SCALE;
    }
    let a = this.fields.scent;
    let b = this.scentNext;
    for (let it = 0; it < P.scentIters; it++) {
      this.scentPass(a, b);
      const tmp = a; a = b; b = tmp;
    }
    if (a !== this.fields.scent) { this.fields.scent.set(a); }
    else this.scentNext = b;
  }

  /**
   * One pass of the scent stencil, from `a` into `b`: m = floor((6 own + the six neighbours) / 12), where a neighbour past
   * the floor or the surface is the voxel itself; then m - (m >> shift) + source, held to R3_SCENT_MAX. (The sum is under
   * 2^24, and `div12` is its exact floor.)
   */
  private scentPass(a: Uint32Array, b: Uint32Array): void {
    const d = this.dims;
    const src = this.source;
    const sh = this.params.scentDecayShift;
    const layer = d.fx * d.fz;
    // The stencil runs on the field grid (named cx, cy, cz below, as when the two grids were one).
    const cx = d.fx, cz = d.fz, cy = d.fy;
    const mz = cz - 1;
    for (let vy = 0; vy < cy; vy++) {
      // A missing neighbour past the floor or the surface is the voxel itself: an offset of 0.
      const up = vy + 1 < cy ? layer : 0;
      const dn = vy > 0 ? layer : 0;
      for (let vz = 0; vz < cz; vz++) {
        const row = (vy * cz + vz) * cx;
        const dN = (vy * cz + ((vz + 1) & mz)) * cx - row;
        const dS = (vy * cz + ((vz - 1) & mz)) * cx - row;
        const last = row + cx - 1;
        // The two ends of the row wrap in x; the inside does not.
        {
          const i = row;
          const m = div12(6 * a[i] + a[i + 1] + a[last] + a[i + dN] + a[i + dS] + a[i + up] + a[i - dn]);
          const v = m - (m >>> sh) + src[i];
          b[i] = v > R3_SCENT_MAX ? R3_SCENT_MAX : v;
        }
        for (let i = row + 1; i < last; i++) {
          const m = div12(6 * a[i] + a[i + 1] + a[i - 1] + a[i + dN] + a[i + dS] + a[i + up] + a[i - dn]);
          const v = m - (m >>> sh) + src[i];
          b[i] = v > R3_SCENT_MAX ? R3_SCENT_MAX : v;
        }
        {
          const i = last;
          const m = div12(6 * a[i] + a[row] + a[i - 1] + a[i + dN] + a[i + dS] + a[i + up] + a[i - dn]);
          const v = m - (m >>> sh) + src[i];
          b[i] = v > R3_SCENT_MAX ? R3_SCENT_MAX : v;
        }
      }
    }
  }

  // ------------------------------------------------------------------------------------------------------ the step

  stepOnce(): void {
    const P = this.params;
    this.labelBodies();
    this.bodyStats();
    this.commands();
    for (let sub = 0; sub < P.substeps; sub++) this.mechanicsSubstep(sub);
    this.buildHash();
    this.eatWater();
    this.eatFloor();
    this.upkeep();
    if (P.drain > 0) this.touch();
    this.flow();
    this.die();
    this.divide();
    this.snow();
    this.fieldsStep();
    // The step is a u32: it wraps from 0xffffffff to 0 (contract section 2).
    this.step = (this.step + 1) >>> 0;
  }

  advance(steps: number): void {
    for (let i = 0; i < steps; i++) this.stepOnce();
  }

  // ------------------------------------------------------------------------------------------------------ reading

  /** Total matter minus what the fields, the cells and the reservoir hold: 0 when matter is conserved. */
  residual(): number {
    let sum = this.reservoir;
    for (const v of this.fields.floorFood) sum += v;
    for (const v of this.fields.waterFood) sum += v;
    const c = this.cells;
    for (let s = 0; s < this.dims.cap; s++) if (c.alive[s]) sum += c.store[s] >>> 0;
    return this.params.matter - sum;
  }

  census(): Roam3dCensus {
    const c = this.cells;
    const d = this.dims;
    let floorFood = 0, waterFood = 0, held = 0, cells = 0, off = 0, ySum = 0, shells = 0, mouths = 0;
    let chase = 0, drive = 0, turn = 0, lift = 0;
    for (const v of this.fields.floorFood) floorFood += v;
    for (const v of this.fields.waterFood) waterFood += v;
    const sizes = new Map<number, number>();
    for (let s = 0; s < d.cap; s++) {
      if (!c.alive[s]) continue;
      cells++;
      held += c.store[s];
      if (c.y[s] > 2 * R3_U) off++;
      ySum += c.y[s];
      chase += c.gChase[s]; drive += c.gDrive[s]; turn += c.gTurn[s]; lift += c.gLift[s];
      if (c.kind[s] === KIND_SHELL) shells++;
      else if (c.kind[s] === KIND_MOUTH) mouths++;
      sizes.set(c.root[s], (sizes.get(c.root[s]) ?? 0) + 1);
    }
    let largest = 0, singles = 0;
    for (const n of sizes.values()) { if (n > largest) largest = n; if (n === 1) singles++; }
    const per = (x: number): number => (cells > 0 ? x / cells : 0);
    return {
      step: this.step, cells, bodies: sizes.size, largest, singles, floorFood, waterFood, held, reservoir: this.reservoir,
      residual: this.params.matter - floorFood - waterFood - held - this.reservoir,
      offFloor: off, offFloorShare: per(off), meanY: per(ySum) / R3_U,
      chase: per(chase), drive: per(drive), turn: per(turn), lift: per(lift), shells, mouths,
      divisions: this.divisions, releases: this.releases, deaths: this.deaths, worn: this.worn, patches: this.patches,
      drained: this.drained, aiming: this.aiming, ccRounds: this.lastCcRounds, ccUnconverged: this.ccUnconverged,
    };
  }

  /** The state digest: rule version, scalars, every cell field over all slots, the three resource fields. */
  digest(): string {
    return roam3dDigest({ step: this.step, nextCid: this.nextCid, reservoir: this.reservoir, extra: [] }, CELL_FIELDS, this.cells, this.fields);
  }

  /** Live slots in ascending cid order (a copy). */
  liveSlots(): number[] {
    return Array.from(this.order.subarray(0, this.liveN));
  }

  /**
   * A copy of the whole state (as the digest covers it), bound to this world's geometry and rule params, so that
   * `restore` can refuse it in a world it does not belong to.
   */
  snapshot(): Roam3dSnapshot {
    const cells = {} as Record<string, Int32Array>;
    for (const f of CELL_FIELDS) cells[f] = this.cells[f].slice();
    const snap: Roam3dSnapshot = {
      size: this.dims.size, height: this.dims.height, cap: this.dims.cap, paramsKey: this.paramsKey,
      step: this.step, nextCid: this.nextCid, reservoir: this.reservoir,
      cells: cells as Roam3dCells,
      fields: { floorFood: this.fields.floorFood.slice(), waterFood: this.fields.waterFood.slice(), scent: this.fields.scent.slice() },
    };
    // Only when it is not 2: a 2-tile world's snapshot keeps exactly the keys it had before fieldTiles existed.
    if (this.dims.fieldTiles !== 2) snap.fieldTiles = this.dims.fieldTiles;
    return snap;
  }

  /**
   * Load a snapshot into this world: the scalars, every cell field and the three fields. Everything is checked first, by
   * `checkRoam3dState` (which `Roam3dGpu.upload` runs too), so a refused snapshot leaves the world as it was. The step is
   * a u32: any whole number from 0 up is taken modulo 2^32. The cid order is rebuilt from the cells, so a world restored
   * from another's snapshot steps exactly as that one does.
   */
  restore(state: Roam3dSnapshot): void {
    const d = this.dims;
    checkRoam3dState(state, d, this.params, this.paramsKey);
    const src = state.cells;
    const fl = state.fields;
    // Checked: now write.
    this.step = state.step % 0x100000000;
    this.nextCid = state.nextCid;
    this.reservoir = state.reservoir;
    for (const f of CELL_FIELDS) this.cells[f].set(src[f]);
    this.fields.floorFood.set(fl.floorFood);
    this.fields.waterFood.set(fl.waterFood);
    this.fields.scent.set(fl.scent);
    const live: number[] = [];
    for (let s = 0; s < d.cap; s++) if (this.cells.alive[s]) live.push(s);
    live.sort((a, b) => this.cells.cid[a] - this.cells.cid[b]);
    this.order.set(live);
    this.liveN = live.length;
  }

  /** Test hook: labels only (start of a step), returning the rounds used. */
  _labelOnly(): number {
    this.labelBodies();
    return this.lastCcRounds;
  }
}

// ---------------------------------------------------------------------------------------------------------- state check

/** Rest lengths a brace can have (BRACE_OFFSETS). */
const BRACE_RESTS: ReadonlySet<number> = new Set(BRACE_OFFSETS.map((o) => o[2]));
/**
 * Throw unless `state` is one the step can hold, in this geometry and under these params; nothing is written. `restore`
 * and `Roam3dGpu.upload` both run it before their first write, so neither twin ever loads a state that takes an index
 * out of range. Every bound is one a state produced by the step (from founders) keeps, so no such state is refused:
 * - geometry (size, height, cap, and fieldTiles, where absent is 2), params key, array lengths (waterFood and scent
 *   have `fieldCount` entries); step a whole number >= 0; 1 <= nextCid <= R3_CID_MAX + 1; reservoir in
 *   [0, matter]; scent <= R3_SCENT_MAX; matter adds up exactly;
 * - a dead slot is zero in every field; a live slot has alive = 1 and a distinct cid in [1, nextCid);
 * - x and z in [0, spanXZ), y in [0, spanY]; each velocity component within vMax and the speed too (vx^2 + vy^2 + vz^2
 *   <= vMax^2); remainders in [-15, 15];
 * - yaw in [0, 1023], pitch in [-R3_PITCH_MAX, R3_PITCH_MAX], turnYaw and turnPitch within R3_TURN_MAX;
 * - genes in [-R3_GENE_MAX, R3_GENE_MAX]; store in [0, matter]; kind 0..2 (0 without kinds); fam 1..65535;
 * - mode and made 0..15, orient 0..3;
 * - each plan entry (16 bits of a plan word) has bits 14-15 clear, act 0..8 and kind 0..2 (0 without kinds);
 * - mother: -1 or a live slot other than the cell itself;
 * - braces: -1 with rest 0, or a live slot other than the cell, listed once, braced back exactly once with the same rest,
 *   and that rest one of BRACE_OFFSETS' lengths (1024, 1448, 2048);
 * - root: a live slot that is its own root. Roots are not otherwise checked against the links: the first stage of every
 *   step (labelBodies, on both twins) recomputes every live cell's root before anything reads it.
 * Not bounded (any i32 is legal): since (a u32 step), gx and gy (lattice places, unbounded in principle).
 */
export function checkRoam3dState(state: Roam3dSnapshot, d: Roam3dDims, P: Readonly<Roam3dParams>, paramsKey: string, who = 'softroam3d restore'): void {
  const fail = (why: string): never => { throw new Error(`${who}: ${why}`); };
  if (typeof state !== 'object' || state === null) fail('no snapshot');
  // Only an absent fieldTiles reads as 2 (null or anything else is compared as it is, and so refused).
  const tiles = state.fieldTiles === undefined ? 2 : state.fieldTiles;
  if (state.size !== d.size || state.height !== d.height || state.cap !== d.cap || tiles !== d.fieldTiles) {
    fail(`geometry ${state.size}x${state.size}x${state.height} cap ${state.cap} fieldTiles ${String(tiles)} is not ${d.size}x${d.size}x${d.height} cap ${d.cap} fieldTiles ${d.fieldTiles}`);
  }
  if (state.paramsKey !== paramsKey) fail('the snapshot was made under other params');
  if (typeof state.step !== 'number' || !Number.isSafeInteger(state.step) || state.step < 0) fail(`step ${String(state.step)}`);
  if (typeof state.nextCid !== 'number' || !Number.isSafeInteger(state.nextCid) || state.nextCid < 1 || state.nextCid > R3_CID_MAX + 1) fail(`nextCid ${String(state.nextCid)}`);
  if (typeof state.reservoir !== 'number' || !Number.isSafeInteger(state.reservoir) || state.reservoir < 0 || state.reservoir > P.matter) fail(`reservoir ${String(state.reservoir)}`);
  const src = state.cells;
  if (typeof src !== 'object' || src === null) fail('no cells');
  for (const f of CELL_FIELDS) {
    const a = src[f];
    if (!(a instanceof Int32Array) || a.length !== d.cap) fail(`cell field ${f} is not an Int32Array of ${d.cap}`);
  }
  const fl = state.fields;
  if (typeof fl !== 'object' || fl === null) fail('no fields');
  const fieldLen: [keyof Roam3dFields, number][] = [['floorFood', d.floorCount], ['waterFood', d.fieldCount], ['scent', d.fieldCount]];
  for (const [k, n] of fieldLen) if (!(fl[k] instanceof Uint32Array) || fl[k].length !== n) fail(`field ${k} is not a Uint32Array of ${n}`);
  let total = state.reservoir;
  for (const v of fl.floorFood) total += v;
  for (const v of fl.waterFood) total += v;
  for (const v of fl.scent) if (v > R3_SCENT_MAX) fail('scent past R3_SCENT_MAX');
  const alive = src.alive, cid = src.cid;
  const BR = [src.brace0, src.brace1, src.brace2, src.brace3];
  const RS = [src.braceRest0, src.braceRest1, src.braceRest2, src.braceRest3];
  const PL = [src.plan0, src.plan1, src.plan2, src.plan3, src.plan4, src.plan5, src.plan6, src.plan7];
  const seen = new Set<number>();
  const live = (v: number): boolean => v >= 0 && v < d.cap && alive[v] === 1;
  const within = (s: number, f: Roam3dCellField, lo: number, hi: number): void => {
    const v = src[f][s];
    if (v < lo || v > hi) fail(`slot ${s} ${f} = ${v} (${lo} to ${hi})`);
  };
  const vMax2 = P.vMax * P.vMax;
  const kindMax = P.kinds ? KIND_MOUTH : KIND_PLAIN;
  for (let s = 0; s < d.cap; s++) {
    if (alive[s] === 0) {
      for (const f of CELL_FIELDS) if (src[f][s] !== 0) fail(`dead slot ${s} has ${f} = ${src[f][s]}`);
      continue;
    }
    if (alive[s] !== 1) fail(`slot ${s} alive = ${alive[s]}`);
    if (cid[s] < 1 || cid[s] >= state.nextCid || seen.has(cid[s])) fail(`slot ${s} cid ${cid[s]}`);
    seen.add(cid[s]);
    within(s, 'x', 0, d.spanXZ - 1);
    within(s, 'z', 0, d.spanXZ - 1);
    within(s, 'y', 0, d.spanY);
    for (const f of ['vx', 'vy', 'vz'] as const) within(s, f, -P.vMax, P.vMax);
    if (src.vx[s] * src.vx[s] + src.vy[s] * src.vy[s] + src.vz[s] * src.vz[s] > vMax2) fail(`slot ${s} speed past vMax ${P.vMax}`);
    for (const f of ['remX', 'remY', 'remZ'] as const) within(s, f, -15, 15);
    within(s, 'yaw', 0, 1023);
    within(s, 'pitch', -R3_PITCH_MAX, R3_PITCH_MAX);
    within(s, 'turnYaw', -R3_TURN_MAX, R3_TURN_MAX);
    within(s, 'turnPitch', -R3_TURN_MAX, R3_TURN_MAX);
    for (const f of ['gChase', 'gDrive', 'gTurn', 'gLift'] as const) within(s, f, -R3_GENE_MAX, R3_GENE_MAX);
    within(s, 'store', 0, P.matter);
    total += src.store[s];
    within(s, 'kind', 0, kindMax);
    within(s, 'fam', 1, 0xffff);
    within(s, 'mode', 0, PLAN_MODES - 1);
    within(s, 'made', 0, PLAN_MODES - 1);
    within(s, 'orient', 0, 3);
    for (let k = 0; k < 8; k++) {
      const w = PL[k][s];
      for (const e of [w & 0xffff, w >>> 16]) {
        if ((e & 0xc000) !== 0 || (e & 15) > PLAN_REST || ((e >>> 12) & 3) > kindMax) fail(`slot ${s} plan${k} = ${w} has an invalid entry ${e}`);
      }
    }
    const m = src.mother[s];
    if (m !== R3_NONE && (!live(m) || m === s)) fail(`slot ${s} mother ${m}`);
    const r = src.root[s];
    if (!live(r) || src.root[r] !== r) fail(`slot ${s} root ${r}`);
    for (let k = 1; k < 4; k++) for (let j = 0; j < k; j++) if (BR[k][s] !== R3_NONE && BR[j][s] === BR[k][s]) fail(`slot ${s} braces ${BR[k][s]} twice`);
    for (let k = 0; k < 4; k++) {
      const p = BR[k][s];
      const rest = RS[k][s];
      if (p === R3_NONE) {
        if (rest !== 0) fail(`slot ${s} brace${k} is empty but its rest is ${rest}`);
        continue;
      }
      if (!live(p) || p === s) fail(`slot ${s} brace${k} ${p}`);
      if (!BRACE_RESTS.has(rest)) fail(`slot ${s} braceRest${k} ${rest}`);
      let back = 0;
      for (let j = 0; j < 4; j++) {
        if (BR[j][p] !== s) continue;
        back++;
        if (RS[j][p] !== rest) fail(`slot ${s} brace to ${p} has rest ${rest}, its partner's ${RS[j][p]}`);
      }
      if (back !== 1) fail(`slot ${s} brace to ${p} is not mutual`);
    }
  }
  if (total !== P.matter) fail(`matter adds up to ${total}, not ${P.matter}`);
}

// ---------------------------------------------------------------------------------------------------------- a populated world

export interface Roam3dFoundOptions {
  /**
   * Founders in all, from 0 to cap. Default: 160 for a floor of 128 by 128 tiles, scaled with the floor area, and never
   * more than cap (a world 256 or 512 tiles wide with few slots would otherwise be asked for more founders than it has
   * slots; up to 128 tiles the scaled count is at most 160, under the smallest cap).
   */
  founders?: number;
  /**
   * Where founders start in height. 'neutral' (the default): each at its own neutral height. 'floor': every founder at
   * y = R3_RADIUS (half a tile above the floor), whatever its lift; nothing else changes and no draw is added.
   */
  place?: 'neutral' | 'floor';
}

/**
 * A world with its founders: one-cell founders at hashed, spaced positions, the planted plans of R3_PLAN_ORDER taking
 * turns, Roam's chaser genes, and a lift drawn on the seed and the founder's number, each founder placed at its own
 * neutral height (or on the floor with `place: 'floor'`). Founding runs on the host only: both twins load the state it
 * makes. Its arithmetic is still overflow-free integers, apart from the spacing `gap`, which is formed once in doubles.
 * The gap is half the side over the square root of the count, held to R3_GAP_MAX (45 tiles): a few founders in a 256-
 * or 512-tile world would otherwise ask for a gap whose sum of two squares (`2 * gap^2`) does not fit a u32.
 */
export function foundRoam3d(cfg: Roam3dConfig, opts: Roam3dFoundOptions = {}): Roam3dWorld {
  const w = new Roam3dWorld(cfg);
  const d = w.dims;
  const seed = w.params.seed;
  const n = opts.founders ?? Math.min(d.cap, Math.max(R3_PLAN_ORDER.length, Math.round((160 * d.floorCount) / (128 * 128))));
  // A count that is not a whole number from 0 to the cap would loop for ever (Infinity) or found nothing in silence (NaN, negative).
  if (!Number.isSafeInteger(n) || n < 0 || n > d.cap) throw new RangeError(`softroam3d: founders must be a whole number from 0 to cap (${d.cap}), not ${String(n)}`);
  const out: Roam3dFounder[] = [];
  const place = opts.place ?? 'neutral';
  if (place !== 'neutral' && place !== 'floor') throw new Error(`softroam3d: invalid place ${String(place)}`);
  // Host-side, once: IEEE square root is correctly rounded, so this is the same on every host. The hold only binds past
  // 128 tiles (at 128 the widest gap with a pair to test is 46340 itself, at 2 founders): under 8 founders at 256 tiles,
  // under 32 at 512.
  const gap = Math.min(Math.floor((0.5 * d.spanXZ) / Math.sqrt(n)), R3_GAP_MAX);
  const pos: number[] = [];
  for (let tries = 0; out.length < n && tries < 40 * n; tries++) {
    const x = umod(roamHash(seed, 0, tries, R3_CH.FOUND + 3), d.spanXZ);
    const z = umod(roamHash(seed, 0, tries, R3_CH.FOUND + 4), d.spanXZ);
    let ok = true;
    for (let k = 0; k < pos.length && ok; k += 2) {
      const dx = wrapDelta(x, pos[k], d.spanXZ);
      const dz = wrapDelta(z, pos[k + 1], d.spanXZ);
      if (!r3Spaced(dx, dz, gap)) ok = false;
    }
    if (!ok) continue;
    const j = out.length;
    const lift = umod(roamHash(seed, 0, j, R3_CH.FOUND + 5), 2 * R3_GENE_MAX + 1) - R3_GENE_MAX;
    // (lift + 512) <= 1024 times spanY <= 2^19: at most 2^29.
    const y = place === 'floor' ? R3_RADIUS : clampI(Math.imul(lift + R3_GENE_MAX, d.spanY) >> 10, R3_RADIUS, d.spanY - R3_RADIUS);
    const jt = j % R3_PLAN_ORDER.length;
    let plan: readonly number[] = R3_PLANS[R3_PLAN_ORDER[jt]];
    // With kinds: every other founder of a type (alternating by round) is marked. A marked founder is armoured (every
    // daughter it lets go is a shell) when its type's first act lets daughters go or in an odd round, else a hunter (its
    // first kept daughter is a mouth). Every default type keeps first, so the odd rounds make the shells.
    const round = Math.floor(j / R3_PLAN_ORDER.length);
    if (w.params.kinds && (jt + round) % 2 === 0) {
      plan = (plan[0] & 15) >= 4 || round % 2 === 1
        ? plan.map((e) => ((e & 15) >= 4 && (e & 15) < PLAN_REST ? e | (KIND_SHELL << 12) : e))
        : plan.map((e, m) => (m === 0 ? e | (KIND_MOUTH << 12) : e));
    }
    out.push({ x, y, z, ...R3_CHASER, lift, plan, family: jt + 1 });
    pos.push(x, z);
  }
  w.found(out);
  return w;
}
