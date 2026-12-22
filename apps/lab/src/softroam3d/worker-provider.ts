/**
 * Main-thread provider that drives `kernel.worker.ts` (`@bl/softroam3d-ref` in a Web Worker)
 * and uploads transferred render buffers into a `Roam3dGpuSource` on the active GPUDevice.
 *
 * Guarantees:
 * - Main thread never steps the simulation kernel.
 * - Messages carry a monotonic `gen` so stale frames after a restart are ignored.
 * - At most one pending frame is held between animation frames: superseded frames are dropped
 *   immediately and their buffers are recycled back to the worker without losing census updates.
 * - Consumed frame buffers are recycled right after `writeBuffer` upload to eliminate allocations.
 */

import { roam3dConfigForWorld, roam3dDims, type Roam3dDims, type Roam3dRenderSource, type Roam3dWorldId } from '@bl/softroam3d-ref';
import type { Roam3dFrameState, Roam3dProvider, Roam3dStats } from './provider.ts';
import { createRoam3dBufferSource, type Roam3dGpuSource } from './source.ts';
import type { MainToWorker, Roam3dFood, Roam3dSizeRule, WorkerToMain } from './worker-protocol.ts';

export interface WorkerLike {
  onmessage: ((event: { data: WorkerToMain }) => void) | null;
  onerror: ((event: { message?: string }) => void) | null;
  onmessageerror: (() => void) | null;
  postMessage(message: MainToWorker, transfer?: Transferable[]): void;
  terminate(): void;
}

export interface Roam3dUploadTarget {
  uploadCells(data: Int32Array): void;
  uploadFloor(data: Uint32Array): void;
  uploadWater(data: Uint32Array): void;
  destroy(): void;
}

export interface WorkerProviderOptions {
  /** The preset world the worker founds (default `'tank'`); sent with every `start`. */
  world?: Roam3dWorldId;
  /** Enable shells & mouths (`ROAM3D_HUNT_OVERRIDES`). Default false. */
  kinds?: boolean;
  /** What size is worth (engulf, sheltered wear); default 'none'. */
  size?: Roam3dSizeRule;
  /** Where food falls (everywhere, or on moving feeding grounds); default 'everywhere'. */
  food?: Roam3dFood;
  /** Render buffer geometry; default the world's. */
  dims?: Roam3dDims;
  createWorker?: () => WorkerLike;
  /** Optional upload sink override for unit tests without a GPUDevice. */
  uploadTarget?: Roam3dUploadTarget;
  /** Read at each start: true runs the world with `steer: true` (bodies chase as one piece). */
  getSteer?: () => boolean;
  /** Read at each start: the drag on a mouth in the hunt stack (`mouthDrag`), 0 for none. */
  getJaws?: () => number;
}

interface PendingFrame {
  step: number;
  cells: ArrayBuffer;
  floorFood: ArrayBuffer;
  waterFood: ArrayBuffer;
  stats: Roam3dStats | null;
}

export class WorkerRoam3dProvider implements Roam3dProvider {
  readonly kind = 'cpu-worker' as const;
  readonly label = 'CPU (worker)';
  readonly dims: Roam3dDims;
  readonly world: Roam3dWorldId;
  readonly kinds: boolean;
  readonly size: Roam3dSizeRule;
  readonly food: Roam3dFood;

  private readonly createWorkerFn: () => WorkerLike;
  private worker: WorkerLike | null = null;
  private uploadTarget: Roam3dUploadTarget | null;
  private ownedGpuSource: Roam3dGpuSource | null = null;
  private errorListener: ((message: string) => void) | null = null;
  private readonly getSteer: () => boolean;
  private readonly getJaws: () => number;

  private gen = 0;
  private playing = true;
  private pace = 30;
  private lastStep = 0;
  private pendingFrame: PendingFrame | null = null;
  private resetting = false;
  private startWait: { gen: number; resolve: () => void } | null = null;
  private failed = false;
  private destroyed = false;

  /** Diagnostic counters exposed for tests. */
  droppedFrames = 0;
  staleFramesIgnored = 0;
  recycledFrames = 0;

  constructor(opts: WorkerProviderOptions = {}) {
    this.world = opts.world ?? 'tank';
    this.kinds = Boolean(opts.kinds);
    this.size = opts.size ?? 'none';
    this.food = opts.food ?? 'everywhere';
    this.dims = opts.dims ?? roam3dDims(roam3dConfigForWorld(this.world));
    this.createWorkerFn =
      opts.createWorker ??
      (() => new Worker(new URL('./kernel.worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike);
    this.uploadTarget = opts.uploadTarget ?? null;
    this.getSteer = opts.getSteer ?? (() => false);
    this.getJaws = opts.getJaws ?? (() => 0);
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  get isResetting(): boolean {
    return this.resetting;
  }

  get needsRestart(): boolean {
    return this.failed;
  }

  attach(device: GPUDevice): Roam3dRenderSource {
    if (this.destroyed) {
      throw new Error('softroam3d: cannot attach a destroyed WorkerRoam3dProvider');
    }
    this.ownedGpuSource?.destroy();
    const src = createRoam3dBufferSource(device, this.dims);
    this.ownedGpuSource = src;
    this.uploadTarget = src;
    return src;
  }

  onError(listener: (message: string) => void): void {
    this.errorListener = listener;
  }

  start(seed: number): Promise<void> {
    if (this.destroyed) return Promise.resolve();
    this.resolveStartWait();
    this.gen++;
    // Hold `lastStep` at the step currently uploaded in GPU buffers until the new generation's first frame arrives.
    this.pendingFrame = null;
    this.resetting = true;

    try {
      if (!this.worker || this.failed) {
        this.spawnWorker();
      }
      this.failed = false;

      const myGen = this.gen;
      const ready = new Promise<void>((resolve) => {
        this.startWait = { gen: myGen, resolve };
      });

      this.post({
        type: 'start',
        gen: myGen,
        seed: seed >>> 0,
        playing: this.playing,
        pace: this.pace,
        world: this.world,
        ...(this.kinds ? { kinds: true } : {}),
        ...(this.size !== 'none' ? { size: this.size } : {}),
        ...(this.food !== 'everywhere' ? { food: this.food } : {}),
        ...(this.getSteer() ? { steer: true } : {}),
        ...(this.getJaws() > 0 ? { jaws: this.getJaws() } : {}),
      });
      return ready;
    } catch (err) {
      this.failed = true;
      this.resetting = false;
      this.playing = false;
      this.pendingFrame = null;
      this.terminateWorker();
      this.resolveStartWait();
      throw err;
    }
  }

  setPlaying(playing: boolean): void {
    if (playing && this.failed) return;
    this.playing = playing;
    if (this.destroyed || !this.worker || this.failed || this.gen === 0) return;
    this.post({ type: 'setPlaying', gen: this.gen, playing });
  }

  setPace(stepsPerSec: number): void {
    this.pace = Number.isFinite(stepsPerSec) && stepsPerSec > 0 ? stepsPerSec : 0;
    if (this.destroyed || !this.worker || this.failed || this.gen === 0) return;
    this.post({ type: 'setPace', gen: this.gen, pace: this.pace });
  }

  stepOnce(): void {
    if (this.destroyed || !this.worker || this.failed || this.gen === 0) return;
    this.post({ type: 'stepOnce', gen: this.gen });
  }

  prepareFrame(_nowMs: number): Roam3dFrameState {
    if (this.destroyed || this.failed) {
      this.pendingFrame = null;
      return { updated: false, step: this.lastStep, stats: null };
    }
    const f = this.pendingFrame;
    if (!f) {
      return { updated: false, step: this.lastStep, stats: null };
    }
    this.pendingFrame = null;
    this.lastStep = f.step;
    this.resetting = false;

    if (this.uploadTarget) {
      this.uploadTarget.uploadCells(new Int32Array(f.cells));
      this.uploadTarget.uploadFloor(new Uint32Array(f.floorFood));
      this.uploadTarget.uploadWater(new Uint32Array(f.waterFood));
    }

    this.recycle(f.cells, f.floorFood, f.waterFood);

    const stats = f.stats ? { ...f.stats, step: f.step } : null;
    return { updated: true, step: f.step, stats };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.playing = false;
    this.resetting = false;
    this.pendingFrame = null;
    this.errorListener = null;
    this.resolveStartWait();
    this.terminateWorker();
    this.ownedGpuSource?.destroy();
    this.ownedGpuSource = null;
    this.uploadTarget = null;
  }

  private resolveStartWait(): void {
    const w = this.startWait;
    this.startWait = null;
    w?.resolve();
  }

  private spawnWorker(): void {
    this.terminateWorker();
    const w = this.createWorkerFn();
    this.worker = w;
    w.onmessage = (event) => {
      if (this.destroyed || w !== this.worker) return;
      this.handleWorkerMessage(event.data);
    };
    w.onerror = (event) => {
      if (this.destroyed || w !== this.worker) return;
      this.fail(event.message || 'Simulation worker failed');
    };
    w.onmessageerror = () => {
      if (this.destroyed || w !== this.worker) return;
      this.fail('Simulation worker sent an unreadable message');
    };
  }

  private fail(message: string): void {
    this.failed = true;
    this.resetting = false;
    this.playing = false;
    this.pendingFrame = null;
    this.terminateWorker();
    this.resolveStartWait();
    this.errorListener?.(message);
  }

  private terminateWorker(): void {
    if (!this.worker) return;
    this.worker.onmessage = null;
    this.worker.onerror = null;
    this.worker.onmessageerror = null;
    this.worker.terminate();
    this.worker = null;
  }

  private handleWorkerMessage(msg: WorkerToMain): void {
    if (msg.gen !== this.gen) {
      this.staleFramesIgnored++;
      return;
    }
    if (msg.type === 'error') {
      this.fail(msg.message);
      return;
    }
    if (msg.type !== 'frame') return;

    let stats = msg.stats;
    if (this.pendingFrame) {
      // Drop the superseded unconsumed frame, preserve its census if the newer frame omitted one,
      // and immediately recycle its buffers back to the worker.
      if (!stats && this.pendingFrame.stats) {
        stats = this.pendingFrame.stats;
      }
      this.recycle(this.pendingFrame.cells, this.pendingFrame.floorFood, this.pendingFrame.waterFood);
      this.droppedFrames++;
    }

    this.pendingFrame = {
      step: msg.step,
      cells: msg.cells,
      floorFood: msg.floorFood,
      waterFood: msg.waterFood,
      stats,
    };
    if (this.startWait && this.startWait.gen === this.gen) {
      this.resolveStartWait();
    }
  }

  private recycle(cells: ArrayBuffer, floorFood: ArrayBuffer, waterFood: ArrayBuffer): void {
    if (this.destroyed || !this.worker || this.failed) return;
    this.recycledFrames++;
    this.post({ type: 'recycle', gen: this.gen, cells, floorFood, waterFood }, [cells, floorFood, waterFood]);
  }

  private post(msg: MainToWorker, transfer?: Transferable[]): void {
    if (!this.worker) return;
    this.worker.postMessage(msg, transfer);
  }
}

export function createWorkerProvider(opts?: WorkerProviderOptions): WorkerRoam3dProvider {
  return new WorkerRoam3dProvider(opts);
}
