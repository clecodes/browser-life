/**
 * Single-flight lifecycle & exclusive action coordinator for the /softroam3d/ page.
 *
 * Isolates all stateful async transitions (WebGPU boot/retry, backend switching with automatic CPU
 * fallback, world restart / seed change, CPU digest verification, and device-lost recovery) behind
 * one serialized `exclusive()` queue so no two state-changing operations can interleave, no
 * superseded device/renderer/provider/worker can leak, and page `playing` state can never disagree
 * with the active provider.
 *
 * Kept DOM-free behind `Roam3dSessionHost` so every concurrency, error-scope, and pause-on-error
 * invariant can be unit-tested directly in Node/Vitest with fakes.
 */

import type { Roam3dDims, Roam3dRenderSource } from '@bl/softroam3d-ref';
import type { Roam3dProvider } from './provider.ts';
import type { Roam3dRenderer } from './render.ts';

export type SimBackend = 'gpu' | 'cpu';

export interface GpuDigestProvider extends Roam3dProvider {
  readonly kind: 'gpu';
  readonly currentStep: number;
  readDigest(): Promise<{ step: number; seed: number; digest: string; steer?: boolean }>;
}

export interface Roam3dUiState {
  ready: boolean;
  busy: boolean;
  booting: boolean;
  playing: boolean;
  verifyActive: boolean;
  needsRestart: boolean;
  providerKind: Roam3dProvider['kind'] | null;
}

/** What the host asks of a device for the current world (see `Roam3dSessionHost.requiredLimits`). */
export interface Roam3dDeviceRequest {
  /** WebGPU limits to request; empty or absent requests none (a plain `adapter.requestDevice()`). */
  limits?: Record<string, number>;
  /** Set when this adapter cannot run the world: shown on the capability banner, and no device is requested. */
  refuse?: string;
}

export interface Roam3dSessionHost {
  readonly useDemo: boolean;
  readonly initialPlaying: boolean;
  readonly maxVerifySteps?: number;
  readonly maxDeviceRecoveries?: number;

  /** Limits the current world needs from `adapter`, or why it cannot run there. Absent: no limits. */
  requiredLimits?(adapter: GPUAdapter): Roam3dDeviceRequest;
  /** Told about every adapter before a device is requested (e.g. to disable worlds it cannot run). */
  onAdapterLimits?(adapter: GPUAdapter): void;
  /**
   * Whether a failed GPU simulation (creation, restart, device loss) may fall back to the CPU worker. Default true;
   * false for worlds too big to watch on the CPU, which then show the capability banner instead.
   */
  allowCpuFallback?(): boolean;
  /** The step cap for "Check against CPU" in the current world (read at each check). Default `maxVerifySteps`. */
  verifyMaxSteps?(): number;

  getGpu(): GPU | null;
  getCanvasContext(): GPUCanvasContext | null;
  getSeed(): number;
  getPace(): number;

  createProvider(backend: SimBackend, onSourceChange: (src: Roam3dRenderSource) => void): Roam3dProvider;
  createDemoProvider(): Roam3dProvider;
  createRenderer(
    device: GPUDevice,
    ctx: GPUCanvasContext,
    format: GPUTextureFormat,
    source: Roam3dRenderSource,
  ): Roam3dRenderer;
  isGpuDigestProvider(provider: Roam3dProvider | null): provider is GpuDigestProvider;
  /** `steer`: the digested GPU world's setting, replayed by the CPU (not the page's current choice). */
  runCpuDigest(seed: number, steps: number, runId: number, signal: AbortSignal, steer?: boolean): Promise<string>;

  onDimsChange(dims: Roam3dDims): void;
  onSourceRebound(): void;
  onProviderInstalled(provider: Roam3dProvider): void;
  onWorldResetStart(): void;
  onWorldResetComplete(): void;
  onPlayingChanged(playing: boolean): void;
  onUiState(state: Roam3dUiState): void;
  syncCanvasSize(): void;
  ensureRafStarted(): void;

  showCapabilityBanner(reason: string, allowRetry: boolean): void;
  hideCapabilityBanner(): void;
  showError(msg: string): void;
  showFallbackNote(msg: string): void;
  setVerifyStatus(msg: string, tone?: '' | 'pending' | 'ok' | 'diff' | 'warn'): void;
}

const DEFAULT_MAX_VERIFY_STEPS = 2000;
const GPU_ONLY_HINT = 'This world runs only on the GPU: pick a smaller world, or try another WebGPU browser or device.';
const DEFAULT_MAX_DEVICE_RECOVERIES = 3;

const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US');

export class VerifyCancelledError extends Error {
  constructor() {
    super('Verification cancelled');
    this.name = 'VerifyCancelledError';
  }
}

export class Roam3dSession {
  private readonly host: Roam3dSessionHost;
  private readonly maxVerifySteps: number;
  private readonly maxDeviceRecoveries: number;

  private device: GPUDevice | null = null;
  private deviceErrorListener: ((e: Event) => void) | null = null;
  private canvasCtx: GPUCanvasContext | null = null;
  private canvasFormat: GPUTextureFormat = 'bgra8unorm';
  private renderer: Roam3dRenderer | null = null;
  private provider: Roam3dProvider | null = null;
  private currentSource: Roam3dRenderSource | null = null;
  private pendingRestartSource: Roam3dRenderSource | null = null;
  private restartSourceHook: ((src: Roam3dRenderSource) => void) | null = null;
  private lastError = '';

  private playing: boolean;
  private ready = false;
  private restartFailed = false;
  private destroyed = false;

  // Single-flight & exclusive mutex state
  private tail: Promise<unknown> = Promise.resolve();
  private busyCount = 0;
  private bootInFlight = false;
  private bootGen = 0;
  private deviceRecoveries = 0;

  // Coalescing state for rapid repeated restarts or simulation switches
  private queuedRestart: Promise<boolean> | null = null;
  private pendingBackend: SimBackend | null = null;
  private queuedBackendSwitch: Promise<boolean> | null = null;

  // CPU verification state
  private verifyRunId = 0;
  private verifyActive = false;
  private verifyAbort: AbortController | null = null;

  constructor(host: Roam3dSessionHost) {
    this.host = host;
    this.playing = host.initialPlaying;
    this.maxVerifySteps = host.maxVerifySteps ?? DEFAULT_MAX_VERIFY_STEPS;
    this.maxDeviceRecoveries = host.maxDeviceRecoveries ?? DEFAULT_MAX_DEVICE_RECOVERIES;
  }

  get activeProvider(): Roam3dProvider | null {
    return this.provider;
  }

  get activeRenderer(): Roam3dRenderer | null {
    return this.renderer;
  }

  get activeDevice(): GPUDevice | null {
    return this.device;
  }

  get isReady(): boolean {
    return this.ready;
  }

  get isBusy(): boolean {
    return this.busyCount > 0;
  }

  get isBooting(): boolean {
    return this.bootInFlight;
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  get isVerifyActive(): boolean {
    return this.verifyActive;
  }

  get needsRestart(): boolean {
    return this.restartFailed || Boolean(this.provider?.needsRestart);
  }

  get currentBootGen(): number {
    return this.bootGen;
  }

  emitUiState(): void {
    this.host.onUiState({
      ready: this.ready,
      busy: this.busyCount > 0,
      booting: this.bootInFlight,
      playing: this.playing,
      verifyActive: this.verifyActive,
      needsRestart: this.needsRestart,
      providerKind: this.provider?.kind ?? null,
    });
  }

  /**
   * Single-flight WebGPU boot (initial load or Retry WebGPU click).
   * Ignores re-entry while a boot is already in flight and tears down any prior device, renderer,
   * and provider before installing the new one.
   */
  boot(
    requested: SimBackend,
    opts?: { preserveFallbackNote?: boolean; resetRecoveries?: boolean },
  ): Promise<boolean> {
    if (this.destroyed || this.bootInFlight) return Promise.resolve(false);
    this.bootInFlight = true;
    if (opts?.resetRecoveries) this.deviceRecoveries = 0;
    this.emitUiState();
    return this.exclusive(async () => {
      try {
        return await this.bootLocked(requested, opts?.preserveFallbackNote ?? false);
      } finally {
        this.bootInFlight = false;
        this.emitUiState();
      }
    });
  }

  /**
   * Serialized Start again / seed change. Multiple rapid triggers while an operation is running
   * coalesce into a single follow-up restart that reads the latest seed when it executes.
   */
  restart(): Promise<boolean> {
    if (this.destroyed) return Promise.resolve(false);
    if (this.queuedRestart) return this.queuedRestart;
    const p = this.exclusive(async () => {
      this.queuedRestart = null;
      if (this.destroyed || !this.ready || !this.provider || !this.device) return false;
      return await this.restartWorldLocked(this.bootGen);
    });
    this.queuedRestart = p;
    return p;
  }

  /**
   * Serialized simulation backend switch (`gpu` <-> `cpu`). Rapid changes coalesce to the latest
   * requested backend so UI and active provider always match without overlapping installations.
   */
  switchBackend(requested: SimBackend): Promise<boolean> {
    if (this.destroyed || this.host.useDemo) return Promise.resolve(false);
    this.pendingBackend = requested;
    if (this.queuedBackendSwitch) return this.queuedBackendSwitch;
    const p = this.exclusive(async () => {
      this.queuedBackendSwitch = null;
      const target = this.pendingBackend;
      this.pendingBackend = null;
      if (!target || this.destroyed || !this.device || !this.canvasCtx) return false;
      return await this.activateBackendLocked(target, false, this.bootGen);
    });
    this.queuedBackendSwitch = p;
    return p;
  }

  /**
   * Single-flight "Check against CPU" verification, serialized on the exclusive queue so it cannot
   * interleave with restart, seed change, simulation switching, or device-lost recovery.
   */
  checkAgainstCpu(): Promise<void> {
    if (this.destroyed || this.verifyActive || this.busyCount > 0 || !this.ready || this.needsRestart) {
      return Promise.resolve();
    }
    if (!this.host.isGpuDigestProvider(this.provider)) {
      return Promise.resolve();
    }
    this.verifyActive = true;
    const myRun = ++this.verifyRunId;
    this.emitUiState();
    return this.exclusive(async () => {
      try {
        if (this.destroyed || !this.verifyActive || myRun !== this.verifyRunId) return;
        await this.checkAgainstCpuLocked(myRun);
      } finally {
        if (myRun === this.verifyRunId) {
          this.verifyActive = false;
          this.verifyAbort = null;
        }
        this.emitUiState();
      }
    });
  }

  setPlaying(next: boolean): void {
    if (next && this.needsRestart) return;
    this.playing = next;
    this.provider?.setPlaying(next);
    this.host.onPlayingChanged(next);
    this.emitUiState();
  }

  togglePlaying(): void {
    if (this.destroyed || !this.ready || this.busyCount > 0 || !this.provider || this.needsRestart) return;
    this.setPlaying(!this.playing);
  }

  stepOnce(): void {
    if (this.destroyed || !this.ready || this.busyCount > 0 || this.playing || !this.provider || this.needsRestart) return;
    void this.provider.stepOnce();
  }

  setPace(pace: number): void {
    if (this.destroyed || !this.ready || !this.provider) return;
    this.provider.setPace(pace);
  }

  cancelVerify(clearMessage = false, statusMessage?: string): void {
    const wasActive = this.verifyActive;
    this.verifyRunId++;
    this.verifyActive = false;
    const abort = this.verifyAbort;
    this.verifyAbort = null;
    if (abort) abort.abort();
    if (clearMessage) {
      this.host.setVerifyStatus('');
    } else if (wasActive && statusMessage) {
      this.host.setVerifyStatus(statusMessage, 'warn');
    }
    this.emitUiState();
  }

  /**
   * Tear down everything permanently (e.g. on page `beforeunload`), invalidating any in-flight
   * boot or verification.
   */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.bootGen++;
    this.teardownDevice();
    this.emitUiState();
  }

  /** Wait until all currently queued exclusive operations have settled (useful for tests). */
  whenIdle(): Promise<void> {
    return this.tail.then(() => undefined);
  }

  private exclusive<T>(fn: () => Promise<T>): Promise<T> {
    this.busyCount++;
    this.emitUiState();
    const run = async (): Promise<T> => {
      try {
        return await fn();
      } finally {
        this.busyCount = Math.max(0, this.busyCount - 1);
        this.emitUiState();
      }
    };
    const p = this.tail.then(run, run);
    this.tail = p.catch(() => undefined);
    return p;
  }

  private cpuFallbackAllowed(): boolean {
    return this.host.useDemo || (this.host.allowCpuFallback?.() ?? true);
  }

  private verifyCap(): number {
    const v = this.host.verifyMaxSteps?.();
    return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : this.maxVerifySteps;
  }

  /** Open an out-of-memory scope and, inside it, a validation scope (popped in the reverse order by `popScopes`). */
  private pushScopes(dev: GPUDevice): boolean {
    if (typeof dev.pushErrorScope !== 'function' || typeof dev.popErrorScope !== 'function') return false;
    dev.pushErrorScope('out-of-memory');
    dev.pushErrorScope('validation');
    return true;
  }

  /** Pop both scopes `pushScopes` opened, always both, even when the first pop fails. */
  private async popScopes(
    dev: GPUDevice,
    pushed: boolean,
  ): Promise<{ validation: GPUError | null; oom: GPUError | null; popErr: unknown }> {
    const out: { validation: GPUError | null; oom: GPUError | null; popErr: unknown } = { validation: null, oom: null, popErr: null };
    if (!pushed) return out;
    try {
      out.validation = await dev.popErrorScope();
    } catch (err) {
      out.popErr = err;
    }
    try {
      out.oom = await dev.popErrorScope();
    } catch (err) {
      if (!out.popErr) out.popErr = err;
    }
    return out;
  }

  private teardownDevice(): void {
    this.cancelVerify(false);
    this.ready = false;
    this.restartFailed = false;

    const prevProvider = this.provider;
    this.provider = null;
    const prevRenderer = this.renderer;
    this.renderer = null;
    this.currentSource = null;
    this.pendingRestartSource = null;
    const prevDevice = this.device;
    const prevListener = this.deviceErrorListener;
    this.device = null;
    this.deviceErrorListener = null;

    if (prevProvider) {
      try { prevProvider.destroy(); } catch { /* ignore */ }
    }
    if (prevRenderer) {
      try { prevRenderer.destroy(); } catch { /* ignore */ }
    }
    if (prevDevice) {
      if (prevListener && typeof prevDevice.removeEventListener === 'function') {
        try { prevDevice.removeEventListener('uncapturederror', prevListener); } catch { /* ignore */ }
      }
      try { prevDevice.destroy(); } catch { /* ignore */ }
    }
  }

  private reportHostError(msg: string): void {
    this.lastError = msg;
    this.host.showError(msg);
  }

  private wireDevice(dev: GPUDevice): void {
    const onUncaptured = (e: Event) => {
      if (dev !== this.device) return;
      const msg = (e as GPUUncapturedErrorEvent).error?.message ?? 'unknown WebGPU error';
      console.error('WebGPU (softroam3d):', msg);
      this.reportHostError(`WebGPU error: ${msg}`);
    };
    this.deviceErrorListener = onUncaptured;
    if (typeof dev.addEventListener === 'function') {
      dev.addEventListener('uncapturederror', onUncaptured);
    }
    if (dev.lost) {
      void dev.lost.then((info) => {
        if (this.destroyed || dev !== this.device || info.reason === 'destroyed') return;
        this.enqueueDeviceLost(dev, info.message || info.reason || 'device lost');
      });
    }
  }

  private enqueueDeviceLost(lostDev: GPUDevice, reason: string): void {
    // Abort any running verify worker immediately so it releases the exclusive lock without delay.
    this.cancelVerify(true);
    void this.exclusive(async () => {
      if (this.destroyed || lostDev !== this.device) return;
      this.teardownDevice();
      this.deviceRecoveries++;
      if (this.deviceRecoveries > this.maxDeviceRecoveries) {
        this.showCapabilityBanner(`WebGPU device was lost repeatedly (${reason}).`, true);
        return;
      }
      if (!this.cpuFallbackAllowed()) {
        this.showCapabilityBanner(`WebGPU device was lost (${reason}). ${GPU_ONLY_HINT}`, true);
        return;
      }

      const note = this.host.useDemo
        ? `WebGPU device was lost (${reason}). Reconnecting renderer…`
        : `WebGPU device was lost (${reason}). Fell back to CPU (worker).`;
      this.host.showFallbackNote(note);

      this.bootInFlight = true;
      this.emitUiState();
      try {
        await this.bootLocked('cpu', true);
      } finally {
        this.bootInFlight = false;
        this.emitUiState();
      }
    });
  }

  private showCapabilityBanner(reason: string, allowRetry: boolean): void {
    this.provider?.setPlaying(false);
    this.playing = false;
    this.ready = false;
    this.host.onPlayingChanged(false);
    this.host.showCapabilityBanner(reason, allowRetry);
    this.emitUiState();
  }

  private async bootLocked(requested: SimBackend, preserveFallbackNote: boolean): Promise<boolean> {
    const myBoot = ++this.bootGen;
    // Always destroy any previous device, renderer, and provider before requesting/installing a new one.
    this.teardownDevice();

    const gpu = this.host.getGpu();
    if (!gpu) {
      this.showCapabilityBanner('Your browser does not expose navigator.gpu (WebGPU is missing or disabled).', false);
      return false;
    }

    let adapter: GPUAdapter | null = null;
    try {
      adapter = await gpu.requestAdapter();
    } catch (err) {
      if (this.destroyed || myBoot !== this.bootGen) return false;
      this.showCapabilityBanner(
        `WebGPU adapter request failed: ${err instanceof Error ? err.message : String(err)}`,
        true,
      );
      return false;
    }
    if (this.destroyed || myBoot !== this.bootGen) return false;
    if (!adapter) {
      this.showCapabilityBanner('No compatible WebGPU graphics adapter was found on this device.', true);
      return false;
    }

    let request: Roam3dDeviceRequest | undefined;
    try {
      this.host.onAdapterLimits?.(adapter);
      request = this.host.requiredLimits?.(adapter);
    } catch (err) {
      this.showCapabilityBanner(
        `Could not read this adapter's WebGPU limits: ${err instanceof Error ? err.message : String(err)}`,
        true,
      );
      return false;
    }
    if (request?.refuse) {
      this.showCapabilityBanner(request.refuse, false);
      return false;
    }
    const limits = request?.limits;
    const wantsLimits = limits !== undefined && Object.keys(limits).length > 0;

    let nextDevice: GPUDevice;
    try {
      // With nothing to ask for, request the device exactly as before (no descriptor at all).
      nextDevice = wantsLimits ? await adapter.requestDevice({ requiredLimits: limits }) : await adapter.requestDevice();
    } catch (err) {
      if (this.destroyed || myBoot !== this.bootGen) return false;
      this.showCapabilityBanner(
        `WebGPU device creation failed: ${err instanceof Error ? err.message : String(err)}`,
        true,
      );
      return false;
    }
    if (this.destroyed || myBoot !== this.bootGen) {
      try { nextDevice.destroy(); } catch { /* ignore */ }
      return false;
    }

    const ctx = this.canvasCtx ?? this.host.getCanvasContext();
    if (!ctx) {
      try { nextDevice.destroy(); } catch { /* ignore */ }
      this.showCapabilityBanner('Could not acquire a WebGPU canvas context.', true);
      return false;
    }

    this.device = nextDevice;
    this.canvasCtx = ctx;
    this.canvasFormat = gpu.getPreferredCanvasFormat();
    this.wireDevice(nextDevice);

    const ok = await this.activateBackendLocked(requested, preserveFallbackNote, myBoot);
    if (!ok || this.destroyed || myBoot !== this.bootGen || this.device !== nextDevice) {
      if (this.destroyed || myBoot !== this.bootGen) {
        if (this.device === nextDevice) {
          this.teardownDevice();
        } else {
          try { nextDevice.destroy(); } catch { /* ignore */ }
        }
        return false;
      }
      const reason = this.lastError || 'WebGPU initialization failed.';
      this.teardownDevice();
      this.showCapabilityBanner(reason, true);
      return false;
    }

    this.host.ensureRafStarted();
    return true;
  }

  private wireProviderErrors(target: Roam3dProvider): void {
    target.onError?.((msg) => {
      if (target !== this.provider) return;
      // Pause both the provider and session state so the animation loop never issues another step
      // after a provider error until the user explicitly resumes playback (or restarts a dead worker).
      target.setPlaying(false);
      this.playing = false;
      this.host.onPlayingChanged(false);
      const text = target.needsRestart
        ? `Simulation error: ${msg}. Click Start again to restart the worker.`
        : `Simulation error: ${msg}`;
      this.reportHostError(text);
      this.emitUiState();
    });
  }

  private createBackendProvider(
    backend: SimBackend,
    onStagingSource?: (src: Roam3dRenderSource) => void,
  ): Roam3dProvider {
    let created: Roam3dProvider | null = null;
    created = this.host.createProvider(backend, (src) => {
      if (created === this.provider) {
        if (this.restartSourceHook) {
          this.restartSourceHook(src);
        } else {
          this.currentSource = src;
          this.host.onDimsChange(src.dims);
          this.renderer?.setSource(src);
          this.host.onSourceRebound();
        }
      } else {
        onStagingSource?.(src);
      }
    });
    return created;
  }

  /**
   * Attach and start `next` on the active `GPUDevice`, then create or stage-validate the renderer
   * inside a balanced validation error scope BEFORE retiring any previous provider, mutating active
   * draw state, hiding the capability banner, or marking the session ready.
   *
   * Ownership contract: on any failure (returned `false` or thrown error), `next.destroy()` is
   * called exactly once and any previously installed provider/renderer/source remain untouched.
   */
  private async installProviderLocked(
    next: Roam3dProvider,
    myBoot: number,
    afterFallback: boolean,
    getStagedSource?: () => Roam3dRenderSource | null,
  ): Promise<boolean> {
    let nextDestroyed = false;
    const destroyNext = () => {
      if (nextDestroyed) return;
      nextDestroyed = true;
      try { next.destroy(); } catch { /* ignore */ }
    };

    const dev = this.device;
    const ctx = this.canvasCtx;
    if (!dev || !ctx || this.destroyed || myBoot !== this.bootGen) {
      destroyNext();
      return false;
    }

    // Attaching makes the provider's buffers (and, for the GPU twin, its pipelines): out of memory or invalid there
    // fails the provider, not the session.
    const attachScoped = this.pushScopes(dev);
    let source!: Roam3dRenderSource;
    // A flag, not the thrown value: a provider may reject with undefined.
    let attachFailed = false;
    let attachErr: unknown = null;
    try {
      source = await next.attach(dev);
    } catch (err) {
      attachFailed = true;
      attachErr = err;
    }
    const attachScopes = await this.popScopes(dev, attachScoped);
    if (attachFailed) {
      destroyNext();
      throw attachErr ?? new Error('Simulation failed to attach');
    }

    if (this.destroyed || myBoot !== this.bootGen || dev !== this.device) {
      destroyNext();
      return false;
    }
    if (attachScopes.oom || attachScopes.validation || attachScopes.popErr) {
      destroyNext();
      const e = attachScopes.oom ?? attachScopes.validation;
      throw new Error(
        attachScopes.oom
          ? `WebGPU ran out of memory creating the simulation: ${e!.message}`
          : e
            ? `WebGPU validation error creating the simulation: ${e.message}`
            : String(attachScopes.popErr instanceof Error ? attachScopes.popErr.message : attachScopes.popErr),
      );
    }

    // Start the candidate provider before validating/binding its source or retiring the old one.
    let startupError: string | null = null;
    next.onError?.((msg) => {
      if (next === this.provider) return;
      startupError = msg;
    });
    const startScoped = this.pushScopes(dev);
    let startFailed = false;
    let startErr: unknown = null;
    try {
      next.setPace(this.host.getPace());
      next.setPlaying(this.playing);
      await next.start(this.host.getSeed());
    } catch (err) {
      startFailed = true;
      startErr = err;
    }
    const startScopes = await this.popScopes(dev, startScoped);
    if (startFailed) {
      destroyNext();
      throw startErr ?? new Error('Simulation failed to start');
    }

    if (this.destroyed || myBoot !== this.bootGen || dev !== this.device) {
      destroyNext();
      return false;
    }
    if (startScopes.oom || startScopes.validation || startScopes.popErr) {
      destroyNext();
      const e = startScopes.oom ?? startScopes.validation;
      throw new Error(
        startScopes.oom
          ? `WebGPU ran out of memory starting the simulation: ${e!.message}`
          : e
            ? `WebGPU validation error starting the simulation: ${e.message}`
            : String(startScopes.popErr instanceof Error ? startScopes.popErr.message : startScopes.popErr),
      );
    }
    if (next.needsRestart) {
      destroyNext();
      throw new Error(startupError || 'Simulation failed to start');
    }

    // If `start()` recreated storage buffers (e.g. GpuRoam3dProvider with a changed seed), validate the latest source.
    source = getStagedSource?.() ?? source;

    let nextRenderer: Roam3dRenderer | null = null;
    let commitSource: (() => void) | null = null;

    if (!this.renderer) {
      const scoped = this.pushScopes(dev);
      let createErr: unknown = null;
      let shaderErrors: string[] = [];
      try {
        nextRenderer = this.host.createRenderer(dev, ctx, this.canvasFormat, source);
        shaderErrors = await nextRenderer.checkShaders();
      } catch (err) {
        createErr = err;
      }
      const scopes = await this.popScopes(dev, scoped);
      if (!createErr && scopes.popErr) createErr = scopes.popErr;
      const validationErr = scopes.validation;

      if (this.destroyed || myBoot !== this.bootGen || dev !== this.device) {
        nextRenderer?.destroy();
        destroyNext();
        return false;
      }
      if (createErr) {
        nextRenderer?.destroy();
        destroyNext();
        const msg = createErr instanceof Error ? createErr.message : String(createErr);
        this.reportHostError(
          afterFallback ? `Renderer creation failed after CPU fallback: ${msg}` : `Renderer creation failed: ${msg}`,
        );
        return false;
      }
      if (shaderErrors.length > 0) {
        nextRenderer?.destroy();
        destroyNext();
        this.reportHostError(`WGSL shader error: ${shaderErrors.join('; ')}`);
        return false;
      }
      if (scopes.oom) {
        nextRenderer?.destroy();
        destroyNext();
        const msg = `WebGPU ran out of memory creating the renderer: ${scopes.oom.message}`;
        // Before any fallback, throw so the caller can try the CPU worker: without the GPU simulation's buffers the
        // renderer may fit. Checked before validation errors, which an out-of-memory failure can also
        // raise. GPU-only worlds still refuse in the caller.
        if (!afterFallback) throw new Error(msg);
        this.reportHostError(msg);
        return false;
      }
      if (validationErr) {
        nextRenderer?.destroy();
        destroyNext();
        this.reportHostError(
          afterFallback
            ? `WebGPU renderer validation error after CPU fallback: ${validationErr.message}`
            : `WebGPU renderer validation error: ${validationErr.message}`,
        );
        return false;
      }
      if (next.needsRestart) {
        nextRenderer?.destroy();
        destroyNext();
        throw new Error(startupError || 'Simulation failed during startup');
      }
    } else {
      const renderer = this.renderer;
      const prevSource = this.currentSource;
      const useStage = typeof renderer.stageSource === 'function';

      const scoped = this.pushScopes(dev);
      let setErr: unknown = null;
      try {
        if (useStage) {
          commitSource = renderer.stageSource!(source);
        } else {
          renderer.setSource(source);
        }
      } catch (err) {
        setErr = err;
      }
      const scopes = await this.popScopes(dev, scoped);
      if (!setErr && scopes.popErr) setErr = scopes.popErr;
      const validationErr = scopes.validation;

      const restorePrevSource = () => {
        if (useStage) {
          try { renderer.discardStagedSource?.(); } catch { /* ignore */ }
        } else if (prevSource && !this.destroyed && dev === this.device && this.renderer === renderer) {
          try { renderer.setSource(prevSource); } catch { /* ignore */ }
        }
      };

      if (this.destroyed || myBoot !== this.bootGen || dev !== this.device) {
        restorePrevSource();
        destroyNext();
        return false;
      }
      if (setErr) {
        restorePrevSource();
        destroyNext();
        const msg = setErr instanceof Error ? setErr.message : String(setErr);
        this.reportHostError(`Renderer source bind failed: ${msg}`);
        return false;
      }
      if (validationErr) {
        restorePrevSource();
        destroyNext();
        this.reportHostError(
          afterFallback
            ? `WebGPU renderer validation error after CPU fallback: ${validationErr.message}`
            : `WebGPU renderer validation error: ${validationErr.message}`,
        );
        return false;
      }
      if (scopes.oom) {
        restorePrevSource();
        destroyNext();
        this.reportHostError(`WebGPU ran out of memory binding the renderer: ${scopes.oom.message}`);
        return false;
      }
      if (next.needsRestart) {
        restorePrevSource();
        destroyNext();
        throw new Error(startupError || 'Simulation failed during startup');
      }
    }

    // Commit only after attach, start, and renderer validation have all succeeded.
    if (nextRenderer) {
      this.renderer = nextRenderer;
    } else {
      commitSource?.();
    }
    this.currentSource = source;
    this.pendingRestartSource = null;
    this.host.onDimsChange(source.dims);

    // Keep provider playback state synchronized with page state before activating.
    next.setPlaying(this.playing);
    const prev = this.provider;
    this.provider = next;
    this.restartFailed = false;
    if (prev && prev !== next) {
      try { prev.destroy(); } catch { /* ignore */ }
    }
    this.wireProviderErrors(next);
    this.host.onProviderInstalled(next);
    this.host.hideCapabilityBanner();
    this.ready = true;
    this.host.syncCanvasSize();
    this.host.onWorldResetStart();
    this.host.onWorldResetComplete();
    return true;
  }

  private async activateBackendLocked(
    requested: SimBackend,
    preserveFallbackNote: boolean,
    myBoot: number,
  ): Promise<boolean> {
    if (!this.device || !this.canvasCtx || this.destroyed || myBoot !== this.bootGen) return false;
    this.cancelVerify(true);
    this.reportHostError('');
    if (!preserveFallbackNote) this.host.showFallbackNote('');

    if (this.host.useDemo) {
      try {
        const ok = await this.installProviderLocked(this.host.createDemoProvider(), myBoot, false);
        return ok && !this.destroyed && myBoot === this.bootGen && this.ready;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.reportHostError(`Demo simulation failed: ${msg}`);
        return false;
      }
    }

    if (requested === 'gpu') {
      try {
        let gpuStagedSource: Roam3dRenderSource | null = null;
        const gpuProv = this.createBackendProvider('gpu', (src) => {
          gpuStagedSource = src;
        });
        const ok = await this.installProviderLocked(gpuProv, myBoot, false, () => gpuStagedSource);
        return ok && !this.destroyed && myBoot === this.bootGen && this.ready;
      } catch (err) {
        if (this.destroyed || myBoot !== this.bootGen || !this.device) return false;
        const reason = err instanceof Error ? err.message : String(err);
        if (!this.cpuFallbackAllowed()) {
          this.reportHostError(`GPU simulation unavailable (${reason}). ${GPU_ONLY_HINT}`);
          return false;
        }
        this.host.showFallbackNote(`GPU simulation unavailable (${reason}). Fell back to CPU (worker).`);
        try {
          let cpuStagedSource: Roam3dRenderSource | null = null;
          const cpuProv = this.createBackendProvider('cpu', (src) => {
            cpuStagedSource = src;
          });
          const ok = await this.installProviderLocked(cpuProv, myBoot, true, () => cpuStagedSource);
          return ok && !this.destroyed && myBoot === this.bootGen && this.ready;
        } catch (fallbackErr) {
          const msg = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
          this.reportHostError(`CPU fallback failed: ${msg}`);
          return false;
        }
      }
    }

    try {
      let cpuStagedSource: Roam3dRenderSource | null = null;
      const cpuProv = this.createBackendProvider('cpu', (src) => {
        cpuStagedSource = src;
      });
      const ok = await this.installProviderLocked(cpuProv, myBoot, false, () => cpuStagedSource);
      return ok && !this.destroyed && myBoot === this.bootGen && this.ready;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.reportHostError(`CPU simulation failed: ${msg}`);
      return false;
    }
  }

  private markRestartFailed(prov: Roam3dProvider, errorMsg: string | null): void {
    prov.setPlaying(false);
    this.playing = false;
    this.restartFailed = true;
    this.host.onPlayingChanged(false);
    if (errorMsg) {
      this.reportHostError(errorMsg);
    }
    this.emitUiState();
  }

  private async restartWorldLocked(myBoot: number): Promise<boolean> {
    if (!this.provider || !this.device || this.destroyed || myBoot !== this.bootGen) return false;
    const prov = this.provider;
    const dev = this.device;
    this.cancelVerify(true);
    this.reportHostError('');
    try {
      this.host.onWorldResetStart();
      prov.setPace(this.host.getPace());
      prov.setPlaying(this.playing);
      let reboundSource: Roam3dRenderSource | null = null;
      this.restartSourceHook = (src) => {
        reboundSource = src;
      };
      prov.beginSourceRebind?.();
      const startScoped = this.pushScopes(dev);
      let startFailed = false;
      let startErr: unknown = null;
      try {
        await prov.start(this.host.getSeed());
      } catch (err) {
        startFailed = true;
        startErr = err;
      } finally {
        this.restartSourceHook = null;
      }
      const startScopes = await this.popScopes(dev, startScoped);
      // On a failed start, a provider with rollback puts its previous source back. One without rollback may already
      // have switched sources, so keep the new one to bind after a successful retry (unless the retry sends a newer one).
      const rollbackOrKeep = () => {
        if (typeof prov.rollbackSourceRebind === 'function') {
          prov.rollbackSourceRebind();
        } else if (reboundSource) {
          this.pendingRestartSource = reboundSource as Roam3dRenderSource;
        }
      };
      if (startFailed) {
        rollbackOrKeep();
        throw startErr ?? new Error('Simulation failed to restart');
      }
      if (this.destroyed || myBoot !== this.bootGen || this.provider !== prov || dev !== this.device) {
        prov.rollbackSourceRebind?.();
        return false;
      }
      if (startScopes.oom || startScopes.validation || startScopes.popErr) {
        rollbackOrKeep();
        const e = startScopes.oom ?? startScopes.validation;
        throw new Error(
          startScopes.oom
            ? `WebGPU ran out of memory restarting the simulation: ${e!.message}`
            : e
              ? `WebGPU validation error restarting the simulation: ${e.message}`
              : String(startScopes.popErr instanceof Error ? startScopes.popErr.message : startScopes.popErr),
        );
      }
      if (prov.needsRestart) {
        rollbackOrKeep();
        this.markRestartFailed(prov, this.lastError ? null : 'Restart failed. Click Start again to retry.');
        return false;
      }
      const nextSource = (reboundSource as Roam3dRenderSource | null) ?? this.pendingRestartSource;
      if (nextSource) {
        const renderer = this.renderer;
        if (renderer) {
          const prevSource = this.currentSource;
          const useStage = typeof renderer.stageSource === 'function';
          const bindScoped = this.pushScopes(dev);
          let commitSource: (() => void) | null = null;
          let bindErr: unknown = null;
          try {
            if (useStage) commitSource = renderer.stageSource!(nextSource);
            else renderer.setSource(nextSource);
          } catch (err) {
            bindErr = err;
          }
          const bindScopes = await this.popScopes(dev, bindScoped);
          if (!bindErr && bindScopes.popErr) bindErr = bindScopes.popErr;
          const discardOrRestore = () => {
            if (useStage) {
              try { renderer.discardStagedSource?.(); } catch { /* ignore */ }
            } else if (prevSource && !this.destroyed && dev === this.device && this.renderer === renderer) {
              try { renderer.setSource(prevSource); } catch { /* ignore */ }
            }
          };
          if (this.destroyed || myBoot !== this.bootGen || this.provider !== prov || dev !== this.device) {
            discardOrRestore();
            prov.rollbackSourceRebind?.();
            return false;
          }
          if (bindErr || bindScopes.oom || bindScopes.validation) {
            discardOrRestore();
            if (typeof prov.rollbackSourceRebind === 'function') {
              prov.rollbackSourceRebind();
              this.pendingRestartSource = null;
            } else {
              this.pendingRestartSource = nextSource;
            }
            const e = bindScopes.oom ?? bindScopes.validation;
            const detail = bindScopes.oom
              ? `WebGPU ran out of memory binding the renderer: ${bindScopes.oom.message}`
              : e
                ? `WebGPU renderer validation error: ${e.message}`
                : (bindErr instanceof Error ? bindErr.message : String(bindErr));
            throw new Error(detail);
          }
          commitSource?.();
        }
        prov.commitSourceRebind?.();
        this.pendingRestartSource = null;
        this.currentSource = nextSource;
        this.host.onDimsChange(nextSource.dims);
        this.host.onSourceRebound();
      } else {
        prov.commitSourceRebind?.();
      }
      this.restartFailed = false;
      this.host.onWorldResetComplete();
      this.emitUiState();
      return true;
    } catch (err) {
      if (this.destroyed || myBoot !== this.bootGen || this.provider !== prov) return false;
      const msg = err instanceof Error ? err.message : String(err);
      if (prov.kind === 'gpu' && !this.cpuFallbackAllowed()) {
        this.markRestartFailed(prov, `Restart failed: ${msg}. ${GPU_ONLY_HINT} Click Start again to retry.`);
        return false;
      }
      if (prov.kind === 'gpu') {
        this.host.showFallbackNote(`GPU simulation could not restart (${msg}). Fell back to CPU (worker).`);
        const fallbackOk = await this.activateBackendLocked('cpu', true, myBoot);
        if (fallbackOk) return true;
        if (!this.destroyed && myBoot === this.bootGen && this.provider === prov) {
          this.host.showFallbackNote('');
          const fallbackErr = this.lastError;
          const combined = fallbackErr
            ? `Restart failed: ${msg} (${fallbackErr}). Click Start again to retry.`
            : `Restart failed: ${msg}. Click Start again to retry.`;
          this.markRestartFailed(prov, combined);
        }
        return false;
      }
      this.markRestartFailed(prov, `Restart failed: ${msg}. Click Start again to retry.`);
      return false;
    }
  }

  private async checkAgainstCpuLocked(myRun: number): Promise<void> {
    if (this.destroyed || !this.ready || !this.host.isGpuDigestProvider(this.provider)) return;
    if (!this.verifyActive || myRun !== this.verifyRunId) return;
    const gpuProv = this.provider;

    // Pause both page and provider before reading the GPU digest so step count stays fixed.
    if (this.playing) {
      this.setPlaying(false);
    }

    const cap = this.verifyCap();
    const stepAtPause = gpuProv.currentStep;
    if (stepAtPause > cap) {
      this.host.setVerifyStatus(
        `Skipped: step ${fmtInt(stepAtPause)} exceeds the ${fmtInt(cap)}-step browser check cap. Start again to check an earlier step.`,
        'warn',
      );
      return;
    }

    const abort = new AbortController();
    this.verifyAbort = abort;
    this.host.setVerifyStatus(`Checking against CPU at step ${fmtInt(stepAtPause)}…`, 'pending');

    try {
      const gpuRes = await gpuProv.readDigest();
      if (this.destroyed || myRun !== this.verifyRunId || abort.signal.aborted || this.provider !== gpuProv) return;
      if (gpuRes.step > cap) {
        this.host.setVerifyStatus(
          `Skipped: step ${fmtInt(gpuRes.step)} exceeds the ${fmtInt(cap)}-step browser check cap.`,
          'warn',
        );
        return;
      }

      const cpuDigest = await this.host.runCpuDigest(gpuRes.seed, gpuRes.step, myRun, abort.signal, gpuRes.steer === true);
      if (this.destroyed || myRun !== this.verifyRunId || abort.signal.aborted || this.provider !== gpuProv) return;

      if (gpuRes.digest === cpuDigest) {
        this.host.setVerifyStatus(
          `equal at step ${fmtInt(gpuRes.step)} (GPU ${gpuRes.digest}, CPU ${cpuDigest})`,
          'ok',
        );
      } else {
        this.host.setVerifyStatus(
          `DIFFERENT at step ${fmtInt(gpuRes.step)} (GPU ${gpuRes.digest}, CPU ${cpuDigest})`,
          'diff',
        );
      }
    } catch (err) {
      if (err instanceof VerifyCancelledError || abort.signal.aborted || myRun !== this.verifyRunId) return;
      const msg = err instanceof Error ? err.message : String(err);
      this.host.setVerifyStatus(`Check failed: ${msg}`, 'diff');
    }
  }
}
