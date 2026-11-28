/**
 * Regression tests for the code review of PR #191 ("cr-core", 2026-11-28), GPU side, on recording fake devices (no GPU
 * needed). Each block names the review thread it covers; those marked were written to fail at 8adedb89.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { CELL_FIELDS, defaultRoam3dConfig, foundRoam3d, R3_RENDER_STRIDE, roam3dDims, type Roam3dConfig } from '@bl/softroam3d-ref';
import { buildPasses, helperSelfTest, passSource, Roam3dGpu, scratchLayout } from '../src/index.ts';

const cfg: Roam3dConfig = { ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, startPatches: 6 };

beforeAll(() => {
  const g = globalThis as Record<string, unknown>;
  g.GPUBufferUsage ??= { MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, STORAGE: 128, INDIRECT: 256, QUERY_RESOLVE: 512 };
  g.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
  g.GPUMapMode ??= { READ: 1, WRITE: 2 };
});

interface Fake {
  device: GPUDevice;
  made: { size: number; usage: number; destroyed: boolean }[];
  modules: string[];
  dispatches: number[];
}

/**
 * A device that compiles nothing and runs nothing, whose buffers can be mapped (to zeros). `failMap` makes every map
 * reject; `onPipeline` runs inside each createComputePipelineAsync; `limits` adds to the default limits. With `pattern`,
 * a mapped buffer reads i32 word i as i, and `unmap` overwrites that same range with -1 (standing in for the range
 * becoming unreadable), so anything still referring to it after unmap shows -1.
 */
function fake(opts: { failMap?: boolean; onPipeline?: () => void; limits?: Record<string, number>; pattern?: boolean } = {}): Fake {
  const made: Fake['made'] = [];
  const modules: string[] = [];
  const dispatches: number[] = [];
  const device = {
    limits: { maxStorageBufferBindingSize: 1 << 30, maxStorageBuffersPerShaderStage: 8, ...opts.limits },
    createBuffer: (d: GPUBufferDescriptor) => {
      const rec = { size: d.size, usage: d.usage, destroyed: false };
      made.push(rec);
      let range: ArrayBuffer | null = null;
      return {
        size: d.size,
        destroy() { rec.destroyed = true; },
        mapAsync: async () => { if (opts.failMap) throw new Error('fake device: map rejected'); },
        getMappedRange: () => {
          if (!opts.pattern) return new ArrayBuffer(d.size);
          range ??= new ArrayBuffer(d.size);
          const w = new Int32Array(range);
          for (let i = 0; i < w.length; i++) w[i] = i;
          return range;
        },
        unmap() { if (range) new Int32Array(range).fill(-1); },
      };
    },
    createBindGroupLayout: () => ({}),
    createPipelineLayout: () => ({}),
    createBindGroup: () => ({}),
    createShaderModule: (d: GPUShaderModuleDescriptor) => { modules.push(d.code); return { label: d.label, getCompilationInfo: async () => ({ messages: [] }) }; },
    createComputePipelineAsync: async (d: GPUComputePipelineDescriptor) => {
      await new Promise((r) => setTimeout(r, 0));
      opts.onPipeline?.();
      return { label: d.label, getBindGroupLayout: () => ({}) };
    },
    pushErrorScope() {},
    popErrorScope: async () => null,
    queue: { writeBuffer() {}, submit() {} },
    createCommandEncoder: () => ({
      beginComputePass: () => ({ setPipeline() {}, setBindGroup() {}, dispatchWorkgroups(n: number) { dispatches.push(n); }, end() {} }),
      copyBufferToBuffer() {},
      finish: () => ({}),
    }),
  };
  return { device: device as unknown as GPUDevice, made, modules, dispatches };
}

const mapped = (f: Fake) => f.made.filter((b) => (b.usage & GPUBufferUsage.MAP_READ) !== 0);

describe('create works from one copy of the config (thread 9)', () => {
  it('a caller changing its config while compilation is pending cannot split the pipelines from the instance', async () => {
    const mine: Roam3dConfig = { ...cfg };
    // At 8adedb89 the constructor read the caller's object after the awaits: cap 2048 there, 1024 in every shader.
    const f = fake({ onPipeline: () => { mine.cap = 2048; } });
    const gpu = await Roam3dGpu.create(f.device, mine);
    expect(mine.cap).toBe(2048);
    expect(gpu.cfg.cap).toBe(1024);
    expect(gpu.dims.cap).toBe(1024);
    expect(f.modules.length).toBe(buildPasses().length);
    for (const code of f.modules) expect(code).toContain('const CAP: u32 = 1024u;');
    gpu.destroy();
  });
});

describe('readback destroys its staging buffer on every path (thread 10)', () => {
  it('a rejected map: readback rejects and the staging buffer is destroyed', async () => {
    const f = fake({ failMap: true });
    const gpu = await Roam3dGpu.create(f.device, cfg);
    gpu.upload(foundRoam3d(cfg));
    await expect(gpu.readback()).rejects.toThrow(/map rejected/);
    const st = mapped(f);
    expect(st.length).toBe(1);
    // At 8adedb89 the rejection left it alive, and `destroy()` could not reach it.
    expect(st[0].destroyed).toBe(true);
    gpu.destroy();
  });

  it('success: copied arrays come back and the staging buffer is destroyed', async () => {
    const f = fake();
    const gpu = await Roam3dGpu.create(f.device, cfg);
    gpu.upload(foundRoam3d(cfg));
    const s = await gpu.readback();
    expect(s.cells.alive.length).toBe(roam3dDims(cfg).cap);
    expect(s.step).toBe(0);
    expect(mapped(f).every((b) => b.destroyed)).toBe(true);
    gpu.destroy();
  });

  it('the cell fields are read through a view of the mapped range, and still come back as copies (thread 42)', async () => {
    // The cells region starts the staging buffer: field i, slot s is word i cap + s. Each returned field must hold those
    // words after unmap has overwritten the range, so it is a copy, not a view of the staging buffer.
    const f = fake({ pattern: true });
    const gpu = await Roam3dGpu.create(f.device, cfg);
    gpu.upload(foundRoam3d(cfg));
    const s = await gpu.readback();
    const cap = roam3dDims(cfg).cap;
    CELL_FIELDS.forEach((name, i) => {
      const a = (s.cells as unknown as Record<string, Int32Array>)[name];
      expect(a.length).toBe(cap);
      expect(a.byteLength).toBe(a.buffer.byteLength);
      for (const slot of [0, 1, cap - 1]) expect(a[slot]).toBe(i * cap + slot);
    });
    const nC = CELL_FIELDS.length * cap * 4;
    const floorAt = ((nC + 255) & ~255) / 4;
    expect(s.fields.floorFood[0]).toBe(floorAt);
    const st = mapped(f);
    expect(st.length).toBe(1);
    expect(st[0].destroyed).toBe(true);
    gpu.destroy();
  });
});

describe('the pack pass takes its stride from R3_RENDER_STRIDE (thread 11)', () => {
  it('the slot offset and the dead-slot clear use the shared stride, and the body writes exactly that many words', () => {
    const d = roam3dDims(cfg);
    const pack = buildPasses().find((p) => p.name === 'pack')!;
    expect(pack.body).toContain(`let o = i * ${R3_RENDER_STRIDE}u;`);
    expect(pack.body).toContain(`k < ${R3_RENDER_STRIDE}u;`);
    const words = new Set<number>();
    for (const m of pack.body.matchAll(/RD\[o(?: \+ (\d+)u)?\] =/g)) words.add(m[1] === undefined ? 0 : Number(m[1]));
    expect([...words].sort((a, b) => a - b)).toEqual(Array.from({ length: R3_RENDER_STRIDE }, (_, k) => k));
    expect(passSource(pack, d, scratchLayout(d))).toContain(`i * ${R3_RENDER_STRIDE}u`);
  });
});

describe('helperSelfTest checks its draw count and cleans up (threads 12, 13)', () => {
  it('refuses a draw count that is not a whole number >= 0, or that needs more workgroups than the device has, before making anything', async () => {
    const f = fake({ limits: { maxComputeWorkgroupsPerDimension: 65535 } });
    for (const bad of [Infinity, Number.NaN, 1.5, -1]) await expect(helperSelfTest(f.device, bad), String(bad)).rejects.toThrow(RangeError);
    // 300,000 draws need 79,829 workgroups (65,741 before the three unitQ14 checks of rule version 2; the review's case: at
    // 8adedb89 this was allocated and then dispatched).
    await expect(helperSelfTest(f.device, 300000)).rejects.toThrow(/79829 workgroups, past maxComputeWorkgroupsPerDimension 65535/);
    expect(f.modules.length).toBe(0);
    expect(f.made.length).toBe(0);
  });

  it('the default draw count fits, dispatches its workgroups, and destroys every buffer it made', async () => {
    const f = fake({ limits: { maxComputeWorkgroupsPerDimension: 65535 } });
    const r = await helperSelfTest(f.device);
    // 17 helper results for each of 529 edge triples and 4,096 draws (14 before rule version 2 added unitQ14's three).
    expect(r.checked).toBe(78625);
    expect(f.dispatches).toEqual([Math.ceil(78625 / 64)]);
    expect(f.made.length).toBe(4);
    expect(f.made.every((b) => b.destroyed)).toBe(true);
  });

  it('a rejected map: the self-test rejects and every buffer it made is destroyed', async () => {
    const f = fake({ failMap: true });
    await expect(helperSelfTest(f.device, 16)).rejects.toThrow(/map rejected/);
    expect(f.made.length).toBe(4);
    // At 8adedb89 all four were left alive.
    expect(f.made.every((b) => b.destroyed)).toBe(true);
  });
});
