/**
 * Soft Roam 3D: what the renderer is given. The renderer never reads kernel state directly; it reads three GPU buffers
 * in this layout. The CPU reference fills them with `packRenderCells` and the field arrays as they are; the GPU twin
 * fills the same layout with a pack pass on the device, with no readback.
 *
 * - cells: `cap` records of R3_RENDER_STRIDE i32 words:
 *     0 x, 1 y, 2 z (units; y up), 3 flags (bit 0 alive, bits 8..15 kind), 4 store,
 *     5 mother slot or -1, 6 root slot (the body), 7 cid.
 *   A free slot is all zeros (flags 0), so a renderer skips it by flags & 1.
 * - floorFood: `size * size` u32, index `tz * size + tx`.
 * - waterFood: `fieldCount` = `fx * fy * fz` u32, one per field voxel of `fieldTiles` tiles a side (2 unless the
 *   geometry says 4 or 8), index `(vy * fz + vz) * fx + vx`. A voxel's corner is at tile (vx, vy, vz) * fieldTiles. At
 *   fieldTiles 2 these are `cx, cy, cz, coarseCount`, as before; a renderer reads `dims.fx, fy, fz, fieldTiles` and
 *   never the coarse counts, which are the 2-tile hash buckets in every world.
 */

import type { Roam3dCells, Roam3dDims } from './layout.ts';

export const R3_RENDER_STRIDE = 8;

/** The buffers a renderer draws from, on the device it draws with. */
export interface Roam3dRenderSource {
  dims: Roam3dDims;
  /** STORAGE buffer of `cap * R3_RENDER_STRIDE` i32. */
  cells: GPUBuffer;
  /** STORAGE buffer of `floorCount` u32. */
  floorFood: GPUBuffer;
  /** STORAGE buffer of `fieldCount` u32. */
  waterFood: GPUBuffer;
}

/** Fill `out` (cap * R3_RENDER_STRIDE words) from the cell arrays. */
export function packRenderCells(cells: Roam3dCells, cap: number, out: Int32Array): void {
  if (out.length < cap * R3_RENDER_STRIDE) throw new Error('softroam3d: render cell buffer too small');
  for (let i = 0; i < cap; i++) {
    const o = i * R3_RENDER_STRIDE;
    if (cells.alive[i] === 0) {
      out.fill(0, o, o + R3_RENDER_STRIDE);
      continue;
    }
    out[o] = cells.x[i];
    out[o + 1] = cells.y[i];
    out[o + 2] = cells.z[i];
    out[o + 3] = 1 | ((cells.kind[i] & 255) << 8);
    out[o + 4] = cells.store[i];
    out[o + 5] = cells.mother[i];
    out[o + 6] = cells.root[i];
    out[o + 7] = cells.cid[i];
  }
}
