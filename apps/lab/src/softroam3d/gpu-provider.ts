/**
 * WebGPU compute provider for the /softroam3d/ page.
 *
 * Runs `Roam3dGpu` (`@bl/softroam3d-gpu`) on the same `GPUDevice` the renderer draws with and
 * exposes `gpu.renderSource()` directly — zero per-frame CPU upload, zero per-frame readback.
 *
 * Guarantees:
 * - Pacing (0.5x, 1x, 2x, 4x, max) issues steps per animation frame from an accumulator, capped
 *   per frame so the page never stalls. At max speed (`pace === 0`), batch size adapts from
 *   measured submit time via `device.queue.onSubmittedWorkDone()` to keep compute time under ~12 ms.
 * - Step count is tracked locally on every submit; live cells, bodies, largest body, off-floor
 *   share, and matter residual come from low-cadence `gpu.census()` calls (~1 s; a 32-byte GPU
 *   reduction once `Roam3dGpuCensus` carries `largestBody`, else a full `readback()`), never
 *   overlapping another readback, skipped while paused unless a step just happened, and filtered by
 *   a monotonic generation number so stale readbacks after a restart are dropped.
 * - `world` picks a preset of `ROAM3D_WORLDS` (config and founders); `configForSeed` overrides it.
 * - Changing seed recreates `Roam3dGpu` (since `Roam3dGpu` bakes `seed` into immutable `params`
 *   and `paramsKey`) and notifies `onSourceChange` so the renderer rebinds its storage buffers;
 *   restarting with the same seed reuses the compiled pipelines and only re-uploads the founded state.
 */

import {
  defaultRoam3dConfig,
  foundRoam3d,
  R3_U,
  roam3dDims,
  roam3dWorldPreset,
  type Roam3dConfig,
  type Roam3dDims,
  type Roam3dRenderSource,
  type Roam3dWorld,
  type Roam3dWorldId,
} from '@bl/softroam3d-ref';
import {
  Roam3dGpu,
  type Roam3dGpuCensus,
  type Roam3dGpuState,
} from '@bl/softroam3d-gpu';
import type { Roam3dFrameState, Roam3dProvider, Roam3dStats } from './provider.ts';
import {
  censusToStats,
  foundRoam3dClimbConfig,
  roam3dPageConfig,
  roam3dSizeClimbs,
  type Roam3dFood,
  type Roam3dSizeRule,
} from './worker-protocol.ts';

/** Minimal surface of `Roam3dGpu` required by `GpuRoam3dProvider` (allows faking in unit tests). */
export interface Roam3dGpuLike {
  readonly dims: Roam3dDims;
  readonly params: Readonly<{ seed: number; matter: number; steerOn?: number }>;
  readonly paramsKey: string;
  upload(world: Roam3dWorld): void;
  step(n?: number, perSubmit?: number): void;
  renderSource(): Roam3dRenderSource;
  census(): Promise<Roam3dGpuCensus>;
  readback?: () => Promise<Roam3dGpuState>;
  digest(): Promise<string>;
  destroy(): void;
}

export interface GpuProviderOptions {
  initialSeed?: number;
  /** The preset world (default `'tank'`): its config for each seed and its founders. */
  world?: Roam3dWorldId;
  /** Enable shells & mouths (`ROAM3D_HUNT_OVERRIDES`) when using `world`. Default false. */
  kinds?: boolean;
  /** What size is worth (engulf, sheltered wear) when using `world`. Default 'none'. */
  size?: Roam3dSizeRule;
  /** Where food falls (everywhere, or on moving feeding grounds) when using `world`. Default 'everywhere'. */
  food?: Roam3dFood;
  /** Read at each start when using `world`: true runs the world with `steer: true` (bodies chase as one piece). */
  getSteer?: () => boolean;
  /** Config for a seed; overrides `world`'s. */
  configForSeed?: (seed: number) => Roam3dConfig;
  /**
   * Founders `foundRoam3d` places. Default: the preset's when the config comes from `world`, else
   * `foundRoam3d`'s own default (so a `configForSeed` override founds exactly as before).
   */
  founders?: number;
  foundWorld?: (cfg: Roam3dConfig) => Roam3dWorld;
  createGpu?: (device: GPUDevice, cfg: Roam3dConfig) => Promise<Roam3dGpuLike>;
  /** Invoked when `start(seed)` recreates `Roam3dGpu` (e.g. seed changed) with new storage buffers. */
  onSourceChange?: (source: Roam3dRenderSource) => void;
  now?: () => number;
  onSubmittedWorkDone?: (device: GPUDevice) => Promise<void>;
  /** Minimum interval between periodic GPU census readbacks while playing (default 1000 ms). */
  censusIntervalMs?: number;
  /** Target compute submit budget at max speed (default 12 ms). */
  targetFrameMs?: number;
  /** Hard cap on steps issued in a single animation frame (default 64). */
  maxStepsPerFrame?: number;
  /** Max steps encoded per GPU command buffer submit (default 16). */
  maxPerSubmit?: number;
  /** Starting batch size when running at max speed (default 4). */
  initialMaxBatch?: number;
}

const DEFAULT_CENSUS_INTERVAL_MS = 1000;
const DEFAULT_TARGET_FRAME_MS = 12;
const DEFAULT_MAX_STEPS_PER_FRAME = 64;
const DEFAULT_MAX_PER_SUBMIT = 16;
const DEFAULT_INITIAL_MAX_BATCH = 4;

/**
 * Compute full `Roam3dStats` (including `largestBody`) from a full `Roam3dGpu.readback()` payload:
 * the fallback for a `census()` that does not report `largestBody`.
 */
export function statsFromGpuState(s: Roam3dGpuState, cap: number, matter: number): Roam3dStats {
  const c = s.cells;
  let liveCells = 0;
  let offFloor = 0;
  let sum = s.reservoir;
  const bodySizes = new Map<number, number>();
  for (let i = 0; i < cap; i++) {
    if (!c.alive[i]) continue;
    liveCells++;
    if (c.y[i]! > 2 * R3_U) offFloor++;
    sum += c.store[i]! >>> 0;
    const root = c.root[i]!;
    bodySizes.set(root, (bodySizes.get(root) ?? 0) + 1);
  }
  for (const v of s.fields.floorFood) sum += v;
  for (const v of s.fields.waterFood) sum += v;
  let largestBody = 0;
  for (const sz of bodySizes.values()) {
    if (sz > largestBody) largestBody = sz;
  }
  return {
    step: s.step,
    liveCells,
    bodies: bodySizes.size,
    largestBody,
    offFloorShare: liveCells > 0 ? offFloor / liveCells : 0,
    residual: matter - sum,
  };
}

/** `largestBody` of a census when it reports one (the GPU reduction does; an older census omits it). */
export function censusLargestBody(c: Roam3dGpuCensus): number | null {
  const v = (c as Roam3dGpuCensus & { largestBody?: unknown }).largestBody;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function statsFromGpuCensus(c: Roam3dGpuCensus): Roam3dStats {
  return {
    step: c.step,
    liveCells: c.cells,
    bodies: c.bodies,
    largestBody: censusLargestBody(c) ?? 0,
    offFloorShare: c.offFloorShare,
    residual: c.residual,
  };
}

export class GpuRoam3dProvider implements Roam3dProvider {
  readonly kind = 'gpu' as const;
  readonly label = 'GPU (WebGPU compute)';
  readonly dims: Roam3dDims;

  private readonly configForSeed: (seed: number) => Roam3dConfig;
  private readonly foundWorldFn: (cfg: Roam3dConfig) => Roam3dWorld;
  private readonly createGpuFn: (device: GPUDevice, cfg: Roam3dConfig) => Promise<Roam3dGpuLike>;
  private onSourceChange: ((source: Roam3dRenderSource) => void) | null;
  private readonly now: () => number;
  private readonly onSubmittedWorkDoneFn: (device: GPUDevice) => Promise<void>;
  private readonly censusIntervalMs: number;
  private readonly targetFrameMs: number;
  private readonly maxStepsPerFrame: number;
  private readonly maxPerSubmit: number;
  private readonly initialMaxBatch: number;

  private device: GPUDevice | null = null;
  private gpu: Roam3dGpuLike | null = null;
  private errorListener: ((message: string) => void) | null = null;

  private seed: number;
  private gen = 0;
  private loaded = false;
  private playing = true;
  /** Target steps/s; `0` means uncapped ("max"). */
  private pace = 30;
  private step = 0;
  private stepCarry = 0;
  private lastFrameMs = -1;
  private dirty = false;

  private pendingStats: Roam3dStats | null = null;
  private lastCensusMs = -Infinity;
  private lastCensusStep = -1;
  private needsPauseCensus = false;
  private readbackPending = 0;
  private activeCensusPromise: Promise<void> | null = null;
  private readonly gpuReadbacks = new Map<Roam3dGpuLike, number>();
  private readonly pendingDestroys = new Set<Roam3dGpuLike>();
  private deferRebindRetire = false;
  private pendingRollback: {
    prevGpu: Roam3dGpuLike;
    prevSeed: number;
    prevLoaded: boolean;
    prevStep: number;
    nextGpu: Roam3dGpuLike;
  } | null = null;

  private workInFlightCount = 0;
  private maxBatch: number;
  private emaMsPerStep: number | null = null;
  private destroyed = false;

  /** Diagnostic counters exposed for unit tests. */
  censusRequests = 0;
  staleCensusDropped = 0;
  submits = 0;
  gpuRecreations = 0;

  constructor(opts: GpuProviderOptions = {}) {
    const world = opts.world ?? 'tank';
    const kinds = Boolean(opts.kinds);
    const size = opts.size ?? 'none';
    const food = opts.food ?? 'everywhere';
    const getSteer = opts.getSteer ?? (() => false);
    this.configForSeed = opts.configForSeed ??
      ((seed) => roam3dPageConfig(world, seed >>> 0, kinds, size, food, getSteer()));
    this.seed = (opts.initialSeed ?? defaultRoam3dConfig().seed) >>> 0;
    this.dims = roam3dDims(this.configForSeed(this.seed));
    const founders = opts.founders ?? (opts.configForSeed ? undefined : roam3dWorldPreset(world).founders);
    this.foundWorldFn = opts.foundWorld ??
      ((cfg) => {
        if (roam3dSizeClimbs(size) && !opts.configForSeed) return foundRoam3dClimbConfig(cfg, founders);
        return founders === undefined ? foundRoam3d(cfg) : foundRoam3d(cfg, { founders });
      });
    this.createGpuFn = opts.createGpu ?? ((device, cfg) => Roam3dGpu.create(device, cfg));
    this.onSourceChange = opts.onSourceChange ?? null;
    this.now = opts.now ?? (() => performance.now());
    this.onSubmittedWorkDoneFn = opts.onSubmittedWorkDone ?? ((device) => device.queue.onSubmittedWorkDone());
    const rawCensus = opts.censusIntervalMs ?? DEFAULT_CENSUS_INTERVAL_MS;
    this.censusIntervalMs = Number.isFinite(rawCensus) && rawCensus >= 0 ? rawCensus : DEFAULT_CENSUS_INTERVAL_MS;
    const rawTarget = opts.targetFrameMs ?? DEFAULT_TARGET_FRAME_MS;
    this.targetFrameMs = Number.isFinite(rawTarget) && rawTarget > 0 ? rawTarget : DEFAULT_TARGET_FRAME_MS;
    const rawMaxSteps = opts.maxStepsPerFrame ?? DEFAULT_MAX_STEPS_PER_FRAME;
    this.maxStepsPerFrame = Number.isFinite(rawMaxSteps) && rawMaxSteps >= 1
      ? Math.floor(rawMaxSteps)
      : DEFAULT_MAX_STEPS_PER_FRAME;
    const rawMaxPerSubmit = opts.maxPerSubmit ?? DEFAULT_MAX_PER_SUBMIT;
    this.maxPerSubmit = Number.isFinite(rawMaxPerSubmit) && rawMaxPerSubmit >= 1
      ? Math.floor(rawMaxPerSubmit)
      : DEFAULT_MAX_PER_SUBMIT;
    const rawInitialBatch = opts.initialMaxBatch ?? DEFAULT_INITIAL_MAX_BATCH;
    const safeInitialBatch = Number.isFinite(rawInitialBatch) && rawInitialBatch >= 1
      ? Math.floor(rawInitialBatch)
      : DEFAULT_INITIAL_MAX_BATCH;
    this.initialMaxBatch = Math.max(1, Math.min(this.maxStepsPerFrame, safeInitialBatch));
    this.maxBatch = this.initialMaxBatch;
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  get currentStep(): number {
    return this.step;
  }

  get currentSeed(): number {
    return this.seed;
  }

  get currentMaxBatch(): number {
    return this.maxBatch;
  }

  get isReadbackPending(): boolean {
    return this.readbackPending > 0;
  }

  get isWorkInFlight(): boolean {
    return this.workInFlightCount > 0;
  }

  async attach(device: GPUDevice): Promise<Roam3dRenderSource> {
    if (this.destroyed) {
      throw new Error('softroam3d: cannot attach a destroyed GpuRoam3dProvider');
    }
    this.device = device;
    const cfg = this.configForSeed(this.seed);
    const gpu = await this.createGpuFn(device, cfg);
    if (this.destroyed) {
      try { gpu.destroy(); } catch { /* ignore */ }
      throw new Error('softroam3d: GpuRoam3dProvider destroyed during attach');
    }
    if (this.gpu) {
      this.retireGpu(this.gpu);
    }
    this.gpu = gpu;
    this.loaded = false;
    return gpu.renderSource();
  }

  onError(listener: (message: string) => void): void {
    this.errorListener = listener;
  }

  beginSourceRebind(): void {
    this.deferRebindRetire = true;
  }

  commitSourceRebind(): void {
    this.deferRebindRetire = false;
    const rb = this.pendingRollback;
    this.pendingRollback = null;
    if (rb) {
      this.retireGpu(rb.prevGpu);
    }
  }

  rollbackSourceRebind(): void {
    this.deferRebindRetire = false;
    const rb = this.pendingRollback;
    this.pendingRollback = null;
    if (!rb || this.destroyed) {
      if (rb) this.retireGpu(rb.prevGpu);
      return;
    }
    this.gen++;
    if (this.gpu === rb.nextGpu) {
      this.gpu = rb.prevGpu;
      this.seed = rb.prevSeed;
      this.loaded = rb.prevLoaded;
      this.step = rb.prevStep;
      this.dirty = false;
      this.pendingStats = null;
      this.retireGpu(rb.nextGpu);
    } else {
      this.retireGpu(rb.prevGpu);
    }
  }

  async start(seed: number): Promise<void> {
    if (this.destroyed || !this.device || !this.gpu) return;
    if (this.pendingRollback) {
      this.retireGpu(this.pendingRollback.prevGpu);
      this.pendingRollback = null;
    }
    const prevSeed = this.seed;
    const prevLoaded = this.loaded;
    const prevStep = this.step;
    const nextSeed = seed >>> 0;
    const myGen = ++this.gen;

    this.seed = nextSeed;
    this.loaded = false;
    this.step = 0;
    this.stepCarry = 0;
    this.lastFrameMs = -1;
    this.dirty = false;
    this.pendingStats = null;
    this.lastCensusStep = -1;
    this.lastCensusMs = -Infinity;
    this.needsPauseCensus = false;
    this.emaMsPerStep = null;
    this.maxBatch = this.initialMaxBatch;

    const cfg = this.configForSeed(nextSeed);
    const world = this.foundWorldFn(cfg);

    if (world.paramsKey !== this.gpu.paramsKey) {
      // A failure before the swap leaves the previous GPU installed, so put back what it was showing.
      const restorePrev = () => {
        if (myGen !== this.gen) return;
        this.seed = prevSeed;
        this.loaded = prevLoaded;
        this.step = prevStep;
      };
      let nextGpu: Roam3dGpuLike;
      try {
        nextGpu = await this.createGpuFn(this.device, cfg);
      } catch (err) {
        restorePrev();
        throw err;
      }
      if (this.destroyed || myGen !== this.gen) {
        try { nextGpu.destroy(); } catch { /* ignore */ }
        return;
      }
      let src: Roam3dRenderSource;
      try {
        nextGpu.upload(world);
        // `upload()` packs the render buffer on the device, so step 0 draws at once even when starting paused.
        src = nextGpu.renderSource();
      } catch (err) {
        try { nextGpu.destroy(); } catch { /* ignore */ }
        restorePrev();
        throw err;
      }
      const prevGpu = this.gpu;
      this.gpu = nextGpu;
      this.gpuRecreations++;
      // Decide who retires prevGpu before onSourceChange runs: it may commit or roll back synchronously, which
      // clears deferRebindRetire, and a rollback reinstalls prevGpu.
      const transactional = this.deferRebindRetire;
      if (transactional) {
        this.pendingRollback = { prevGpu, prevSeed, prevLoaded, prevStep, nextGpu };
      }
      this.onSourceChange?.(src);
      if (!transactional) {
        this.retireGpu(prevGpu);
      }
    } else {
      if (this.destroyed || myGen !== this.gen || !this.gpu) return;
      this.gpu.upload(world);
      // `upload()` packs the render buffer on the device, so step 0 draws at once even when starting paused.
      this.gpu.renderSource();
    }

    if (this.destroyed || myGen !== this.gen || !this.gpu) return;

    this.loaded = true;
    this.dirty = true;
    this.pendingStats = censusToStats(world.census());
    this.lastCensusStep = 0;
    const tNow = this.now();
    this.lastCensusMs = Number.isFinite(tNow) ? tNow : 0;
  }

  setPlaying(playing: boolean): void {
    const wasPlaying = this.playing;
    this.playing = playing;
    this.stepCarry = 0;
    this.lastFrameMs = -1;
    if (wasPlaying && !playing && this.loaded && this.step !== this.lastCensusStep) {
      this.needsPauseCensus = true;
    }
  }

  setPace(stepsPerSec: number): void {
    this.pace = Number.isFinite(stepsPerSec) && stepsPerSec > 0 ? stepsPerSec : 0;
    this.stepCarry = 0;
    this.lastFrameMs = -1;
  }

  stepOnce(): void {
    if (this.destroyed || !this.loaded || !this.gpu) return;
    try {
      this.gpu.step(1, 1);
    } catch (err) {
      this.reportError(err);
      return;
    }
    this.step = (this.step + 1) >>> 0;
    this.submits++;
    this.dirty = true;
    this.needsPauseCensus = true;
    this.trackSubmit(1, false);
    if (this.readbackPending === 0) {
      this.needsPauseCensus = false;
      const tNow = this.now();
      this.startCensus(Number.isFinite(tNow) ? tNow : 0);
    }
  }

  prepareFrame(nowMs: number): Roam3dFrameState {
    if (this.destroyed || !this.loaded || !this.gpu) {
      return { updated: false, step: this.step, stats: null };
    }

    const fallbackNow = this.now();
    const safeNow = Number.isFinite(nowMs) ? nowMs : (Number.isFinite(fallbackNow) ? fallbackNow : null);

    let updated = this.dirty;
    this.dirty = false;

    if (this.playing) {
      let dtMs = 0;
      if (safeNow !== null) {
        if (this.lastFrameMs < 0) {
          this.lastFrameMs = safeNow;
        }
        dtMs = Math.min(250, Math.max(0, safeNow - this.lastFrameMs));
        this.lastFrameMs = safeNow;
      }

      let toRun = 0;
      if (this.pace === 0) {
        if (this.workInFlightCount === 0) {
          const batch = Number.isFinite(this.maxBatch) ? Math.floor(this.maxBatch) : 1;
          toRun = Math.max(1, Math.min(this.maxStepsPerFrame, batch));
        }
      } else {
        const maxCatchup = Math.min(this.maxStepsPerFrame, Math.max(4, Math.ceil(this.pace / 10)));
        const carry = Number.isFinite(this.stepCarry) ? this.stepCarry : 0;
        this.stepCarry = Math.min(carry + (dtMs * this.pace) / 1000, maxCatchup);
        if (this.workInFlightCount === 0) {
          toRun = Math.min(maxCatchup, Math.floor(this.stepCarry));
          this.stepCarry -= toRun;
        }
      }

      if (toRun > 0) {
        const perSubmit = Math.min(toRun, this.maxPerSubmit);
        try {
          this.gpu.step(toRun, perSubmit);
          this.step = (this.step + toRun) >>> 0;
          this.submits++;
          updated = true;
          this.trackSubmit(toRun, this.pace === 0);
        } catch (err) {
          this.reportError(err);
        }
      }
    }

    if (this.readbackPending === 0 && !this.destroyed && this.loaded) {
      if (this.playing) {
        if (
          safeNow !== null &&
          safeNow - this.lastCensusMs >= this.censusIntervalMs &&
          this.step !== this.lastCensusStep
        ) {
          this.startCensus(safeNow);
        }
      } else if (this.needsPauseCensus && this.step !== this.lastCensusStep) {
        this.needsPauseCensus = false;
        this.startCensus(safeNow ?? 0);
      }
    }

    let stats: Roam3dStats | null = null;
    if (this.pendingStats) {
      stats = this.pendingStats;
      this.pendingStats = null;
    }

    return { updated, step: this.step, stats };
  }

  /**
   * Read the state digest from the GPU via `gpu.digest()`, serialised after any in-flight census
   * readback so two readbacks never overlap on the device.
   */
  async readDigest(): Promise<{ step: number; seed: number; digest: string; steer: boolean }> {
    if (this.destroyed || !this.loaded || !this.gpu) {
      throw new Error('GPU simulation is not ready');
    }
    const myGen = this.gen;
    if (this.activeCensusPromise) {
      await this.activeCensusPromise.catch(() => {});
    }
    if (this.destroyed || myGen !== this.gen) {
      throw new Error('GPU simulation restarted while reading digest');
    }
    if (!this.loaded || !this.gpu) {
      throw new Error('GPU simulation is not ready');
    }
    const step = this.step;
    const seed = this.seed;
    const gpu = this.gpu;
    this.readbackPending++;
    this.beginGpuReadback(gpu);
    try {
      const digest = await gpu.digest();
      if (this.destroyed || myGen !== this.gen) {
        throw new Error('GPU simulation restarted while reading digest');
      }
      // The rules the digested world runs under, so the CPU replay can never use another setting.
      return { step, seed, digest, steer: (gpu.params.steerOn ?? 0) !== 0 };
    } finally {
      this.readbackPending = Math.max(0, this.readbackPending - 1);
      this.endGpuReadback(gpu);
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.gen++;
    this.loaded = false;
    this.playing = false;
    this.needsPauseCensus = false;
    this.pendingStats = null;
    this.errorListener = null;
    this.onSourceChange = null;
    this.deferRebindRetire = false;
    const rb = this.pendingRollback;
    this.pendingRollback = null;
    if (rb) {
      this.retireGpu(rb.prevGpu);
    }
    const gpu = this.gpu;
    this.gpu = null;
    this.device = null;
    if (gpu) {
      this.retireGpu(gpu);
    }
  }

  private beginGpuReadback(gpu: Roam3dGpuLike): void {
    this.gpuReadbacks.set(gpu, (this.gpuReadbacks.get(gpu) ?? 0) + 1);
  }

  private endGpuReadback(gpu: Roam3dGpuLike): void {
    const next = (this.gpuReadbacks.get(gpu) ?? 0) - 1;
    if (next > 0) {
      this.gpuReadbacks.set(gpu, next);
      return;
    }
    this.gpuReadbacks.delete(gpu);
    if (this.pendingDestroys.delete(gpu)) {
      try { gpu.destroy(); } catch { /* device may already be lost */ }
    }
  }

  private retireGpu(gpu: Roam3dGpuLike): void {
    if ((this.gpuReadbacks.get(gpu) ?? 0) > 0) {
      this.pendingDestroys.add(gpu);
      return;
    }
    try { gpu.destroy(); } catch { /* device may already be lost */ }
  }

  private trackSubmit(steps: number, adaptMax: boolean): void {
    if (!this.device) return;
    const myGen = this.gen;
    const t0 = this.now();
    this.workInFlightCount++;
    let done: Promise<void>;
    try {
      done = this.onSubmittedWorkDoneFn(this.device);
    } catch (err) {
      this.workInFlightCount = Math.max(0, this.workInFlightCount - 1);
      if (!this.destroyed && myGen === this.gen) this.reportError(err);
      return;
    }
    void done.then(
      () => {
        this.workInFlightCount = Math.max(0, this.workInFlightCount - 1);
        if (this.destroyed || myGen !== this.gen || !adaptMax) return;
        const t1 = this.now();
        if (!Number.isFinite(t0) || !Number.isFinite(t1)) return;
        const rawElapsed = t1 - t0;
        if (!Number.isFinite(rawElapsed) || rawElapsed < 0) return;
        const elapsed = Math.max(0.05, rawElapsed);
        this.updateMaxBatch(steps, elapsed);
      },
      (err) => {
        this.workInFlightCount = Math.max(0, this.workInFlightCount - 1);
        if (this.destroyed || myGen !== this.gen) return;
        this.reportError(err);
      },
    );
  }

  private updateMaxBatch(steps: number, elapsedMs: number): void {
    if (!Number.isFinite(steps) || steps < 1 || !Number.isFinite(elapsedMs) || elapsedMs < 0) {
      return;
    }
    const sampleMsPerStep = Math.max(0.05, elapsedMs / Math.max(1, steps));
    if (!Number.isFinite(sampleMsPerStep)) return;
    this.emaMsPerStep =
      this.emaMsPerStep === null || !Number.isFinite(this.emaMsPerStep)
        ? sampleMsPerStep
        : this.emaMsPerStep * 0.6 + sampleMsPerStep * 0.4;

    let desired: number;
    if (elapsedMs > this.targetFrameMs * 1.25) {
      desired = Math.floor(steps * (this.targetFrameMs / elapsedMs));
    } else {
      desired = Math.floor(this.targetFrameMs / this.emaMsPerStep);
      const maxGrow = Math.max(steps + 2, steps * 2);
      desired = Math.min(desired, maxGrow);
    }
    if (!Number.isFinite(desired)) return;
    this.maxBatch = Math.max(1, Math.min(this.maxStepsPerFrame, Math.floor(desired)));
  }

  private startCensus(nowMs: number): void {
    const gpu = this.gpu;
    if (!gpu || this.destroyed) return;
    const myGen = this.gen;
    this.lastCensusMs = Number.isFinite(nowMs) ? nowMs : 0;
    this.readbackPending++;
    this.beginGpuReadback(gpu);
    this.censusRequests++;

    // The census is a small GPU reduction; fall back to full state readback if `census()` rejects
    // or omits `largestBody` (an older twin or a fake) while this provider generation is still current.
    const fetchStats = async (): Promise<Roam3dStats> => {
      const canFallback = () =>
        typeof gpu.readback === 'function' && !this.destroyed && myGen === this.gen && this.gpu === gpu;
      let c: Roam3dGpuCensus;
      try {
        c = await gpu.census();
      } catch (censusErr) {
        if (canFallback()) {
          const state = await gpu.readback!();
          return statsFromGpuState(state, gpu.dims.cap, gpu.params.matter);
        }
        throw censusErr;
      }
      if (censusLargestBody(c) === null && canFallback()) {
        const state = await gpu.readback!();
        return statsFromGpuState(state, gpu.dims.cap, gpu.params.matter);
      }
      return statsFromGpuCensus(c);
    };

    const p = fetchStats()
      .then(
        (stats) => {
          if (this.destroyed || myGen !== this.gen) {
            this.staleCensusDropped++;
            return;
          }
          this.pendingStats = stats;
          this.lastCensusStep = stats.step;
          const tNow = this.now();
          if (Number.isFinite(tNow)) this.lastCensusMs = tNow;
        },
        (err) => {
          if (this.destroyed || myGen !== this.gen) {
            this.staleCensusDropped++;
            return;
          }
          this.reportError(err);
        },
      )
      .finally(() => {
        this.readbackPending = Math.max(0, this.readbackPending - 1);
        this.endGpuReadback(gpu);
        if (this.activeCensusPromise === p) {
          this.activeCensusPromise = null;
        }
      });

    this.activeCensusPromise = p;
  }

  private reportError(err: unknown): void {
    // Pause ourselves immediately so subsequent prepareFrame() ticks never issue more steps
    // after a provider error until explicitly told to play again.
    this.playing = false;
    this.stepCarry = 0;
    this.lastFrameMs = -1;
    this.needsPauseCensus = false;
    const msg = err instanceof Error ? err.message : String(err);
    this.errorListener?.(msg);
  }
}

export function createGpuProvider(opts?: GpuProviderOptions): GpuRoam3dProvider {
  return new GpuRoam3dProvider(opts);
}
