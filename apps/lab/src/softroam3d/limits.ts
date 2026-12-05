/**
 * Device limits for a Soft Roam 3D world (/softroam3d/): what to ask `adapter.requestDevice` for, or why this
 * adapter cannot run the world. Pure (no WebGPU globals) so the page and the tests share it.
 *
 * Needs come from the GPU twin (`roam3dGpuNeeds(dims)` in @bl/softroam3d-gpu) and the renderer
 * (`roam3dRendererNeeds(dims)`), named as WebGPU limits; a key that is not a limit (`totalBytes`) is ignored. A limit
 * is requested only when the need is above the WebGPU default, so the tank asks for nothing and its device is
 * requested exactly as before (`requestDevice()` with no descriptor).
 */

import type { Roam3dWorldPreset } from '@bl/softroam3d-ref';
import type { Roam3dDeviceRequest } from './lifecycle.ts';

/** The WebGPU spec's default for every limit a world may need (what a device gets when nothing is requested). */
export const WEBGPU_DEFAULT_LIMITS: Readonly<Record<string, number>> = Object.freeze({
  maxStorageBufferBindingSize: 134_217_728,
  maxBufferSize: 268_435_456,
  maxStorageBuffersPerShaderStage: 8,
  maxComputeWorkgroupsPerDimension: 65_535,
  maxComputeWorkgroupStorageSize: 16_384,
  maxComputeInvocationsPerWorkgroup: 256,
  maxTextureDimension3D: 2048,
});

/** Keys of a needs record that are not WebGPU limits. */
const NOT_LIMITS = new Set(['totalBytes']);

export type Roam3dNeeds = Readonly<Record<string, number>>;

/** Adapter limits as a plain lookup (a `GPUSupportedLimits` reads the same way). */
export type Roam3dAdapterLimits = Readonly<Record<string, number>> | GPUSupportedLimits;

/** The largest need per limit across all of `needs`. */
export function mergeRoam3dNeeds(...needs: ReadonlyArray<Roam3dNeeds | null | undefined>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const n of needs) {
    if (!n) continue;
    for (const [k, v] of Object.entries(n)) {
      if (NOT_LIMITS.has(k) || typeof v !== 'number' || !Number.isFinite(v)) continue;
      out[k] = Math.max(out[k] ?? 0, v);
    }
  }
  return out;
}

export interface Roam3dLimitShortfall {
  limit: string;
  need: number;
  have: number;
}

/**
 * The limits to request for `needs` on this adapter (only those above the default), and every limit the adapter
 * cannot meet.
 */
export function roam3dLimitsFor(
  adapter: Roam3dAdapterLimits,
  ...needs: ReadonlyArray<Roam3dNeeds | null | undefined>
): { limits: Record<string, number>; short: Roam3dLimitShortfall[] } {
  const merged = mergeRoam3dNeeds(...needs);
  const have = adapter as unknown as Record<string, number | undefined>;
  const limits: Record<string, number> = {};
  const short: Roam3dLimitShortfall[] = [];
  for (const [limit, need] of Object.entries(merged)) {
    const def = WEBGPU_DEFAULT_LIMITS[limit];
    const supported = have[limit];
    if (typeof supported !== 'number') {
      // A limit this adapter does not report can be relied on only up to its default.
      if (def === undefined || need > def) short.push({ limit, need, have: def ?? 0 });
      continue;
    }
    if (need > supported) {
      short.push({ limit, need, have: supported });
      continue;
    }
    if (def === undefined || need > def) limits[limit] = need;
  }
  return { limits, short };
}

function fmtLimit(limit: string, v: number): string {
  if (/Size$/.test(limit) && v >= 1 << 20) return `${(v / (1 << 20)).toFixed(v >= 100 << 20 ? 0 : 1)} MB`;
  return Math.round(v).toLocaleString('en-US');
}

/** "maxBufferSize 300 MB (this GPU allows 256 MB)" for each shortfall. */
export function describeRoam3dShortfall(short: readonly Roam3dLimitShortfall[]): string {
  return short.map((s) => `${s.limit} ${fmtLimit(s.limit, s.need)} (this GPU allows ${fmtLimit(s.limit, s.have)})`).join(', ');
}

/**
 * The device request for a world: the GPU twin's and the renderer's limits when the adapter meets both; for a world
 * the CPU may run, the renderer's alone when it meets only those (the GPU twin will then fail and the session falls
 * back to the CPU worker); otherwise a refusal naming what is short.
 */
export function roam3dWorldRequest(
  preset: Pick<Roam3dWorldPreset, 'label' | 'allowCpu'>,
  adapter: Roam3dAdapterLimits,
  gpuNeeds: Roam3dNeeds | null,
  rendererNeeds: Roam3dNeeds,
): Roam3dDeviceRequest {
  if (!preset.allowCpu && gpuNeeds === null) {
    return { refuse: `${preset.label} runs only on the GPU, and its GPU simulation requirements are unavailable for this geometry.` };
  }
  const full = roam3dLimitsFor(adapter, rendererNeeds, gpuNeeds);
  if (full.short.length === 0) return { limits: full.limits };
  if (preset.allowCpu) {
    const draw = roam3dLimitsFor(adapter, rendererNeeds);
    if (draw.short.length === 0) return { limits: draw.limits };
    return { refuse: `${preset.label} cannot be drawn on this GPU: it needs ${describeRoam3dShortfall(draw.short)}.` };
  }
  return {
    refuse: `${preset.label} runs only on the GPU, and this GPU is too small for it: it needs ${describeRoam3dShortfall(full.short)}. Pick a smaller world, or use a device with more WebGPU memory.`,
  };
}
