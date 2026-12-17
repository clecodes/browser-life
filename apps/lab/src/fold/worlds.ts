// Fold world: named starting worlds, shared by the lab page (/fold/), its worker and the headless tools. No DOM here.
// Rules in prose: docs/fold-2026-12-15/SPEC.md. Each world's dials sit in one plain object at the top so they can be
// retuned in one place; `build` only places rings, grains and food.
//
// The specimen, dividing, soft and stiff wall, population and swimmers worlds are the calibrated experiments. Their numbers are copied from
// `STAGES` in tools/fold/run.ts (s3, s4 with its `folder`, `soft` and `stiff` arms, s5 and s6's live arm), which is the source: the gates ran from it. That file runs on import,
// so it cannot be imported here; when a stage's dials or setup change there, change them here too, and keep the
// founder placement and the standing-variation draw (`frand`) identical, so a seed here makes the tool's world for that
// seed (apps/lab/test/fold-worlds.test.ts checks seed 11 of the population, the swimmers and the soft and stiff walls).

import { FIBER_DIALS, FoldWorld, type Params } from './model.ts';
import { A, B, G_GRAIN, G_KB, G_WALL } from './types.ts';

/** Stage S2, the first experiment that folded: a drop of A grains in a wall that only grows (no company needed, no
 *  grain production, no decay, no light), stiffness fixed by kbMin = kbMax. */
export const SKIN = {
  W: 256, H: 256, kWall: 0.0002, needA: 0, kGrain: 0, kbMin: 0.03, kbMax: 0.03, kdGrain: 0, kdWall: 0, kLight: 0,
};
export const SKIN_SETUP = { grains: 3000, food: 60000 };
const SKIN_GENES = [255, 0, 0, 0, 0, 0, 128, 128];

/** Stage S3 (tools/fold/run.ts STAGES.s3): one founder, fibers on, pinch off, uniform light, slow decay. */
export const S3 = {
  ...FIBER_DIALS, W: 320, H: 320, pinch: false, sBurst: 0, needA: 2, kWall: 0.0004, kGrain: 0.004, kdGrain: 0.00002,
  kdWall: 0.000005, kdFiber: 0.0001, kdLoose: 0.003, maxChain: 64, kLight: 0.002, kHair: 0.0005, kStrut: 0.0005,
} as Partial<Params>;
/** Founder bytes, in G_* order: wall growth, grain making, B share, hair, strut, stiffness, curvature (switched off:
 *  c0Max is 0), marker (read by nothing). The specimen arms replace bytes 0 and 1. */
export const S3_GENES = [128, 128, 64, 32, 32, 128, 128, 128];
export const S3_SETUP = { radius: 20, a: 500, b: 170, food: 9000 };

/** Stage S4 (STAGES.s4): the "folder" founder (the S3 wall-lean bytes) with pinching on and mutation 0.02. */
export const S4 = {
  ...FIBER_DIALS, W: 384, H: 384, pinch: true, needA: 2, kWall: 0.0004, kGrain: 0.004, kdGrain: 0.00002, kdWall: 0.000005,
  kdFiber: 0.0001, kdLoose: 0.003, maxChain: 64, kLight: 0.002, mut: 0.02, mutStep: 8,
} as Partial<Params>;
export const S4_GENES = [176, 96, 64, 32, 32, 128, 128, 128];
export const S4_SETUP = { radius: 20, a: 500, b: 170, food: 14000 };
/** The S4 arms `soft` and `stiff`: the folder founder with the stiffness byte set to these. */
export const S4_SOFT_KB = 32, S4_STIFF_KB = 224;
const s4Genes = (kb: number): number[] => { const g = S4_GENES.slice(); g[G_KB] = kb; return g; };

/** Stage S5 (STAGES.s5, live arm): 16 founders with standing variation, four drifting light patches, mutation 0.1,
 *  faster decay so matter turns over. */
export const S5 = {
  ...FIBER_DIALS, W: 448, H: 448, pinch: true, needA: 2, kWall: 0.0004, kGrain: 0.004, kdGrain: 0.00016, kdWall: 0.00008,
  kdFiber: 0.0001, kdLoose: 0.003, maxChain: 64, kLight: 0.002, lightPatches: 4, patchR: 64, patchSpeed: 0.004, mut: 0.1, mutStep: 8,
} as Partial<Params>;
export const S5_GENES = [176, 96, 64, 32, 32, 128, 128, 128];
export const S5_SETUP = { founders: 16, radius: 12, a: 190, b: 60, food: 24000, spread: 48 };

/** Stage S6 (STAGES.s6, live arm): the S5 world with hair thrust (each outward hair pushes the wall bead it is rooted
 *  on) and the two growth bytes equal across founders and unable to shift (mutMask 252), so growing faster cannot be
 *  what is selected. */
export const S6 = { ...S5, mutMask: 252, thrust: 0.12 } as Partial<Params>;

/** Each S5 founder's eight bytes at `seed`: the base bytes plus a uniform offset within +-spread, clamped to 0..255.
 *  The stream and the loop are tools/fold/run.ts's, character for character in the arithmetic. */
export function s5FounderGenes(seed: number): number[][] {
  let fs = (seed * 2654435761) >>> 0;
  const frand = () => { fs = (fs + 0x6d2b79f5) >>> 0; let t = fs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const out: number[][] = [], spread = S5_SETUP.spread;
  for (let k = 0; k < S5_SETUP.founders; k++) out.push(S5_GENES.map((g) => Math.max(0, Math.min(255, g + Math.round((frand() * 2 - 1) * spread)))));
  return out;
}

/** Each S6 founder's bytes at `seed`: the S5 draws, then bytes 0 and 1 set back to the base bytes (after the draws, so
 *  the stream is unchanged), as run.ts does with equalGrowth. */
export function s6FounderGenes(seed: number): number[][] {
  return s5FounderGenes(seed).map((g) => { const k = g.slice(); k[G_WALL] = S5_GENES[G_WALL]; k[G_GRAIN] = S5_GENES[G_GRAIN]; return k; });
}

/** Sixteen founders on a 4 by 4 grid with the S5 setup, as the tool places them. */
function sixteen(w: FoldWorld, genes: number[][]): void {
  const { W, H } = w.p, s = S5_SETUP, n = s.founders, cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
  for (let k = 0; k < n; k++) {
    const cx = W * ((k % cols) + 0.5) / cols, cy = H * (Math.floor(k / cols) + 0.5) / rows;
    w.addGrains(cx, cy, s.radius, s.a, A); w.addGrains(cx, cy, s.radius, s.b, B); w.addLoop(cx, cy, s.radius + 2.2, genes[k]);
  }
  w.scatterFood(s.food);
}

/** One founder in the middle of the dish, as the tool places it: A grains, B grains, then the ring 2.2 outside. */
function oneFounder(w: FoldWorld, s: { radius: number; a: number; b: number; food: number }, genes: number[]): void {
  const { W, H } = w.p;
  w.addGrains(W / 2, H / 2, s.radius, s.a, A); w.addGrains(W / 2, H / 2, s.radius, s.b, B);
  w.addLoop(W / 2, H / 2, s.radius + 2.2, genes);
  w.scatterFood(s.food);
}

/** Wall beads added per grain made, as set by the bytes (before crowding and the food supply have their say). */
export const wallPerGrain = (wall: number, grain: number): number => (S3.kWall! * wall) / (S3.kGrain! * grain);

const roundNum = (v: number) => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('en');

export interface FoldWorldSpec {
  id: string;
  title: string;
  /** One or two plain sentences: what is in the dish and what to watch for. */
  blurb: string;
  /** The specimens share one founder and differ only in two bytes; the page shows them as one choice. */
  group: 'specimen' | 'other';
  /** The seed the page starts this world with. */
  seed: number;
  /** Kernel dials, spread into the constructor (keys the kernel does not know are ignored). */
  params: Record<string, unknown>;
  /** Places rings, grains and food in a fresh world made with `seed`. */
  build(w: FoldWorld, seed: number): void;
}

/** The five S3 arms in order of growth ratio (the tool's arm names in brackets): wall byte, grain byte, what to watch. */
const SPECIMENS: [id: string, title: string, wall: number, grain: number, watch: string][] = [
  ['round', 'Round', 6, 255, 'Watch for a round body with islands of the blue-green grain inside and hairs on the outside.'],
  ['lobed', 'Lobed', 48, 224, 'Watch the edge bulge into broad lobes with clefts between them.'],
  ['branching', 'Branching', 96, 160, 'Watch lobes push out, split and wind, with narrow clefts between them.'],
  ['coral', 'Coral', 176, 96, 'Watch for a dense mass of narrow, winding lobes.'],
  ['labyrinth', 'Labyrinth', 255, 48, 'Watch the body pack into a labyrinth of lobes about two grains wide.'],
];
const ROUND_RATIO = wallPerGrain(SPECIMENS[0][2], SPECIMENS[0][3]);

function specimenBlurb(wall: number, grain: number, watch: string): string {
  const r = wallPerGrain(wall, grain), times = r / ROUND_RATIO;
  const per = r >= 1 ? `${roundNum(r)} wall beads for every grain it makes` : `one wall bead for every ${roundNum(1 / r)} grains it makes`;
  const vs = times < 1.05 ? 'the slowest wall of the five' : `the wall grows ${roundNum(times)} times faster relative to its contents than in Round`;
  return `Wall byte ${wall}, grain byte ${grain}: the wall is set to add ${per}, ${vs}. ${watch}`;
}

export const WORLDS: FoldWorldSpec[] = [
  ...SPECIMENS.map(([id, title, wall, grain, watch]): FoldWorldSpec => ({
    id, title, group: 'specimen', seed: 1, blurb: specimenBlurb(wall, grain, watch),
    params: { ...S3 },
    build(w) {
      const g = S3_GENES.slice(); g[G_WALL] = wall; g[G_GRAIN] = grain;
      oneFounder(w, S3_SETUP, g);
    },
  })),
  {
    id: 'dividing', title: 'Dividing', group: 'other', seed: 1,
    blurb: 'The Coral founder with pinching on and slightly imperfect copies (each byte shifts a little 2 times in 100): where a wall touches itself across a cleft, the ring closes into two. Watch the body count as lobes come away as separate bodies.',
    params: { ...S4 },
    build(w) { oneFounder(w, S4_SETUP, S4_GENES); },
  },
  {
    id: 'soft-wall', title: 'Soft wall', group: 'other', seed: 1,
    blurb: `The Dividing world with the founder's stiffness byte at ${S4_SOFT_KB} instead of 128, so its wall bends easily. Watch the body come apart into many small bodies.`,
    params: { ...S4 },
    build(w) { oneFounder(w, S4_SETUP, s4Genes(S4_SOFT_KB)); },
  },
  {
    id: 'stiff-wall', title: 'Stiff wall', group: 'other', seed: 1,
    blurb: `The Dividing world with the founder's stiffness byte at ${S4_STIFF_KB} instead of 128, so its wall resists bending. Watch it come apart into fewer, larger bodies, each heavily folded.`,
    params: { ...S4 },
    build(w) { oneFounder(w, S4_SETUP, s4Genes(S4_STIFF_KB)); },
  },
  {
    id: 'population', title: 'A population of sixteen', group: 'other', seed: 1,
    blurb: 'Sixteen small founders, each with its bytes scattered up to 48 either side of Coral\'s, under four drifting patches of light, with pinching on, faster decay so matter turns over, and each copied byte shifting one time in ten. Tint the walls by a byte to see the bodies differ.',
    params: { ...S5 },
    build(w, seed) { sixteen(w, s5FounderGenes(seed)); },
  },
  {
    id: 'swimmers', title: 'Swimmers', group: 'other', seed: 1,
    blurb: 'The population of sixteen with one change of rule and one of setup: each outward hair pushes the wall it grows from, and every founder has Coral\'s two growth bytes, which never shift, so growing faster cannot be what wins. In our runs the lines spread across the dish and met, though most neighbours were still kin.',
    params: { ...S6 },
    build(w, seed) { sixteen(w, s6FounderGenes(seed)); },
  },
  {
    id: 'skin', title: 'Skin on a drop', group: 'other', seed: 1,
    blurb: 'A drop of 3,000 grains in a wall that only grows, slowly, from food. Nothing else happens. A wall with more length than the drop can hold folds into fingers; this is the first run that folded.',
    params: { ...SKIN },
    build(w) {
      const { W, H } = w.p, R = Math.sqrt(SKIN_SETUP.grains * 0.52); // about the area one settled grain takes
      w.addGrains(W / 2, H / 2, R, SKIN_SETUP.grains, A);
      w.addLoop(W / 2, H / 2, R + 2.2, SKIN_GENES);
      w.scatterFood(SKIN_SETUP.food);
    },
  },
];

/** The world the page opens on. */
export const FIRST_WORLD = 'branching';

/** Dials read only when a world is made (array sizes, grids, lengths baked into derived numbers, the copied eps
 *  matrix): changing one needs a fresh world. Every other numeric dial is read each step and may change live. */
const FIXED_DIALS = new Set(['W', 'H', 'cell', 'maxParticles', 'l0', 'sigma', 'rp', 'rw', 'beadCap', 'partNoise', 'eps']);
export const liveDial = (key: string): boolean => !FIXED_DIALS.has(key);

export function worldSpec(id: string): FoldWorldSpec {
  const spec = WORLDS.find((s) => s.id === id);
  if (!spec) throw new Error(`unknown fold world "${id}" (known: ${WORLDS.map((s) => s.id).join(', ')})`);
  return spec;
}

/** A fresh world `id`, built, at `seed` (default: the world's own seed). */
export function makeWorld(id: string, seed?: number): FoldWorld {
  const spec = worldSpec(id), s = seed ?? spec.seed;
  const w = new FoldWorld(s, { ...spec.params } as Partial<Params>);
  spec.build(w, s);
  return w;
}
