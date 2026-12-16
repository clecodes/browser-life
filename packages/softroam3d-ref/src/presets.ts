/**
 * Soft Roam 3D: the worlds on offer. One list for the CPU reference, the WGSL twin, the tools and the lab, so a world's
 * name means the same config and the same founders everywhere.
 *
 * `tank` is the Phase A aquarium, exactly `defaultRoam3dConfig()` with its 160 default founders. The three cubes keep
 * every rule number of the tank and change only the geometry, the amounts and how often snow falls:
 * - matter is 73.24 per cell slot and founders are one per 51.2 slots, the tank's ratios;
 * - the patches at step 0 hold a fifth of the matter, as in the tank;
 * - `fieldTiles` is size / 64, so each cube's food and scent live on a 64 x 64 x 64 grid whatever its size (the hash
 *   buckets stay 2 tiles: `layout.ts`).
 *
 * What stands behind the cubes' numbers is one first trial each (seed 1, 3,000 to 4,000 steps on the CPU reference,
 * 2026-11-29): matter exactly conserved, the labelling converged, 41% to 46% of the slots alive and still rising at the
 * end. They are not gate results: no unseen seed, no full year, no GPU run.
 */

import { defaultRoam3dConfig, foundRoam3d, type Roam3dConfig, type Roam3dWorld } from './kernel.ts';

export type Roam3dWorldId = 'tank' | 'cube128' | 'cube256' | 'cube512';

export interface Roam3dWorldPreset {
  readonly id: Roam3dWorldId;
  /** The world's name, for a list or a heading. */
  readonly label: string;
  /** Its size in a few characters, for a compact control. */
  readonly shortLabel: string;
  /** What differs from the other worlds and why it matters, in a sentence or two. */
  readonly description: string;
  /** Founders `foundRoam3dWorld` places. */
  readonly founders: number;
  /**
   * Whether the CPU reference is fast enough to watch. The two large cubes run on it exactly (a step takes about a
   * quarter of a second with 55,000 cells), so tests and tools may use it; a live view should ask for the GPU.
   */
  readonly allowCpu: boolean;
  /** A fresh config for this world (seed 1 when none is given). */
  config(seed?: number): Roam3dConfig;
}

function preset(
  id: Roam3dWorldId, label: string, shortLabel: string, description: string, founders: number, allowCpu: boolean,
  overrides: Partial<Roam3dConfig>,
): Roam3dWorldPreset {
  return Object.freeze({
    id, label, shortLabel, description, founders, allowCpu,
    // The overrides go over the defaults key by key, so the tank (no overrides) is `defaultRoam3dConfig()` itself: the
    // same keys in the same order, and no `fieldTiles`.
    config: (seed: number = defaultRoam3dConfig().seed): Roam3dConfig => ({ ...defaultRoam3dConfig(), ...overrides, seed }),
  });
}

export const ROAM3D_WORLDS: readonly Roam3dWorldPreset[] = Object.freeze([
  preset(
    'tank', 'Tank', '128 × 32',
    'The first aquarium: 128 tiles wide and 32 deep, with room for 8,192 cells. Shallow, so the floor is never far away.',
    160, true, {},
  ),
  preset(
    'cube128', 'Cube 128', '128³',
    'As wide as the tank and four times as deep, with room for 32,768 cells. Snow falls three times as often to feed them.',
    640, true,
    { size: 128, height: 128, cap: 32768, matter: 2_400_000, patchFood: 3000, patchEvery: 2, startPatches: 160 },
  ),
  preset(
    'cube256', 'Cube 256', '256³',
    'Eight times the water of Cube 128, with room for 131,072 cells. Food and scent are kept in blocks of 4 tiles instead of 2. Needs the GPU to run at a watchable speed.',
    2560, false,
    { size: 256, height: 256, cap: 131072, fieldTiles: 4, matter: 9_600_000, patchFood: 12000, patchEvery: 2, startPatches: 160 },
  ),
  preset(
    'cube512', 'Cube 512', '512³',
    'Eight times the water of Cube 256 with the same 131,072 cells, so life is spread thin and most of the water is empty. Food and scent are kept in blocks of 8 tiles. Needs the GPU to run at a watchable speed.',
    2560, false,
    { size: 512, height: 512, cap: 131072, fieldTiles: 8, matter: 9_600_000, patchFood: 12000, patchEvery: 2, startPatches: 160 },
  ),
]);

export function isRoam3dWorldId(v: string): v is Roam3dWorldId {
  return ROAM3D_WORLDS.some((w) => w.id === v);
}

/** The preset of a world. Throws on an id that is not one (a caller with an untyped string checks `isRoam3dWorldId` first). */
export function roam3dWorldPreset(id: Roam3dWorldId): Roam3dWorldPreset {
  const p = ROAM3D_WORLDS.find((w) => w.id === id);
  if (!p) throw new Error(`softroam3d: no world called ${String(id)} (${ROAM3D_WORLDS.map((w) => w.id).join(', ')})`);
  return p;
}

/** A fresh config for a world (seed 1 when none is given). */
export function roam3dConfigForWorld(id: Roam3dWorldId, seed?: number): Roam3dConfig {
  return roam3dWorldPreset(id).config(seed);
}

/** A world with its preset's founders placed: `foundRoam3d(config, { founders })`. */
export function foundRoam3dWorld(id: Roam3dWorldId, seed?: number): Roam3dWorld {
  const p = roam3dWorldPreset(id);
  return foundRoam3d(p.config(seed), { founders: p.founders });
}
