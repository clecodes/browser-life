import { describe, expect, it } from 'vitest';
import { R3_NONE, R3_RENDER_STRIDE, R3_U, roam3dDims, type Roam3dRenderSource } from '@bl/softroam3d-ref';
import { mat4Mul } from '../src/volume3d/camera.ts';
import {
  projectWorldPoint,
  ROAM3D_DIST_MAX,
  ROAM3D_DIST_MIN,
  ROAM3D_PITCH_MAX,
  ROAM3D_PITCH_MIN,
  ROAM3D_PRESETS,
  Roam3dCamera,
  roam3dExtent,
  shouldSkipBondWrap,
} from '../src/softroam3d/camera.ts';
import { createDemoProvider } from '../src/softroam3d/demo.ts';
import {
  createRoam3dRenderer,
  raymarchStepLength,
  ROAM3D_BINDINGS,
  ROAM3D_FLOOR_FOOD_SCALE,
  ROAM3D_MAX_RAY_STEPS,
  ROAM3D_SHADERS,
  ROAM3D_STORE_SCALE,
  ROAM3D_WATER_FOOD_SCALE,
} from '../src/softroam3d/render.ts';

describe('softroam3d camera math', () => {
  const dims = roam3dDims({ size: 128, height: 32, cap: 4096 });

  it('clamps orbit pitch and zoom distance and resets cleanly', () => {
    const cam = new Roam3dCamera('oblique', dims);
    cam.orbit(2.5, 10);
    expect(cam.pitch).toBe(ROAM3D_PITCH_MAX);
    cam.orbit(-1.0, -20);
    expect(cam.pitch).toBe(ROAM3D_PITCH_MIN);

    cam.zoom(0.01);
    expect(cam.dist).toBe(ROAM3D_DIST_MIN);
    cam.zoom(100);
    expect(cam.dist).toBe(ROAM3D_DIST_MAX);

    cam.reset();
    expect(cam.yaw).toBe(ROAM3D_PRESETS.oblique.pose.yaw);
    expect(cam.pitch).toBe(ROAM3D_PRESETS.oblique.pose.pitch);
    expect(cam.dist).toBe(ROAM3D_PRESETS.oblique.pose.dist);
  });

  it('computes an accurate inverse view-projection matrix', () => {
    const cam = new Roam3dCamera('oblique', dims);
    const { viewProj, invViewProj } = cam.matrices(4 / 3);
    const prod = mat4Mul(viewProj, invViewProj);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        const expected = c === r ? 1 : 0;
        expect(prod[c * 4 + r]).toBeCloseTo(expected, 4);
      }
    }
  });

  it('fits all eight tank corners in WebGPU NDC for every preset and separates floor from surface', () => {
    const ext = roam3dExtent(dims);
    expect(ext).toEqual([1, 0.25, 1]);

    for (const preset of ['oblique', 'side', 'top', 'below'] as const) {
      const cam = new Roam3dCamera(preset, dims);
      const { viewProj } = cam.matrices(4 / 3);

      for (const x of [0, ext[0]]) {
        for (const y of [0, ext[1]]) {
          for (const z of [0, ext[2]]) {
            const [nx, ny, nz] = projectWorldPoint(viewProj, x, y, z);
            expect(Math.abs(nx), `${preset} corner (${x},${y},${z}) x`).toBeLessThanOrEqual(1);
            expect(Math.abs(ny), `${preset} corner (${x},${y},${z}) y`).toBeLessThanOrEqual(1);
            expect(nz, `${preset} corner (${x},${y},${z}) z >= 0`).toBeGreaterThanOrEqual(0);
            expect(nz, `${preset} corner (${x},${y},${z}) z <= 1`).toBeLessThanOrEqual(1);
          }
        }
      }

      if (preset === 'oblique' || preset === 'side') {
        const floor = projectWorldPoint(viewProj, 0.5, 0, 0.5);
        const top = projectWorldPoint(viewProj, 0.5, ext[1], 0.5);
        expect(top[1], `${preset} surface should project above floor`).toBeGreaterThan(floor[1] + 0.1);
      }
    }
  });

  it('uses the actual positive output aspect for projection on narrow targets without distorting pixel scale', () => {
    const cam = new Roam3dCamera('oblique', dims);
    const w = 128;
    const h = 1024;
    const aspect = w / h; // 0.125
    const m = cam.matrices(aspect);
    expect(m.aspect).toBeCloseTo(aspect, 6);

    const eps = 0.01;
    const [tx, ty, tz] = m.target;
    const p0 = projectWorldPoint(m.viewProj, tx, ty, tz);
    const pR = projectWorldPoint(m.viewProj, tx + m.right[0] * eps, ty + m.right[1] * eps, tz + m.right[2] * eps);
    const pU = projectWorldPoint(m.viewProj, tx + m.up[0] * eps, ty + m.up[1] * eps, tz + m.up[2] * eps);
    const pxRight = Math.hypot((pR[0] - p0[0]) * (w * 0.5), (pR[1] - p0[1]) * (h * 0.5));
    const pxUp = Math.hypot((pU[0] - p0[0]) * (w * 0.5), (pU[1] - p0[1]) * (h * 0.5));
    expect(pxRight).toBeCloseTo(pxUp, 3);

    // Ordinary 4:3 targets keep the exact same projection.
    const m43 = cam.matrices(4 / 3);
    expect(m43.aspect).toBeCloseTo(4 / 3, 6);
  });
});

describe('softroam3d bond wrap-skip rule', () => {
  const spanXZ = 128 * R3_U; // 131072
  const half = spanXZ >>> 1; // 65536

  it('draws bonds between nearby cells and skips bonds crossing the x or z wrap seam', () => {
    expect(shouldSkipBondWrap(10 * R3_U, 20 * R3_U, 11 * R3_U, 20 * R3_U, spanXZ)).toBe(false);
    expect(shouldSkipBondWrap(0, 0, half, 0, spanXZ)).toBe(false);
    expect(shouldSkipBondWrap(0, 0, half + 1, 0, spanXZ)).toBe(true);
    expect(shouldSkipBondWrap(512, 10 * R3_U, spanXZ - 512, 10 * R3_U, spanXZ)).toBe(true);
    expect(shouldSkipBondWrap(10 * R3_U, 512, 10 * R3_U, spanXZ - 512, spanXZ)).toBe(true);
    expect(shouldSkipBondWrap(spanXZ - 256, spanXZ - 256, 256, 256, spanXZ)).toBe(true);
  });
});

describe('softroam3d demo stand-in provider', () => {
  it('fills the Roam3dRenderSource layout deterministically with zeroed free slots', () => {
    const a = createDemoProvider({ size: 64, height: 32, cap: 1024 });
    const b = createDemoProvider({ size: 64, height: 32, cap: 1024 });
    a.start(42);
    b.start(42);
    a.step(10);
    b.step(10);

    const pa = a.pack();
    const pb = b.pack();
    expect(pa.cells).toEqual(pb.cells);
    expect(pa.floorFood).toEqual(pb.floorFood);
    expect(pa.waterFood).toEqual(pb.waterFood);
    expect(pa.stats).toEqual(pb.stats);

    const c = createDemoProvider({ size: 64, height: 32, cap: 1024 });
    c.start(43);
    c.step(10);
    const pc = c.pack();
    expect(pc.cells).not.toEqual(pa.cells);
  });

  it('enforces flags bit 0, all-zero free slots, valid links, and consistent stats', () => {
    const provider = createDemoProvider({ size: 128, height: 32, cap: 4096 });
    provider.start(1);
    const before = provider.pack();
    const d = provider.dims;

    expect(before.cells.length).toBe(d.cap * R3_RENDER_STRIDE);
    expect(before.floorFood.length).toBe(d.floorCount);
    expect(before.waterFood.length).toBe(d.coarseCount);

    let liveCount = 0;
    let freeCount = 0;
    let bondedCount = 0;
    let offFloorCount = 0;
    const roots = new Set<number>();

    for (let i = 0; i < d.cap; i++) {
      const o = i * R3_RENDER_STRIDE;
      const flags = before.cells[o + 3]!;
      if ((flags & 1) === 0) {
        freeCount++;
        for (let k = 0; k < R3_RENDER_STRIDE; k++) {
          expect(before.cells[o + k], `free slot ${i} word ${k} must be 0`).toBe(0);
        }
        continue;
      }

      liveCount++;
      const x = before.cells[o]!;
      const y = before.cells[o + 1]!;
      const z = before.cells[o + 2]!;
      const kind = (flags >>> 8) & 255;
      const store = before.cells[o + 4]!;
      const mother = before.cells[o + 5]!;
      const root = before.cells[o + 6]!;
      const cid = before.cells[o + 7]!;

      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(d.spanXZ);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(d.spanY);
      expect(z).toBeGreaterThanOrEqual(0);
      expect(z).toBeLessThan(d.spanXZ);
      expect(kind).toBeGreaterThanOrEqual(0);
      expect(kind).toBeLessThanOrEqual(2);
      expect(store).toBeGreaterThan(0);
      expect(cid).toBeGreaterThan(0);

      if (mother !== R3_NONE) {
        bondedCount++;
        expect(mother).toBeGreaterThanOrEqual(0);
        expect(mother).toBeLessThan(d.cap);
        expect(before.cells[mother * R3_RENDER_STRIDE + 3]! & 1).toBe(1);
      }

      expect(root).toBeGreaterThanOrEqual(0);
      expect(root).toBeLessThan(d.cap);
      expect(before.cells[root * R3_RENDER_STRIDE + 3]! & 1).toBe(1);
      roots.add(root);

      if (y > 2 * R3_U) offFloorCount++;
    }

    expect(liveCount).toBeGreaterThan(100);
    expect(freeCount).toBeGreaterThan(0);
    expect(bondedCount).toBeGreaterThan(100);
    expect(before.stats.liveCells).toBe(liveCount);
    expect(before.stats.bodies).toBe(roots.size);
    expect(before.stats.largestBody).toBeGreaterThan(1);
    expect(before.stats.residual).toBe(0);
    expect(before.stats.offFloorShare).toBeCloseTo(offFloorCount / liveCount, 6);
    expect(before.stats.offFloorShare).toBeGreaterThan(0.3);

    expect(before.floorFood.some((v) => v > 0)).toBe(true);
    expect(before.waterFood.some((v) => v > 0)).toBe(true);

    // Snapshot positions before stepping, then step and verify motion.
    const x0 = before.cells[0]!;
    const z0 = before.cells[2]!;
    provider.step(12);
    const after = provider.pack();
    expect(after.stats.step).toBe(12);
    expect(after.cells[0] !== x0 || after.cells[2] !== z0).toBe(true);
  });

  it('honors uncapped pace for setPace(0) and setPace(Infinity) with a bounded per-frame budget while keeping finite elapsed-time pacing', () => {
    const geom = { size: 32, height: 16, cap: 256 };

    // Explicit finite rate 180 steps/s: 16 ms elapses -> floor(0.016 * 180) = 2 steps.
    const p180 = createDemoProvider(geom);
    p180.start(1);
    p180.setPlaying(true);
    p180.setPace(180);
    expect(p180.prepareFrame(1000).step).toBe(0);
    expect(p180.prepareFrame(1016).step).toBe(2);

    // Uncapped via 0 and Infinity: both use a bounded per-frame budget rather than 180 steps/s * dt. The budget's clock
    // is injected and stands still, so the 16-step cap alone ends each frame (on the real clock a slow first step, 8 ms
    // or more, ended the frame after one step and failed the test).
    for (const uncapped of [0, Number.POSITIVE_INFINITY]) {
      const p = createDemoProvider(geom, { now: () => 0 });
      p.start(1);
      p.setPlaying(true);
      p.setPace(uncapped);
      const f0 = p.prepareFrame(1000);
      const f1 = p.prepareFrame(1016);
      const delta = f1.step - f0.step;
      expect(delta, `uncapped (${uncapped}) should advance faster than 180 steps/s (2 steps in 16 ms)`).toBeGreaterThan(2);
      expect(delta, `uncapped (${uncapped}) runs exactly the per-frame cap on a clock that stands still`).toBe(16);
    }

    // The time slice ends a frame too: a clock that moves 8 ms per read stops it after one step.
    let t = 0;
    const slow = createDemoProvider(geom, { now: () => (t += 8) });
    slow.start(1);
    slow.setPlaying(true);
    slow.setPace(0);
    const s0 = slow.prepareFrame(1000);
    expect(slow.prepareFrame(1016).step - s0.step).toBe(1);
  });
});

describe('softroam3d WGSL binding audit', () => {
  const stageBindings: readonly [keyof typeof ROAM3D_SHADERS, keyof typeof ROAM3D_BINDINGS][] = [
    ['sphere', 'cells'],
    ['bond', 'cells'],
    ['shadow', 'cells'],
    ['floor', 'floor'],
    ['haze', 'haze'],
    ['ease', 'ease'],
    ['glowField', 'glowField'],
    ['glowComposite', 'glowComposite'],
  ];

  it('declares every TypeScript bind-group entry in the matching WGSL shader source', () => {
    for (const [shaderName, layoutName] of stageBindings) {
      const code = ROAM3D_SHADERS[shaderName];
      const entries = ROAM3D_BINDINGS[layoutName];

      for (const entry of entries) {
        const re = new RegExp(`@group\\(0\\)\\s*@binding\\(${entry.binding}\\)`);
        expect(code, `${shaderName} WGSL missing @group(0) @binding(${entry.binding})`).toMatch(re);
      }

      // Ensure no undeclared extra bindings exist in WGSL either.
      const found = [...code.matchAll(/@group\(0\)\s*@binding\((\d+)\)/g)].map((m) => Number(m[1]));
      const declared = entries.map((e) => e.binding);
      expect(found.sort((a, b) => a - b), `${shaderName} WGSL bindings mismatch`).toEqual(declared.sort((a, b) => a - b));
    }
  });

  it('uses i32 for cell storage, u32 for food storage, dead-slot culling, Phase A kinds only, and bond wrap-skip', () => {
    expect(ROAM3D_SHADERS.sphere).toMatch(/var<storage,\s*read>\s*cells:\s*array<i32>/);
    expect(ROAM3D_SHADERS.sphere).toContain('(flags & 1i) == 0i');
    expect(ROAM3D_SHADERS.sphere).not.toContain('kind == 3u');
    expect(ROAM3D_SHADERS.sphere).toContain(`/ ${ROAM3D_STORE_SCALE}.0`);
    expect(ROAM3D_SHADERS.bond).toMatch(/var<storage,\s*read>\s*cells:\s*array<i32>/);
    expect(ROAM3D_SHADERS.bond).toContain('abs(ax - bx) > halfSpan || abs(az - bz) > halfSpan');
    expect(ROAM3D_SHADERS.floor).toMatch(/var<storage,\s*read>\s*floorFood:\s*array<u32>/);
    expect(ROAM3D_SHADERS.floor).toMatch(/var<storage,\s*read>\s*waterFood:\s*array<u32>/);
    expect(ROAM3D_SHADERS.haze).toMatch(/var<storage,\s*read>\s*waterFood:\s*array<u32>/);
    expect(ROAM3D_WATER_FOOD_SCALE).toBeGreaterThan(0);
    expect(ROAM3D_FLOOR_FOOD_SCALE).toBeGreaterThan(0);
  });

  it('keeps cell intersection radius equal to u.back.w independent of store while preserving energy-based brightness', () => {
    expect(ROAM3D_SHADERS.sphere).toMatch(/let rad\s*=\s*u\.back\.w;/);
    expect(ROAM3D_SHADERS.sphere).toContain('let bright =');
    expect(ROAM3D_SHADERS.sphere).toContain('energy');
  });

  it('scales raymarch step length to cover the full visible water span within the 256-iteration budget', () => {
    expect(ROAM3D_SHADERS.haze).toMatch(/span\.y\s*-\s*span\.x/);
    const voxLen = 1 / 64; // default 128x32 tank (cx = 64, cy = 16, cz = 64)
    const diagonal = Math.hypot(1, 0.25, 1); // ~1.436 world units
    for (const detail of [0.25, 1, 2, 4, 8, 16]) {
      const hLong = raymarchStepLength(voxLen, detail, diagonal);
      expect(hLong * (ROAM3D_MAX_RAY_STEPS - 1), `detail=${detail} must cover full tank diagonal`).toBeGreaterThanOrEqual(diagonal - 1e-9);
    }
    // Shorter spans keep the requested step length (0.004 at detail=4).
    expect(raymarchStepLength(voxLen, 4, 0.5)).toBeCloseTo(0.004, 6);
    // Default detail=1 keeps voxLen step even across the full diagonal (no perf regression).
    expect(raymarchStepLength(voxLen, 1, diagonal)).toBeCloseTo(voxLen, 6);
  });
});

describe('softroam3d renderer staged source switch', () => {
  it('stages bind groups without mutating active draw groups until committed and stays atomic on setSource throw', () => {
    const prevBufUsage = (globalThis as Record<string, unknown>).GPUBufferUsage;
    const prevTexUsage = (globalThis as Record<string, unknown>).GPUTextureUsage;
    (globalThis as Record<string, unknown>).GPUBufferUsage = { UNIFORM: 0x40, COPY_DST: 0x8, STORAGE: 0x80 };
    (globalThis as Record<string, unknown>).GPUTextureUsage = { RENDER_ATTACHMENT: 0x10, TEXTURE_BINDING: 0x4 };

    try {
      const boundInRender: Array<{ label: string; buffers: unknown[] }> = [];
      const dispBuffers: Array<{ destroyed: boolean }> = [];
      const textureLabels: string[] = [];
      let failBindGroupLabel: string | null = null;

      const fakeDevice = {
        createBindGroupLayout: (d: { label?: string }) => ({ label: d.label }),
        createShaderModule: (d: { label?: string }) => ({
          label: d.label,
          getCompilationInfo: async () => ({ messages: [] }),
        }),
        createPipelineLayout: () => ({}),
        createRenderPipeline: (d: { label?: string }) => ({ label: d.label }),
        createComputePipeline: (d: { label?: string }) => ({ label: d.label }),
        createBuffer: (d: { label?: string }) => {
          const b = { label: d.label, destroyed: false, destroy() { b.destroyed = true; } };
          if (d.label === 'softroam3d-glow-positions') dispBuffers.push(b);
          return b;
        },
        createTexture: (d: { label?: string }) => {
          textureLabels.push(d.label ?? '');
          return { label: d.label, createView: () => ({ label: `${d.label}-view` }), destroy() {} };
        },
        createBindGroup: (d: { label?: string; entries: Array<{ resource: { buffer?: unknown } }> }) => {
          if (failBindGroupLabel && d.label === failBindGroupLabel) {
            throw new Error(`simulated createBindGroup failure on ${d.label}`);
          }
          const buffers = d.entries.map((e) => e.resource.buffer).filter(Boolean);
          return { label: d.label ?? '', buffers };
        },
        createCommandEncoder: () => ({
          beginRenderPass: () => ({
            setPipeline() {},
            setBindGroup(_slot: number, bg: { label: string; buffers: unknown[] }) {
              boundInRender.push(bg);
            },
            draw() {},
            end() {},
          }),
          beginComputePass: () => ({
            setPipeline() {},
            setBindGroup(_slot: number, bg: { label: string; buffers: unknown[] }) {
              boundInRender.push(bg);
            },
            dispatchWorkgroups() {},
            end() {},
          }),
          finish: () => ({}),
        }),
        queue: {
          writeBuffer() {},
          submit() {},
        },
      } as unknown as GPUDevice;

      const dims = roam3dDims({ size: 32, height: 16, cap: 256 });
      const bigDims = roam3dDims({ size: 32, height: 16, cap: 512 });
      const makeBig = (tag: string): Roam3dRenderSource => ({
        dims: bigDims,
        cells: { label: `${tag}-cells` } as unknown as GPUBuffer,
        floorFood: { label: `${tag}-floor` } as unknown as GPUBuffer,
        waterFood: { label: `${tag}-water` } as unknown as GPUBuffer,
      });
      const makeSource = (tag: string): Roam3dRenderSource => ({
        dims,
        cells: { label: `${tag}-cells` } as unknown as GPUBuffer,
        floorFood: { label: `${tag}-floor` } as unknown as GPUBuffer,
        waterFood: { label: `${tag}-water` } as unknown as GPUBuffer,
      });
      const fakeTarget = {
        width: 64,
        height: 64,
        createView: () => ({ label: 'out-view' }),
      } as unknown as GPUTexture;

      const srcA = makeSource('A');
      const srcB = makeSource('B');
      const srcC = makeSource('C');
      const cam = new Roam3dCamera('oblique', dims);

      const renderer = createRoam3dRenderer(fakeDevice, null, 'bgra8unorm', srcA);
      renderer.render(cam, { target: fakeTarget, still: true });
      const renderedLabels = () =>
        boundInRender.flatMap((bg) => bg.buffers.map((b) => (b as { label?: string }).label ?? ''));

      expect(renderedLabels().some((l) => l.startsWith('A-'))).toBe(true);
      // Spheres-only drawing never makes the glow look's targets (CodeRabbit, PR #192).
      expect(textureLabels.some((l) => l.startsWith('softroam3d-glow'))).toBe(false);

      // Stage srcB without committing (simulates validation error): render must keep drawing srcA.
      expect(typeof renderer.stageSource).toBe('function');
      renderer.stageSource!(srcB);
      boundInRender.length = 0;
      renderer.render(cam, { target: fakeTarget, still: true });
      expect(renderedLabels().some((l) => l.startsWith('B-'))).toBe(false);
      expect(renderedLabels().some((l) => l.startsWith('A-'))).toBe(true);

      // Stage srcC and commit: render must now draw srcC.
      const commitC = renderer.stageSource!(srcC);
      commitC();
      boundInRender.length = 0;
      renderer.render(cam, { target: fakeTarget, still: true });
      expect(renderedLabels().some((l) => l.startsWith('C-'))).toBe(true);
      expect(renderedLabels().some((l) => l.startsWith('A-'))).toBe(false);

      // Synchronous failure halfway through setSource(srcB) must leave srcC intact.
      failBindGroupLabel = 'softroam3d-floor-bg';
      expect(() => renderer.setSource(srcB)).toThrow(/simulated createBindGroup failure/);
      failBindGroupLabel = null;
      boundInRender.length = 0;
      renderer.render(cam, { target: fakeTarget, still: true });
      expect(renderedLabels().some((l) => l.startsWith('B-'))).toBe(false);
      expect(renderedLabels().some((l) => l.startsWith('C-'))).toBe(true);

      // The glow look's easing and field passes draw from the committed source too, never a staged one.
      renderer.stageSource!(srcB);
      boundInRender.length = 0;
      renderer.render(cam, { target: fakeTarget, still: true, look: 'glow' });
      const glowLabels = boundInRender.map((bg) => bg.label);
      expect(glowLabels).toContain('softroam3d-ease-bg');
      expect(glowLabels).toContain('softroam3d-glow-field-bg');
      expect(glowLabels).toContain('softroam3d-glow-composite-bg');
      expect(textureLabels.filter((l) => l.startsWith('softroam3d-glow'))).toHaveLength(4);
      renderer.render(cam, { target: fakeTarget, still: true, look: 'glow' });
      expect(textureLabels.filter((l) => l.startsWith('softroam3d-glow'))).toHaveLength(4);
      expect(renderedLabels().some((l) => l.startsWith('B-'))).toBe(false);
      expect(renderedLabels().some((l) => l.startsWith('C-'))).toBe(true);

      // A source of another capacity gets its own position buffer. One whose build fails frees it at once; one staged and
      // never committed is freed on destroy; destroy frees the committed one too (Sol review 2026-11-29).
      const before = dispBuffers.length;
      failBindGroupLabel = 'softroam3d-cell-bg';
      expect(() => renderer.stageSource!(makeBig('D'))).toThrow(/simulated createBindGroup failure/);
      failBindGroupLabel = null;
      expect(dispBuffers.length).toBe(before + 1);
      expect(dispBuffers[before]!.destroyed).toBe(true);
      renderer.stageSource!(makeBig('E'));
      expect(dispBuffers.length).toBe(before + 2);
      expect(dispBuffers[before + 1]!.destroyed).toBe(false);

      renderer.destroy();
      expect(dispBuffers.every((b) => b.destroyed)).toBe(true);
    } finally {
      if (prevBufUsage === undefined) delete (globalThis as Record<string, unknown>).GPUBufferUsage;
      else (globalThis as Record<string, unknown>).GPUBufferUsage = prevBufUsage;
      if (prevTexUsage === undefined) delete (globalThis as Record<string, unknown>).GPUTextureUsage;
      else (globalThis as Record<string, unknown>).GPUTextureUsage = prevTexUsage;
    }
  });
});
