/**
 * `Roam3dGpu`, `roam3dGpuNeeds`, and `requestRoam3dDevice` on recording fake devices (no GPU needed).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { defaultRoam3dConfig, foundRoam3d, roam3dConfigForWorld, roam3dDims, type Roam3dConfig } from '@bl/softroam3d-ref';
import { buildPasses, helperSelfTest, passShape, passSource, requestRoam3dDevice, Roam3dGpu, roam3dGpuNeeds, scratchLayout } from '../src/index.ts';

const cfg: Roam3dConfig = { ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, startPatches: 6 };

interface DispatchRec {
  pass: string;
  groups: [number, number, number] | 'indirect';
}
interface Log { submits: number; writes: number; dispatches: DispatchRec[]; copies: { size: number }[]; querySets: number }

const DEFAULT_LIMITS = {
  maxStorageBufferBindingSize: 128 * 1024 * 1024,
  maxBufferSize: 256 * 1024 * 1024,
  maxStorageBuffersPerShaderStage: 8,
  maxComputeWorkgroupsPerDimension: 65535,
  maxComputeWorkgroupStorageSize: 16384,
  maxComputeInvocationsPerWorkgroup: 256,
};

function fakeDevice(opts: {
  maxSubmits?: number;
  limits?: Partial<typeof DEFAULT_LIMITS>;
  features?: string[];
  censusWords?: number[];
  failMap?: boolean;
} = {}): { device: GPUDevice; log: Log; made: { label?: string; size: number; destroyed: boolean }[] } {
  const maxSubmits = opts.maxSubmits ?? 10_000;
  const log: Log = { submits: 0, writes: 0, dispatches: [], copies: [], querySets: 0 };
  const made: { label?: string; size: number; destroyed: boolean }[] = [];
  const featureSet = new Set(opts.features ?? []);
  const device = {
    limits: { ...DEFAULT_LIMITS, ...opts.limits },
    features: featureSet,
    createBuffer: (d: GPUBufferDescriptor) => {
      const rec = { label: d.label, size: d.size, destroyed: false };
      made.push(rec);
      return {
        size: d.size,
        label: d.label,
        destroy() { rec.destroyed = true; },
        mapAsync: async () => { if (opts.failMap) throw new Error('fake device: map rejected'); },
        getMappedRange: () => {
          const buf = new ArrayBuffer(d.size);
          if (d.label === 'roam3d census read' && opts.censusWords) {
            new Uint32Array(buf).set(opts.censusWords);
          } else if (d.label === 'roam3d profile read') {
            const big = new BigInt64Array(buf);
            for (let i = 0; i < big.length; i += 2) {
              big[i] = BigInt(i) * 100_000n;
              big[i + 1] = BigInt(i) * 100_000n + 250_000n; // 0.25 ms per span
            }
          }
          return buf;
        },
        unmap() {},
      };
    },
    createQuerySet: (d: GPUQuerySetDescriptor) => {
      log.querySets++;
      const rec = { label: `queryset:${d.count}`, size: d.count * 8, destroyed: false };
      made.push(rec);
      return { destroy() { rec.destroyed = true; } };
    },
    createBindGroupLayout: () => ({}),
    createPipelineLayout: () => ({}),
    createBindGroup: () => ({}),
    createShaderModule: (d: GPUShaderModuleDescriptor) => ({ label: d.label, getCompilationInfo: async () => ({ messages: [] }) }),
    createComputePipelineAsync: async (d: GPUComputePipelineDescriptor) => ({ label: d.label }),
    pushErrorScope() {},
    popErrorScope: async () => null,
    queue: {
      writeBuffer() { log.writes++; },
      submit(bufs: { rec: DispatchRec[] }[]) {
        if (++log.submits > maxSubmits) throw new Error('fake device: too many submits');
        for (const b of bufs) log.dispatches.push(...b.rec);
      },
    },
    createCommandEncoder() {
      const rec: DispatchRec[] = [];
      let pipe = '';
      return {
        beginComputePass: () => ({
          setPipeline(p: { label: string }) { pipe = p.label.replace(/^roam3d /, ''); },
          setBindGroup() {},
          dispatchWorkgroups(gx: number, gy = 1, gz = 1) { rec.push({ pass: pipe, groups: [gx, gy, gz] }); },
          dispatchWorkgroupsIndirect() { rec.push({ pass: pipe, groups: 'indirect' }); },
          end() {},
        }),
        copyBufferToBuffer(_s: unknown, _so: number, _d: unknown, _do: number, size: number) { log.copies.push({ size }); },
        resolveQuerySet() {},
        finish: () => ({ rec }),
      };
    },
  };
  return { device: device as unknown as GPUDevice, log, made };
}

beforeAll(() => {
  const g = globalThis as Record<string, unknown>;
  g.GPUBufferUsage ??= { MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, STORAGE: 128, INDIRECT: 256, QUERY_RESOLVE: 512 };
  g.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
  g.GPUMapMode ??= { READ: 1, WRITE: 2 };
});

async function loaded(opts: Parameters<typeof fakeDevice>[0] = {}) {
  const { device, log, made } = fakeDevice(opts);
  const gpu = await Roam3dGpu.create(device, cfg);
  const world = foundRoam3d(cfg);
  return { gpu, log, world, made };
}

const packs = (log: Log): number => log.dispatches.filter((d) => d.pass === 'pack').length;

describe('gpu-step-args & rootsValid', () => {
  it('refuses step counts and batch sizes that are not whole numbers in range, before submitting anything', async () => {
    const { gpu, log, world } = await loaded({ maxSubmits: 50 });
    gpu.upload(world);
    const s0 = log.submits;
    const bad: [number, number][] = [[1, 0], [2, 0.5], [-1, 1], [1.5, 1], [Number.NaN, 1], [1, Number.NaN], [1, -3], [Infinity, 1], [1, Infinity], [2 ** 53, 1]];
    for (const [n, per] of bad) expect(() => gpu.step(n, per), `step(${n}, ${per})`).toThrow(RangeError);
    expect(() => gpu.step('3' as unknown as number)).toThrow(RangeError);
    expect(log.submits).toBe(s0);
  });

  it('runs labelBodies only on the first step after upload, then skips it in steady state; each submit ends with pack', async () => {
    const { gpu, log, world } = await loaded();
    gpu.upload(world);
    const steadyPerStep = [...gpu.dispatchCounts().values()].reduce((a, b) => a + b, 0);
    const fullPerStep = [...gpu.dispatchCounts(true).values()].reduce((a, b) => a + b, 0);
    expect(fullPerStep).toBeGreaterThan(steadyPerStep);
    log.dispatches.length = 0;
    const s0 = log.submits;
    gpu.step(5, 2);
    expect(log.submits - s0).toBe(3);
    expect(packs(log)).toBe(3);
    // Only step 1 ran top-of-step labelBodies (labInit), steps 2..5 skipped it via rootsValid!
    expect(log.dispatches.filter((d) => d.pass === 'labInit').length).toBe(1);
    expect(log.dispatches.length).toBe(fullPerStep + 4 * steadyPerStep + 3 * gpu.packDispatches());
    // A subsequent step(2) still skips labelBodies until upload or runStage resets rootsValid.
    log.dispatches.length = 0;
    gpu.step(2);
    expect(log.dispatches.filter((d) => d.pass === 'labInit').length).toBe(0);
    gpu.upload(world);
    log.dispatches.length = 0;
    gpu.step(2);
    expect(log.dispatches.filter((d) => d.pass === 'labInit').length).toBe(1);
  });

  it('upload runs initScratch+pack; step(0) does nothing; renderSource repacks only after runStage', async () => {
    const { gpu, log, world } = await loaded();
    expect(() => gpu.step(0)).toThrow(/nothing uploaded/);
    gpu.upload(world);
    expect(packs(log)).toBe(1);
    expect(log.dispatches.some((d) => d.pass === 'initScratch')).toBe(true);
    const s0 = log.submits;
    gpu.step(0);
    gpu.step(0, 7);
    expect(log.submits).toBe(s0);
    gpu.renderSource();
    expect(log.submits).toBe(s0);
    expect(packs(log)).toBe(1);
    gpu.runStage('labelBodies');
    gpu.renderSource();
    expect(packs(log)).toBe(2);
    gpu.renderSource();
    expect(packs(log)).toBe(2);
  });
});

describe('dispatch-shape-coverage', () => {
  it('every direct pass is dispatched with its exact passShape grid and covers its shader bound', async () => {
    const { gpu, log, world } = await loaded();
    gpu.upload(world);
    log.dispatches.length = 0;
    gpu.step(1, 1);
    const d = roam3dDims(cfg);
    const lay = scratchLayout(d);
    const defs = new Map(buildPasses().map((p) => [p.name, p]));
    const seenDirect = new Set<string>();
    const seenIndirect = new Set<string>();
    for (const rec of log.dispatches) {
      if (rec.groups === 'indirect') {
        seenIndirect.add(rec.pass);
        continue;
      }
      const p = defs.get(rec.pass)!;
      const sh = passShape(p.size, d);
      expect(rec.groups, rec.pass).toEqual(Roam3dGpu.groups(p, d));
      const total = rec.groups[0] * rec.groups[1] * rec.groups[2] * sh.workgroupSize[0] * sh.workgroupSize[1] * sh.workgroupSize[2];
      expect(total, rec.pass).toBeGreaterThanOrEqual(sh.threads);
      if (!seenDirect.has(rec.pass) && !sh.customEntry && p.size !== 'ind64') {
        expect(passSource(p, d, lay)).toContain(`if (i >= ${sh.threads}u) { return; }`);
      }
      seenDirect.add(rec.pass);
    }
    expect(seenDirect.size).toBeGreaterThan(0);
    // Key indirect passes were emitted via dispatchWorkgroupsIndirect.
    for (const name of [
      'hashClearDirty', 'mechForces', 'upkeep', 'dieLabelFast', 'svHook',
      'divFirst', 'divFirstSet', 'divCand', 'divRival', 'divFree1', 'divSortFast', 'divBirth',
      'braceReq', 'braceGrant', 'braceWriteD',
    ]) {
      expect(seenIndirect.has(name), name).toBe(true);
    }
  });
});

describe('fast GPU census & profiling', () => {
  it('census runs GPU reduction and reads back only 32 bytes, returning largestBody and exact residual', async () => {
    // words: [step, cells, bodies, largestBody, offFloor, sumLo, sumHi, 0]
    const { gpu, log, world, made } = await loaded({ censusWords: [42, 120, 15, 24, 90, 40000, 0, 0] });
    gpu.upload(world);
    log.copies.length = 0;
    const c = await gpu.census();
    expect(log.copies).toEqual([{ size: 32 }]);
    expect(c).toEqual({
      step: 42,
      cells: 120,
      bodies: 15,
      largestBody: 24,
      offFloor: 90,
      offFloorShare: 90 / 120,
      residual: 0,
    });
    const censusBufs = made.filter((b) => b.label === 'roam3d census read');
    expect(censusBufs.length).toBe(1);
    expect(censusBufs[0].destroyed).toBe(true);
  });

  it('canProfile reflects timestamp-query feature, and profileSteps measures stages/passes and cleans up query resources', async () => {
    const noTs = await loaded();
    noTs.gpu.upload(noTs.world);
    expect(noTs.gpu.canProfile).toBe(false);
    await expect(noTs.gpu.profileSteps(1)).rejects.toThrow(/timestamp-query/);

    const withTs = await loaded({ features: ['timestamp-query'] });
    withTs.gpu.upload(withTs.world);
    expect(withTs.gpu.canProfile).toBe(true);
    const profStage = await withTs.gpu.profileSteps(2, 'stage');
    expect(profStage.steps).toBe(2);
    expect(profStage.granularity).toBe('stage');
    expect(profStage.totalMs).toBeGreaterThan(0);
    expect(profStage.entries.length).toBeGreaterThan(5);

    const profPass = await withTs.gpu.profileSteps(1, 'pass');
    expect(profPass.granularity).toBe('pass');
    expect(profPass.entries.length).toBeGreaterThan(profStage.entries.length);
    const profileRes = withTs.made.filter((b) => b.label?.includes('profile') || b.label?.startsWith('queryset:'));
    expect(profileRes.length).toBeGreaterThan(0);
    expect(profileRes.every((b) => b.destroyed)).toBe(true);
  });

  it('profileSteps invalidates render pack on unpacked batches and aborts if upload replaces the world mid-profile', async () => {
    const f = fakeDevice({ features: ['timestamp-query'] });
    const gpu = await Roam3dGpu.create(f.device, cfg);
    const world = foundRoam3d(cfg);
    gpu.upload(world);
    // 250 stage-granularity steps split into multiple 4096-query batches; first batch is unpacked.
    let intercepted = false;
    const origCreateBuffer = f.device.createBuffer.bind(f.device);
    (f.device as unknown as { createBuffer: typeof origCreateBuffer }).createBuffer = (desc) => {
      const buf = origCreateBuffer(desc);
      if (desc.label === 'roam3d profile read' && !intercepted) {
        intercepted = true;
        const origMap = buf.mapAsync.bind(buf);
        (buf as unknown as { mapAsync: typeof origMap }).mapAsync = async (mode) => {
          // While awaiting the first unpacked batch, renderSource() must repack RD (packed === false).
          const packsBefore = packs(f.log);
          gpu.renderSource();
          expect(packs(f.log)).toBe(packsBefore + 1);
          // Replacing the world mid-profile must cause profileSteps to reject rather than step the new world.
          gpu.upload(world);
          return origMap(mode);
        };
      }
      return buf;
    };
    await expect(gpu.profileSteps(250, 'stage')).rejects.toThrow(/aborted because the world was replaced/);
    expect(intercepted).toBe(true);
    gpu.destroy();
  });

  it('helperSelfTest checks maxStorageBufferBindingSize and maxBufferSize before allocating anything', async () => {
    const f = fakeDevice({ limits: { maxStorageBufferBindingSize: 128 * 1024 * 1024, maxBufferSize: 256 * 1024 * 1024 } });
    // 2,000,000 draws -> >136 MiB output buffer, exceeds 128 MiB storage binding limit even though 2D grid fits.
    await expect(helperSelfTest(f.device, 2_000_000)).rejects.toThrow(/past device limit/);
    expect(f.made.length).toBe(0);
  });
});

describe('roam3dGpuNeeds & requestRoam3dDevice', () => {
  it('checks all required limits in Roam3dGpu.create and rejects insufficient devices clearly', async () => {
    const needs = roam3dGpuNeeds(roam3dDims(cfg));
    await expect(Roam3dGpu.create(fakeDevice({ limits: { maxStorageBufferBindingSize: needs.maxStorageBufferBindingSize - 1 } }).device, cfg)).rejects.toThrow(/maxStorageBufferBindingSize/);
    await expect(Roam3dGpu.create(fakeDevice({ limits: { maxBufferSize: needs.maxBufferSize - 1 } }).device, cfg)).rejects.toThrow(/maxBufferSize/);
    await expect(Roam3dGpu.create(fakeDevice({ limits: { maxStorageBuffersPerShaderStage: 7 } }).device, cfg)).rejects.toThrow(/storage buffers per shader stage/);
    await expect(Roam3dGpu.create(fakeDevice({ limits: { maxComputeWorkgroupStorageSize: 8192 } }).device, cfg)).rejects.toThrow(/workgroup storage/);
    await expect(Roam3dGpu.create(fakeDevice({ limits: { maxComputeInvocationsPerWorkgroup: 128 } }).device, cfg)).rejects.toThrow(/invocations per workgroup/);
  });

  it('requestRoam3dDevice calls bare requestDevice() when defaults suffice, enables timestamp-query when supported, and rejects weak adapters', async () => {
    const calls: (GPUDeviceDescriptor | undefined)[] = [];
    const makeGpu = (adapterLimits: Record<string, number>, features: string[] = []): GPU => ({
      requestAdapter: async () => ({
        limits: adapterLimits,
        features: new Set(features),
        requestDevice: async (desc?: GPUDeviceDescriptor) => {
          calls.push(desc);
          return fakeDevice({ limits: adapterLimits, features }).device;
        },
      }),
    }) as unknown as GPU;

    const cube512 = roam3dDims(roam3dConfigForWorld('cube512'));
    // Defaults suffice and no timestampQuery -> bare requestDevice().
    await requestRoam3dDevice(makeGpu(DEFAULT_LIMITS), cube512);
    expect(calls.at(-1)).toBeUndefined();

    // timestampQuery requested and supported -> enables timestamp-query.
    await requestRoam3dDevice(makeGpu(DEFAULT_LIMITS, ['timestamp-query']), cube512, { timestampQuery: true });
    expect(calls.at(-1)).toEqual({ requiredFeatures: ['timestamp-query'] });

    // timestampQuery requested but NOT supported -> bare requestDevice() (no throw).
    await requestRoam3dDevice(makeGpu(DEFAULT_LIMITS, []), cube512, { timestampQuery: true });
    expect(calls.at(-1)).toBeUndefined();

    // Adapter cannot satisfy dims -> throws clear error.
    await expect(requestRoam3dDevice(makeGpu({ ...DEFAULT_LIMITS, maxStorageBufferBindingSize: 1024 * 1024 }), cube512))
      .rejects.toThrow(/maxStorageBufferBindingSize.*cannot satisfy 512x512x512/);
  });
});

describe('restore-invariants on upload', () => {
  it('refuses a world the step could not hold, before writing anything to the device', async () => {
    const { gpu, log, world } = await loaded();
    const s = world.liveSlots()[0];
    world.cells.mode[s] = 16;
    const w0 = log.writes, s0 = log.submits;
    expect(() => gpu.upload(world)).toThrow(/Roam3dGpu.upload: slot \d+ mode = 16/);
    expect(log.writes).toBe(w0);
    expect(log.submits).toBe(s0);
    world.cells.mode[s] = 0;
    world.cells.mother[s] = s;
    expect(() => gpu.upload(world)).toThrow(/mother/);
    world.cells.mother[s] = -1;
    expect(() => gpu.upload(world)).not.toThrow();
  });

  it('upload refuses a world whose step is not a u32', async () => {
    const { gpu, world } = await loaded();
    world.step = 2 ** 32;
    expect(() => gpu.upload(world)).toThrow(/step/);
    world.step = 0xffffffff;
    expect(() => gpu.upload(world)).not.toThrow();
  });
});

describe('error-scope', () => {
  interface Scoped { device: GPUDevice; depth: () => number; made: () => number; destroyed: () => number }
  function scoped(opts: { rejectPass?: string; compileErrorPass?: string; failBindGroup?: boolean; popError?: string; gatePass?: string; gate?: Promise<void>; onReject?: () => void } = {}): Scoped {
    const base = fakeDevice().device as unknown as Record<string, unknown>;
    let depth = 0, made = 0, destroyed = 0;
    const dev = {
      ...base,
      pushErrorScope() { depth++; },
      popErrorScope: async () => {
        if (depth === 0) throw new Error('fake device: pop without a push');
        depth--;
        return opts.popError ? { message: opts.popError } : null;
      },
      createBuffer: (d: GPUBufferDescriptor) => { made++; return { size: d.size, label: d.label, destroy() { destroyed++; } }; },
      createShaderModule: (d: GPUShaderModuleDescriptor) => ({
        label: d.label,
        getCompilationInfo: async () => ({ messages: d.label === `roam3d ${opts.compileErrorPass}` ? [{ type: 'error', lineNum: 1, linePos: 1, message: 'bad' }] : [] }),
      }),
      createComputePipelineAsync: async (d: GPUComputePipelineDescriptor) => {
        await new Promise((r) => setTimeout(r, 0));
        if (d.label === `roam3d ${opts.gatePass}`) await opts.gate;
        if (d.label === `roam3d ${opts.rejectPass}`) { opts.onReject?.(); throw new Error('pipeline rejected'); }
        return { label: d.label };
      },
      createBindGroup: () => { if (opts.failBindGroup) throw new Error('bind group refused'); return {}; },
    };
    return { device: dev as unknown as GPUDevice, depth: () => depth, made: () => made, destroyed: () => destroyed };
  }

  it('a rejected pipeline: create rejects naming the pass, after every job settled, with the scope popped', async () => {
    const f = scoped({ rejectPass: 'svHook' });
    await expect(Roam3dGpu.create(f.device, cfg)).rejects.toThrow(/pass svHook: pipeline rejected/);
    expect(f.depth()).toBe(0);
    expect(f.made()).toBe(f.destroyed());
  });

  it('a rejected pipeline: create stays pending until a later, still-running job settles', async () => {
    let open!: () => void;
    const gate = new Promise<void>((r) => { open = r; });
    let rejected = false;
    const last = buildPasses().at(-1)!.name;
    expect(last).not.toBe('svHook');
    const f = scoped({ rejectPass: 'svHook', gatePass: last, gate, onReject: () => { rejected = true; } });
    let settled = false;
    const run = Roam3dGpu.create(f.device, cfg).finally(() => { settled = true; });
    run.catch(() => {});
    for (let k = 0; k < 20 && !rejected; k++) await new Promise((r) => setTimeout(r, 0));
    expect(rejected).toBe(true);
    for (let k = 0; k < 5; k++) await new Promise((r) => setTimeout(r, 0));
    expect(settled).toBe(false);
    expect(f.depth()).toBe(1);
    open();
    await expect(run).rejects.toThrow(/pass svHook: pipeline rejected/);
    expect(f.depth()).toBe(0);
    expect(f.made()).toBe(f.destroyed());
  });

  it('a shader that does not compile: the same', async () => {
    const f = scoped({ compileErrorPass: 'mechForces' });
    await expect(Roam3dGpu.create(f.device, cfg)).rejects.toThrow(/pass mechForces does not compile/);
    expect(f.depth()).toBe(0);
  });

  it('a failure after the buffers exist destroys every buffer made and pops the scope', async () => {
    const f = scoped({ failBindGroup: true });
    await expect(Roam3dGpu.create(f.device, cfg)).rejects.toThrow(/bind group refused/);
    expect(f.depth()).toBe(0);
    expect(f.made()).toBeGreaterThan(0);
    expect(f.destroyed()).toBe(f.made());
  });

  it('a validation error the scope caught: create rejects with it and destroys what it made', async () => {
    const f = scoped({ popError: 'invalid usage' });
    await expect(Roam3dGpu.create(f.device, cfg)).rejects.toThrow(/Roam3dGpu: invalid usage/);
    expect(f.depth()).toBe(0);
    expect(f.destroyed()).toBe(f.made());
  });

  it('success: the scope is popped and nothing is destroyed', async () => {
    const f = scoped();
    const gpu = await Roam3dGpu.create(f.device, cfg);
    expect(f.depth()).toBe(0);
    expect(f.destroyed()).toBe(0);
    gpu.destroy();
    expect(f.destroyed()).toBe(f.made());
  });
});
