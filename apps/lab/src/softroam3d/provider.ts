/**
 * World provider contract for the /softroam3d/ page.
 *
 * The page talks only to this interface so the deterministic stand-in (`demo.ts`) can be swapped for the real
 * Phase A CPU or GPU kernel worker without touching the renderer or page controls.
 */

import type { Roam3dDims } from '@bl/softroam3d-ref';

export interface Roam3dStats {
  step: number;
  liveCells: number;
  bodies: number;
  /** Fraction of live cells strictly above y = 2 tiles (in [0, 1]). */
  offFloorShare: number;
}

export interface Roam3dPacked {
  cells: Int32Array;
  floorFood: Uint32Array;
  waterFood: Uint32Array;
  stats: Roam3dStats;
}

export interface Roam3dProvider {
  readonly dims: Roam3dDims;
  start(seed: number): void;
  step(n: number): void;
  pack(): Roam3dPacked;
}
