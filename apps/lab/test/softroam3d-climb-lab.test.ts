import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KIND_PLAIN, R3_PLANS, roam3dParams } from '@bl/softroam3d-ref';
import { packParams } from '@bl/softroam3d-gpu';
import { ROAM3D_SHADERS } from '../src/softroam3d/render.ts';
import {
  foundRoam3dClimbConfig,
  foundRoam3dPageWorld,
  KernelWorkerController,
  parseRoam3dSizeRule,
  ROAM3D_CLIMB_BASE_GENES,
  ROAM3D_CLIMB_SPECK_PLAN,
  roam3dPageConfig,
  roam3dSizeClimbs,
  type WorkerToMain,
} from '../src/softroam3d/worker-protocol.ts';
import { GpuRoam3dProvider, type Roam3dGpuLike } from '../src/softroam3d/gpu-provider.ts';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('softroam3d/index.html');
const page = read('src/softroam3d/page.ts');

describe('/softroam3d/ Rung 4 climb preset & unpainted grey view', () => {
  it('offers the climb preset via ?preset=climb and ?size=climb and runs on WebGPU', () => {
    expect(parseRoam3dSizeRule('climb')).toBe('climb');
    expect(parseRoam3dSizeRule('CLIMB')).toBe('climb');
    expect(roam3dSizeClimbs('climb')).toBe(true);
    expect(roam3dSizeClimbs('both')).toBe(false);
    expect(page).toContain("query.get('preset')?.toLowerCase() === 'climb'");

    const cfg = roam3dPageConfig('tank', 1, false, 'climb', 'grounds');
    // Must always pack cleanly onto the WebGPU twin (zero CPU-only params).
    expect(() => packParams(roam3dParams(cfg))).not.toThrow();
  });

  it('founds 160 identical 1-cell plain speck founders with zero multi-cell plans or pre-marked mouths/shells', () => {
    const w = foundRoam3dPageWorld('tank', 2, true, 'climb', 'grounds');
    expect(w.residual()).toBe(0);
    const cen = w.census();
    expect(cen.cells).toBe(160);
    expect(cen.bodies).toBe(160);
    expect(cen.largest).toBe(1);
    expect(cen.mouths).toBe(0);
    expect(cen.shells).toBe(0);

    const c = w.cells;
    let alive = 0;
    for (let s = 0; s < w.dims.cap; s++) {
      if (!c.alive[s]) continue;
      alive++;
      expect(c.kind[s]).toBe(KIND_PLAIN);
      expect(c.gChase[s]).toBe(ROAM3D_CLIMB_BASE_GENES.chase);
      expect(c.gDrive[s]).toBe(ROAM3D_CLIMB_BASE_GENES.drive);
      expect(c.gTurn[s]).toBe(ROAM3D_CLIMB_BASE_GENES.turn);
      expect(c.gLift[s]).toBe(ROAM3D_CLIMB_BASE_GENES.lift);
      expect(c.plan0[s] & 0xffff).toBe(R3_PLANS.speck[0]);
      expect(ROAM3D_CLIMB_SPECK_PLAN[0]).toBe(R3_PLANS.speck[0]);
    }
    expect(alive).toBe(160);
  });

  it('founds bit-identical climb worlds across GPU provider, CPU worker, and verifyDigest', async () => {
    const uploadedDigests: string[] = [];
    const fakeDims = foundRoam3dClimbConfig(roam3dPageConfig('tank', 4, false, 'climb', 'grounds')).dims;
    const fakeGpu: Roam3dGpuLike = {
      dims: fakeDims,
      params: { seed: 4, matter: 0 },
      paramsKey: 'fake',
      upload(world) {
        uploadedDigests.push(world.digest());
      },
      step() {},
      renderSource() {
        return { dims: fakeDims, cells: {} as GPUBuffer, floorFood: {} as GPUBuffer, waterFood: {} as GPUBuffer };
      },
      async census() {
        return { step: 0, cells: 160, bodies: 160, largestBody: 1, offFloor: 144, offFloorShare: 0.9, residual: 0 };
      },
      async digest() {
        return uploadedDigests[0] ?? '';
      },
      destroy() {},
    };
    const gpuProv = new GpuRoam3dProvider({
      world: 'tank',
      size: 'climb',
      food: 'grounds',
      initialSeed: 4,
      createGpu: async () => fakeGpu,
      onSubmittedWorkDone: async () => {},
    });
    await gpuProv.attach({} as GPUDevice);
    await gpuProv.start(4);
    expect(uploadedDigests).toHaveLength(1);

    const posts: WorkerToMain[] = [];
    const worker = new KernelWorkerController({
      post: (m) => { posts.push(m); },
      setTimer: () => 0,
      clearTimer: () => {},
    });
    worker.handleMessage({ type: 'verifyDigest', gen: 1, seed: 4, steps: 0, world: 'tank', size: 'climb', food: 'grounds' });
    const ver = posts[0] as Extract<WorkerToMain, { type: 'verifyDigestResult' }>;
    expect(ver.digest).toBe(uploadedDigests[0]);
  });

  it('wires the unpainted grey toggle in the page and shaders', () => {
    expect(html).toContain('<input id="grey" type="checkbox" />');
    expect(html).toContain('Unpainted grey (geometry only)');
    expect(page).toContain('monochrome: greyInput.checked');
    expect(ROAM3D_SHADERS.sphere).toContain('fn isMonochrome() -> bool');
    expect(ROAM3D_SHADERS.sphere).toContain('let kind = select(rawKind, 0u, isMonochrome());');
    expect(ROAM3D_SHADERS.haze).toContain('if (isMonochrome())');
    expect(ROAM3D_SHADERS.glowComposite).toContain('if (isMonochrome())');
  });
});
