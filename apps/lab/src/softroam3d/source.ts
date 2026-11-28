/**
 * GPU buffer owner for Soft Roam 3D render sources.
 *
 * Creates the three STORAGE buffers defined by `Roam3dRenderSource` (`cells`, `floorFood`, `waterFood`) on a device
 * and provides CPU upload helpers (`uploadCells`, `uploadFloor`, `uploadWater`). When the GPU simulation kernel is
 * wired in, its own storage buffers satisfy `Roam3dRenderSource` directly without using these uploads.
 */

import { R3_RENDER_STRIDE, type Roam3dDims, type Roam3dRenderSource } from '@bl/softroam3d-ref';

export interface Roam3dGpuSource extends Roam3dRenderSource {
  uploadCells(data: Int32Array): void;
  uploadFloor(data: Uint32Array): void;
  uploadWater(data: Uint32Array): void;
  destroy(): void;
}

export function createRoam3dBufferSource(device: GPUDevice, dims: Roam3dDims): Roam3dGpuSource {
  const cellWords = dims.cap * R3_RENDER_STRIDE;
  const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;

  const cells = device.createBuffer({
    label: 'softroam3d-cells',
    size: cellWords * 4,
    usage,
  });
  const floorFood = device.createBuffer({
    label: 'softroam3d-floor-food',
    size: dims.floorCount * 4,
    usage,
  });
  const waterFood = device.createBuffer({
    label: 'softroam3d-water-food',
    size: dims.coarseCount * 4,
    usage,
  });

  let destroyed = false;

  return {
    dims,
    cells,
    floorFood,
    waterFood,
    uploadCells(data: Int32Array): void {
      if (destroyed) return;
      if (data.length < cellWords) {
        throw new Error(`softroam3d: cells upload too small (${data.length} < ${cellWords})`);
      }
      device.queue.writeBuffer(cells, 0, data.buffer, data.byteOffset, cellWords * 4);
    },
    uploadFloor(data: Uint32Array): void {
      if (destroyed) return;
      if (data.length < dims.floorCount) {
        throw new Error(`softroam3d: floorFood upload too small (${data.length} < ${dims.floorCount})`);
      }
      device.queue.writeBuffer(floorFood, 0, data.buffer, data.byteOffset, dims.floorCount * 4);
    },
    uploadWater(data: Uint32Array): void {
      if (destroyed) return;
      if (data.length < dims.coarseCount) {
        throw new Error(`softroam3d: waterFood upload too small (${data.length} < ${dims.coarseCount})`);
      }
      device.queue.writeBuffer(waterFood, 0, data.buffer, data.byteOffset, dims.coarseCount * 4);
    },
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      try { cells.destroy(); } catch { /* device already lost */ }
      try { floorFood.destroy(); } catch { /* device already lost */ }
      try { waterFood.destroy(); } catch { /* device already lost */ }
    },
  };
}
