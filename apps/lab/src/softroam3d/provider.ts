/**
 * World provider contract for the /softroam3d/ page.
 *
 * Keeps the simulation backend behind a small async-friendly seam so the page and WebGPU renderer
 * never care whether buffers come from:
 * - `WorkerRoam3dProvider` (`worker-provider.ts`): runs `@bl/softroam3d-ref` off the main thread
 *   and uploads transferred render buffers into a `Roam3dGpuSource` on the main thread.
 * - `DemoRoam3dProvider` (`demo.ts`): deterministic stand-in (`?demo=1`) for renderer-only checks.
 * - Future `GpuRoam3dProvider` seam: implement `Roam3dProvider` by creating `Roam3dGpu` inside
 *   `attach(device)` and returning `gpu.renderSource()` directly — zero CPU upload, zero readback
 *   on the render path, advancing on the device in `prepareFrame()` and polling census at low cadence.
 */

import type { Roam3dDims, Roam3dRenderSource } from '@bl/softroam3d-ref';

export type Roam3dProviderKind = 'cpu-worker' | 'demo' | 'gpu';

export interface Roam3dStats {
  step: number;
  liveCells: number;
  bodies: number;
  largestBody: number;
  /** Fraction of live cells strictly above y = 2 tiles (in [0, 1]). */
  offFloorShare: number;
  /** Exact matter conservation residual: must always be 0. */
  residual: number;
}

export interface Roam3dPacked {
  cells: Int32Array;
  floorFood: Uint32Array;
  waterFood: Uint32Array;
  stats: Roam3dStats;
}

export interface Roam3dFrameState {
  /** True when the underlying render buffers changed since the previous `prepareFrame()`. */
  updated: boolean;
  /** Latest simulation step reflected in the render buffers. */
  step: number;
  /** Latest census stats when available (on start, single step, pause, and at low cadence). */
  stats: Roam3dStats | null;
}

export interface Roam3dProvider {
  readonly kind: Roam3dProviderKind;
  readonly label: string;
  readonly dims: Roam3dDims;

  /**
   * Bind the provider to `device` and return the `Roam3dRenderSource` the renderer reads from.
   * For a future `GpuRoam3dProvider`, this returns `gpu.renderSource()` directly with no upload buffers.
   */
  attach(device: GPUDevice): Promise<Roam3dRenderSource> | Roam3dRenderSource;

  /** Re-found the world from `seed`. */
  start(seed: number): Promise<void> | void;

  /** Enable or pause continuous stepping. */
  setPlaying(playing: boolean): void;

  /** Set target steps per second (`0` or `Infinity` = max / uncapped). */
  setPace(stepsPerSec: number): void;

  /** Advance by a single step (used while paused). */
  stepOnce(): Promise<void> | void;

  /**
   * Called once per animation frame before `renderer.render()`.
   * Upload-backed providers consume at most one latest frame, upload to GPU, and recycle buffers.
   * A future GPU provider encodes/submits paced GPU steps directly into its own `Roam3dRenderSource`.
   */
  prepareFrame(nowMs: number): Roam3dFrameState;

  /** Subscribe to asynchronous runtime errors (such as worker crashes). */
  onError?(listener: (message: string) => void): void;

  /** True after a terminal runtime error (such as a terminated worker) until `start()` succeeds. */
  readonly needsRestart?: boolean;

  /** Optional transactional source-rebind hooks so old GPU buffers stay alive until the renderer commits. */
  beginSourceRebind?(): void;
  commitSourceRebind?(): void;
  rollbackSourceRebind?(): void;

  /** Release any worker, timers, and provider-owned GPU buffers. */
  destroy(): void;
}
