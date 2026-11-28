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
 *   share, and matter residual come from low-cadence GPU readbacks (~1 s), never overlapping
 *   another readback, skipped while paused unless a step just happened, and filtered by a
 *   monotonic generation number so stale readbacks after a restart are dropped.
 * - Changing seed recreates `Roam3dGpu` (since `Roam3dGpu` bakes `seed` into immutable `params`
 *   and `paramsKey`) and notifies `onSourceChange` so the renderer rebinds its storage buffers;
 *   restarting with the same seed reuses the compiled pipelines and only re-uploads the founded state.
 */

import {
  defaultRoam3dConfig,
  foundRoam3d,
  R3_U,
  roam3dDims,
  type Roam3dConfig,
  type Roam3dDims,
  type Roam3dRenderSource,
  type Roam3dWorld,
} from '@bl/softroam3d-ref';
import {
  Roam3dGpu,
  type Roam3dGpuCensus,
  type Roam3dGpuState,
} from '@bl/softroam3d-gpu';
import type { Roam3dFrameState, Roam3dProvider, Roam3dStats } from './provider.ts';
import { censusToStats } from './worker-protocol.ts';

/** Minimal surface of `Roam3dGpu` required by `GpuRoam3dProvider` (allows faking in unit tests). */
export interface Roam3dGpuLike {
  readonly dims: Roam3dDims;
  readonly params: Readonly<{ seed: number; matter: number }>;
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
  configForSeed?: (seed: number) => Roam3dConfig;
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
 * Compute full `Roam3dStats` (including `largestBody`, which `Roam3dGpu.census()` currently omits)
 * from the exact same `Roam3dGpu.readback()` payload that `Roam3dGpu.census()` uses internally.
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

function statsFromGpuCensus(c: Roam3dGpuCensus): Roam3dStats {
  return {
    step: c.step,
    liveCells: c.cells,
    bodies: c.bodies,
    largestBody: 0,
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
  private readonly onSourceChange: ((source: Roam3dRenderSource) => void) | null;
  private readonly now: () => number;
  private readonly onSubmittedWorkDoneFn: (device: GPUDevice) => Promise<void>;
  private readonly censusIntervalMs: number;
  private readonly targetFrameMs: number;
  private readonly maxStepsPerFrame: number;
  private readonly maxPerSubmit: number;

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
    this.configForSeed = opts.configForSeed ?? ((seed) => ({ ...defaultRoam3dConfig(), seed: seed >>> 0 }));
    this.seed = (opts.initialSeed ?? defaultRoam3dConfig().seed) >>> 0;
    this.dims = roam3dDims(this.configForSeed(this.seed));
    this.foundWorldFn = opts.foundWorld ?? ((cfg) => foundRoam3d(cfg));
    this.createGpuFn = opts.createGpu ?? ((device, cfg) => Roam3dGpu.create(device, cfg));
    this.onSourceChange = opts.onSourceChange ?? null;
    this.now = opts.now ?? (() => performance.now());
    this.onSubmittedWorkDoneFn = opts.onSubmittedWorkDone ?? ((device) => device.queue.onSubmittedWorkDone());
    this.censusIntervalMs = opts.censusIntervalMs ?? DEFAULT_CENSUS_INTERVAL_MS;
    this.targetFrameMs = opts.targetFrameMs ?? DEFAULT_TARGET_FRAME_MS;
    this.maxStepsPerFrame = Math.max(1, opts.maxStepsPerFrame ?? DEFAULT_MAX_STEPS_PER_FRAME);
    this.maxPerSubmit = Math.max(1, opts.maxPerSubmit ?? DEFAULT_MAX_PER_SUBMIT);
    this.maxBatch = Math.max(1, Math.min(this.maxStepsPerFrame, opts.initialMaxBatch ?? DEFAULT_INITIAL_MAX_BATCH));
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
      try { this.gpu.destroy(); } catch { /* ignore */ }
    }
    this.gpu = gpu;
    this.loaded = false;
    return gpu.renderSource();
  }

  onError(listener: (message: string) => void): void {
    this.errorListener = listener;
  }

  async start(seed: number): Promise<void> {
    if (this.destroyed || !this.device || !this.gpu) return;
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

    const cfg = this.configForSeed(nextSeed);
    const world = this.foundWorldFn(cfg);

    let sourceChanged = false;
    if (world.paramsKey !== this.gpu.paramsKey) {
      const nextGpu = await this.createGpuFn(this.device, cfg);
      if (this.destroyed || myGen !== this.gen) {
        try { nextGpu.destroy(); } catch { /* ignore */ }
        return;
      }
      const prevGpu = this.gpu;
      this.gpu = nextGpu;
      this.gpuRecreations++;
      sourceChanged = true;
      try { prevGpu.destroy(); } catch { /* ignore */ }
    }

    if (this.destroyed || myGen !== this.gen || !this.gpu) return;

    this.gpu.upload(world);
    // `upload()` leaves the render buffer unpacked until `step()` or `renderSource()` runs;
    // call `renderSource()` now so step 0 renders immediately even when starting paused.
    const src = this.gpu.renderSource();
    if (sourceChanged) {
      this.onSourceChange?.(src);
    }

    this.loaded = true;
    this.dirty = true;
    this.pendingStats = censusToStats(world.census());
    this.lastCensusStep = 0;
    this.lastCensusMs = this.now();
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
    this.gpu.step(1, 1);
    this.step = (this.step + 1) >>> 0;
    this.submits++;
    this.dirty = true;
    this.needsPauseCensus = true;
    this.trackSubmit(1, false);
    if (this.readbackPending === 0) {
      this.needsPauseCensus = false;
      this.startCensus(this.now());
    }
  }

  prepareFrame(nowMs: number): Roam3dFrameState {
    if (this.destroyed || !this.loaded || !this.gpu) {
      return { updated: false, step: this.step, stats: null };
    }

    let updated = this.dirty;
    this.dirty = false;

    if (this.playing) {
      if (this.lastFrameMs < 0) {
        this.lastFrameMs = nowMs;
      }
      const dtMs = Math.min(250, Math.max(0, nowMs - this.lastFrameMs));
      this.lastFrameMs = nowMs;

      let toRun = 0;
      if (this.pace === 0) {
        if (this.workInFlightCount === 0) {
          toRun = Math.max(1, Math.min(this.maxStepsPerFrame, this.maxBatch));
        }
      } else {
        const maxCatchup = Math.min(this.maxStepsPerFrame, Math.max(4, Math.ceil(this.pace / 10)));
        this.stepCarry = Math.min(this.stepCarry + (dtMs * this.pace) / 1000, maxCatchup);
        if (this.workInFlightCount === 0) {
          toRun = Math.min(maxCatchup, Math.floor(this.stepCarry));
          this.stepCarry -= toRun;
        }
      }

      if (toRun > 0) {
        const perSubmit = Math.min(toRun, this.maxPerSubmit);
        this.gpu.step(toRun, perSubmit);
        this.step = (this.step + toRun) >>> 0;
        this.submits++;
        updated = true;
        this.trackSubmit(toRun, this.pace === 0);
      }
    }

    if (this.readbackPending === 0) {
      if (this.playing) {
        if (nowMs - this.lastCensusMs >= this.censusIntervalMs && this.step !== this.lastCensusStep) {
          this.startCensus(nowMs);
        }
      } else if (this.needsPauseCensus && this.step !== this.lastCensusStep) {
        this.needsPauseCensus = false;
        this.startCensus(nowMs);
      }
    }

    let stats: Roam3dStats | null = null;
    if (this.pendingStats) {
      stats = { ...this.pendingStats, step: this.step };
      this.pendingStats = null;
    }

    return { updated, step: this.step, stats };
  }

  /**
   * Read the state digest from the GPU via `gpu.digest()`, serialised after any in-flight census
   * readback so two readbacks never overlap on the device.
   */
  async readDigest(): Promise<{ step: number; seed: number; digest: string }> {
    if (this.destroyed || !this.loaded || !this.gpu) {
      throw new Error('GPU simulation is not ready');
    }
    if (this.activeCensusPromise) {
      await this.activeCensusPromise.catch(() => {});
    }
    if (this.destroyed || !this.loaded || !this.gpu) {
      throw new Error('GPU simulation is not ready');
    }
    const myGen = this.gen;
    const step = this.step;
    const seed = this.seed;
    const gpu = this.gpu;
    this.readbackPending++;
    try {
      const digest = await gpu.digest();
      if (this.destroyed || myGen !== this.gen) {
        throw new Error('GPU simulation restarted while reading digest');
      }
      return { step, seed, digest };
    } finally {
      this.readbackPending = Math.max(0, this.readbackPending - 1);
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.gen++;
    this.loaded = false;
    this.playing = false;
    this.pendingStats = null;
    this.errorListener = null;
    const gpu = this.gpu;
    this.gpu = null;
    this.device = null;
    if (gpu) {
      try { gpu.destroy(); } catch { /* device may already be lost */ }
    }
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
        const elapsed = Math.max(0.05, this.now() - t0);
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
    const sampleMsPerStep = Math.max(0.05, elapsedMs / Math.max(1, steps));
    this.emaMsPerStep =
      this.emaMsPerStep === null ? sampleMsPerStep : this.emaMsPerStep * 0.6 + sampleMsPerStep * 0.4;

    let desired: number;
    if (elapsedMs > this.targetFrameMs * 1.25) {
      desired = Math.floor(steps * (this.targetFrameMs / elapsedMs));
    } else {
      desired = Math.floor(this.targetFrameMs / this.emaMsPerStep);
      const maxGrow = Math.max(steps + 2, steps * 2);
      desired = Math.min(desired, maxGrow);
    }
    this.maxBatch = Math.max(1, Math.min(this.maxStepsPerFrame, desired));
  }

  private startCensus(nowMs: number): void {
    const gpu = this.gpu;
    if (!gpu || this.destroyed) return;
    const myGen = this.gen;
    this.lastCensusMs = nowMs;
    this.readbackPending++;
    this.censusRequests++;

    const fetchStats = async (): Promise<Roam3dStats> => {
      if (typeof gpu.readback === 'function') {
        const state = await gpu.readback();
        return statsFromGpuState(state, gpu.dims.cap, gpu.params.matter);
      }
      const c = await gpu.census();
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
          this.lastCensusMs = this.now();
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
        if (this.activeCensusPromise === p) {
          this.activeCensusPromise = null;
        }
      });

    this.activeCensusPromise = p;
  }

  private reportError(err: unknown): void {
    const msg = err instanceof Error ? err.message : String(err);
    this.errorListener?.(msg);
  }
}

export function createGpuProvider(opts?: GpuProviderOptions): GpuRoam3dProvider {
  return new GpuRoam3dProvider(opts);
}
