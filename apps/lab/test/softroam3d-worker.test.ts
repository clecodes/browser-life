import { describe, expect, it } from 'vitest';
import {
  defaultRoam3dConfig,
  foundRoam3d,
  foundRoam3dWorld,
  R3_RENDER_STRIDE,
  roam3dConfigForWorld,
  roam3dDims,
  roam3dParams,
  validateRoam3dConfig,
  type Roam3dDims,
} from '@bl/softroam3d-ref';
import type { Roam3dStats } from '../src/softroam3d/provider.ts';
import {
  foundRoam3dPageWorld,
  KernelWorkerController,
  parseRoam3dSizeRule,
  ROAM3D_HUNT_OVERRIDES,
  ROAM3D_PAGE_DEFAULT_SIZE,
  ROAM3D_SIZE_RULES,
  roam3dPageConfig,
  type MainToWorker,
  type WorkerToMain,
} from '../src/softroam3d/worker-protocol.ts';
import {
  WorkerRoam3dProvider,
  type Roam3dUploadTarget,
  type WorkerLike,
} from '../src/softroam3d/worker-provider.ts';

const SMALL_GEOM = { size: 32, height: 16, cap: 512 };
const SMALL_DIMS = roam3dDims(SMALL_GEOM);

function makeDummyFrame(
  dims: Roam3dDims,
  gen: number,
  step: number,
  stats: Roam3dStats | null,
): Extract<WorkerToMain, { type: 'frame' }> {
  const cells = new Int32Array(dims.cap * R3_RENDER_STRIDE);
  cells[0] = step;
  const floorFood = new Uint32Array(dims.floorCount);
  floorFood[0] = step;
  const waterFood = new Uint32Array(dims.fieldCount);
  waterFood[0] = step;
  return {
    type: 'frame',
    gen,
    step,
    cells: cells.buffer,
    floorFood: floorFood.buffer,
    waterFood: waterFood.buffer,
    stats,
  };
}

class FakeWorker implements WorkerLike {
  onmessage: ((event: { data: WorkerToMain }) => void) | null = null;
  onerror: ((event: { message?: string }) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  sent: Array<{ msg: MainToWorker; transfer: Transferable[] | undefined }> = [];
  terminated = false;
  terminateCount = 0;

  postMessage(message: MainToWorker, transfer?: Transferable[]): void {
    this.sent.push({ msg: message, transfer });
  }

  emit(data: WorkerToMain): void {
    this.onmessage?.({ data });
  }

  terminate(): void {
    this.terminated = true;
    this.terminateCount++;
  }
}

class RecordingUploadTarget implements Roam3dUploadTarget {
  uploads: Array<{ cellsFirst: number; floorFirst: number; waterFirst: number }> = [];
  destroyed = false;

  uploadCells(data: Int32Array): void {
    this.uploads.push({ cellsFirst: data[0] ?? -1, floorFirst: -1, waterFirst: -1 });
  }

  uploadFloor(data: Uint32Array): void {
    this.uploads[this.uploads.length - 1]!.floorFirst = data[0] ?? -1;
  }

  uploadWater(data: Uint32Array): void {
    this.uploads[this.uploads.length - 1]!.waterFirst = data[0] ?? -1;
  }

  destroy(): void {
    this.destroyed = true;
  }
}

describe('softroam3d worker protocol (fake worker)', () => {
  it('ignores stale frames from earlier generations after restart', () => {
    const worker = new FakeWorker();
    const sink = new RecordingUploadTarget();
    const provider = new WorkerRoam3dProvider({
      dims: SMALL_DIMS,
      createWorker: () => worker,
      uploadTarget: sink,
    });

    provider.start(1);
    expect(worker.sent[0]!.msg).toMatchObject({ type: 'start', gen: 1, seed: 1 });

    // Restart with a new seed -> gen advances to 2.
    provider.start(42);
    expect(worker.sent[1]!.msg).toMatchObject({ type: 'start', gen: 2, seed: 42 });

    // Late frame from gen 1 arrives and must be ignored completely.
    const stale = makeDummyFrame(SMALL_DIMS, 1, 77, {
      step: 77,
      liveCells: 99,
      bodies: 12,
      largestBody: 10,
      offFloorShare: 0.5,
      residual: 0,
    });
    worker.emit(stale);
    expect(provider.staleFramesIgnored).toBe(1);
    expect(provider.prepareFrame(16)).toEqual({ updated: false, step: 0, stats: null });
    expect(sink.uploads).toHaveLength(0);
    // Stale-gen frame must not be recycled under gen 2.
    expect(worker.sent.filter((s) => s.msg.type === 'recycle')).toHaveLength(0);

    // Current gen 2 frame is accepted, uploaded, and recycled.
    const fresh = makeDummyFrame(SMALL_DIMS, 2, 3, {
      step: 3,
      liveCells: 20,
      bodies: 5,
      largestBody: 6,
      offFloorShare: 0.75,
      residual: 0,
    });
    worker.emit(fresh);
    const out = provider.prepareFrame(32);
    expect(out.updated).toBe(true);
    expect(out.step).toBe(3);
    expect(out.stats?.liveCells).toBe(20);
    expect(sink.uploads).toEqual([{ cellsFirst: 3, floorFirst: 3, waterFirst: 3 }]);

    const recycles = worker.sent.filter((s) => s.msg.type === 'recycle');
    expect(recycles).toHaveLength(1);
    expect(recycles[0]!.msg).toMatchObject({ type: 'recycle', gen: 2 });
    expect(recycles[0]!.transfer).toEqual([fresh.cells, fresh.floorFood, fresh.waterFood]);

    provider.destroy();
    expect(worker.terminated).toBe(true);
  });

  it('drops superseded unconsumed frames, recycles their buffers immediately, and preserves census', () => {
    const worker = new FakeWorker();
    const sink = new RecordingUploadTarget();
    const provider = new WorkerRoam3dProvider({
      dims: SMALL_DIMS,
      createWorker: () => worker,
      uploadTarget: sink,
    });

    provider.start(7);

    const censusStats: Roam3dStats = {
      step: 5,
      liveCells: 44,
      bodies: 9,
      largestBody: 8,
      offFloorShare: 0.6,
      residual: 0,
    };
    const f1 = makeDummyFrame(SMALL_DIMS, 1, 5, censusStats);
    const f2 = makeDummyFrame(SMALL_DIMS, 1, 6, null);
    const f3 = makeDummyFrame(SMALL_DIMS, 1, 7, null);

    // Three frames arrive before a single animation frame runs.
    worker.emit(f1);
    worker.emit(f2);
    worker.emit(f3);

    expect(provider.droppedFrames).toBe(2);
    // f1 and f2 were recycled immediately upon being dropped.
    const recyclesBefore = worker.sent.filter((s) => s.msg.type === 'recycle');
    expect(recyclesBefore).toHaveLength(2);
    expect(recyclesBefore[0]!.transfer).toEqual([f1.cells, f1.floorFood, f1.waterFood]);
    expect(recyclesBefore[1]!.transfer).toEqual([f2.cells, f2.floorFood, f2.waterFood]);

    // Animation frame consumes only f3, uploads once, recycles f3, and preserves census from f1.
    const res = provider.prepareFrame(16);
    expect(res.updated).toBe(true);
    expect(res.step).toBe(7);
    expect(res.stats).toEqual({ ...censusStats, step: 7 });
    expect(sink.uploads).toEqual([{ cellsFirst: 7, floorFirst: 7, waterFirst: 7 }]);

    const recyclesAfter = worker.sent.filter((s) => s.msg.type === 'recycle');
    expect(recyclesAfter).toHaveLength(3);
    expect(recyclesAfter[2]!.transfer).toEqual([f3.cells, f3.floorFood, f3.waterFood]);

    // Next animation frame with no new messages does nothing.
    expect(provider.prepareFrame(32)).toEqual({ updated: false, step: 7, stats: null });
    provider.destroy();
  });

  it('propagates worker errors and recovers cleanly on the next start()', () => {
    const workers: FakeWorker[] = [];
    const provider = new WorkerRoam3dProvider({
      dims: SMALL_DIMS,
      createWorker: () => {
        const w = new FakeWorker();
        workers.push(w);
        return w;
      },
      uploadTarget: new RecordingUploadTarget(),
    });

    const errors: string[] = [];
    provider.onError((m) => errors.push(m));
    provider.start(1);
    workers[0]!.emit({ type: 'error', gen: 1, message: 'boom' });
    expect(errors).toEqual(['boom']);

    // Starting again spawns a fresh worker under gen 2.
    provider.start(2);
    expect(workers).toHaveLength(2);
    expect(workers[0]!.terminated).toBe(true);
    expect(workers[1]!.sent[0]!.msg).toMatchObject({ type: 'start', gen: 2, seed: 2 });
    provider.destroy();
  });

  it('pauses itself on worker error and drops any queued pending frame without leaking workers on restart', () => {
    const workers: FakeWorker[] = [];
    const sink = new RecordingUploadTarget();
    const provider = new WorkerRoam3dProvider({
      dims: SMALL_DIMS,
      createWorker: () => {
        const w = new FakeWorker();
        workers.push(w);
        return w;
      },
      uploadTarget: sink,
    });

    const errors: string[] = [];
    provider.onError((m) => errors.push(m));
    provider.setPlaying(true);
    provider.start(1);
    expect(provider.isPlaying).toBe(true);

    // Queue a frame, then fail the worker before prepareFrame runs.
    workers[0]!.emit(makeDummyFrame(SMALL_DIMS, 1, 5, null));
    workers[0]!.emit({ type: 'error', gen: 1, message: 'worker crashed' });
    expect(errors).toEqual(['worker crashed']);
    expect(provider.isPlaying).toBe(false);

    // prepareFrame after error must not upload the dropped frame.
    expect(provider.prepareFrame(16)).toEqual({ updated: false, step: 0, stats: null });
    expect(sink.uploads).toHaveLength(0);

    // Restarting spawns a fresh worker and terminates the old one; repeating start() reuses the live worker (no leaks).
    provider.start(1);
    provider.start(2);
    provider.start(3);
    expect(workers).toHaveLength(2);
    expect(workers[0]!.terminated).toBe(true);
    expect(workers[1]!.terminated).toBe(false);

    provider.destroy();
    expect(workers[1]!.terminated).toBe(true);
  });

  it('terminates the worker immediately and clears handlers on messageerror/error, posts nothing further, and Start again uses a new worker', () => {
    const workers: FakeWorker[] = [];
    const provider = new WorkerRoam3dProvider({
      dims: SMALL_DIMS,
      createWorker: () => {
        const w = new FakeWorker();
        workers.push(w);
        return w;
      },
      uploadTarget: new RecordingUploadTarget(),
    });

    const errors: string[] = [];
    provider.onError((m) => {
      errors.push(m);
      // Mirror Roam3dSession.wireProviderErrors(), which calls setPlaying(false) on error.
      provider.setPlaying(false);
    });

    provider.setPlaying(true);
    provider.start(1);
    const w0 = workers[0]!;
    const sentBeforeErr = w0.sent.length;

    // Trigger messageerror -> worker must be terminated once right away and handlers cleared.
    w0.onmessageerror!();
    expect(errors).toEqual(['Simulation worker sent an unreadable message']);
    expect(w0.terminateCount).toBe(1);
    expect(w0.onmessage).toBeNull();
    expect(w0.onerror).toBeNull();
    expect(w0.onmessageerror).toBeNull();

    // No further control message is ever posted to the failed worker.
    provider.setPlaying(false);
    provider.setPace(60);
    provider.stepOnce();
    provider.prepareFrame(16);
    expect(w0.sent.length).toBe(sentBeforeErr);

    // Start again spawns a fresh worker without re-terminating w0.
    provider.start(2);
    expect(workers).toHaveLength(2);
    expect(w0.terminateCount).toBe(1);
    expect(w0.sent.length).toBe(sentBeforeErr);
    const w1 = workers[1]!;
    expect(w1.sent[0]!.msg).toMatchObject({ type: 'start', gen: 2, seed: 2 });

    // Same guarantee on worker `onerror`.
    const sentBeforeCrash = w1.sent.length;
    w1.onerror!({ message: 'worker script crashed' });
    expect(errors).toEqual(['Simulation worker sent an unreadable message', 'worker script crashed']);
    expect(w1.terminateCount).toBe(1);
    expect(w1.onmessage).toBeNull();
    expect(w1.onerror).toBeNull();
    expect(w1.onmessageerror).toBeNull();
    provider.setPlaying(false);
    expect(w1.sent.length).toBe(sentBeforeCrash);

    // Start again spawns a third fresh worker.
    provider.start(3);
    expect(workers).toHaveLength(3);
    expect(w1.terminateCount).toBe(1);
    expect(workers[2]!.sent[0]!.msg).toMatchObject({ type: 'start', gen: 3, seed: 3 });

    provider.destroy();
    expect(workers[2]!.terminateCount).toBe(1);
  });

  it('holds the previous uploaded step across restart until the new generation frame arrives', async () => {
    const worker = new FakeWorker();
    const sink = new RecordingUploadTarget();
    const provider = new WorkerRoam3dProvider({
      dims: SMALL_DIMS,
      createWorker: () => worker,
      uploadTarget: sink,
    });

    const s1 = provider.start(1);
    worker.emit(makeDummyFrame(SMALL_DIMS, 1, 80, {
      step: 80, liveCells: 10, bodies: 2, largestBody: 6, offFloorShare: 0.5, residual: 0,
    }));
    await s1;
    expect(provider.prepareFrame(16).step).toBe(80);

    // Restart with a new seed: until gen 2's first frame arrives, start() stays pending and
    // prepareFrame() must keep reporting step 80 (the step actually in the GPU buffers), not 0.
    let restartResolved = false;
    const s2 = Promise.resolve(provider.start(2)).then(() => { restartResolved = true; });
    await Promise.resolve();
    expect(restartResolved).toBe(false);
    expect(provider.prepareFrame(32)).toEqual({ updated: false, step: 80, stats: null });

    // Stale gen-1 frame does not resolve start() or change the step.
    worker.emit(makeDummyFrame(SMALL_DIMS, 1, 81, null));
    await Promise.resolve();
    expect(restartResolved).toBe(false);
    expect(provider.prepareFrame(48)).toEqual({ updated: false, step: 80, stats: null });

    // First gen-2 frame arrives -> start() resolves, and prepareFrame() uploads step 0 and publishes step 0.
    worker.emit(makeDummyFrame(SMALL_DIMS, 2, 0, {
      step: 0, liveCells: 8, bodies: 2, largestBody: 4, offFloorShare: 0.25, residual: 0,
    }));
    await s2;
    expect(restartResolved).toBe(true);
    const uploaded = provider.prepareFrame(64);
    expect(uploaded.updated).toBe(true);
    expect(uploaded.step).toBe(0);
    expect(uploaded.stats?.step).toBe(0);
    expect(sink.uploads[sink.uploads.length - 1]).toEqual({ cellsFirst: 0, floorFirst: 0, waterFirst: 0 });

    provider.destroy();
  });

  it('refuses setPlaying(true) after terminal worker failure until start() spawns a new worker', () => {
    const workers: FakeWorker[] = [];
    const provider = new WorkerRoam3dProvider({
      dims: SMALL_DIMS,
      createWorker: () => {
        const w = new FakeWorker();
        workers.push(w);
        return w;
      },
      uploadTarget: new RecordingUploadTarget(),
    });

    provider.setPlaying(true);
    provider.start(1);
    workers[0]!.onmessageerror!();
    expect(provider.isPlaying).toBe(false);

    // Attempting to resume on a dead worker must not flip playing back to true.
    provider.setPlaying(true);
    expect(provider.isPlaying).toBe(false);

    // Starting again spawns a live worker and re-enables playback.
    provider.start(2);
    provider.setPlaying(true);
    expect(provider.isPlaying).toBe(true);
    expect(workers).toHaveLength(2);
    provider.destroy();
  });
});

describe('softroam3d KernelWorkerController end-to-end with real kernel', () => {
  it('reuses recycled ArrayBuffers with zero steady-state allocations, gates in-flight frames, and keeps residual 0', () => {
    let clockMs = 0;
    const timerBox: { fn: (() => void) | null } = { fn: null };
    const fireTimer = () => {
      const fn = timerBox.fn;
      timerBox.fn = null;
      fn?.();
    };
    const sink = new RecordingUploadTarget();
    let controller!: KernelWorkerController;
    const outboundFrames: Extract<WorkerToMain, { type: 'frame' }>[] = [];

    const bridge: WorkerLike = {
      onmessage: null,
      onerror: null,
      onmessageerror: null,
      postMessage(msg) {
        controller.handleMessage(msg);
      },
      terminate() {
        controller.destroy();
      },
    };

    controller = new KernelWorkerController({
      now: () => clockMs,
      setTimer: (fn) => {
        timerBox.fn = fn;
        return 1;
      },
      clearTimer: () => {
        timerBox.fn = null;
      },
      configForSeed: (seed) => ({
        ...defaultRoam3dConfig(),
        ...SMALL_GEOM,
        matter: 40_000,
        patchFood: 400,
        startPatches: 6,
        seed,
      }),
      censusIntervalMs: 250,
      maxSliceMs: 100,
      post: (msg) => {
        if (msg.type === 'frame') outboundFrames.push(msg);
        bridge.onmessage?.({ data: msg });
      },
    });

    const provider = new WorkerRoam3dProvider({
      dims: SMALL_DIMS,
      createWorker: () => bridge,
      uploadTarget: sink,
    });

    provider.setPace(30);
    provider.setPlaying(true);
    provider.start(1);

    // Frame 0 arrives immediately with initial census and residual 0.
    expect(outboundFrames).toHaveLength(1);
    const firstCellsBuf = outboundFrames[0]!.cells;
    const firstFloorBuf = outboundFrames[0]!.floorFood;
    const firstWaterBuf = outboundFrames[0]!.waterFood;

    const frame0 = provider.prepareFrame(clockMs);
    expect(frame0.updated).toBe(true);
    expect(frame0.step).toBe(0);
    expect(frame0.stats).not.toBeNull();
    expect(frame0.stats!.liveCells).toBeGreaterThan(0);
    expect(frame0.stats!.residual).toBe(0);
    expect(controller.allocCount).toBe(1);
    expect(controller.censusCount).toBe(1);

    // Advance 6 slices (~33.3ms each => ~1 step per slice) without letting census fire every step.
    for (let i = 1; i <= 6; i++) {
      clockMs += 34;
      fireTimer();
      const st = provider.prepareFrame(clockMs);
      expect(st.updated).toBe(true);
      expect(st.step).toBe(i);
      // Census cadence is 250ms, so intermediate frames skip census.
      expect(st.stats).toBeNull();
    }

    // Zero additional buffer allocations: every frame reused the exact original ArrayBuffer triplet!
    expect(controller.allocCount).toBe(1);
    expect(controller.censusCount).toBe(1);
    for (const f of outboundFrames) {
      expect(f.cells).toBe(firstCellsBuf);
      expect(f.floorFood).toBe(firstFloorBuf);
      expect(f.waterFood).toBe(firstWaterBuf);
    }

    // Cross the 250ms census interval -> census fires once more with residual 0.
    clockMs += 60;
    fireTimer();
    const censusFrame = provider.prepareFrame(clockMs);
    expect(censusFrame.updated).toBe(true);
    expect(censusFrame.stats).not.toBeNull();
    expect(censusFrame.stats!.residual).toBe(0);
    expect(controller.censusCount).toBe(2);

    // In-flight gating: run 3 slices WITHOUT calling prepareFrame() (main thread busy).
    // Worker should post at most 1 frame while stepping ahead, never queuing 3 frames!
    const framesBeforeBusy = outboundFrames.length;
    for (let i = 0; i < 3; i++) {
      clockMs += 34;
      fireTimer();
    }
    expect(outboundFrames.length - framesBeforeBusy).toBe(1);

    // Once main thread consumes that frame and recycles, worker immediately sends the latest step.
    const afterBusy = provider.prepareFrame(clockMs);
    expect(afterBusy.updated).toBe(true);
    const catchup = provider.prepareFrame(clockMs);
    expect(catchup.updated).toBe(true);
    expect(catchup.step).toBeGreaterThan(afterBusy.step);

    // Pause, then One step advances by exactly 1 with fresh census and residual 0.
    provider.setPlaying(false);
    provider.prepareFrame(clockMs);
    const pausedStep = catchup.step;
    provider.stepOnce();
    const stepped = provider.prepareFrame(clockMs);
    expect(stepped.updated).toBe(true);
    expect(stepped.step).toBe(pausedStep + 1);
    expect(stepped.stats?.residual).toBe(0);

    provider.destroy();
  });

  it('stops the worker stepping timer immediately on messageerror without needing a setPlaying(false) message', () => {
    let clockMs = 0;
    const timerBox: { fn: (() => void) | null } = { fn: null };
    let controller!: KernelWorkerController;
    const bridge: WorkerLike = {
      onmessage: null,
      onerror: null,
      onmessageerror: null,
      postMessage(msg) {
        controller.handleMessage(msg);
      },
      terminate() {
        controller.destroy();
      },
    };
    controller = new KernelWorkerController({
      now: () => clockMs,
      setTimer: (fn) => {
        timerBox.fn = fn;
        return 1;
      },
      clearTimer: () => {
        timerBox.fn = null;
      },
      configForSeed: (seed) => ({
        ...defaultRoam3dConfig(),
        ...SMALL_GEOM,
        matter: 40_000,
        patchFood: 400,
        startPatches: 6,
        seed,
      }),
      post: (msg) => {
        bridge.onmessage?.({ data: msg });
      },
    });

    const provider = new WorkerRoam3dProvider({
      dims: SMALL_DIMS,
      createWorker: () => bridge,
      uploadTarget: new RecordingUploadTarget(),
    });
    provider.onError(() => provider.setPlaying(false));
    provider.setPace(30);
    provider.setPlaying(true);
    provider.start(1);
    expect(timerBox.fn).not.toBeNull();

    // Unreadable message terminates the worker right away, cancelling its stepping timer.
    bridge.onmessageerror!();
    expect(timerBox.fn).toBeNull();
    provider.destroy();
  });

  it('starts the new pace at the time of setPace instead of charging prior elapsed time at the new rate', () => {
    let clockMs = 1000;
    const timerBox: { fn: (() => void) | null } = { fn: null };
    const fireTimer = () => {
      const fn = timerBox.fn;
      timerBox.fn = null;
      fn?.();
    };
    const frames: Extract<WorkerToMain, { type: 'frame' }>[] = [];

    const controller = new KernelWorkerController({
      now: () => clockMs,
      setTimer: (fn) => {
        timerBox.fn = fn;
        return 1;
      },
      clearTimer: () => {
        timerBox.fn = null;
      },
      configForSeed: (seed) => ({
        ...defaultRoam3dConfig(),
        ...SMALL_GEOM,
        matter: 40_000,
        patchFood: 400,
        startPatches: 6,
        seed,
      }),
      maxSliceMs: 100,
      post: (msg) => {
        if (msg.type === 'frame') {
          frames.push(msg);
          controller.handleMessage({
            type: 'recycle',
            gen: msg.gen,
            cells: msg.cells,
            floorFood: msg.floorFood,
            waterFood: msg.waterFood,
          });
        }
      },
    });

    controller.handleMessage({ type: 'start', gen: 1, seed: 1, playing: true, pace: 30 });
    expect(frames[frames.length - 1]!.step).toBe(0);

    // Steady pace: 34 ms at 30 steps/s -> 1 step.
    clockMs += 34;
    fireTimer();
    expect(frames[frames.length - 1]!.step).toBe(1);

    // 15 ms elapse at 30 steps/s, then pace changes to 240 steps/s.
    // Immediate slice at the moment of the pace change must advance 0 steps (not 3!).
    clockMs += 15;
    controller.handleMessage({ type: 'setPace', gen: 1, pace: 240 });
    fireTimer();
    expect(frames[frames.length - 1]!.step).toBe(1);

    // 5 ms at the new 240 steps/s pace -> floor(0.005 * 240) = 1 step.
    clockMs += 5;
    fireTimer();
    expect(frames[frames.length - 1]!.step).toBe(2);

    controller.destroy();
  });
});

describe('softroam3d worker worlds', () => {
  it('founds the preset a start names (tank by default, exactly as before) and sizes waterFood by fieldCount', () => {
    const frames: Extract<WorkerToMain, { type: 'frame' }>[] = [];
    const controller = new KernelWorkerController({
      now: () => 0,
      setTimer: () => 1,
      clearTimer: () => {},
      post: (msg) => { if (msg.type === 'frame') frames.push(msg); },
    });

    controller.handleMessage({ type: 'start', gen: 1, seed: 1, playing: false, pace: 30 });
    const tank = roam3dDims(defaultRoam3dConfig());
    expect(frames[0]!.waterFood.byteLength).toBe(tank.fieldCount * 4);
    expect(frames[0]!.stats!.liveCells).toBe(foundRoam3d(defaultRoam3dConfig()).census().cells);

    controller.handleMessage({ type: 'start', gen: 2, seed: 1, playing: false, pace: 30, world: 'cube256' });
    const cube = roam3dDims(roam3dConfigForWorld('cube256'));
    const f = frames[frames.length - 1]!;
    expect(cube.fieldCount).toBe(64 * 64 * 64);
    expect(cube.fieldCount).not.toBe(cube.coarseCount);
    expect(f.gen).toBe(2);
    expect(f.waterFood.byteLength).toBe(cube.fieldCount * 4);
    expect(f.floorFood.byteLength).toBe(cube.floorCount * 4);
    expect(f.cells.byteLength).toBe(cube.cap * R3_RENDER_STRIDE * 4);
    // The preset's 2,560 founders, not foundRoam3d's area default.
    expect(f.stats!.liveCells).toBe(foundRoam3dWorld('cube256', 1).census().cells);
    controller.destroy();
  });

  it('checks a digest on the world the verify request names', () => {
    const results: Extract<WorkerToMain, { type: 'verifyDigestResult' }>[] = [];
    const controller = new KernelWorkerController({
      post: (msg) => { if (msg.type === 'verifyDigestResult') results.push(msg); },
    });
    controller.handleMessage({ type: 'verifyDigest', gen: 5, seed: 3, steps: 1, world: 'cube128' });
    const w = foundRoam3dWorld('cube128', 3);
    w.advance(1);
    expect(results[0]!.digest).toBe(w.digest());
    controller.handleMessage({ type: 'verifyDigest', gen: 6, seed: 3, steps: 1 });
    const t = foundRoam3d({ ...defaultRoam3dConfig(), seed: 3 });
    t.advance(1);
    expect(results[1]!.digest).toBe(t.digest());
    expect(results[1]!.digest).not.toBe(results[0]!.digest);
  });

  it('sends its world with every start and sizes its buffers to that world', async () => {
    const posted: MainToWorker[] = [];
    const worker: WorkerLike = {
      onmessage: null,
      onerror: null,
      onmessageerror: null,
      postMessage: (m) => { posted.push(m); },
      terminate: () => {},
    };
    const provider = new WorkerRoam3dProvider({
      world: 'cube512',
      createWorker: () => worker,
      uploadTarget: { uploadCells() {}, uploadFloor() {}, uploadWater() {}, destroy() {} },
    });
    expect(provider.world).toBe('cube512');
    expect(provider.dims.fieldCount).toBe(roam3dDims(roam3dConfigForWorld('cube512')).fieldCount);
    void provider.start(9);
    expect(posted[0]).toMatchObject({ type: 'start', seed: 9, world: 'cube512' });
    provider.destroy();
    const plain = new WorkerRoam3dProvider({ createWorker: () => worker });
    expect(plain.world).toBe('tank');
    expect(plain.kinds).toBe(false);
    plain.destroy();

    const hunt = new WorkerRoam3dProvider({ world: 'tank', kinds: true, createWorker: () => worker });
    expect(hunt.kinds).toBe(true);
    void hunt.start(5);
    expect(posted[1]).toMatchObject({ type: 'start', seed: 5, world: 'tank', kinds: true });
    hunt.destroy();
  });

  it('supports kinds (shells & mouths) in roam3dPageConfig and verifyDigest without altering Phase A defaults', () => {
    const plainCfg = roam3dPageConfig('tank', 3, false);
    const huntCfg = roam3dPageConfig('tank', 3, true);
    expect(plainCfg.kinds).toBeUndefined();
    expect(huntCfg).toMatchObject(ROAM3D_HUNT_OVERRIDES);

    const results: Extract<WorkerToMain, { type: 'verifyDigestResult' }>[] = [];
    const controller = new KernelWorkerController({
      post: (msg) => { if (msg.type === 'verifyDigestResult') results.push(msg); },
    });
    controller.handleMessage({ type: 'verifyDigest', gen: 1, seed: 3, steps: 2, world: 'tank', kinds: true });
    controller.handleMessage({ type: 'verifyDigest', gen: 2, seed: 3, steps: 2, world: 'tank', kinds: false });
    const wHunt = foundRoam3dPageWorld('tank', 3, true);
    wHunt.advance(2);
    const wPlain = foundRoam3dPageWorld('tank', 3, false);
    wPlain.advance(2);
    expect(results[0]!.digest).toBe(wHunt.digest());
    expect(results[1]!.digest).toBe(wPlain.digest());
    expect(results[0]!.digest).not.toBe(results[1]!.digest);
  });
});

describe('what size is worth (engulf and sheltered wear) on the page', () => {
  const WORLDS = ['tank', 'cube128', 'cube256', 'cube512'] as const;

  it('size none returns exactly the config the page always built', () => {
    for (const w of WORLDS) {
      expect(roam3dPageConfig(w, 1, false, 'none')).toEqual(roam3dConfigForWorld(w, 1));
      expect(roam3dPageConfig(w, 1, false)).toEqual(roam3dConfigForWorld(w, 1));
      expect(roam3dPageConfig(w, 1, true, 'none')).toEqual({ ...roam3dConfigForWorld(w, 1), ...ROAM3D_HUNT_OVERRIDES });
    }
  });

  it('engulf adds drain and seal and drops the hunting overrides, shelter adds only wearShelter, and all validate', () => {
    for (const w of WORLDS) {
      const base = roam3dConfigForWorld(w, 1);
      for (const kinds of [false, true]) {
        const engulf = roam3dPageConfig(w, 1, kinds, 'engulf');
        expect(engulf).toMatchObject({ drain: 1, seal: 150 });
        expect(engulf.kinds).toBeUndefined();
        expect(engulf.sight).toBeUndefined();
        expect(engulf.shellBite).toBeUndefined();
        expect(engulf.wearShelter).toBeUndefined();
        const shelter = roam3dPageConfig(w, 1, kinds, 'shelter');
        expect(shelter).toEqual({ ...(kinds ? { ...base, ...ROAM3D_HUNT_OVERRIDES } : base), wearShelter: 3 });
        const both = roam3dPageConfig(w, 1, kinds, 'both');
        expect(both).toEqual({ ...base, drain: 1, seal: 150, wearShelter: 3 });
        for (const cfg of [engulf, shelter, both]) validateRoam3dConfig(cfg);
      }
      expect(roam3dParams(roam3dPageConfig(w, 1, true, 'both'))).toMatchObject({ drain: 1, seal: 150, wearShelter: 3, kinds: 0 });
      expect(roam3dParams(roam3dPageConfig(w, 1, false, 'shelter')).wearShelter).toBe(3);
    }
  });

  it('parses the url value, case-insensitively, and defaults to both', () => {
    for (const v of ROAM3D_SIZE_RULES) {
      expect(parseRoam3dSizeRule(v)).toBe(v);
      expect(parseRoam3dSizeRule(v.toUpperCase())).toBe(v);
    }
    expect(parseRoam3dSizeRule('')).toBeNull();
    expect(parseRoam3dSizeRule('big')).toBeNull();
    expect(parseRoam3dSizeRule(null)).toBeNull();
    expect(parseRoam3dSizeRule(undefined)).toBeNull();
    expect(ROAM3D_PAGE_DEFAULT_SIZE).toBe('both');
    expect([...ROAM3D_SIZE_RULES]).toEqual(['none', 'engulf', 'shelter', 'both', 'hunt', 'climb']);
  });

  it('founds like before for none, and from the size config otherwise', () => {
    const a = foundRoam3dPageWorld('tank', 4, false, 'none');
    a.advance(5);
    const b = foundRoam3dWorld('tank', 4);
    b.advance(5);
    expect(a.digest()).toBe(b.digest());
    const s = foundRoam3dPageWorld('tank', 4, false, 'shelter');
    s.advance(5);
    const e = foundRoam3d(roam3dPageConfig('tank', 4, false, 'shelter'), { founders: 160 });
    e.advance(5);
    expect(s.digest()).toBe(e.digest());
  });

  it('the worker provider sends size only when it is not none', () => {
    const posted: MainToWorker[] = [];
    const worker: WorkerLike = {
      onmessage: null,
      onerror: null,
      onmessageerror: null,
      postMessage: (m) => { posted.push(m); },
      terminate: () => {},
    };
    const uploadTarget = { uploadCells() {}, uploadFloor() {}, uploadWater() {}, destroy() {} };
    const both = new WorkerRoam3dProvider({ world: 'tank', size: 'both', createWorker: () => worker, uploadTarget });
    expect(both.size).toBe('both');
    void both.start(5);
    expect(posted[0]).toMatchObject({ type: 'start', seed: 5, world: 'tank', size: 'both' });
    both.destroy();
    const plain = new WorkerRoam3dProvider({ world: 'tank', createWorker: () => worker, uploadTarget });
    expect(plain.size).toBe('none');
    void plain.start(5);
    expect(posted[1]).not.toHaveProperty('size');
    plain.destroy();
  });

  it('verifyDigest founds under the same size option the page runs', () => {
    const results: Extract<WorkerToMain, { type: 'verifyDigestResult' }>[] = [];
    const controller = new KernelWorkerController({
      post: (msg) => { if (msg.type === 'verifyDigestResult') results.push(msg); },
    });
    const steps = 200;
    controller.handleMessage({ type: 'verifyDigest', gen: 1, seed: 3, steps, world: 'tank', size: 'engulf' });
    controller.handleMessage({ type: 'verifyDigest', gen: 2, seed: 3, steps, world: 'tank' });
    controller.handleMessage({ type: 'verifyDigest', gen: 3, seed: 3, steps, world: 'tank', size: 'both' });
    const expectDigest = (kinds: boolean, size: 'none' | 'engulf' | 'both') => {
      const w = foundRoam3dPageWorld('tank', 3, kinds, size);
      w.advance(steps);
      return w.digest();
    };
    expect(results.map((r) => r.digest)).toEqual([
      expectDigest(false, 'engulf'),
      expectDigest(false, 'none'),
      expectDigest(false, 'both'),
    ]);
    expect(results[0]!.digest).not.toBe(results[1]!.digest);
  });
});
