import { describe, expect, it } from 'vitest';
import {
  CELL_FIELDS,
  defaultRoam3dConfig,
  foundRoam3d,
  foundRoam3dWorld,
  roam3dConfigForWorld,
  makeCells,
  makeFields,
  roam3dDims,
  roam3dParams,
  roam3dParamsKey,
  type Roam3dConfig,
  type Roam3dDims,
  type Roam3dRenderSource,
  type Roam3dWorld,
} from '@bl/softroam3d-ref';
import { roam3dGpuNeeds } from '@bl/softroam3d-gpu';
import type { Roam3dGpuCensus, Roam3dGpuState } from '@bl/softroam3d-gpu';
import {
  GpuRoam3dProvider,
  statsFromGpuState,
  type Roam3dGpuLike,
} from '../src/softroam3d/gpu-provider.ts';
import { KernelWorkerController, type WorkerToMain } from '../src/softroam3d/worker-protocol.ts';

const SMALL_GEOM = { size: 32, height: 16, cap: 256 };
const smallConfig = (seed: number): Roam3dConfig => ({
  ...defaultRoam3dConfig(),
  ...SMALL_GEOM,
  matter: 40_000,
  patchFood: 400,
  startPatches: 4,
  seed: seed >>> 0,
});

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

function makeSyntheticGpuState(
  dims: Roam3dDims,
  matter: number,
  step: number,
  bodies: readonly number[],
): Roam3dGpuState {
  const cells = makeCells(CELL_FIELDS, dims.cap);
  const fields = makeFields(dims);
  let slot = 0;
  let held = 0;
  for (let b = 0; b < bodies.length; b++) {
    const rootSlot = slot;
    for (let k = 0; k < bodies[b]!; k++) {
      cells.alive[slot] = 1;
      cells.cid[slot] = slot + 1;
      cells.root[slot] = rootSlot;
      cells.y[slot] = b % 2 === 0 ? 4096 : 512; // half above 2 tiles (> 2048), half near floor
      cells.store[slot] = 100;
      held += 100;
      slot++;
    }
  }
  fields.floorFood[0] = 500;
  fields.waterFood[0] = 1500;
  const reservoir = matter - held - 2000;
  return { step, nextCid: slot + 1, reservoir, cells, fields };
}

class FakeRoam3dGpu implements Roam3dGpuLike {
  readonly dims: Roam3dDims;
  readonly params: Readonly<{ seed: number; matter: number; steerOn: number }>;
  readonly paramsKey: string;
  readonly source: Roam3dRenderSource;

  uploads = 0;
  renderSourceCalls = 0;
  stepCalls: Array<{ n: number; perSubmit: number | undefined }> = [];
  destroyed = false;
  simStep = 0;

  pendingReadbacks: Array<Deferred<Roam3dGpuState>> = [];
  pendingDigests: Array<Deferred<string>> = [];
  autoResolveReadbacks = false;
  syntheticBodies: number[] = [5, 3, 2];
  /** An older twin whose census omits `largestBody` (the provider must then fall back to a readback). */
  legacyCensus = false;
  censusCalls = 0;
  readbackCalls = 0;

  constructor(cfg: Roam3dConfig, id: number) {
    this.dims = roam3dDims(cfg);
    const p = roam3dParams(cfg);
    this.params = { seed: p.seed, matter: p.matter, steerOn: p.steerOn };
    this.paramsKey = roam3dParamsKey(p);
    this.source = {
      dims: this.dims,
      cells: { label: `fake-cells-${id}` } as unknown as GPUBuffer,
      floorFood: { label: `fake-floor-${id}` } as unknown as GPUBuffer,
      waterFood: { label: `fake-water-${id}` } as unknown as GPUBuffer,
    };
  }

  upload(world: Roam3dWorld): void {
    if (world.paramsKey !== this.paramsKey) {
      throw new Error('FakeRoam3dGpu.upload: paramsKey mismatch');
    }
    this.uploads++;
    this.simStep = world.step;
  }

  step(n = 1, perSubmit?: number): void {
    this.stepCalls.push({ n, perSubmit });
    this.simStep = (this.simStep + n) >>> 0;
  }

  renderSource(): Roam3dRenderSource {
    this.renderSourceCalls++;
    return this.source;
  }

  /** Stands in for the GPU census reduction: one pending result per call, resolved like a readback. */
  async census(): Promise<Roam3dGpuCensus> {
    this.censusCalls++;
    const s = await this.pendingState();
    const st = statsFromGpuState(s, this.dims.cap, this.params.matter);
    const c = {
      step: st.step,
      cells: st.liveCells,
      bodies: st.bodies,
      offFloor: Math.round(st.offFloorShare * st.liveCells),
      offFloorShare: st.offFloorShare,
      residual: st.residual,
    };
    return (this.legacyCensus ? c : { ...c, largestBody: st.largestBody }) as Roam3dGpuCensus;
  }

  readback(): Promise<Roam3dGpuState> {
    this.readbackCalls++;
    return this.pendingState();
  }

  private pendingState(): Promise<Roam3dGpuState> {
    const state = makeSyntheticGpuState(this.dims, this.params.matter, this.simStep, this.syntheticBodies);
    if (this.autoResolveReadbacks) return Promise.resolve(state);
    const d = deferred<Roam3dGpuState>();
    this.pendingReadbacks.push(d);
    return d.promise;
  }

  digest(): Promise<string> {
    const d = deferred<string>();
    this.pendingDigests.push(d);
    return d.promise;
  }

  destroy(): void {
    this.destroyed = true;
  }
}

const FAKE_DEVICE = {} as GPUDevice;

async function flushMicrotasks(): Promise<void> {
  await new Promise((r) => setTimeout(r, 0));
}

describe('GpuRoam3dProvider (fake Roam3dGpu)', () => {
  it('paces steps from an accumulator across 0.5x..4x, caps per-frame catchup, and respects work-in-flight', async () => {
    let clockMs = 1000;
    const workQueue: Array<Deferred<void>> = [];
    const created: FakeRoam3dGpu[] = [];

    const provider = new GpuRoam3dProvider({
      initialSeed: 1,
      configForSeed: smallConfig,
      now: () => clockMs,
      onSubmittedWorkDone: () => {
        const d = deferred<void>();
        workQueue.push(d);
        return d.promise;
      },
      createGpu: async (_dev, cfg) => {
        const g = new FakeRoam3dGpu(cfg, created.length);
        created.push(g);
        return g;
      },
      maxStepsPerFrame: 16,
      censusIntervalMs: 1000,
    });

    const src = await provider.attach(FAKE_DEVICE);
    expect(src).toBe(created[0]!.source);

    provider.setPace(30); // 1x = 30 steps/s (~1 step per 33.33ms)
    provider.setPlaying(true);
    await provider.start(1);
    expect(created[0]!.uploads).toBe(1);
    // `start()` calls `renderSource()` after `upload()` so step 0 is packed immediately.
    expect(created[0]!.renderSourceCalls).toBe(2);

    // Frame 0 delivers initial CPU-founded stats at step 0.
    const f0 = provider.prepareFrame(clockMs);
    expect(f0.updated).toBe(true);
    expect(f0.step).toBe(0);
    expect(f0.stats).not.toBeNull();
    expect(f0.stats!.liveCells).toBeGreaterThan(0);
    expect(f0.stats!.residual).toBe(0);

    // 16 ms later -> 0.48 steps carried, no submit yet.
    clockMs += 16;
    const f1 = provider.prepareFrame(clockMs);
    expect(f1.updated).toBe(false);
    expect(f1.step).toBe(0);

    // Another 20 ms (36 ms total -> 1.08 steps) -> issues 1 step.
    clockMs += 20;
    const f2 = provider.prepareFrame(clockMs);
    expect(f2.updated).toBe(true);
    expect(f2.step).toBe(1);
    expect(provider.isWorkInFlight).toBe(true);

    // While previous submit is still in flight, another 100 ms does NOT submit overlapping work.
    clockMs += 100;
    const f3 = provider.prepareFrame(clockMs);
    expect(f3.updated).toBe(false);
    expect(f3.step).toBe(1);

    // Complete previous submit -> next frame catches up, capped to maxCatchup (4 for 30/s).
    workQueue.shift()!.resolve();
    await flushMicrotasks();
    clockMs += 200; // huge tab pause, clamped to 250ms and maxCatchup=4
    const f4 = provider.prepareFrame(clockMs);
    expect(f4.updated).toBe(true);
    expect(f4.step).toBe(5); // 1 + 4 (capped)
    expect(created[0]!.stepCalls[created[0]!.stepCalls.length - 1]!.n).toBe(4);

    // Switch to 4x (120/s): after 50 ms -> 6 steps.
    workQueue.shift()!.resolve();
    await flushMicrotasks();
    provider.setPace(120);
    provider.prepareFrame(clockMs); // seeds lastFrameMs
    clockMs += 50;
    const f5 = provider.prepareFrame(clockMs);
    expect(f5.step).toBe(11);

    provider.destroy();
    expect(created[0]!.destroyed).toBe(true);
  });

  it('adapts max-speed batch size up on fast submits and shrinks promptly when submit time exceeds 12 ms', async () => {
    let clockMs = 0;
    const workQueue: Array<Deferred<void>> = [];
    const created: FakeRoam3dGpu[] = [];

    const provider = new GpuRoam3dProvider({
      initialSeed: 1,
      configForSeed: smallConfig,
      now: () => clockMs,
      onSubmittedWorkDone: () => {
        const d = deferred<void>();
        workQueue.push(d);
        return d.promise;
      },
      createGpu: async (_dev, cfg) => {
        const g = new FakeRoam3dGpu(cfg, created.length);
        created.push(g);
        return g;
      },
      targetFrameMs: 12,
      initialMaxBatch: 4,
      maxStepsPerFrame: 32,
      maxPerSubmit: 16,
      censusIntervalMs: 10_000,
    });

    await provider.attach(FAKE_DEVICE);
    provider.setPace(0); // max
    provider.setPlaying(true);
    await provider.start(1);
    provider.prepareFrame(clockMs); // submits initial batch = 4
    expect(provider.currentStep).toBe(4);
    expect(provider.currentMaxBatch).toBe(4);

    // Submit finishes fast: 2 ms for 4 steps (0.5 ms/step) -> ramps up smoothly (4 -> 8).
    clockMs += 2;
    workQueue.shift()!.resolve();
    await flushMicrotasks();
    expect(provider.currentMaxBatch).toBe(8);

    // Next frame submits 8; finishes in 4 ms -> ramps up (8 -> 16).
    clockMs += 14;
    provider.prepareFrame(clockMs);
    expect(provider.currentStep).toBe(12);
    clockMs += 4;
    workQueue.shift()!.resolve();
    await flushMicrotasks();
    expect(provider.currentMaxBatch).toBe(16);

    // Next frame submits 16; sudden heavy load takes 24 ms (> 12 * 1.25) -> shrinks promptly to 8.
    clockMs += 12;
    provider.prepareFrame(clockMs);
    expect(provider.currentStep).toBe(28);
    clockMs += 24;
    workQueue.shift()!.resolve();
    await flushMicrotasks();
    expect(provider.currentMaxBatch).toBe(8);

    // Even heavier load: 8 steps take 120 ms -> shrinks down to minimum 1.
    clockMs += 10;
    provider.prepareFrame(clockMs);
    clockMs += 120;
    workQueue.shift()!.resolve();
    await flushMicrotasks();
    expect(provider.currentMaxBatch).toBe(1);

    provider.destroy();
  });

  it('schedules non-overlapping censuses at low cadence, skips while paused unless stepped, and drops stale generations', async () => {
    let clockMs = 0;
    const created: FakeRoam3dGpu[] = [];

    const provider = new GpuRoam3dProvider({
      initialSeed: 1,
      configForSeed: smallConfig,
      now: () => clockMs,
      onSubmittedWorkDone: () => Promise.resolve(),
      createGpu: async (_dev, cfg) => {
        const g = new FakeRoam3dGpu(cfg, created.length);
        created.push(g);
        return g;
      },
      censusIntervalMs: 1000,
    });

    await provider.attach(FAKE_DEVICE);
    provider.setPace(30);
    provider.setPlaying(true);
    await provider.start(1);
    provider.prepareFrame(clockMs); // step 0 initial stats

    // Advance 500 ms -> ~15 steps, still under 1000 ms census cadence -> 0 GPU readbacks.
    for (let i = 0; i < 15; i++) {
      clockMs += 34;
      provider.prepareFrame(clockMs);
      await flushMicrotasks();
    }
    expect(provider.currentStep).toBe(15);
    expect(provider.censusRequests).toBe(0);

    // Cross 1000 ms -> triggers exactly one GPU readback.
    clockMs += 600;
    provider.prepareFrame(clockMs);
    expect(provider.censusRequests).toBe(1);
    expect(provider.isReadbackPending).toBe(true);

    // While readback is pending, advancing another 2000 ms must NOT start an overlapping readback.
    clockMs += 2000;
    provider.prepareFrame(clockMs);
    expect(provider.censusRequests).toBe(1);

    // Resolve the readback -> stats (including largestBody = 5) delivered on next prepareFrame.
    const gpu = created[0]!;
    const s1 = makeSyntheticGpuState(gpu.dims, gpu.params.matter, gpu.simStep, [5, 3, 2]);
    gpu.pendingReadbacks.shift()!.resolve(s1);
    await flushMicrotasks();
    expect(provider.isReadbackPending).toBe(false);

    const withStats = provider.prepareFrame(clockMs);
    expect(withStats.stats).not.toBeNull();
    expect(withStats.stats!.liveCells).toBe(10);
    expect(withStats.stats!.bodies).toBe(3);
    expect(withStats.stats!.largestBody).toBe(5);
    expect(withStats.stats!.residual).toBe(0);

    // Pause after step advanced past the previous census: triggers one final pause census, then
    // advancing the clock by 5 s while paused triggers ZERO further censuses.
    provider.setPlaying(false);
    provider.prepareFrame(clockMs);
    expect(provider.censusRequests).toBe(2);
    gpu.pendingReadbacks.shift()!.resolve(
      makeSyntheticGpuState(gpu.dims, gpu.params.matter, gpu.simStep, [5, 3, 2]),
    );
    await flushMicrotasks();
    provider.prepareFrame(clockMs);

    clockMs += 5000;
    provider.prepareFrame(clockMs);
    expect(provider.censusRequests).toBe(2);

    // stepOnce while paused advances by 1 and triggers exactly 1 census.
    const pausedStep = provider.currentStep;
    provider.stepOnce();
    expect(provider.currentStep).toBe(pausedStep + 1);
    expect(provider.censusRequests).toBe(3);
    expect(provider.isReadbackPending).toBe(true);

    // Restart while that readback is still in flight -> generation increments; resolving the old
    // readback must drop it and never overwrite step-0 stats!
    await provider.start(1);
    expect(provider.gpuRecreations).toBe(0); // same seed reused compiled pipelines
    const afterRestart = provider.prepareFrame(clockMs);
    expect(afterRestart.step).toBe(0);
    expect(afterRestart.stats!.liveCells).toBeGreaterThan(0);

    // Late readback from generation 1 resolves now -> dropped!
    gpu.pendingReadbacks.shift()!.resolve(
      makeSyntheticGpuState(gpu.dims, gpu.params.matter, 999, [99]),
    );
    await flushMicrotasks();
    expect(provider.staleCensusDropped).toBe(1);
    expect(provider.isReadbackPending).toBe(false);
    const nextPaused = provider.prepareFrame(clockMs + 3000);
    expect(nextPaused.stats).toBeNull();
    expect(nextPaused.step).toBe(0);

    provider.destroy();
  });

  it('recreates Roam3dGpu and notifies onSourceChange when seed changes, and serialises readDigest after pending census', async () => {
    let clockMs = 0;
    const created: FakeRoam3dGpu[] = [];
    const sourceChanges: Roam3dRenderSource[] = [];

    let steerNow = false;
    const provider = new GpuRoam3dProvider({
      initialSeed: 1,
      configForSeed: (seed) => (steerNow ? { ...smallConfig(seed), steer: true } : smallConfig(seed)),
      now: () => clockMs,
      onSubmittedWorkDone: () => Promise.resolve(),
      onSourceChange: (src) => sourceChanges.push(src),
      createGpu: async (_dev, cfg) => {
        const g = new FakeRoam3dGpu(cfg, created.length);
        created.push(g);
        return g;
      },
      censusIntervalMs: 1000,
    });

    await provider.attach(FAKE_DEVICE);
    await provider.start(1);
    expect(created).toHaveLength(1);
    expect(sourceChanges).toHaveLength(0);

    // Changing seed recreates Roam3dGpu (because paramsKey embeds seed), destroys old, notifies renderer.
    await provider.start(2);
    expect(created).toHaveLength(2);
    expect(created[0]!.destroyed).toBe(true);
    expect(created[1]!.params.seed).toBe(2);
    expect(sourceChanges).toEqual([created[1]!.source]);

    // Pause, trigger stepOnce (starts a census readback), then immediately request readDigest().
    // readDigest() must wait for the in-flight census before invoking gpu.digest().
    provider.setPlaying(false);
    provider.stepOnce();
    const gpu2 = created[1]!;
    expect(gpu2.pendingReadbacks).toHaveLength(1);
    expect(gpu2.pendingDigests).toHaveLength(0);

    const digestPromise = provider.readDigest();
    await flushMicrotasks();
    // Still waiting on the in-flight census!
    expect(gpu2.pendingDigests).toHaveLength(0);

    // Resolve census -> now readDigest proceeds to call gpu.digest().
    gpu2.pendingReadbacks.shift()!.resolve(
      makeSyntheticGpuState(gpu2.dims, gpu2.params.matter, 1, [4]),
    );
    await flushMicrotasks();
    expect(gpu2.pendingDigests).toHaveLength(1);
    expect(provider.isReadbackPending).toBe(true);

    gpu2.pendingDigests.shift()!.resolve('deadbeef');
    const res = await digestPromise;
    expect(res).toEqual({ step: 1, seed: 2, digest: 'deadbeef', steer: false });
    expect(provider.isReadbackPending).toBe(false);

    // Turning steer on with the same seed changes the params key, so the GPU world is made again under the new rules,
    // and its digest reports the setting (review 2026-11-29).
    steerNow = true;
    await provider.start(2);
    expect(created).toHaveLength(3);
    expect(created[1]!.destroyed).toBe(true);
    expect(created[2]!.params.steerOn).toBe(1);
    const p3 = provider.readDigest();
    await flushMicrotasks();
    created[2]!.pendingDigests.shift()!.resolve('cafe');
    expect(await p3).toEqual({ step: 0, seed: 2, digest: 'cafe', steer: true });

    provider.destroy();
  });

  it('pauses itself on GPU readback rejection and issues no further steps until told to play again', async () => {
    let clockMs = 0;
    const created: FakeRoam3dGpu[] = [];
    const errors: string[] = [];

    const provider = new GpuRoam3dProvider({
      initialSeed: 1,
      configForSeed: smallConfig,
      now: () => clockMs,
      onSubmittedWorkDone: () => Promise.resolve(),
      createGpu: async (_dev, cfg) => {
        const g = new FakeRoam3dGpu(cfg, created.length);
        created.push(g);
        return g;
      },
      censusIntervalMs: 1000,
    });
    provider.onError((msg) => errors.push(msg));

    await provider.attach(FAKE_DEVICE);
    provider.setPace(30);
    provider.setPlaying(true);
    await provider.start(1);
    provider.prepareFrame(clockMs);

    // Advance past census interval so a GPU readback starts.
    clockMs += 1100;
    provider.prepareFrame(clockMs);
    await flushMicrotasks();
    const stepBeforeErr = provider.currentStep;
    expect(stepBeforeErr).toBeGreaterThan(0);
    expect(created[0]!.pendingReadbacks).toHaveLength(1);

    // Reject both census and its full-readback fallback: provider must report the error AND pause itself without scheduling a retry census.
    created[0]!.pendingReadbacks.shift()!.reject(new Error('census failed'));
    await flushMicrotasks();
    created[0]!.pendingReadbacks.shift()!.reject(new Error('mapAsync failed'));
    await flushMicrotasks();
    expect(errors).toEqual(['mapAsync failed']);
    expect(provider.isPlaying).toBe(false);

    // Next frames must NOT issue any steps or re-trigger a failing pause census.
    const submitsBefore = created[0]!.stepCalls.length;
    const censusesBefore = provider.censusRequests;
    clockMs += 500;
    const afterErr1 = provider.prepareFrame(clockMs);
    clockMs += 1500;
    const afterErr2 = provider.prepareFrame(clockMs);
    expect(afterErr1.step).toBe(stepBeforeErr);
    expect(afterErr2.step).toBe(stepBeforeErr);
    expect(created[0]!.stepCalls.length).toBe(submitsBefore);
    expect(provider.censusRequests).toBe(censusesBefore);

    // Telling the provider to play again resumes stepping cleanly.
    provider.setPlaying(true);
    expect(provider.isPlaying).toBe(true);
    provider.prepareFrame(clockMs);
    clockMs += 100;
    const resumed = provider.prepareFrame(clockMs);
    expect(resumed.step).toBeGreaterThan(stepBeforeErr);

    provider.destroy();
  });

  it('defers destroying a replaced Roam3dGpu until its in-flight readback/digest settles, and rejects stale readDigest across restart', async () => {
    let clockMs = 0;
    const created: FakeRoam3dGpu[] = [];

    const provider = new GpuRoam3dProvider({
      initialSeed: 1,
      configForSeed: smallConfig,
      now: () => clockMs,
      onSubmittedWorkDone: () => Promise.resolve(),
      createGpu: async (_dev, cfg) => {
        const g = new FakeRoam3dGpu(cfg, created.length);
        created.push(g);
        return g;
      },
      censusIntervalMs: 1000,
    });

    await provider.attach(FAKE_DEVICE);
    provider.setPlaying(false);
    await provider.start(1);
    provider.stepOnce();
    const gpu1 = created[0]!;
    expect(gpu1.pendingReadbacks).toHaveLength(1);

    // Queue a readDigest behind the in-flight census, then restart with a NEW seed before the census finishes.
    const digestPromise = provider.readDigest();
    const startSeed2 = provider.start(2);
    await startSeed2;

    // Seed 2 created a new Roam3dGpu, but gpu1 must NOT be destroyed while its readback is still mapped/in flight!
    expect(created).toHaveLength(2);
    expect(gpu1.destroyed).toBe(false);

    // Once gpu1's in-flight readback resolves, gpu1 is destroyed, stale census is dropped, and digest rejects (not reading seed 2).
    gpu1.pendingReadbacks.shift()!.resolve(makeSyntheticGpuState(gpu1.dims, gpu1.params.matter, 1, [4]));
    await expect(digestPromise).rejects.toThrow(/restarted|not ready/i);
    await flushMicrotasks();
    expect(gpu1.destroyed).toBe(true);
    expect(provider.staleCensusDropped).toBe(1);
    expect(created[1]!.pendingDigests).toHaveLength(0);

    // Also verify provider.destroy() defers destroying gpu2 while a readback is in flight.
    provider.stepOnce();
    const gpu2 = created[1]!;
    expect(gpu2.pendingReadbacks).toHaveLength(1);
    provider.destroy();
    expect(gpu2.destroyed).toBe(false);
    gpu2.pendingReadbacks.shift()!.resolve(makeSyntheticGpuState(gpu2.dims, gpu2.params.matter, 1, [4]));
    await flushMicrotasks();
    expect(gpu2.destroyed).toBe(true);
  });

  it('keeps max-speed steps per frame bounded on tiny (0 ms) and NaN submit/frame timestamps', async () => {
    let clockMs = Number.NaN;
    const workQueue: Array<Deferred<void>> = [];
    const created: FakeRoam3dGpu[] = [];

    const provider = new GpuRoam3dProvider({
      initialSeed: 1,
      configForSeed: smallConfig,
      now: () => clockMs,
      onSubmittedWorkDone: () => {
        const d = deferred<void>();
        workQueue.push(d);
        return d.promise;
      },
      createGpu: async (_dev, cfg) => {
        const g = new FakeRoam3dGpu(cfg, created.length);
        created.push(g);
        return g;
      },
      targetFrameMs: 12,
      initialMaxBatch: 4,
      maxStepsPerFrame: 16,
      maxPerSubmit: 8,
      censusIntervalMs: 10_000,
    });

    await provider.attach(FAKE_DEVICE);
    provider.setPace(0); // max
    provider.setPlaying(true);
    await provider.start(1);

    // First frame with NaN timestamp: must still submit a bounded initial batch and not poison maxBatch with NaN.
    provider.prepareFrame(Number.NaN);
    expect(created[0]!.stepCalls).toHaveLength(1);
    expect(created[0]!.stepCalls[0]!.n).toBe(4);
    workQueue.shift()!.resolve();
    await flushMicrotasks();
    expect(Number.isFinite(provider.currentMaxBatch)).toBe(true);
    expect(provider.currentMaxBatch).toBeGreaterThanOrEqual(1);
    expect(provider.currentMaxBatch).toBeLessThanOrEqual(16);

    // Tiny (0 ms) submit times across many frames must never exceed maxStepsPerFrame (16).
    clockMs = 1000;
    for (let i = 0; i < 8; i++) {
      provider.prepareFrame(clockMs);
      const lastCall = created[0]!.stepCalls[created[0]!.stepCalls.length - 1]!;
      expect(lastCall.n).toBeGreaterThanOrEqual(1);
      expect(lastCall.n).toBeLessThanOrEqual(16);
      workQueue.shift()!.resolve();
      await flushMicrotasks();
      expect(provider.currentMaxBatch).toBeGreaterThanOrEqual(1);
      expect(provider.currentMaxBatch).toBeLessThanOrEqual(16);
    }

    provider.destroy();
  });

  it('preserves the sampled step on GPU census stats when the provider advances before publication', async () => {
    let clockMs = 0;
    const created: FakeRoam3dGpu[] = [];

    const provider = new GpuRoam3dProvider({
      initialSeed: 1,
      configForSeed: smallConfig,
      now: () => clockMs,
      onSubmittedWorkDone: () => Promise.resolve(),
      createGpu: async (_dev, cfg) => {
        const g = new FakeRoam3dGpu(cfg, created.length);
        created.push(g);
        return g;
      },
      censusIntervalMs: 1000,
    });

    await provider.attach(FAKE_DEVICE);
    provider.setPace(30);
    provider.setPlaying(true);
    await provider.start(1);
    provider.prepareFrame(clockMs);

    // Advance to step 10 and trigger a census readback at step 10.
    for (let i = 0; i < 10; i++) {
      clockMs += 34;
      provider.prepareFrame(clockMs);
      await flushMicrotasks();
    }
    expect(provider.currentStep).toBe(10);
    clockMs += 700;
    provider.prepareFrame(clockMs); // step advances + triggers readback
    const gpu = created[0]!;
    expect(gpu.pendingReadbacks).toHaveLength(1);
    const sampledStep = provider.currentStep;

    // Advance several more steps before the readback resolves.
    for (let i = 0; i < 4; i++) {
      clockMs += 34;
      provider.prepareFrame(clockMs);
      await flushMicrotasks();
    }
    expect(provider.currentStep).toBe(sampledStep + 4);

    // Resolve the readback with its sampled step -> published stats must keep sampledStep while frame.step is current.
    gpu.pendingReadbacks.shift()!.resolve(
      makeSyntheticGpuState(gpu.dims, gpu.params.matter, sampledStep, [6, 4]),
    );
    await flushMicrotasks();

    const published = provider.prepareFrame(clockMs);
    expect(published.step).toBe(sampledStep + 4);
    expect(published.stats).not.toBeNull();
    expect(published.stats!.step).toBe(sampledStep);
    expect(published.stats!.liveCells).toBe(10);

    provider.destroy();
  });
});

describe('KernelWorkerController verifyDigest', () => {
  it('computes the exact CPU digest for a seed and step count without disturbing playback state', () => {
    const replies: WorkerToMain[] = [];
    const ctrl = new KernelWorkerController({
      configForSeed: smallConfig,
      post: (msg) => replies.push(msg),
    });

    ctrl.handleMessage({ type: 'verifyDigest', gen: 7, seed: 3, steps: 15 });
    expect(replies).toHaveLength(1);
    const reply = replies[0]!;
    expect(reply.type).toBe('verifyDigestResult');
    if (reply.type === 'verifyDigestResult') {
      const ref = foundRoam3d(smallConfig(3));
      ref.advance(15);
      expect(reply.gen).toBe(7);
      expect(reply.seed).toBe(3);
      expect(reply.steps).toBe(15);
      expect(reply.digest).toBe(ref.digest());
    }
    ctrl.destroy();
  });

  it('runs steer: true when the request asks for it, and the default rules when it does not', () => {
    const replies: WorkerToMain[] = [];
    const ctrl = new KernelWorkerController({ configForSeed: smallConfig, post: (msg) => replies.push(msg) });
    ctrl.handleMessage({ type: 'verifyDigest', gen: 1, seed: 3, steps: 40, steer: true });
    ctrl.handleMessage({ type: 'verifyDigest', gen: 2, seed: 3, steps: 40 });
    const digest = (i: number): string => { const r = replies[i]!; return r.type === 'verifyDigestResult' ? r.digest : r.type; };
    const steered = foundRoam3d({ ...smallConfig(3), steer: true });
    steered.advance(40);
    const plain = foundRoam3d(smallConfig(3));
    plain.advance(40);
    expect(steered.digest()).not.toBe(plain.digest());
    expect(digest(0)).toBe(steered.digest());
    expect(digest(1)).toBe(plain.digest());
    ctrl.destroy();
  });
});

describe('GpuRoam3dProvider census path and worlds', () => {
  const makeProvider = (legacy: boolean, created: FakeRoam3dGpu[]) => {
    let clockMs = 0;
    const provider = new GpuRoam3dProvider({
      initialSeed: 1,
      configForSeed: smallConfig,
      now: () => clockMs,
      onSubmittedWorkDone: () => Promise.resolve(),
      createGpu: async (_dev, cfg) => {
        const g = new FakeRoam3dGpu(cfg, created.length);
        g.legacyCensus = legacy;
        created.push(g);
        return g;
      },
      censusIntervalMs: 1000,
    });
    return { provider, tick: (ms: number) => { clockMs += ms; return provider.prepareFrame(clockMs); } };
  };

  it('uses the small GPU census alone when it reports largestBody (no full readback)', async () => {
    const created: FakeRoam3dGpu[] = [];
    const { provider, tick } = makeProvider(false, created);
    await provider.attach(FAKE_DEVICE);
    provider.setPace(30);
    provider.setPlaying(true);
    await provider.start(1);
    tick(0);
    tick(1200);
    const gpu = created[0]!;
    expect(gpu.censusCalls).toBe(1);
    gpu.pendingReadbacks.shift()!.resolve(makeSyntheticGpuState(gpu.dims, gpu.params.matter, gpu.simStep, [7, 2]));
    await flushMicrotasks();
    const f = tick(0);
    expect(f.stats!.largestBody).toBe(7);
    expect(f.stats!.bodies).toBe(2);
    expect(gpu.readbackCalls).toBe(0);
    provider.destroy();
  });

  it('falls back to a full readback for a census without largestBody', async () => {
    const created: FakeRoam3dGpu[] = [];
    const { provider, tick } = makeProvider(true, created);
    await provider.attach(FAKE_DEVICE);
    provider.setPace(30);
    provider.setPlaying(true);
    await provider.start(1);
    tick(0);
    tick(1200);
    const gpu = created[0]!;
    gpu.pendingReadbacks.shift()!.resolve(makeSyntheticGpuState(gpu.dims, gpu.params.matter, gpu.simStep, [4, 6, 1]));
    await flushMicrotasks();
    expect(gpu.readbackCalls).toBe(1);
    gpu.pendingReadbacks.shift()!.resolve(makeSyntheticGpuState(gpu.dims, gpu.params.matter, gpu.simStep, [4, 6, 1]));
    await flushMicrotasks();
    const f = tick(0);
    expect(f.stats!.largestBody).toBe(6);
    expect(f.stats!.liveCells).toBe(11);
    provider.destroy();
  });

  it('founds a preset world with its own config and founders', async () => {
    const created: FakeRoam3dGpu[] = [];
    const provider = new GpuRoam3dProvider({
      world: 'cube128',
      initialSeed: 4,
      onSubmittedWorkDone: () => Promise.resolve(),
      createGpu: async (_dev, cfg) => {
        const g = new FakeRoam3dGpu(cfg, created.length);
        created.push(g);
        return g;
      },
    });
    expect(provider.dims).toEqual(roam3dDims(roam3dConfigForWorld('cube128', 4)));
    await provider.attach(FAKE_DEVICE);
    provider.setPlaying(false);
    await provider.start(4);
    // FakeRoam3dGpu.upload checks the paramsKey, so the founded world used the preset config.
    expect(created[0]!.uploads).toBe(1);
    const f = provider.prepareFrame(0);
    expect(f.stats!.liveCells).toBe(foundRoam3dWorld('cube128', 4).census().cells);
    provider.destroy();
  });

  it('falls back to full readback when census rejects and keeps playing, reporting only if both fail', async () => {
    const created: FakeRoam3dGpu[] = [];
    const { provider, tick } = makeProvider(false, created);
    const errs: string[] = [];
    provider.onError((m) => errs.push(m));
    await provider.attach(FAKE_DEVICE);
    provider.setPace(30);
    provider.setPlaying(true);
    await provider.start(1);
    tick(0);
    tick(1200);
    const gpu = created[0]!;
    gpu.pendingReadbacks.shift()!.reject(new Error('census unavailable'));
    await flushMicrotasks();
    expect(gpu.readbackCalls).toBe(1);
    gpu.pendingReadbacks.shift()!.resolve(makeSyntheticGpuState(gpu.dims, gpu.params.matter, gpu.simStep, [7, 2]));
    await flushMicrotasks();
    expect(errs).toEqual([]);
    expect(provider.isPlaying).toBe(true);
    const f = tick(0);
    expect(f.stats!.largestBody).toBe(7);
    expect(f.stats!.liveCells).toBe(9);

    // If both census and readback reject, report the error and pause.
    tick(2500);
    gpu.pendingReadbacks.shift()!.reject(new Error('census failed'));
    await flushMicrotasks();
    gpu.pendingReadbacks.shift()!.reject(new Error('readback failed'));
    await flushMicrotasks();
    expect(errs.length).toBe(1);
    expect(errs[0]).toContain('readback failed');
    expect(provider.isPlaying).toBe(false);
    provider.destroy();
  });

  it('keeps previous GPU buffers alive during transactional source rebind until commit or rollback', async () => {
    const created: FakeRoam3dGpu[] = [];
    const provider = new GpuRoam3dProvider({
      initialSeed: 1,
      configForSeed: smallConfig,
      onSubmittedWorkDone: () => Promise.resolve(),
      createGpu: async (_dev, cfg) => {
        const g = new FakeRoam3dGpu(cfg, created.length);
        created.push(g);
        return g;
      },
    });
    await provider.attach(FAKE_DEVICE);
    await provider.start(1);
    const gpuA = created[0]!;
    // Pretend seed 1 has played to step 12, so a rollback must put the step back with gpuA.
    (provider as unknown as { step: number }).step = 12;

    // Transactional seed change to 2 holds gpuA alive until commit or rollback.
    provider.beginSourceRebind();
    await provider.start(2);
    const gpuB = created[1]!;
    expect(gpuA.destroyed).toBe(false);
    expect(gpuB.destroyed).toBe(false);

    // Rolling back restores gpuA and destroys gpuB.
    provider.rollbackSourceRebind();
    expect(gpuA.destroyed).toBe(false);
    expect(gpuB.destroyed).toBe(true);
    expect(provider.currentSeed).toBe(1);
    expect(provider.currentStep).toBe(12);

    // Next transactional seed change to 2 commits and destroys gpuA.
    provider.beginSourceRebind();
    await provider.start(2);
    const gpuB2 = created[2]!;
    expect(gpuA.destroyed).toBe(false);
    provider.commitSourceRebind();
    expect(gpuA.destroyed).toBe(true);
    expect(gpuB2.destroyed).toBe(false);
    expect(provider.currentStep).toBe(0);
    provider.destroy();
  });

  it('restores seed, step and loaded state when creating the replacement GPU fails', async () => {
    let failNext = false;
    const provider = new GpuRoam3dProvider({
      initialSeed: 1,
      configForSeed: smallConfig,
      onSubmittedWorkDone: () => Promise.resolve(),
      createGpu: async (_dev, cfg) => {
        if (failNext) throw new Error('no memory');
        return new FakeRoam3dGpu(cfg, 0);
      },
    });
    await provider.attach(FAKE_DEVICE);
    await provider.start(1);
    (provider as unknown as { step: number }).step = 7;
    failNext = true;
    await expect(provider.start(2)).rejects.toThrow('no memory');
    expect(provider.currentSeed).toBe(1);
    expect(provider.currentStep).toBe(7);
    expect((provider as unknown as { loaded: boolean }).loaded).toBe(true);
    provider.destroy();
  });
});

describe('GpuRoam3dProvider what size is worth', () => {
  // `configForSeed` is private; the config it builds is what the twin and the page share.
  type WithConfig = { configForSeed(seed: number): Roam3dConfig };
  const configOf = (p: GpuRoam3dProvider, seed: number) => (p as unknown as WithConfig).configForSeed(seed);
  it('builds the engulf config for the page, and the old config without a size', () => {
    const engulf = configOf(new GpuRoam3dProvider({ world: 'tank', size: 'engulf' }), 5);
    expect(engulf).toMatchObject({ drain: 1, seal: 150, seed: 5 });
    expect(engulf.kinds).toBeUndefined();
    expect(roam3dParams(engulf).drain).toBe(1);
    expect(roam3dGpuNeeds(roam3dDims(engulf))).toBeTruthy();

    const shelter = configOf(new GpuRoam3dProvider({ world: 'tank', size: 'shelter' }), 5);
    expect(roam3dParams(shelter).wearShelter).toBe(3);
    expect(roam3dParamsKey(roam3dParams(shelter))).toMatch(/,wearShelter=3$/);

    const plain = configOf(new GpuRoam3dProvider({ world: 'tank' }), 5);
    expect(plain).toEqual(roam3dConfigForWorld('tank', 5));
    expect(roam3dParamsKey(roam3dParams(plain))).not.toContain('wearShelter');
  });
});
