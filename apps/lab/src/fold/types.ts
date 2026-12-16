// Fold world: the one data shape the kernel hands to observers, renderers and tools.
// Rules in prose: docs/fold-2026-12-15/SPEC.md. Nothing here declares a body: a body is whatever a closed
// ring of wall bonds encloses, and observers find it by walking `next`.

export const DEAD = -1;
/** Wall bead: lives in closed oriented loops (interior on the left going `next`). */
export const W = 0;
/** Grain, sticky to itself and to the wall's inner face. */
export const A = 1;
/** Grain, sticky to itself, shy of A and of the wall. */
export const B = 2;
/** Fiber bead: lives in open chains rooted on a wall bead through `side`. */
export const P = 3;

/** Bytes of heredity on every W and P bead (grains carry none). Index names below. */
export const G = 8;
export const G_WALL = 0;   // wall growth rate
export const G_GRAIN = 1;  // grain production rate at the inner face
export const G_BSHARE = 2; // share of produced grains that are B
export const G_HAIR = 3;   // rate of starting a fiber on the outer face
export const G_STRUT = 4;  // rate of starting a fiber on the inner face
export const G_KB = 5;     // bending stiffness of the wall at this bead
export const G_C0 = 6;     // spontaneous curvature (128 = flat)
export const G_MARK = 7;   // read by nothing: the drift control

export interface Snapshot {
  step: number;
  /** Dish size. */
  W: number; H: number;
  /** Rest length of a bond. */
  l0: number;
  /** Slots in use: every array below has at least `n` entries (times `G` for `genes`). Dead slots have mat = DEAD. */
  n: number;
  x: Float64Array; y: Float64Array;
  mat: Int8Array;
  /** Chain neighbours, -1 if none. Grains have both -1. */
  next: Int32Array; prev: Int32Array;
  /** W bead: the root P bead of the fiber it carries, else -1. Root P bead: its W bead. Others -1. */
  side: Int32Array;
  /** For a root P bead: +1 if the fiber started on the outer face, -1 on the inner face. Else 0. */
  sideDir: Int8Array;
  genes: Uint8Array;
  /** Small-molecule grid (integer counts, row-major, gw * gh cells of edge `cell`). */
  cell: number; gw: number; gh: number;
  food: Int32Array; waste: Int32Array;
}
