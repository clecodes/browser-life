/**
 * Soft Roam 3D: the world's geometry and the layout of its state, shared by the CPU reference, the WGSL twin and the
 * renderer (docs/softroam-2026-11-25/PLAN-3D-WEBGPU.md, Phase A).
 *
 * Axes: x and z are horizontal and wrap (a torus `size` tiles on a side); y is up, from the floor at y = 0 to the
 * surface at y = height tiles, and does not wrap. Positions are integers in units, R3_U = 1024 units to a tile.
 *
 * Three grids lie over the same volume:
 * - floor tiles, `size × size`, index `tz * size + tx` (1 tile each): food lying on the floor;
 * - coarse voxels of 2 tiles, `size/2 × height/2 × size/2`, index `(vy * cz + vz) * cx + vx`: food in the water, the
 *   scent, and the buckets of the spatial hash (a bucket is a coarse voxel);
 * - super voxels of 4 tiles, `size/4 × height/4 × size/4`, same index order: the occupancy mask sight uses to skip
 *   empty water.
 *
 * Cell state is a struct of arrays, one Int32Array of `cap` entries per field, in the order of `CELL_FIELDS`. Unsigned
 * values (serials, stores) are kept as their 32-bit patterns. A dead slot holds zero in every field, so the whole state
 * can be hashed as it lies and the CPU and GPU twins must agree on every slot, not only on the live ones.
 */

import { R3_U_SHIFT } from './int.ts';

/**
 * Bumped whenever a rule changes; part of every digest. 2 (2026-11-28): unit vectors, spring directions and the birth
 * perpendicular of a vector shorter than 128 units take its length at 64 times the scale (CONTRACT-3D.md section 1).
 */
export const R3_RULE_VERSION = 2;

/** Coarse voxels and hash buckets are 2 tiles on a side; super voxels 4 tiles. */
export const R3_COARSE_SHIFT = R3_U_SHIFT + 1;
export const R3_SUPER_SHIFT = R3_U_SHIFT + 2;

/** A link field (mother, brace) that points at no slot. */
export const R3_NONE = -1;

/** The geometry every part of the system reads. The kernel's full config extends this. */
export interface Roam3dGeometry {
  /** Side of the horizontal torus in tiles: a power of two, 16 to 128. */
  size: number;
  /** Height of the water column in tiles: a power of two, 8 to 128. */
  height: number;
  /** Number of cell slots: a power of two, 256 to 65536. */
  cap: number;
}

export interface Roam3dDims {
  size: number; height: number; cap: number;
  /** Units along x and z (a power of two) and along y. */
  spanXZ: number; spanY: number;
  /** Floor tiles. */
  floorCount: number;
  /** Coarse voxel counts along x, y, z and in all. */
  cx: number; cy: number; cz: number; coarseCount: number;
  /** Super voxel counts along x, y, z and in all. */
  sx: number; sy: number; sz: number; superCount: number;
}

function isPow2(n: number): boolean {
  return Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0;
}

export function roam3dDims(g: Roam3dGeometry): Roam3dDims {
  if (!isPow2(g.size) || g.size < 16 || g.size > 128) throw new Error(`softroam3d: size must be a power of two from 16 to 128, got ${g.size}`);
  if (!isPow2(g.height) || g.height < 8 || g.height > 128) throw new Error(`softroam3d: height must be a power of two from 8 to 128, got ${g.height}`);
  if (!isPow2(g.cap) || g.cap < 256 || g.cap > 65536) throw new Error(`softroam3d: cap must be a power of two from 256 to 65536, got ${g.cap}`);
  const cx = g.size >> 1, cy = g.height >> 1, cz = g.size >> 1;
  const sx = g.size >> 2, sy = g.height >> 2, sz = g.size >> 2;
  return {
    size: g.size, height: g.height, cap: g.cap,
    spanXZ: g.size << R3_U_SHIFT, spanY: g.height << R3_U_SHIFT,
    floorCount: g.size * g.size,
    cx, cy, cz, coarseCount: cx * cy * cz,
    sx, sy, sz, superCount: sx * sy * sz,
  };
}

/** Index of the floor tile under a position. */
export function floorIndex(d: Roam3dDims, x: number, z: number): number {
  return ((z >> R3_U_SHIFT) & (d.size - 1)) * d.size + ((x >> R3_U_SHIFT) & (d.size - 1));
}

/** Index of the coarse voxel (and hash bucket) holding a position; y is held inside the column. */
export function coarseIndex(d: Roam3dDims, x: number, y: number, z: number): number {
  let vy = y >> R3_COARSE_SHIFT;
  if (vy < 0) vy = 0;
  if (vy > d.cy - 1) vy = d.cy - 1;
  const vx = (x >> R3_COARSE_SHIFT) & (d.cx - 1);
  const vz = (z >> R3_COARSE_SHIFT) & (d.cz - 1);
  return (vy * d.cz + vz) * d.cx + vx;
}

/** Index of the super voxel holding a position; y is held inside the column. */
export function superIndex(d: Roam3dDims, x: number, y: number, z: number): number {
  let vy = y >> R3_SUPER_SHIFT;
  if (vy < 0) vy = 0;
  if (vy > d.sy - 1) vy = d.sy - 1;
  const vx = (x >> R3_SUPER_SHIFT) & (d.sx - 1);
  const vz = (z >> R3_SUPER_SHIFT) & (d.sz - 1);
  return (vy * d.sz + vz) * d.sx + vx;
}

/**
 * The fields the renderer and the tools may rely on, by name. The kernel appends its own fields after these in
 * `CELL_FIELDS` (packages/softroam3d-ref/src/kernel.ts owns the full list); these keep their names and meanings.
 * - alive: 1 for a live cell, 0 for a free slot (every other field of a free slot is 0).
 * - cid: the cell's serial, never reused, starting at 1.
 * - x, y, z: position in units. vx, vy, vz: velocity in sixteenths of a unit per substep.
 * - store: matter held. kind: 0 plain, 1 shell, 2 mouth (KIND_* of the kernel).
 * - mother: slot of the mother cell or R3_NONE. root: slot of the body's canonical cell (the lowest cid in the body).
 * - yaw, pitch: the body's heading, copied into each of its cells.
 */
export const R3_CORE_FIELDS = ['alive', 'cid', 'x', 'y', 'z', 'vx', 'vy', 'vz', 'store', 'kind', 'mother', 'root', 'yaw', 'pitch'] as const;
export type Roam3dCoreField = (typeof R3_CORE_FIELDS)[number];

/** The cell arrays, keyed by field name. Every array has `cap` entries. */
export type Roam3dCells = Record<Roam3dCoreField, Int32Array> & Record<string, Int32Array>;

/** The resource fields. Every entry is an exact amount of matter except `scent`. */
export interface Roam3dFields {
  /** Food on the floor, per floor tile. */
  floorFood: Uint32Array;
  /** Food drifting in the water (marine snow), per coarse voxel. */
  waterFood: Uint32Array;
  /** The scent of food, per coarse voxel, at most R3_SCENT_MAX. */
  scent: Uint32Array;
}

export function makeFields(d: Roam3dDims): Roam3dFields {
  return {
    floorFood: new Uint32Array(d.floorCount),
    waterFood: new Uint32Array(d.coarseCount),
    scent: new Uint32Array(d.coarseCount),
  };
}

/**
 * Zeroed cell arrays for these fields, `cap` entries each. The result is typed `Roam3dCells`, so `fields` must name every
 * R3_CORE_FIELDS entry (CELL_FIELDS does): a list missing one throws instead of returning a record without it.
 */
export function makeCells(fields: readonly string[], cap: number): Roam3dCells {
  const missing = R3_CORE_FIELDS.filter((f) => !fields.includes(f));
  if (missing.length > 0) throw new Error(`softroam3d: makeCells needs every core field; missing ${missing.join(', ')}`);
  const out: Record<string, Int32Array> = {};
  for (const f of fields) out[f] = new Int32Array(cap);
  return out as Roam3dCells;
}
