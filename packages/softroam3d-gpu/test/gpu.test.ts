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
