/**
 * Worker protocol and pure controller for running `@bl/softroam3d-ref` off the main thread.
 *
 * Split from `kernel.worker.ts` so pacing, generation filtering, census cadence, frame-in-flight
 * gating, and zero-allocation buffer recycling can be unit-tested in Node/Vitest without Web Worker globals.
 */

import {
  foundRoam3d,
  foundRoam3dWorld,
  isRoam3dWorldId,
  KIND_PLAIN,
  packRenderCells,
  R3_CH,
  R3_GAP_MAX,
  R3_PLANS,
  R3_RADIUS,
  R3_RENDER_STRIDE,
  r3Spaced,
  roam3dConfigForWorld,
  roam3dWorldPreset,
  roamHash,
  Roam3dWorld,
  umod,
  wrapDelta,
  type Roam3dCensus,
  type Roam3dConfig,
  type Roam3dDims,
  type Roam3dFounder,
  type Roam3dWorldId,
} from '@bl/softroam3d-ref';
import type { Roam3dStats } from './provider.ts';

/** Canonical HUNT rules (shells, mouths, predation & sight) supported identically by CPU and GPU twins. */
export const ROAM3D_HUNT_OVERRIDES = Object.freeze({
  kinds: true,
  drain: 4,
  sight: 5,
  shellBite: 0.5,
} as const);

/**
 * What size is worth, the page's "What size is worth" choice. Both rules are optional keys applied on top of a world
 * preset in the lab only; the presets and every pinned digest are unchanged.
 * - `engulf`: a body at least twice another's size takes matter from it by touch (`drain`, `seal`; contract 4.7).
 * - `shelter`: a cell with covered sides wears out more slowly (`wearShelter`; contract 4.8).
 */
export type Roam3dSizeRule = 'none' | 'engulf' | 'shelter' | 'both' | 'hunt' | 'climb';
export const ROAM3D_SIZE_RULES: readonly Roam3dSizeRule[] = Object.freeze(['none', 'engulf', 'shelter', 'both', 'hunt', 'climb'] as const);
export const ROAM3D_PAGE_DEFAULT_SIZE: Roam3dSizeRule = 'both';
export const ROAM3D_ENGULF_OVERRIDES = Object.freeze({ drain: 1, seal: 150 } as const);
export const ROAM3D_SHELTER_OVERRIDES = Object.freeze({ wearShelter: 3 } as const);

/** Rung-4 hill-climb preset (`?preset=climb` / `?size=climb`): 160 identical 1-cell plain `speck` founders on WebGPU + CPU. */
export const ROAM3D_CLIMB_SPECK_PLAN: readonly number[] = Object.freeze([...R3_PLANS.speck]);
export const ROAM3D_CLIMB_BASE_GENES = Object.freeze({ chase: 256, drive: 64, turn: -128, lift: 0 } as const);
export const ROAM3D_CLIMB_OVERRIDES: Readonly<Partial<Roam3dConfig>> = Object.freeze({});

/** The size rule a URL value names (case-insensitive), or null when it is none of the six. */
export function parseRoam3dSizeRule(v: string | null | undefined): Roam3dSizeRule | null {
  const s = v?.toLowerCase();
  return (ROAM3D_SIZE_RULES as readonly string[]).includes(s as string) ? (s as Roam3dSizeRule) : null;
}
export const roam3dSizeEngulfs = (s: Roam3dSizeRule): boolean => s === 'engulf' || s === 'both';
/** The hunt stack runs on the CPU reference only (the GPU twin refuses its keys) and always has shells and mouths. */
export const roam3dSizeHunts = (s: Roam3dSizeRule): boolean => s === 'hunt';
/** The Rung-4 climb champion runs on both WebGPU and CPU from 100% identical 1-cell plain `speck` founders. */
export const roam3dSizeClimbs = (s: Roam3dSizeRule): boolean => s === 'climb';
/**
 * The hunt stack (super3d scratch line, 2026-12-03): hunters that cannot graze and eat at the edge of bodies up to sixteen
 * times their size (four units a step for each touching pair), sight, bodies that steer as one piece, sheltered wear, and upkeep four times the stock rate so a
 * cell has to keep eating. The original seed 50 run used drift100. See docs/softroam-2026-11-25/HUNTER-PANEL.md.
 */
export const ROAM3D_HUNT_STACK_OVERRIDES = Object.freeze({
  kinds: true, hunters: true, drain: 4, preyHi: 16, seal: 150, sight: 6, steer: true, wearShelter: 3, leakSide: 1 / 16, leakCell: 1 / 64,
} as const);
export const roam3dSizeShelters = (s: Roam3dSizeRule): boolean => s === 'shelter' || s === 'both';

/**
 * Where food falls, the page's "Where food falls" choice (contract 4.9). An optional pair of keys applied on top of a
 * world preset in the lab only; the presets and every pinned digest are unchanged.
 * - `everywhere`: each patch of snow lands on a column drawn afresh from the whole world (the rules as first built).
 * - `grounds`: snow lands only on 8 feeding grounds, each a column that stays put for 8,000 steps and then moves.
 * - `drift`: the same 8 grounds, but each slides one field column every 256 steps in its own direction and never jumps;
 *   bonded cells also share food 8 times faster.
 * - `drift100`: the hunter experiment combines faster drift with the original jumps every 8,000 steps.
 */
export type Roam3dFood = 'everywhere' | 'grounds' | 'drift' | 'drift100';
export const ROAM3D_FOODS: readonly Roam3dFood[] = Object.freeze(['everywhere', 'grounds', 'drift', 'drift100'] as const);
export const ROAM3D_PAGE_DEFAULT_FOOD: Roam3dFood = 'grounds';
export const ROAM3D_GROUNDS_OVERRIDES = Object.freeze({ grounds: 8, groundsHold: 8000 } as const);
/**
 * Drifting grounds: the hold is the longest the kernel takes, so within a million steps a ground only slides. `flow` 1/8
 * (the kernel's fastest; the worlds use 1/64) is the sharing rate the drift was measured best with.
 */
export const ROAM3D_DRIFT_OVERRIDES = Object.freeze({ grounds: 8, groundsHold: 1_000_000, groundsDrift: 256, flow: 1 / 8 } as const);

/** The food choice a URL value names (case-insensitive), or null for an unknown choice. */
export function parseRoam3dFood(v: string | null | undefined): Roam3dFood | null {
  const s = v?.toLowerCase();
  return (ROAM3D_FOODS as readonly string[]).includes(s as string) ? (s as Roam3dFood) : null;
}

/**
 * Build a world config for `/softroam3d/`: plain Phase A preset when `kinds` is false, or with shells & mouths enabled.
 * Engulfing works with kinds off (every cell of a big body is a mouth), so it replaces the hunting overrides.
 */
export function roam3dPageConfig(
  world: Roam3dWorldId,
  seed: number,
  kinds: boolean,
  size: Roam3dSizeRule = 'none',
  food: Roam3dFood = 'everywhere',
  steer = false,
): Roam3dConfig {
  const base = roam3dConfigForWorld(world, seed);
  if (roam3dSizeClimbs(size)) return withSteer({ ...base, ...ROAM3D_CLIMB_OVERRIDES }, steer);
  let cfg: Roam3dConfig = base;
  if (roam3dSizeHunts(size)) cfg = { ...cfg, ...ROAM3D_HUNT_STACK_OVERRIDES };
  else if (roam3dSizeEngulfs(size)) cfg = { ...cfg, ...ROAM3D_ENGULF_OVERRIDES };
  else if (kinds) cfg = { ...cfg, ...ROAM3D_HUNT_OVERRIDES };
  if (roam3dSizeShelters(size)) cfg = { ...cfg, ...ROAM3D_SHELTER_OVERRIDES };
  if (food === 'grounds') cfg = { ...cfg, ...ROAM3D_GROUNDS_OVERRIDES };
  else if (food === 'drift') cfg = { ...cfg, ...ROAM3D_DRIFT_OVERRIDES };
  else if (food === 'drift100') cfg = { ...cfg, ...ROAM3D_GROUNDS_OVERRIDES, groundsDrift: 100 };
  return withSteer(cfg, steer);
}

/**
 * Found a Soft Roam 3D world with 100% identical 1-cell plain `speck` founders (matching `foundUniform3d` in
 * `experiments/softroam3d-climb/lib.ts` bit for bit: zero multi-cell founder plans, zero pre-marked mouths/shells).
 */
export function foundRoam3dClimbConfig(cfg: Roam3dConfig, founderCount?: number): Roam3dWorld {
  const w = new Roam3dWorld(cfg);
  const d = w.dims;
  const seed = w.params.seed;
  const n = founderCount ?? Math.min(d.cap, Math.max(1, Math.round((160 * d.floorCount) / (128 * 128))));
  const gap = Math.min(Math.floor((0.5 * d.spanXZ) / Math.sqrt(Math.max(1, n))), R3_GAP_MAX);
  const pos: number[] = [];
  const founders: Roam3dFounder[] = [];
  const ySpan = Math.max(1, d.spanY - 2 * R3_RADIUS + 1);
  for (let tries = 0; founders.length < n && tries < 40 * Math.max(1, n); tries++) {
    const x = umod(roamHash(seed, 0, tries, R3_CH.FOUND + 3), d.spanXZ);
    const z = umod(roamHash(seed, 0, tries, R3_CH.FOUND + 4), d.spanXZ);
    let ok = true;
    for (let k = 0; k < pos.length && ok; k += 2) {
      if (!r3Spaced(wrapDelta(x, pos[k], d.spanXZ), wrapDelta(z, pos[k + 1], d.spanXZ), gap)) ok = false;
    }
    if (!ok) continue;
    const j = founders.length;
    const y = R3_RADIUS + umod(roamHash(seed, 0, j, R3_CH.FOUND + 5), ySpan);
    founders.push({
      x,
      y,
      z,
      chase: ROAM3D_CLIMB_BASE_GENES.chase,
      drive: ROAM3D_CLIMB_BASE_GENES.drive,
      turn: ROAM3D_CLIMB_BASE_GENES.turn,
      lift: ROAM3D_CLIMB_BASE_GENES.lift,
      plan: ROAM3D_CLIMB_SPECK_PLAN,
      family: j + 1,
    });
    pos.push(x, z);
  }
  w.found(founders);
  if (w.params.kinds) {
    const snap = w.snapshot();
    for (let s = 0; s < d.cap; s++) {
      if (snap.cells.alive[s]) snap.cells.kind[s] = KIND_PLAIN;
    }
    w.restore(snap);
  }
  return w;
}

/** Found a world for `/softroam3d/` using the preset's founder count and optional shells & mouths, size rules and feeding grounds. */
export function foundRoam3dPageWorld(
  world: Roam3dWorldId,
  seed: number,
  kinds: boolean,
  size: Roam3dSizeRule = 'none',
  food: Roam3dFood = 'everywhere',
  steer = false,
): Roam3dWorld {
  if (!kinds && size === 'none' && food === 'everywhere' && !steer) return foundRoam3dWorld(world, seed);
  const p = roam3dWorldPreset(world);
  const cfg = roam3dPageConfig(world, seed, kinds, size, food, steer);
  if (roam3dSizeClimbs(size)) return foundRoam3dClimbConfig(cfg, p.founders);
  return foundRoam3d(cfg, { founders: p.founders });
}

/**
 * `world` (on `start` and `verifyDigest`) names a preset of `ROAM3D_WORLDS`; absent means `'tank'`
 * (`defaultRoam3dConfig()` with its default founders). `kinds` enables shells & mouths (`ROAM3D_HUNT_OVERRIDES`).
 * `size` (absent = `'none'`) adds engulfing and/or sheltered wear (`Roam3dSizeRule`).
 * `food` (absent = `'everywhere'`) makes snow fall on moving feeding grounds (`Roam3dFood`).
 * `steer` (absent = false) makes a body chase the scent as one piece (`steer: true`).
 */
export type MainToWorker =
  | { type: 'start'; gen: number; seed: number; playing: boolean; pace: number; world?: Roam3dWorldId; kinds?: boolean; size?: Roam3dSizeRule; food?: Roam3dFood; steer?: boolean }
  | { type: 'setPlaying'; gen: number; playing: boolean }
  | { type: 'setPace'; gen: number; pace: number }
  | { type: 'stepOnce'; gen: number }
  | { type: 'recycle'; gen: number; cells: ArrayBuffer; floorFood: ArrayBuffer; waterFood: ArrayBuffer }
  | { type: 'verifyDigest'; gen: number; seed: number; steps: number; world?: Roam3dWorldId; kinds?: boolean; size?: Roam3dSizeRule; food?: Roam3dFood; steer?: boolean };

export type WorkerToMain =
  | {
      type: 'frame';
      gen: number;
      step: number;
      cells: ArrayBuffer;
      floorFood: ArrayBuffer;
      waterFood: ArrayBuffer;
      stats: Roam3dStats | null;
    }
  | { type: 'verifyDigestResult'; gen: number; seed: number; steps: number; digest: string }
  | { type: 'error'; gen: number; message: string };

export interface BufferTriplet {
  cells: ArrayBuffer;
  floorFood: ArrayBuffer;
  waterFood: ArrayBuffer;
}

/** A config with `steer: true` added when asked; otherwise the config unchanged (so the default path stays the default). */
export function withSteer(cfg: Roam3dConfig, steer: boolean | undefined): Roam3dConfig {
  return steer === true ? { ...cfg, steer: true } : cfg;
}

export function censusToStats(c: Roam3dCensus): Roam3dStats {
  return {
    step: c.step,
    liveCells: c.cells,
    bodies: c.bodies,
    largestBody: c.largest,
    offFloorShare: c.offFloorShare,
    residual: c.residual,
  };
}

export interface KernelWorkerHost {
  post(msg: WorkerToMain, transfer?: Transferable[]): void;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  /**
   * Override for tests: found `foundRoam3d(configForSeed(seed))` (default founders) whatever `world` a message names.
   * Without it a world is its preset: `foundRoam3dWorld(world ?? 'tank', seed)`.
   */
  configForSeed?: (seed: number) => Roam3dConfig;
  censusIntervalMs?: number;
  maxSliceMs?: number;
}

const DEFAULT_CENSUS_INTERVAL_MS = 250;
const DEFAULT_MAX_SLICE_MS = 8;
const MAX_CARRY_STEPS = 8;
const MAX_POOL_SIZE = 3;

function bufferBytes(dims: Roam3dDims): { cells: number; floorFood: number; waterFood: number } {
  return {
    cells: dims.cap * R3_RENDER_STRIDE * 4,
    floorFood: dims.floorCount * 4,
    waterFood: dims.fieldCount * 4,
  };
}

/**
 * Stateful simulation controller running inside `kernel.worker.ts`.
 *
 * - Steps `Roam3dWorld` in short slices (<= `maxSliceMs`) so control messages stay responsive.
 * - Emits at most one frame in flight during continuous playback (waits for `recycle` from the
 *   main thread's animation frame before packing the next frame, dropping intermediate steps).
 * - Recycles the three transferable `ArrayBuffer`s through a small free pool so steady-state
 *   rendering performs zero buffer allocations.
 * - Computes `world.census()` at low cadence (`censusIntervalMs`, plus start / stepOnce / pause).
 */
export class KernelWorkerController {
  private readonly post: (msg: WorkerToMain, transfer?: Transferable[]) => void;
  private readonly now: () => number;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (handle: unknown) => void;
  private readonly configForSeed: ((seed: number) => Roam3dConfig) | null;
  private readonly censusIntervalMs: number;
  private readonly maxSliceMs: number;

  private world: Roam3dWorld | null = null;
  private gen = -1;
  private playing = false;
  /** Target steps/s; `<= 0` or `!Number.isFinite` means uncapped ("max"). */
  private pace = 30;
  private timer: unknown = null;
  private lastTickMs = -1;
  private stepCarry = 0;
  private inFlight = 0;
  private lastPostedStep = -1;
  private lastCensusStep = -1;
  private lastCensusMs = -Infinity;
  private freePool: BufferTriplet[] = [];

  /** Diagnostic counters exposed for unit tests. */
  allocCount = 0;
  censusCount = 0;

  constructor(host: KernelWorkerHost) {
    this.post = host.post;
    this.now = host.now ?? (() => performance.now());
    this.setTimer = host.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = host.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
    this.configForSeed = host.configForSeed ?? null;
    this.censusIntervalMs = host.censusIntervalMs ?? DEFAULT_CENSUS_INTERVAL_MS;
    this.maxSliceMs = host.maxSliceMs ?? DEFAULT_MAX_SLICE_MS;
  }

  handleMessage(msg: MainToWorker): void {
    try {
      if (msg.type === 'verifyDigest') {
        try {
          const w = this.found(msg.seed >>> 0, msg.world, Boolean(msg.kinds), msg.size ?? 'none', msg.food ?? 'everywhere', msg.steer === true);
          const steps = Math.max(0, Math.floor(msg.steps));
          w.advance(steps);
          this.post({
            type: 'verifyDigestResult',
            gen: msg.gen,
            seed: msg.seed >>> 0,
            steps,
            digest: w.digest(),
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          this.post({ type: 'error', gen: msg.gen, message });
        }
        return;
      }

      if (msg.type === 'start') {
        this.cancelTimer();
        this.gen = msg.gen;
        this.playing = msg.playing;
        this.pace = normalizePace(msg.pace);
        this.inFlight = 0;
        this.stepCarry = 0;
        this.lastPostedStep = -1;
        this.lastCensusStep = -1;
        this.lastCensusMs = -Infinity;

        const nextWorld = this.found(msg.seed >>> 0, msg.world, Boolean(msg.kinds), msg.size ?? 'none', msg.food ?? 'everywhere', msg.steer === true);
        if (this.world && !sameBytes(this.world.dims, nextWorld.dims)) {
          this.freePool = [];
        }
        this.world = nextWorld;
        this.lastTickMs = this.now();

        this.emitFrame(true, this.lastTickMs);
        if (this.playing) this.schedule(0);
        return;
      }

      if (!this.world || msg.gen !== this.gen) return;

      if (msg.type === 'recycle') {
        this.returnBuffers(msg);
        this.inFlight = Math.max(0, this.inFlight - 1);
        if (this.inFlight === 0 && this.world.step !== this.lastPostedStep) {
          const t = this.now();
          const wantCensus = t - this.lastCensusMs >= this.censusIntervalMs;
          this.emitFrame(wantCensus, t);
        }
        return;
      }

      if (msg.type === 'setPace') {
        const nextPace = normalizePace(msg.pace);
        if (nextPace === this.pace) return;
        this.pace = nextPace;
        this.stepCarry = 0;
        const t = this.now();
        this.lastTickMs = Number.isFinite(t) ? t : -1;
        if (this.playing) {
          this.cancelTimer();
          this.schedule(0);
        }
        return;
      }

      if (msg.type === 'setPlaying') {
        this.playing = msg.playing;
        if (!this.playing) {
          this.cancelTimer();
          this.stepCarry = 0;
          if (this.world.step !== this.lastPostedStep || this.world.step !== this.lastCensusStep) {
            this.emitFrame(true, this.now());
          }
        } else {
          this.lastTickMs = this.now();
          this.stepCarry = 0;
          this.cancelTimer();
          this.schedule(0);
        }
        return;
      }

      if (msg.type === 'stepOnce') {
        this.world.stepOnce();
        this.emitFrame(true, this.now());
      }
    } catch (err) {
      this.fail(err);
    }
  }

  /** The world a message founds: its preset (default `'tank'`, optionally with shells & mouths), or the host's config override. */
  private found(seed: number, world: Roam3dWorldId | undefined, kinds: boolean, size: Roam3dSizeRule, food: Roam3dFood, steer = false): Roam3dWorld {
    if (this.configForSeed) return foundRoam3d(withSteer(this.configForSeed(seed), steer));
    const id = world ?? 'tank';
    if (!isRoam3dWorldId(id)) throw new Error(`softroam3d: unknown world ${String(id)}`);
    return foundRoam3dPageWorld(id, seed, kinds, size, food, steer);
  }

  /** Execute one stepping slice; invoked by the timer (and callable directly in tests). */
  runSlice(): void {
    this.timer = null;
    if (!this.world || !this.playing) return;

    try {
      const sliceStart = this.now();
      const safeStart = Number.isFinite(sliceStart) ? sliceStart : 0;
      const dtMs =
        this.lastTickMs >= 0 && Number.isFinite(sliceStart)
          ? Math.min(250, Math.max(0, safeStart - this.lastTickMs))
          : 0;
      if (Number.isFinite(sliceStart)) this.lastTickMs = sliceStart;

      let nextDelayMs = 0;
      if (this.pace === 0) {
        // Max speed: run as many steps as fit inside one short slice so messages stay responsive.
        let steps = 0;
        do {
          this.world.stepOnce();
          steps++;
        } while (steps < 64 && this.now() - safeStart < this.maxSliceMs);
        nextDelayMs = 0;
      } else {
        const carry = Number.isFinite(this.stepCarry) ? this.stepCarry : 0;
        this.stepCarry = Math.min(carry + (dtMs * this.pace) / 1000, MAX_CARRY_STEPS);
        while (this.stepCarry >= 1) {
          this.world.stepOnce();
          this.stepCarry -= 1;
          if (this.now() - safeStart >= this.maxSliceMs) break;
        }
        if (this.stepCarry >= 1) {
          nextDelayMs = 0;
        } else {
          nextDelayMs = Math.max(1, Math.min(16, Math.ceil(((1 - this.stepCarry) * 1000) / this.pace)));
        }
      }

      const after = this.now();
      if (this.inFlight === 0 && this.world.step !== this.lastPostedStep) {
        const wantCensus = after - this.lastCensusMs >= this.censusIntervalMs;
        this.emitFrame(wantCensus, after);
      }

      if (this.playing) this.schedule(nextDelayMs);
    } catch (err) {
      this.fail(err);
    }
  }

  destroy(): void {
    this.cancelTimer();
    this.world = null;
    this.playing = false;
    this.freePool = [];
  }

  private schedule(delayMs: number): void {
    if (this.timer !== null) return;
    this.timer = this.setTimer(() => this.runSlice(), delayMs);
  }

  private cancelTimer(): void {
    if (this.timer !== null) {
      this.clearTimer(this.timer);
      this.timer = null;
    }
  }

  private acquireBuffers(dims: Roam3dDims): BufferTriplet {
    const need = bufferBytes(dims);
    while (this.freePool.length > 0) {
      const b = this.freePool.pop()!;
      if (
        b.cells.byteLength === need.cells &&
        b.floorFood.byteLength === need.floorFood &&
        b.waterFood.byteLength === need.waterFood
      ) {
        return b;
      }
    }
    this.allocCount++;
    return {
      cells: new ArrayBuffer(need.cells),
      floorFood: new ArrayBuffer(need.floorFood),
      waterFood: new ArrayBuffer(need.waterFood),
    };
  }

  private returnBuffers(msg: { cells: ArrayBuffer; floorFood: ArrayBuffer; waterFood: ArrayBuffer }): void {
    if (!this.world || this.freePool.length >= MAX_POOL_SIZE) return;
    const need = bufferBytes(this.world.dims);
    if (
      msg.cells.byteLength === need.cells &&
      msg.floorFood.byteLength === need.floorFood &&
      msg.waterFood.byteLength === need.waterFood
    ) {
      this.freePool.push({ cells: msg.cells, floorFood: msg.floorFood, waterFood: msg.waterFood });
    }
  }

  private emitFrame(includeCensus: boolean, nowMs: number): void {
    const world = this.world;
    if (!world) return;
    const bufs = this.acquireBuffers(world.dims);
    packRenderCells(world.cells, world.dims.cap, new Int32Array(bufs.cells));
    new Uint32Array(bufs.floorFood).set(world.fields.floorFood);
    new Uint32Array(bufs.waterFood).set(world.fields.waterFood);

    let stats: Roam3dStats | null = null;
    if (includeCensus) {
      stats = censusToStats(world.census());
      this.censusCount++;
      this.lastCensusMs = nowMs;
      this.lastCensusStep = world.step;
    }

    this.lastPostedStep = world.step;
    this.inFlight++;

    const answer: WorkerToMain = {
      type: 'frame',
      gen: this.gen,
      step: world.step,
      cells: bufs.cells,
      floorFood: bufs.floorFood,
      waterFood: bufs.waterFood,
      stats,
    };
    this.post(answer, [bufs.cells, bufs.floorFood, bufs.waterFood]);
  }

  private fail(err: unknown): void {
    this.cancelTimer();
    this.playing = false;
    this.world = null;
    const message = err instanceof Error ? err.message : String(err);
    this.post({ type: 'error', gen: this.gen, message });
  }
}

function normalizePace(pace: number): number {
  if (!Number.isFinite(pace) || pace <= 0) return 0;
  return pace;
}

function sameBytes(a: Roam3dDims, b: Roam3dDims): boolean {
  return a.cap === b.cap && a.floorCount === b.floorCount && a.fieldCount === b.fieldCount;
}
