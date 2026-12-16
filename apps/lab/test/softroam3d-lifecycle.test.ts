import { describe, expect, it } from 'vitest';
import { defaultRoam3dConfig, roam3dDims, type Roam3dDims, type Roam3dRenderSource } from '@bl/softroam3d-ref';
import {
  Roam3dSession,
  VerifyCancelledError,
  type GpuDigestProvider,
  type Roam3dSessionHost,
  type Roam3dUiState,
  type SimBackend,
} from '../src/softroam3d/lifecycle.ts';
import type { Roam3dFrameState, Roam3dProvider } from '../src/softroam3d/provider.ts';
import type { Roam3dRenderer } from '../src/softroam3d/render.ts';

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (err: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const TEST_DIMS: Roam3dDims = roam3dDims(defaultRoam3dConfig());

/**
 * A fake device with a real error-scope stack: an armed error lands in the innermost open scope of its filter when
 * the operation that would raise it runs (`raise()` for the renderer, `raiseAttach()` for a provider's attach).
 */
class FakeDevice {
  readonly id: number;
  destroyed = false;
  scopes: Array<{ filter: GPUErrorFilter; error: GPUError | null }> = [];
  pushedFilters: GPUErrorFilter[] = [];
  requestedDescriptors: Array<GPUDeviceDescriptor | undefined> = [];
  /** Validation error raised by the next renderer operation (create/checkShaders, setSource, stageSource). */
  nextPopError: GPUError | null = null;
  /** Out-of-memory error raised by the next renderer operation. */
  nextOomError: GPUError | null = null;
  /** Errors raised by the next provider attach. */
  nextAttachError: GPUError | null = null;
  nextAttachOom: GPUError | null = null;
  listeners = new Map<string, Set<(e: Event) => void>>();
  readonly lostDeferred = deferred<{ reason: string; message: string }>();

  constructor(id: number) {
    this.id = id;
  }

  get lost(): Promise<{ reason: string; message: string }> {
    return this.lostDeferred.promise;
  }

  get errorScopeDepth(): number {
    return this.scopes.length;
  }

  pushErrorScope(filter: GPUErrorFilter): void {
    this.scopes.push({ filter, error: null });
    this.pushedFilters.push(filter);
  }

  async popErrorScope(): Promise<GPUError | null> {
    const top = this.scopes.pop();
    if (!top) throw new Error('popErrorScope with no open scope');
    return top.error;
  }

  private land(filter: GPUErrorFilter, err: GPUError | null): void {
    if (!err) return;
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      if (this.scopes[i]!.filter === filter) {
        this.scopes[i]!.error ??= err;
        return;
      }
    }
  }

  raise(): void {
    this.land('validation', this.nextPopError);
    this.land('out-of-memory', this.nextOomError);
    this.nextPopError = null;
    this.nextOomError = null;
  }

  raiseAttach(): void {
    this.land('validation', this.nextAttachError);
    this.land('out-of-memory', this.nextAttachOom);
    this.nextAttachError = null;
    this.nextAttachOom = null;
  }

  addEventListener(type: string, fn: (e: Event) => void): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn);
  }

  removeEventListener(type: string, fn: (e: Event) => void): void {
    this.listeners.get(type)?.delete(fn);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.lostDeferred.resolve({ reason: 'destroyed', message: 'destroyed' });
  }
}

class FakeRenderer implements Roam3dRenderer {
  readonly device: FakeDevice;
  destroyed = false;
  sources: Roam3dRenderSource[] = [];
  shaderErrors: string[] = [];
  stageSource?: (source: Roam3dRenderSource) => () => void;
  discardStagedSource?: () => void;

  constructor(device: FakeDevice, initialSource: Roam3dRenderSource) {
    this.device = device;
    this.sources.push(initialSource);
  }

  get currentSource(): Roam3dRenderSource {
    return this.sources[this.sources.length - 1]!;
  }

  render(): void { /* noop */ }

  setSource(source: Roam3dRenderSource): void {
    this.device.raise();
    const owner = (source.cells as unknown as { ownerDevice?: FakeDevice }).ownerDevice;
    if (owner && owner !== this.device) {
      throw new Error(`cross-device setSource: renderer device ${this.device.id} vs buffer device ${owner.id}`);
    }
    this.sources.push(source);
  }

  resize(): void { /* noop */ }

  async checkShaders(): Promise<string[]> {
    this.device.raise();
    return this.shaderErrors;
  }

  destroy(): void {
    this.destroyed = true;
  }
}

class FakeProvider implements Roam3dProvider {
  readonly kind: 'gpu' | 'cpu-worker' | 'demo';
  readonly label: string;
  readonly dims = TEST_DIMS;
  readonly id: number;

  playing = true;
  pace = 30;
  currentStep = 10;
  destroyed = false;
  destroyCount = 0;
  startCalls: number[] = [];
  attachDeferred: Deferred<Roam3dRenderSource> | null = null;
  startDeferred: Deferred<void> | null = null;
  digestDeferred: Deferred<{ step: number; seed: number; digest: string }> | null = null;
  attachError: Error | null = null;
  startError: Error | null = null;
  errorCb: ((msg: string) => void) | null = null;
  onSourceChange: ((src: Roam3dRenderSource) => void) | null = null;
  attachedDevice: FakeDevice | null = null;

  constructor(kind: 'gpu' | 'cpu-worker' | 'demo', id: number) {
    this.kind = kind;
    this.label = kind === 'gpu' ? 'GPU (WebGPU compute)' : kind === 'cpu-worker' ? 'CPU (worker)' : 'Stand-in demo';
    this.id = id;
  }

  async attach(device: GPUDevice): Promise<Roam3dRenderSource> {
    this.attachedDevice = device as unknown as FakeDevice;
    this.attachedDevice.raiseAttach?.();
    if (this.attachError) throw this.attachError;
    if (this.attachDeferred) return await this.attachDeferred.promise;
    return {
      dims: this.dims,
      cells: { ownerDevice: device, ownerProvider: this } as unknown as GPUBuffer,
      floorFood: { ownerDevice: device, ownerProvider: this } as unknown as GPUBuffer,
      waterFood: { ownerDevice: device, ownerProvider: this } as unknown as GPUBuffer,
    };
  }

  async start(seed: number): Promise<void> {
    this.startCalls.push(seed);
    if (this.startError) throw this.startError;
    if (this.startDeferred) {
      await this.startDeferred.promise;
    }
  }

  setPlaying(playing: boolean): void {
    this.playing = playing;
  }

  setPace(stepsPerSec: number): void {
    this.pace = stepsPerSec;
  }

  stepOnce(): void {
    this.currentStep++;
  }

  prepareFrame(): Roam3dFrameState {
    return { updated: false, step: this.currentStep, stats: null };
  }

  onError(listener: (message: string) => void): void {
    this.errorCb = listener;
  }

  /** The steer setting the fake GPU world reports with its digest. */
  digestSteer: boolean | undefined = undefined;

  async readDigest(): Promise<{ step: number; seed: number; digest: string; steer?: boolean }> {
    if (this.digestDeferred) return await this.digestDeferred.promise;
    return { step: this.currentStep, seed: 1, digest: 'abcd', steer: this.digestSteer };
  }

  emitError(msg: string): void {
    this.errorCb?.(msg);
  }

  destroy(): void {
    this.destroyCount++;
    this.destroyed = true;
    this.playing = false;
  }
}

function makeHarness(overrides: Partial<{
  initialPlaying: boolean;
  maxDeviceRecoveries: number;
  requestAdapter: () => Promise<GPUAdapter | null>;
  requestDevice: (devId: number) => Promise<FakeDevice>;
  onCreateProvider: (backend: SimBackend, p: FakeProvider) => void;
  onCreateRenderer: (dev: FakeDevice, r: FakeRenderer) => void;
  runCpuDigest: (seed: number, steps: number, runId: number, signal: AbortSignal, steer?: boolean) => Promise<string>;
  requiredLimits: Roam3dSessionHost['requiredLimits'];
  onAdapterLimits: Roam3dSessionHost['onAdapterLimits'];
  allowCpuFallback: Roam3dSessionHost['allowCpuFallback'];
  verifyMaxSteps: Roam3dSessionHost['verifyMaxSteps'];
}> = {}) {
  const devices: FakeDevice[] = [];
  const renderers: FakeRenderer[] = [];
  const providers: FakeProvider[] = [];
  const errors: string[] = [];
  const fallbackNotes: string[] = [];
  const verifyStatuses: Array<{ msg: string; tone: string }> = [];
  const uiStates: Roam3dUiState[] = [];
  const installedProviders: Roam3dProvider[] = [];
  let rafStarts = 0;
  let hideBannerCalls = 0;
  let resetCompleteCalls = 0;
  let seed = 1;
  let pace = 30;
  let adapterRequests = 0;
  let deviceRequests = 0;
  const requestArgs: unknown[][] = [];
  let banner: { reason: string; allowRetry: boolean } | null = null;

  const gpu: GPU = {
    getPreferredCanvasFormat: () => 'bgra8unorm',
    requestAdapter: async () => {
      adapterRequests++;
      if (overrides.requestAdapter) return await overrides.requestAdapter();
      return {
        requestDevice: async (...args: unknown[]) => {
          deviceRequests++;
          requestArgs.push(args);
          const id = devices.length + 1;
          const dev = overrides.requestDevice ? await overrides.requestDevice(id) : new FakeDevice(id);
          devices.push(dev);
          return dev as unknown as GPUDevice;
        },
      } as unknown as GPUAdapter;
    },
  } as unknown as GPU;

  const host: Roam3dSessionHost = {
    useDemo: false,
    initialPlaying: overrides.initialPlaying ?? true,
    maxDeviceRecoveries: overrides.maxDeviceRecoveries,
    getGpu: () => gpu,
    getCanvasContext: () => ({ configure() {}, unconfigure() {} } as unknown as GPUCanvasContext),
    getSeed: () => seed,
    getPace: () => pace,
    createProvider: (backend, onSourceChange) => {
      const p = new FakeProvider(backend === 'gpu' ? 'gpu' : 'cpu-worker', providers.length + 1);
      p.onSourceChange = onSourceChange;
      overrides.onCreateProvider?.(backend, p);
      providers.push(p);
      return p;
    },
    createDemoProvider: () => {
      const p = new FakeProvider('demo', providers.length + 1);
      providers.push(p);
      return p;
    },
    createRenderer: (dev, _ctx, _fmt, src) => {
      const r = new FakeRenderer(dev as unknown as FakeDevice, src);
      overrides.onCreateRenderer?.(dev as unknown as FakeDevice, r);
      renderers.push(r);
      return r;
    },
    isGpuDigestProvider: (p): p is GpuDigestProvider => p !== null && p.kind === 'gpu',
    runCpuDigest: overrides.runCpuDigest ?? (async () => 'abcd'),
    requiredLimits: overrides.requiredLimits,
    onAdapterLimits: overrides.onAdapterLimits,
    allowCpuFallback: overrides.allowCpuFallback,
    verifyMaxSteps: overrides.verifyMaxSteps,
    onDimsChange: () => {},
    onSourceRebound: () => {},
    onProviderInstalled: (p) => { installedProviders.push(p); },
    onWorldResetStart: () => {},
    onWorldResetComplete: () => { resetCompleteCalls++; },
    onPlayingChanged: () => {},
    onUiState: (s) => uiStates.push(s),
    syncCanvasSize: () => {},
    ensureRafStarted: () => { rafStarts++; },
    showCapabilityBanner: (reason, allowRetry) => { banner = { reason, allowRetry }; },
    hideCapabilityBanner: () => { hideBannerCalls++; banner = null; },
    showError: (msg) => { if (msg) errors.push(msg); },
    showFallbackNote: (msg) => { if (msg) fallbackNotes.push(msg); },
    setVerifyStatus: (msg, tone = '') => { verifyStatuses.push({ msg, tone }); },
  };

  const session = new Roam3dSession(host);
  return {
    session,
    devices,
    renderers,
    providers,
    installedProviders,
    errors,
    fallbackNotes,
    verifyStatuses,
    uiStates,
    get rafStarts() { return rafStarts; },
    get hideBannerCalls() { return hideBannerCalls; },
    get resetCompleteCalls() { return resetCompleteCalls; },
    get adapterRequests() { return adapterRequests; },
    get deviceRequests() { return deviceRequests; },
    requestArgs,
    get banner() { return banner; },
    setSeed(s: number) { seed = s; },
    setPace(p: number) { pace = p; },
  };
}

async function flushMicrotasks(): Promise<void> {
  await new Promise((r) => setTimeout(r, 0));
}

describe('Roam3dSession lifecycle & single-flight coordination', () => {
  it('makes WebGPU retry single-flight while requestAdapter/requestDevice are pending and tears down old devices on re-boot', async () => {
    const adapterGate = deferred<GPUAdapter | null>();
    const deviceGate = deferred<FakeDevice>();
    let firstAdapterAttempt = true;

    const h = makeHarness({
      requestAdapter: () => {
        if (firstAdapterAttempt) {
          firstAdapterAttempt = false;
          return adapterGate.promise;
        }
        return Promise.resolve({
          requestDevice: () => deviceGate.promise as unknown as Promise<GPUDevice>,
        } as unknown as GPUAdapter);
      },
    });

    // Trigger two rapid clicks on Retry WebGPU while requestAdapter is still pending.
    const boot1 = h.session.boot('gpu', { resetRecoveries: true });
    expect(h.session.isBooting).toBe(true);
    expect(h.uiStates[h.uiStates.length - 1]!.booting).toBe(true);

    const boot2 = h.session.boot('gpu', { resetRecoveries: true });
    expect(await boot2).toBe(false);
    expect(h.adapterRequests).toBe(1);

    // Resolve boot1 cleanly.
    const dev1 = new FakeDevice(1);
    h.devices.push(dev1);
    adapterGate.resolve({
      requestDevice: async () => dev1 as unknown as GPUDevice,
    } as unknown as GPUAdapter);
    expect(await boot1).toBe(true);
    expect(h.session.isBooting).toBe(false);
    expect(h.renderers).toHaveLength(1);
    expect(h.providers).toHaveLength(1);
    expect(h.rafStarts).toBe(1);

    // A later retry boot must destroy dev1, renderer1, and provider1 before installing dev2.
    const dev2 = new FakeDevice(2);
    h.devices.push(dev2);
    const boot3 = h.session.boot('gpu', { resetRecoveries: true });
    await flushMicrotasks();
    expect(dev1.destroyed).toBe(true);
    expect(h.renderers[0]!.destroyed).toBe(true);
    expect(h.providers[0]!.destroyed).toBe(true);
    expect(dev1.listeners.get('uncapturederror')?.size ?? 0).toBe(0);

    deviceGate.resolve(dev2);
    expect(await boot3).toBe(true);
    expect(h.renderers.filter((r) => !r.destroyed)).toHaveLength(1);
    expect(h.providers.filter((p) => !p.destroyed)).toHaveLength(1);
    expect(h.session.activeRenderer).toBe(h.renderers[1]);
    expect(h.renderers[1]!.device).toBe(dev2);
    expect(h.session.activeDevice).toBe(dev2);
  });

  it('destroys a newly resolved device if the session is destroyed while requestDevice is in flight', async () => {
    const devGate = deferred<FakeDevice>();
    const h = makeHarness({
      requestDevice: () => devGate.promise,
    });

    const bootP = h.session.boot('gpu');
    await flushMicrotasks();
    h.session.destroy();

    const lateDev = new FakeDevice(99);
    devGate.resolve(lateDev);
    expect(await bootP).toBe(false);
    expect(lateDev.destroyed).toBe(true);
    expect(h.renderers).toHaveLength(0);
    expect(h.providers).toHaveLength(0);
  });

  it('serializes rapid Start again, seed changes, and simulation switches with one live provider and one renderer', async () => {
    const startGate = deferred<void>();
    let firstStart = true;

    const h = makeHarness({
      onCreateProvider: (_backend, p) => {
        if (firstStart) {
          firstStart = false;
          p.startDeferred = startGate;
        }
      },
    });

    const bootP = h.session.boot('gpu');
    await flushMicrotasks();
    startGate.resolve();
    expect(await bootP).toBe(true);

    // Pause start() on the next call so rapid clicks/switches overlap in the same tick.
    const p1 = h.providers[0]!;
    const restartGate = deferred<void>();
    p1.startDeferred = restartGate;

    const r1 = h.session.restart();
    h.setSeed(42);
    const r2 = h.session.restart();
    const r3 = h.session.restart();
    // Rapid simulation switches: cpu -> gpu -> cpu while restart is active.
    const s1 = h.session.switchBackend('cpu');
    const s2 = h.session.switchBackend('gpu');
    const s3 = h.session.switchBackend('cpu');

    // Only r1 has started; switches have NOT interleaved!
    expect(h.providers).toHaveLength(1);

    // Release r1 -> queued restart runs once with seed 42, then coalesced switch runs once to 'cpu'.
    p1.startDeferred = null;
    restartGate.resolve();
    await Promise.all([r1, r2, r3, s1, s2, s3]);

    expect(p1.startCalls).toContain(42);
    expect(h.session.activeProvider?.kind).toBe('cpu-worker');
    expect(h.providers.filter((p) => !p.destroyed)).toHaveLength(1);
    expect(h.renderers.filter((r) => !r.destroyed)).toHaveLength(1);
    expect(h.devices.filter((d) => !d.destroyed)).toHaveLength(1);
    expect(h.errors).toEqual([]);
  });

  it('pauses both session and provider on provider runtime error so page and provider never disagree', async () => {
    const h = makeHarness({ initialPlaying: true });
    expect(await h.session.boot('gpu')).toBe(true);

    const p = h.providers[0]!;
    expect(h.session.isPlaying).toBe(true);
    expect(p.playing).toBe(true);

    p.emitError('readback failed');
    expect(h.session.isPlaying).toBe(false);
    expect(p.playing).toBe(false);
    expect(h.errors).toContain('Simulation error: readback failed');
  });

  it('surfaces renderer validation errors after a failed Roam3dGpu.create CPU fallback and keeps error scopes balanced', async () => {
    let gpuFailedOnce = false;
    const h = makeHarness({
      onCreateProvider: (backend, p) => {
        if (backend === 'gpu' && !gpuFailedOnce) {
          gpuFailedOnce = true;
          p.attachError = new Error('compute limit exceeded');
        }
      },
      onCreateRenderer: (dev) => {
        // Simulate a WebGPU validation error raised during renderer creation after CPU fallback.
        dev.nextPopError = { message: 'invalid bind group layout after fallback' } as GPUError;
      },
    });

    const ok = await h.session.boot('gpu');
    expect(ok).toBe(false);
    expect(h.fallbackNotes.some((n) => n.includes('compute limit exceeded'))).toBe(true);
    expect(h.errors.some((e) => e.includes('invalid bind group layout after fallback'))).toBe(true);
    expect(h.devices[0]!.errorScopeDepth).toBe(0);
    // Broken renderer and fallback provider were destroyed, not left half-installed.
    expect(h.renderers[0]!.destroyed).toBe(true);
    expect(h.providers.every((p) => p.destroyed)).toBe(true);
    expect(h.session.isReady).toBe(false);
  });

  it('replays on the CPU the steer setting the GPU world reported with its digest (review 2026-11-29)', async () => {
    const asked: Array<boolean | undefined> = [];
    const h = makeHarness({ runCpuDigest: async (_seed, _steps, _runId, _signal, steer) => { asked.push(steer); return 'abcd'; } });
    expect(await h.session.boot('gpu')).toBe(true);
    h.providers[0]!.digestSteer = true;
    await h.session.checkAgainstCpu();
    h.providers[0]!.digestSteer = undefined;
    await h.session.checkAgainstCpu();
    expect(asked).toEqual([true, false]);
  });

  it('aborts Check against CPU promptly on device lost and recovers serially onto CPU worker without interleaving', async () => {
    let cpuVerifyAborted = false;
    const h = makeHarness({
      runCpuDigest: (_seed, _steps, _runId, signal) =>
        new Promise<string>((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            cpuVerifyAborted = true;
            reject(new VerifyCancelledError());
          });
        }),
    });

    expect(await h.session.boot('gpu')).toBe(true);
    const dev1 = h.devices[0]!;

    // Start Check against CPU; second click while active is ignored (single-flight).
    const v1 = h.session.checkAgainstCpu();
    const v2 = h.session.checkAgainstCpu();
    await flushMicrotasks();
    expect(h.session.isVerifyActive).toBe(true);
    expect(h.session.isPlaying).toBe(false);
    expect(h.providers[0]!.playing).toBe(false);

    // Lose device 1 mid-verify -> must abort CPU verify, tear down device 1, and recover on device 2 (CPU worker).
    dev1.lostDeferred.resolve({ reason: 'unknown', message: 'GPU reset' });
    await Promise.all([v1, v2]);
    await h.session.whenIdle();

    expect(cpuVerifyAborted).toBe(true);
    expect(dev1.destroyed).toBe(true);
    expect(h.devices).toHaveLength(2);
    expect(h.session.activeDevice).toBe(h.devices[1]);
    expect(h.session.activeProvider?.kind).toBe('cpu-worker');
    expect(h.providers.filter((p) => !p.destroyed)).toHaveLength(1);
    expect(h.renderers.filter((r) => !r.destroyed)).toHaveLength(1);
    expect(h.fallbackNotes.some((n) => n.includes('GPU reset'))).toBe(true);
  });

  it('rolls back renderer source on validation error during simulation switch so renderer never draws destroyed buffers', async () => {
    const h = makeHarness({ initialPlaying: true });
    expect(await h.session.boot('gpu')).toBe(true);

    const dev = h.devices[0]!;
    const gpuProvider = h.providers[0]!;
    const renderer = h.renderers[0]!;
    const gpuSource = renderer.currentSource;

    // Trigger a WebGPU validation error while switching from GPU -> CPU.
    dev.nextPopError = { message: 'invalid storage buffer binding on cpu switch' } as GPUError;
    const switchedToCpu = await h.session.switchBackend('cpu');
    expect(switchedToCpu).toBe(false);
    expect(dev.errorScopeDepth).toBe(0);

    // Old GPU provider stays active and playing, rejected CPU provider is destroyed, and renderer keeps the live GPU source.
    expect(h.session.isReady).toBe(true);
    expect(h.session.isPlaying).toBe(true);
    expect(h.session.activeProvider).toBe(gpuProvider);
    expect(gpuProvider.destroyed).toBe(false);
    expect(h.providers[1]!.destroyed).toBe(true);
    expect(renderer.currentSource).toBe(gpuSource);
    const activeOwnerAfterGpuFail = (renderer.currentSource.cells as unknown as { ownerProvider?: FakeProvider }).ownerProvider;
    expect(activeOwnerAfterGpuFail).toBe(gpuProvider);
    expect(activeOwnerAfterGpuFail?.destroyed).toBe(false);
    expect(h.errors.some((e) => e.includes('invalid storage buffer binding on cpu switch'))).toBe(true);
    const lastUiAfterGpuFail = h.uiStates[h.uiStates.length - 1]!;
    expect(lastUiAfterGpuFail).toMatchObject({ ready: true, busy: false, playing: true, providerKind: 'gpu' });

    // Now switch cleanly to CPU, then fail switching back CPU -> GPU.
    expect(await h.session.switchBackend('cpu')).toBe(true);
    const cpuProvider = h.session.activeProvider as FakeProvider;
    expect(cpuProvider.kind).toBe('cpu-worker');
    const cpuSource = renderer.currentSource;

    dev.nextPopError = { message: 'invalid storage buffer binding on gpu switch' } as GPUError;
    const switchedToGpu = await h.session.switchBackend('gpu');
    expect(switchedToGpu).toBe(false);
    expect(dev.errorScopeDepth).toBe(0);
    expect(h.session.isReady).toBe(true);
    expect(h.session.isPlaying).toBe(true);
    expect(h.session.activeProvider).toBe(cpuProvider);
    expect(cpuProvider.destroyed).toBe(false);
    expect(renderer.currentSource).toBe(cpuSource);
    expect(h.errors.some((e) => e.includes('invalid storage buffer binding on gpu switch'))).toBe(true);
    const lastUiAfterCpuFail = h.uiStates[h.uiStates.length - 1]!;
    expect(lastUiAfterCpuFail).toMatchObject({ ready: true, busy: false, playing: true, providerKind: 'cpu-worker' });
  });

  it('uses renderer.stageSource() inside the error scope and commits only when validation succeeds', async () => {
    let stagedCount = 0;
    let committedCount = 0;
    let discardedCount = 0;
    let stageScopeDepth = -1;
    const h = makeHarness({
      initialPlaying: true,
      onCreateRenderer: (dev, r) => {
        r.stageSource = (src: Roam3dRenderSource) => {
          stagedCount++;
          stageScopeDepth = dev.errorScopeDepth;
          dev.raise();
          return () => {
            committedCount++;
            r.setSource(src);
          };
        };
        r.discardStagedSource = () => {
          discardedCount++;
        };
      },
    });

    expect(await h.session.boot('gpu')).toBe(true);
    const dev = h.devices[0]!;
    const renderer = h.renderers[0]!;
    const initialSourcesLen = renderer.sources.length;
    const gpuSource = renderer.currentSource;

    // Failed validation: stageSource ran inside the error scope, commit was NOT called, staged set was discarded, sources untouched.
    dev.nextPopError = { message: 'staged bind group invalid' } as GPUError;
    expect(await h.session.switchBackend('cpu')).toBe(false);
    expect(stagedCount).toBe(1);
    // Inside both scopes: out-of-memory, then validation.
    expect(stageScopeDepth).toBe(2);
    expect(committedCount).toBe(0);
    expect(discardedCount).toBe(1);
    expect(renderer.sources).toHaveLength(initialSourcesLen);
    expect(renderer.currentSource).toBe(gpuSource);

    // Succeeding validation: stageSource ran inside the error scope and commit swapped in the new source without discarding.
    expect(await h.session.switchBackend('cpu')).toBe(true);
    expect(stagedCount).toBe(2);
    expect(committedCount).toBe(1);
    expect(discardedCount).toBe(1);
    expect(renderer.sources).toHaveLength(initialSourcesLen + 1);
    expect(renderer.currentSource).not.toBe(gpuSource);
  });

  it('stages source rebinds during seed-change restart inside OOM/validation scopes, keeps pending source on retry, and falls back on eligible worlds', async () => {
    let stagedCount = 0;
    let committedCount = 0;
    let discardedCount = 0;
    let stageScopeDepth = -1;
    let rebindOnStart = false;
    let rebindOnceSource: Roam3dRenderSource | null = null;
    const h = makeHarness({
      initialPlaying: true,
      allowCpuFallback: () => false,
      onCreateProvider: (_backend, p) => {
        const origStart = p.start.bind(p);
        p.start = async (seed: number) => {
          await origStart(seed);
          if (rebindOnStart) {
            rebindOnStart = false;
            rebindOnceSource = {
              dims: TEST_DIMS,
              cells: { ownerDevice: h.devices[0] } as unknown as GPUBuffer,
              waterFood: {} as GPUBuffer,
              floorFood: {} as GPUBuffer,
            };
            p.onSourceChange?.(rebindOnceSource);
          }
        };
      },
      onCreateRenderer: (dev, r) => {
        r.stageSource = (src: Roam3dRenderSource) => {
          stagedCount++;
          stageScopeDepth = dev.errorScopeDepth;
          dev.raise();
          return () => {
            committedCount++;
            r.setSource(src);
          };
        };
        r.discardStagedSource = () => {
          discardedCount++;
        };
      },
    });

    expect(await h.session.boot('gpu')).toBe(true);
    const dev = h.devices[0]!;
    const renderer = h.renderers[0]!;
    const beforeSource = renderer.currentSource;

    // Seed-change restart hits OOM while binding the renderer on a GPU-only world: stage is discarded, old source stays, restart returns false.
    rebindOnStart = true;
    dev.nextOomError = { message: 'restart volume OOM' } as GPUError;
    expect(await h.session.restart()).toBe(false);
    expect(stagedCount).toBe(1);
    expect(stageScopeDepth).toBe(2);
    expect(committedCount).toBe(0);
    expect(discardedCount).toBe(1);
    expect(renderer.currentSource).toBe(beforeSource);
    expect(dev.errorScopeDepth).toBe(0);
    expect(h.errors.some((e) => e.includes('ran out of memory binding the renderer: restart volume OOM'))).toBe(true);

    // Next restart with the same seed does NOT fire onSourceChange again, yet still binds the pending source before succeeding!
    expect(await h.session.restart()).toBe(true);
    expect(stagedCount).toBe(2);
    expect(committedCount).toBe(1);
    expect(discardedCount).toBe(1);
    expect(renderer.currentSource).toBe(rebindOnceSource);
    expect(dev.errorScopeDepth).toBe(0);

    // On an eligible world (allowCpuFallback: true), a bind failure during GPU restart routes through CPU fallback.
    let rebindEligible = false;
    const hFallback = makeHarness({
      initialPlaying: true,
      allowCpuFallback: () => true,
      onCreateProvider: (backend, p) => {
        if (backend !== 'gpu') return;
        const origStart = p.start.bind(p);
        p.start = async (seed: number) => {
          await origStart(seed);
          if (rebindEligible) {
            p.onSourceChange?.({
              dims: TEST_DIMS,
              cells: { ownerDevice: hFallback.devices[0] } as unknown as GPUBuffer,
              waterFood: {} as GPUBuffer,
              floorFood: {} as GPUBuffer,
            });
          }
        };
      },
      onCreateRenderer: (dev2, r2) => {
        r2.stageSource = (src: Roam3dRenderSource) => {
          dev2.raise();
          return () => r2.setSource(src);
        };
        r2.discardStagedSource = () => {};
      },
    });
    expect(await hFallback.session.boot('gpu')).toBe(true);
    rebindEligible = true;
    hFallback.devices[0]!.nextOomError = { message: 'tank bind OOM' } as GPUError;
    expect(await hFallback.session.restart()).toBe(true);
    expect(hFallback.session.activeProvider?.kind).toBe('cpu-worker');
    expect(hFallback.fallbackNotes.some((n) => n.includes('tank bind OOM'))).toBe(true);
  });

  it('shows the capability banner with error text and Retry and tears down the failed device on initial shader or validation failure', async () => {
    let failFirstShader = true;
    const h = makeHarness({
      onCreateRenderer: (_dev, r) => {
        if (failFirstShader) {
          failFirstShader = false;
          r.shaderErrors = ['sphere:12:3: invalid wgsl'];
        }
      },
    });

    // Initial boot fails shader validation -> banner must be visible with Retry enabled and device destroyed.
    expect(await h.session.boot('gpu')).toBe(false);
    expect(h.session.isReady).toBe(false);
    expect(h.session.activeDevice).toBeNull();
    expect(h.session.activeRenderer).toBeNull();
    expect(h.session.activeProvider).toBeNull();
    expect(h.devices[0]!.destroyed).toBe(true);
    expect(h.devices[0]!.listeners.get('uncapturederror')?.size ?? 0).toBe(0);
    expect(h.renderers[0]!.destroyed).toBe(true);
    expect(h.providers[0]!.destroyed).toBe(true);
    expect(h.banner).not.toBeNull();
    expect(h.banner!.allowRetry).toBe(true);
    expect(h.banner!.reason).toContain('sphere:12:3: invalid wgsl');
    expect(h.uiStates[h.uiStates.length - 1]).toMatchObject({ ready: false, busy: false, booting: false });

    // Retry creates a fresh device, hides the banner, and reaches ready = true.
    expect(await h.session.boot('gpu', { resetRecoveries: true })).toBe(true);
    expect(h.banner).toBeNull();
    expect(h.devices).toHaveLength(2);
    expect(h.session.activeDevice).toBe(h.devices[1]);
    expect(h.devices[1]!.destroyed).toBe(false);
    expect(h.session.isReady).toBe(true);

    // Also verify bind-group validation failure on initial boot('cpu') shows banner with Retry and releases device.
    let failFirstValidation = true;
    const h2 = makeHarness({
      onCreateRenderer: (dev) => {
        if (failFirstValidation) {
          failFirstValidation = false;
          dev.nextPopError = { message: 'initial bind group invalid' } as GPUError;
        }
      },
    });

    expect(await h2.session.boot('cpu')).toBe(false);
    expect(h2.session.isReady).toBe(false);
    expect(h2.devices[0]!.destroyed).toBe(true);
    expect(h2.session.activeDevice).toBeNull();
    expect(h2.banner).not.toBeNull();
    expect(h2.banner!.allowRetry).toBe(true);
    expect(h2.banner!.reason).toContain('initial bind group invalid');

    expect(await h2.session.boot('cpu', { resetRecoveries: true })).toBe(true);
    expect(h2.banner).toBeNull();
    expect(h2.devices).toHaveLength(2);
    expect(h2.session.isReady).toBe(true);
  });

  it('lets the user cancel an active CPU check outside the exclusive queue and releases controls once settled', async () => {
    let cpuVerifyAborted = false;
    const h = makeHarness({
      runCpuDigest: (_seed, _steps, _runId, signal) =>
        new Promise<string>((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            cpuVerifyAborted = true;
            reject(new VerifyCancelledError());
          });
        }),
    });

    expect(await h.session.boot('gpu')).toBe(true);

    const checkP = h.session.checkAgainstCpu();
    await flushMicrotasks();
    expect(h.session.isVerifyActive).toBe(true);
    expect(h.session.isBusy).toBe(true);
    expect(h.uiStates[h.uiStates.length - 1]).toMatchObject({ ready: true, busy: true, verifyActive: true });

    // Cancel outside the exclusive queue while verification holds the queue.
    h.session.cancelVerify(false, 'Check cancelled.');
    expect(cpuVerifyAborted).toBe(true);
    expect(h.session.isVerifyActive).toBe(false);

    await checkP;
    expect(h.session.isBusy).toBe(false);
    expect(h.uiStates[h.uiStates.length - 1]).toMatchObject({ ready: true, busy: false, verifyActive: false });
    expect(h.verifyStatuses[h.verifyStatuses.length - 1]).toEqual({ msg: 'Check cancelled.', tone: 'warn' });
  });

  it('keeps Play and One step unavailable after a terminal worker error until Start again succeeds', async () => {
    const h = makeHarness({
      initialPlaying: true,
      onCreateProvider: (backend, p) => {
        if (backend === 'cpu') {
          let failed = false;
          Object.defineProperty(p, 'needsRestart', { get: () => failed });
          const origEmit = p.emitError.bind(p);
          p.emitError = (msg: string) => {
            failed = true;
            p.playing = false;
            origEmit(msg);
          };
          const origStart = p.start.bind(p);
          p.start = async (s: number) => {
            failed = false;
            await origStart(s);
          };
        }
      },
    });

    expect(await h.session.boot('cpu')).toBe(true);
    const p = h.providers[0]!;

    // Normal pause on a healthy worker still allows Play and One step.
    h.session.togglePlaying();
    expect(h.session.isPlaying).toBe(false);
    const stepBefore = p.currentStep;
    h.session.stepOnce();
    expect(p.currentStep).toBe(stepBefore + 1);
    h.session.togglePlaying();
    expect(h.session.isPlaying).toBe(true);

    // Terminal worker error pauses playback, marks needsRestart, directs user to Start again,
    // and ignores Play / One step until restart succeeds.
    p.emitError('Simulation worker sent an unreadable message');
    expect(h.session.isPlaying).toBe(false);
    expect(p.playing).toBe(false);
    expect(h.errors[h.errors.length - 1]).toMatch(/Start again/i);
    expect(h.uiStates[h.uiStates.length - 1]).toMatchObject({ ready: true, busy: false, playing: false, needsRestart: true });

    const stepAfterError = p.currentStep;
    h.session.togglePlaying();
    expect(h.session.isPlaying).toBe(false);
    expect(p.playing).toBe(false);
    h.session.stepOnce();
    expect(p.currentStep).toBe(stepAfterError);

    // Start again creates a fresh worker and re-enables Play and One step.
    await h.session.restart();
    expect(h.uiStates[h.uiStates.length - 1]).toMatchObject({ ready: true, busy: false, playing: false, needsRestart: false });
    h.session.stepOnce();
    expect(p.currentStep).toBe(stepAfterError + 1);
    h.session.togglePlaying();
    expect(h.session.isPlaying).toBe(true);
    expect(p.playing).toBe(true);
  });

  it('does not complete world reset until provider.start() resolves with the new generation', async () => {
    let resetCompleteCalls = 0;
    const startGate = deferred<void>();
    const p = new FakeProvider('cpu-worker', 1);
    const dev = new FakeDevice(1);
    const gpu: GPU = {
      getPreferredCanvasFormat: () => 'bgra8unorm',
      requestAdapter: async () => ({ requestDevice: async () => dev as unknown as GPUDevice } as unknown as GPUAdapter),
    } as unknown as GPU;
    const session = new Roam3dSession({
      useDemo: false,
      initialPlaying: false,
      getGpu: () => gpu,
      getCanvasContext: () => ({ configure() {}, unconfigure() {} } as unknown as GPUCanvasContext),
      getSeed: () => 1,
      getPace: () => 30,
      createProvider: () => p,
      createDemoProvider: () => p,
      createRenderer: (d, _c, _f, s) => new FakeRenderer(d as unknown as FakeDevice, s),
      isGpuDigestProvider: (x): x is GpuDigestProvider => x !== null && x.kind === 'gpu',
      runCpuDigest: async () => 'abcd',
      onDimsChange: () => {},
      onSourceRebound: () => {},
      onProviderInstalled: () => {},
      onWorldResetStart: () => {},
      onWorldResetComplete: () => { resetCompleteCalls++; },
      onPlayingChanged: () => {},
      onUiState: () => {},
      syncCanvasSize: () => {},
      ensureRafStarted: () => {},
      showCapabilityBanner: () => {},
      hideCapabilityBanner: () => {},
      showError: () => {},
      showFallbackNote: () => {},
      setVerifyStatus: () => {},
    });

    expect(await session.boot('cpu')).toBe(true);
    expect(resetCompleteCalls).toBe(1);

    p.startDeferred = startGate;
    const restartP = session.restart();
    await flushMicrotasks();
    expect(resetCompleteCalls).toBe(1);

    p.startDeferred = null;
    startGate.resolve();
    await restartP;
    expect(resetCompleteCalls).toBe(2);
  });

  it('keeps the previous provider active, running, and bound if start() rejects during a GPU-to-CPU switch', async () => {
    let failFirstCpuStart = true;
    const h = makeHarness({
      initialPlaying: true,
      onCreateProvider: (backend, p) => {
        if (backend === 'cpu' && failFirstCpuStart) {
          failFirstCpuStart = false;
          p.startError = new Error('worker failed to start');
        }
      },
    });

    expect(await h.session.boot('gpu')).toBe(true);
    const gpuProvider = h.providers[0]!;
    const renderer = h.renderers[0]!;
    const gpuSource = renderer.currentSource;
    const sourcesBeforeSwitch = renderer.sources.length;
    const installsBeforeSwitch = h.installedProviders.length;

    const switched = await h.session.switchBackend('cpu');
    expect(switched).toBe(false);

    // Old GPU provider stayed installed, running, and bound to the renderer.
    expect(h.session.isReady).toBe(true);
    expect(h.session.isPlaying).toBe(true);
    expect(h.session.needsRestart).toBe(false);
    expect(h.session.activeProvider).toBe(gpuProvider);
    expect(gpuProvider.destroyed).toBe(false);
    expect(gpuProvider.destroyCount).toBe(0);
    expect(gpuProvider.playing).toBe(true);
    expect(renderer.currentSource).toBe(gpuSource);
    expect(renderer.sources).toHaveLength(sourcesBeforeSwitch);
    expect(h.installedProviders).toHaveLength(installsBeforeSwitch);

    // Rejected CPU provider was destroyed exactly once, error is shown, and selector state stays on GPU.
    const failedCpu = h.providers[1]!;
    expect(failedCpu.kind).toBe('cpu-worker');
    expect(failedCpu.destroyed).toBe(true);
    expect(failedCpu.destroyCount).toBe(1);
    expect(h.errors.some((e) => e.includes('worker failed to start'))).toBe(true);
    expect(h.uiStates[h.uiStates.length - 1]).toMatchObject({
      ready: true,
      busy: false,
      playing: true,
      needsRestart: false,
      providerKind: 'gpu',
    });

    // A later switch succeeds cleanly and retires the old GPU provider.
    expect(await h.session.switchBackend('cpu')).toBe(true);
    expect(h.session.activeProvider?.kind).toBe('cpu-worker');
    expect(gpuProvider.destroyed).toBe(true);
    expect(gpuProvider.destroyCount).toBe(1);
  });

  it('shows the capability banner with Retry and releases the device when start() rejects on initial CPU boot', async () => {
    let failFirstCpuStart = true;
    const h = makeHarness({
      initialPlaying: true,
      onCreateProvider: (backend, p) => {
        if (backend === 'cpu' && failFirstCpuStart) {
          failFirstCpuStart = false;
          p.startError = new Error('initial worker boot failed');
        }
      },
    });

    const ok = await h.session.boot('cpu');
    expect(ok).toBe(false);
    expect(h.hideBannerCalls).toBe(0);
    expect(h.session.isReady).toBe(false);
    expect(h.session.activeDevice).toBeNull();
    expect(h.session.activeRenderer).toBeNull();
    expect(h.session.activeProvider).toBeNull();
    expect(h.devices[0]!.destroyed).toBe(true);
    expect(h.providers[0]!.destroyed).toBe(true);
    expect(h.providers[0]!.destroyCount).toBe(1);
    expect(h.banner).not.toBeNull();
    expect(h.banner!.allowRetry).toBe(true);
    expect(h.banner!.reason).toContain('initial worker boot failed');
    expect(h.uiStates[h.uiStates.length - 1]).toMatchObject({
      ready: false,
      busy: false,
      booting: false,
      providerKind: null,
    });

    // Retry acquires a fresh device, starts the CPU provider, hides the banner, and reaches ready = true.
    expect(await h.session.boot('cpu', { resetRecoveries: true })).toBe(true);
    expect(h.banner).toBeNull();
    expect(h.devices).toHaveLength(2);
    expect(h.session.activeDevice).toBe(h.devices[1]);
    expect(h.devices[1]!.destroyed).toBe(false);
    expect(h.session.isReady).toBe(true);
    expect(h.session.activeProvider?.kind).toBe('cpu-worker');
  });

  it('leaves Play and One step unavailable with a visible reason when start() rejects on Start again until a later Start again succeeds', async () => {
    const h = makeHarness({ initialPlaying: true });
    expect(await h.session.boot('cpu')).toBe(true);
    const p = h.providers[0]!;
    const resetsBeforeFail = h.resetCompleteCalls;

    p.startError = new Error('worker failed to respawn');
    const restarted = await h.session.restart();
    expect(restarted).toBe(false);
    expect(h.resetCompleteCalls).toBe(resetsBeforeFail);
    expect(h.session.activeProvider).toBe(p);
    expect(p.destroyed).toBe(false);
    expect(h.session.isReady).toBe(true);
    expect(h.session.isPlaying).toBe(false);
    expect(p.playing).toBe(false);
    expect(h.session.needsRestart).toBe(true);
    expect(h.errors[h.errors.length - 1]).toContain('worker failed to respawn');
    expect(h.errors[h.errors.length - 1]).toMatch(/Start again/i);
    expect(h.uiStates[h.uiStates.length - 1]).toMatchObject({
      ready: true,
      busy: false,
      playing: false,
      needsRestart: true,
      providerKind: 'cpu-worker',
    });

    // Play and One step must stay unavailable until a later Start again succeeds.
    const stepAtFailure = p.currentStep;
    h.session.togglePlaying();
    expect(h.session.isPlaying).toBe(false);
    expect(p.playing).toBe(false);
    h.session.stepOnce();
    expect(p.currentStep).toBe(stepAtFailure);

    // Later Start again succeeds and re-enables Play and One step.
    p.startError = null;
    expect(await h.session.restart()).toBe(true);
    expect(h.resetCompleteCalls).toBe(resetsBeforeFail + 1);
    expect(h.session.needsRestart).toBe(false);
    expect(h.uiStates[h.uiStates.length - 1]).toMatchObject({
      ready: true,
      busy: false,
      playing: false,
      needsRestart: false,
      providerKind: 'cpu-worker',
    });
    h.session.stepOnce();
    expect(p.currentStep).toBe(stepAtFailure + 1);
    h.session.togglePlaying();
    expect(h.session.isPlaying).toBe(true);
    expect(p.playing).toBe(true);
  });

  it('propagates failure when both GPU start() and CPU fallback start() reject on initial boot and on GPU restart', async () => {
    // 1) Initial GPU boot: both GPU start() and CPU fallback start() reject -> Retry banner, device released.
    const hBoot = makeHarness({
      initialPlaying: true,
      onCreateProvider: (backend, p) => {
        p.startError = new Error(backend === 'gpu' ? 'gpu start rejected' : 'cpu fallback start rejected');
      },
    });
    expect(await hBoot.session.boot('gpu')).toBe(false);
    expect(hBoot.session.isReady).toBe(false);
    expect(hBoot.session.activeDevice).toBeNull();
    expect(hBoot.devices[0]!.destroyed).toBe(true);
    expect(hBoot.providers).toHaveLength(2);
    expect(hBoot.providers[0]!.destroyCount).toBe(1);
    expect(hBoot.providers[1]!.destroyCount).toBe(1);
    expect(hBoot.banner).not.toBeNull();
    expect(hBoot.banner!.allowRetry).toBe(true);
    expect(hBoot.banner!.reason).toContain('cpu fallback start rejected');

    // 2) Same-provider GPU Start again: GPU start() rejects and CPU fallback start() also rejects -> needsRestart.
    let failNextCpuStart = false;
    const hRestart = makeHarness({
      initialPlaying: true,
      onCreateProvider: (backend, p) => {
        if (backend === 'cpu' && failNextCpuStart) {
          p.startError = new Error('fallback worker unavailable');
        }
      },
    });
    expect(await hRestart.session.boot('gpu')).toBe(true);
    const gpuProv = hRestart.providers[0]!;
    gpuProv.startError = new Error('gpu upload failed');
    failNextCpuStart = true;

    expect(await hRestart.session.restart()).toBe(false);
    expect(hRestart.session.needsRestart).toBe(true);
    expect(hRestart.session.isPlaying).toBe(false);
    expect(gpuProv.playing).toBe(false);
    expect(hRestart.providers[1]!.destroyCount).toBe(1);
    expect(hRestart.errors[hRestart.errors.length - 1]).toContain('gpu upload failed');
    hRestart.session.togglePlaying();
    expect(hRestart.session.isPlaying).toBe(false);

    // Later Start again succeeds once GPU start recovers.
    gpuProv.startError = null;
    expect(await hRestart.session.restart()).toBe(true);
    expect(hRestart.session.needsRestart).toBe(false);
  });
});

describe('Roam3dSession device limits, memory scopes and GPU-only worlds', () => {
  it('requests a device with no arguments when the world asks for no limits, and with requiredLimits when it does', async () => {
    const plain = makeHarness();
    expect(await plain.session.boot('gpu')).toBe(true);
    expect(plain.requestArgs).toEqual([[]]);

    const empty = makeHarness({ requiredLimits: () => ({ limits: {} }) });
    expect(await empty.session.boot('gpu')).toBe(true);
    expect(empty.requestArgs).toEqual([[]]);

    const seen: GPUAdapter[] = [];
    const big = makeHarness({
      onAdapterLimits: (a) => { seen.push(a); },
      requiredLimits: () => ({ limits: { maxStorageBufferBindingSize: 200_000_000, maxBufferSize: 200_000_000 } }),
    });
    expect(await big.session.boot('gpu')).toBe(true);
    expect(seen).toHaveLength(1);
    expect(big.requestArgs).toEqual([[{ requiredLimits: { maxStorageBufferBindingSize: 200_000_000, maxBufferSize: 200_000_000 } }]]);
  });

  it('shows a refusal on the banner without requesting a device', async () => {
    const h = makeHarness({ requiredLimits: () => ({ refuse: 'Cube 512 needs 300 MB storage buffers; this GPU allows 128 MB.' }) });
    expect(await h.session.boot('gpu')).toBe(false);
    expect(h.deviceRequests).toBe(0);
    expect(h.banner).toEqual({ reason: 'Cube 512 needs 300 MB storage buffers; this GPU allows 128 MB.', allowRetry: false });
    expect(h.session.isReady).toBe(false);
  });

  it('opens an out-of-memory scope around attach, start, renderer creation and staging, and reports memory failures', async () => {
    let oomOnce = true;
    const h = makeHarness({
      onCreateRenderer: (dev) => {
        if (oomOnce) dev.nextOomError = { message: 'volume texture too large' } as GPUError;
        oomOnce = false;
      },
    });
    expect(await h.session.boot('cpu')).toBe(false);
    const dev0 = h.devices[0]!;
    expect(dev0.errorScopeDepth).toBe(0);
    // attach: oom then validation; start: oom then validation; renderer: oom then validation.
    expect(dev0.pushedFilters).toEqual([
      'out-of-memory', 'validation',
      'out-of-memory', 'validation',
      'out-of-memory', 'validation',
    ]);
    expect(h.banner!.reason).toContain('ran out of memory creating the renderer: volume texture too large');

    // Out of memory while attaching the GPU twin fails that provider and falls back to the CPU worker.
    const g = makeHarness({
      onCreateProvider: (backend, p) => {
        if (backend === 'gpu') {
          const orig = p.attach.bind(p);
          p.attach = async (dev) => {
            (dev as unknown as FakeDevice).nextAttachOom = { message: 'scratch buffer' } as GPUError;
            return await orig(dev);
          };
        }
      },
    });
    expect(await g.session.boot('gpu')).toBe(true);
    expect(g.session.activeProvider?.kind).toBe('cpu-worker');
    expect(g.fallbackNotes.some((n) => n.includes('ran out of memory creating the simulation: scratch buffer'))).toBe(true);
    expect(g.providers[0]!.destroyed).toBe(true);
    expect(g.devices[0]!.errorScopeDepth).toBe(0);

    // A memory error while staging a new source keeps the old source and provider.
    expect(await h.session.boot('gpu', { resetRecoveries: true })).toBe(true);
    const dev = h.session.activeDevice as unknown as FakeDevice;
    const before = h.session.activeProvider;
    dev.nextOomError = { message: 'col sum' } as GPUError;
    expect(await h.session.switchBackend('cpu')).toBe(false);
    expect(h.session.activeProvider).toBe(before);
    expect(h.errors.some((e) => e.includes('ran out of memory binding the renderer: col sum'))).toBe(true);
    expect(dev.errorScopeDepth).toBe(0);
  });

  it('falls back to the CPU worker when the renderer runs out of memory during GPU boot, except on GPU-only worlds', async () => {
    const oomFirstRenderer = () => {
      let once = true;
      return (dev: FakeDevice) => {
        if (once) dev.nextOomError = { message: 'render targets' } as GPUError;
        once = false;
      };
    };
    const h = makeHarness({ onCreateRenderer: oomFirstRenderer() });
    expect(await h.session.boot('gpu')).toBe(true);
    expect(h.session.activeProvider?.kind).toBe('cpu-worker');
    expect(h.fallbackNotes.some((n) => n.includes('ran out of memory creating the renderer: render targets'))).toBe(true);
    expect(h.providers[0]!.destroyed).toBe(true);
    expect(h.devices[0]!.errorScopeDepth).toBe(0);

    const g = makeHarness({ onCreateRenderer: oomFirstRenderer(), allowCpuFallback: () => false });
    expect(await g.session.boot('gpu')).toBe(false);
    expect(g.providers.length).toBe(1);
    expect(g.providers[0]!.destroyed).toBe(true);
    expect(g.errors.some((e) => e.includes('ran out of memory creating the renderer: render targets'))).toBe(true);
  });

  it('never falls back to the CPU when the world forbids it: creation, restart and device loss all stop on the GPU', async () => {
    // Creation failure.
    const created: SimBackend[] = [];
    const h = makeHarness({
      allowCpuFallback: () => false,
      onCreateProvider: (backend, p) => {
        created.push(backend);
        if (backend === 'gpu') p.attachError = new Error('Roam3dGpu.create failed');
      },
    });
    expect(await h.session.boot('gpu')).toBe(false);
    expect(created).toEqual(['gpu']);
    expect(h.fallbackNotes).toHaveLength(0);
    expect(h.banner!.reason).toContain('Roam3dGpu.create failed');
    expect(h.banner!.reason).toContain('runs only on the GPU');
    expect(h.devices[0]!.destroyed).toBe(true);

    // Restart failure.
    const r = makeHarness({ allowCpuFallback: () => false });
    expect(await r.session.boot('gpu')).toBe(true);
    r.providers[0]!.startError = new Error('upload failed');
    expect(await r.session.restart()).toBe(false);
    expect(r.providers).toHaveLength(1);
    expect(r.session.needsRestart).toBe(true);
    expect(r.errors.some((e) => e.includes('upload failed') && e.includes('runs only on the GPU'))).toBe(true);

    // Device loss.
    const l = makeHarness({ allowCpuFallback: () => false });
    expect(await l.session.boot('gpu')).toBe(true);
    l.devices[0]!.lostDeferred.resolve({ reason: 'unknown', message: 'GPU reset' });
    await flushMicrotasks();
    await l.session.whenIdle();
    expect(l.devices).toHaveLength(1);
    expect(l.providers.filter((p) => p.kind === 'cpu-worker')).toHaveLength(0);
    expect(l.banner!.reason).toContain('GPU reset');
    expect(l.banner!.allowRetry).toBe(true);
    expect(l.session.isReady).toBe(false);
  });

  it('reads the verify step cap from the host at each check', async () => {
    let cap = 5;
    const h = makeHarness({ initialPlaying: false, verifyMaxSteps: () => cap });
    expect(await h.session.boot('gpu')).toBe(true);
    await h.session.checkAgainstCpu();
    expect(h.verifyStatuses[h.verifyStatuses.length - 1]!.msg).toContain('exceeds the 5-step browser check cap');
    cap = 50;
    await h.session.checkAgainstCpu();
    expect(h.verifyStatuses[h.verifyStatuses.length - 1]!.tone).toBe('ok');
  });
});
