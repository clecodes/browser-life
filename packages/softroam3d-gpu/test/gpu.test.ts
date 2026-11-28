/**
 * `Roam3dGpu` on a fake device that records every submit and dispatch (no GPU needed): the step arguments (finding
 * `gpu-step-args`), the render pack after `upload` and `step(0)`, the workgroups each pass is really dispatched with
 * (finding `brace-dispatch-test`), and `upload` refusing a state before it writes anything (`restore-invariants`).
 * At 35d54d22, `step(1, 0)` looped forever, `step(2, 0.5)` ran 4 steps, and `upload; step(0)` marked a never-packed
 * render buffer current.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { defaultRoam3dConfig, foundRoam3d, roam3dDims, type Roam3dConfig } from '@bl/softroam3d-ref';
import { buildPasses, passShape, passSource, Roam3dGpu, scratchLayout } from '../src/index.ts';

const cfg: Roam3dConfig = { ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, startPatches: 6 };

interface Log { submits: number; writes: number; dispatches: [pass: string, groups: number][] }

/** A device that compiles nothing and runs nothing; it records what would run. `submit` throws past `maxSubmits`. */
function fakeDevice(maxSubmits = 10_000): { device: GPUDevice; log: Log } {
  const log: Log = { submits: 0, writes: 0, dispatches: [] };
  const device = {
    limits: { maxStorageBufferBindingSize: 1 << 30, maxStorageBuffersPerShaderStage: 8 },
    createBuffer: (d: GPUBufferDescriptor) => ({ size: d.size, label: d.label, destroy() {} }),
    createBindGroupLayout: () => ({}),
    createPipelineLayout: () => ({}),
    createBindGroup: () => ({}),
    createShaderModule: (d: GPUShaderModuleDescriptor) => ({ label: d.label, getCompilationInfo: async () => ({ messages: [] }) }),
    createComputePipelineAsync: async (d: GPUComputePipelineDescriptor) => ({ label: d.label }),
    pushErrorScope() {},
    popErrorScope: async () => null,
    queue: {
      writeBuffer() { log.writes++; },
      submit(bufs: { rec: [string, number][] }[]) {
        if (++log.submits > maxSubmits) throw new Error('fake device: too many submits');
        for (const b of bufs) log.dispatches.push(...b.rec);
      },
    },
    createCommandEncoder() {
      const rec: [string, number][] = [];
      let pipe = '';
      return {
        beginComputePass: () => ({
          setPipeline(p: { label: string }) { pipe = p.label.replace(/^roam3d /, ''); },
          setBindGroup() {},
          dispatchWorkgroups(n: number) { rec.push([pipe, n]); },
          end() {},
        }),
        finish: () => ({ rec }),
      };
    },
  };
  return { device: device as unknown as GPUDevice, log };
}

beforeAll(() => {
  const g = globalThis as Record<string, unknown>;
  g.GPUBufferUsage ??= { MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, STORAGE: 128, INDIRECT: 256, QUERY_RESOLVE: 512 };
  g.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
  g.GPUMapMode ??= { READ: 1, WRITE: 2 };
});

async function loaded(maxSubmits?: number) {
  const { device, log } = fakeDevice(maxSubmits);
  const gpu = await Roam3dGpu.create(device, cfg);
  const world = foundRoam3d(cfg);
  return { gpu, log, world };
}

const packs = (log: Log): number => log.dispatches.filter(([p]) => p === 'pack').length;

describe('gpu-step-args', () => {
  it('refuses step counts and batch sizes that are not whole numbers in range, before submitting anything', async () => {
    const { gpu, log, world } = await loaded(50);
    gpu.upload(world);
    const s0 = log.submits;
    const bad: [number, number][] = [[1, 0], [2, 0.5], [-1, 1], [1.5, 1], [Number.NaN, 1], [1, Number.NaN], [1, -3], [Infinity, 1], [1, Infinity], [2 ** 53, 1]];
    for (const [n, per] of bad) expect(() => gpu.step(n, per), `step(${n}, ${per})`).toThrow(RangeError);
    expect(() => gpu.step('3' as unknown as number)).toThrow(RangeError);
    expect(log.submits).toBe(s0);
  });

  it('runs exactly n steps, perSubmit at a time, each submit ending in one render pack', async () => {
    const { gpu, log, world } = await loaded();
    gpu.upload(world);
    const perStep = [...gpu.dispatchCounts().values()].reduce((a, b) => a + b, 0);
    const labelsPerStep = gpu.dispatchCounts().get('labInit')!;
    log.dispatches.length = 0;
    const s0 = log.submits;
    gpu.step(5, 2);
    expect(log.submits - s0).toBe(3);
    expect(packs(log)).toBe(3);
    expect(log.dispatches.filter(([p]) => p === 'labInit').length).toBe(5 * labelsPerStep);
    expect(log.dispatches.length).toBe(5 * perStep + 3 * gpu.packDispatches());
  });

  it('upload packs the render buffer; step(0) does nothing; renderSource repacks only after runStage', async () => {
    const { gpu, log, world } = await loaded();
    expect(() => gpu.step(0)).toThrow(/nothing uploaded/);
    gpu.upload(world);
    expect(packs(log)).toBe(1);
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

describe('brace-dispatch-test', () => {
  it('every pass is dispatched with enough workgroups to cover its shader bound; brace requests get 4 per cell', async () => {
    const { gpu, log, world } = await loaded();
    gpu.upload(world);
    log.dispatches.length = 0;
    gpu.step(1, 1);
    const d = roam3dDims(cfg);
    const lay = scratchLayout(d);
    const defs = new Map(buildPasses().map((p) => [p.name, p]));
    const groupsOf = new Map(log.dispatches);
    for (const [name, groups] of groupsOf) {
      const p = defs.get(name)!;
      const sh = passShape(p.size, d);
      expect(groups, name).toBe(Roam3dGpu.groups(p, d));
      expect(groups * sh.workgroupSize, name).toBeGreaterThanOrEqual(sh.threads);
      // The shader's own bound is the same number (a 'scan' walks its count itself).
      if (p.size !== 'scan') expect(passSource(p, d, lay)).toContain(`if (i >= ${sh.threads}u) { return; }`);
    }
    const reqLen = lay.off.reqP - lay.off.reqD;
    expect(reqLen).toBe(4 * d.cap);
    for (const name of ['braceGrant', 'braceWrite']) {
      expect(groupsOf.get(name)! * 64, name).toBeGreaterThanOrEqual(reqLen);
    }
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
});

/**
 * Finding `error-scope` (third review, 2026-11-28): at 1f45c7b6 a rejected createComputePipelineAsync left `create`
 * through Promise.all before popErrorScope, so the device kept a validation scope open; the page then fell back to the
 * CPU worker on the same device, and later renderer validation errors vanished into that abandoned scope.
 */
describe('error-scope', () => {
  interface Scoped { device: GPUDevice; depth: () => number; made: () => number; destroyed: () => number }
  /** The fake device, with a scope-depth counter, buffer tracking, and failures injected by pass name or at a call. */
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
        // Let other jobs get going first, so one rejecting early is not the last to settle.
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
    const f = scoped({ rejectPass: 'labHook' });
    await expect(Roam3dGpu.create(f.device, cfg)).rejects.toThrow(/pass labHook: pipeline rejected/);
    expect(f.depth()).toBe(0);
    expect(f.made()).toBe(f.destroyed());
  });

  it('a rejected pipeline: create stays pending until a later, still-running job settles (thread 14)', async () => {
    // The last pass's pipeline is held on a gate the test opens. A create that gave up on the first rejection (and popped
    // the scope in a catch) would settle while that job still ran; this one must wait for it.
    let open!: () => void;
    const gate = new Promise<void>((r) => { open = r; });
    let rejected = false;
    const last = buildPasses().at(-1)!.name;
    expect(last).not.toBe('labHook');
    const f = scoped({ rejectPass: 'labHook', gatePass: last, gate, onReject: () => { rejected = true; } });
    let settled = false;
    const run = Roam3dGpu.create(f.device, cfg).finally(() => { settled = true; });
    run.catch(() => {});
    for (let k = 0; k < 20 && !rejected; k++) await new Promise((r) => setTimeout(r, 0));
    expect(rejected).toBe(true);
    for (let k = 0; k < 5; k++) await new Promise((r) => setTimeout(r, 0));
    expect(settled).toBe(false);
    expect(f.depth()).toBe(1);
    open();
    await expect(run).rejects.toThrow(/pass labHook: pipeline rejected/);
    expect(f.depth()).toBe(0);
    expect(f.made()).toBe(f.destroyed());
  });

  it('a shader that does not compile: the same', async () => {
    const f = scoped({ compileErrorPass: 'mechPairs' });
    await expect(Roam3dGpu.create(f.device, cfg)).rejects.toThrow(/pass mechPairs does not compile/);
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

  it('upload refuses a world whose step is not a u32 (the kernel keeps it one; the twins would read it differently)', async () => {
    const { gpu, world } = await loaded();
    world.step = 2 ** 32;
    expect(() => gpu.upload(world)).toThrow(/step/);
    world.step = 0xffffffff;
    expect(() => gpu.upload(world)).not.toThrow();
  });
});
