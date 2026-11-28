/**
 * Pure 3D orbit camera and bond wrap-skip math for Soft Roam 3D (/softroam3d/).
 * No DOM or WebGPU dependencies so all projection and wrapping invariants are unit-testable.
 *
 * World coordinate system:
 * - Horizontal torus: x in [0, 1), z in [0, 1) (mapped from integer units [0, spanXZ)).
 * - Elevation: y in [0, height / size] (mapped from integer units [0, spanY], 1 tile = 1 / size).
 * - A cell of diameter 1024 units (1 tile) is a sphere of radius 0.5 / size in world space.
 * - Matrices are column-major with WebGPU depth range [0, 1].
 */

import type { Roam3dDims } from '@bl/softroam3d-ref';
import { lookAt, mat4Invert, mat4Mul, perspective } from '../volume3d/camera.ts';

export type V3 = [number, number, number];
export type Roam3dPresetId = 'oblique' | 'side' | 'top' | 'below';

export interface Roam3dCameraPose {
  yaw: number;
  pitch: number;
  dist: number;
}

export const ROAM3D_DIST_MIN = 0.25;
export const ROAM3D_DIST_MAX = 4.5;
export const ROAM3D_PITCH_MIN = -Math.PI / 2 + 0.04;
export const ROAM3D_PITCH_MAX = Math.PI / 2 - 0.04;

export const ROAM3D_PRESETS: Record<Roam3dPresetId, { label: string; pose: Roam3dCameraPose }> = {
  oblique: { label: 'Oblique', pose: { yaw: 0.56, pitch: 0.52, dist: 1.82 } },
  side: { label: 'Side', pose: { yaw: 0.28, pitch: 0.12, dist: 1.78 } },
  top: { label: 'Top', pose: { yaw: 0, pitch: 1.5, dist: 1.85 } },
  below: { label: 'Below', pose: { yaw: 0.56, pitch: -0.45, dist: 1.85 } },
};

export interface Roam3dCameraMatrices {
  eye: V3;
  target: V3;
  right: V3;
  up: V3;
  back: V3;
  fovY: number;
  aspect: number;
  view: Float32Array;
  proj: Float32Array;
  viewProj: Float32Array;
  invViewProj: Float32Array;
}

/** World-space box extent [1, height / size, 1] matching true tile aspect. */
export function roam3dExtent(dims: Pick<Roam3dDims, 'size' | 'height'>): V3 {
  return [1, dims.height / dims.size, 1];
}

/**
 * True when a bond between integer positions (ax, az) and (bx, bz) crosses the periodic x or z wrap seam
 * (i.e. endpoints are more than half the horizontal span apart). Mirrors the WGSL bond vertex shader.
 */
export function shouldSkipBondWrap(ax: number, az: number, bx: number, bz: number, spanXZ: number): boolean {
  const half = spanXZ >>> 1;
  return Math.abs(ax - bx) > half || Math.abs(az - bz) > half;
}

/** Project a world-space point into WebGPU NDC: x, y in [-1, 1], z in [0, 1]. */
export function projectWorldPoint(vp: Float32Array, x: number, y: number, z: number): V3 {
  const cx = vp[0]! * x + vp[4]! * y + vp[8]! * z + vp[12]!;
  const cy = vp[1]! * x + vp[5]! * y + vp[9]! * z + vp[13]!;
  const cz = vp[2]! * x + vp[6]! * y + vp[10]! * z + vp[14]!;
  const cw = vp[3]! * x + vp[7]! * y + vp[11]! * z + vp[15]!;
  const inv = cw !== 0 ? 1 / cw : 1;
  return [cx * inv, cy * inv, cz * inv];
}

export class Roam3dCamera {
  yaw: number;
  pitch: number;
  dist: number;
  fovY = 0.78;
  ext: V3 = [1, 0.25, 1];

  constructor(initial: Roam3dPresetId = 'oblique', dims?: Pick<Roam3dDims, 'size' | 'height'>) {
    const p = ROAM3D_PRESETS[initial].pose;
    this.yaw = p.yaw;
    this.pitch = p.pitch;
    this.dist = p.dist;
    if (dims) this.ext = roam3dExtent(dims);
  }

  setDims(dims: Pick<Roam3dDims, 'size' | 'height'>): void {
    this.ext = roam3dExtent(dims);
  }

  setPreset(preset: Roam3dPresetId): void {
    const p = ROAM3D_PRESETS[preset].pose;
    this.yaw = p.yaw;
    this.pitch = Math.max(ROAM3D_PITCH_MIN, Math.min(ROAM3D_PITCH_MAX, p.pitch));
    this.dist = Math.max(ROAM3D_DIST_MIN, Math.min(ROAM3D_DIST_MAX, p.dist));
  }

  reset(): void {
    this.setPreset('oblique');
  }

  orbit(dYaw: number, dPitch: number): void {
    this.yaw += dYaw;
    this.pitch = Math.max(ROAM3D_PITCH_MIN, Math.min(ROAM3D_PITCH_MAX, this.pitch + dPitch));
  }

  /** factor > 1 zooms out, factor < 1 zooms in. */
  zoom(factor: number): void {
    this.dist = Math.max(ROAM3D_DIST_MIN, Math.min(ROAM3D_DIST_MAX, this.dist * factor));
  }

  matrices(aspect: number): Roam3dCameraMatrices {
    const actualAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
    const fit = Math.max(1, 1.15 / Math.max(0.25, actualAspect));
    const target: V3 = [this.ext[0] * 0.5, this.ext[1] * 0.5, this.ext[2] * 0.5];
    const cp = Math.cos(this.pitch);
    const d = this.dist * fit;
    const eye: V3 = [
      target[0] + d * cp * Math.sin(this.yaw),
      target[1] + d * Math.sin(this.pitch),
      target[2] + d * cp * Math.cos(this.yaw),
    ];
    const worldUp: V3 = [0, 1, 0];
    const view = lookAt(eye, target, worldUp);
    const right: V3 = [view[0]!, view[4]!, view[8]!];
    const up: V3 = [view[1]!, view[5]!, view[9]!];
    const back: V3 = [view[2]!, view[6]!, view[10]!];
    const near = Math.max(0.005, d * 0.02);
    const far = d + 6.0;
    const proj = perspective(this.fovY, actualAspect, near, far);
    const viewProj = mat4Mul(proj, view);
    const invViewProj = mat4Invert(viewProj);
    return { eye, target, right, up, back, fovY: this.fovY, aspect: actualAspect, view, proj, viewProj, invViewProj };
  }
}
