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
  readDigest(): Promise<{ step: number; seed: number; digest: string }>;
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

export interface Roam3dSessionHost {
  readonly useDemo: boolean;
  readonly initialPlaying: boolean;
  readonly maxVerifySteps?: number;
  readonly maxDeviceRecoveries?: number;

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
  runCpuDigest(seed: number, steps: number, runId: number, signal: AbortSignal): Promise<string>;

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
  private lastError = '';

  private playing: boolean;
  private ready = false;
  private destroyed = false;

  // Single-flight & exclusive mutex state
  private tail: Promise<unknown> = Promise.resolve();
  private busyCount = 0;
  private bootInFlight = false;
  private bootGen = 0;
  private deviceRecoveries = 0;

  // Coalescing state for rapid repeated restarts or simulation switches
  private queuedRestart: Promise<void> | null = null;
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
    return Boolean(this.provider?.needsRestart);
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
  restart(): Promise<void> {
    if (this.destroyed) return Promise.resolve();
    if (this.queuedRestart) return this.queuedRestart;
    const p = this.exclusive(async () => {
      this.queuedRestart = null;
      if (this.destroyed || !this.ready || !this.provider || !this.device) return;
      await this.restartWorldLocked(this.bootGen);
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
    if (this.destroyed || this.verifyActive || this.busyCount > 0 || !this.ready) {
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

  private teardownDevice(): void {
    this.cancelVerify(false);
    this.ready = false;

    const prevProvider = this.provider;
    this.provider = null;
    const prevRenderer = this.renderer;
    this.renderer = null;
    this.currentSource = null;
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

    let nextDevice: GPUDevice;
    try {
      nextDevice = await adapter.requestDevice();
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

  private createBackendProvider(backend: SimBackend): Roam3dProvider {
    let created: Roam3dProvider | null = null;
    created = this.host.createProvider(backend, (src) => {
      if (created !== this.provider) return;
      this.currentSource = src;
      this.host.onDimsChange(src.dims);
      this.renderer?.setSource(src);
      this.host.onSourceRebound();
    });
    return created;
  }

  /**
   * Attach `next` to the active `GPUDevice` and create or rebind the renderer inside a balanced
   * validation error scope so renderer validation errors (especially after a CPU fallback on the
   * same device) are always surfaced and never silent.
   */
  private async installProviderLocked(
    next: Roam3dProvider,
    myBoot: number,
    afterFallback: boolean,
  ): Promise<boolean> {
    const dev = this.device;
    const ctx = this.canvasCtx;
    if (!dev || !ctx || this.destroyed || myBoot !== this.bootGen) {
      next.destroy();
      return false;
    }

    let source: Roam3dRenderSource;
    try {
      source = await next.attach(dev);
    } catch (err) {
      next.destroy();
      throw err;
    }

    if (this.destroyed || myBoot !== this.bootGen || dev !== this.device) {
      next.destroy();
      return false;
    }

    const hasErrorScope = typeof dev.pushErrorScope === 'function' && typeof dev.popErrorScope === 'function';

    if (!this.renderer) {
      if (hasErrorScope) dev.pushErrorScope('validation');
      let nextRenderer: Roam3dRenderer | null = null;
      let createErr: unknown = null;
      let shaderErrors: string[] = [];
      try {
        nextRenderer = this.host.createRenderer(dev, ctx, this.canvasFormat, source);
        shaderErrors = await nextRenderer.checkShaders();
      } catch (err) {
        createErr = err;
      }
      let validationErr: GPUError | null = null;
      if (hasErrorScope) {
        try {
          validationErr = await dev.popErrorScope();
        } catch (err) {
          if (!createErr) createErr = err;
        }
      }

      if (this.destroyed || myBoot !== this.bootGen || dev !== this.device) {
        nextRenderer?.destroy();
        next.destroy();
        return false;
      }
      if (createErr) {
        nextRenderer?.destroy();
        next.destroy();
        const msg = createErr instanceof Error ? createErr.message : String(createErr);
        this.reportHostError(
          afterFallback ? `Renderer creation failed after CPU fallback: ${msg}` : `Renderer creation failed: ${msg}`,
        );
        return false;
      }
      if (shaderErrors.length > 0) {
        nextRenderer?.destroy();
        next.destroy();
        this.reportHostError(`WGSL shader error: ${shaderErrors.join('; ')}`);
        return false;
      }
      if (validationErr) {
        nextRenderer?.destroy();
        next.destroy();
        this.reportHostError(
          afterFallback
            ? `WebGPU renderer validation error after CPU fallback: ${validationErr.message}`
            : `WebGPU renderer validation error: ${validationErr.message}`,
        );
        return false;
      }
      this.renderer = nextRenderer;
      this.currentSource = source;
    } else {
      const renderer = this.renderer;
      const prevSource = this.currentSource;
      const useStage = typeof renderer.stageSource === 'function';
      let commitSource: (() => void) | null = null;

      if (hasErrorScope) dev.pushErrorScope('validation');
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
      let validationErr: GPUError | null = null;
      if (hasErrorScope) {
        try {
          validationErr = await dev.popErrorScope();
        } catch (err) {
          if (!setErr) setErr = err;
        }
      }

      const restorePrevSource = () => {
        if (!useStage && prevSource && !this.destroyed && dev === this.device && this.renderer === renderer) {
          try { renderer.setSource(prevSource); } catch { /* ignore */ }
        }
      };

      if (this.destroyed || myBoot !== this.bootGen || dev !== this.device) {
        restorePrevSource();
        next.destroy();
        return false;
      }
      if (setErr) {
        restorePrevSource();
        next.destroy();
        const msg = setErr instanceof Error ? setErr.message : String(setErr);
        this.reportHostError(`Renderer source bind failed: ${msg}`);
        return false;
      }
      if (validationErr) {
        restorePrevSource();
        next.destroy();
        this.reportHostError(
          afterFallback
            ? `WebGPU renderer validation error after CPU fallback: ${validationErr.message}`
            : `WebGPU renderer validation error: ${validationErr.message}`,
        );
        return false;
      }

      commitSource?.();
      this.currentSource = source;
    }

    this.host.onDimsChange(source.dims);

    // Keep provider playback state synchronized with page state before activating.
    next.setPlaying(this.playing);
    const prev = this.provider;
    this.provider = next;
    if (prev && prev !== next) prev.destroy();
    this.wireProviderErrors(next);
    this.host.onProviderInstalled(next);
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
        if (!ok || this.destroyed || myBoot !== this.bootGen) return false;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.reportHostError(`Demo simulation failed: ${msg}`);
        return false;
      }
    } else if (requested === 'gpu') {
      const gpuProv = this.createBackendProvider('gpu');
      try {
        const ok = await this.installProviderLocked(gpuProv, myBoot, false);
        if (!ok || this.destroyed || myBoot !== this.bootGen) return false;
      } catch (err) {
        gpuProv.destroy();
        if (this.destroyed || myBoot !== this.bootGen || !this.device) return false;
        const reason = err instanceof Error ? err.message : String(err);
        this.host.showFallbackNote(`GPU simulation unavailable (${reason}). Fell back to CPU (worker).`);
        try {
          const ok = await this.installProviderLocked(this.createBackendProvider('cpu'), myBoot, true);
          if (!ok || this.destroyed || myBoot !== this.bootGen) return false;
        } catch (fallbackErr) {
          const msg = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
          this.reportHostError(`CPU fallback failed: ${msg}`);
          return false;
        }
      }
    } else {
      try {
        const ok = await this.installProviderLocked(this.createBackendProvider('cpu'), myBoot, false);
        if (!ok || this.destroyed || myBoot !== this.bootGen) return false;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.reportHostError(`CPU simulation failed: ${msg}`);
        return false;
      }
    }

    this.host.hideCapabilityBanner();
    this.ready = true;
    this.host.syncCanvasSize();
    await this.restartWorldLocked(myBoot);
    return !this.destroyed && myBoot === this.bootGen && this.ready;
  }

  private async restartWorldLocked(myBoot: number): Promise<void> {
    if (!this.provider || !this.device || this.destroyed || myBoot !== this.bootGen) return;
    this.cancelVerify(true);
    this.reportHostError('');
    try {
      this.host.onWorldResetStart();
      this.provider.setPace(this.host.getPace());
      this.provider.setPlaying(this.playing);
      await this.provider.start(this.host.getSeed());
      if (this.destroyed || myBoot !== this.bootGen || !this.provider || this.provider.needsRestart) return;
      this.host.onWorldResetComplete();
    } catch (err) {
      if (this.destroyed || myBoot !== this.bootGen || !this.provider) return;
      const msg = err instanceof Error ? err.message : String(err);
      if (this.provider.kind === 'gpu') {
        this.host.showFallbackNote(`GPU simulation could not restart (${msg}). Fell back to CPU (worker).`);
        await this.activateBackendLocked('cpu', true, myBoot);
        return;
      }
      this.reportHostError(`Restart failed: ${msg}`);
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

    const stepAtPause = gpuProv.currentStep;
    if (stepAtPause > this.maxVerifySteps) {
      this.host.setVerifyStatus(
        `Skipped: step ${fmtInt(stepAtPause)} exceeds the ${fmtInt(this.maxVerifySteps)}-step browser check cap. Start again to check an earlier step.`,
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
      if (gpuRes.step > this.maxVerifySteps) {
        this.host.setVerifyStatus(
          `Skipped: step ${fmtInt(gpuRes.step)} exceeds the ${fmtInt(this.maxVerifySteps)}-step browser check cap.`,
          'warn',
        );
        return;
      }

      const cpuDigest = await this.host.runCpuDigest(gpuRes.seed, gpuRes.step, myRun, abort.signal);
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
