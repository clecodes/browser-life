import { describe, expect, it } from 'vitest';
import { roam3dDims, ROAM3D_WORLDS, roam3dWorldPreset } from '@bl/softroam3d-ref';
import { roam3dGpuNeeds } from '@bl/softroam3d-gpu';
import {
  mergeRoam3dNeeds,
  roam3dLimitsFor,
  roam3dWorldRequest,
  WEBGPU_DEFAULT_LIMITS,
} from '../src/softroam3d/limits.ts';
import { roam3dRendererNeeds } from '../src/softroam3d/render.ts';

const scaled = (k: number): Record<string, number> =>
  Object.fromEntries(Object.entries(WEBGPU_DEFAULT_LIMITS).map(([key, v]) => [key, v * k]));

const worldNeeds = (id: (typeof ROAM3D_WORLDS)[number]['id']) => {
  const d = roam3dDims(roam3dWorldPreset(id).config());
  return { gpu: { ...roam3dGpuNeeds(d) }, draw: roam3dRendererNeeds(d) };
};

describe('softroam3d device limits per world', () => {
  it('asks for nothing on the tank, so its device is requested exactly as before', () => {
    const { gpu, draw } = worldNeeds('tank');
    expect(roam3dWorldRequest(roam3dWorldPreset('tank'), WEBGPU_DEFAULT_LIMITS, gpu, draw)).toEqual({ limits: {} });
    expect(roam3dWorldRequest(roam3dWorldPreset('tank'), scaled(4), gpu, draw)).toEqual({ limits: {} });
  });

  it('requests exactly the limits above the defaults, never totalBytes, and never more than the adapter has', () => {
    for (const w of ROAM3D_WORLDS) {
      const { gpu, draw } = worldNeeds(w.id);
      const req = roam3dWorldRequest(w, scaled(4), gpu, draw);
      expect(req.refuse, w.id).toBeUndefined();
      const merged = mergeRoam3dNeeds(draw, gpu);
      expect(merged.totalBytes, w.id).toBeUndefined();
      const above = Object.keys(merged).filter((k) => merged[k]! > (WEBGPU_DEFAULT_LIMITS[k] ?? 0)).sort();
      expect(Object.keys(req.limits!).sort(), w.id).toEqual(above);
      for (const [k, v] of Object.entries(req.limits!)) expect(v, `${w.id} ${k}`).toBe(merged[k]);
    }
  });

  it('refuses a GPU-only world on a small adapter with what is short, and lets a CPU world fall back to drawing only', () => {
    const tiny = { ...WEBGPU_DEFAULT_LIMITS, maxStorageBufferBindingSize: 1 << 20, maxBufferSize: 1 << 20 };
    for (const id of ['cube256', 'cube512'] as const) {
      const { gpu, draw } = worldNeeds(id);
      const req = roam3dWorldRequest(roam3dWorldPreset(id), tiny, gpu, draw);
      expect(req.limits, id).toBeUndefined();
      expect(req.refuse, id).toContain(roam3dWorldPreset(id).label);
      expect(req.refuse, id).toContain('maxStorageBufferBindingSize');
      expect(req.refuse, id).toContain('this GPU allows 1.0 MB');
    }
    // Cube 128's GPU twin (5.75 MiB max binding, 6,029,312 B) does not fit in 4 MB, but its renderer (1 MB) does: request the renderer's limits only.
    const { gpu, draw } = worldNeeds('cube128');
    const mid = { ...WEBGPU_DEFAULT_LIMITS, maxStorageBufferBindingSize: 4 << 20, maxBufferSize: 4 << 20 };
    expect(roam3dLimitsFor(mid, gpu).short.length).toBeGreaterThan(0);
    expect(roam3dWorldRequest(roam3dWorldPreset('cube128'), mid, gpu, draw)).toEqual({ limits: {} });
    // A GPU-only world with unavailable GPU simulation needs must still be refused.
    const missing = roam3dWorldRequest(roam3dWorldPreset('cube256'), WEBGPU_DEFAULT_LIMITS, null, worldNeeds('cube256').draw);
    expect(missing.limits).toBeUndefined();
    expect(missing.refuse).toContain('Cube 256');
  });

  it('treats a limit the adapter does not report as its default', () => {
    const r = roam3dLimitsFor({}, { maxBufferSize: 1024, maxStorageBufferBindingSize: 1 << 30 });
    expect(r.limits).toEqual({});
    expect(r.short).toEqual([{ limit: 'maxStorageBufferBindingSize', need: 1 << 30, have: WEBGPU_DEFAULT_LIMITS.maxStorageBufferBindingSize }]);
  });
});
